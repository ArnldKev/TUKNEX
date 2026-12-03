import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),temporary=await mkdtemp(path.join(tmpdir(),'tuknex-evidence-'));
require('dotenv').config=()=>({parsed:{}});
for(const key of ['DATABASE_URL','RESEND_API_KEY','SMS_API_KEY','VERIFICATION_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD','GROQ_API_KEY'])delete process.env[key];
Object.assign(process.env,{NODE_ENV:'test',BILLING_MODE:'local-demo',DATA_DIR:temporary,SEED_DEMO_DATA:'false',NOTIFICATIONS_ENABLED:'false',NEXI_AI_ENABLED:'false',NEXI_AUDIO_ENABLED:'false',CONTACT_VERIFICATION_ENABLED:'false',REQUIRE_EMAIL_VERIFICATION:'false',REQUIRE_PHONE_VERIFICATION:'false',CORS_ORIGINS:'http://127.0.0.1:3000',TRUST_PROXY_HOPS:'0'});
const dist=process.env.TUKNEX_TEST_DIST||'../dist',load=name=>require(dist+'/'+name+'.js');
const {createApp}=load('main'),{Database}=load('database/database'),{provisionAdmin}=load('auth/private-admin'),{discoveryTemplateSchema}=load('domain/discovery/index'),{validateDiscoveryEvidence}=load('discovery/discovery-evidence'),{PDFDocument}=require('pdf-lib');
require('@nestjs/common').Logger.overrideLogger(false);
const originalFetch=globalThis.fetch;globalThis.fetch=(url,options)=>{if(!['127.0.0.1','localhost'].includes(new URL(String(url)).hostname))throw Error('External network blocked in evidence tests');return originalFetch(url,options);};
const origin='http://127.0.0.1:3000',password='Synthetic-Evidence-2026!',route='team/discovery-interviews';let app,base,db,checks=0;
const check=(value,message)=>{assert.ok(value,message);checks++;};
async function call(url,cookie='',body,status=body===undefined?200:201,method=body===undefined?'GET':'POST',requestOrigin=origin){
 const multipart=body instanceof FormData;
 const response=await originalFetch(base+'/api/'+url,{method,headers:{Origin:requestOrigin,...(!multipart?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:multipart?body:JSON.stringify(body)}),signal:AbortSignal.timeout(45000)});
 assert.equal(response.status,status,url+': '+(response.status===status?'':await response.clone().text()));checks++;
 return {response,cookie:response.headers.get('set-cookie')?.split(';')[0]||'',data:(response.headers.get('content-type')||'').includes('json')?await response.json():Buffer.from(await response.arrayBuffer())};
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5eQAAAAASUVORK5CYII=','base64');
function upload({questionId='quality.evidence',revision='1',bytes=png,mime='image/png',name='evidence.png'}={}){const form=new FormData();form.append('questionId',questionId);form.append('revision',revision);form.append('file',new Blob([bytes],{type:mime}),name);return form;}
async function pdf(label){const file=await PDFDocument.create();file.setTitle(label);file.addPage([100,100]);return Buffer.from(await file.save());}
try{
 app=await createApp();await app.listen(0,'127.0.0.1');base=await app.getUrl();db=app.get(Database);
 await provisionAdmin(db,{name:'Evidence owner',email:'evidence-owner@example.test',password});const admin=await call('auth/login','',{email:'evidence-owner@example.test',password});
 const staff=(await call('team/members',admin.cookie,{name:'Assigned',email:'evidence-a@example.test',password})).data;await call('team/members',admin.cookie,{name:'Unassigned',email:'evidence-b@example.test',password});
 const assigned=await call('auth/login','',{email:'evidence-a@example.test',password}),other=await call('auth/login','',{email:'evidence-b@example.test',password});
 const client=await call('auth/register','',{name:'Evidence client',email:'evidence-client@example.test',password,phone:'900000201',dni:'00000201',privacyConsent:true});
 const template=discoveryTemplateSchema.parse({id:'evidence-test',version:1,name:'Evidence test',description:'Synthetic only',modules:[{id:'context',name:'Context',description:'Context',icon:'compass'},{id:'quality',name:'Quality',description:'Quality',icon:'check'}],questions:[
  {id:'goal',module:'context',stage:'context',title:'Goal',type:'text',order:1},
  {id:'enable_extra',module:'context',stage:'context',title:'Extra',type:'toggle',order:2},
  {id:'quality.evidence',module:'quality',stage:'validation',title:'Evidence',type:'file',visibility:'both',requirement:false,order:3},
  {id:'quality.conditional',module:'quality',stage:'validation',title:'Conditional evidence',type:'file',visibility:'internal',requirement:false,visibleWhen:[{questionId:'enable_extra',operator:'equals',value:true}],order:4}
 ]});
 const draft=(await call('admin/discovery-templates',admin.cookie,{template})).data;await call('admin/discovery-templates/evidence-test/publish',admin.cookie,{revision:draft.revision});
 const publicTemplate=(await call('discovery/templates')).data.find(item=>item.id===template.id);check(publicTemplate.questions.every(question=>question.type!=='file'),'file questions stay private even when configured visibility both');
 await call('account/discovery-interviews',client.cookie,{templateId:template.id,templateVersion:1,title:'Forged attachment question',answers:{'quality.evidence':{value:['forged.png'],status:'confirmed',origin:'client',evidence:[]}},consent:true,idempotencyKey:randomUUID()},400);
 let record=(await call(route,admin.cookie,{templateId:template.id,title:'Evidence interview',assigneeId:staff.id,idempotencyKey:randomUUID()})).data;
 const evidenceRoute=route+'/'+record.id+'/evidence';
 await call(evidenceRoute,'',upload(),401);await call(evidenceRoute,client.cookie,upload(),403);await call(evidenceRoute,other.cookie,upload(),404);
 await call(evidenceRoute,assigned.cookie,upload(),403,'POST','https://evil.example.test');
 await call(evidenceRoute,assigned.cookie,upload({revision:'999'}),409);await call(evidenceRoute,assigned.cookie,upload({questionId:'goal'}),400);await call(evidenceRoute,assigned.cookie,upload({questionId:'quality.conditional'}),400);
 await call(evidenceRoute,assigned.cookie,upload({mime:'text/html',name:'payload.html',bytes:Buffer.from('<script>alert(1)</script>')}),400);
 await call(evidenceRoute,assigned.cookie,upload({mime:'image/svg+xml',name:'payload.svg',bytes:Buffer.from('<svg/>')}),400);
 await call(evidenceRoute,assigned.cookie,upload({bytes:Buffer.from('<html>spoofed</html>')}),400);
 await call(evidenceRoute,assigned.cookie,upload({name:'fake.pdf'}),400);await call(evidenceRoute,assigned.cookie,upload({bytes:Buffer.alloc(2097153)}),413);
 check((await call(evidenceRoute,assigned.cookie)).data.length===0,'invalid uploads persist no evidence');
 const first=(await call(evidenceRoute,assigned.cookie,upload({name:'../../review.png'}))).data;
 check(first.status==='stored'&&first.sourceRevision===record.revision&&first.size===png.length,'attachment metadata binds question and source revision');
 check(first.name==='review.png'&&!/[\\/\r\n]/.test(first.name),'safe download basename');
 check(first.sha256===createHash('sha256').update(png).digest('hex'),'original bytes hashed');
 check((await call(evidenceRoute,assigned.cookie,upload())).data.id===first.id,'same question and bytes are idempotent');
 const current=(await call(route+'/'+record.id,assigned.cookie)).data;check(current.revision===record.revision&&JSON.stringify(current.document)===JSON.stringify(record.document),'upload never races document autosave or mutates answers');
 const download=await call(evidenceRoute+'/'+first.id+'/file',assigned.cookie);assert.deepEqual(download.data,png);checks++;
 check(download.response.headers.get('content-disposition').startsWith('attachment;')&&download.response.headers.get('cache-control')==='no-store'&&download.response.headers.get('x-content-type-options')==='nosniff','files download with safe headers');
 check(download.response.headers.get('content-security-policy').includes('sandbox'),'download is sandboxed');
 await call(evidenceRoute+'/'+first.id+'/file',other.cookie,undefined,404);await call(evidenceRoute+'/'+first.id+'/file',client.cookie,undefined,403);
 const second=(await call(route,admin.cookie,{templateId:template.id,title:'Other interview',idempotencyKey:randomUUID()})).data;await call(route+'/'+second.id+'/evidence/'+first.id+'/file',admin.cookie,undefined,404);
 await assert.rejects(db.query('DELETE FROM discovery_evidence WHERE id=$1',[first.id]),/immutable/);checks++;
 for(let n=1;n<10;n++)await call(evidenceRoute,assigned.cookie,upload({bytes:await pdf('Synthetic '+n),mime:'application/pdf',name:'evidence-'+n+'.pdf'}));
 check((await call(evidenceRoute,assigned.cookie)).data.length===10,'maximum ten attachments stored');
 await call(evidenceRoute,assigned.cookie,upload({bytes:await pdf('Above maximum'),mime:'application/pdf',name:'excess.pdf'}),400);
 check((await call(evidenceRoute,assigned.cookie,upload())).data.id===first.id,'duplicate retry works even at file limit');
 // Construct a complete synthetic scope through the normal API to test the approved boundary.
 record=(await call(route+'/'+record.id,admin.cookie)).data;
 record.document.answers.goal={value:'Read a catalog',status:'confirmed',origin:'administrator',evidence:[]};
 record.document.answers['quality.evidence']={value:['review.png'],status:'confirmed',origin:'administrator',evidence:[first.id]};
 record.document.requirements=[{id:'RF-001',kind:'RF',module:'context',title:'Read catalog',description:'Read the product catalog',actor:'Client',sourceQuestionIds:['goal'],acceptanceCriteria:['A published product can be read.'],status:'confirmed',origin:'administrator'}];
 record.document.estimate.lines=[{id:'catalog',title:'Catalog',module:'context',mode:'fixed',fixedPrice:100}];
 record=(await call(route+'/'+record.id,admin.cookie,{revision:record.revision,document:record.document},200,'PATCH')).data;
 record=(await call(route+'/'+record.id+'/approve',admin.cookie,{revision:record.revision})).data;
 await call(evidenceRoute,admin.cookie,upload({revision:String(record.revision),bytes:await pdf('After approval'),mime:'application/pdf',name:'late.pdf'}),409);
 check((await call(evidenceRoute,admin.cookie)).data[0].sourceRevision===1,'evidence remains bound to original revision after scope approval');
 const exported=(await call(route+'/'+record.id+'/export?format=json&kind=commercial&audience=client',admin.cookie)).data;
 check(!JSON.stringify(exported).includes(first.sha256)&&!JSON.stringify(exported).includes('review.png'),'internal attachments never enter client exports');
 const validJpeg=Buffer.from([0xff,0xd8,0xff,0xe0,0,2,0xff,0xd9]);check(validateDiscoveryEvidence({buffer:validJpeg,size:validJpeg.length,mimetype:'image/jpeg',originalname:'photo.jpeg'}).mime==='image/jpeg','JPEG signature whitelist');
 console.log(JSON.stringify({ok:true,checks,temporaryDatabase:true,externalNetworkBlocked:true,providersCalled:0}));
}finally{globalThis.fetch=originalFetch;if(app)await app.close();const target=path.resolve(temporary);if(path.dirname(target)!==path.resolve(tmpdir())||!path.basename(target).startsWith('tuknex-evidence-'))throw Error('Unexpected temporary path');await rm(target,{recursive:true,force:true});}
