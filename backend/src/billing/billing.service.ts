import {saveQuoteVersion} from './quote-versions';
import {notifyContractSent} from '../notifications/in-app';
import {lockContractProject} from './contract-visibility';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { activityContext } from '../auth/activity-context';
import { randomUUID, createHash } from 'node:crypto';
import { DEFAULT_PRICES } from '../domain/pricing';
import {quoteFormSchema} from '../domain/quote/form';
import {buildSolutionPreview} from '../domain/quote/preview';
import { z } from 'zod';
import { Database, type Sql } from '../database/database';
import {
  parse,
  clientDto,
  quoteDto,
  contractDto,
  paymentDto,
  statusDto,
  settingsDto,
  bridgeDto,
  voidDto,
} from './dto';
import {
  buildPlan,
  installmentStatus,
  todayLima,
  addDays,
  estimateDeliveryDate,
} from '../domain/billing/finance';
import {
  contractTransitions,
  paymentModes,
  type BillingClient,
  type BillingQuote,
  type Contract,
  type BillingData,
  type Issuer,
  type PlanInput,
  type ContractStatus,
} from '../domain/billing/types';
const json = (value: unknown) => JSON.stringify(value);
const checksum = (value: unknown) => createHash('sha256').update(json(value)).digest('hex');
const queryOne = async (tx: Sql, sql: string, args: unknown[] = []) => {
  const row = (await tx.query(sql, args)).rows[0];
  if (!row) throw new NotFoundException('Registro no encontrado.');
  return row;
};
@Injectable()
export class BillingService {
  constructor(@Inject(Database) public db: Database) {}
  async initialize() {
    const exists = (await this.db.query("SELECT id FROM configuracion WHERE id='billing'")).rows.length;
    if (!exists)
      await this.db.query("INSERT INTO configuracion(id,datos) VALUES('billing',$1)", [
        json({
          issuer: {
            name: process.env.ISSUER_NAME || 'TUKNEX · titular por configurar',
            taxId: process.env.ISSUER_TAX_ID || '',
            address: process.env.ISSUER_ADDRESS || '',
            email: process.env.ISSUER_EMAIL || '',
            phone: process.env.ISSUER_PHONE || '+51 934 631 664',
          },
          rates: Object.fromEntries(Object.entries(paymentModes).map(([k, v]) => [k, v.rate])),
        }),
      ]);
    if (
      this.db.mode === 'local-demo' && process.env.SEED_DEMO_DATA === 'true' &&
      !(await this.db.query('SELECT id FROM clientes LIMIT 1')).rows.length
    ) {
      for (const [key, name, service] of [
        ['example-gringo', 'El Gringo J&M · Demo', 'catalog'],
        ['example-corry', 'CORRY SPORT · Demo', 'catalog'],
      ]) {
        const client = await this.createClient({
          name,
          taxId: '',
          email: '',
          phone: '',
          address: '',
          isDemo: true,
          legacyId: key,
        });
        await this.createQuote({
          clientId: client.id,
          projectName: 'Catálogo de ejemplo · ' + name,
          service,
          scope:
            'Catálogo responsive, fichas de productos y contacto por WhatsApp. Datos ficticios para explorar el flujo.',
          observations: 'Ejemplo; no representa un acuerdo real con este negocio.',
          conditions: 'Dominio, alojamiento y servicios de terceros se acuerdan por separado.',
          delivery: '15 días hábiles desde la entrega de materiales.',
          baseCents: 25000,
          plan: {
            mode: key === 'example-corry' ? 'weekly' : 'half',
            rate: key === 'example-corry' ? 8 : 0,
            count: 6,
            firstDueDate: todayLima(),
          },
          status: 'accepted',
          issuedDate: todayLima(),
          validUntil: addDays(todayLima(), 15),
          isDemo: true,
          legacyId: key,
        });
      }
    }
  }
  async settings(tx:Sql=this.db) {
    const stored = (await queryOne(tx, "SELECT datos FROM configuracion WHERE id='billing'")).datos as {
      issuer: Issuer;
      rates: BillingData['rates'];
      prices?: Record<string, number>;
    };
    return {...stored,rates:{...Object.fromEntries(Object.entries(paymentModes).map(([key,value])=>[key,value.rate])),...stored.rates}};
  }
  async saveSettings(body: unknown) {
    const input = parse(settingsDto, body);
    if (Object.keys(paymentModes).some((key) => typeof input.rates[key] !== 'number'))
      throw new BadRequestException('Configura el recargo de cada modalidad.');
    await this.db.query("UPDATE configuracion SET datos=$1,updated_at=now() WHERE id='billing'", [
      json({ ...(await this.settings()), ...input }),
    ]);
    return input;
  }
  async savePrices(body: unknown) {
    const prices = parse(z.record(z.string(), z.number().finite().min(0).max(10000000)), body);
    if (Object.keys(prices).some((k) => !Object.hasOwn(DEFAULT_PRICES, k)))
      throw new BadRequestException('Tarifa desconocida.');
    const settings = await this.settings();
    const updated = { ...settings, prices: { ...DEFAULT_PRICES, ...settings.prices, ...prices } };
    await this.db.query("UPDATE configuracion SET datos=$1,updated_at=now() WHERE id='billing'", [
      json(updated),
    ]);
    return updated.prices;
  }
  async audit(tx: Sql, action: string, id: string, data: unknown = {}) {
    const context=activityContext.getStore();
    const linked=context?.projectId||((await tx.query('SELECT equipo_proyecto_id FROM cotizaciones WHERE id::text=$1 UNION ALL SELECT equipo_proyecto_id FROM contratos WHERE id::text=$1 LIMIT 1',[id])).rows[0]?.equipo_proyecto_id)||null;
    await tx.query('INSERT INTO auditoria(id,accion,entidad_id,datos,actor_id,actor_nombre,actor_rol,equipo_proyecto_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [
      randomUUID(),
      action,
      id,
      json(data),context?.actor?.id||null,context?.actor?.name||null,context?.actor?.role||null,linked,
    ]);
  }
  async number(tx: Sql, prefix: string) {
    const key = prefix + '-' + todayLima().slice(0, 4);
    const row = await queryOne(
      tx,
      'INSERT INTO secuencias(prefijo,valor) VALUES($1,1) ON CONFLICT(prefijo) DO UPDATE SET valor=secuencias.valor+1 RETURNING valor',
      [key],
    );
    return key + '-' + String(row.valor).padStart(5, '0');
  }
  async client(id: string, tx: Sql = this.db): Promise<BillingClient> {
    return (await queryOne(tx, 'SELECT datos FROM clientes WHERE id=$1', [id])).datos;
  }
  async createClient(body: unknown, existingId?: string): Promise<BillingClient> {
    const input = parse(clientDto, body);
    return this.db.transaction(async (tx) => {
      let id = existingId;
      if (!id && input.legacyId)
        id = (await tx.query('SELECT id FROM clientes WHERE legacy_id=$1', [input.legacyId])).rows[0]?.id;
      const client: BillingClient = {
        ...input,
        id: id || randomUUID(),
        createdAt: id ? (await this.client(id, tx)).createdAt : new Date().toISOString(),
      };
      if (id)
        await tx.query(
          'UPDATE clientes SET nombre=$2,documento=$3,telefono=$4,correo=$5,direccion=$6,datos=$7,updated_at=now() WHERE id=$1',
          [id, client.name, client.taxId, client.phone, client.email, client.address, json(client)],
        );
      else
        await tx.query(
          'INSERT INTO clientes(id,legacy_id,nombre,documento,telefono,correo,direccion,es_demo,datos) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [
            client.id,
            client.legacyId || null,
            client.name,
            client.taxId,
            client.phone,
            client.email,
            client.address,
            client.isDemo,
            json(client),
          ],
        );
      await this.audit(tx, 'cliente_guardado', client.id);
      return client;
    });
  }
  private calculatePlan(baseCents: number, plan: PlanInput) {
    try { return buildPlan(baseCents, plan); }
    catch (error) { throw new BadRequestException(error instanceof Error ? error.message : 'Revisa el plan de pagos.'); }
  }
  async createQuote(body: unknown, existingId?: string): Promise<BillingQuote> {
    const {expectedVersion,...input} = parse(quoteDto, body);
    const calculated = this.calculatePlan(input.baseCents, input.plan);
    if (input.validUntil < input.issuedDate)
      throw new BadRequestException('La vigencia debe ser posterior a la emisión.');
    const settings = await this.settings();
    return this.db.transaction(async (tx) => {
      if (input.legacyId && !existingId) {
        const found = (await tx.query('SELECT datos FROM cotizaciones WHERE legacy_id=$1', [input.legacyId]))
          .rows[0];
        if (found) return found.datos;
      }
      const previousRow = existingId
        ? await queryOne(tx, 'SELECT datos,estado,equipo_proyecto_id FROM cotizaciones WHERE id=$1 FOR UPDATE', [existingId])
        : undefined;
      const previous = previousRow?.datos as BillingQuote | undefined;
      if(previous&&expectedVersion!==undefined&&previous.version!==expectedVersion)throw new ConflictException('La cotización cambió. Actualiza antes de editar.');
      if(previous)await saveQuoteVersion(tx,previous,activityContext.getStore()?.actor?.id);
      if (previousRow?.equipo_proyecto_id) {
        const project = await queryOne(tx, 'SELECT cliente_id FROM equipo_proyectos WHERE id=$1', [previousRow.equipo_proyecto_id]);
        if (project.cliente_id !== input.clientId)
          throw new ConflictException('La cotización pertenece a un proyecto del equipo. Conserva su cliente.');
      }
      if (previous && (previous.status === 'accepted' || previous.status === 'rejected'))
        throw new ConflictException(
          'La cotización aceptada/rechazada queda conservada. Crea una nueva versión como otra cotización.',
        );
      const quote: BillingQuote = {
        ...input,
        ...calculated,
        schedule: calculated.installments,
        id: previous?.id || randomUUID(),
        number: previous?.number || (await this.number(tx, 'TK-Q')),
        client: await this.client(input.clientId, tx),
        issuer: previous?.issuer || settings.issuer,
        version: (previous?.version || 0) + 1,
      };
      // Capture the visual source once for this commercial version, not at later download time.
      const workId=activityContext.getStore()?.projectId||previousRow?.equipo_proyecto_id;
      if(workId){const origin=(await tx.query('SELECT s.id,s.revision,s.respuestas FROM equipo_proyectos p JOIN solicitudes_cotizacion s ON s.id=p.solicitud_id WHERE p.id=$1 AND p.cliente_id=$2 AND s.cliente_id=$2',[workId,input.clientId])).rows[0];const values=quoteFormSchema.safeParse(origin?.respuestas);if(values.success){quote.sourceRequestId=origin.id;quote.sourceRequestRevision=origin.revision;quote.sourcePreview=buildSolutionPreview(values.data,values.data.businessName,values.data);}}
      quote.isDemo = quote.isDemo || quote.client.isDemo;
      if (previous)
        await tx.query(
          'UPDATE cotizaciones SET estado=$2,monto_base=$3,monto_financiado=$4,monto_total=$5,datos=$6,version=$7,cliente_id=$8,updated_at=now() WHERE id=$1',
          [
            quote.id,
            quote.status,
            quote.baseCents,
            quote.feeCents,
            quote.totalCents,
            json(quote),
            quote.version,
            quote.clientId,
          ],
        );
      else
        await tx.query(
          'INSERT INTO cotizaciones(id,numero,cliente_id,legacy_id,estado,monto_base,monto_financiado,monto_total,datos) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [
            quote.id,
            quote.number,
            quote.clientId,
            quote.legacyId || null,
            quote.status,
            quote.baseCents,
            quote.feeCents,
            quote.totalCents,
            json(quote),
          ],
        );
      await saveQuoteVersion(tx,quote,activityContext.getStore()?.actor?.id);
      await this.audit(tx, 'cotizacion_guardada', quote.id, { status: quote.status, before: previous||null, after: quote });
      return quote;
    });
  }
  async acceptQuote(id: string) {
    return this.db.transaction(async (tx) => {
      const quote = (await queryOne(tx, 'SELECT datos FROM cotizaciones WHERE id=$1 FOR UPDATE', [id]))
        .datos as BillingQuote;
      await saveQuoteVersion(tx,quote,activityContext.getStore()?.actor?.id);
      if (quote.status === 'rejected')
        throw new ConflictException('Una cotización rechazada no puede aceptarse. Crea una nueva propuesta.');
      if (quote.status !== 'accepted') {
        quote.status = 'accepted';
        quote.version++;
        await tx.query('UPDATE cotizaciones SET estado=$2,datos=$3,version=$4,updated_at=now() WHERE id=$1', [
          id,
          'accepted',
          json(quote),
          quote.version,
        ]);
        await saveQuoteVersion(tx,quote,activityContext.getStore()?.actor?.id);
        await this.audit(tx, 'aceptacion_registrada', id);
      }
      return quote;
    });
  }
  async bridge(body: unknown) {
    const input = parse(bridgeDto, body);
    const previous = input.client.legacyId
      ? (await this.db.query('SELECT datos FROM clientes WHERE legacy_id=$1', [input.client.legacyId]))
          .rows[0]?.datos
      : undefined;
    const client = previous || (await this.createClient(input.client));
    return this.createQuote({ ...input.quote, clientId: client.id });
  }
  async contract(id: string, tx: Sql = this.db): Promise<Contract> {
    return (await queryOne(tx, 'SELECT datos FROM contratos WHERE id=$1', [id])).datos;
  }
  private async contractOrigin(tx:Sql,input:{clientId:string;quoteId?:string;sourceRequestId?:string;sourceRequestRevision?:number;sourceQuoteId?:string;sourceQuoteVersion?:number}):Promise<{data:Partial<Contract>;teamProjectId?:string|null}>{
    const context=activityContext.getStore(),actor=context?.actor;
    if((input.sourceRequestId||input.sourceQuoteId)&&(!actor||!['admin','subadmin'].includes(actor.role)))throw new ForbiddenException('Solo el equipo puede preparar un contrato desde una solicitud.');
    if(actor){const active=(await tx.query('SELECT rol,activo FROM usuarios WHERE id=$1 FOR UPDATE',[actor.id])).rows[0];if(!active?.activo||active.rol!==actor.role)throw new ForbiddenException('La cuenta ya no tiene acceso.');}
    const allowed=(teamId:unknown,assignee:unknown)=>{if(actor?.role==='subadmin'&&(!teamId||assignee!==actor.id||context?.projectId!==teamId))throw new NotFoundException('El origen no está disponible en este proyecto.');if(context?.projectId&&teamId!==context.projectId)throw new BadRequestException('El origen no corresponde al proyecto atendido.');};
    if(input.sourceRequestId){
      const row=(await tx.query('SELECT s.cliente_id,s.revision,s.respuestas,p.id AS team_id,p.responsable_id FROM solicitudes_cotizacion s LEFT JOIN equipo_proyectos p ON p.solicitud_id=s.id WHERE s.id=$1 FOR UPDATE OF s',[input.sourceRequestId])).rows[0];
      if(!row)throw new NotFoundException('Solicitud de origen no disponible.');allowed(row.team_id,row.responsable_id);
      if(!row.cliente_id||row.cliente_id!==input.clientId)throw new BadRequestException('Asigna la solicitud a este cliente antes de preparar el contrato.');
      if(row.revision!==input.sourceRequestRevision)throw new ConflictException('La solicitud cambió. Actualiza el alcance antes de preparar el contrato.');
      const values=parse(quoteFormSchema,row.respuestas);
      return{teamProjectId:row.team_id,data:{sourceRequestId:input.sourceRequestId,sourceRequestRevision:row.revision,sourcePreview:buildSolutionPreview(values,values.businessName,values)}};
    }
    const quoteId=input.sourceQuoteId||input.quoteId;
    if(quoteId){
      if(input.quoteId&&input.sourceQuoteId&&input.quoteId!==input.sourceQuoteId)throw new BadRequestException('Los orígenes de la cotización no coinciden.');
      const row=(await tx.query('SELECT q.cliente_id,q.datos,q.equipo_proyecto_id,p.responsable_id FROM cotizaciones q LEFT JOIN equipo_proyectos p ON p.id=q.equipo_proyecto_id WHERE q.id=$1 FOR UPDATE OF q',[quoteId])).rows[0];
      if(!row)throw new NotFoundException('Cotización de origen no disponible.');allowed(row.equipo_proyecto_id,row.responsable_id);
      if(row.cliente_id!==input.clientId)throw new BadRequestException('La cotización de origen pertenece a otro cliente.');
      if(input.sourceQuoteVersion&&row.datos.version!==input.sourceQuoteVersion)throw new ConflictException('La cotización cambió. Revisa su versión antes de preparar el contrato.');
      let sourcePreview:Contract['sourcePreview']=row.datos.sourcePreview;
      if(!sourcePreview&&row.equipo_proyecto_id){const request=(await tx.query('SELECT s.respuestas FROM equipo_proyectos p JOIN solicitudes_cotizacion s ON s.id=p.solicitud_id WHERE p.id=$1 AND s.cliente_id=$2',[row.equipo_proyecto_id,input.clientId])).rows[0];const values=quoteFormSchema.safeParse(request?.respuestas);if(values.success)sourcePreview=buildSolutionPreview(values.data,values.data.businessName,values.data);}
      return{teamProjectId:row.equipo_proyecto_id,data:{sourceQuoteId:quoteId,sourceQuoteVersion:row.datos.version,...(sourcePreview?{sourcePreview}:{})}};
    }
    return{data:{}};
  }
  async createContract(body: unknown, existingId?: string): Promise<Contract> {
    const input = parse(contractDto, body),
      settings = await this.settings();
    return this.db.transaction(async (tx) => {
      let source = input;
      let projectId = input.projectId,
        quote: BillingQuote | undefined;
      let teamProjectId: string | null = null;
      if (input.quoteId) {
        const quoteRow = await queryOne(tx, 'SELECT datos,equipo_proyecto_id FROM cotizaciones WHERE id=$1 FOR UPDATE', [input.quoteId]);
        quote = quoteRow.datos as BillingQuote;
        teamProjectId = quoteRow.equipo_proyecto_id || null;
        if (quote.status !== 'accepted')
          throw new ConflictException('Acepta la cotización antes de generar un contrato.');
        const prior = (await tx.query('SELECT datos FROM contratos WHERE cotizacion_id=$1', [input.quoteId]))
          .rows[0];
        if (prior && !existingId) return prior.datos;
        if (!existingId)
          source = {
            ...input,
            clientId: quote.clientId,
            projectName: quote.projectName,
            service: quote.service,
            scope: quote.scope,
            observations: [
              quote.observations,
              'Plazo de la cotización: ' +
                quote.delivery +
                ' (confirmar las fechas estimadas antes de enviar).',
            ]
              .filter(Boolean)
              .join('\n'),
            conditions: quote.conditions,
            baseCents: quote.baseCents,
            plan: quote.plan,
            isDemo: quote.isDemo,
          };
      }
      const previous = existingId
        ? ((await queryOne(tx, 'SELECT datos FROM contratos WHERE id=$1 FOR UPDATE', [existingId]))
            .datos as Contract)
        : undefined;
      const origin=previous?{data:{sourceRequestId:previous.sourceRequestId,sourceRequestRevision:previous.sourceRequestRevision,sourceQuoteId:previous.sourceQuoteId,sourceQuoteVersion:previous.sourceQuoteVersion,sourcePreview:previous.sourcePreview}}:await this.contractOrigin(tx,{...input,clientId:source.clientId});
      if(!teamProjectId&&'teamProjectId' in origin)teamProjectId=origin.teamProjectId||null;
      if (previous) {
        for(const key of ['sourceRequestId','sourceRequestRevision','sourceQuoteId','sourceQuoteVersion'] as const)if(input[key]!==undefined&&input[key]!==previous[key])throw new ConflictException('Conserva el origen del contrato al editar su borrador.');
        if (previous.version !== input.version)
          throw new ConflictException('El contrato cambió. Actualiza antes de editar.');
        const paid = (await tx.query('SELECT id FROM pagos WHERE contrato_id=$1 LIMIT 1', [existingId])).rows
          .length;
        if (previous.status !== 'borrador' || paid)
          throw new ConflictException(
            'Sólo se puede editar un borrador sin historial de pagos, incluso anulados.',
          );
        if (input.clientId !== previous.clientId || input.quoteId !== previous.quoteId)
          throw new ConflictException('No cambies las relaciones del contrato existente.');
        projectId = previous.projectId;
      }
      if (projectId) {
        const project = await queryOne(tx, 'SELECT cliente_id FROM proyectos WHERE id=$1', [projectId]);
        if (project.cliente_id !== source.clientId)
          throw new BadRequestException('El proyecto no pertenece al cliente seleccionado.');
      }
      const calculated = this.calculatePlan(source.baseCents, source.plan);
      if (!projectId) {
        projectId = randomUUID();
        await tx.query('INSERT INTO proyectos(id,cliente_id,nombre) VALUES($1,$2,$3)', [
          projectId,
          source.clientId,
          source.projectName,
        ]);
      }
      const contract: Contract = {
        ...source,
        ...origin.data,
        signatureMode:previous&&!Object.hasOwn(body as object,'signatureMode')?(previous.signatureMode||'physical'):input.signatureMode,
        ...calculated,
        schedule: calculated.installments,
        id: previous?.id || randomUUID(),
        number: previous?.number || (await this.number(tx, 'TK-C')),
        projectId,
        client: await this.client(source.clientId, tx),
        issuer: previous?.issuer?.taxId && previous.issuer.address ? previous.issuer : quote?.issuer?.taxId && quote.issuer.address ? quote.issuer : settings.issuer,
        status: 'borrador',
        version: (previous?.version || 0) + 1,
      };
      contract.isDemo = contract.isDemo || contract.client.isDemo;
      const args = [
        contract.id,
        contract.number,
        contract.clientId,
        contract.quoteId || null,
        projectId,
        contract.issuedDate,
        contract.startDate,
        contract.deliveryDate,
        contract.service,
        contract.scope,
        contract.baseCents,
        contract.plan.mode,
        contract.plan.rate,
        contract.feeCents,
        contract.totalCents,
        contract.conditions,
        contract.status,
        json(contract),
        contract.version,
      ];
      if (previous) {
        await tx.query('DELETE FROM cuotas WHERE contrato_id=$1', [contract.id]);
        await tx.query(
          'UPDATE contratos SET fecha_emision=$6,fecha_inicio=$7,fecha_entrega=$8,servicio=$9,alcance=$10,monto_base=$11,tipo_pago=$12,porcentaje_financiamiento=$13,monto_financiado=$14,monto_total=$15,condiciones=$16,estado=$17,datos=$18,version=$19,updated_at=now() WHERE id=$1 AND numero_contrato=$2 AND cliente_id=$3 AND cotizacion_id IS NOT DISTINCT FROM $4 AND proyecto_id=$5',
          args,
        );
      } else
        await tx.query(
          'INSERT INTO contratos(id,numero_contrato,cliente_id,cotizacion_id,proyecto_id,fecha_emision,fecha_inicio,fecha_entrega,servicio,alcance,monto_base,tipo_pago,porcentaje_financiamiento,monto_financiado,monto_total,condiciones,estado,datos,version) VALUES(' +
            args.map((_, i) => '$' + (i + 1)).join(',') +
            ')',
          args,
        );
      if (!previous && teamProjectId)
        await tx.query('UPDATE contratos SET equipo_proyecto_id=$2 WHERE id=$1', [contract.id, teamProjectId]);
      for (const item of calculated.installments)
        await tx.query(
          'INSERT INTO cuotas(id,contrato_id,numero_cuota,concepto,fecha_vencimiento,monto) VALUES($1,$2,$3,$4,$5,$6)',
          [randomUUID(), contract.id, item.number, item.label, item.date, item.amountCents],
        );
      await this.audit(tx, previous ? 'contrato_editado' : 'contrato_creado', contract.id, {
        quoteId: source.quoteId || null, before: previous||null, after: contract,
      });
      return contract;
    });
  }
  async convert(id: string) {
    const quote = (await queryOne(this.db, 'SELECT datos FROM cotizaciones WHERE id=$1', [id]))
      .datos as BillingQuote;
    return this.createContract({
      clientId: quote.clientId,
      quoteId: id,
      projectName: quote.projectName,
      service: quote.service,
      scope: quote.scope,
      observations: [
        quote.observations,
        'Plazo de la cotización: ' + quote.delivery + ' (confirmar las fechas estimadas antes de enviar).',
      ]
        .filter(Boolean)
        .join('\n'),
      conditions: quote.conditions,
      issuedDate: todayLima(),
      startDate: todayLima(),
      deliveryDate: estimateDeliveryDate(todayLima(), quote.delivery),
      baseCents: quote.baseCents,
      plan: quote.plan,
      isDemo: quote.isDemo,
    });
  }
  private async deliveryDetails(tx: Sql, contract: Contract) {
    const {rows} = await tx.query(
      "SELECT DISTINCT u.id,u.nombre,u.correo FROM usuarios u WHERE u.rol='client' AND u.activo AND u.cliente_id IS NOT NULL AND (u.cliente_id=$1 OR EXISTS(SELECT 1 FROM cliente_cuenta_asociaciones a WHERE a.cliente_id=$1 AND a.usuario_id=u.id AND a.activo)) LIMIT 2",
      [contract.clientId],
    );
    const recipient = rows.length === 1 ? { id: String(rows[0].id), name: String(rows[0].nombre), email: String(rows[0].correo) } : null;
    const issues: string[] = [];
    if (rows.length > 1) issues.push('La ficha tiene más de una cuenta con acceso. Revisa sus asociaciones antes de enviar.');
    if (contract.signatureMode === 'online' && !rows.length)
      issues.push('Vincula esta ficha a una cuenta de cliente activa antes de enviar el contrato virtual.');
    if (!contract.isDemo) {
      if (!contract.client.taxId || !contract.client.address)
        issues.push('Completa el DNI/RUC y la dirección del cliente, y vuelve a guardar el borrador.');
      if (!contract.issuer.taxId || !contract.issuer.address)
        issues.push('Completa el RUC y la dirección de TUKNEX en Configuración, y vuelve a guardar el borrador.');
    }
    return { recipient, issues };
  }
  async contractDelivery(id: string) {
    parse(z.uuid(), id);
    const contract = await this.contract(id);
    if (contract.status !== 'borrador') throw new ConflictException('Este contrato ya salió de borrador. Actualiza el detalle.');
    return { version: contract.version, ...await this.deliveryDetails(this.db, contract) };
  }
  async status(id: string, body: unknown) {
    parse(z.uuid(), id);
    const input = parse(statusDto, body);
    return this.db.transaction(async (tx) => {
      await lockContractProject(tx,id);
      const row = await queryOne(tx, 'SELECT datos,equipo_proyecto_id FROM contratos WHERE id=$1 FOR UPDATE', [id]);
      const contract = row.datos as Contract;
      if (input.status === 'enviado' && contract.delivery?.sentVersion === input.version + 1 &&
          (input.recipientUserId === undefined || input.recipientUserId === (contract.delivery.recipientUserId || null))) return contract;
      if (input.version !== contract.version)
        throw new ConflictException('El contrato cambió. Actualiza la página.');
      const transitions = contractTransitions;
      if (!transitions[contract.status].includes(input.status))
        throw new ConflictException('La transición de estado no corresponde al estado actual.');
      if (input.status === 'enviado') {
        // The same client row is locked when an explicit account association changes.
        await queryOne(tx, 'SELECT id FROM clientes WHERE id=$1 FOR UPDATE', [contract.clientId]);
        const {recipient, issues} = await this.deliveryDetails(tx, contract);
        if (issues.length) throw new BadRequestException(issues.join(' '));
        if (input.recipientUserId !== undefined && input.recipientUserId !== (recipient?.id || null))
          throw new ConflictException('La cuenta destinataria cambió. Vuelve a revisar el envío.');
        contract.delivery = {
          sentAt: new Date().toISOString(),
          sentVersion: contract.version + 1,
          ...(recipient ? { recipientUserId: recipient.id, recipientName: recipient.name } : {}),
        };
        if (recipient) await notifyContractSent(tx, {
          id, projectName: contract.projectName, version: contract.delivery.sentVersion,
          clientId: contract.clientId, recipientId: recipient.id, teamProjectId: row.equipo_proyecto_id,
        });
      }
      if(contract.signatureMode==='online'&&input.status==='firmado_cliente')throw new ConflictException('El cliente debe aceptar la versión virtual desde su propia cuenta.');
      if(contract.signatureMode==='online'&&input.status==='activo'&&!contract.clientAcceptance)throw new ConflictException('Falta la aceptación en línea del cliente.');
      if (input.status === 'firmado_cliente') contract.clientSignedAt = new Date().toISOString();
      if (input.status === 'firmado_tuknex') contract.issuerSignedAt = new Date().toISOString();
      if (input.status === 'activo' && (!contract.clientSignedAt || !contract.issuerSignedAt))
        throw new ConflictException('Registra la conformidad de ambas partes antes de activar.');
      const paid = Number(
        (
          await queryOne(
            tx,
            'SELECT COALESCE(SUM(monto),0) AS total FROM pagos WHERE contrato_id=$1 AND NOT anulado',
            [id],
          )
        ).total,
      );
      if (input.status === 'cancelado' && paid > 0)
        throw new ConflictException(
          'No se cancela un contrato con cobros vigentes. Concilia o anula con motivo los registros correspondientes.',
        );
      if (input.status === 'finalizado' && paid !== contract.totalCents)
        throw new ConflictException('Queda un saldo pendiente de pago.');
      contract.status = input.status;
      contract.version++;
      await tx.query('UPDATE contratos SET estado=$2,datos=$3,version=$4,updated_at=now() WHERE id=$1', [
        id,
        input.status,
        json(contract),
        contract.version,
      ]);
      await this.audit(tx, 'estado_contrato', id, {
        status: input.status,
        version: contract.version,
        ...(input.status === 'enviado' ? { delivery: contract.delivery } : {}),
      });
      return contract;
    });
  }
  async recordPayment(id: string, body: unknown) {
    const input = parse(paymentDto, body);
    if (input.date > todayLima())
      throw new BadRequestException('No registres como realizado un pago futuro.');
    return this.db.transaction(async (tx) => {
      const prior = (
        await tx.query('SELECT id,contrato_id,solicitud_hash FROM pagos WHERE idempotency_key=$1', [
          input.idempotencyKey,
        ])
      ).rows[0];
      if (prior) {
        if (prior.contrato_id !== id || prior.solicitud_hash !== checksum(input))
          throw new ConflictException('La clave de reintento pertenece a otro registro.');
        return { id: prior.id, replayed: true };
      }
      const contract = (await queryOne(tx, 'SELECT datos FROM contratos WHERE id=$1 FOR UPDATE', [id]))
        .datos as Contract;
      const replay = (
        await tx.query('SELECT id,contrato_id,solicitud_hash FROM pagos WHERE idempotency_key=$1', [
          input.idempotencyKey,
        ])
      ).rows[0];
      if (replay) {
        if (replay.contrato_id !== id || replay.solicitud_hash !== checksum(input))
          throw new ConflictException('La clave de reintento pertenece a otro registro.');
        return { id: replay.id, replayed: true };
      }
      if (['cancelado', 'finalizado'].includes(contract.status))
        throw new ConflictException('Este contrato no admite nuevos pagos.');
      const rows = (
        await tx.query(
          'SELECT * FROM saldo_cuotas WHERE contrato_id=$1 ORDER BY fecha_vencimiento,numero_cuota',
          [id],
        )
      ).rows;
      const candidates = input.installmentId ? rows.filter((r) => r.id === input.installmentId) : rows;
      if (!candidates.length) throw new BadRequestException('La cuota no pertenece a este contrato.');
      if (input.amountCents > candidates.reduce((sum, r) => sum + Number(r.monto) - Number(r.pagado), 0))
        throw new BadRequestException('El pago supera el saldo pendiente.');
      if (input.receiptId) await queryOne(tx, 'SELECT id FROM comprobantes WHERE id=$1', [input.receiptId]);
      const paymentId = randomUUID();
      await tx.query(
        'INSERT INTO pagos(id,contrato_id,cuota_id,monto,fecha_pago,metodo_pago,referencia,observacion,comprobante_id,idempotency_key,solicitud_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [
          paymentId,
          id,
          input.installmentId || null,
          input.amountCents,
          input.date,
          input.method,
          input.reference,
          input.observation,
          input.receiptId || null,
          input.idempotencyKey,
          checksum(input),
        ],
      );
      let remaining = input.amountCents;
      for (const row of candidates) {
        const applied = Math.min(remaining, Number(row.monto) - Number(row.pagado));
        if (applied > 0) {
          await tx.query('INSERT INTO pago_aplicaciones(pago_id,cuota_id,monto) VALUES($1,$2,$3)', [
            paymentId,
            row.id,
            applied,
          ]);
          remaining -= applied;
        }
      }
      await this.syncInstallments(tx, id);
      await this.audit(tx, 'pago_registrado', paymentId, { contractId: id, amountCents: input.amountCents });
      return { id: paymentId, replayed: false };
    });
  }
  async syncInstallments(tx: Sql, id: string) {
    await tx.query(
      "UPDATE cuotas SET estado=CASE WHEN s.pagado>=cuotas.monto THEN 'pagada' WHEN cuotas.fecha_vencimiento<$2::date THEN 'vencida' ELSE 'pendiente' END,fecha_pago=CASE WHEN s.pagado>=cuotas.monto THEN s.ultima_fecha_pago ELSE NULL END,updated_at=now() FROM saldo_cuotas s WHERE cuotas.id=s.id AND cuotas.contrato_id=$1",
      [id, todayLima()],
    );
  }
  async voidPayment(id: string, body: unknown) {
    const { reason } = parse(voidDto, body);
    return this.db.transaction(async (tx) => {
      const pay = await queryOne(tx, 'SELECT contrato_id FROM pagos WHERE id=$1', [id]);
      const contract = await queryOne(tx, 'SELECT estado FROM contratos WHERE id=$1 FOR UPDATE', [
        pay.contrato_id,
      ]);
      if (contract.estado === 'finalizado')
        throw new ConflictException('No se anulan pagos de un contrato finalizado.');
      await tx.query('UPDATE pagos SET anulado=true,motivo_anulacion=$2,updated_at=now() WHERE id=$1', [
        id,
        reason,
      ]);
      await this.syncInstallments(tx, pay.contrato_id);
      await this.audit(tx, 'pago_anulado', id, { reason });
      return { ok: true };
    });
  }
  async state(): Promise<BillingData> {
    const [clients, quotes, contracts, installments, payments, settings] = await Promise.all([
      this.db.query('SELECT datos FROM clientes ORDER BY created_at DESC'),
      this.db.query('SELECT datos FROM cotizaciones ORDER BY created_at DESC'),
      this.db.query('SELECT datos FROM contratos ORDER BY created_at DESC'),
      this.db.query('SELECT * FROM saldo_cuotas ORDER BY fecha_vencimiento,numero_cuota'),
      this.db.query("SELECT p.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('installmentId',a.cuota_id,'amountCents',a.monto) ORDER BY a.cuota_id) FROM pago_aplicaciones a WHERE a.pago_id=p.id),'[]'::jsonb) AS allocations FROM pagos p ORDER BY p.created_at DESC"),
      this.settings(),
    ]);
    const cs = contracts.rows.map((r) => r.datos as Contract);
    const ins = installments.rows.map((r) => ({
      id: r.id,
      contractId: r.contrato_id,
      number: r.numero_cuota,
      label: r.concepto,
      date: String(
        r.fecha_vencimiento instanceof Date
          ? r.fecha_vencimiento.toISOString().slice(0, 10)
          : r.fecha_vencimiento,
      ),
      amountCents: Number(r.monto),
      paidCents: Number(r.pagado),
      remainingCents: Number(r.monto) - Number(r.pagado),
      status: installmentStatus(
        Number(r.monto),
        Number(r.pagado),
        String(
          r.fecha_vencimiento instanceof Date
            ? r.fecha_vencimiento.toISOString().slice(0, 10)
            : r.fecha_vencimiento,
        ),
      ),
      paidDate: r.ultima_fecha_pago ? r.ultima_fecha_pago instanceof Date ? r.ultima_fecha_pago.toISOString().slice(0,10) : String(r.ultima_fecha_pago) : undefined,
    }));
    const validIds = new Set(cs.filter((c) => c.status !== 'cancelado').map((c) => c.id));
    return {
      clients: clients.rows.map((r) => r.datos),
      quotes: quotes.rows.map((r) => r.datos),
      contracts: cs,
      installments: ins,
      payments: payments.rows.map((r) => ({
        id: r.id,
        contractId: r.contrato_id,
        installmentId: r.cuota_id || undefined,
        amountCents: Number(r.monto),
        date: r.fecha_pago instanceof Date ? r.fecha_pago.toISOString().slice(0, 10) : String(r.fecha_pago),
        method: r.metodo_pago,
        reference: r.referencia,
        observation: r.observacion,
        receiptId: r.comprobante_id || undefined,
        allocations: (r.allocations || []).map((a:{installmentId:string;amountCents:unknown}) => ({installmentId:a.installmentId,amountCents:Number(a.amountCents)})),
        voided: r.anulado,
        voidReason: r.motivo_anulacion || undefined,
        createdAt: String(r.created_at),
      })),
      ...settings,
      mode: this.db.mode,
      summary: {
        activeContracts: cs.filter((c) => c.status === 'activo').length,
        collectedCents: ins.filter((i) => validIds.has(i.contractId)).reduce((s, i) => s + i.paidCents, 0),
        outstandingCents: ins
          .filter((i) => validIds.has(i.contractId))
          .reduce((s, i) => s + i.remainingCents, 0),
        overdueCents: ins
          .filter((i) => validIds.has(i.contractId) && i.status === 'vencida')
          .reduce((s, i) => s + i.remainingCents, 0),
      },
    };
  }
}
