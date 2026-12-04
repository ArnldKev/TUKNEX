import {BadRequestException,ConflictException,HttpException} from '@nestjs/common';
import {z} from 'zod';
import {minimalEstimateSchema,estimateInputToPricing,type MinimalEstimateInput} from '../domain/quote/estimate-input';
import {estimateQuote,PROJECT_TYPES} from '../domain/pricing';
import type {DiscoveryAnswer,DiscoveryInterview} from '../domain/discovery';
import {publicDiscoveryTemplate} from '../domain/discovery';
const safeFeatures=new Set(['information','whatsapp','contact','gallery','catalog']);
export const quickEstimateAcknowledgementSchema=z.object({
 input:minimalEstimateSchema.refine(input=>
  ['landing','business','catalog'].includes(input.projectType)&&input.design==='essential'&&input.timeline==='flexible'&&!input.hasOtherFunctions&&
  input.features.includes('information')&&input.features.includes('catalog')===(input.projectType==='catalog')&&
  input.features.every(feature=>safeFeatures.has(feature))&&new Set(input.features).size===input.features.length&&
  input.productsRange!=='100+'&&(input.userRange===undefined||input.userRange==='1-2'),
  'La referencia rápida corresponde a una web sencilla. Usa la entrevista de alcance para necesidades adicionales.'),
 acknowledgedRange:z.object({min:z.number().finite().nonnegative(),max:z.number().finite().nonnegative()}).strict().refine(range=>range.max>=range.min,'Revisa el rango mostrado.'),
}).strict();
export type QuickEstimateAcknowledgement=z.infer<typeof quickEstimateAcknowledgementSchema>;
export type QuickEstimateReference={min:number;max:number;currency:'PEN';label:string;acceptedAt:string};
export type QuickEstimateSnapshot=QuickEstimateReference&{input:MinimalEstimateInput;acceptedById:string;consent:true;policyVersion:'quick-web-reference-v1'};
export function calculateQuickReference(input:MinimalEstimateInput,prices:Record<string,number>){
 const result=estimateQuote(estimateInputToPricing(input),prices);
 if(result.custom)throw new ConflictException({code:'QUICK_ESTIMATE_UNAVAILABLE',message:'Esta selección necesita revisión de alcance con las tarifas actuales. Puedes continuar con la entrevista sin aceptar una referencia rápida.'});
 return {min:result.min,max:result.max,currency:'PEN' as const,label:PROJECT_TYPES.find(type=>type.id===input.projectType)?.name||'Proyecto web'};
}
export function acceptQuickReference(acknowledgement:QuickEstimateAcknowledgement,prices:Record<string,number>,actorId:string):QuickEstimateSnapshot{
 const reference=calculateQuickReference(acknowledgement.input,prices);
 if(reference.min!==acknowledgement.acknowledgedRange.min||reference.max!==acknowledgement.acknowledgedRange.max)throw new ConflictException({code:'QUICK_ESTIMATE_CHANGED',message:'La referencia de precio cambió. Revisa el rango actualizado y confirma de nuevo si deseas continuar.',quickEstimate:reference});
 return {...reference,input:acknowledgement.input,acceptedById:actorId,acceptedAt:new Date().toISOString(),consent:true,policyVersion:'quick-web-reference-v1'};
}
export function exposeQuickReference(snapshot:QuickEstimateSnapshot|null|undefined):QuickEstimateReference|null{
 return snapshot?{min:snapshot.min,max:snapshot.max,currency:'PEN',label:snapshot.label,acceptedAt:snapshot.acceptedAt}:null;
}
export function applyQuickReferenceScope(document:DiscoveryInterview,input:MinimalEstimateInput){
 const content:Record<string,string>={information:'about',whatsapp:'whatsapp',contact:'forms',gallery:'gallery',catalog:'catalog'};
 const facts:Record<string,DiscoveryAnswer['value']>={
  'solution.types':[input.projectType==='landing'?'landing':'corporate'],
  'solution.modules':['web'],
  'web.commerce':false,
  'web.content':input.features.map(feature=>content[feature]),
 };
 const available=new Set(publicDiscoveryTemplate(document.template).questions.map(question=>question.id));
 const same=(a:DiscoveryAnswer['value'],b:DiscoveryAnswer['value'])=>JSON.stringify(Array.isArray(a)?[...a].sort():a)===JSON.stringify(Array.isArray(b)?[...b].sort():b);
 for(const [id,value] of Object.entries(facts)){
  if(!available.has(id))throw new BadRequestException({code:'QUICK_ESTIMATE_UNAVAILABLE',message:'Esta plantilla no admite la referencia rápida. Abre la entrevista guiada.'});
  const existing=document.answers[id];
  if(existing&&(existing.status!=='confirmed'||!same(existing.value,value)))throw new ConflictException({code:'QUICK_ESTIMATE_SCOPE_CHANGED',message:'Las respuestas de alcance no coinciden con la referencia rápida. Revisa tu selección o continúa sin esa referencia.'});
  document.answers[id]={value,status:'confirmed',origin:'client',evidence:[],updatedAt:new Date().toISOString()};
 }
}

// The application-wide error filter deliberately hides response metadata. Only this
// narrow public contract is allowed through the client acceptance handler.
export function quickReferenceErrorPayload(error:unknown){
 if(!(error instanceof HttpException))return null;
 const response=error.getResponse();if(!response||typeof response!=='object')return null;
 const value=response as Record<string,unknown>;
 if(!['QUICK_ESTIMATE_CHANGED','QUICK_ESTIMATE_UNAVAILABLE','QUICK_ESTIMATE_SCOPE_CHANGED'].includes(String(value.code))||typeof value.message!=='string')return null;
 const result:{code:string;message:string;statusCode:number;quickEstimate?:Omit<QuickEstimateReference,'acceptedAt'>}={code:String(value.code),message:value.message,statusCode:error.getStatus()};
 const reference=value.quickEstimate as Record<string,unknown>|undefined;
 if(result.code==='QUICK_ESTIMATE_CHANGED'&&reference&&typeof reference.min==='number'&&Number.isFinite(reference.min)&&typeof reference.max==='number'&&Number.isFinite(reference.max)&&reference.currency==='PEN'&&typeof reference.label==='string')result.quickEstimate={min:reference.min,max:reference.max,currency:'PEN',label:reference.label};
 return result;
}
