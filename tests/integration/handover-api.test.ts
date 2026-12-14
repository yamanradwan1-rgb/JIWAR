import type { OfficeCatalogV1, GuestCatalogV1 } from '../../packages/contracts/src/service-catalog.ts';
import { nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import type { GuestHomeV1 } from '../../packages/contracts/src/guest-home.ts';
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

test('guest home discloses only the active room and effective bilingual profile, never a pending revision',async()=>{
  await withDatabase(async({admin,issuer,runtime,projector})=>{
    const {desk}=await seed(admin,issuer);
    const profile={
      title:{ar:'منتجع البحر',en:'Sea hotel'},help:{ar:'تواصل مع الاستقبال',en:'Call the front desk'},
      policy:{ar:'استفسر عن وقت المغادرة',en:'Ask about checkout'},
      defaultLocale:'ar',currency:'JOD',color:'#114C4D',extension:'01',opens:0,closes:1440
    };
    const project=async()=>{
      const job=await nextPropertyRefresh(projector,property);
      assert.ok(job);
      assert.equal(await projectProperty(projector,property,job),'applied');
    };
    const home='guest/home',read={kind:'read'};
    await testServer(runtime,issuer,context=>context.actorId===desk.id,async post=>{
      const {occupied,stayId,expectedRevision}=await arrive(post,desk.cookie,'R-7');
      const attempt={stayId,attemptId:randomUUID()};
      assert.equal((await post(home,read,desk.cookie)).data.kind,'signed_out');
      const issued=await post(issuerRoute,{...attempt,expectedRevision},desk.cookie);
      assert.equal(issued.data.kind,'issued');
      const auth=await post(activate,{locator:occupied.locator,proof:issued.data.proof});
      assert.ok(auth.cookie&&auth.data.kind==='active');
      const {cookie}=auth;
      const send=async(body:unknown)=>(await post(home,body,cookie)).data as unknown as GuestHomeV1;
      const query={kind:'read',locator:occupied.locator};
      assert.deepEqual(await send(query),{version:1,kind:'not_configured'});
      assert.deepEqual(await send({...query,stayId}),{version:1,kind:'invalid'});
      assert.equal((await post('staff/property',{kind:'publish',expectedRevision:0,profile},desk.cookie)).data.kind,'published');
      assert.deepEqual(await send(query),{version:1,kind:'not_configured'});
      await project();
      const page=await send(query);
      assert.ok(page.kind==='home'&&Number.isSafeInteger(page.serverNow)&&page.serverNow<page.expiresAt);
      assert.deepEqual(page,{version:1,kind:'home',room:'R-7',timeZone:'UTC',profile,
        revision:1,officeOpen:true,serverNow:page.serverNow,expiresAt:auth.data.expiresAt});
      const other={...profile,extension:'09'};
      assert.equal((await post('staff/property',{kind:'publish',expectedRevision:1,profile:other},desk.cookie)).data.kind,'published');
      const before=await send(read);
      assert.ok(before.kind==='home'&&before.profile.extension==='01'&&before.revision===1);
      await project();
      const after=await send(read);
      assert.ok(after.kind==='home'&&after.profile.extension==='09'&&after.revision===2);
      assert.deepEqual(await send({...query,locator:randomUUID()}),{version:1,kind:'different_room'});
      await admin.query("UPDATE jiwar.properties SET timezone='Unconfigured/Example'");
      assert.deepEqual(await send(query),{version:1,kind:'unavailable'});
      await admin.query("UPDATE jiwar.properties SET timezone='Asia/Amman'");
      assert.equal((await post('staff/reception',{kind:'rotate',roomId:occupied.roomId,
        operationId:randomUUID(),expectedRevision:occupied.revision},desk.cookie)).data.kind,'changed');
      assert.deepEqual(await send(query),{version:1,kind:'different_room'});
      const same=await send(read);
      assert.ok(same.kind==='home'&&same.timeZone==='Asia/Amman');
      assert.equal((await post(withdraw,attempt,desk.cookie)).data.kind,'withdrawn');
      assert.deepEqual(await send(query),{version:1,kind:'signed_out'});
      assert.deepEqual(await send(read),{version:1,kind:'signed_out'});
    });
  });
});

test('staff catalog and live guest: coverage, overlap, version, withdrawals, price and previous occupancy',async()=>{
  await withDatabase(async({admin,issuer,runtime,projector,restart})=>{
    const {desk,reader}=await seed(admin,issuer);
    const single=await staff(admin,issuer,false);
    const profile={
      title:{ar:'الفندق',en:'Hotel'},help:{ar:'تواصل معنا',en:'Call reception'},
      policy:{ar:'اتصل بالمكتب',en:'Ask at the desk'},
      defaultLocale:'ar',currency:'JOD',color:'#114C4D',extension:'01',opens:0,closes:1440
    };
    const item={serviceId:'towels',title:{en:'Towels',ar:'مناشف'},
      description:{en:'Clean bath towels',ar:'مناشف استحمام نظيفة'},
      opens:0,closes:1440,unitPriceMinor:0,currency:'JOD',maxQuantity:4,availability:'listed'};
    const adminRoute='staff/services',route='guest/services',read={kind:'read'};
    await testServer(runtime,issuer,c=>c.actorId===desk.id,async (post,reopen)=>{
      const office=async(data:unknown,actor=desk.cookie)=>(await post(adminRoute,data,actor)).data as unknown as OfficeCatalogV1;
      const publish=(expectedRevision:number,patch:object={})=>({kind:'publish',expectedRevision,item:{...item,...patch}});
      const {occupied,stayId,expectedRevision}=await arrive(post,desk.cookie,'I-1');
      const attempt={stayId,attemptId:randomUUID()};
      const receipt=await post(issuerRoute,{...attempt,expectedRevision},desk.cookie);
      assert.equal(receipt.data.kind,'issued');
      const {cookie}=await post(activate,{proof:receipt.data.proof,locator:occupied.locator});
      assert.ok(cookie);
      const view=async(auth=cookie)=>(await post(route,read,auth)).data as unknown as GuestCatalogV1;
      const offers=async()=>{
        const v=await view();
        assert.ok(v.kind==='catalog'&&v.room==='I-1'&&v.timeZone==='UTC'&&v.expiresAt>v.serverNow);
        return v.items;
      };
      assert.equal((await office(read,cookie)).kind,'signed_out');
      assert.equal((await office(read,single.cookie)).kind,'step_up');
      assert.equal((await office(publish(0,{departmentId:'office'}))).kind,'invalid');
      assert.equal((await view(desk.cookie)).kind,'signed_out');
      assert.equal((await view()).kind,'not_configured');
      assert.equal((await post(route,{...read,staffed:true},cookie)).data.kind,'invalid');
      assert.equal((await post('staff/property',{kind:'publish',expectedRevision:0,profile},desk.cookie)).data.kind,'published');
      const job=await nextPropertyRefresh(projector,property);
      assert.ok(job);
      assert.equal(await projectProperty(projector,property,job),'applied');
      assert.deepEqual(await offers(),[]);
      const first=await Promise.all([office(publish(0)),office(publish(0),reader.cookie)]);
      assert.deepEqual(first.map(v=>v.kind).sort(),['conflict','published']);
      assert.equal((await offers())[0]?.status,'no_coverage');
      const duties=async(id:string,dispatch:boolean)=>admin.query(`
        INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,valid_from_ms,
          valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill)
        VALUES ('sea','resort','housekeeping',$1,1,true,0,9999999999999,0,9999999999999,$2,$2,NOT $2)`,[id,dispatch]);
      await duties(desk.id,true);
      assert.equal((await offers())[0]?.status,'no_coverage');
      await duties(reader.id,false);
      const original=(await offers())[0];
      assert.ok(original);
      assert.deepEqual(original,{...item,status:'open',departmentId:'housekeeping',noteRequired:false,
        maxNoteUnits:240,reviewRevision:original.reviewRevision});
      assert.match(original.reviewRevision,/^[a-f0-9]{64}$/);
      assert.equal((await offers())[0]?.reviewRevision,original.reviewRevision);
      await admin.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1',[reader.id]);
      assert.equal((await offers())[0]?.status,'no_coverage');
      await admin.query('UPDATE jiwar.subjects SET active=true WHERE subject_id=$1',[reader.id]);
      assert.equal((await offers())[0]?.status,'open');
      await admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=1 WHERE subject_id=$1 AND department_id='housekeeping'`,[reader.id]);
      assert.equal((await offers())[0]?.status,'no_coverage');
      await admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=9999999999999 WHERE subject_id=$1 AND department_id='housekeeping'`,[reader.id]);
      assert.deepEqual(await office(publish(1,{unitPriceMinor:1500})),{kind:'published',revision:2});
      const priced=(await offers())[0];
      assert.ok(priced&&priced.status==='open'&&priced.unitPriceMinor===1500);
      assert.notEqual(priced.reviewRevision,original.reviewRevision);
      assert.equal((await office(publish(2,{availability:'out_of_stock'}))).kind,'published');
      assert.equal((await offers())[0]?.status,'out_of_stock');
      assert.equal((await office(publish(3,{availability:'hidden'}))).kind,'published');
      assert.deepEqual(await offers(),[]);
      const listing=await office(read);
      assert.ok(listing.kind==='configured'&&listing.items.length===1&&listing.items[0]?.revision===4);
      assert.equal((await office(publish(4,{currency:'USD'}))).kind,'published');
      assert.deepEqual(await offers(),[]);
      assert.equal((await office(publish(5))).kind,'published');
      const last=(await offers())[0];
      assert.equal(last?.status,'open');
      const next=await restart();
      reopen(next);
      assert.deepEqual(await offers(),[last]);
      assert.equal((await post(withdraw,attempt,desk.cookie)).data.kind,'withdrawn');
      assert.equal((await view()).kind,'signed_out');
      const result=await next.admin.query('SELECT count(*)::int n FROM jiwar.service_editions');
      assert.equal(result.rows[0].n,6);
      assert.equal((await next.admin.query('SELECT count(*)::int n FROM jiwar.service_requests')).rows[0].n,0);
    });
  });
});

test('catalog access expiring while the guest waits for publication returns signed out', async () => {
  await withDatabase(async({admin,issuer,runtime})=>{
    const {desk}=await seed(admin,issuer);
    await testServer(runtime,issuer,context=>context.actorId===desk.id,async post=>{
      const {occupied,stayId,expectedRevision}=await arrive(post,desk.cookie,'H-5');
      const issue=await post(issuerRoute,{stayId,attemptId:randomUUID(),expectedRevision},desk.cookie);
      assert.equal(issue.data.kind,'issued');
      const {cookie}=await post(activate,{locator:occupied.locator,proof:issue.data.proof});
      const read=async()=>(await post('guest/services',{kind:'read'},cookie)).data;
      assert.deepEqual(await read(),{version:1,kind:'not_configured'});
      const holder=await admin.connect();
      let waiting:Promise<ResponseData>|undefined;
      let observed=false;
      try {
        await holder.query('BEGIN');
        await holder.query('SELECT pg_advisory_xact_lock(hashtextextended($1,6202))',
          [JSON.stringify([property.organizationId,property.propertyId])]);
        const {rows}=await admin.query(`
          UPDATE jiwar.stays SET ends_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)+400
          WHERE stay_id=$1 RETURNING ends_at_ms`,[stayId]);
        const end=Number(rows[0].ends_at_ms);
        waiting=read();
        while(Date.now()<end) {
          const {rows}=await holder.query(`
            SELECT EXISTS(SELECT 1 FROM pg_stat_activity a
              WHERE pg_backend_pid()=ANY(pg_blocking_pids(a.pid))) AS observed`);
          if(rows[0].observed) { observed=true; break; }
        }
        await holder.query('SELECT pg_sleep(greatest(0,$1::double precision/1000-extract(epoch FROM clock_timestamp()))+0.01)',[end]);
      } finally {
        await holder.query('ROLLBACK');
        holder.release();
      }
      const answer=await waiting;
      assert.ok(observed,'must observe an actual blocked guest before expiration');
      assert.deepEqual(answer,{version:1,kind:'signed_out'});
    });
  });
});
