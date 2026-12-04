import {quickEstimateAcknowledgementSchema,acceptQuickReference,applyQuickReferenceScope,exposeQuickReference,type QuickEstimateSnapshot} from './quick-estimate';
import {DISCOVERY_EVIDENCE_MAX_FILES,validateDiscoveryEvidence,exposeDiscoveryEvidence} from './discovery-evidence';
import {BadRequestException,ConflictException,ForbiddenException,HttpException,Inject,Injectable,NotFoundException,OnModuleInit,ServiceUnavailableException} from '@nestjs/common';
import type {Request,Response} from 'express';
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {z} from 'zod';
import {Database,type Sql} from '../database/database';
import type {Account} from '../auth/auth';
import {allowedClientIds} from '../auth/client-access';
import {VerificationService} from '../auth/verification';
import {assertActiveStaff,assertActiveAssignee} from '../team/access';
import {BillingService} from '../billing/billing.service';
import {PdfService} from '../documents/pdf.service';
import {parse} from '../billing/dto';
import {quoteAiConfig} from '../ai/quote-ai';
import {AiProviderError} from '../ai/provider-errors';
import {DISCOVERY_AI_POLICY,discoverySuggestionSchema,requestDiscoveryAnalysis,type DiscoveryAiReport} from './discovery-ai';
import {DISCOVERY_TEMPLATES,analyzeDiscovery,createDiscoveryInterview,deriveDiscoveryRequirements,discoveryAnswerErrors,publicDiscoveryTemplate,publicDiscoveryProjection,buildDiscoveryDocuments,discoveryAnswerSchema,discoveryInterviewSchema,discoveryTemplateSchema,discoveryEstimateSchema,discoveryRequirementSchema,type DiscoveryInterview,type DiscoveryTemplate} from '../domain/discovery';

const uuid=z.uuid(),identifier=z.string().regex(/^[a-z][a-z0-9_.-]{0,99}$/),revision=z.number().int().positive();
const createSchema=z.object({templateId:identifier,templateVersion:revision.optional(),title:z.string().trim().min(1).max(180),clientId:uuid.nullable().optional(),assigneeId:uuid.nullable().optional(),idempotencyKey:uuid}).strict();
const clientCreateSchema=z.object({templateId:identifier,templateVersion:revision,title:z.string().trim().min(1).max(180),answers:z.record(identifier,discoveryAnswerSchema),consent:z.literal(true),idempotencyKey:uuid,quickEstimate:quickEstimateAcknowledgementSchema.optional()}).strict();
const patchSchema=z.object({revision,title:z.string().trim().min(1).max(180).optional(),document:discoveryInterviewSchema,confirmDeactivation:z.boolean().optional(),clientId:uuid.nullable().optional(),assigneeId:uuid.nullable().optional()}).strict();
const cloneSchema=z.object({idempotencyKey:uuid,title:z.string().trim().min(1).max(180).optional()}).strict();
const canonical=(value:unknown):string=>JSON.stringify(value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,JSON.parse(canonical(v))])):Array.isArray(value)?value.map(v=>JSON.parse(canonical(v))):value);
const hash=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
const date=(value:unknown)=>new Date(value as string).toISOString();
type Row=Record<string,any>;

@Injectable()
export class DiscoveryService implements OnModuleInit{
 constructor(@Inject(Database)private db:Database,@Inject(BillingService)private billing:BillingService,@Inject(PdfService)private pdf:PdfService,@Inject(VerificationService)private verification:VerificationService){}
 async onModuleInit(){
  for(const template of DISCOVERY_TEMPLATES){
   await this.db.query('INSERT INTO discovery_template_versions(template_id,version,document) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[template.id,template.version,JSON.stringify(template)]);
   await this.db.query('INSERT INTO discovery_template_drafts(template_id,document) VALUES($1,$2) ON CONFLICT DO NOTHING',[template.id,JSON.stringify(template)]);
  }
  await this.db.query('INSERT INTO discovery_pricing(id,configuration) VALUES(true,$1) ON CONFLICT DO NOTHING',[JSON.stringify(discoveryEstimateSchema.parse({}))]);
 }
 async templates(publicOnly=true){
  const rows=(await this.db.query('SELECT DISTINCT ON(template_id) document FROM discovery_template_versions ORDER BY template_id,version DESC')).rows;
  return rows.map(row=>publicOnly?publicDiscoveryTemplate(row.document):row.document);
 }
 private async template(tx:Sql,id:string,version?:number):Promise<DiscoveryTemplate>{
  const row=(await tx.query('SELECT document FROM discovery_template_versions WHERE template_id=$1'+(version?' AND version=$2':'')+' ORDER BY version DESC LIMIT 1',version?[id,version]:[id])).rows[0];
  if(!row)throw new ConflictException('La versión de la plantilla no está disponible. Conserva tus respuestas y revisa la plantilla antes de enviarlas.');
  return parse(discoveryTemplateSchema,row.document);
 }
 private async actor(tx:Sql,a:Account,client=false){
  if(!client){await assertActiveStaff(tx,a);return;}
  const row=(await tx.query('SELECT activo,rol,cliente_id FROM usuarios WHERE id=$1 FOR UPDATE',[a.id])).rows[0];
  if(!row?.activo||row.rol!=='client'||row.cliente_id!==a.clientId)throw new ForbiddenException('Usa tu cuenta de cliente activa para guardar la entrevista.');
 }
 private async scope(tx:Sql,a:Account,id:string,client=false){
  parse(uuid,id);await this.actor(tx,a,client);
  const row=(await tx.query('SELECT * FROM discovery_interviews WHERE id=$1 FOR UPDATE',[id])).rows[0];
  const permitted=row&&(client?(row.client_user_id===a.id||(await allowedClientIds(tx,a)).includes(row.client_id)):(a.role==='admin'||row.assignee_id===a.id));
  if(!permitted)throw new NotFoundException('Entrevista no disponible.');return row!;
 }
 private state(document:DiscoveryInterview){
  const analysis=analyzeDiscovery(document);
  return {...document,status:analysis.status,estimate:{...document.estimate,approved:false}};
 }
 private expose(row:Row,client=false){
  const document=client?publicDiscoveryProjection(row.document):row.document;
  const analysisDocument=client?createDiscoveryInterview(publicDiscoveryTemplate(row.document.template)):row.document;
  if(client){const ids=new Set(analysisDocument.template.questions.map((q:{id:string})=>q.id));analysisDocument.answers=Object.fromEntries(Object.entries(row.document.answers).filter(([id])=>ids.has(id)));}
  const analysis=analyzeDiscovery(analysisDocument);
  return {id:row.id,title:row.title,clientId:row.client_id,revision:row.revision,document,analysis,quickEstimate:exposeQuickReference(row.quick_estimate),createdAt:date(row.created_at),updatedAt:date(row.updated_at),...(!client?{assigneeId:row.assignee_id,createdById:row.created_by}:{} )};
 }
 private validateAnswers(document:DiscoveryInterview){
  const errors=document.template.questions.flatMap(q=>discoveryAnswerErrors(q,document.answers[q.id]));
  if(errors.length)throw new BadRequestException({message:'Revisa el formato de las respuestas.',errors});
 }
 private async version(tx:Sql,row:Row,a:Account,reason:string){
  await tx.query('INSERT INTO discovery_interview_versions(interview_id,revision,title,document,actor_id,reason) VALUES($1,$2,$3,$4,$5,$6)',[row.id,row.revision,row.title,JSON.stringify(row.document),a.id,reason]);
  await this.billing.audit(tx,'discovery_'+reason,row.id,{actorId:a.id,revision:row.revision});
 }
 private async write(tx:Sql,row:Row,a:Account,document:DiscoveryInterview,reason:string,title=row.title){
  const next=(await tx.query('UPDATE discovery_interviews SET title=$2,document=$3,revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *',[row.id,title,JSON.stringify(document)])).rows[0];
  await this.version(tx,next,a,reason);return this.expose(next);
 }
 async assignees(a:Account){return this.db.transaction(async tx=>{await this.actor(tx,a);if(a.role!=='admin')throw new ForbiddenException('Solo un administrador puede asignar entrevistas.');return (await tx.query("SELECT id,nombre,correo FROM usuarios WHERE rol='subadmin' AND activo=true ORDER BY lower(nombre),id LIMIT 200")).rows.map(row=>({id:row.id,name:row.nombre,email:row.correo,active:true}));});}
 async list(a:Account,client=false){return this.db.transaction(async tx=>{
  await this.actor(tx,a,client);const ids=client?await allowedClientIds(tx,a):[];
  const where=client?' WHERE client_user_id=$1 OR client_id=ANY($2::uuid[])':a.role==='admin'?'':' WHERE assignee_id=$1';
  const rows=(await tx.query('SELECT * FROM discovery_interviews'+where+' ORDER BY updated_at DESC LIMIT 100',client?[a.id,ids]:a.role==='admin'?[]:[a.id])).rows;
  return rows.map(row=>this.expose(row,client));
 });}
 async detail(a:Account,id:string,client=false){return this.db.transaction(async tx=>this.expose(await this.scope(tx,a,id,client),client));}
 async create(a:Account,body:unknown,client=false){
  const input=client?parse(clientCreateSchema,body):parse(createSchema,body),inputHash=hash(input);
  if(client)await this.verification.assertReady(a.id);
  return this.db.transaction(async tx=>{
   await this.actor(tx,a,client);
   const existing=(await tx.query('SELECT * FROM discovery_interviews WHERE created_by=$1 AND idempotency_key=$2',[a.id,input.idempotencyKey])).rows[0];
   if(existing){if(existing.input_hash!==inputHash)throw new ConflictException('Esta solicitud ya se guardó con datos distintos.');return this.expose(await this.scope(tx,a,existing.id,client),client);}
   const template=await this.template(tx,input.templateId,input.templateVersion);let quickEstimate:QuickEstimateSnapshot|null=null;
   let document=createDiscoveryInterview(template);let clientId:string|null=client?a.clientId:null,clientUserId:string|null=client?a.id:null,assigneeId:string|null=client?null:a.role==='subadmin'?a.id:null;
   if(client&&'answers' in input){
    const allowed=new Set(publicDiscoveryTemplate(template).questions.map(q=>q.id));
    for(const [id,answer] of Object.entries(input.answers)){if(!allowed.has(id))throw new BadRequestException('Una respuesta no pertenece a la plantilla de cliente.');if(!['confirmed','pending','not_applicable','excluded','future'].includes(answer.status))throw new BadRequestException('Estado de respuesta no permitido para cliente.');document.answers[id]={...answer,origin:'client',evidence:[],updatedAt:new Date().toISOString()};}
   }else{
    const staffInput=input as z.infer<typeof createSchema>;
    if(staffInput.clientId){const owner=(await tx.query("SELECT c.id FROM clientes c WHERE c.id=$1 AND EXISTS(SELECT 1 FROM usuarios u WHERE u.cliente_id=c.id AND u.rol='client' AND u.activo=true)",[staffInput.clientId])).rows[0];if(!owner)throw new BadRequestException('Cliente no disponible.');clientId=staffInput.clientId;}
    if(a.role==='admin'&&staffInput.assigneeId){await assertActiveAssignee(tx,staffInput.assigneeId);assigneeId=staffInput.assigneeId;}
    if(a.role!=='admin'&&staffInput.assigneeId&&staffInput.assigneeId!==a.id)throw new ForbiddenException('Solo el administrador puede asignar entrevistas.');
    const config=(await tx.query('SELECT configuration FROM discovery_pricing WHERE id=true')).rows[0];if(config)document.estimate=discoveryEstimateSchema.parse({...config.configuration,approved:false});
   }
   if(client&&'quickEstimate' in input&&input.quickEstimate){
    applyQuickReferenceScope(document,input.quickEstimate.input);
    // Hold the billing row until commit: a tariff change cannot interleave acceptance.
    await tx.query("SELECT id FROM configuracion WHERE id='billing' FOR SHARE");
    const settings=await this.billing.settings(tx);
    quickEstimate=acceptQuickReference(input.quickEstimate,settings.prices||{},a.id);
   }
   this.validateAnswers(document);document.requirements.push(...deriveDiscoveryRequirements(document));document=this.state(parse(discoveryInterviewSchema,document));
   const row=(await tx.query('INSERT INTO discovery_interviews(id,title,created_by,assignee_id,client_user_id,client_id,template_id,template_version,document,idempotency_key,input_hash,quick_estimate) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *',[randomUUID(),input.title,a.id,assigneeId,clientUserId,clientId,template.id,template.version,JSON.stringify(document),input.idempotencyKey,inputHash,quickEstimate?JSON.stringify(quickEstimate):null])).rows[0];
   await this.version(tx,row,a,'created');return this.expose(row,client);
  });
 }
 async update(a:Account,id:string,body:unknown){const input=parse(patchSchema,body);return this.db.transaction(async tx=>{
  const row=await this.scope(tx,a,id);if(row.revision!==input.revision)throw new ConflictException('La entrevista cambió. Actualiza antes de guardar para conservar ambos cambios.');
  if(row.document.status==='approved')throw new ConflictException('El alcance aprobado es inmutable. Clona la entrevista para preparar una nueva propuesta.');
  if(!isDeepStrictEqual(input.document.template,row.document.template))throw new BadRequestException('La entrevista conserva su versión de plantilla. Publica cambios para nuevas entrevistas.');
  if(input.document.status==='approved'||input.document.estimate.approved)throw new BadRequestException('Usa la acción de aprobación tras resolver las validaciones.');
  this.validateAnswers(input.document);const before=analyzeDiscovery(row.document),after=analyzeDiscovery(input.document),inactive=before.activeQuestionIds.filter(key=>!after.activeQuestionIds.includes(key)&&row.document.answers[key]);
  if(inactive.length&&!input.confirmDeactivation)throw new ConflictException({message:'Este cambio desactiva respuestas dependientes. Confirma para conservarlas fuera del alcance activo.',inactiveQuestionIds:inactive});
  for(const key of inactive)if(!input.document.answers[key])input.document.answers[key]=row.document.answers[key];
  // A requirement cannot remain confirmed when the evidence it cites changes.
  const changedSources=new Set(Object.keys({...row.document.answers,...input.document.answers}).filter(key=>{
   const before=row.document.answers[key],after=input.document.answers[key];
   return !isDeepStrictEqual(before?{value:before.value,status:before.status}:null,after?{value:after.value,status:after.status}:null);
  }));
  input.document.requirements=input.document.requirements.map(requirement=>requirement.status==='confirmed'&&row.document.requirements.some((old:{id:string})=>old.id===requirement.id)&&requirement.sourceQuestionIds.some(key=>changedSources.has(key))?{...requirement,status:'proposed'}:requirement);

  if(input.assigneeId!==undefined||input.clientId!==undefined){if(a.role!=='admin')throw new ForbiddenException('Solo el administrador puede cambiar la asignación.');
   if(input.assigneeId!==undefined){await assertActiveAssignee(tx,input.assigneeId);await tx.query('UPDATE discovery_interviews SET assignee_id=$2 WHERE id=$1',[id,input.assigneeId]);}
   if(input.clientId!==undefined){if(row.client_id&&row.client_id!==input.clientId)throw new ConflictException('La entrevista ya tiene un cliente vinculado. No se cambia su titularidad.');if(input.clientId&&!(await tx.query("SELECT c.id FROM clientes c WHERE c.id=$1 AND EXISTS(SELECT 1 FROM usuarios u WHERE u.cliente_id=c.id AND u.rol='client' AND u.activo=true)",[input.clientId])).rows.length)throw new BadRequestException('Cliente no disponible.');await tx.query('UPDATE discovery_interviews SET client_id=$2 WHERE id=$1',[id,input.clientId]);}
  }
  return this.write(tx,row,a,this.state(input.document),'saved',input.title||row.title);
 });}
 async versions(a:Account,id:string,requested?:string){return this.db.transaction(async tx=>{
  await this.scope(tx,a,id);if(requested){const rev=parse(z.coerce.number().int().positive(),requested);const row=(await tx.query('SELECT * FROM discovery_interview_versions WHERE interview_id=$1 AND revision=$2',[id,rev])).rows[0];if(!row)throw new NotFoundException('Revisión no disponible.');return {revision:row.revision,title:row.title,document:row.document,createdAt:date(row.created_at),reason:row.reason};}
  return (await tx.query('SELECT revision,title,reason,created_at FROM discovery_interview_versions WHERE interview_id=$1 ORDER BY revision DESC LIMIT 100',[id])).rows.map(row=>({revision:row.revision,title:row.title,reason:row.reason,createdAt:date(row.created_at)}));
 });}
 async clone(a:Account,id:string,body:unknown){const input=parse(cloneSchema,body);return this.db.transaction(async tx=>{
  const source=await this.scope(tx,a,id),fingerprint=hash({sourceId:id,...input});
  const repeated=(await tx.query('SELECT * FROM discovery_interviews WHERE created_by=$1 AND idempotency_key=$2',[a.id,input.idempotencyKey])).rows[0];if(repeated){if(repeated.input_hash!==fingerprint)throw new ConflictException('La clave pertenece a otra operación.');return this.expose(await this.scope(tx,a,repeated.id));}
  // A clone reuses only the versioned questionnaire, never personal answers, terms, prices or notes.
  const document=createDiscoveryInterview(source.document.template);
  const row=(await tx.query('INSERT INTO discovery_interviews(id,title,created_by,assignee_id,template_id,template_version,document,idempotency_key,input_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[randomUUID(),input.title||'Nueva entrevista',a.id,a.role==='subadmin'?a.id:null,document.template.id,document.template.version,JSON.stringify(document),input.idempotencyKey,fingerprint])).rows[0];await this.version(tx,row,a,'cloned');return this.expose(row);
 });}
 async approve(a:Account,id:string,body:unknown){const input=parse(z.object({revision}).strict(),body);if(a.role!=='admin')throw new ForbiddenException('La aprobación comercial corresponde a un administrador.');return this.db.transaction(async tx=>{
  const row=await this.scope(tx,a,id);if(row.revision!==input.revision)throw new ConflictException('La entrevista cambió. Revisa la versión actual.');
  if(row.document.status==='approved')return this.expose(row);
  const analysis=analyzeDiscovery(row.document);if(!analysis.canApprove)throw new ConflictException({message:'Resuelve las decisiones críticas y valida requisitos y estimación antes de aprobar.',blockers:[...analysis.blockers,...analysis.requirementBlockers,...(!analysis.estimate.configured?['Configura todas las líneas activas de estimación antes de aprobar.']:[])]});
  const document:DiscoveryInterview={...row.document,status:'approved',estimate:{...row.document.estimate,approved:true}};
  const result=await this.write(tx,row,a,document,'approved');
  await tx.query('INSERT INTO discovery_approvals(id,interview_id,revision,title,document,sha256,approved_by) VALUES($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),id,result.revision,result.title,JSON.stringify(document),hash({title:result.title,document}),a.id]);return result;
 });}
 async draftTemplates(a:Account){return this.db.transaction(async tx=>{await this.actor(tx,a);if(a.role!=='admin')throw new ForbiddenException();return (await tx.query('SELECT d.*,COALESCE((SELECT max(v.version) FROM discovery_template_versions v WHERE v.template_id=d.template_id),0) AS published_version FROM discovery_template_drafts d ORDER BY d.template_id')).rows.map(row=>({template:row.document,revision:row.revision,publishedVersion:row.published_version,updatedAt:date(row.updated_at)}));});}
 async saveTemplate(a:Account,body:unknown){const input=parse(z.object({template:discoveryTemplateSchema,revision:revision.optional()}).strict(),body);return this.db.transaction(async tx=>{
  await this.actor(tx,a);if(a.role!=='admin')throw new ForbiddenException();const old=(await tx.query('SELECT * FROM discovery_template_drafts WHERE template_id=$1 FOR UPDATE',[input.template.id])).rows[0];
  if(old&&old.revision!==input.revision)throw new ConflictException('El borrador de plantilla cambió. Actualiza antes de guardar.');if(!old&&input.revision)throw new ConflictException('La plantilla todavía no tiene ese borrador.');
  try{publicDiscoveryTemplate(input.template);}catch{throw new BadRequestException('La plantilla necesita al menos una pregunta visible para cliente y dependencias públicas válidas.');}const result=old
   ?await tx.query('UPDATE discovery_template_drafts SET document=$2,revision=revision+1,updated_by=$3,updated_at=now() WHERE template_id=$1 AND revision=$4 RETURNING *',[input.template.id,JSON.stringify(input.template),a.id,input.revision])
   :await tx.query('INSERT INTO discovery_template_drafts(template_id,document,updated_by) VALUES($1,$2,$3) ON CONFLICT(template_id) DO NOTHING RETURNING *',[input.template.id,JSON.stringify(input.template),a.id]);
  const row=result.rows[0];if(!row)throw new ConflictException('Otra sesión creó o modificó la plantilla. Actualiza antes de guardar.');return {template:row.document,revision:row.revision,updatedAt:date(row.updated_at)};
 });}
 async publishTemplate(a:Account,id:string,body:unknown){parse(identifier,id);const input=parse(z.object({revision}).strict(),body);return this.db.transaction(async tx=>{
  await this.actor(tx,a);if(a.role!=='admin')throw new ForbiddenException();const draft=(await tx.query('SELECT * FROM discovery_template_drafts WHERE template_id=$1 FOR UPDATE',[id])).rows[0];if(!draft)throw new NotFoundException('Plantilla no disponible.');if(draft.revision!==input.revision)throw new ConflictException('El borrador cambió. Revisa antes de publicar.');
  const next=Number((await tx.query('SELECT COALESCE(max(version),0)+1 AS version FROM discovery_template_versions WHERE template_id=$1',[id])).rows[0].version),template=parse(discoveryTemplateSchema,{...draft.document,version:next});
  await tx.query('INSERT INTO discovery_template_versions(template_id,version,document,published_by) VALUES($1,$2,$3,$4)',[id,next,JSON.stringify(template),a.id]);await tx.query('UPDATE discovery_template_drafts SET document=$2,revision=revision+1,updated_at=now() WHERE template_id=$1',[id,JSON.stringify(template)]);await this.billing.audit(tx,'discovery_template_published',a.id,{templateId:id,version:next});return {template,revision:draft.revision+1,publishedVersion:next};
 });}
 async pricing(a:Account,body?:unknown){return this.db.transaction(async tx=>{await this.actor(tx,a);if(a.role!=='admin')throw new ForbiddenException();if(body!==undefined){const input=parse(z.object({revision,configuration:discoveryEstimateSchema}).strict(),body);if(input.configuration.approved)throw new BadRequestException('La configuración no es una aprobación comercial.');const updated=await tx.query('UPDATE discovery_pricing SET configuration=$2,revision=revision+1,updated_by=$3,updated_at=now() WHERE id=true AND revision=$1 RETURNING *',[input.revision,JSON.stringify(input.configuration),a.id]);if(!updated.rows.length)throw new ConflictException('La configuración cambió. Actualiza antes de guardar.');}const row=(await tx.query('SELECT * FROM discovery_pricing WHERE id=true')).rows[0];return {revision:row.revision,configuration:row.configuration,updatedAt:date(row.updated_at)};});}
 async analysis(a:Account,id:string){return this.db.transaction(async tx=>{
  await this.scope(tx,a,id);const rows=(await tx.query('SELECT * FROM discovery_ai_runs WHERE interview_id=$1 ORDER BY created_at DESC LIMIT 20',[id])).rows;
  const results=[];for(const row of rows){const reviews=(await tx.query('SELECT * FROM discovery_ai_reviews WHERE run_id=$1 ORDER BY created_at',[row.id])).rows;results.push({id:row.id,sourceRevision:row.source_revision,provider:row.provider,model:row.model,report:row.report,createdAt:date(row.created_at),reviews:reviews.map(item=>({suggestionId:item.suggestion_id,decision:item.decision,reviewed:item.reviewed,createdAt:date(item.created_at)}))});}return results;
 });}
 async analyze(a:Account,id:string,body:unknown,req:Request,res:Response){
  const input=parse(z.object({revision,consent:z.literal(true),policyVersion:z.literal(DISCOVERY_AI_POLICY)}).strict(),body);
  const source=await this.db.transaction(async tx=>{const row=await this.scope(tx,a,id);if(row.revision!==input.revision)throw new ConflictException('La entrevista cambió. Guarda y vuelve a analizar.');if(row.document.status==='approved')throw new ConflictException('El alcance aprobado se conserva. Clona para revisar nuevas ideas.');return row;});
  if(!quoteAiConfig().enabled)throw new ServiceUnavailableException('La IA no está disponible. Puedes continuar con las preguntas, requisitos y validaciones.');
  const active=new Set(analyzeDiscovery(source.document).activeQuestionIds),document=source.document as DiscoveryInterview;
  const questions=document.template.questions.filter(q=>active.has(q.id)&&!q.sensitive&&q.type!=='file'&&document.answers[q.id]?.value!==null&&document.answers[q.id]?.value!==undefined&&document.answers[q.id]?.value!==''&&!['pending','not_applicable','excluded','future'].includes(document.answers[q.id]?.status)).map(q=>({id:q.id,title:q.title,module:q.module,answer:document.answers[q.id].value,status:document.answers[q.id].status}));
  if(!questions.length)throw new BadRequestException('Responde alguna pregunta antes de pedir sugerencias.');
  const now=new Date(),day=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())).toISOString(),minute=new Date(Math.floor(now.getTime()/60000)*60000).toISOString();
  await this.db.transaction(async tx=>{for(const [scope,window,limit] of [['global-day',day,40],['global-minute',minute,2],['discovery-user-day:'+a.id,day,10],['discovery-user-minute:'+a.id,minute,1]] as const){const result=await tx.query('INSERT INTO cotizador_ia_cuotas(scope,window_start,hits) VALUES($1,$2,1) ON CONFLICT(scope,window_start) DO UPDATE SET hits=cotizador_ia_cuotas.hits+1 WHERE cotizador_ia_cuotas.hits<$3 RETURNING hits',[scope,window,limit]);if(!result.rows.length){res.setHeader('Retry-After',window===day?3600:60);throw new HttpException('Se alcanzó el límite de IA. Continúa con la entrevista y vuelve más tarde.',429);}}});
  const controller=new AbortController(),cancel=()=>{if(!res.writableEnded)controller.abort();};res.once('close',cancel);let report:DiscoveryAiReport;
  try{if(res.destroyed)cancel();report=await requestDiscoveryAnalysis({questions},controller.signal);}
  catch(error){if(error instanceof AiProviderError)throw new HttpException(error.message,error.status);throw error;}
  finally{res.off('close',cancel);}
  return this.db.transaction(async tx=>{const current=await this.scope(tx,a,id);if(current.revision!==source.revision)throw new ConflictException('La entrevista cambió durante el análisis. Solicita nuevas sugerencias para la versión actual.');const run=(await tx.query('INSERT INTO discovery_ai_runs(id,interview_id,source_revision,provider,model,report,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[randomUUID(),id,source.revision,'groq',quoteAiConfig().model,JSON.stringify(report),a.id])).rows[0];return {id:run.id,sourceRevision:run.source_revision,provider:run.provider,model:run.model,report,createdAt:date(run.created_at),reviews:[]};});
 }
 async review(a:Account,id:string,suggestionId:string,body:unknown){
  const input=parse(z.object({revision,runId:uuid,decision:z.enum(['accepted','rejected']),suggestion:discoverySuggestionSchema.optional()}).strict(),body);if(suggestionId.length>64)throw new BadRequestException('Sugerencia inválida.');
  return this.db.transaction(async tx=>{const row=await this.scope(tx,a,id);if(row.revision!==input.revision)throw new ConflictException('La entrevista cambió. Actualiza antes de revisar.');if(row.document.status==='approved')throw new ConflictException('El alcance aprobado es inmutable.');
   const run=(await tx.query('SELECT * FROM discovery_ai_runs WHERE id=$1 AND interview_id=$2',[input.runId,id])).rows[0];if(!run)throw new NotFoundException('Análisis no disponible.');
   const original=(run.report as DiscoveryAiReport).suggestions.find(item=>item.id===suggestionId);if(!original)throw new NotFoundException('Sugerencia no disponible.');
   if((await tx.query('SELECT 1 FROM discovery_ai_reviews WHERE run_id=$1 AND suggestion_id=$2',[input.runId,suggestionId])).rows.length)throw new ConflictException('Esta sugerencia ya fue revisada.');
   // Reviews may coexist, but a newer answer invalidates evidence from an old run.
   const snapshot=(await tx.query('SELECT document FROM discovery_interview_versions WHERE interview_id=$1 AND revision=$2',[id,run.source_revision])).rows[0]?.document;
   if(!snapshot||!isDeepStrictEqual(snapshot.answers,row.document.answers)||!isDeepStrictEqual(snapshot.moduleDispositions,row.document.moduleDispositions))throw new ConflictException('Las respuestas cambiaron desde el análisis. Solicita una nueva revisión de IA.');
   const reviewed=input.suggestion||original;if(reviewed.id!==suggestionId)throw new BadRequestException('El identificador de sugerencia no puede cambiar.');
   const active=new Set(analyzeDiscovery(row.document).activeQuestionIds),doc=row.document as DiscoveryInterview;
   if(reviewed.evidenceQuestionIds.some(key=>!active.has(key)||!doc.answers[key]||doc.template.questions.find(q=>q.id===key)?.sensitive))throw new BadRequestException('La evidencia de la sugerencia ya no es válida.');
   if(input.decision==='accepted'){
    const kind=reviewed.kind==='risk'?'RSK':reviewed.kind==='question'?'RN':'RF';const next=1+Math.max(0,...doc.requirements.filter(r=>r.kind===kind).map(r=>Number(r.id.split('-')[1])));
    const module=reviewed.module||doc.template.questions.find(q=>q.id===reviewed.evidenceQuestionIds[0])!.module;
    const requirement=parse(discoveryRequirementSchema,{id:kind+'-'+String(next).padStart(3,'0'),kind,module,title:reviewed.title,description:reviewed.description,sourceQuestionIds:reviewed.evidenceQuestionIds,origin:'ai',status:reviewed.kind==='question'?'pending':'proposed',acceptanceCriteria:reviewed.acceptanceCriteria});doc.requirements.push(requirement);
   }
   const result=await this.write(tx,row,a,this.state(parse(discoveryInterviewSchema,doc)),'suggestion_'+input.decision);
   await tx.query('INSERT INTO discovery_ai_reviews(run_id,suggestion_id,decision,reviewed,actor_id,interview_revision) VALUES($1,$2,$3,$4,$5,$6)',[run.id,suggestionId,input.decision,JSON.stringify(reviewed),a.id,result.revision]);return result;
  });
 }
 async export(a:Account,id:string,query:unknown,res:Response,client=false){
  const input=parse(z.object({format:z.enum(['json','md','pdf','csv']).default('md'),kind:z.enum(['commercial','requirements','blueprint','backlog','codex','figma']).default('commercial'),audience:z.enum(['internal','client']).default(client?'client':'internal')}).strict(),query);
  if(client&&(input.audience!=='client'||input.kind!=='commercial'))throw new ForbiddenException('Solo está disponible la propuesta para cliente.');
  const row=await this.db.transaction(tx=>this.scope(tx,a,id,client)),publicOnly=client||input.audience==='client'||input.kind==='commercial';
  const projection=publicOnly?publicDiscoveryProjection(row.document):row.document;
  const documents=buildDiscoveryDocuments(row.document);
  const selected=documents[input.kind];
  if(!selected)throw new BadRequestException('Documento no disponible.');
  const content=selected.markdown;if(input.format==='csv'&&!selected.csv)throw new BadRequestException('CSV está disponible para requisitos y backlog.');
  const filename='NEXI-'+row.id.slice(0,8)+'-r'+row.revision+'-'+input.kind+'.'+input.format;
  // Client and presentation exports always use the commercial document, never internal projections.
  if(publicOnly&&input.kind!=='commercial')throw new ForbiddenException('Selecciona propuesta comercial para compartir con el cliente.');
  const bytes=input.format==='json'?Buffer.from(JSON.stringify({id:row.id,title:row.title,revision:row.revision,kind:input.kind,data:selected.data,document:projection},null,2)):input.format==='pdf'?await this.pdf.reportPdf(row.title,'NEXI-'+row.id.slice(0,8)+'-R'+row.revision,[{title:row.document.status==='approved'?'Alcance aprobado':'Documento preliminar: sujeto a validación',text:content}]):Buffer.from(input.format==='csv'?'\ufeff'+selected.csv:content);
  res.set({'Content-Type':input.format==='json'?'application/json; charset=utf-8':input.format==='pdf'?'application/pdf':input.format==='csv'?'text/csv; charset=utf-8':'text/markdown; charset=utf-8','Content-Disposition':'attachment; filename="'+filename+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).send(bytes);
 }
 async evidence(a:Account,id:string){return this.db.transaction(async tx=>{await this.scope(tx,a,id);return (await tx.query('SELECT id,question_id,filename,mime,byte_size,sha256,source_revision,created_at FROM discovery_evidence WHERE interview_id=$1 ORDER BY created_at,id',[id])).rows.map(exposeDiscoveryEvidence);});}
 async attachEvidence(a:Account,id:string,body:unknown,file?:Express.Multer.File){
  const input=parse(z.object({questionId:identifier,revision:z.coerce.number().int().positive()}).strict(),body);
  return this.db.transaction(async tx=>{
   const row=await this.scope(tx,a,id);if(row.document.status==='approved')throw new ConflictException('El alcance aprobado conserva sus evidencias. Prepara otra entrevista para agregar archivos.');
   if(row.revision!==input.revision)throw new ConflictException('La entrevista cambió. Guarda y actualiza antes de adjuntar la evidencia.');
   const question=(row.document.template as DiscoveryTemplate).questions.find(q=>q.id===input.questionId);
   if(!question||question.type!=='file'||!analyzeDiscovery(row.document).activeQuestionIds.includes(input.questionId))throw new BadRequestException('Selecciona una pregunta activa de archivos y guarda la entrevista antes de adjuntar.');
   const metadata=validateDiscoveryEvidence(file);
   const duplicate=(await tx.query('SELECT id,question_id,filename,mime,byte_size,sha256,source_revision,created_at FROM discovery_evidence WHERE interview_id=$1 AND question_id=$2 AND sha256=$3',[id,input.questionId,metadata.sha256])).rows[0];
   if(duplicate)return exposeDiscoveryEvidence(duplicate);
   const count=Number((await tx.query('SELECT count(*)::int AS n FROM discovery_evidence WHERE interview_id=$1',[id])).rows[0].n);
   if(count>=DISCOVERY_EVIDENCE_MAX_FILES)throw new BadRequestException('La entrevista ya tiene 10 archivos de evidencia.');
   const saved=(await tx.query('INSERT INTO discovery_evidence(id,interview_id,question_id,source_revision,filename,mime,byte_size,sha256,content,uploaded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,question_id,filename,mime,byte_size,sha256,source_revision,created_at',[randomUUID(),id,input.questionId,row.revision,metadata.name,metadata.mime,metadata.size,metadata.sha256,file!.buffer,a.id])).rows[0];
   await this.billing.audit(tx,'discovery_evidence_attached',id,{evidenceId:saved.id,questionId:input.questionId,sourceRevision:row.revision,sha256:metadata.sha256});
   return exposeDiscoveryEvidence(saved);
  });
 }
 async downloadEvidence(a:Account,id:string,evidenceId:string,res:Response){
  parse(uuid,evidenceId);const file=await this.db.transaction(async tx=>{await this.scope(tx,a,id);const row=(await tx.query('SELECT filename,mime,content FROM discovery_evidence WHERE interview_id=$1 AND id=$2',[id,evidenceId])).rows[0];if(!row)throw new NotFoundException('Evidencia no disponible.');return row;});
  res.set({'Content-Type':file.mime,'Content-Disposition':'attachment; filename="'+file.filename+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}).send(Buffer.from(file.content));
 }
 async publicDictationQuestion(templateId:string,templateVersion:number,questionId:string){
  const template=publicDiscoveryTemplate(await this.template(this.db,templateId,templateVersion));
  const question=template.questions.find(q=>q.id===questionId&&q.active&&['text','textarea','voice'].includes(q.type));
  if(!question)throw new BadRequestException('El dictado no está disponible para esta pregunta de la plantilla pública.');
  return question;
 }
 async dictationQuestion(a:Account,id:string,questionId:string){return this.db.transaction(async tx=>{const row=await this.scope(tx,a,id);const question=(row.document.template as DiscoveryTemplate).questions.find(q=>q.id===questionId);if(!question||!analyzeDiscovery(row.document).activeQuestionIds.includes(questionId)||!['text','textarea','voice'].includes(question.type))throw new BadRequestException('El dictado no está disponible para esta pregunta.');if(row.document.status==='approved')throw new ConflictException('El alcance aprobado es inmutable.');return question;});}
}
