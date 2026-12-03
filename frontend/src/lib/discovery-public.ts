import { hasDiscoveryValue, discoveryAnswerErrors } from './discovery/engine';
import { discoveryInterviewSchema, type DiscoveryInterview, type DiscoveryAnswer, type DiscoveryQuestion } from './discovery/schema';

export const DISCOVERY_RECOVERY_KEY = 'tuknex.discovery.v1';
export const DISCOVERY_RECOVERY_MS = 24 * 60 * 60 * 1000;
export type DiscoveryRecovery = { document: DiscoveryInterview; questionId: string; expiresAt: number };

/** Public recovery is tab-local, expiring, and excludes fields marked sensitive. */
export function serializeDiscoveryRecovery(document: DiscoveryInterview, questionId: string, now = Date.now()): string {
  const allowed = new Set(document.template.questions.filter(q => q.visibility !== 'internal' && !q.sensitive).map(q => q.id));
  const answers = Object.fromEntries(Object.entries(document.answers).filter(([id]) => allowed.has(id)));
  const clean: DiscoveryInterview = { ...document, answers, internalNotes: '', requirements: [], estimate: { currency: 'PEN', lines: [], marginPercent: 0, contingencyPercent: 0, discountPercent: 0, taxPercent: 0, paymentTerms: '', timeline: '', support: '', validity: '', approved: false }, status: 'draft', moduleDispositions: {} };
  return JSON.stringify({ version: 1, document: clean, questionId, expiresAt: now + DISCOVERY_RECOVERY_MS });
}
export function parseDiscoveryRecovery(raw: string | null, now = Date.now()): DiscoveryRecovery | null {
  if (!raw || raw.length > 800000) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const candidate = data as Record<string, unknown>;
    if (candidate.version !== 1 || typeof candidate.expiresAt !== 'number' || candidate.expiresAt <= now || candidate.expiresAt > now + DISCOVERY_RECOVERY_MS || typeof candidate.questionId !== 'string') return null;
    const parsed = discoveryInterviewSchema.safeParse(candidate.document);
    if (!parsed.success || parsed.data.template.questions.some(q => q.visibility === 'internal')) return null;
    // Re-sanitize even a previously valid stored value: local storage is not trusted.
    const safe = JSON.parse(serializeDiscoveryRecovery(parsed.data, candidate.questionId, now)) as DiscoveryRecovery;
    return { document: safe.document, questionId: candidate.questionId, expiresAt: candidate.expiresAt };
  } catch { return null; }
}
export function discoveryAnswerText(answer: DiscoveryAnswer | undefined, question?: DiscoveryQuestion): string {
  if (!answer || answer.status === 'pending' || answer.value === null) return 'Por definir juntos';
  if (answer.status === 'not_applicable') return 'No aplica';
  if (answer.status === 'excluded') return 'Fuera del alcance';
  if (answer.status === 'future') return 'Para una siguiente versión';
  const label = (value: string) => question?.options.find(option => option.value === value)?.label || value;
  const value = answer.value;
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value)) return value.map(item => typeof item === 'string' ? label(item) : Object.entries(item).map(([key, content]) => `${question?.columns.find(column => column.id === key)?.label || key}: ${typeof content === 'boolean' ? content ? 'Sí' : 'No' : content}`).join(' · ')).join('\n');
  return typeof value === 'string' ? label(value) : String(value);
}
export function isDiscoveryAnswered(answer: DiscoveryAnswer | undefined, question?: DiscoveryQuestion): boolean {
  if (!answer || ['pending', 'ai_suggested', 'proposed'].includes(answer.status)) return false;
  if (['excluded', 'future', 'not_applicable'].includes(answer.status)) return true;
  if (!hasDiscoveryValue(answer.value) || (question && discoveryAnswerErrors(question, answer).length > 0)) return false;
  if (typeof answer.value === 'string') return answer.value.trim().length > 0;
  if (Array.isArray(answer.value)) return answer.value.length > 0 && answer.value.some(item => typeof item === 'string' ? item.trim().length > 0 : Object.values(item).some(value => typeof value === 'string' ? value.trim().length > 0 : typeof value === 'number' || value === true));
  return true;
}

