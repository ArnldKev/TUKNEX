// Identical in backend/src/domain/discovery and frontend/src/lib/discovery.
import { z } from 'zod';
const id = z.string().regex(/^[a-z][a-z0-9_.-]{0,99}$/);
const text = z.string().max(8000);
export const discoveryAnswerStatusSchema = z.enum(['confirmed','proposed','ai_suggested','pending','not_applicable','excluded','future']);
export const discoveryAnswerSchema = z.object({
 value:z.union([text,z.number().finite(),z.boolean(),z.array(z.string().max(2000)).max(100),z.array(z.record(z.string().max(100),z.union([text,z.number().finite(),z.boolean()]))).max(100)]).nullable(),
 status:discoveryAnswerStatusSchema, origin:z.enum(['client','administrator','ai','imported','voice']),
 evidence:z.array(z.string().max(1000)).max(20).default([]), updatedAt:z.string().max(40).optional(),
}).strict();
export const discoveryConditionSchema=z.object({questionId:id,operator:z.enum(['equals','not_equals','includes','answered']),value:z.union([z.string().max(200),z.number().finite(),z.boolean()]).optional()}).strict();
const optionSchema=z.object({value:z.string().min(1).max(200),label:z.string().min(1).max(200),description:z.string().max(500).optional()}).strict();
const columnSchema=z.object({id:id,label:z.string().min(1).max(150),type:z.enum(['text','number','boolean']).default('text')}).strict();
export const discoveryQuestionSchema=z.object({
 id,module:id,stage:z.enum(['context','diagnosis','solution','processes','security','validation']),title:z.string().min(1).max(240),
 description:z.string().max(1000).default(''),help:z.string().max(1500).default(''),examples:z.array(z.string().max(500)).max(8).default([]),
 type:z.enum(['cards','radio','checkboxes','toggle','multiselect','number','money','range','date','text','textarea','table','permissions','list','ordered','file','voice','repeatable']),
 options:z.array(optionSchema).max(100).default([]),columns:z.array(columnSchema).max(30).default([]),
 required:z.boolean().default(false),importance:z.enum(['normal','important','critical']).default('normal'),
 visibleWhen:z.array(discoveryConditionSchema).max(20).default([]),requiredWhen:z.array(discoveryConditionSchema).max(20).default([]),
 visibility:z.enum(['client','internal','both']).default('both'),active:z.boolean().default(true),order:z.number().int().min(0),
 validation:z.object({min:z.number().optional(),max:z.number().optional(),maxLength:z.number().int().min(1).max(8000).optional()}).strict().default({}),
 requirement:z.boolean().default(true),sensitive:z.boolean().default(false),
}).strict().superRefine((question,ctx)=>{
 if(new Set(question.options.map(option=>option.value)).size!==question.options.length)ctx.addIssue({code:'custom',message:'Cada opción de la pregunta debe tener un valor único.'});
 if(new Set(question.columns.map(column=>column.id)).size!==question.columns.length)ctx.addIssue({code:'custom',message:'Cada columna de la pregunta debe tener un identificador único.'});
});
export const discoveryModuleSchema=z.object({id,name:z.string().min(1).max(100),description:z.string().max(500),icon:z.string().max(40),dependencies:z.array(id).max(20).default([])}).strict();
export const discoveryTemplateSchema=z.object({
 id,version:z.number().int().positive(),name:z.string().min(1).max(120),description:z.string().max(1000),
 modules:z.array(discoveryModuleSchema).min(1).max(50),questions:z.array(discoveryQuestionSchema).min(1).max(500),
}).strict().superRefine((template,ctx)=>{
 const questionIds=new Set<string>();const moduleIds=new Set(template.modules.map(m=>m.id));
 if(moduleIds.size!==template.modules.length)ctx.addIssue({code:'custom',message:'Los módulos deben tener identificadores únicos.'});
 for(const q of template.questions){if(questionIds.has(q.id))ctx.addIssue({code:'custom',message:`Pregunta duplicada: ${q.id}`});questionIds.add(q.id);if(!moduleIds.has(q.module))ctx.addIssue({code:'custom',message:`Módulo desconocido: ${q.module}`});}
 const graph=new Map(template.questions.map(q=>[q.id,[...q.visibleWhen,...q.requiredWhen].map(c=>c.questionId)]));
 for(const q of template.questions){for(const condition of [...q.visibleWhen,...q.requiredWhen])if(!questionIds.has(condition.questionId)||condition.questionId===q.id)ctx.addIssue({code:'custom',message:`Dependencia inválida en ${q.id}`});}
 const visiting=new Set<string>(),visited=new Set<string>();
 function visit(key:string):boolean{if(visiting.has(key))return false;if(visited.has(key))return true;visiting.add(key);for(const dependency of graph.get(key)||[])if(!visit(dependency))return false;visiting.delete(key);visited.add(key);return true;}
 if(template.questions.some(q=>!visit(q.id)))ctx.addIssue({code:'custom',message:'Las dependencias de preguntas contienen un ciclo.'});
 for(const module of template.modules)if(module.dependencies.some(dep=>!moduleIds.has(dep)||dep===module.id))ctx.addIssue({code:'custom',message:`Dependencia de módulo inválida: ${module.id}`});
});
export const discoveryRequirementSchema=z.object({
 id:z.string().regex(/^(RF|RNF|RN|HU|CU|RSK)-[0-9]{3,6}$/),kind:z.enum(['RF','RNF','RN','HU','CU','RSK']),module:id,title:z.string().min(1).max(240),description:text,
 actor:z.string().max(500).default(''),preconditions:z.array(text).max(30).default([]),trigger:z.string().max(1000).default(''),
 mainFlow:z.array(text).max(40).default([]),alternatives:z.array(text).max(30).default([]),exceptions:z.array(text).max(30).default([]),
 data:z.array(text).max(40).default([]),validations:z.array(text).max(30).default([]),businessRules:z.array(text).max(30).default([]),dependencies:z.array(z.string().max(100)).max(40).default([]),
 priority:z.enum(['must','should','could','future']).default('should'),acceptanceCriteria:z.array(z.string().trim().min(1).max(2000)).max(30).default([]),
 status:discoveryAnswerStatusSchema.default('proposed'),sourceQuestionIds:z.array(id).min(1).max(30),origin:z.enum(['administrator','ai','derived']).default('derived'),
}).strict().superRefine((requirement,ctx)=>{if(!requirement.id.startsWith(requirement.kind+'-'))ctx.addIssue({code:'custom',message:'El código debe corresponder al tipo de requerimiento.'});});
export const discoveryEstimateLineSchema=z.object({
 id,title:z.string().min(1).max(240),module:id,requirementIds:z.array(z.string().max(100)).max(40).default([]),
 category:z.enum(['ux','frontend','backend','qa','security','migration','deployment','training','documentation','maintenance','third_party','other']).default('backend'),
 mode:z.enum(['hours','fixed','module','package']).default('hours'),hoursMin:z.number().min(0).max(100000).nullable().default(null),hoursMax:z.number().min(0).max(100000).nullable().default(null),
 rate:z.number().min(0).max(10000000).nullable().default(null),internalRate:z.number().min(0).max(10000000).nullable().default(null),fixedPrice:z.number().min(0).max(100000000).nullable().default(null),
 complexity:z.number().min(0.1).max(10).default(1),complexityReason:z.string().max(1000).default(''),
 recurrence:z.enum(['once','monthly','yearly']).default('once'),scenario:z.enum(['basic','recommended','advanced']).default('recommended'),
}).strict().superRefine((line,ctx)=>{if(line.hoursMin!==null&&line.hoursMax!==null&&line.hoursMax<line.hoursMin)ctx.addIssue({code:'custom',message:'El máximo de horas debe ser mayor o igual al mínimo.'});if(line.complexity!==1&&!line.complexityReason.trim())ctx.addIssue({code:'custom',message:'Justifica el factor de complejidad.'});});
export const discoveryEstimateSchema=z.object({currency:z.string().regex(/^[A-Z]{3}$/).default('PEN'),lines:z.array(discoveryEstimateLineSchema).max(300).default([]),marginPercent:z.number().min(0).max(95).default(0),contingencyPercent:z.number().min(0).max(100).default(0),discountPercent:z.number().min(0).max(100).default(0),taxPercent:z.number().min(0).max(100).default(0),paymentTerms:text.default(''),timeline:text.default(''),support:text.default(''),validity:text.default(''),approved:z.boolean().default(false)}).strict();
export const discoveryInterviewSchema=z.object({schemaVersion:z.literal(1),template:discoveryTemplateSchema,answers:z.record(id,discoveryAnswerSchema),requirements:z.array(discoveryRequirementSchema).max(500).default([]),internalNotes:z.string().max(30000).default(''),estimate:discoveryEstimateSchema,status:z.enum(['draft','incomplete','pending_validation','ready_estimate','ready_approval','approved']).default('draft'),moduleDispositions:z.record(id,z.enum(['required','recommended','optional','future','excluded'])).default({})}).strict().superRefine((interview,ctx)=>{
 const ids=new Set(interview.template.questions.map(q=>q.id));const modules=new Set(interview.template.modules.map(m=>m.id));
 for(const key of Object.keys(interview.answers))if(!ids.has(key))ctx.addIssue({code:'custom',message:`Respuesta fuera de la plantilla: ${key}`});
 for(const key of Object.keys(interview.moduleDispositions))if(!modules.has(key))ctx.addIssue({code:'custom',message:`Módulo fuera de la plantilla: ${key}`});
 const requirements=new Set<string>();for(const req of interview.requirements){if(requirements.has(req.id))ctx.addIssue({code:'custom',message:`Requerimiento duplicado: ${req.id}`});requirements.add(req.id);if(!modules.has(req.module)||req.sourceQuestionIds.some(source=>!ids.has(source)))ctx.addIssue({code:'custom',message:`Origen inválido en ${req.id}`});}
});
export type DiscoveryAnswer=z.infer<typeof discoveryAnswerSchema>;
export type DiscoveryQuestion=z.infer<typeof discoveryQuestionSchema>;
export type DiscoveryModule=z.infer<typeof discoveryModuleSchema>;
export type DiscoveryTemplate=z.infer<typeof discoveryTemplateSchema>;
export type DiscoveryRequirement=z.infer<typeof discoveryRequirementSchema>;
export type DiscoveryEstimate=z.infer<typeof discoveryEstimateSchema>;
export type DiscoveryEstimateLine=z.infer<typeof discoveryEstimateLineSchema>;
export type DiscoveryInterview=z.infer<typeof discoveryInterviewSchema>;
export type DiscoveryCondition=z.infer<typeof discoveryConditionSchema>;
export const discoveryAnswerStatusLabels:Record<DiscoveryAnswer['status'],string>={confirmed:'Confirmado por el cliente',proposed:'Propuesta del administrador',ai_suggested:'Sugerencia de IA',pending:'Pendiente de confirmar',not_applicable:'No aplica',excluded:'Fuera del alcance',future:'Versión futura'};
export const discoveryStageLabels:Record<DiscoveryQuestion['stage'],string>={context:'Tu proyecto',diagnosis:'Entender el negocio',solution:'Diseñar la solución',processes:'Procesos y reglas',security:'Calidad y accesos',validation:'Revisión y alcance'};
