'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Download, FileUp, LockKeyhole, RefreshCw } from 'lucide-react';
import { billingBase, billingRequest, savePdf } from '@/lib/billing/api';
import type { DiscoveryRecord } from '@/lib/discovery-api';
export interface DiscoveryEvidence {
  id:string; questionId:string; name:string; mime:string; size:number; sha256:string;
  sourceRevision:number; createdAt:string; status:'stored';
}
function isEvidence(value:unknown):value is DiscoveryEvidence {
 if(!value||typeof value!=='object')return false;
 const item=value as Partial<DiscoveryEvidence>;
 return typeof item.id==='string'&&typeof item.questionId==='string'&&typeof item.name==='string'&&typeof item.mime==='string'&&typeof item.size==='number'&&Number.isFinite(item.size)&&typeof item.sha256==='string'&&typeof item.sourceRevision==='number'&&typeof item.createdAt==='string'&&item.status==='stored';
}
const maximumBytes=2*1024*1024;
const acceptedTypes=new Set(['application/pdf','image/png','image/jpeg']);
const errorText=(error:unknown)=>error instanceof Error?error.message:'No se pudo completar la operación.';
const sizeText=(size:number)=>size<1024*1024?`${Math.ceil(size/1024)} KB`:`${(size/1024/1024).toFixed(1)} MB`;

/** Private evidence stays in the authenticated interview scope, outside client and presentation views. */
export function DiscoveryEvidenceField({interviewId,questionId,readOnly,disabled,save,onUploaded,onBusyChange,onRefresh}:{
  interviewId:string; questionId:string; readOnly:boolean; disabled:boolean; save():Promise<DiscoveryRecord>;
  onUploaded(evidence:DiscoveryEvidence):void; onBusyChange(busy:boolean):void; onRefresh():Promise<unknown>;
}){
 const inputId=useId(),[items,setItems]=useState<DiscoveryEvidence[]>([]),[file,setFile]=useState<File|null>(null),[loading,setLoading]=useState(true),[uploading,setUploading]=useState(false),[downloading,setDownloading]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[needsRefresh,setNeedsRefresh]=useState(false);
 const picker=useRef<HTMLInputElement>(null),request=useRef<AbortController|null>(null),mutation=useRef<AbortController|null>(null),mounted=useRef(false);
 const load=useCallback(async()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;setLoading(true);setError('');
  try{const result=await billingRequest<DiscoveryEvidence[]>(`team/discovery-interviews/${encodeURIComponent(interviewId)}/evidence`,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});if(!Array.isArray(result)||!result.every(isEvidence))throw new Error('No se recibió una lista de archivos válida.');if(!controller.signal.aborted)setItems(result);}
  catch(failure){if(!controller.signal.aborted)setError(errorText(failure));}
  finally{if(!controller.signal.aborted)setLoading(false);}
 },[interviewId]);
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;request.current?.abort();mutation.current?.abort();};},[load]);
 useEffect(()=>{onBusyChange(uploading);return()=>onBusyChange(false);},[uploading,onBusyChange]);
 function select(next:File|null){setError('');setNotice('');if(!next){setFile(null);return;}if(next.size===0||next.size>maximumBytes){setFile(null);setError('El archivo debe tener contenido y pesar como máximo 2 MB.');if(picker.current)picker.current.value='';return;}if(!/\.(pdf|png|jpe?g)$/i.test(next.name)||(next.type&&!acceptedTypes.has(next.type))){setFile(null);setError('Selecciona un PDF, PNG o JPG.');if(picker.current)picker.current.value='';return;}setFile(next);}
 async function upload(){
  if(!file||readOnly||disabled||uploading)return;setUploading(true);setError('');setNotice('');setNeedsRefresh(false);const controller=new AbortController();mutation.current=controller;
  try{
   const current=await save();if(controller.signal.aborted)return;
   const body=new FormData();body.append('file',file,file.name);body.append('questionId',questionId);body.append('revision',String(current.revision));
   const response=await fetch(`${billingBase}/api/team/discovery-interviews/${encodeURIComponent(interviewId)}/evidence`,{method:'POST',body,credentials:'include',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});
   const result=await response.json();if(!response.ok){setNeedsRefresh(response.status===409);throw new Error(typeof result?.message==='string'?result.message:'No se pudo guardar el archivo.');}
   if(controller.signal.aborted||!mounted.current)return;
   if(!isEvidence(result)||result.questionId!==questionId)throw new Error('No se recibió una confirmación válida del archivo. Actualiza la lista antes de reintentar.');const evidence=result;setItems(previous=>[...previous.filter(item=>item.id!==evidence.id),evidence]);setFile(null);if(picker.current)picker.current.value='';onUploaded(evidence);setNotice('Archivo guardado como evidencia privada. Añade una descripción para indicar qué decisión respalda.');
  }catch(failure){if(!controller.signal.aborted&&mounted.current)setError(`${errorText(failure)} Si la conexión se interrumpió, actualiza la lista antes de volver a adjuntarlo.`);}
  finally{if(mutation.current===controller)mutation.current=null;if(mounted.current)setUploading(false);}
 }
 async function download(item:DiscoveryEvidence){setDownloading(item.id);setError('');try{const response=await fetch(`${billingBase}/api/team/discovery-interviews/${encodeURIComponent(interviewId)}/evidence/${encodeURIComponent(item.id)}/file`,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(30000)});if(!response.ok){const result=await response.json().catch(()=>null);throw new Error(typeof result?.message==='string'?result.message:'No se pudo descargar la evidencia.');}savePdf(await response.blob(),item.name);}catch(failure){if(mounted.current)setError(errorText(failure));}finally{if(mounted.current)setDownloading('');}}
 const visible=items.filter(item=>item.questionId===questionId);
 return <section className="ds-evidence" aria-label="Archivos de evidencia privados"><div className="ds-private-label"><LockKeyhole size={14}/>Archivos solo para el equipo</div><p className="ds-muted">PDF, PNG o JPG, hasta 2 MB por archivo y 10 archivos por entrevista. Se conservan con su revisión de origen; no se muestran al cliente ni en presentación.</p>{!readOnly&&<div className="ds-evidence-upload"><label className="ds-field" htmlFor={inputId}>Seleccionar evidencia<input id={inputId} ref={picker} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" disabled={disabled||uploading||loading||items.length>=10} onChange={event=>select(event.target.files?.[0]||null)}/></label>{file&&<p className="ds-muted">{file.name} · {sizeText(file.size)}</p>}<button type="button" className="ds-button" disabled={disabled||!file||uploading||loading||items.length>=10} onClick={()=>void upload()}><FileUp size={16}/>{uploading?'Adjuntando…':'Adjuntar archivo'}</button>{items.length>=10&&<p className="ds-notice warning">Esta entrevista alcanzó el límite de 10 archivos. Puedes seguir registrando referencias por escrito.</p>}</div>}<div className="ds-panel-header"><strong>{visible.length} {visible.length===1?'archivo adjunto':'archivos adjuntos'}</strong><button type="button" className="ds-button quiet" disabled={loading||uploading} onClick={()=>void load()}><RefreshCw size={15}/>Actualizar archivos</button></div>{loading&&<p role="status">Consultando evidencia…</p>}<ul className="ds-evidence-list">{visible.map(item=><li key={item.id}><div><strong>{item.name}</strong><span>{sizeText(item.size)} · Revisión {item.sourceRevision} · {new Date(item.createdAt).toLocaleDateString('es-PE',{dateStyle:'medium'})}</span></div><button type="button" className="ds-button quiet" disabled={!!downloading} onClick={()=>void download(item)}><Download size={16}/>{downloading===item.id?'Descargando…':'Descargar'}</button></li>)}</ul>{!loading&&!visible.length&&!error&&<p className="ds-muted">Aún no hay archivos para esta pregunta.</p>}{notice&&<p className="ds-notice" role="status">{notice}</p>}{error&&<p className="ds-notice error" role="alert">{error}</p>}{needsRefresh&&<button type="button" className="ds-button" disabled={disabled||uploading} onClick={()=>void onRefresh()}><RefreshCw size={15}/>Recargar entrevista</button>}</section>;
}



