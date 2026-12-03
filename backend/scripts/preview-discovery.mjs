// Local visual QA only: every launch creates and deletes its own synthetic database.
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url),temporary=await mkdtemp(path.join(tmpdir(),'tuknex-discovery-preview-'));
require('dotenv').config=()=>({parsed:{}});
for(const key of ['DATABASE_URL','RESEND_API_KEY','SMS_API_KEY','VERIFICATION_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD','GROQ_API_KEY'])delete process.env[key];
const origin=process.env.NEXI_PREVIEW_ORIGIN||'http://127.0.0.1:3000';
Object.assign(process.env,{NODE_ENV:'test',BILLING_MODE:'local-demo',DATA_DIR:temporary,SEED_DEMO_DATA:'false',CONTACT_VERIFICATION_ENABLED:'false',REQUIRE_EMAIL_VERIFICATION:'false',REQUIRE_PHONE_VERIFICATION:'false',CORS_ORIGINS:[origin,'http://localhost:3000','http://127.0.0.1:3000'].join(','),NEXI_AI_ENABLED:'false',NEXI_AUDIO_ENABLED:'false',TRUST_PROXY_HOPS:'0'});
const port=Number(process.env.NEXI_PREVIEW_PORT||4012);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Puerto local inválido.');
const {createApp}=require('../dist/main.js'),{Database}=require('../dist/database/database.js'),{provisionAdmin}=require('../dist/auth/private-admin.js');
require('@nestjs/common').Logger.overrideLogger(false);
const accounts={admin:'admin-discovery@example.test',client:'client-discovery@example.test',subadmin:'analyst-discovery@example.test'},password='Local-Discovery-QA-2026!';
let app,stopping=false;const realFetch=globalThis.fetch;
globalThis.fetch=async(input,options)=>{if(!['127.0.0.1','localhost'].includes(new URL(String(input)).hostname))throw Error('El servidor de revisión bloquea llamadas externas.');return realFetch(input,options);};
async function stop(){if(stopping)return;stopping=true;if(app)await app.close();const resolved=path.resolve(temporary),parent=path.resolve(tmpdir());if(path.dirname(resolved)!==parent||!path.basename(resolved).startsWith('tuknex-discovery-preview-'))throw Error('Ruta temporal inesperada; no se elimina.');await rm(resolved,{recursive:true,force:true});globalThis.fetch=realFetch;}
try{
 app=await createApp();await app.listen(port,'127.0.0.1');const db=app.get(Database),base='http://127.0.0.1:'+port;
 await provisionAdmin(db,{name:'Administrador QA',email:accounts.admin,password});
 async function post(route,body,cookie=''){const response=await realFetch(base+'/api/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});if(!response.ok)throw Error(route+': '+await response.text());return {data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};}
 const admin=await post('auth/login',{email:accounts.admin,password});
 await post('auth/register',{name:'Cliente de prueba',email:accounts.client,password,phone:'900000101',dni:'00000101',privacyConsent:true});
 await db.query('UPDATE usuarios SET email_verified_at=now(),phone_verified_at=now() WHERE correo=$1',[accounts.client]);
 const analyst=await post('team/members',{name:'Analista de prueba',email:accounts.subadmin,password},admin.cookie);
 await post('team/discovery-interviews',{templateId:'nexi-discovery',templateVersion:1,title:'Proyecto de demostración · catálogo web',assigneeId:analyst.data.id,idempotencyKey:randomUUID()},admin.cookie);
 console.log(JSON.stringify({ready:true,url:base,frontendOrigin:origin,accounts,password,mode:'PGlite temporal; IA/audio/correo externos desactivados; sin datos de producción'},null,2));
 process.stdin.setEncoding('utf8');process.stdin.on('data',text=>{if(text.trim()==='stop')void stop().then(()=>process.exit(0));});
 process.once('SIGINT',()=>void stop().then(()=>process.exit(0)));process.once('SIGTERM',()=>void stop().then(()=>process.exit(0)));
}catch(error){await stop();throw error;}
