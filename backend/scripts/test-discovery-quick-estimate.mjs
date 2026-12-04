import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),temporary=await mkdtemp(path.join(tmpdir(),'tuknex-quick-reference-'));
require('dotenv').config=()=>({parsed:{}});
for(const key of ['DATABASE_URL','GROQ_API_KEY','RESEND_API_KEY','SMS_API_KEY','VERIFICATION_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD'])delete process.env[key];
Object.assign(process.env,{NODE_ENV:'test',BILLING_MODE:'local-demo',DATA_DIR:temporary,SEED_DEMO_DATA:'false',NOTIFICATIONS_ENABLED:'false',NEXI_AI_ENABLED:'false',NEXI_AUDIO_ENABLED:'false',CONTACT_VERIFICATION_ENABLED:'false',REQUIRE_EMAIL_VERIFICATION:'false',REQUIRE_PHONE_VERIFICATION:'false',CORS_ORIGINS:'http://127.0.0.1:3000',TRUST_PROXY_HOPS:'0'});
const dist=process.env.TUKNEX_TEST_DIST||'../dist',load=name=>require(dist+'/'+name+'.js');
const {createApp}=load('main'),{Database}=load('database/database'),{provisionAdmin}=load('auth/private-admin');
require('@nestjs/common').Logger.overrideLogger(false);
const originalFetch=globalThis.fetch;globalThis.fetch=(url,options)=>{if(!['127.0.0.1','localhost'].includes(new URL(String(url)).hostname))throw Error('External network blocked');return originalFetch(url,options);};
const origin='http://127.0.0.1:3000',password='Synthetic-Quick-2026!',route='account/discovery-interviews';let app,db,base,checks=0;
const check=(value,message)=>{assert.ok(value,message);checks++;};
async function call(url,cookie='',body,status=body===undefined?200:201,method=body===undefined?'GET':'POST'){
 const response=await originalFetch(base+'/api/'+url,{method,headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(45000)});
 assert.equal(response.status,status,url+': '+(response.status===status?'':await response.clone().text()));checks++;return {data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
}
const answer=value=>({value,status:'confirmed',origin:'client',evidence:[]});
const input={projectType:'landing',design:'essential',timeline:'flexible',features:['information','gallery','whatsapp','contact'],hasOtherFunctions:false};
const count=async()=>Number((await db.query('SELECT count(*)::int AS n FROM discovery_interviews')).rows[0].n);
try{
 app=await createApp();await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(Database);
 const {quickEstimateAcknowledgementSchema,calculateQuickReference,applyQuickReferenceScope}=load('discovery/quick-estimate'),{createDiscoveryInterview}=load('domain/discovery/index');
 for(const projectType of ['business','catalog']){
  const selection={...input,projectType,features:projectType==='catalog'?['information','catalog','contact']:['information','contact']};
  const reference=calculateQuickReference(selection,{});quickEstimateAcknowledgementSchema.parse({input:selection,acknowledgedRange:{min:reference.min,max:reference.max}});
  const document=createDiscoveryInterview();applyQuickReferenceScope(document,selection);
  check(document.answers['solution.types'].value[0]==='corporate'&&document.answers['web.content'].value.includes('catalog')===(projectType==='catalog'),'business and catalog scope derives correctly');
 }

 await provisionAdmin(db,{name:'Quick owner',email:'quick-owner@example.test',password});const admin=await call('auth/login','',{email:'quick-owner@example.test',password});
 const client=await call('auth/register','',{name:'Quick client',email:'quick-client@example.test',password,phone:'900000301',dni:'00000301',privacyConsent:true});
 const outsider=await call('auth/register','',{name:'Other client',email:'quick-other@example.test',password,phone:'900000302',dni:'00000302',privacyConsent:true});
 const legacyBody={templateId:'nexi-discovery',templateVersion:1,title:'Guided interview without reference',answers:{},consent:true,idempotencyKey:randomUUID()};
 const legacy=(await call(route,client.cookie,legacyBody)).data;check(legacy.quickEstimate===null,'guided route remains compatible with null reference');
 const estimate=(await call('public/estimate','',input)).data;
 const body={...legacyBody,title:'Web idea',answers:{'business.problem':answer('Mantener todo el texto adicional del cliente sin cambiarlo.'),'web.content':answer(['forms','whatsapp','gallery','about'])},idempotencyKey:randomUUID(),quickEstimate:{input,acknowledgedRange:{min:estimate.min,max:estimate.max}}};
 await call(route,'',body,401);await call(route,client.cookie,{...body,consent:false},400);
 const start=await count();
 const stale=(await call(route,client.cookie,{...body,quickEstimate:{...body.quickEstimate,acknowledgedRange:{min:estimate.min+1,max:estimate.max+1}}},409)).data;
 check(stale.code==='QUICK_ESTIMATE_CHANGED'&&stale.quickEstimate.min===estimate.min,'stale price returns current safe reference');
 check(await count()===start,'range rejection creates no interview or acceptance');
 const mismatch=(await call(route,client.cookie,{...body,answers:{'solution.modules':answer(['inventory'])}},409)).data;check(mismatch.code==='QUICK_ESTIMATE_SCOPE_CHANGED','tampered scope cannot retain quick web reference');
 for(const change of [{projectType:'system'},{design:'custom'},{timeline:'urgent'},{features:['information','login']},{features:['information','catalog']},{hasOtherFunctions:true},{features:['information','information']},{productsRange:'100+'}])await call(route,client.cookie,{...body,quickEstimate:{...body.quickEstimate,input:{...input,...change}}},400);
 await call(route,client.cookie,{...body,quickEstimate:{...body.quickEstimate,label:'Forged'}},400);
 const saved=(await call(route,client.cookie,body)).data;
 assert.deepEqual(Object.keys(saved.quickEstimate).sort(),['acceptedAt','currency','label','max','min']);checks++;
 check(saved.quickEstimate.min===estimate.min&&saved.quickEstimate.max===estimate.max&&saved.quickEstimate.currency==='PEN'&&!Number.isNaN(Date.parse(saved.quickEstimate.acceptedAt)),'accepted reference matches runtime public calculator');
 check(saved.document.answers['solution.types'].value[0]==='landing'&&saved.document.answers['solution.modules'].value[0]==='web'&&saved.document.answers['web.commerce'].value===false,'server derives matching simple web scope');
 assert.deepEqual(saved.document.answers['web.content'].value,['about','gallery','whatsapp','forms']);checks++;
 check(saved.document.answers['business.problem'].value===body.answers['business.problem'].value,'extra customer text is preserved');
 check(saved.document.status!=='approved'&&saved.document.commercial===null,'accepting interest does not approve a commercial quote');
 const originalSettings=(await db.query("SELECT datos FROM configuracion WHERE id='billing'")).rows[0].datos;
 await db.query("UPDATE configuracion SET datos=jsonb_set(datos,'{prices}',$1::jsonb) WHERE id='billing'",[JSON.stringify({landing:275,'limit-landing':500})]);
 const current=(await call('public/estimate','',input)).data;check(current.min!==estimate.min,'runtime pricing really changed');
 const replay=(await call(route,client.cookie,body)).data;assert.deepEqual(replay.quickEstimate,saved.quickEstimate);checks++;check(replay.id===saved.id,'idempotent retry preserves original snapshot after tariff change');
 const newAttempt={...body,idempotencyKey:randomUUID()};
 const currentConflict=(await call(route,client.cookie,newAttempt,409)).data;check(currentConflict.code==='QUICK_ESTIMATE_CHANGED'&&currentConflict.quickEstimate.min===current.min,'new acceptance must acknowledge latest runtime prices');
 const fresh=(await call(route,client.cookie,{...newAttempt,quickEstimate:{input,acknowledgedRange:{min:current.min,max:current.max}}})).data;check(fresh.quickEstimate.min===current.min,'reconfirmed current range persists');
 await db.query("UPDATE configuracion SET datos=jsonb_set(datos,'{prices}',$1::jsonb) WHERE id='billing'",[JSON.stringify({landing:500,'limit-landing':100})]);
 const manual=(await call(route,client.cookie,{...body,idempotencyKey:randomUUID()},409)).data;check(manual.code==='QUICK_ESTIMATE_UNAVAILABLE','manual-review pricing never becomes accepted simple package');
 await db.query("UPDATE configuracion SET datos=$1 WHERE id='billing'",[JSON.stringify(originalSettings)]);
 await call(route+'/'+saved.id,outsider.cookie,undefined,404);
 assert.deepEqual((await call(route+'/'+saved.id,client.cookie)).data.quickEstimate,saved.quickEstimate);checks++;
 assert.deepEqual((await call(route,client.cookie)).data.find(row=>row.id===saved.id).quickEstimate,saved.quickEstimate);checks++;
 const team=(await call('team/discovery-interviews/'+saved.id,admin.cookie)).data;
 assert.deepEqual(team.quickEstimate,saved.quickEstimate);checks++;
 const updated=(await call('team/discovery-interviews/'+saved.id,admin.cookie,{revision:team.revision,title:'Scope reviewed later',document:team.document},200,'PATCH')).data;
 assert.deepEqual(updated.quickEstimate,saved.quickEstimate);checks++;
 await call('team/discovery-interviews/'+saved.id,admin.cookie,{revision:updated.revision,document:updated.document,quickEstimate:null},400,'PATCH');
 await assert.rejects(db.query("UPDATE discovery_interviews SET quick_estimate=jsonb_set(quick_estimate,'{min}','1'::jsonb) WHERE id=$1",[saved.id]),/immutable/);checks++;
 const clone=(await call('team/discovery-interviews/'+saved.id+'/clone',admin.cookie,{idempotencyKey:randomUUID()})).data;check(clone.quickEstimate===null,'clone never copies another acceptance');
 check((await db.query('SELECT count(*)::int AS n FROM cotizaciones')).rows[0].n===0&&(await db.query('SELECT count(*)::int AS n FROM contratos')).rows[0].n===0,'quick interest creates no formal quote or contract');
 console.log(JSON.stringify({ok:true,checks,temporaryDatabase:true,externalNetworkBlocked:true,providersCalled:0}));
}finally{globalThis.fetch=originalFetch;if(app)await app.close();const target=path.resolve(temporary);if(path.dirname(target)!==path.resolve(tmpdir())||!path.basename(target).startsWith('tuknex-quick-reference-'))throw Error('Unexpected temporary path');await rm(target,{recursive:true,force:true});}
