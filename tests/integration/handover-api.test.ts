import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, request } from 'node:https';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Pool } from 'pg';
import { createOfficeApi } from '../../apps/api/office.ts';
import type { ReceptionViewV1 } from '../../packages/contracts/src/stays.ts';
import { staff, certificate } from './office-lab.ts';
import { withDatabase } from './database.ts';

const property={organizationId:'sea',propertyId:'resort'};
const session={action:'inspect'};
const logout={action:'sign_out'};
const issuerRoute='staff/handover/issue', status='staff/handover/status', withdraw='staff/handover/withdraw';
const activate='guest/activate', guest='guest/session';
type ResponseData = Readonly<{kind:string;version?:number;audience?:string;expiresAt?:number;proof?:string}>;
type Post=(route:string,body:unknown,auth?:string)=>Promise<{data:ResponseData;cookie:string;clears:boolean}>;

// Local only. Never put cookie, proof, request or raw response bytes in failure messages.
async function testServer(runtime:Pool,issuer:Pool,check:(context:{organizationId:string;propertyId:string;
  actorId:string;stayId:string;expectedRevision:number;attemptId:string})=>boolean,run:(post:Post,reopen:(db:{runtime:Pool;issuer:Pool})=>void)=>Promise<void>) {
  const tls=await certificate();
  const server=createServer(tls);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const address=server.address();
  assert.ok(address&&typeof address!=='string');
  const origin='https://127.0.0.1:'+address.port;
  const composition={runtime,origin,property,handover:{issuer,verify:check}};
  let api=createOfficeApi(composition);
  server.on('request',(request,response)=>api(request,response));
  const reopen=({runtime,issuer}:{runtime:Pool;issuer:Pool})=>{
    api=createOfficeApi({runtime,origin,property,handover:{issuer,verify:check}});
  };
  const post:Post=async(path,value,auth='')=>{
    const req=request(origin+'/api/v1/'+path,{method:'POST',ca:tls.cert,agent:false,
      headers:{origin,cookie:auth,'content-type':'application/json','sec-fetch-site':'same-origin'}});
    req.end(JSON.stringify(value));
    const [response]=await once(req,'response') as [import('node:http').IncomingMessage];
    let raw='';
    for await(const chunk of response) raw+=String(chunk);
    assert.equal(response.statusCode,200);
    assert.ok(response.headers['cache-control']?.includes('no-store'));
    assert.equal(response.headers['referrer-policy'],'no-referrer');
    const data=JSON.parse(raw) as ResponseData;
    const cookies=response.headers['set-cookie']??[];
    const header=cookies[0]??'';
    assert.ok(cookies.length<=1);
    if(header) {
      assert.ok(header.startsWith('__Host-jiwar-guest=')&&header.endsWith('; Path=/; Secure; HttpOnly; SameSite=Strict'));
      assert.ok(!header.includes('Domain='));
    }
    assert.ok(!('handle' in data) && !('subjectId' in data));
    assert.ok(!('proof' in data) || (path===issuerRoute && data.kind==='issued'));
    return {data,cookie:header.split(';')[0]!,clears:header.includes('Max-Age=0')};
  };
  try { await run(post,reopen); } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
}

async function seed(admin:Pool,issuer:Pool) {
  await admin.query("INSERT INTO jiwar.organizations VALUES ('sea'); INSERT INTO jiwar.properties VALUES ('sea','resort','UTC')");
  const desk=await staff(admin,issuer);
  const reader=await staff(admin,issuer);
  await admin.query("INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,"+
    "valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)"+
    " VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true)",[desk.id]);
  return {desk,reader};
}

async function arrive(post:Post,cookie:string,label:string) {
  const read=async()=>{
    const answer=(await post('staff/reception',{kind:'read',label},cookie)).data as unknown as ReceptionViewV1;
    assert.ok(answer.kind==='room');
    return answer.room;
  };
  assert.equal((await post('staff/reception',{kind:'register',label,operationId:randomUUID()},cookie)).data.kind,'changed');
  const empty=await read();
  assert.equal((await post('staff/reception',{kind:'arrive',operationId:randomUUID(),roomId:empty.roomId,
    expectedRevision:empty.revision,startsAt:null,endsAt:Date.now()+900000},cookie)).data.kind,'changed');
  const occupied=await read();
  assert.ok(occupied.stay);
  return {occupied,stayId:occupied.stay.stayId,expectedRevision:occupied.stay.revision};
}

test('a label is not a guest: verified handover, one activation, independent sessions and confirmed logout',async()=>{
  await withDatabase(async({admin,issuer,runtime})=>{
    const {desk,reader}=await seed(admin,issuer);
    const checked=randomUUID();
    let approvals=0;
    await testServer(runtime,issuer,context=>{
      assert.equal(context.organizationId,property.organizationId);
      assert.equal(context.propertyId,property.propertyId);
      assert.equal(context.actorId,desk.id);
      if(context.attemptId!==checked) return false;
      approvals++;
      return true;
    },async post=>{
      const {occupied,stayId,expectedRevision}=await arrive(post,desk.cookie,'101');
      const attempt={stayId,attemptId:checked};
      const body={...attempt,expectedRevision};
      const locator=occupied.locator;
      assert.equal((await post(activate,{locator})).data.kind,'signed_out');
      assert.equal((await post(guest,session,desk.cookie)).data.kind,'signed_out');
      assert.equal((await post(issuerRoute,body,reader.cookie)).data.kind,'denied');
      assert.equal((await post(issuerRoute,{...body,verified:true},desk.cookie)).data.kind,'invalid');
      assert.equal((await post(issuerRoute,{...body,attemptId:randomUUID()},desk.cookie)).data.kind,'denied');
      const issued=await post(issuerRoute,body,desk.cookie);
      assert.equal(issued.data.kind,'issued');
      assert.ok(issued.data.proof&&issued.data.proof.length===43);
      assert.equal(Object.keys(issued.data).sort().join(','),'expiresAt,kind,proof');
      assert.ok(!issued.cookie);
      assert.equal((await post(issuerRoute,body,desk.cookie)).data.kind,'conflict');
      assert.equal((await post(status,attempt,desk.cookie)).data.kind,'pending');
      assert.equal(approvals,1);
      const claim={locator,proof:issued.data.proof};
      assert.equal((await post(activate,{...claim,locator:randomUUID()})).data.kind,'signed_out');
      const results=await Promise.all([post(activate,claim),post(activate,claim)]);
      assert.deepEqual(results.map(x=>x.data.kind).sort(),['active','signed_out']);
      const active=results.find(r=>r.data.kind==='active')!;
      assert.ok(active.cookie&&!active.clears);
      assert.equal(active.data.audience,'guest');
      assert.equal(Object.keys(active.data).sort().join(','),'audience,expiresAt,kind,version');
      assert.ok(results.filter(r=>r.cookie).length===1);
      assert.equal((await post(status,attempt,desk.cookie)).data.kind,'used');
      const both=desk.cookie+'; '+active.cookie;
      assert.equal((await post(guest,session,both)).data.audience,'guest');
      assert.equal((await post('staff/session',session,both)).data.audience,'staff');
      assert.equal((await post('staff/session',session,active.cookie)).data.kind,'signed_out');
      const left=await post(guest,logout,both);
      assert.ok(left.clears&&left.data.kind==='signed_out');
      assert.equal((await post(guest,session,active.cookie)).data.kind,'signed_out');
      assert.equal((await post(status,attempt,desk.cookie)).data.kind,'invalidated');
      assert.equal((await post('staff/session',session,desk.cookie)).data.audience,'staff');
    });
  });
});

test('unconfirmed responses reconcile by reference; companions revoke separately and checkout ends every active grant',async()=>{
  await withDatabase(async({admin,issuer,runtime,restart})=>{
    const {desk,reader}=await seed(admin,issuer);
    // Only this disposable run can approve an attempt, out of band and for this exact desk.
    const approved=new Set<string>();
    await testServer(runtime,issuer,c=>c.actorId===desk.id&&approved.has(c.attemptId),async (post,reopen)=>{
      const {occupied,stayId,expectedRevision}=await arrive(post,desk.cookie,'B-7');
      const {locator}=occupied;
      const prepare=async()=>{
        const key={stayId,attemptId:randomUUID()};
        approved.add(key.attemptId);
        const body={...key,expectedRevision};
        const reply=await post(issuerRoute,body,desk.cookie);
        assert.equal(reply.data.kind,'issued');
        const state=async()=>(await post(status,key,desk.cookie)).data.kind;
        const close=async()=>(await post(withdraw,key,desk.cookie)).data.kind;
        const claim=async(cookie='')=>post(activate,{locator,proof:reply.data.proof},cookie);
        return {key,body,state,close,claim};
      };
      // Treat the first reply as lost. The desk can inspect, never re-show, that exact proof.
      const lost=await prepare();
      assert.equal(await lost.state(),'pending');
      assert.equal((await post(issuerRoute,lost.body,desk.cookie)).data.kind,'conflict');
      assert.equal((await post(withdraw,lost.key,reader.cookie)).data.kind,'denied');
      assert.equal(await lost.close(),'withdrawn');
      assert.equal((await lost.claim()).data.kind,'signed_out');
      const first=await prepare(),second=await prepare();
      const a=await first.claim();
      assert.ok(a.cookie);
      const blocked=await second.claim(a.cookie);
      assert.ok(!blocked.cookie&&blocked.data.kind==='unavailable');
      assert.equal(await second.state(),'pending');
      const b=await second.claim();
      assert.ok(b.cookie&&b.cookie!==a.cookie);
      assert.equal(await first.state(),'used');
      assert.equal(await second.state(),'used');
      const next=await restart();
      reopen(next);
      assert.equal((await post(guest,session,a.cookie)).data.kind,'active');
      assert.equal((await post(guest,session,b.cookie)).data.kind,'active');
      assert.equal(await first.close(),'withdrawn');
      assert.equal(await first.close(),'withdrawn');
      assert.equal((await post(guest,session,a.cookie)).data.kind,'signed_out');
      assert.equal((await post(guest,session,b.cookie)).data.kind,'active');
      const early=await prepare();
      assert.equal((await post('staff/reception',{kind:'close',roomId:occupied.roomId,
        expectedRevision:occupied.revision,stayId,expectedStayRevision:expectedRevision,operationId:randomUUID()},
        desk.cookie)).data.kind,'changed');
      assert.equal(await early.state(),'invalidated');
      assert.equal((await early.claim()).data.kind,'signed_out');
      assert.equal((await post(guest,session,b.cookie)).data.kind,'signed_out');
      assert.equal(await second.state(),'invalidated');
      assert.equal((await next.admin.query('SELECT count(*)::int AS n FROM jiwar.guest_handovers')).rows[0].n,4);
    });
  });
});
