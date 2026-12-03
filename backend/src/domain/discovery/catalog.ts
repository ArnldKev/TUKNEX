// Identical in backend/src/domain/discovery and frontend/src/lib/discovery.
import { discoveryTemplateSchema, discoveryQuestionSchema, type DiscoveryQuestion, type DiscoveryModule } from './schema';
const modules:DiscoveryModule[]=[
 {id:'context',name:'Negocio y objetivos',description:'El punto de partida de tu proyecto.',icon:'compass',dependencies:[]},
 {id:'inventory',name:'Inventario y almacenes',description:'Saber qué tienes, dónde está y cuándo reponer.',icon:'boxes',dependencies:[]},
 {id:'production',name:'Producción',description:'Organizar la fabricación, los avances y la calidad.',icon:'factory',dependencies:['inventory']},
 {id:'workers',name:'Trabajadores y pagos',description:'Responsabilidades, remuneraciones y liquidaciones.',icon:'users',dependencies:[]},
 {id:'sales',name:'Ventas y pedidos',description:'Desde una solicitud hasta su entrega y cobro.',icon:'shopping-cart',dependencies:[]},
 {id:'purchasing',name:'Compras y proveedores',description:'Abastecer el negocio y controlar lo recibido.',icon:'package',dependencies:[]},
 {id:'crm',name:'Clientes y CRM',description:'Conocer clientes y dar seguimiento a oportunidades.',icon:'contact',dependencies:[]},
 {id:'finance',name:'Finanzas y costos',description:'Caja, cuentas pendientes y rentabilidad.',icon:'wallet',dependencies:[]},
 {id:'logistics',name:'Logística y entregas',description:'Despachos, seguimiento e incidencias.',icon:'truck',dependencies:[]},
 {id:'web',name:'Sitio web y tienda',description:'Una experiencia que presenta y vende tu negocio.',icon:'globe',dependencies:[]},
 {id:'reports',name:'Reportes y decisiones',description:'Indicadores útiles, con fórmulas y responsables claros.',icon:'chart',dependencies:[]},
 {id:'security',name:'Roles y seguridad',description:'Cada persona accede a lo que necesita.',icon:'shield',dependencies:[]},
 {id:'integrations',name:'Integraciones y automatización',description:'Conectar herramientas y evitar tareas repetidas.',icon:'workflow',dependencies:[]},
 {id:'quality',name:'Calidad y validación',description:'Acordar cómo comprobar que la solución funciona.',icon:'check',dependencies:[]},
];
const options=(entries:string[])=>entries.map(entry=>{const [value,...label]=entry.split(':');return {value,label:label.join(':')||value};});
const condition=(questionId:string,value:string|boolean,operator:'equals'|'includes'='equals')=>({questionId,operator,value});
let sequence=0;
const questions:DiscoveryQuestion[]=[];
function q(module:string,key:string,title:string,type:DiscoveryQuestion['type']='textarea',extra:Partial<DiscoveryQuestion>={}){
 questions.push(discoveryQuestionSchema.parse({id:key,module,stage:module==='context'?'context':module==='quality'||module==='security'?'security':'processes',title,type,order:sequence++,...extra}));
}
const critical={required:true,importance:'critical' as const};
const cols=(entries:string[])=>entries.map(entry=>{const [id,...label]=entry.split(':');return {id,label:label.join(':'),type:'text' as const};});
q('context','business.name','¿Cómo se llama tu negocio?','text',{...critical,requirement:false,sensitive:true});
q('context','project.name','Démosle un nombre a tu proyecto','text',{...critical,requirement:false});
q('context','business.activity','¿A qué se dedica tu negocio?','multiselect',{...critical,options:options(['manufacture:Fabricamos productos','trade:Vendemos productos','services:Ofrecemos servicios']),help:'Puedes elegir más de una actividad. Así haremos preguntas que tengan sentido para ti.'});
q('context','business.sector','¿En qué rubro y ciudades trabajas?','text',{requirement:false});
q('context','business.contacts','¿Quién participa y quién aprueba el alcance?','table',{...critical,sensitive:true,columns:cols(['name:Nombre','role:Responsabilidad','approval:Qué puede aprobar'])});
q('context','business.scale','Personas, usuarios, locales y almacenes','table',{columns:cols(['concept:Trabajadores / usuarios / locales / almacenes','quantity:Cantidad estimada','location:Ubicación'])});
q('context','business.tools','¿Qué herramientas usan hoy?','list',{examples:['Excel para pedidos','Cuaderno para registrar producción','Un sistema que necesita integrarse']});
q('context','business.problem','¿Qué te está haciendo perder más tiempo u oportunidades?','textarea',{...critical,stage:'diagnosis',examples:['No sé cuánto stock real tengo','Mis clientes preguntan y se pierde el seguimiento']});
q('context','business.goal','¿Qué debería mejorar para que este proyecto valga la pena?','textarea',{...critical,stage:'diagnosis',examples:['Ver el avance de cada pedido sin llamar a cada área']});
q('context','business.success','¿Cómo sabremos que lo logramos?','table',{stage:'diagnosis',columns:cols(['indicator:Indicador','current:Situación actual','target:Resultado deseado','measurement:Cómo se medirá']),help:'No necesitas inventar cifras; puedes dejarlas pendientes para validarlas juntos.'});
q('context','business.asis','Cuéntanos cómo funciona hoy, de principio a fin','textarea',{stage:'diagnosis',help:'Incluye responsables, aprobaciones, tareas manuales, errores y datos duplicados.'});
q('context','business.tobe','¿Cómo te gustaría que funcionara?','textarea',{stage:'diagnosis',help:'Indica qué pasos conservar, automatizar o reemplazar.'});
q('context','project.budget','¿Tienes un presupuesto de referencia?','money',{requirement:false,help:'Es una referencia para explorar alternativas; todavía no es una cotización.',validation:{min:0}});
q('context','project.deadline','¿Hay una fecha objetivo?','date',{requirement:false});
q('context','project.deadline_reason','¿Qué ocurre si no se llega a esa fecha?','textarea',{visibleWhen:[{questionId:'project.deadline',operator:'answered'}],requirement:false});
q('context','solution.types','¿Qué experiencia quieres crear?','multiselect',{...critical,stage:'solution',options:options(['landing:Una página para presentar una idea','corporate:La web de mi empresa','ecommerce:Una tienda virtual','booking:Reservas y citas','inventory:Control de inventario','pos:Punto de venta','production:Gestión de producción','workers:Gestión de trabajadores','crm:Seguimiento de clientes','erp:Un ERP para conectar mi negocio','administrative:Un sistema administrativo','analytics:Un dashboard de indicadores','education:Una plataforma educativa','logistics:Gestión logística','custom:Una solución a medida'])});
q('context','solution.modules','¿Qué partes del negocio te gustaría conectar?','multiselect',{...critical,stage:'solution',options:modules.filter(m=>!['context','quality'].includes(m.id)).map(m=>({value:m.id,label:m.name,description:m.description})),help:'Elegir un módulo abre preguntas para descubrir su alcance. Las dependencias se revisan contigo; no se contratan automáticamente.'});
q('context','solution.priorities','¿Qué debe estar en la primera versión y qué puede esperar?','table',{stage:'solution',columns:cols(['feature:Función','priority:Imprescindible / deseable / futuro','reason:Por qué'])});
q('inventory','inventory.types','¿Qué necesitas controlar en inventario?','multiselect',{...critical,options:options(['raw:Materias primas','finished:Productos terminados','wip:Productos en proceso','third_party:Productos de terceros'])});
q('inventory','inventory.identity','¿Cómo identifican y agrupan los productos?','multiselect',{options:options(['sku:SKU o código interno','barcode:Código de barras o QR','category:Categorías y subcategorías','model:Modelo','size:Talla','color:Color','presentation:Presentación'])});
q('inventory','inventory.units','¿En qué unidades compran, producen y venden?','list',{...critical,examples:['par','docena surtida','caja de 24 unidades']});
q('inventory','inventory.conversions','¿Cómo se convierten unidades y se forman paquetes surtidos?','table',{...critical,columns:cols(['unit:Unidad o paquete','composition:Composición exacta','conversion:Conversión','validation:Restricciones']),help:'Ejemplo: una docena puede contener modelos y tallas diferentes. Aclaremos cantidades y cómo afectan al stock.'});
q('inventory','inventory.locations','¿Cómo se organizan los almacenes y sus ubicaciones?','table',{columns:cols(['warehouse:Almacén','location:Ubicación interna','restriction:Acceso o restricción'])});
q('inventory','inventory.movements','¿Qué movimientos necesitas registrar?','multiselect',{options:options(['receipts:Entradas','issues:Salidas','transfers:Transferencias','adjustments:Ajustes','kardex:Kardex','counts:Inventarios físicos','returns:Devoluciones','losses:Daños y mermas','reservation:Reservas'])});
q('inventory','inventory.stock_event','¿En qué momento exacto se descuenta y se reserva el stock?','textarea',{...critical,help:'Distingue confirmar pedido, entregar materiales, aprobar producción, vender y despachar.'});
q('inventory','inventory.negative','¿Se permite operar sin stock suficiente?','radio',{...critical,options:options(['block:Bloquear','authorize:Requiere autorización','allow:Permitir y registrar']),help:'La respuesta pendiente no significa permitir stock negativo.'});
q('inventory','inventory.traceability','¿Qué trazabilidad es necesaria?','multiselect',{options:options(['lot:Lotes','serial:Números de serie','expiry:Vencimientos','origin:Origen del producto','history:Historial de movimientos'])});
q('inventory','inventory.replenishment','¿Cómo se calculan mínimos, máximos y alertas de reposición?');
q('inventory','inventory.valuation','¿Cómo se valoriza el inventario y quién valida ese criterio?');
q('inventory','inventory.import','¿Qué datos se importarán y cómo se validan los archivos?','textarea',{examples:['Catálogo CSV con código único, nombre, talla y stock inicial']});
q('production','production.mode','¿Fabrican para stock, bajo pedido o de ambas formas?','multiselect',{...critical,options:options(['stock:Para stock','order:Bajo pedido'])});
q('production','production.stages','Ordenemos las etapas de fabricación','ordered',{...critical,examples:['Corte','Aparado','Armado','Pegado','Acabado'],help:'Escribe las etapas de tu industria en el orden real. Las etapas paralelas se detallan en la siguiente pregunta.'});
q('production','production.parallel','¿Hay etapas paralelas y responsables diferentes?','table',{columns:cols(['stage:Etapa','parallel:Puede ejecutarse junto con','owner:Responsable','equipment:Máquinas o equipos'])});
q('production','production.bom','¿Qué materiales necesita cada producto y cómo se calcula el consumo?','table',{...critical,columns:cols(['product:Producto','material:Material','quantity:Cantidad y unidad','waste:Merma prevista'])});
q('production','production.material_return','¿Cómo se registran el consumo real y la devolución de materiales sobrantes?','textarea',{...critical});
q('production','production.capacity','¿Cómo se mide capacidad, carga de trabajo y tiempos?');
q('production','production.assignment','¿Cómo se asignan trabajadores y se registra el avance?','textarea',{...critical});
q('production','production.partial','¿Se permite registrar entregas o avances parciales?','toggle');
q('production','production.partial_rules','¿Cómo se controla lo parcial y lo que permanece en proceso?','textarea',{visibleWhen:[condition('production.partial',true)],...critical});
q('production','production.approval','¿Quién aprueba o rechaza la producción y qué valida?','textarea',{...critical});
q('production','production.defects','¿Qué ocurre con piezas defectuosas, retrabajos y mermas?','textarea',{...critical});
q('production','production.corrections','¿Cómo se corrige una producción después de ser aprobada?','textarea',{...critical,help:'Define quién autoriza, la reversión de stock y el impacto en pagos ya liquidados.'});
q('production','production.cancel','¿Qué ocurre al cancelar una orden iniciada?');
q('production','production.finished_entry','¿Cuándo y cómo ingresa el producto terminado al almacén?','textarea',{...critical});
q('production','production.costs','¿Cómo se registran costos y trazabilidad por orden o producto?');
q('workers','workers.roles','¿Qué tipos de trabajadores, cargos y responsabilidades existen?','table',{columns:cols(['role:Cargo o tipo','area:Área','responsibility:Responsabilidad'])});
q('workers','workers.pay_mode','¿Cómo calculan la remuneración?','multiselect',{...critical,options:options(['fixed:Sueldo fijo','hourly:Por horas','piecework:Por producción','commission:Comisiones'])});
q('workers','workers.pay_scope','¿Necesitas liquidación interna o planillas legales completas?','radio',{...critical,options:options(['operational:Liquidación operativa interna','payroll:Planillas legales completas']),help:'Son alcances distintos. Los requisitos legales y proveedores requieren una evaluación específica.'});
q('workers','workers.tariffs','¿Cómo varían las tarifas por trabajador, etapa, producto y unidad?','table',{...critical,visibleWhen:[condition('workers.pay_mode','piecework','includes')],columns:cols(['worker:Trabajador o grupo','stage:Etapa','product:Producto','unit:Unidad','rate:Tarifa acordada','effective:Vigencia'])});
q('workers','workers.formula','¿Cuál es la fórmula exacta del pago por producción?','textarea',{...critical,visibleWhen:[condition('workers.pay_mode','piecework','includes')],help:'Aclara unidades aprobadas, tarifa vigente, adelantos, bonos, descuentos y redondeo.'});
q('workers','workers.approval','¿Qué producción entra al pago y quién la aprueba?','textarea',{...critical,visibleWhen:[condition('workers.pay_mode','piecework','includes')]});
q('workers','workers.frequency','¿Cada cuánto liquidan y cuál es la fecha de corte?','text',{...critical});
q('workers','workers.tariff_changes','¿Qué tarifa se aplica si cambia durante la semana?','textarea',{...critical,visibleWhen:[condition('workers.pay_mode','piecework','includes')]});
q('workers','workers.adjustments','¿Cómo se tratan adelantos, bonos, descuentos y correcciones?','textarea',{...critical});
q('workers','workers.partial_payments','¿Cómo se asignan pagos parciales y se conserva el saldo?');
q('workers','workers.attendance','¿Necesitas registrar asistencia?','toggle',{...critical,help:'Si eliges No, la asistencia queda fuera del alcance.'});
q('workers','workers.attendance_rules','¿Cómo funcionan turnos, incidencias y correcciones de asistencia?','textarea',{visibleWhen:[condition('workers.attendance',true)],...critical});
q('workers','workers.access','¿Qué puede consultar cada trabajador y qué reportes necesita?');
q('sales','sales.channels','¿Dónde se vende y cómo nace un pedido?','multiselect',{options:options(['store:Local físico','web:Web','whatsapp:WhatsApp','social:Redes','phone:Teléfono','other:Otro'])});
q('sales','sales.fulfillment','¿Se vende desde stock o bajo pedido?','multiselect',{options:options(['stock:Desde stock','order:Bajo pedido','quote:Desde una cotización','reservation:Con reserva'])});
q('sales','sales.states','¿Qué estados recorre el pedido y quién puede cambiarlos?','ordered',{...critical});
q('sales','sales.prices','¿Cómo funcionan listas mayoristas, descuentos y promociones?','textarea',{help:'Incluye quién autoriza descuentos y cuándo vencen.'});
q('sales','sales.payment','¿Cómo pagan tus clientes?','multiselect',{...critical,options:options(['cash:Al contado','credit:A crédito','advance:Con adelantos','partial:Pagos parciales'])});
q('sales','sales.receivables','¿Cómo se controlan créditos, límites, vencimientos y cobranzas?','textarea',{...critical,visibleWhen:[condition('sales.payment','credit','includes')]});
q('sales','sales.payment_allocation','¿A qué pedido, cuota o deuda se aplica cada pago parcial?','textarea',{...critical,visibleWhen:[condition('sales.payment','partial','includes')]});
q('sales','sales.advance_rules','¿Qué reserva un adelanto y qué ocurre si se cancela el pedido?','textarea',{...critical,visibleWhen:[condition('sales.payment','advance','includes')]});
q('sales','sales.receipts','¿Qué comprobantes necesitan?','multiselect',{...critical,options:options(['internal:Registro interno','electronic:Facturación electrónica']),help:'Un registro interno no reemplaza la facturación electrónica.'});
q('sales','sales.returns','¿Cómo se manejan cancelaciones, cambios y devoluciones?','textarea',{...critical});
q('sales','sales.commissions','¿Hay comisiones y cómo se calculan?');
q('purchasing','purchasing.scope','¿Qué tan completo debe ser el proceso de compras?','radio',{...critical,options:options(['receipts:Solo entradas de mercancía o materiales','complete:Solicitudes, órdenes, aprobación y recepción'])});
q('purchasing','purchasing.suppliers','¿Qué información y evaluación requieren de proveedores?');
q('purchasing','purchasing.approvals','¿Quién solicita, compara y aprueba una compra?','textarea',{visibleWhen:[condition('purchasing.scope','complete')],...critical});
q('purchasing','purchasing.receipts','¿Cómo se registran recepciones parciales, costos y devoluciones?','textarea',{...critical});
q('purchasing','purchasing.payment','¿Hay compras a crédito y cuentas por pagar?','toggle');
q('purchasing','purchasing.payables','¿Cómo se controlan saldos, vencimientos y pagos a proveedores?','textarea',{visibleWhen:[condition('purchasing.payment',true)],...critical});
q('crm','crm.data','¿Qué datos y tipos de clientes se necesitan?','multiselect',{options:options(['person:Personas','company:Empresas','contacts:Contactos','addresses:Direcciones','segments:Segmentos','documents:Documentos','credit:Crédito y saldos'])});
q('crm','crm.pipeline','¿Cómo se da seguimiento desde el primer contacto hasta la venta?','ordered');
q('crm','crm.conditions','¿Qué condiciones especiales, fidelización y recordatorios requieren?');
q('finance','finance.scope','¿Buscas gestión operativa o contabilidad completa?','radio',{...critical,options:options(['operational:Finanzas operativas','accounting:Contabilidad completa']),help:'Los reportes de caja y rentabilidad no equivalen a un sistema contable completo.'});
q('finance','finance.cash','¿Cómo funcionan ingresos, gastos, cajas, cierres y conciliación?','textarea',{...critical});
q('finance','finance.costs','¿Qué costos forman el costo completo de un producto o pedido?','multiselect',{...critical,options:options(['materials:Materia prima','labor:Mano de obra','indirect:Costos indirectos','logistics:Logística','other:Otros'])});
q('finance','finance.indirect_formula','¿Cómo se distribuyen exactamente los costos indirectos?','textarea',{...critical,visibleWhen:[condition('finance.costs','indirect','includes')],help:'Especifica fórmula, base de reparto, periodo y responsable de validarla.'});
q('finance','finance.profitability','¿Cómo se calcula y consulta margen, utilidad y rentabilidad?','textarea',{...critical});
q('finance','finance.currency','¿Qué moneda, tipos de cambio y presupuestos se utilizan?');
q('logistics','logistics.methods','¿Cómo entregan los pedidos?','multiselect',{...critical,options:options(['pickup:Recojo en local','local:Reparto local','regional:Envíos a provincias','carrier:Transportistas'])});
q('logistics','logistics.costs','¿Quién calcula y paga el envío?');
q('logistics','logistics.tracking','¿Qué estados, seguimiento y evidencias de entrega necesitan?','textarea',{...critical});
q('logistics','logistics.exceptions','¿Qué ocurre con entregas parciales, incidencias y devoluciones?','textarea',{...critical});
q('web','web.audience','¿A quién quieres llegar y qué quieres que haga al visitar tu web?','textarea',{...critical});
q('web','web.content','¿Qué contenido y secciones necesitas?','multiselect',{options:options(['about:Presentación','services:Servicios','catalog:Catálogo','blog:Blog','gallery:Galería','forms:Formularios','seo:SEO','languages:Idiomas','analytics:Analítica','whatsapp:WhatsApp','social:Redes sociales'])});
q('web','web.commerce','¿Las personas podrán comprar por internet?','toggle',{...critical});
q('web','web.checkout','¿Cómo funcionan búsqueda, carrito, pago, cupones y confirmación?','textarea',{...critical,visibleWhen:[condition('web.commerce',true)]});
q('web','web.accounts','¿Qué pueden hacer los clientes en su cuenta?','textarea',{visibleWhen:[condition('web.commerce',true)]});
q('web','web.brand','¿Qué personalidad, colores y referencias representan tu marca?','textarea',{examples:['Cercana y sencilla, con fotos de nuestro equipo','Elegante, con mucho espacio y productos protagonistas']});
q('web','web.assets','¿Quién entrega imágenes, textos, dominio y hosting, y quién actualiza el contenido?','textarea',{...critical});
q('reports','reports.definition','Definamos cada reporte que ayudará a tomar decisiones','table',{...critical,columns:cols(['name:Reporte','objective:Objetivo','users:Usuarios autorizados','source:Datos de origen','indicator:Indicador y fórmula','filters:Filtros y agrupaciones','frequency:Frecuencia','format:Visualización y exportación','realtime:Actualización en tiempo real','delivery:Envío automático','restrictions:Restricciones'])});
q('reports','reports.decisions','¿Qué decisión se toma con cada indicador y quién la toma?');
q('security','security.roles','¿Quiénes usarán el sistema?','list',{...critical});
q('security','security.permissions','Acordemos qué puede hacer cada rol','permissions',{...critical,columns:cols(['role:Rol','module:Módulo','scope:Solo propios / sucursal / todos']).concat(['view:Ver','create:Crear','edit:Editar','delete:Eliminar','approve:Aprobar','reject:Rechazar','export:Exportar','admin:Administrar'].map(entry=>{const [id,label]=entry.split(':');return {id,label,type:'boolean' as const};}) as unknown as ReturnType<typeof cols>)});
q('security','security.authentication','¿Cómo se gestionan accesos, recuperación, MFA, sesiones y aprobación de cuentas?','textarea',{...critical});
q('security','security.audit','¿Qué acciones y datos sensibles deben quedar protegidos y auditados?','textarea',{...critical});
q('integrations','integrations.services','¿Qué servicios o herramientas deben conectarse?','table',{columns:cols(['service:Servicio','purpose:Para qué','priority:Obligatorio / opcional / futuro','provider:Proveedor','cost:Costo recurrente por confirmar','feasibility:Viabilidad por validar'])});
q('integrations','integrations.automation','¿Qué avisos, aprobaciones o tareas deben ocurrir automáticamente?','table',{columns:cols(['trigger:Evento','action:Acción','channel:Correo / SMS / WhatsApp / otro','error:Qué hacer si falla'])});
q('integrations','integrations.data','¿Qué se importa o exporta y quién controla API, webhooks y permisos?');
q('integrations','integrations.failures','¿Qué debe pasar si un proveedor falla o cambia sus condiciones?');
q('quality','quality.capacity','¿Cuántas personas usarán el sistema al mismo tiempo y qué volumen de datos esperan?','textarea',{visibility:'internal',help:'Registra valores confirmados o deja explícitamente pendiente. No se fijan metas numéricas automáticamente.'});
q('quality','quality.devices','¿Desde qué dispositivos, navegadores e idiomas se usará?','multiselect',{options:options(['desktop:Computadora','tablet:Tablet','mobile:Celular','offline:Sin conexión','accessibility:Accesibilidad','languages:Varios idiomas'])});
q('quality','quality.recovery','¿Qué disponibilidad, copias, retención y recuperación necesitan?','textarea',{visibility:'internal',...critical});
q('quality','quality.constraints','¿Qué límites existen de infraestructura, privacidad o rendimiento?','textarea',{visibility:'internal'});
q('quality','quality.operations','¿Quién mantiene, monitorea y atiende errores? ¿Qué ambientes necesita?','textarea',{visibility:'internal'});
q('quality','quality.acceptance','¿Quién validará la solución y con qué escenarios reales?','textarea',{...critical,stage:'validation'});
q('quality','quality.exclusions','¿Qué queda explícitamente fuera o para una siguiente versión?','textarea',{stage:'validation'});
q('quality','quality.responsibilities','¿Qué entregará cada parte y qué depende de terceros?','textarea',{stage:'validation'});
q('quality','quality.evidence','Adjuntar evidencia de la entrevista','file',{stage:'validation',visibility:'internal',required:false,requirement:false,description:'Reúne archivos internos y referencias que ayuden a entender el proyecto.',help:'Adjunta evidencia vinculada a esta pregunta o registra una referencia. Los archivos son privados del equipo y no se incluyen en la propuesta comercial.'});
// A reusable process worksheet discovers exceptions and acceptance, without pretending to know the customer's rules.
for(const module of modules.filter(m=>!['context','quality','security'].includes(m.id)))q(module.id,`${module.id}.process`,'Describamos un proceso completo de este módulo','repeatable',{visibility:'internal',columns:cols(['name:Proceso','actor:Responsable','trigger:Evento inicial','input:Información recibida','steps:Pasos','output:Resultado','validations:Validaciones','approval:Aprobación','states:Estados','reject:Rechazo','cancel:Cancelación','error:Errores','dependencies:Otros módulos','records:Registros conservados','acceptance:Cómo comprobarlo'])});
// The public discovery asks for intent. Operational exceptions stay in the professional interview.
const publicQuestionIds=new Set([
 'business.name','project.name','business.activity','business.sector','business.problem','business.goal','business.tools','business.asis','business.tobe','project.budget','project.deadline','project.deadline_reason','solution.types','solution.modules',
 'inventory.types','inventory.identity','production.mode','production.stages','workers.pay_mode','workers.attendance','sales.channels','sales.payment','purchasing.scope','crm.data','crm.pipeline','finance.scope','finance.costs','logistics.methods','web.audience','web.content','web.commerce','web.brand','web.assets','reports.decisions','security.roles','integrations.services','quality.devices','quality.acceptance','quality.exclusions'
]);
for(const question of questions)question.visibility=publicQuestionIds.has(question.id)?'both':'internal';
export const DEFAULT_DISCOVERY_TEMPLATE=discoveryTemplateSchema.parse({id:'nexi-discovery',version:1,name:'Descubre tu próximo proyecto',description:'Transforma una idea en objetivos, procesos y un alcance que podamos construir juntos.',modules,questions});
function industryTemplate(id:string,name:string,description:string,priority:string[]){
 const stageOrder=['context','diagnosis','solution','processes','security','validation'];
 const ordered=[...DEFAULT_DISCOVERY_TEMPLATE.questions].sort((a,b)=>stageOrder.indexOf(a.stage)-stageOrder.indexOf(b.stage)||(priority.includes(a.module)?priority.indexOf(a.module):99)-(priority.includes(b.module)?priority.indexOf(b.module):99)||a.order-b.order);
 return discoveryTemplateSchema.parse({...DEFAULT_DISCOVERY_TEMPLATE,id,name,description,questions:ordered.map((question,order)=>({...question,order}))});
}
export const MANUFACTURING_DISCOVERY_TEMPLATE=industryTemplate('manufacturing-discovery','Producción y operaciones','Profundiza en materiales, etapas, calidad, pagos y rentabilidad. Las respuestas siempre empiezan en blanco.',['production','inventory','workers','sales','purchasing','finance']);
export const SERVICES_DISCOVERY_TEMPLATE=industryTemplate('services-discovery','Servicios y atención','Organiza clientes, seguimiento y el servicio que quieres ofrecer. Sin asumir inventarios ni fabricación.',['crm','sales','web','reports']);
export const COMMERCE_DISCOVERY_TEMPLATE=industryTemplate('commerce-discovery','Comercio y experiencia digital','Conecta catálogo, pedidos, cobros y entregas, desde tu local hasta una tienda virtual.',['web','sales','inventory','logistics','crm']);
export const DISCOVERY_TEMPLATES=[DEFAULT_DISCOVERY_TEMPLATE,MANUFACTURING_DISCOVERY_TEMPLATE,SERVICES_DISCOVERY_TEMPLATE,COMMERCE_DISCOVERY_TEMPLATE];

