'use client';

import { billingBase, billingRequest, savePdf } from '@/lib/billing/api';
import type { DiscoveryInterview, DiscoveryTemplate, DiscoveryAnswer } from '@/lib/discovery/schema';

export interface DiscoveryQuickEstimate { min:number; max:number; currency:'PEN'; label:string; acceptedAt:string; }
export interface DiscoveryRecord {
  id: string; title: string; clientId: string | null; assigneeId: string | null; createdById: string;
  quickEstimate?: DiscoveryQuickEstimate | null; revision: number; document: DiscoveryInterview; createdAt: string; updatedAt: string;
}
export interface DiscoveryTemplateRecord { template: DiscoveryTemplate; revision: number; publishedVersion?: number | null; updatedAt?: string; }
export interface DiscoveryVersion { revision: number; title: string; reason: string; createdAt: string; document?: DiscoveryInterview; }
export interface DiscoverySuggestion { id: string; kind: 'requirement' | 'question' | 'risk' | 'module'; title: string; description: string; module: string; evidenceQuestionIds: string[]; acceptanceCriteria: string[]; }
export interface DiscoveryAiRun { id: string; sourceRevision: number; provider: string; model: string; report: { summary: string; suggestions: DiscoverySuggestion[]; ambiguities: string[]; pendingDecisions: string[] }; reviews: { suggestionId: string; decision: 'accepted' | 'rejected'; reviewed: DiscoverySuggestion; createdAt: string }[]; createdAt: string; }
export type DiscoveryExportKind = 'commercial' | 'requirements' | 'blueprint' | 'backlog' | 'codex' | 'figma';
const base = 'team/discovery-interviews';
const post = <T>(path: string, body: unknown) => billingRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
export const discoveryApi = {
  pricing: () => billingRequest<{ revision: number; configuration: DiscoveryInterview['estimate']; updatedAt: string }>('admin/discovery-pricing'),
  savePricing: (revision: number, configuration: DiscoveryInterview['estimate']) => billingRequest<{ revision: number; configuration: DiscoveryInterview['estimate']; updatedAt: string }>('admin/discovery-pricing', { method: 'PATCH', body: JSON.stringify({ revision, configuration }) }),
  list: (signal?: AbortSignal) => billingRequest<DiscoveryRecord[]>(base, { signal }),
  get: (id: string) => billingRequest<DiscoveryRecord>(`${base}/${encodeURIComponent(id)}`),
  templates: () => billingRequest<DiscoveryTemplate[]>('team/discovery-interviews/templates'),
  adminTemplates: () => billingRequest<DiscoveryTemplateRecord[]>('admin/discovery-templates'),
  create: (title: string, templateId: string, templateVersion: number, idempotencyKey: string) => post<DiscoveryRecord>(base, { title, templateId, templateVersion, idempotencyKey }),
  save: (record: DiscoveryRecord, document: DiscoveryInterview, confirmDeactivation = false) => billingRequest<DiscoveryRecord>(`${base}/${record.id}`, { method: 'PATCH', body: JSON.stringify({ revision: record.revision, title: record.title, document, confirmDeactivation }) }),
  assign: (record: DiscoveryRecord, assignment: {clientId?:string;assigneeId?:string|null}) => billingRequest<DiscoveryRecord>(base + '/' + record.id, { method: 'PATCH', body: JSON.stringify({ revision: record.revision, document: record.document, ...assignment }) }),
  clone: (id: string, idempotencyKey: string) => post<DiscoveryRecord>(`${base}/${id}/clone`, { idempotencyKey }),
  approve: (record: DiscoveryRecord) => post<DiscoveryRecord>(`${base}/${record.id}/approve`, { revision: record.revision }),
  versions: (id: string) => billingRequest<DiscoveryVersion[]>(`${base}/${id}/versions`),
  version: (id: string, revision: number) => billingRequest<DiscoveryVersion>(`${base}/${id}/versions/${revision}`),
  analysis: (id: string) => billingRequest<DiscoveryAiRun[]>(`${base}/${id}/analysis`),
  analyze: (record: DiscoveryRecord) => post<DiscoveryAiRun>(`${base}/${record.id}/analyze`, { revision: record.revision, consent: true, policyVersion: 'nexi-discovery-2026-11-28' }),
  review: (record: DiscoveryRecord, runId: string, suggestionId: string, decision: 'accepted' | 'rejected', suggestion?: DiscoverySuggestion) => post<DiscoveryRecord>(`${base}/${record.id}/suggestions/${suggestionId}/review`, { revision: record.revision, runId, decision, ...(suggestion ? { suggestion } : {}) }),
  saveTemplate: (template: DiscoveryTemplate, revision?: number) => post<DiscoveryTemplateRecord>('admin/discovery-templates', { template, ...(revision !== undefined ? { revision } : {}) }),
  publishTemplate: (record: DiscoveryTemplateRecord) => post<DiscoveryTemplateRecord>(`admin/discovery-templates/${record.template.id}/publish`, { revision: record.revision }),
};
export async function exportDiscovery(id: string, kind: DiscoveryExportKind, format: 'json' | 'md' | 'pdf' | 'csv', audience: 'internal' | 'client' = kind === 'commercial' ? 'client' : 'internal') {
  const response = await fetch(`${billingBase}/api/${base}/${encodeURIComponent(id)}/export?${new URLSearchParams({ kind, format, audience })}`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(30000) });
  if (!response.ok) { const error = await response.json().catch(() => null); throw new Error(error?.message || 'No se pudo generar el documento.'); }
  const filename = response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || `NEXI-${kind}.${format}`;
  savePdf(await response.blob(), filename);
}
export function downloadDiscoveryJson(document: DiscoveryInterview, title: string) {
  savePdf(new Blob([JSON.stringify({ title, document }, null, 2)], { type: 'application/json' }), 'NEXI-cambios-locales.json');
}
export function answerWith(value: DiscoveryAnswer['value'], status: DiscoveryAnswer['status'] = 'proposed'): DiscoveryAnswer {
  return { value, status, origin: 'administrator', evidence: [], updatedAt: new Date().toISOString() };
}
