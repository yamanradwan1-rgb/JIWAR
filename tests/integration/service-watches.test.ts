// Local synthetic database only. A match never replaces the protected reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDatabase } from './database.ts';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { staff } from './office-lab.ts';
import { reception } from '../../modules/stays/index.ts';
import { issueGuestProof, activateGuest } from '../../modules/guest-access/index.ts';
import { submitGuestService, changeServiceTask } from '../../modules/service-requests/index.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog, guestCatalog } from '../../modules/services/index.ts';
import * as notices from '../../modules/notifications/index.ts';

const property={organizationId:'sea',propertyId:'resort'};
const peer={organizationId:'river',propertyId:'resort'};
const other={organizationId:'sea',propertyId:'inland'};
const bucket='fbcd050d7fdfdacbe8724d81308b43f3f49473f51828801ed3f7148955c02334';
const unavailable={kind:'unavailable'};
const ready=(...changed:string[])=>({kind:'ready',changed});

test('server-only wake digest is stable, domain separated and accepts only a canonical cursor',()=>{
  assert.equal(typeof notices.noticeBucket,'function');
  const value='00000000-0000-0000-0000-000000000000';
  assert.equal(notices.noticeBucket(value),bucket);
  for (const raw of ['',bucket,value+'\n','A'+value.slice(1)]) assert.throws(()=>notices.noticeBucket(raw),TypeError);
});

test('only the dedicated projector matches; expire on read, prune a scoped bounded set without waiting',async()=>{
  await withDatabase(async({admin,projector,runtime,issuer})=>{
    assert.equal((await admin.query("SELECT to_regclass('jiwar.service_notice_wakes') IS NOT NULL ok")).rows[0].ok,true);
    const roles=await admin.query(`SELECT role_name,has_table_privilege(role_name,'jiwar.service_notice_wakes','SELECT') readable,
      has_function_privilege(role_name,'jiwar.changed_notice_buckets(bytea[])','EXECUTE') executable
      FROM unnest(ARRAY['jiwar_projector','jiwar_runtime','jiwar_authenticator']) AS role_name ORDER BY 1`);
    assert.deepEqual(roles.rows.map(row=>[row.role_name,row.readable,row.executable]),
      [['jiwar_authenticator',false,false],['jiwar_projector',false,true],['jiwar_runtime',false,false]]);
    await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('river');
      INSERT INTO jiwar.properties VALUES ('sea','resort','UTC'),('river','resort','UTC'),('sea','inland','UTC');
      INSERT INTO jiwar.service_notice_wakes(org_id,property_id,bucket,expires_at)
      SELECT org_id,property_id,sha256(convert_to(n::text,'UTF8')),now()-interval '1 hour'
      FROM jiwar.properties CROSS JOIN generate_series(1,131) AS n`);
    await admin.query(`INSERT INTO jiwar.service_notice_wakes(org_id,property_id,bucket,expires_at)
      VALUES('sea','resort',decode($1,'hex'),now()+interval '1 minute')`,[bucket]);
    const scan=(keys:readonly string[])=>notices.changedNoticeBuckets(projector,property,keys);
    for(const bad of [[bucket+' '],[bucket.toUpperCase()],[bucket.slice(1)],Array(257).fill(bucket),new Array(1)]){
      assert.deepEqual(await scan(bad),unavailable);
    }
    for(const pool of [runtime,issuer,admin])assert.deepEqual(await notices.changedNoticeBuckets(pool,property,[bucket]),unavailable);
    const counts=async()=> (await admin.query(`SELECT count(*)::int AS count FROM jiwar.service_notice_wakes
      GROUP BY org_id,property_id ORDER BY org_id,property_id`)).rows.map(row=>row.count);
    assert.deepEqual(await counts(),[131,131,132]);
    const holder=await admin.connect();
    try{
      await holder.query('BEGIN');
      const row=await holder.query(`SELECT encode(bucket,'hex') AS key FROM jiwar.service_notice_wakes
        WHERE org_id='sea' AND property_id='resort' ORDER BY expires_at,bucket LIMIT 1 FOR UPDATE`);
      assert.deepEqual(await scan([]),ready());
      assert.deepEqual(await counts(),[131,131,4]);
      assert.deepEqual(await scan([row.rows[0].key,bucket,bucket]),ready(bucket));
      assert.deepEqual(await counts(),[131,131,2]);
    }finally{await holder.query('ROLLBACK');holder.release();}
    assert.deepEqual(await scan(Array(256).fill(bucket)),ready(bucket));
    assert.deepEqual(await counts(),[131,131,1]);
    for(const scope of [peer,other])assert.deepEqual(await notices.changedNoticeBuckets(projector,scope,[bucket]),ready());
    assert.deepEqual(await counts(),[3,3,1]);
  });
});

const unit={...property,departmentId:'housekeeping'};
const title={ar:'مناشف',en:'Towels'};
type Pools = {admin:Pool;runtime:Pool;issuer:Pool;projector:Pool};

async function publish(p: Pools, operator: string) {
  const profile = {title:{ar:'الواحة',en:'Oasis'},help:{ar:'الاستقبال',en:'Front desk'},
    policy:{ar:'تواصل مع الاستقبال',en:'Ask reception'},defaultLocale:'ar',currency:'JOD',
    color:'#193725',extension:'11',opens:0,closes:1440};
  const page=await changeProperty(p.runtime,operator,property,{kind:'publish',expectedRevision:0,profile});
  assert.ok(page.kind==='granted'&&page.value.kind==='published');
  const job=await nextPropertyRefresh(p.projector,property);
  assert.ok(job);
  assert.equal(await projectProperty(p.projector,property,job),'applied');
  const item={serviceId:'towels',title,description:{ar:'مناشف نظيفة',en:'Clean towels'},opens:0,closes:1440,
    availability:'listed',unitPriceMinor:125,currency:'JOD',maxQuantity:3};
  const published=await officeCatalog(p.runtime,operator,property,{kind:'publish',expectedRevision:0,item});
  assert.equal(published.kind,'published');
}

// Set up the smallest actual lifecycle that changes a recipient's high-water mark.
async function hotel(p:Pools) {
  const end=Date.now()+3600000;
  await p.admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('river');
    INSERT INTO jiwar.properties VALUES ('sea','resort','UTC'),('river','resort','UTC'),('sea','inland','UTC')`);
  const grant=async(kind:'desk'|'manager'|'attendant')=>{
    const s=await staff(p.admin,p.issuer);
    await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays,can_assign,can_accept,can_fulfill)
      VALUES ('sea','resort',$1,$2,1,true,0,$3,0,$3,$4,$5,$5,$6)`,
      [kind==='desk'?'reception':unit.departmentId,s.id,end,kind==='desk',kind==='manager',kind==='attendant']);
    return {id:s.id,handle:s.cookie.slice(s.cookie.indexOf('=')+1)};
  };
  const desk=await grant('desk'),manager=await grant('manager'),attendant=await grant('attendant');
  await publish(p,desk.handle);
  const front=(raw:unknown)=>reception(p.runtime,desk.handle,property,raw);
  const read=async()=>{
    const result=await front({kind:'read',label:'101'}); assert.ok(result.kind==='room'); return result.room;
  };
  assert.equal((await front({kind:'register',operationId:randomUUID(),label:'101'})).kind,'changed');
  const visit=async()=>{
    const room=await read();
    assert.equal((await front({kind:'arrive',operationId:randomUUID(),roomId:room.roomId,
      expectedRevision:room.revision,startsAt:null,endsAt:end})).kind,'changed');
    const active=await read(); assert.ok(active.stay);
    const confirm=await issueGuestProof(p.runtime,desk.handle,property,{attemptId:randomUUID(),
      stayId:active.stay.stayId,expectedRevision:active.stay.revision},()=>true);
    assert.ok(confirm.kind==='issued');
    const activation=await activateGuest(p.issuer,property,{locator:active.locator,proof:confirm.proof});
    assert.ok(activation.kind==='activated');
    const view=await guestCatalog(p.runtime,activation.handle,property,{kind:'read'});
    assert.ok(view.kind==='catalog' && view.items[0]?.status==='open');
    const request=await submitGuestService(p.runtime,activation.handle,property,{
      version:1,operationKey:randomUUID(),draftId:randomUUID(),draftRevision:1,serviceId:'towels',
      reviewRevision:view.items[0].reviewRevision,quantity:2,note:''
    });
    assert.ok(request.kind==='created');
    const close={kind:'close',operationId:randomUUID(),roomId:active.roomId,expectedRevision:active.revision,
      stayId:active.stay.stayId,expectedStayRevision:active.stay.revision};
    return {guest:activation.handle,reference:request.receipt.reference,leave:()=>front(close)};
  };
  return {manager,attendant,visit};
}

async function head(p:Pools,handle:string,kind:'guest'|'staff'='staff'){
  const result=kind==='guest'?await notices.readGuestNotices(p.runtime,handle,property,{}):
    await notices.readStaffNotices(p.runtime,handle,unit,{});
  assert.ok(result.kind==='snapshot');
  return notices.noticeBucket(result.cursor);
}
const scan=(p:Pools,...keys:string[])=>notices.changedNoticeBuckets(p.projector,property,keys);
const processOne=(p:Pools)=>notices.processServiceNotice(p.projector,property);


test('only a committed advance wakes the prior head, once per key but visible to independent readers',async()=>{
  await withDatabase(async p=>{
    const {manager,attendant,visit}=await hotel(p);
    const {guest,reference}=await visit();
    const g0=await head(p,guest,'guest'),m0=await head(p,manager.handle),a0=await head(p,attendant.handle);
    assert.deepEqual(await scan(p,g0,m0,a0),ready());
    const race=await Promise.all([processOne(p),processOne(p)]);
    assert.deepEqual(race.map(row=>row.kind).sort(),['idle','processed']);
    const g1=await head(p,guest,'guest'),m1=await head(p,manager.handle);
    assert.notEqual(m0,m1); assert.notEqual(g0,g1);
    assert.deepEqual(await Promise.all([scan(p,g1,g0,m0,m1,a0,g0),scan(p,a0,m0,g0)]),[ready(g0,m0),ready(m0,g0)]);
    for(const scope of [other,peer]) assert.deepEqual(await notices.changedNoticeBuckets(p.projector,scope,[m0,g0]),ready());
    const command={type:'assign',reference,operationId:randomUUID(),expectedVersion:1,
      targetId:attendant.id,targetRevision:1};
    assert.equal((await changeServiceTask(p.runtime,manager.handle,unit,command)).kind,'changed');
    assert.deepEqual(await scan(p,g1,m1,a0),ready());
    // Fail the projection late, after an earlier recipient in the same transaction.
    const late=[manager,attendant].sort((a,b)=>a.id.localeCompare(b.id)).at(-1);
    const blocked=late===manager?m1:a0;
    assert.match(blocked,/^[0-9a-f]{64}$/);
    await p.admin.query(`ALTER TABLE jiwar.service_notice_wakes ADD CONSTRAINT synthetic_late_failure
      CHECK (bucket<>decode('${blocked}','hex'))`);
    assert.deepEqual(await processOne(p),unavailable);
    assert.deepEqual(await scan(p,m1,g1,a0),ready());
    assert.equal(await head(p,manager.handle),m1);
    assert.equal(await head(p,attendant.handle),a0);
    await p.admin.query('ALTER TABLE jiwar.service_notice_wakes DROP CONSTRAINT synthetic_late_failure');
    assert.deepEqual(await processOne(p),{kind:'processed',materialized:2,suppressed:0});
    const q=await p.restart();
    const m2=await head(q,manager.handle),a1=await head(q,attendant.handle);
    assert.equal(await head(q,guest,'guest'),g1);
    assert.deepEqual(await scan(q,m2,m1,g1,a1,a0,m0,g0),ready(m1,a0,m0,g0));
    assert.deepEqual(await processOne(q),{kind:'idle'});
    const stats=await q.admin.query(`SELECT count(*)::int AS n,
      bool_and(octet_length(bucket)=32 AND expires_at BETWEEN now() AND now()+interval '5 minutes') AS fresh
      FROM jiwar.service_notice_wakes`);
    assert.deepEqual(stats.rows,[{n:4,fresh:true}]);
  });
});

test('departure rotates an unobserved origin, prior reset and nonzero head without waking a suppressed guest',async()=>{
  await withDatabase(async p=>{
    const {manager,attendant,visit}=await hotel(p);
    const m0=await head(p,manager.handle),a0=await head(p,attendant.handle);
    const first=await visit(),g0=await head(p,first.guest,'guest');
    assert.equal((await first.leave()).kind,'changed');
    const r0=await head(p,manager.handle);
    assert.notEqual(r0,m0);
    assert.deepEqual(await scan(p,g0,m0,r0,a0),ready(m0));
    assert.equal((await first.leave()).kind,'replayed');
    assert.deepEqual(await processOne(p),{kind:'processed',materialized:0,suppressed:2});
    assert.deepEqual(await scan(p,g0,m0,r0,a0),ready(m0));
    const second=await visit(),g1=await head(p,second.guest,'guest');
    assert.deepEqual(await processOne(p),{kind:'processed',materialized:2,suppressed:0});
    const m1=await head(p,manager.handle);
    assert.deepEqual(await scan(p,r0,g1,g0,m1,a0),ready(r0,g1));
    assert.equal((await second.leave()).kind,'changed');
    const r1=await head(p,manager.handle);
    assert.deepEqual(await scan(p,r0,m1,r1,a0),ready(r0,m1));
    const third=await visit();
    assert.equal((await third.leave()).kind,'changed');
    const r2=await head(p,manager.handle);
    assert.deepEqual(await scan(p,r1,r2,a0),ready(r1));
    assert.equal((await processOne(p)).kind,'processed');
    assert.deepEqual(await scan(p,r2,a0,g0),ready());
    assert.equal((await p.admin.query('SELECT count(*)::int n FROM jiwar.service_notice_wakes')).rows[0].n,5);
  });
});
