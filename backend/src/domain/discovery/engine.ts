// Identical in backend/src/domain/discovery and frontend/src/lib/discovery.
import { discoveryAnswerSchema, discoveryInterviewSchema, discoveryRequirementSchema, discoveryTemplateSchema, type DiscoveryAnswer, type DiscoveryCondition, type DiscoveryInterview, type DiscoveryQuestion, type DiscoveryRequirement, type DiscoveryTemplate } from './schema';
import { DEFAULT_DISCOVERY_TEMPLATE } from './catalog';
export function createDiscoveryInterview(template:DiscoveryTemplate=DEFAULT_DISCOVERY_TEMPLATE):DiscoveryInterview{return discoveryInterviewSchema.parse({schemaVersion:1,template:structuredClone(template),answers:{},requirements:[],internalNotes:'',estimate:{},status:'draft',moduleDispositions:{}});}
export function publicDiscoveryTemplate(template:DiscoveryTemplate):DiscoveryTemplate{
 let questions=template.questions.filter(q=>q.visibility!=='internal'&&q.type!=='file'&&q.active);
 let changed=true;while(changed){const ids=new Set(questions.map(q=>q.id));const next=questions.filter(q=>[...q.visibleWhen,...q.requiredWhen].every(c=>ids.has(c.questionId)));changed=next.length!==questions.length;questions=next;}
 const ids=new Set(questions.map(q=>q.module));const modules=template.modules.filter(m=>ids.has(m.id)).map(m=>({...m,dependencies:m.dependencies.filter(id=>ids.has(id))}));
 return discoveryTemplateSchema.parse({...template,modules,questions});
}
export function hasDiscoveryValue(value:DiscoveryAnswer['value']|undefined):boolean{
 if(value===null||value===undefined)return false;if(typeof value==='string')return value.trim().length>0;
 if(Array.isArray(value))return value.length>0&&value.every(item=>typeof item==='string'?item.trim().length>0:typeof item==='object'&&item!==null&&Object.keys(item).length>0&&Object.values(item).some(cell=>typeof cell==='string'?cell.trim().length>0:typeof cell==='number'||typeof cell==='boolean'));
 return typeof value==='number'?Number.isFinite(value):typeof value==='boolean';
}
const decided=(answer:DiscoveryAnswer|undefined)=>answer&&['confirmed','proposed'].includes(answer.status)&&hasDiscoveryValue(answer.value);
export function conditionMatches(condition:DiscoveryCondition,answers:DiscoveryInterview['answers']):boolean{
 const answer=answers[condition.questionId];if(!decided(answer))return false;
 if(condition.operator==='answered')return true;
 if(condition.operator==='includes')return Array.isArray(answer.value)&&answer.value.includes(condition.value as never);
 if(condition.operator==='not_equals')return answer.value!==condition.value;
 return answer.value===condition.value;
}
export function discoverySelectedModules(interview:DiscoveryInterview):string[]{
 const answer=interview.answers['solution.modules'];const selected=decided(answer)&&Array.isArray(answer.value)?answer.value.filter((v):v is string=>typeof v==='string'):[];
 return [...new Set([...selected,...Object.entries(interview.moduleDispositions).filter(([,value])=>value==='required').map(([key])=>key)])].filter(key=>!['excluded','future'].includes(interview.moduleDispositions[key]));
}
export function activeDiscoveryQuestions(interview:DiscoveryInterview):DiscoveryQuestion[]{
 const modules=new Set(['context','quality',...discoverySelectedModules(interview)]);
 const activity=interview.answers['business.activity'],types=interview.answers['solution.types'];
 if(decided(activity)&&Array.isArray(activity.value)&&activity.value.includes('manufacture' as never))modules.add('production');
 if(decided(types)&&Array.isArray(types.value)){if(types.value.some(value=>['landing','corporate','ecommerce'].includes(String(value))))modules.add('web');if(types.value.includes('production' as never))modules.add('production');if(types.value.includes('pos' as never))modules.add('sales');}
 const map=new Map(interview.template.questions.map(q=>[q.id,q]));const cache=new Map<string,boolean>();const visiting=new Set<string>();
 function active(q:DiscoveryQuestion):boolean{
  if(cache.has(q.id))return cache.get(q.id)!;if(visiting.has(q.id))return false;visiting.add(q.id);
  const applicable=q.active&&modules.has(q.module)&&!['excluded','future'].includes(interview.moduleDispositions[q.module])&&q.visibleWhen.every(c=>{const source=map.get(c.questionId);return !!source&&active(source)&&conditionMatches(c,interview.answers);});
  visiting.delete(q.id);cache.set(q.id,applicable);return applicable;
 }
 return interview.template.questions.filter(active).sort((a,b)=>a.order-b.order);
}
export function discoveryAnswerErrors(question:DiscoveryQuestion,answer:DiscoveryAnswer|undefined):string[]{
 if(!answer||!hasDiscoveryValue(answer.value)||['pending','not_applicable','excluded','future'].includes(answer.status))return [];
 const value=answer.value,errors:string[]=[];const label=question.title;
 if(['number','money','range'].includes(question.type)&&typeof value!=='number')errors.push(`${label}: escribe un número.`);
 if(question.type==='toggle'&&typeof value!=='boolean')errors.push(`${label}: selecciona Sí o No.`);
 if(['text','textarea','date','voice'].includes(question.type)&&typeof value!=='string')errors.push(`${label}: escribe una respuesta de texto.`);
 if(['multiselect','checkboxes','list','ordered'].includes(question.type)&&!Array.isArray(value))errors.push(`${label}: se necesita una lista.`);
 if(['table','permissions','repeatable'].includes(question.type)&&(!Array.isArray(value)||value.some(item=>typeof item!=='object'||item===null)))errors.push(`${label}: completa las filas de la tabla.`);
 if(['radio','cards'].includes(question.type)&&typeof value!=='string')errors.push(`${label}: selecciona una opción.`);
 if(question.type==='file'&&typeof value!=='string'&&(!Array.isArray(value)||value.some(item=>typeof item!=='string')))errors.push(`${label}: registra referencias de archivos como texto.`);
 if(['table','permissions','repeatable'].includes(question.type)&&Array.isArray(value)){
  for(const row of value){if(typeof row!=='object'||row===null)continue;const columns=new Map(question.columns.map(column=>[column.id,column]));
   if(Object.keys(row).some(key=>!columns.has(key)))errors.push(`${label}: hay columnas desconocidas.`);
   for(const [key,cell] of Object.entries(row)){const column=columns.get(key);if(column&&((column.type==='number'&&typeof cell!=='number')||(column.type==='boolean'&&typeof cell!=='boolean')||(column.type==='text'&&typeof cell!=='string')))errors.push(`${label}: tipo de dato incorrecto en ${column.label}.`);}
   const identifying=question.columns.filter(column=>column.type!=='boolean');if(identifying.length&&!identifying.some(column=>typeof row[column.id]==='number'||(typeof row[column.id]==='string'&&String(row[column.id]).trim())))errors.push(`${label}: identifica cada fila con texto o un número.`);
  }
 }
 if(question.options.length){const allowed=new Set(question.options.map(option=>option.value));const choices=Array.isArray(value)?value:[value];if(choices.some(item=>typeof item!=='string'||!allowed.has(item)))errors.push(`${label}: hay una opción fuera del catálogo.`);}
 if(typeof value==='number'){if(question.validation.min!==undefined&&value<question.validation.min)errors.push(`${label}: el mínimo es ${question.validation.min}.`);if(question.validation.max!==undefined&&value>question.validation.max)errors.push(`${label}: el máximo es ${question.validation.max}.`);}
 if(typeof value==='string'&&question.validation.maxLength!==undefined&&value.length>question.validation.maxLength)errors.push(`${label}: la respuesta supera el máximo permitido.`);
 if(question.type==='date'&&typeof value==='string'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))))errors.push(`${label}: escribe una fecha válida.`);
 return errors;
}
function resolved(q:DiscoveryQuestion,answer:DiscoveryAnswer|undefined):boolean{return !!answer&&(['not_applicable','excluded','future'].includes(answer.status)||(answer.status==='confirmed'&&hasDiscoveryValue(answer.value)&&discoveryAnswerErrors(q,answer).length===0));}
export function activeDiscoveryRequirements(interview:DiscoveryInterview):DiscoveryRequirement[]{
 const questions=activeDiscoveryQuestions(interview),ids=new Set(questions.map(q=>q.id)),modules=new Set(questions.map(q=>q.module));return interview.requirements.filter(r=>modules.has(r.module)&&!['excluded','future'].includes(interview.moduleDispositions[r.module])&&r.sourceQuestionIds.every(id=>ids.has(id)&&interview.answers[id]?.status==='confirmed'&&hasDiscoveryValue(interview.answers[id]?.value)&&discoveryAnswerErrors(questions.find(q=>q.id===id)!,interview.answers[id]).length===0));
}
export function previewAnswerChange(interview:DiscoveryInterview,questionId:string,raw:DiscoveryAnswer){
 if(!interview.template.questions.some(q=>q.id===questionId))throw Error('La pregunta no pertenece a esta versión de la entrevista.');
 const answer=discoveryAnswerSchema.parse(raw),before=new Set(activeDiscoveryQuestions(interview).map(q=>q.id));
 const sourceChanged=JSON.stringify(interview.answers[questionId]?.value)!==JSON.stringify(answer.value)||interview.answers[questionId]?.status!==answer.status;
 const requirements=interview.requirements.map(requirement=>sourceChanged&&requirement.status==='confirmed'&&requirement.sourceQuestionIds.includes(questionId)?{...requirement,status:'proposed' as const}:requirement);
 const document:DiscoveryInterview={...interview,requirements,status:'draft',estimate:{...interview.estimate,approved:false},answers:{...interview.answers,[questionId]:answer}};
 const after=new Set(activeDiscoveryQuestions(document).map(q=>q.id));
 return {document,deactivatedAnswerIds:[...before].filter(id=>!after.has(id)&&interview.answers[id]!==undefined),activatedQuestionIds:[...after].filter(id=>!before.has(id))};
}
export function deriveDiscoveryRequirements(interview:DiscoveryInterview):DiscoveryRequirement[]{
 const covered=new Set(interview.requirements.flatMap(req=>req.sourceQuestionIds));let counter=Math.max(0,...interview.requirements.map(req=>Number(req.id.split('-')[1])||0));
 return activeDiscoveryQuestions(interview).filter(q=>q.requirement&&!q.sensitive&&!(q.type==='toggle'&&interview.answers[q.id]?.value===false)&&!covered.has(q.id)&&interview.answers[q.id]?.status==='confirmed'&&hasDiscoveryValue(interview.answers[q.id].value)).map(q=>discoveryRequirementSchema.parse({id:`${q.module==='quality'?'RNF':'RF'}-${String(++counter).padStart(3,'0')}`,kind:q.module==='quality'?'RNF':'RF',module:q.module,title:q.title,description:discoveryValueLabel(q,interview.answers[q.id].value),status:'proposed',origin:'derived',sourceQuestionIds:[q.id],acceptanceCriteria:[],actor:''}));
}
export function discoveryValueLabel(question:DiscoveryQuestion,value:DiscoveryAnswer['value']):string{
 const option=(value:string)=>question.options.find(o=>o.value===value)?.label||value;
 if(value===null)return 'Pendiente de confirmar';if(typeof value==='boolean')return value?'Sí':'No';if(Array.isArray(value))return value.map(item=>typeof item==='string'?option(item):Object.entries(item).map(([key,v])=>`${question.columns.find(c=>c.id===key)?.label||key}: ${typeof v==='boolean'?(v?'Sí':'No'):v}`).join(' · ')).join('\n');return typeof value==='string'?option(value):String(value);
}
export function calculateDiscoveryEstimate(interview:DiscoveryInterview,scenario:'basic'|'recommended'|'advanced'='recommended'){
 const active=new Set(activeDiscoveryQuestions(interview).map(q=>q.module)),requirements=new Set(activeDiscoveryRequirements(interview).filter(r=>r.status==='confirmed'&&r.priority!=='future').map(r=>r.id));
 const selected=interview.estimate.lines.filter(line=>line.scenario===scenario&&active.has(line.module)&&!['excluded','future'].includes(interview.moduleDispositions[line.module])&&line.requirementIds.every(id=>requirements.has(id)));
 const excludedLineIds=interview.estimate.lines.filter(line=>line.scenario===scenario&&!selected.includes(line)).map(line=>line.id);
 const unknownInternalPeriods=new Set<string>();
 const periods={once:{min:0,max:0,internalMin:0,internalMax:0},monthly:{min:0,max:0,internalMin:0,internalMax:0},yearly:{min:0,max:0,internalMin:0,internalMax:0}};
 const pendingLineIds:string[]=[];
 const components=selected.map(line=>{
  const hours=line.hoursMin!==null&&line.hoursMax!==null;
  const configured=line.mode==='hours'?hours&&line.rate!==null:line.fixedPrice!==null;
  if(!configured)pendingLineIds.push(line.id);
  const baseMin=!configured?null:line.mode==='hours'?line.hoursMin!*line.rate!*line.complexity:line.fixedPrice!*line.complexity;
  const baseMax=!configured?null:line.mode==='hours'?line.hoursMax!*line.rate!*line.complexity:line.fixedPrice!*line.complexity;
  if(!hours||line.internalRate===null)unknownInternalPeriods.add(line.recurrence);
  const internalMin=hours&&line.internalRate!==null?line.hoursMin!*line.internalRate*line.complexity:0,internalMax=hours&&line.internalRate!==null?line.hoursMax!*line.internalRate*line.complexity:0;
  const period=periods[line.recurrence];period.min+=baseMin??0;period.max+=baseMax??0;period.internalMin+=internalMin;period.internalMax+=internalMax;
  return {id:line.id,title:line.title,recurrence:line.recurrence,baseMin,baseMax,internalMin,internalMax};
 });
 const round=(value:number)=>Math.round((value+Number.EPSILON)*100)/100;
 const factor=(1+interview.estimate.contingencyPercent/100)/(1-interview.estimate.marginPercent/100)*(1-interview.estimate.discountPercent/100)*(1+interview.estimate.taxPercent/100);
 const totals=Object.fromEntries(Object.entries(periods).map(([period,value])=>[period,{...value,min:round(value.min*factor),max:round(value.max*factor),internalMin:unknownInternalPeriods.has(period)?null:round(value.internalMin),internalMax:unknownInternalPeriods.has(period)?null:round(value.internalMax)}])) as Record<'once'|'monthly'|'yearly',{min:number;max:number;internalMin:number|null;internalMax:number|null}>;
 return {currency:interview.estimate.currency,scenario,configured:selected.length>0&&pendingLineIds.length===0&&excludedLineIds.length===0,pendingLineIds,excludedLineIds,components,totals,formula:'base × (1 + contingencia) ÷ (1 − margen) × (1 − descuento) × (1 + impuesto)'};
}
export function analyzeDiscovery(interview:DiscoveryInterview){
 const activeQuestions=activeDiscoveryQuestions(interview),ids=new Set(activeQuestions.map(q=>q.id));const byModule:Record<string,{percentage:number,answered:number,total:number,pending:number}>={};
 const blockers:string[]=[],pendingQuestionIds:string[]=[],dependencyWarnings:string[]=[],errors:string[]=[];
 const moduleWeights:Record<string,{total:number,completed:number}>={};
 let weight=0,completed=0,answered=0;const requiredQuestionIds:string[]=[];
 for(const q of activeQuestions){const answer=interview.answers[q.id],complete=resolved(q,answer),w=q.importance==='critical'?3:q.importance==='important'?2:1;const required=q.required||(q.requiredWhen.length>0&&q.requiredWhen.every(c=>conditionMatches(c,interview.answers)));
  const module=byModule[q.module]??={percentage:0,answered:0,total:0,pending:0};const moduleWeight=moduleWeights[q.module]??={total:0,completed:0};moduleWeight.total+=w;module.total++;weight+=w;if(complete){completed+=w;moduleWeight.completed+=w;answered++;module.answered++;}else{module.pending++;pendingQuestionIds.push(q.id);}const invalid=discoveryAnswerErrors(q,answer);errors.push(...invalid);
  if(required){requiredQuestionIds.push(q.id);if(!complete)blockers.push(`${q.importance==='critical'?'Decisión crítica':'Respuesta requerida'}: ${q.title}`);}if(invalid.length)blockers.push(...invalid);
 }
 for(const [id,module] of Object.entries(byModule))module.percentage=moduleWeights[id].total?Math.round(moduleWeights[id].completed/moduleWeights[id].total*100):0;
 const selected=discoverySelectedModules(interview);
 for(const module of interview.template.modules.filter(m=>selected.includes(m.id)))for(const dependency of module.dependencies)if(!selected.includes(dependency)&&!['excluded','future'].includes(interview.moduleDispositions[dependency]))dependencyWarnings.push(`${module.name}: validar dependencia con ${interview.template.modules.find(m=>m.id===dependency)?.name||dependency}.`);
 blockers.push(...dependencyWarnings);
 const requirements=activeDiscoveryRequirements(interview),inactiveRequirementIds=interview.requirements.filter(r=>!requirements.includes(r)).map(r=>r.id),requirementBlockers:string[]=[];
 const activeModules=new Set(activeQuestions.map(q=>q.module));
 for(const requirement of interview.requirements)if(requirement.status==='confirmed'&&requirement.priority!=='future'&&!activeModules.has(requirement.module)&&!['excluded','future'].includes(interview.moduleDispositions[requirement.module])&&requirement.sourceQuestionIds.every(id=>ids.has(id)&&interview.answers[id]?.status==='confirmed'))requirementBlockers.push(`${requirement.id}: activa su módulo o excluye explícitamente este requerimiento antes de aprobar.`);
 for(const requirement of requirements.filter(r=>r.priority!=='future'&&!['excluded','future','not_applicable'].includes(r.status))){if(!requirement.description.trim())requirementBlockers.push(`${requirement.id}: falta descripción.`);if(requirement.status!=='confirmed')requirementBlockers.push(`${requirement.id}: requiere confirmación.`);if(!requirement.acceptanceCriteria.length)requirementBlockers.push(`${requirement.id}: faltan criterios de aceptación.`);if(['RF','HU','CU'].includes(requirement.kind)&&!requirement.actor.trim())requirementBlockers.push(`${requirement.id}: falta responsable o actor.`);}
 if(!requirements.some(r=>r.status==='confirmed'&&r.priority!=='future'))requirementBlockers.push('Falta revisar y confirmar al menos un requerimiento con trazabilidad.');
 const estimate=calculateDiscoveryEstimate(interview);const canApprove=blockers.length===0&&requirementBlockers.length===0&&estimate.configured;
 const readyForEstimate=blockers.length===0,readyForApproval=canApprove;
 const status:DiscoveryInterview['status']=interview.status==='approved'&&canApprove?'approved':canApprove?'ready_approval':readyForEstimate?(requirementBlockers.length?'pending_validation':'ready_estimate'):answered?'incomplete':'draft';
 return {activeQuestions,activeQuestionIds:[...ids],inactiveAnswerIds:Object.keys(interview.answers).filter(id=>!ids.has(id)),inactiveRequirementIds,percentage:weight?Math.round(completed/weight*100):0,byModule,answered,total:activeQuestions.length,requiredQuestionIds,pendingQuestionIds,blockers,requirementBlockers,errors,dependencyWarnings,canApprove,readyForEstimate,readyForApproval,status,estimate};
}
export function publicDiscoveryProjection(interview:DiscoveryInterview){
 const template=publicDiscoveryTemplate(interview.template),allowed=new Set(template.questions.map(q=>q.id));
 const answers=Object.fromEntries(Object.entries(interview.answers).filter(([id])=>allowed.has(id)).map(([id,answer])=>[id,{value:answer.value,status:answer.status,origin:answer.origin}]));
 const requirements=activeDiscoveryRequirements(interview).filter(r=>r.status==='confirmed'&&r.priority!=='future'&&r.sourceQuestionIds.every(id=>allowed.has(id))).map(r=>({id:r.id,kind:r.kind,module:r.module,title:r.title,description:r.description,acceptanceCriteria:r.acceptanceCriteria,status:r.status,sourceQuestionIds:r.sourceQuestionIds}));
 const calculation=calculateDiscoveryEstimate(interview);
 const commercial=interview.status==='approved'&&interview.estimate.approved&&calculation.configured?{currency:calculation.currency,once:{min:calculation.totals.once.min,max:calculation.totals.once.max},monthly:{min:calculation.totals.monthly.min,max:calculation.totals.monthly.max},yearly:{min:calculation.totals.yearly.min,max:calculation.totals.yearly.max},paymentTerms:interview.estimate.paymentTerms,timeline:interview.estimate.timeline,support:interview.estimate.support,validity:interview.estimate.validity}:null;
 return {schemaVersion:1,template,answers,requirements,status:interview.status,commercial};
}

