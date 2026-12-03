'use client';
import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { RecordDetail } from '@/components/records/record-detail';
import { discoveryApi } from '@/lib/discovery-api';
import { createDiscoveryInterview, type DiscoveryInterview } from '@/lib/discovery';
import { EstimatePanel } from './estimate-panel';
export function DiscoveryPricing({onClose}:{onClose():void}){
 const [document,setDocument]=useState<DiscoveryInterview|null>(null),[revision,setRevision]=useState(0),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false);
 useEffect(()=>{let live=true;void discoveryApi.pricing().then(result=>{if(live){setRevision(result.revision);setDocument({...createDiscoveryInterview(),estimate:result.configuration});}}).catch(failure=>{if(live)setError(failure instanceof Error?failure.message:'No se pudo cargar la configuración.');});return()=>{live=false;};},[]);
 async function save(){if(!document)return;setBusy(true);setError('');try{const result=await discoveryApi.savePricing(revision,document.estimate);setRevision(result.revision);setDocument({...document,estimate:result.configuration});setDirty(false);setNotice('Configuración guardada. Se aplicará a entrevistas nuevas, sin modificar presupuestos existentes.');}catch(failure){setError(failure instanceof Error?failure.message:'No se pudo guardar.');}finally{setBusy(false);}}
 return <RecordDetail className="ds-modal" title="Configuración de precios" subtitle="Tarifas y condiciones iniciales para entrevistas nuevas. Cada proyecto conserva sus propias partidas." onClose={()=>{if(!dirty||window.confirm('¿Cerrar sin guardar la configuración?'))onClose();}} actions={<button className="ds-button primary" type="button" disabled={!document||busy||!dirty} onClick={()=>void save()}><Save size={16}/>{busy?'Guardando…':'Guardar configuración'}</button>}>{error&&<p role="alert" className="ds-notice error">{error}</p>}{notice&&<p role="status" className="ds-notice">{notice}</p>}{document?<><p className="ds-notice">Las partidas se incluyen en cada presupuesto solo cuando su módulo y sus requerimientos están activos. Aquí el catálogo está vacío de respuestas; los totales del proyecto se calculan durante la entrevista.</p><EstimatePanel document={document} disabled={busy} onChange={next=>{setDocument(next);setDirty(true);setNotice('');}}/></>:<p role="status">Cargando configuración…</p>}</RecordDetail>;
}
