'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { discoveryApi, type DiscoveryRecord } from '@/lib/discovery-api';
import type { DiscoveryInterview } from '@/lib/discovery/schema';

/** Serial saves retain edits made in flight; optimistic revisions reject another editor's changes. */
export function useDiscoveryAutosave(initial: DiscoveryRecord) {
  const router = useRouter();
  const [record,setRecord] = useState(initial), [document,setDocument] = useState(initial.document), [title,setTitle] = useState(initial.title);
  const [phase,setPhase] = useState<'saved'|'pending'|'saving'|'error'>('saved'), [error,setError] = useState('');
  const current = useRef({ record:initial, document:initial.document, title:initial.title, sequence:0, saved:0 });
  const active = useRef<Promise<DiscoveryRecord> | null>(null), mounted=useRef(true);
  const dirty = () => current.current.sequence !== current.current.saved;
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const change = useCallback((next: DiscoveryInterview, nextTitle?: string) => {
    const state=current.current; state.document=next; if(nextTitle!==undefined)state.title=nextTitle; state.sequence++;
    setDocument(next);setTitle(state.title);setPhase('pending');setError('');
  },[]);
  const replace = useCallback((next:DiscoveryRecord)=>{
    const state=current.current;state.record=next;state.document=next.document;state.title=next.title;state.sequence++;state.saved=state.sequence;
    setRecord(next);setDocument(next.document);setTitle(next.title);setPhase('saved');setError('');
  },[]);
  const save = useCallback(async ():Promise<DiscoveryRecord>=>{
    if(active.current)return active.current;
    if(!dirty())return current.current.record;
    const work=(async()=>{
      try {
        while(dirty()) {
          const state=current.current, sent=state.sequence, draft=state.document, nextTitle=state.title;
          if(mounted.current){setPhase('saving');setError('');}
          const result=await discoveryApi.save({...state.record,title:nextTitle},draft,true);
          state.record=result;state.saved=sent;
          if(mounted.current)setRecord(result);
          if(state.sequence===sent){state.document=result.document;state.title=result.title;if(mounted.current){setDocument(result.document);setTitle(result.title);}}
        }
        if(mounted.current)setPhase('saved'); return current.current.record;
      } catch(failure) {
        if(mounted.current){setPhase('error');setError(failure instanceof Error?failure.message:'No se pudo guardar. Tus cambios siguen en esta pantalla.');}
        throw failure;
      }
    })();
    active.current=work;
    try{return await work;}finally{active.current=null;}
  },[]);
  useEffect(()=>{if(phase!=='pending')return;const timer=setTimeout(()=>void save().catch(()=>{}),900);return()=>clearTimeout(timer);},[document,title,phase,save]);
  useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(dirty()){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
  useEffect(()=>{
    const navigate=(event:MouseEvent)=>{
      if(!dirty()||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      const anchor=(event.target as Element|null)?.closest<HTMLAnchorElement>('a[href]');
      if(!anchor||anchor.hasAttribute('download')||anchor.target==='_blank')return;
      const url=new URL(anchor.href,window.location.href);
      if(!['http:','https:'].includes(url.protocol)||(url.pathname===window.location.pathname&&url.search===window.location.search))return;
      event.preventDefault();event.stopPropagation();
      void save().then(()=>{if(url.origin===window.location.origin)router.push(url.pathname+url.search+url.hash);else window.location.assign(url.href);}).catch(()=>{});
    };
    window.document.addEventListener('click',navigate,true);
    return()=>window.document.removeEventListener('click',navigate,true);
  },[router,save]);
  return {record,document,title,phase,error,change,replace,save,isDirty:dirty};
}

