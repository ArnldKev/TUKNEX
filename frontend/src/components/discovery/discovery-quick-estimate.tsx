'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Calculator, CheckCircle2 } from 'lucide-react';
import { QuoteAuthDialog } from '@/components/auth/quote-auth-dialog';
import { billingBase, billingRequest } from '@/lib/billing/api';
import { useDemoAuth } from '@/lib/platform/auth';
import { canSaveQuote, type VerificationStatus } from '@/lib/platform/verification';
import type { DiscoveryTemplate } from '@/lib/discovery/schema';
import type { QuoteResult } from '@/lib/quote/contracts';
import type { MinimalEstimateInput } from '@/lib/quote/estimate-input';
import { requestDiscoveryWebEstimate } from '@/lib/discovery-web-reference';
import './discovery-quick-estimate.css';

const features = [
  { id: 'whatsapp', label: 'Botón de WhatsApp' },
  { id: 'contact', label: 'Formulario de contacto' },
  { id: 'gallery', label: 'Galería de fotos' },
] as const;
type Extra = typeof features[number]['id'];
type Website = '' | 'landing' | 'business' | 'catalog' | 'custom';
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 2 });

export function DiscoveryQuickEstimate({ template, onExplore }: {
  template: DiscoveryTemplate;
  onExplore(): void;
}) {
  const auth = useDemoAuth();
  const headingId = useId();
  const [type, setType] = useState<Website>('');
  const [extras, setExtras] = useState<Extra[]>([]);
  const [estimate, setEstimate] = useState<QuoteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [showInterest, setShowInterest] = useState(false);
  const [title, setTitle] = useState('');
  const [consent, setConsent] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const requestKey = useRef<string | null>(null);
  const submitting = useRef(false);
  const titleField = useRef<HTMLInputElement>(null);
  const successHeading = useRef<HTMLHeadingElement>(null);
  const input = useMemo<MinimalEstimateInput | null>(() => {
    if (!type || type === 'custom') return null;
    return {
      projectType: type,
      features: type === 'catalog' ? ['information', 'catalog', ...extras] : ['information', ...extras],
      design: 'essential',
      timeline: 'flexible',
      hasOtherFunctions: false,
    };
  }, [type, extras]);
  const staff = auth.user?.role === 'admin' || auth.user?.role === 'subadmin';
  const readyToSend = !!input && !!estimate && !estimate.custom && consent && title.trim().length >= 3;

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (showInterest) titleField.current?.focus(); }, [showInterest]);
  useEffect(() => { if (sent) successHeading.current?.focus(); }, [sent]);

  function resetEstimate() {
    controller.current?.abort();
    setLoading(false);
    setEstimate(null);
    setShowInterest(false);
    setConsent(false);
    setError('');
    requestKey.current = null;
  }

  async function calculate(event: FormEvent) {
    event.preventDefault();
    if (!input || loading || submitting.current) return;
    resetEstimate();
    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    try {
      const result = await requestDiscoveryWebEstimate(input, current.signal);
      if (!current.signal.aborted) setEstimate(result);
    } catch (failure) {
      if (!current.signal.aborted) setError(failure instanceof Error ? failure.message : 'No se pudo calcular. Inténtalo de nuevo.');
    } finally {
      if (controller.current === current) {
        controller.current = null;
        setLoading(false);
      }
    }
  }

  async function send() {
    if (!readyToSend || !input || !estimate || submitting.current) return;
    submitting.current = true;
    setSending(true);
    setError('');
    try {
      requestKey.current ??= crypto.randomUUID();
      const response = await fetch(`${billingBase}/api/account/discovery-interviews`, {
        method: 'POST', credentials: 'include', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          templateId: template.id, templateVersion: template.version, title: title.trim(), answers: {},
          consent: true, idempotencyKey: requestKey.current,
          quickEstimate: { input, acknowledgedRange: { min: estimate.min, max: estimate.max } },
        }),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        if (failure?.code === 'QUICK_ESTIMATE_UNAVAILABLE') {
          resetEstimate();
          setAccessOpen(false);
          setType('custom');
          throw new Error('Esta idea necesita revisar el alcance. Puedes seguir con el cuestionario sin confirmar un monto.');
        }
        if (failure?.code === 'QUICK_ESTIMATE_CHANGED' || failure?.code === 'QUICK_ESTIMATE_SCOPE_CHANGED') {
          resetEstimate();
          setAccessOpen(false);
          throw new Error('La referencia cambió. Vuelve a calcularla y revisa el nuevo monto antes de enviar.');
        }
        throw new Error(typeof failure?.message === 'string' ? failure.message : 'No pudimos enviar tu solicitud. Inténtalo de nuevo.');
      }
      setSent(true);
      setAccessOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No pudimos enviar tu solicitud.');
      throw failure;
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  async function requestInterview(event: FormEvent) {
    event.preventDefault();
    if (!readyToSend || sending) return;
    if (auth.user?.role !== 'client') { setAccessOpen(true); return; }
    setSending(true);
    try {
      const check = await billingRequest<VerificationStatus>('auth/verification');
      if (!canSaveQuote(check)) { setAccessOpen(true); return; }
      await send();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No pudimos comprobar tu cuenta. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  }

  if (sent) return <section className="discovery-quick" id="estimacion-rapida" aria-labelledby={headingId}>
    <CheckCircle2 size={30} aria-hidden="true"/>
    <h2 id={headingId} ref={successHeading} tabIndex={-1}>Tu idea llegó al equipo</h2>
    <p>Guardamos la referencia de <strong>{title}</strong>. El siguiente paso es conversar sobre las funciones y los detalles antes de preparar tu cotización.</p>
    <Link className="discovery-action" href="/mi-cuenta/ideas">Ver mis ideas <ArrowRight size={18} aria-hidden="true"/></Link>
  </section>;

  return <section className="discovery-quick" id="estimacion-rapida" aria-labelledby={headingId}>
    {accessOpen && <QuoteAuthDialog idea onClose={() => setAccessOpen(false)} onSave={send}/>}
    <span className="discovery-quick-tag"><Calculator size={20} aria-hidden="true"/> Estimación rápida</span>
    <h2 id={headingId}>¿Cuánto podría costar tu web?</h2>
    <form onSubmit={calculate}>
      <fieldset disabled={sending || accessOpen}>
        <label>¿Qué necesitas?
          <select value={type} onChange={event => { resetEstimate(); setType(event.target.value as Website); }} required>
            <option value="" disabled>Elige un tipo de proyecto</option>
            <option value="landing">Una página informativa</option>
            <option value="business">Una web para mi empresa</option>
            <option value="catalog">Un catálogo de productos</option>
            <option value="custom">Una tienda en línea o un sistema a medida</option>
          </select>
        </label>
        {input && <fieldset className="discovery-quick-features">
          <legend>Funciones opcionales</legend>
          {features.map(feature => <label key={feature.id}>
            <input type="checkbox" checked={extras.includes(feature.id)} onChange={event => {
              resetEstimate();
              setExtras(current => event.target.checked ? [...current, feature.id] : current.filter(id => id !== feature.id));
            }}/>{feature.label}
          </label>)}
        </fieldset>}
      </fieldset>
      {type !== 'custom' && <button className="discovery-action" disabled={!input || loading || sending || accessOpen} type="submit">
        {loading ? 'Calculando…' : estimate ? 'Actualizar estimación' : 'Ver precio aproximado'} <ArrowRight size={18} aria-hidden="true"/>
      </button>}
    </form>
    {(type === 'custom' || estimate?.custom) && <div className="discovery-quick-result" role="status">
      <p>El precio de este proyecto depende de sus funciones. Cuéntanos tu idea y te ayudamos a definirla.</p>
      <button className="discovery-secondary" type="button" onClick={onExplore}>Contar mi idea <ArrowRight size={18} aria-hidden="true"/></button>
    </div>}
    {estimate && !estimate.custom && <>
      <div className="discovery-quick-result" role="status">
        <span>Inversión orientativa</span>
        <strong className="discovery-quick-price">{money.format(estimate.min)} a {money.format(estimate.max)}</strong>
        <p>Incluye diseño esencial adaptable a celular y las funciones elegidas. Dominio, alojamiento y servicios externos se revisan por separado.</p>
      </div>
      {staff ? <p>Para registrar un proyecto desde tu cuenta de equipo, abre <Link href={auth.user?.role === 'admin' ? '/admin/entrevistas' : '/equipo/entrevistas'}>Entrevistas NEXI</Link>.</p>
        : !showInterest ? <button className="discovery-action" type="button" onClick={() => setShowInterest(true)}>Me interesa, revisemos mi proyecto <ArrowRight size={18} aria-hidden="true"/></button>
        : <form className="discovery-quick-interest" onSubmit={requestInterview}>
          <fieldset disabled={sending || accessOpen}>
            <label>Nombre del proyecto
              <input ref={titleField} value={title} minLength={3} maxLength={180} required onChange={event => { setTitle(event.target.value); requestKey.current = null; }}/>
            </label>
            <label className="discovery-quick-consent"><input type="checkbox" checked={consent} required onChange={event => setConsent(event.target.checked)}/><span>Autorizo a TUKNEX a guardar mi idea y esta referencia para conversar sobre el proyecto. <Link href="/privacidad">Uso de mis datos</Link></span></label>
          </fieldset>
          <p className="discovery-quick-caption">La cotización formal se prepara después de la entrevista.</p>
          <button type="submit" className="discovery-action" disabled={!readyToSend || sending || accessOpen}>{sending ? 'Enviando…' : 'Solicitar entrevista'} <ArrowRight size={18} aria-hidden="true"/></button>
        </form>}
    </>}
    {error && <p className="discovery-error" role="alert">{error}</p>}
  </section>;
}
