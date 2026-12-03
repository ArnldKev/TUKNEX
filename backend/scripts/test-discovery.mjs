import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),temporary=await mkdtemp(path.join(tmpdir(),'tuknex-discovery-'));
require('dotenv').config=()=>({parsed:{}});
for(const key of ['DATABASE_URL','RESEND_API_KEY','SMS_API_KEY','VERIFICATION_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD'])delete process.env[key];
Object.assign(process.env,{NODE_ENV:'test',BILLING_MODE:'local-demo',DATA_DIR:temporary,SEED_DEMO_DATA:'false',CONTACT_VERIFICATION_ENABLED:'false',REQUIRE_EMAIL_VERIFICATION:'false',REQUIRE_PHONE_VERIFICATION:'false',CORS_ORIGINS:'http://127.0.0.1:3000',NEXI_AI_ENABLED:'true',NEXI_AI_PROVIDER:'groq',NEXI_AI_MODEL:'openai/gpt-oss-120b',GROQ_API_KEY:'synthetic-discovery-provider-no-network',NEXI_AUDIO_ENABLED:'false',TRUST_PROXY_HOPS:'0'});
const output=process.env.TUKNEX_TEST_DIST||'../dist';
const {createApp}=require(output+'/main.js'),{Database}=require(output+'/database/database.js'),{provisionAdmin}=require(output+'/auth/private-admin.js');
const {discoveryTemplateSchema,discoveryRequirementSchema,discoveryEstimateSchema}=require(output+'/domain/discovery/index.js');
require('@nestjs/common').Logger.overrideLogger(false);
const origin='http://127.0.0.1:3000',password='Synthetic-Discovery-2026!',realFetch=globalThis.fetch;
let app,db,base,checks=0,providerCalls=0,providerMode='valid',captured=[],audioCalls=0;
const providerReport={summary:'Necesidad de un catálogo revisable.',suggestions:[{id:'catalog',kind:'requirement',title:'Consultar productos',description:'El cliente puede consultar productos disponibles.',module:'context',evidenceQuestionIds:['goal'],acceptanceCriteria:['Dado un producto publicado, cuando se abre el catálogo, aparece su información.']}],ambiguities:[],pendingDecisions:[]};
globalThis.fetch=async(input,options)=>{const url=String(input);if(url==='https://api.groq.com/openai/v1/audio/transcriptions'){audioCalls++;assert.ok(options.body instanceof FormData);assert.equal(options.body.has('questionId'),false);return Response.json({text:'Quiero mostrar productos sin pagos en línea.',duration:8,segments:[{no_speech_prob:0.01}]});}if(url==='https://api.groq.com/openai/v1/chat/completions'){providerCalls++;captured.push(JSON.parse(options.body));const report=providerMode==='invalid'?{...providerReport,suggestions:[{...providerReport.suggestions[0],evidenceQuestionIds:['not-a-question']}]}:providerReport;return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(report)}}]}),{headers:{'Content-Type':'application/json'}});}if(!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw Error('External network blocked by discovery test');return realFetch(input,options);};
const check=(condition,message)=>{assert.ok(condition,message);checks++;};
async function call(route,cookie='',body,status=body===undefined?200:201,method=body===undefined?'GET':'POST'){
 const response=await realFetch(base+'/api/'+route,{method,headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(60000)});
 assert.equal(response.status,status,route+' '+(response.status===status?'':await response.clone().text()));checks++;const type=response.headers.get('content-type')||'';
 return {data:type.includes('json')?await response.json():type.includes('pdf')?Buffer.from(await response.arrayBuffer()):await response.text(),cookie:response.headers.get('set-cookie')?.split(';')[0]||'',headers:response.headers};
}
function audioUpload(overrides={}){
 const fields={templateId:'test-discovery',templateVersion:'1',questionId:'goal',consent:'true',policyVersion:'2026-10-25-field-dictation-v1',...overrides};
 const data=new FormData();for(const [key,value] of Object.entries(fields))data.append(key,value);
 const wav=Buffer.alloc(44);wav.write('RIFF',0);wav.write('WAVE',8);data.append('file',new Blob([wav],{type:'audio/wav'}),'synthetic.wav');return data;
}
async function publicDictate(fields={},status=201,requestOrigin=origin){
 const response=await realFetch(base+'/api/discovery/dictate',{method:'POST',headers:requestOrigin?{Origin:requestOrigin}:{},body:audioUpload(fields)});
 assert.equal(response.status,status,'public dictation: '+(response.status===status?'':await response.clone().text()));checks++;return response.json();
}
const answer=(value,status='confirmed')=>({value,status,origin:'administrator',evidence:[]});
const team='team/discovery-interviews',account='account/discovery-interviews';
try{
 app=await createApp();await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(Database);
 const publicTemplates=(await call('discovery/templates')).data;check(publicTemplates.length>0,'public seed exists');check(publicTemplates.every(t=>t.questions.every(q=>q.visibility!=='internal')),'internal questions never public');
 await call(team,'',undefined,401);
 await provisionAdmin(db,{name:'Synthetic owner',email:'owner-discovery@example.test',password});
 const admin=await call('auth/login','',{email:'owner-discovery@example.test',password});
 const client=await call('auth/register','',{name:'Synthetic client',email:'client-discovery@example.test',password,phone:'900000011',dni:'00000011',privacyConsent:true});
 const outsider=await call('auth/register','',{name:'Other client',email:'other-discovery@example.test',password,phone:'900000012',dni:'00000012',privacyConsent:true});
 const staff=(await call('team/members',admin.cookie,{name:'Synthetic analyst',email:'analyst-discovery@example.test',password})).data;
 const otherStaff=(await call('team/members',admin.cookie,{name:'Other analyst',email:'other-analyst-discovery@example.test',password})).data;
 const analyst=await call('auth/login','',{email:'analyst-discovery@example.test',password});
 const analystOther=await call('auth/login','',{email:'other-analyst-discovery@example.test',password});
 await call(team,client.cookie,undefined,403);
 const assignees=(await call(team+'/assignees',admin.cookie)).data;check(assignees.some(user=>user.id===staff.id)&&assignees.every(user=>user.active),'assignment directory contains active subadmins');await call(team+'/assignees',analyst.cookie,undefined,403);
 const template=discoveryTemplateSchema.parse({id:'test-discovery',version:1,name:'Entrevista sintética',description:'Datos aislados de prueba.',modules:[{id:'context',name:'Contexto',description:'Contexto',icon:'compass'}],questions:[
  {id:'goal',module:'context',stage:'context',title:'Objetivo',type:'textarea',required:true,importance:'critical',order:1},
  {id:'with_catalog',module:'context',stage:'context',title:'¿Catálogo?',type:'toggle',order:2,requirement:false},
  {id:'catalog_detail',module:'context',stage:'context',title:'Detalle de catálogo',type:'textarea',visibleWhen:[{questionId:'with_catalog',operator:'equals',value:true}],order:3},
  {id:'internal_plan',module:'context',stage:'context',title:'PRIVATE_QUESTION',type:'textarea',visibility:'internal',order:4},
 ]});
 await call('admin/discovery-templates',analyst.cookie,{template},403);
 const {DiscoveryService}=require(output+'/discovery/discovery.service.js');
 const lostInsertRace=new DiscoveryService({transaction:fn=>fn({query:async(sql)=>sql.includes('FROM usuarios')?{rows:[{rol:'admin',activo:true}]}:{rows:[]}})},null,null,null);
 await assert.rejects(lostInsertRace.saveTemplate({id:randomUUID(),role:'admin'},{template}),error=>error.getStatus?.()===409);checks++;

 let draft=(await call('admin/discovery-templates',admin.cookie,{template})).data;
 const published=(await call('admin/discovery-templates/test-discovery/publish',admin.cookie,{revision:draft.revision})).data;
 check(published.template.version===1,'first published custom template gets version one');
 await publicDictate({},503);check(audioCalls===0,'disabled dictation makes no provider call');
 process.env.NEXI_AUDIO_ENABLED='true';
 await publicDictate({},403,'https://untrusted.example.test');await publicDictate({},403,'');
 await publicDictate({consent:'false'},400);await publicDictate({policyVersion:'old'},400);
 await publicDictate({templateVersion:'999'},409);await publicDictate({questionId:'internal_plan'},400);await publicDictate({questionId:'missing'},400);await publicDictate({questionId:'with_catalog'},400);
 check(audioCalls===0,'origin, consent, pinned version and public field whitelist rejected before provider');
 const transcript=await publicDictate();check(audioCalls===1&&transcript.text.includes('sin pagos'),'public question dictation uses real adapter with simulated transcription');
 check((await db.query('SELECT count(*)::int AS n FROM discovery_interviews')).rows[0].n===0,'public transcription never stores an interview or answers');
 process.env.NEXI_AUDIO_ENABLED='false';

 const clientInput={templateId:template.id,templateVersion:1,title:'Proyecto cliente sintético',answers:{goal:{...answer('Consultar productos'),origin:'client'}},consent:true,idempotencyKey:randomUUID()};
 await call(account,client.cookie,{...clientInput,consent:false},400);
 await call(account,client.cookie,{...clientInput,templateVersion:999},409);
 await call(account,client.cookie,{...clientInput,answers:{internal_plan:answer('NO PUBLIC')}},400);
 await call(account,client.cookie,{...clientInput,answers:{with_catalog:answer('invalid boolean')}},400);
 const submitted=(await call(account,client.cookie,clientInput)).data;
 check(submitted.document.template.questions.every(q=>q.visibility!=='internal'),'submitted client document is sanitized');
 check(!JSON.stringify(submitted).includes('PRIVATE_QUESTION'),'client analysis does not leak private questions');
 check((await call(account,client.cookie,clientInput)).data.id===submitted.id,'submission is idempotent');
 await call(account,client.cookie,{...clientInput,title:'changed payload'},409);
 await call(account+'/'+submitted.id,outsider.cookie,undefined,404);
 await call(account+'/'+submitted.id+'/export?format=json&kind=requirements&audience=internal',client.cookie,undefined,403);
 const linked=(await call(team+'/'+submitted.id,admin.cookie)).data;
 let assigned=(await call(team+'/'+submitted.id,admin.cookie,{revision:linked.revision,document:linked.document,assigneeId:staff.id},200,'PATCH')).data;
 await call(team+'/'+submitted.id,analystOther.cookie,undefined,404);
 await call(team+'/'+submitted.id,analyst.cookie);
 await call(team+'/'+submitted.id,analyst.cookie,{revision:assigned.revision,document:assigned.document,assigneeId:otherStaff.id},403,'PATCH');
 let work=(await call(team,analyst.cookie,{templateId:template.id,title:'Entrevista equipo',idempotencyKey:randomUUID()})).data;
 check(work.assigneeId===staff.id,'subadmin receives own assignment');
 await call(team+'/'+work.id,analystOther.cookie,undefined,404);
 const originalRevision=work.revision;
 work.document.answers={goal:answer('Consultar productos'),with_catalog:answer(true),catalog_detail:answer('Fotos y disponibilidad'),internal_plan:answer('PRIVATE_INTERNAL_ANSWER')};work.document.internalNotes='PRIVATE_MARGIN_NOTES';
 work=(await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:work.document},200,'PATCH')).data;
 await call(team+'/'+work.id,analyst.cookie,{revision:originalRevision,document:work.document},409,'PATCH');
 const deactivated=structuredClone(work.document);deactivated.answers.with_catalog=answer(false);delete deactivated.answers.catalog_detail;
 await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:deactivated},409,'PATCH');
 work=(await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:deactivated,confirmDeactivation:true},200,'PATCH')).data;
 check(work.document.answers.catalog_detail.value==='Fotos y disponibilidad','inactive answers retained as history');check(work.analysis.inactiveAnswerIds.includes('catalog_detail'),'inactive answer outside scope');
 const templateMutation=structuredClone(work.document);templateMutation.template.name='tampered';await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:templateMutation},400,'PATCH');
 await call(team+'/'+work.id+'/approve',analyst.cookie,{revision:work.revision},403);
 await call(team+'/'+work.id+'/approve',admin.cookie,{revision:work.revision},409);
 await db.query('DELETE FROM cotizador_ia_cuotas');providerMode='invalid';await call(team+'/'+work.id+'/analyze',analyst.cookie,{revision:work.revision,consent:true,policyVersion:'nexi-discovery-2026-11-28'},502);
 check((await db.query('SELECT count(*)::int AS n FROM discovery_ai_runs')).rows[0].n===0,'invalid AI evidence persists no run');
 await db.query('DELETE FROM cotizador_ia_cuotas');providerMode='valid';
 const run=(await call(team+'/'+work.id+'/analyze',analyst.cookie,{revision:work.revision,consent:true,policyVersion:'nexi-discovery-2026-11-28'})).data;
 check(!JSON.stringify(captured).includes('PRIVATE_MARGIN_NOTES'),'private notes excluded from provider');check(run.report.suggestions.length===1,'validated suggestion persisted');
 work=(await call(team+'/'+work.id+'/suggestions/catalog/review',analyst.cookie,{revision:work.revision,runId:run.id,decision:'accepted'})).data;
 check(work.document.requirements[0].status==='proposed','accepting AI never confirms client scope automatically');
 await call(team+'/'+work.id+'/suggestions/catalog/review',analyst.cookie,{revision:work.revision,runId:run.id,decision:'accepted'},409);
 const req=work.document.requirements[0];work.document.requirements=[discoveryRequirementSchema.parse({...req,status:'confirmed',actor:'Cliente',acceptanceCriteria:['Al consultar el catálogo se muestra un producto publicado.']})];
 work.document.estimate=discoveryEstimateSchema.parse({lines:[{id:'catalog_line',title:'Catálogo',module:'context',requirementIds:[req.id],category:'backend',mode:'hours',hoursMin:8,hoursMax:12,rate:100,internalRate:45}],marginPercent:20,paymentTerms:'Pago por entregables',timeline:'Plazo por acordar'});
 work=(await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:work.document},200,'PATCH')).data;
 check(work.analysis.canApprove,'complete traced scope and configured pricing can be approved');
 const changedEvidence=structuredClone(work.document);changedEvidence.answers.goal=answer('Consultar catálogo y solicitar información');
 work=(await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:changedEvidence},200,'PATCH')).data;
 check(work.document.requirements[0].status==='proposed'&&!work.analysis.canApprove,'changed source invalidates confirmed requirement');
 await call(team+'/'+work.id+'/approve',admin.cookie,{revision:work.revision},409);
 work.document.requirements[0].status='confirmed';
 work=(await call(team+'/'+work.id,analyst.cookie,{revision:work.revision,document:work.document},200,'PATCH')).data;
 check(work.analysis.canApprove,'explicit review of revised evidence restores approval eligibility');

 const clientExport=(await call(team+'/'+work.id+'/export?format=json&kind=commercial&audience=client',analyst.cookie)).data;
 check(!JSON.stringify(clientExport).includes('PRIVATE_'),'client projection excludes notes and internal answers');check(!JSON.stringify(clientExport).includes('internalRate')&&!JSON.stringify(clientExport).includes('marginPercent'),'client export excludes internal costing');
 check(clientExport.document.commercial===null,'unapproved prices not presented as final');check(clientExport.kind==='commercial'&&clientExport.data.issuer==='TUKNEX','JSON includes selected deliverable data');
 const approved=(await call(team+'/'+work.id+'/approve',admin.cookie,{revision:work.revision})).data;
 check(approved.document.status==='approved'&&approved.document.estimate.approved,'admin action creates approved state');
 await call(team+'/'+work.id,analyst.cookie,{revision:approved.revision,document:{...approved.document,status:'draft',estimate:{...approved.document.estimate,approved:false}}},409,'PATCH');
 const approval=(await db.query('SELECT * FROM discovery_approvals WHERE interview_id=$1',[work.id])).rows[0];check(approval.sha256.length===64,'approval snapshot hashed');
 await assert.rejects(db.query('UPDATE discovery_approvals SET title=$2 WHERE interview_id=$1',[work.id,'mutated']),/immutable/);checks++;
 await assert.rejects(db.query('DELETE FROM discovery_interview_versions WHERE interview_id=$1',[work.id]),/immutable/);checks++;
 await assert.rejects(db.query('UPDATE discovery_template_versions SET document=$2 WHERE template_id=$1',[template.id,JSON.stringify(template)]),/immutable/);checks++;
 const clone=(await call(team+'/'+work.id+'/clone',analyst.cookie,{idempotencyKey:randomUUID()})).data;
 check(Object.keys(clone.document.answers).length===0&&clone.document.internalNotes===''&&clone.clientId===null&&clone.document.requirements.length===0&&clone.document.estimate.lines.length===0,'clone never copies customer data, notes or terms');
 for(const kind of ['commercial','requirements','blueprint','backlog','codex','figma']){const md=(await call(team+'/'+work.id+'/export?format=md&kind='+kind,admin.cookie)).data;check(md.length>30,'markdown document '+kind);}
 for(const kind of ['requirements','backlog']){const csv=await call(team+'/'+work.id+'/export?format=csv&kind='+kind,admin.cookie);check(csv.headers.get('content-type').includes('text/csv')&&csv.data.includes(req.id),'CSV document '+kind);}
 await call(team+'/'+work.id+'/export?format=csv&kind=commercial',admin.cookie,undefined,400);
 const pdf=(await call(team+'/'+work.id+'/export?format=pdf&kind=commercial',admin.cookie)).data;check(pdf.subarray(0,4).toString()==='%PDF','PDF actually generated');
 const archived=(await call(team+'/'+work.id+'/versions/'+originalRevision,admin.cookie)).data;check(Object.keys(archived.document.answers).length===0,'initial revision unchanged');
 const templateDraft=(await call('admin/discovery-templates',admin.cookie)).data.find(t=>t.template.id===template.id);templateDraft.template.name='Plantilla editada';draft=(await call('admin/discovery-templates',admin.cookie,{template:templateDraft.template,revision:templateDraft.revision})).data;
 const republished=(await call('admin/discovery-templates/test-discovery/publish',admin.cookie,{revision:draft.revision})).data;check(republished.template.version===2,'publishing creates new immutable template version');
 const oldClient=(await call(account,client.cookie,{...clientInput,idempotencyKey:randomUUID(),title:'Sesión antigua conservada'})).data;check(oldClient.document.template.version===1,'client submit honors pinned old published version');
 check((await call(team+'/'+approved.id,admin.cookie)).data.document.template.name==='Entrevista sintética','existing interviews pin old template snapshot');
 const price=(await call('admin/discovery-pricing',admin.cookie)).data;await call('admin/discovery-pricing',analyst.cookie,undefined,403);await call('admin/discovery-pricing',admin.cookie,{revision:price.revision,configuration:{...price.configuration,currency:'USD'}},200,'PATCH');
 check((await db.query('SELECT count(*)::int AS n FROM solicitudes_cotizacion')).rows[0].n===0,'legacy quote requests untouched');
 console.log(JSON.stringify({ok:true,checks,providerCalls,audioCalls,temporaryDatabase:true,externalNetworkBlocked:true}));
}finally{globalThis.fetch=realFetch;if(app)await app.close();const resolved=path.resolve(temporary);if(path.dirname(resolved)!==path.resolve(tmpdir())||!path.basename(resolved).startsWith('tuknex-discovery-'))throw Error('Unexpected test data directory');await rm(resolved,{recursive:true,force:true});}
