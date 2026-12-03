'use client';

import { useRef, useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import Link from 'next/link';
import { billingBase } from '@/lib/billing/api';
import type { QuoteResult } from '@/lib/quote/contracts';
import type { MinimalEstimateInput } from '@/lib/quote/estimate-input';

const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

export function DiscoveryWebReference({ input }: { input: MinimalEstimateInput }) {
  const [estimate, setEstimate] = useState<QuoteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function calculate() {
    if (loading) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setEstimate(null);
    setError('');
    try {
      const response = await fetch(`${billingBase}/api/public/estimate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      if (!response.ok) throw new Error('El cálculo no está disponible en este momento. Puedes enviar tu idea de todos modos.');
      const result = await response.json() as QuoteResult;
      if (!result.custom && (!Number.isFinite(result.min) || !Number.isFinite(result.max) || result.currency !== 'PEN')) throw new Error('El cálculo no devolvió un rango válido. Lo podemos revisar contigo.');
      if (!controller.signal.aborted) setEstimate(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'No se pudo obtener una referencia.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <section className="discovery-web-reference" aria-labelledby="discovery-web-reference-title">
    <h3 id="discovery-web-reference-title"><Calculator size={18} aria-hidden="true"/> Referencia para tu web</h3>
    <p>Consulta un rango en soles para las funciones elegidas, con diseño esencial y plazo flexible. Solo se envían las opciones de cálculo.</p>
    {estimate && <div role="status">
      <strong>{estimate.custom ? 'Necesita evaluación personalizada' : `${soles.format(estimate.min)} a ${soles.format(estimate.max)}`}</strong>
      <p>Confirmaremos el importe al revisar tu alcance. Puedes ver otros diseños en el <Link href="/cotizar/web">cotizador visual</Link>.</p>
    </div>}
    <button type="button" className="discovery-secondary" disabled={loading} onClick={() => void calculate()}>{loading ? 'Calculando…' : estimate ? 'Actualizar referencia' : 'Calcular referencia'}</button>
    {error && <p className="discovery-error" role="alert">{error}</p>}
  </section>;
}
