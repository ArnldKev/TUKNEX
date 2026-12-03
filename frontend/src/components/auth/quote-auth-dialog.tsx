'use client';
import {useState} from 'react';
import {X,LockKeyhole} from 'lucide-react';
import {loadQuoteComponent} from '../quote/load-quote-component';
import {useAccessibleModal} from './use-accessible-modal';
import {useDemoAuth} from '@/lib/platform/auth';
import {billingRequest} from '@/lib/billing/api';
import {canSaveQuote,type VerificationStatus} from '@/lib/platform/verification';
import type {User} from '@/lib/platform/types';
import './platform.css';
import './production.css';
const AuthScreen=loadQuoteComponent(()=>import('./auth-screen').then(module=>module.AuthScreen),{loading:'Cargando acceso seguro…',error:'No pudimos cargar el acceso. Tus respuestas siguen aquí; puedes cerrar esta ventana o volver a intentarlo.',loadingClassName:'platform-info',errorClassName:'platform-error',retryClassName:'platform-secondary'});
const VerificationPanel=loadQuoteComponent(()=>import('./verification-panel').then(module=>module.VerificationPanel),{loading:'Cargando verificación de tu cuenta…',error:'No pudimos cargar la verificación. Tus respuestas siguen aquí; puedes cerrar esta ventana o volver a intentarlo.',loadingClassName:'platform-info',errorClassName:'platform-error',retryClassName:'platform-secondary'});
export function QuoteAuthDialog({onClose,onSave,idea=false}:{onClose:()=>void;onSave:()=>Promise<void>;idea?:boolean}) {
  const auth=useDemoAuth(),[mode,setMode]=useState<'login'|'register'|'reset'>('login'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useAccessibleModal(true,()=>{if(!busy)onClose();});
  async function continueSave(user?:User) {
    if(user&&user.role!=='client'){setError('Esta cuenta administra TUKNEX. Para enviar tu proyecto usa una cuenta de cliente.');return;}
    setBusy(true);setError('');
    try{const status=await billingRequest<VerificationStatus>('auth/verification');if(!canSaveQuote(status))return;await onSave();onClose();}
    catch(e){setError(e instanceof Error?e.message:'No se pudo guardar. Tu propuesta sigue en esta pantalla.');}finally{setBusy(false);}
  }
  return <div className="platform-modal-backdrop quote-auth-backdrop"><section className="platform-modal quote-auth-modal" role="dialog" aria-modal="true" aria-labelledby="quote-access-title">
    <header className="quote-auth-heading"><LockKeyhole size={22}/><div><h2 id="quote-access-title">{idea?'Envía tu idea al equipo':'Tu propuesta tiene un lugar.'}</h2><p>{idea?'Accede con tu cuenta de cliente. Conservamos tus respuestas mientras completas este paso.':'Accede para guardarla. Tus respuestas siguen aquí.'}</p></div><button type="button" aria-label={idea?"Cerrar acceso y volver a mi idea":"Cerrar acceso y volver a mi propuesta"} disabled={busy} onClick={onClose}><X size={22}/></button></header>
    {error&&<p className="platform-error" role="alert">{error}</p>}
    {busy?<p role="status" className="platform-info">{idea?'Enviando tu idea…':'Guardando tu propuesta…'}</p>:auth.user?.role==='client'?<VerificationPanel onContinue={()=>void continueSave()}/>:auth.user?<div className="auth-form"><p>{idea?'Necesitas una cuenta de cliente para enviar tu idea. Tus respuestas se conservan al cambiar de cuenta.':'Necesitas una cuenta de cliente para enviar una cotización. Tu propuesta se conservará al cambiar de cuenta.'}</p><button className="platform-secondary" onClick={()=>void auth.logout()}>Usar otra cuenta</button></div>:<AuthScreen mode={mode} embedded onModeChange={setMode} onComplete={continueSave}/>}
  </section></div>;
}
