import test from 'node:test';
import assert from 'node:assert/strict';
import { discoveryAnswerSchema } from '../../lib/discovery/schema';
import { DEFAULT_DISCOVERY_TEMPLATE } from '../../lib/discovery/catalog';
import { bookingExampleError, bookingExampleText, initialBookingExample, planHelpApplication, questionHelpTopics, visualExampleValue } from './question-help-data';
const question=(id:string)=>DEFAULT_DISCOVERY_TEMPLATE.questions.find(q=>q.id===id)!;
test('help examples stay administrative proposals and preserve the original answer until explicitly applied',()=>{
 const previous=discoveryAnswerSchema.parse({value:'Respuesta real del cliente',status:'confirmed',origin:'client',evidence:['nota:reunion']});
 const before=JSON.stringify(previous),plan=planHelpApplication(question('business.tobe'),previous,'Propuesta editable','2026-12-03T10:00:00.000Z');
 assert.equal(plan.requiresConfirmation,true);assert.equal(plan.answer.status,'proposed');assert.equal(plan.answer.origin,'administrator');assert.deepEqual(plan.answer.evidence,['nota:reunion']);assert.equal(JSON.stringify(previous),before);assert.deepEqual(plan.errors,[]);
});
test('an empty answer needs no replacement confirmation but exclusions and negative decisions do',()=>{
 assert.equal(planHelpApplication(question('business.tobe'),undefined,'Ejemplo').requiresConfirmation,false);
 assert.equal(planHelpApplication(question('workers.attendance'),discoveryAnswerSchema.parse({value:false,status:'confirmed',origin:'client'}),true).requiresConfirmation,true);
 assert.equal(planHelpApplication(question('business.tobe'),discoveryAnswerSchema.parse({value:null,status:'excluded',origin:'client'}),'Ejemplo').requiresConfirmation,true);
});
test('WhatsApp and form examples match allowed options instead of introducing new choices',()=>{
 const q=question('web.content');assert.deepEqual(visualExampleValue(q,'contact','whatsapp',initialBookingExample),['whatsapp']);assert.deepEqual(visualExampleValue(q,'contact','form',initialBookingExample),['forms']);
 assert.deepEqual(planHelpApplication(q,undefined,['forms']).errors,[]);assert.ok(planHelpApplication(q,undefined,['unknown-option']).errors.length);
});
test('no reservations does not select bookings or overwrite the solution question',()=>{
 const sample={...initialBookingExample,mode:'none' as const};assert.equal(visualExampleValue(question('solution.types'),'booking','',sample),null);assert.match(bookingExampleText(sample),/no permitirá reservar/);assert.deepEqual(questionHelpTopics(question('solution.types')),['booking']);
});
test('double hours preserve two separate windows and reject overlap or inverted times',()=>{
 assert.equal(bookingExampleError(initialBookingExample),null);assert.match(bookingExampleText(initialBookingExample),/09:00 a 13:00 y de 16:00 a 20:00/);assert.ok(bookingExampleError({...initialBookingExample,secondStart:'12:00'}));assert.ok(bookingExampleError({...initialBookingExample,end:'08:00'}));
});
test('examples do not mutate the pinned catalog and oversized edits report errors safely',()=>{
 const q=question('production.stages'),before=JSON.stringify(q);const value=visualExampleValue(q,'production','',initialBookingExample);assert.ok(Array.isArray(value));assert.deepEqual(planHelpApplication(q,undefined,value).errors,[]);assert.equal(JSON.stringify(q),before);assert.ok(planHelpApplication(q,undefined,['x'.repeat(2100)]).errors.length);
});
