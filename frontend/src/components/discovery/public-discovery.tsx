'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2, Compass, FileCheck2, GitBranch, Layers3, LockKeyhole, MessageCircle, PencilLine, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { QuoteAuthDialog } from '@/components/auth/quote-auth-dialog';
import { DiscoveryQuestionField } from './question-field';
import { DiscoveryWebReference } from './discovery-web-reference';
import { discoveryWebEstimateInput } from '@/lib/discovery-web-reference';
import { DiscoveryDictationProvider, DiscoveryVoiceButton } from './discovery-dictation';
import { useDemoAuth } from '@/lib/platform/auth';
import { billingRequest } from '@/lib/billing/api';
import { canSaveQuote, type VerificationStatus } from '@/lib/platform/verification';
import { DEFAULT_DISCOVERY_TEMPLATE } from '@/lib/discovery/catalog';
import { analyzeDiscovery, createDiscoveryInterview, previewAnswerChange, discoveryAnswerErrors } from '@/lib/discovery/engine';
import { publicDiscoveryTemplate } from '@/lib/discovery/engine';
import { discoveryTemplateSchema, discoveryStageLabels, type DiscoveryAnswer, type DiscoveryInterview, type DiscoveryTemplate } from '@/lib/discovery/schema';
import { DISCOVERY_RECOVERY_KEY, parseDiscoveryRecovery, serializeDiscoveryRecovery, discoveryAnswerText, isDiscoveryAnswered, type DiscoveryRecovery } from '@/lib/discovery-public';
import './public-discovery.css';

const stageOrder = ['context', 'diagnosis', 'solution', 'processes', 'security', 'validation'] as const;
const sortQuestions = (questions: DiscoveryInterview['template']['questions']) => [...questions].sort((a,b) => stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage) || a.order - b.order);
const stageCopy = {
  context: 'Empecemos por el contexto. No necesitas tener todas las respuestas.',
  diagnosis: 'La mejor solución empieza por entender qué quieres mejorar.',
  solution: 'Descubre qué podría hacer la tecnología por tu negocio.',
  processes: 'Cada negocio trabaja a su manera. Cuéntanos la tuya.',
  security: 'Pensemos en las personas que usarán tu solución.',
  validation: 'Acordemos qué es importante y qué podemos resolver juntos.',
};
function Blueprint() {
  return <section className="discovery-blueprint" aria-label="De una idea a un proyecto claro">
    <header><span><i/> TU IDEA, TOMANDO FORMA</span><GitBranch size={17} aria-hidden="true"/></header>
    <h2>Menos suposiciones.<br/>Más claridad para crear.</h2>
    <p>Así conectamos lo que necesitas con lo que vamos a construir.</p>
    <div className="discovery-map-node"><Target size={23} aria-hidden="true"/><div><strong>Lo que quieres conseguir</strong><small>Tu negocio · Tus retos · Tus objetivos</small></div></div>
    <div className="discovery-map-line"/>
    <div className="discovery-map-row"><div className="discovery-map-node"><Layers3 size={21} aria-hidden="true"/><strong>Una solución con sentido</strong><small>Funciones que ayudan a tu negocio</small></div><div className="discovery-map-node"><FileCheck2 size={21} aria-hidden="true"/><strong>Un alcance compartido</strong><small>Prioridades y próximos pasos claros</small></div></div>
    <div className="discovery-map-caption"><ShieldCheck size={16} aria-hidden="true"/>Tú decides. Nosotros te ayudamos a darle forma.</div>
  </section>;
}
export function PublicDiscovery() {
  const auth = useDemoAuth();
  const [templates, setTemplates] = useState<DiscoveryTemplate[]>(() => [publicDiscoveryTemplate(DEFAULT_DISCOVERY_TEMPLATE)]);
  const [document, setDocument] = useState<DiscoveryInterview | null>(null);
  const [recovery, setRecovery] = useState<DiscoveryRecovery | null>(null);
  const [questionId, setQuestionId] = useState('');
  const [review, setReview] = useState(false);
  const [title, setTitle] = useState('');
  const [consent, setConsent] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [savedId, setSavedId] = useState('');
  const [change, setChange] = useState<{ id: string; answer: DiscoveryAnswer; inactive: string[] } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef(false);
  const idempotencyKey = useRef<string | null>(null);
  const titleEdited = useRef(false);
  const currentDocument = useRef(document);
  currentDocument.current = document;
  const analysis = useMemo(() => document ? analyzeDiscovery(document) : null, [document]);
  const questions = sortQuestions(analysis?.activeQuestions.filter(question => question.visibility !== 'internal') || []);
  const question = questions.find(item => item.id === questionId) || questions[0];
  const questionIndex = question ? questions.findIndex(item => item.id === question.id) : 0;
  const stages = stageOrder.filter(stage => questions.some(item => item.stage === stage));
  const completed = analysis?.answered || 0;
  const percentage = analysis?.percentage || 0;
  const isStaff = auth.user?.role === 'admin' || auth.user?.role === 'subadmin';

  useEffect(() => {
    try { const raw = sessionStorage.getItem(DISCOVERY_RECOVERY_KEY); const restored = parseDiscoveryRecovery(raw); setRecovery(restored); if (raw && !restored) sessionStorage.removeItem(DISCOVERY_RECOVERY_KEY); }
    catch { setNotice('Puedes completar tu idea aquí. Este navegador no permite recuperar el avance al recargar.'); }
    setReady(true);
    const controller = new AbortController();
    void billingRequest<unknown>('discovery/templates', { signal: controller.signal }).then(data => {
      if (!Array.isArray(data)) return;
      const valid = data.flatMap(item => { const parsed = discoveryTemplateSchema.safeParse(item); return parsed.success ? [publicDiscoveryTemplate(parsed.data)] : []; });
      if (valid.length) setTemplates(valid);
    }).catch(() => { /* A bundled published questionnaire remains available when the service is offline. */ });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!ready || !document || savedId) return;
    const persist = () => { try { sessionStorage.setItem(DISCOVERY_RECOVERY_KEY, serializeDiscoveryRecovery(document, questionId)); } catch { setNotice('Tus respuestas siguen aquí, pero no pudimos conservar una copia temporal en esta pestaña.'); } };
    const timer = setTimeout(persist, 500);
    window.addEventListener('pagehide', persist);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', persist); };
  }, [document, questionId, ready, savedId]);
  useEffect(() => { if (focusNext.current) { focusNext.current = false; heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' }); } }, [questionId, review, savedId, document === null]);
  useEffect(() => { if (!titleEdited.current && typeof document?.answers['project.name']?.value === 'string') setTitle(document.answers['project.name'].value.slice(0,180)); }, [document?.answers]);
  function start(template: DiscoveryTemplate) {
    const next = createDiscoveryInterview(template);
    const goals: Record<string,string> = { visibility:'Presentar mi negocio', products:'Mostrar mis productos', sales:'Vender en línea', organize:'Organizar mi negocio' };
    const chosenGoal = goals[new URLSearchParams(window.location.search).get('objetivo') || ''];
    if (chosenGoal && template.questions.some(question => question.id === 'business.goal')) next.answers['business.goal'] = { value: chosenGoal, status:'confirmed', origin:'client', evidence:[] };
    titleEdited.current = false;
    setDocument(next); setQuestionId(analyzeDiscovery(next).activeQuestions[0]?.id || ''); setReview(false); setTitle(''); setConsent(false); setError(''); setSavedId(''); setRecovery(null); idempotencyKey.current = null; focusNext.current = true;
  }
  function resume() {
    if (!recovery) return;
    setDocument(recovery.document); setQuestionId(recovery.questionId); setRecovery(null); setNotice('Retomamos tu idea. Los datos de contacto y campos sensibles deben completarse de nuevo.'); focusNext.current = true;
  }
  function update(id: string, answer: DiscoveryAnswer) {
    if (!document || busy || change) return;
    const preview = previewAnswerChange(document, id, answer);
    if (preview.deactivatedAnswerIds.length) { setChange({ id, answer, inactive: preview.deactivatedAnswerIds }); return; }
    setDocument(preview.document); setError(''); idempotencyKey.current = null;
  }
  function go(id: string) { setQuestionId(id); setReview(false); setError(''); focusNext.current = true; }
  function next(pending = false) {
    if (!document || !question || change) return;
    if (!pending) {
      const validation = discoveryAnswerErrors(question, document.answers[question.id]);
      if (validation.length) { setError(validation.join(' ')); return; }
    }
    let nextDocument = document;
    if (pending || !isDiscoveryAnswered(document.answers[question.id], question)) {
      const answer: DiscoveryAnswer = { value: document.answers[question.id]?.value ?? null, status: 'pending', origin: 'client', evidence: [], updatedAt: new Date().toISOString() };
      const preview = previewAnswerChange(document, question.id, answer);
      if (preview.deactivatedAnswerIds.length) { setChange({ id: question.id, answer, inactive: preview.deactivatedAnswerIds }); return; }
      nextDocument = preview.document; setDocument(nextDocument); idempotencyKey.current = null;
    }
    const nextQuestions = sortQuestions(analyzeDiscovery(nextDocument).activeQuestions.filter(item => item.visibility !== 'internal'));
    const activeIndex = nextQuestions.findIndex(item => item.id === question.id);
    if (activeIndex >= 0 && activeIndex < nextQuestions.length - 1) go(nextQuestions[activeIndex + 1].id);
    else { setReview(true); focusNext.current = true; }
  }
  async function send() {
    const latest = currentDocument.current;
    if (!latest || !consent || title.trim().length < 3) { setError('Pon un nombre de al menos 3 caracteres a tu proyecto y autoriza el envío para continuar.'); return; }
    if (busy) return;
    setBusy(true); setError('');
    try {
      idempotencyKey.current ||= crypto.randomUUID();
      const saved = await billingRequest<{ id: string }>('account/discovery-interviews', { method: 'POST', body: JSON.stringify({ templateId: latest.template.id, templateVersion: latest.template.version, title: title.trim(), answers: latest.answers, consent: true, idempotencyKey: idempotencyKey.current }) });
      setSavedId(saved.id); setAccessOpen(false); focusNext.current = true;
      try { sessionStorage.removeItem(DISCOVERY_RECOVERY_KEY); } catch { /* The server's successful receipt does not depend on browser storage. */ }
    } catch (reason) { const message = reason instanceof Error ? reason.message : 'No pudimos enviar tu idea. Inténtalo otra vez.'; setError(`${message} Tus respuestas siguen disponibles.`); throw reason; }
    finally { setBusy(false); }
  }
  async function requestSend() {
    if (!consent || title.trim().length < 3) { setError('Pon un nombre de al menos 3 caracteres a tu proyecto y autoriza el envío para continuar.'); return; }
    if (auth.user?.role !== 'client') { setAccessOpen(true); return; }
    try { const verification = await billingRequest<VerificationStatus>('auth/verification'); if (!canSaveQuote(verification)) { setAccessOpen(true); return; } await send(); }
    catch (reason) { if (!error) setError((reason instanceof Error ? reason.message : 'No pudimos comprobar tu acceso.') + ' Tus respuestas siguen aquí.'); }
  }
  const confirmed = questions.filter(item => isDiscoveryAnswered(document?.answers[item.id], item) && document?.answers[item.id]?.status === 'confirmed');
  const selectedModules = document?.answers['solution.modules'];
  const moduleIds = new Set(selectedModules?.status === 'confirmed' && Array.isArray(selectedModules.value) ? selectedModules.value.filter((value): value is string => typeof value === 'string') : []);
  const modules = document?.template.modules.filter(module => moduleIds.has(module.id)) || [];
  const webReference = review && document ? discoveryWebEstimateInput(document) : null;

  return <DiscoveryDictationProvider publicTemplate={document ? { id: document.template.id, version: document.template.version } : undefined} mode="client" scopeKey={`${questionId}:${review}`} disabled={!document || review || busy || !!change} read={id => document?.answers[id]} onAnswer={update}><div className="discovery-public">
    {accessOpen && <QuoteAuthDialog idea onClose={() => setAccessOpen(false)} onSave={send}/>}
    <div className="discovery-topline"><span className="discovery-kicker"><i/> NEXI · TU PROYECTO EMPIEZA AQUÍ</span><Link href="/cotizar/web">Cotizador web visual <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
    {savedId ? <section className="discovery-success"><CheckCircle2 size={48} aria-hidden="true"/><h1 ref={heading} tabIndex={-1}>Tu idea ya tiene un siguiente paso.</h1><p>Recibimos <strong>{title}</strong>. El equipo revisará tus respuestas y los puntos que todavía quedan por definir.</p><ol><li>Entendemos tus objetivos y los procesos de tu negocio.</li><li>Conversamos contigo sobre las decisiones pendientes.</li><li>Preparamos el alcance y la propuesta para que puedas decidir.</li></ol><p className="discovery-note">El envío no confirma un presupuesto ni crea un contrato.</p><div className="discovery-success-actions"><Link className="discovery-action" href="/mi-cuenta/ideas">Ver mis ideas <ArrowRight size={17}/></Link><button type="button" className="discovery-secondary" onClick={() => { setDocument(null); setSavedId(''); setTitle(''); setConsent(false); }}>Explorar otra idea</button></div></section>
    : !document ? <>
      {recovery && <div className="discovery-resume"><Compass size={25} aria-hidden="true"/><div><strong>Tu idea sigue aquí.</strong><p>Encontramos tu avance de esta pestaña. Puedes retomarlo.</p></div><button className="discovery-action" onClick={resume}>Continuar mi idea <ArrowRight size={17}/></button><button className="discovery-link" onClick={() => { setRecovery(null); try { sessionStorage.removeItem(DISCOVERY_RECOVERY_KEY); } catch { /* optional recovery */ } }}>Descartar copia</button></div>}
      <div className="discovery-hero"><div className="discovery-hero-copy"><span className="discovery-kicker">DE LO QUE IMAGINAS A LO QUE NECESITAS</span><h1>Tu próxima gran idea.<br/><em>Hagámosla clara.</em></h1><p>Una web que atraiga clientes. Un sistema que ordene tu negocio. Cuéntanos qué quieres mejorar y descubre, paso a paso, qué podemos construir contigo.</p><button type="button" className="discovery-action discovery-hero-action" disabled={!ready} onClick={() => start(templates.find(template => template.id === DEFAULT_DISCOVERY_TEMPLATE.id) || templates[0])}>Darle forma a mi idea <ArrowRight size={19}/></button><div className="discovery-promises"><span><Check size={16}/>Sin palabras complicadas</span><span><Check size={16}/>A tu ritmo</span><span><Check size={16}/>Sin compromiso</span></div></div><Blueprint/></div>
      {isStaff && <p className="discovery-status">Estás en la experiencia del cliente. Para registrar una entrevista con notas y estimación, <Link href={auth.user?.role === 'admin' ? '/admin/entrevistas' : '/equipo/entrevistas'}>abre tu espacio de entrevistas</Link>.</p>}
      <section aria-labelledby="discovery-start-title"><div className="discovery-start-heading"><div><h2 id="discovery-start-title">No necesitas tenerlo todo resuelto.</h2><p>Empezamos por tu negocio. Las preguntas se adaptan a lo que elijas.</p></div></div><div className="discovery-template-grid">{templates.map(template => <button type="button" className="discovery-template-card" key={`${template.id}-${template.version}`} onClick={() => start(template)} disabled={!ready}><Compass size={30} aria-hidden="true"/><strong>{template.name}</strong><p>{template.description}</p><span>Empezar con mi idea <ArrowRight size={20}/></span></button>)}<div className="discovery-template-card discovery-explainer"><MessageCircle size={30} aria-hidden="true"/><strong>Tú conoces tu negocio.</strong><p>Nos cuentas tus retos con tus palabras. Si algo no está claro, lo dejamos pendiente para resolverlo juntos.</p></div><div className="discovery-template-card discovery-explainer"><FileCheck2 size={30} aria-hidden="true"/><strong>Una base para decidir.</strong><p>Al terminar tendrás una idea ordenada: objetivos, funciones, prioridades y preguntas que vale la pena conversar.</p></div></div></section>
      <p className="discovery-note"><LockKeyhole size={14}/> Puedes explorar sin registrarte. Tu idea se comparte con el equipo cuando decidas enviarla.</p>
    </> : <>
      <header className="discovery-workspace-title"><div><h1 ref={heading} tabIndex={-1}>{review ? 'Así está tomando forma tu idea.' : question ? discoveryStageLabels[question.stage] : 'Tu proyecto'}</h1><p>{review ? 'Revisa lo que sabemos y lo que resolveremos juntos. Puedes volver a cualquier respuesta.' : question ? stageCopy[question.stage] : 'Vamos a descubrirlo juntos.'}</p></div><button className="discovery-secondary" disabled={busy || !!change} onClick={() => { setReview(current => !current); focusNext.current = true; }}><FileCheck2 size={16}/>{review ? 'Volver a las preguntas' : 'Ver mi idea'}</button></header>
      <div className="discovery-workspace">
        <nav className="discovery-stages" aria-label="Etapas de tu proyecto"><ol>{stages.map((stage, index) => { const stageQuestions = questions.filter(item => item.stage === stage); const done = stageQuestions.filter(item => isDiscoveryAnswered(document.answers[item.id], item)).length; return <li key={stage}><button type="button" disabled={busy || !!change} aria-current={!review && question?.stage === stage ? 'step' : undefined} onClick={() => go(stageQuestions[0].id)}><span>{done === stageQuestions.length ? <Check size={14}/> : index + 1}</span><span>{discoveryStageLabels[stage]}<small>{done} de {stageQuestions.length} respuestas</small></span></button></li>; })}<li><button type="button" disabled={busy || !!change} aria-current={review ? 'step' : undefined} onClick={() => { setReview(true); focusNext.current = true; }}><span><FileCheck2 size={14}/></span><span>Mi idea y próximos pasos</span></button></li></ol><p className="discovery-stage-help">«Pendiente» también es una respuesta. Te ayudaremos a resolver lo que todavía no tienes claro.</p></nav>
        <section className="discovery-question-panel" aria-label={review ? 'Revisión de tu idea' : 'Pregunta del proyecto'}>
          {review ? <>
            <span className="discovery-kicker"><Sparkles size={15}/> TU PUNTO DE PARTIDA</span><h2>Una idea que podemos construir juntos.</h2><p className="discovery-question-description">Has definido {completed} de {questions.length} respuestas. {questions.length - completed > 0 ? 'Puedes enviarla así; los puntos pendientes formarán parte de la conversación.' : 'Revisaremos contigo la viabilidad y los detalles antes de cotizar.'}</p>
            <label htmlFor="discovery-project-title">¿Cómo llamamos a este proyecto?<input className="discovery-title-input" id="discovery-project-title" value={title} disabled={busy} maxLength={180} placeholder="Ej. Mi tienda online o el sistema de mi taller" onChange={event => { titleEdited.current = true; setTitle(event.target.value); idempotencyKey.current = null; }}/></label>
            <dl className="discovery-review-list">{questions.map(item => <div className="discovery-review-item" key={item.id}><div><dt>{item.title}</dt><dd>{discoveryAnswerText(document.answers[item.id], item)}</dd></div><button type="button" className="discovery-link" disabled={busy} onClick={() => go(item.id)} aria-label={`Editar: ${item.title}`}><PencilLine size={15}/><span>Editar</span></button></div>)}</dl>
            {webReference && <DiscoveryWebReference key={JSON.stringify(webReference)} input={webReference}/>}
            <label className="discovery-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)}/><span>Autorizo a TUKNEX a guardar estas respuestas para revisar mi proyecto y contactarme desde mi cuenta. He leído el <Link href="/privacidad">uso de mis datos</Link>.</span></label>
            <p className="discovery-note">El precio y el plazo se preparan después de revisar el alcance. Esta solicitud no confirma un contrato.</p>
            {isStaff ? <p className="discovery-status">Para gestionar la entrevista desde tu cuenta de equipo, <Link href={auth.user?.role === 'admin' ? '/admin/entrevistas' : '/equipo/entrevistas'}>abre Entrevistas</Link>. El envío público utiliza una cuenta de cliente.</p> : <button type="button" className="discovery-action" disabled={busy || !consent || title.trim().length < 3} onClick={() => void requestSend()}>{busy ? 'Enviando tu idea…' : 'Enviar mi idea al equipo'}<ArrowRight size={18}/></button>}
          </> : question ? <>
            <div className="discovery-question-top"><span>{document.template.modules.find(module => module.id === question.module)?.name}</span><small>{questionIndex + 1} de {questions.length} preguntas activas</small></div>
            <div className="discovery-field-host"><DiscoveryQuestionField key={question.id} question={question} answer={document.answers[question.id]} mode="client" voice={<DiscoveryVoiceButton questionId={question.id}/>} disabled={busy || !!change} invalid={discoveryAnswerErrors(question, document.answers[question.id]).join(' ') || undefined} onChange={answer => update(question.id, answer)}/></div>
            {change && <div className="discovery-change" role="alert"><p>Este cambio deja {change.inactive.length} respuesta(s) fuera del recorrido actual. Las conservaremos para que puedas recuperarlas si vuelves a elegir esa opción.</p><div className="discovery-change-actions"><button type="button" className="discovery-action" onClick={() => { setDocument(previewAnswerChange(document, change.id, change.answer).document); setChange(null); idempotencyKey.current = null; }}>Confirmar cambio</button><button type="button" className="discovery-secondary" onClick={() => setChange(null)}>Mantener mi elección</button></div></div>}
            <div className="discovery-question-footer"><button type="button" className="discovery-link" disabled={questionIndex === 0 || busy || !!change} onClick={() => go(questions[questionIndex - 1].id)}><ArrowLeft size={17}/>Anterior</button><button type="button" className="discovery-action" disabled={busy || !!change} onClick={() => next()}>{questionIndex === questions.length - 1 ? 'Revisar mi idea' : 'Continuar'}<ArrowRight size={17}/></button></div>
            <button type="button" className="discovery-link discovery-pending-action" disabled={busy || !!change} onClick={() => next(true)}>Aún no lo sé, lo vemos juntos</button>
          </> : <p>No hay preguntas activas en esta plantilla.</p>}
          {error && <p className="discovery-error" role="alert">{error}</p>}
        </section>
        <aside className="discovery-context" aria-label="Resumen de tu idea"><span className="discovery-kicker"><Layers3 size={16}/> TU IDEA, EN CLARO</span><h2>{typeof document.answers['project.name']?.value === 'string' && document.answers['project.name'].value || 'Un proyecto con propósito.'}</h2><p>{document.answers['business.goal']?.status === 'confirmed' ? discoveryAnswerText(document.answers['business.goal']).slice(0,280) : 'Tus respuestas nos ayudarán a conectar tus objetivos con una solución útil.'}</p><div className="discovery-progress-label"><span>Respuestas definidas</span><strong>{percentage}%</strong></div><progress max={100} value={percentage} aria-label="Respuestas definidas"/><p>{completed} de {questions.length}. El recorrido puede crecer según tus elecciones.</p>{modules.length > 0 && <><h3>Estamos explorando</h3><ul>{modules.map(module => <li key={module.id}><Check size={14}/>{module.name}</li>)}</ul></>}{confirmed.length > 0 && <><h3>Ya sabemos más de tu negocio</h3><p>{confirmed.length} respuestas confirmadas por ti. Las funciones y sus detalles se revisan antes de cerrar el alcance.</p></>}<h3>Lo que viene después</h3><p>Una conversación para resolver pendientes y preparar una propuesta que responda a tu negocio.</p>{analysis && analysis.inactiveAnswerIds.length > 0 && <p>{analysis.inactiveAnswerIds.length} respuesta(s) conservadas fuera del alcance activo.</p>}</aside>
      </div>
      <p className="discovery-note" role="status">{notice || 'Tu avance se conserva hasta 24 horas en esta pestaña. Los campos sensibles y la autorización de envío no se guardan en esa copia.'} <Link href="/privacidad">Uso de tus datos</Link></p>
    </>}
    {!document && notice && <p className="discovery-status" role="status">{notice}</p>}
  </div></DiscoveryDictationProvider>;
}
