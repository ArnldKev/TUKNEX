import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiscoveryInterview, publicDiscoveryTemplate } from './discovery/engine';
import { DEFAULT_DISCOVERY_TEMPLATE } from './discovery/catalog';
import type { DiscoveryAnswer } from './discovery/schema';
import { parseDiscoveryRecovery, serializeDiscoveryRecovery, DISCOVERY_RECOVERY_MS, isDiscoveryAnswered, discoveryAnswerText } from './discovery-public';
const answer = (value: DiscoveryAnswer['value']): DiscoveryAnswer => ({ value, status: 'confirmed', origin: 'client', evidence: [] });
const now = 1_700_000_000_000;
test('public recovery strips sensitive fields and internal metadata', () => {
 const doc = createDiscoveryInterview(publicDiscoveryTemplate(DEFAULT_DISCOVERY_TEMPLATE));
 doc.answers['business.name'] = answer('Sensitive company'); doc.answers['business.problem'] = answer('Pedidos duplicados');
 doc.internalNotes = 'Secret notes'; doc.estimate.marginPercent = 32; doc.estimate.paymentTerms = 'Private terms';
 const raw = serializeDiscoveryRecovery(doc, 'business.problem', now);
 for(const secret of ['Sensitive company','Secret notes','Private terms']) assert.ok(!raw.includes(secret));
 const restored = parseDiscoveryRecovery(raw, now+1000); assert.ok(restored);
 assert.equal(restored.document.answers['business.problem'].value, 'Pedidos duplicados');
 assert.equal(restored.document.answers['business.name'],undefined); assert.equal(restored.document.estimate.marginPercent,0); assert.equal(restored.document.status,'draft');
});
test('recovery expires and rejects malformed or oversized data without extending expiry on read', () => {
 const raw = serializeDiscoveryRecovery(createDiscoveryInterview(publicDiscoveryTemplate(DEFAULT_DISCOVERY_TEMPLATE)), 'business.goal',now);
 assert.equal(parseDiscoveryRecovery(raw,now+DISCOVERY_RECOVERY_MS),null); assert.equal(parseDiscoveryRecovery(raw,now-1),null);
 assert.equal(parseDiscoveryRecovery('{',now),null); assert.equal(parseDiscoveryRecovery('x'.repeat(800001),now),null);
 assert.equal(parseDiscoveryRecovery(raw,now+5000)?.expiresAt,now+DISCOVERY_RECOVERY_MS);
});
test('recovery rejects internal questionnaires and sanitizes untrusted metadata', () => {
 const wrap = (document: ReturnType<typeof createDiscoveryInterview>) => JSON.stringify({version:1,document,questionId:'business.goal',expiresAt:now+1000});
 assert.equal(parseDiscoveryRecovery(wrap(createDiscoveryInterview(DEFAULT_DISCOVERY_TEMPLATE)),now),null);
 const doc=createDiscoveryInterview(publicDiscoveryTemplate(DEFAULT_DISCOVERY_TEMPLATE)); doc.internalNotes='Secret';doc.answers['business.name']=answer('Secret company');
 const restored=parseDiscoveryRecovery(wrap(doc),now);assert.equal(restored?.document.internalNotes,'');assert.equal(restored?.document.answers['business.name'],undefined);
});
test('pending is different from false and empty rows are not completed', () => {
 assert.equal(isDiscoveryAnswered(answer(false)),true);assert.equal(isDiscoveryAnswered(answer(0)),true);
 assert.equal(isDiscoveryAnswered({...answer('Maybe'),status:'pending'}),false);assert.equal(isDiscoveryAnswered({...answer('Suggestion'),status:'ai_suggested'}),false);
 for(const value of [[''],[{}],[{name:'',enabled:false}]]) assert.equal(isDiscoveryAnswered(answer(value)),false);
 assert.equal(isDiscoveryAnswered(answer([{name:'Ventas'}])),true);assert.equal(discoveryAnswerText(answer(false)),'No');assert.equal(discoveryAnswerText({...answer(false),status:'pending'}),'Por definir juntos');
});
test('recovery retains ordinary inactive answers for a later return', () => {
 const doc=createDiscoveryInterview(publicDiscoveryTemplate(DEFAULT_DISCOVERY_TEMPLATE));const question=doc.template.questions.find(q=>q.module==='web'&&!q.sensitive);assert.ok(question);
 doc.answers[question.id]=answer('Preferencia anterior');const restored=parseDiscoveryRecovery(serializeDiscoveryRecovery(doc,'business.goal',now),now);
 assert.equal(restored?.document.answers[question.id].value,'Preferencia anterior');
});
