import { discoveryAnswerSchema, type DiscoveryAnswer, type DiscoveryQuestion } from '@/lib/discovery/schema';
import { discoveryAnswerErrors, hasDiscoveryValue } from '@/lib/discovery/engine';

export type VisualHelpTopic = 'contact' | 'booking' | 'inventory' | 'production';
export const visualHelpTopics: Record<VisualHelpTopic, { title: string; subtitle: string; prompts: string[] }> = {
 contact: { title: 'Una consulta, dos caminos', subtitle: 'Compara conversar de inmediato con recibir una solicitud organizada.', prompts: ['¿Quién recibe y responde cada consulta?', '¿Qué datos se piden y dónde se conservan?', '¿Necesitan seguimiento o solo recibir el mensaje?'] },
 booking: { title: 'Reservas y horarios', subtitle: 'Mostrar un horario y reservar una cita son decisiones diferentes.', prompts: ['¿Solo se muestra el horario o se bloquea una cita?', '¿La reserva es por persona, servicio, espacio o equipo?', '¿Cuánto dura una cita y quién aprueba, cancela o reprograma?'] },
 inventory: { title: 'Del stock al despacho', subtitle: 'Distingue existencias físicas, unidades reservadas y disponibilidad.', prompts: ['¿Qué evento reserva unidades y cuál descuenta existencias?', '¿Qué ocurre al cancelar, devolver o corregir un movimiento?', '¿Se permite stock negativo y quién lo autoriza?'] },
 production: { title: 'Una orden, varias etapas', subtitle: 'Cada avance necesita un responsable y una forma de validarlo.', prompts: ['¿Las etapas son consecutivas o pueden ocurrir en paralelo?', '¿Se aprueban cantidades parciales y quién las valida?', '¿Cómo se corrigen defectos, retrabajos o avances ya aprobados?'] },
};
export function questionHelpTopics(question: DiscoveryQuestion): VisualHelpTopic[] {
 if (question.module === 'inventory') return ['inventory'];
 if (question.module === 'production') return ['production'];
 if (['solution.types','quality.exclusions'].includes(question.id)) return ['booking'];
 if (question.id === 'solution.modules') return ['inventory','production'];
 if (['web.content','sales.channels','web.process','integrations.automation'].includes(question.id)) return ['contact'];
 if (['business.asis','business.tobe'].includes(question.id)) return ['contact','booking','inventory','production'];
 if (/reservas|citas|horario/i.test(question.title) && question.module !== 'sales') return ['booking'];
 return [];
}
export interface BookingExample { mode: 'none' | 'single' | 'split'; start: string; end: string; secondStart: string; secondEnd: string }
export const initialBookingExample: BookingExample = { mode: 'split', start: '09:00', end: '13:00', secondStart: '16:00', secondEnd: '20:00' };
export function bookingExampleError(example: BookingExample): string | null {
 if (example.mode === 'none') return null;
 const time=/^([01]\d|2[0-3]):[0-5]\d$/;
 if (!time.test(example.start)||!time.test(example.end)||example.end<=example.start) return 'El primer bloque debe terminar después de su inicio.';
 if (example.mode==='split'&&(!time.test(example.secondStart)||!time.test(example.secondEnd)||example.secondEnd<=example.secondStart||example.secondStart<example.end)) return 'El segundo bloque debe empezar al terminar el primero o después, y tener una hora de salida posterior.';
 return null;
}
export function bookingExampleText(example: BookingExample): string {
 if (example.mode==='none') return 'Esta versión mostrará el horario de atención, pero no permitirá reservar citas ni bloquear disponibilidad. Las consultas se coordinarán directamente con el negocio.';
 return `Propuesta por validar: atención de lunes a viernes de ${example.start} a ${example.end}${example.mode==='split'?` y de ${example.secondStart} a ${example.secondEnd}`:''}. ${example.mode==='split'?'El intervalo entre ambos bloques no admite reservas. ':''}Antes de confirmar el alcance, definir duración de las citas, recursos disponibles, anticipación, feriados, cancelación y reprogramación.`;
}
export function visualExampleValue(question: DiscoveryQuestion, topic: VisualHelpTopic, variant: string, booking: BookingExample): DiscoveryAnswer['value'] | null {
 const prose = ['textarea','text','voice'].includes(question.type);
 if (topic==='contact') {
  if (question.id==='web.content') return [variant==='form'?'forms':'whatsapp'].filter(value=>question.options.some(option=>option.value===value));
  if (question.id==='sales.channels'&&variant!=='form') return ['whatsapp'].filter(value=>question.options.some(option=>option.value===value));
  if (prose) return variant==='form'?'Propuesta por validar: el visitante envía nombre, medio de contacto y necesidad mediante un formulario. El equipo recibe la solicitud y confirma su recepción. Definir destinatario, seguimiento, tiempo de respuesta y conservación de datos.':'Propuesta por validar: un botón abre WhatsApp con un mensaje inicial editable. El equipo atiende la conversación. Definir número responsable, horario de atención y si se necesita registrar el seguimiento fuera del chat.';
 }
 if (topic==='booking') {
  if (question.id==='solution.types'&&booking.mode!=='none') return ['booking'].filter(value=>question.options.some(option=>option.value===value));
  if (question.id==='quality.exclusions') return booking.mode==='none'?bookingExampleText(booking):null;
  if (prose) return bookingExampleText(booking);
 }
 if (topic==='inventory') {
  if (question.id==='solution.modules') return ['inventory'].filter(value=>question.options.some(option=>option.value===value));
  if (question.id==='inventory.types') return ['raw','finished'].filter(value=>question.options.some(option=>option.value===value));
  if (question.id==='inventory.movements') return ['receipts','issues','reservation'].filter(value=>question.options.some(option=>option.value===value));
  if (question.id==='inventory.stock_event'||['business.asis','business.tobe'].includes(question.id)) return variant==='dispatch'?'Propuesta por validar: al despachar se descuentan las unidades del stock físico y se liberan las reservas del pedido. Las devoluciones y anulaciones requieren un movimiento trazable, con responsable y motivo.':'Propuesta por validar: confirmar un pedido reserva sus unidades sin descontar el stock físico. Disponible = existencias menos reservas. Cancelar un pedido libera la reserva; definir qué ocurre si no hay unidades suficientes.';
 }
 if (topic==='production') {
  if (question.id==='solution.modules') return ['production'].filter(value=>question.options.some(option=>option.value===value));
  if (question.id==='production.stages') return ['Preparación','Fabricación','Control de calidad','Ingreso a almacén'];
  if (question.id==='production.approval'||['business.asis','business.tobe'].includes(question.id)) return 'Propuesta por validar: el responsable registra el avance de cada etapa. El supervisor revisa cantidad y calidad antes de aprobar. Los avances rechazados vuelven a revisión sin registrarse como producción terminada. Definir aprobaciones parciales y correcciones posteriores.';
 }
 return null;
}
export function planHelpApplication(question: DiscoveryQuestion, previous: DiscoveryAnswer | undefined, value: DiscoveryAnswer['value'], now = new Date().toISOString()) {
 const raw:DiscoveryAnswer={value,status:'proposed',origin:'administrator',evidence:[...(previous?.evidence||[])],updatedAt:now};
 const parsed=discoveryAnswerSchema.safeParse(raw);
 const answer=parsed.success?parsed.data:raw;
 const errors=parsed.success?discoveryAnswerErrors(question,answer):parsed.error.issues.map(issue=>issue.message);
 if(!hasDiscoveryValue(value)) errors.push('Completa el ejemplo antes de usarlo.');
 return {answer,errors,requiresConfirmation:hasDiscoveryValue(previous?.value)||!!previous&&['confirmed','not_applicable','excluded','future'].includes(previous.status)};
}
