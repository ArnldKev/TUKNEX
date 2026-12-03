// Synthetic opt-in fixture: never used as a default or inserted into a real database.
import {createDiscoveryInterview,deriveDiscoveryRequirements} from './engine';
import {DEFAULT_DISCOVERY_TEMPLATE} from './catalog';
import {discoveryAnswerSchema,type DiscoveryAnswer} from './schema';
export function createCalderDiscoveryFixture(){
 const interview=createDiscoveryInterview(DEFAULT_DISCOVERY_TEMPLATE);
 const confirmed:Record<string,DiscoveryAnswer['value']>={
  'business.name':"CALDER'S CORE",'project.name':'ERP para fabricación y comercialización de calzado','business.activity':['manufacture','trade'],
  'business.problem':'Controlar materiales, producción aprobada, pagos y ventas sin duplicar registros.','business.goal':'Conocer stock, avance, deuda y rentabilidad por producto.',
  'business.contacts':[{name:'Responsable de prueba',role:'Propietario',approval:'Alcance operativo'}],
  'business.scale':[{concept:'Locales',quantity:'1',location:'Local de prueba con almacenes'}],
  'solution.types':['erp','production','inventory'],'solution.modules':['inventory','production','workers','sales','purchasing','finance','reports','security'],
  'inventory.types':['raw','finished'],'inventory.identity':['model','size'],'inventory.units':['par','docena surtida'],
  'inventory.locations':[{warehouse:'Materiales',location:'Local único',restriction:'Por validar'},{warehouse:'Terminados',location:'Local único',restriction:'Por validar'}],
  'inventory.movements':['receipts','issues','transfers','adjustments','returns'],
  'production.mode':['stock','order'],'production.stages':['Corte','Aparado','Armado','Pegado','Acabado'],
  'production.assignment':'Registrar trabajador y cantidad producida por etapa.','production.approval':'El supervisor valida la producción antes de liquidar.','production.partial':true,
  'workers.pay_mode':['piecework'],'workers.pay_scope':'operational','workers.frequency':'Semanal; fecha de corte por confirmar',
  'workers.approval':'Solo producción aprobada por el supervisor.','workers.attendance':false,
  'sales.channels':['store'],'sales.fulfillment':['stock','order'],'sales.payment':['cash','credit','advance','partial'],'sales.receipts':['internal'],
  'purchasing.scope':'receipts','finance.scope':'operational','finance.costs':['materials','labor','indirect'],
  'security.roles':['Administrador','Supervisor','Vendedor','Trabajador'],
 };
 for(const [id,value] of Object.entries(confirmed))interview.answers[id]=discoveryAnswerSchema.parse({value,status:'confirmed',origin:'client'});
 for(const id of ['inventory.stock_event','inventory.conversions','production.bom','production.material_return','production.defects','production.corrections','workers.tariffs','workers.formula','workers.tariff_changes','sales.payment_allocation','finance.indirect_formula','security.permissions'])interview.answers[id]=discoveryAnswerSchema.parse({value:null,status:'pending',origin:'administrator'});
 interview.requirements=deriveDiscoveryRequirements(interview);
 return interview;
}
