// Disposable lab only. Exercise current live guest and department authority.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { withDatabase } from './database.ts';
import { staff } from './office-lab.ts';
import { reception } from '../../modules/stays/index.ts';
import { issueGuestProof, activateGuest } from '../../modules/guest-access/index.ts';
import { submitGuestService, changeServiceTask, staffQueue } from '../../modules/service-requests/index.ts';
import { processServiceNotice, readStaffNotices, readGuestNotices } from '../../modules/notifications/index.ts';
import type { NoticeReadV1 } from '../../packages/contracts/src/notifications.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog, guestCatalog } from '../../modules/services/index.ts';

type Pools = { admin: Pool; runtime: Pool; issuer: Pool; projector: Pool };
const property = { organizationId: 'sea', propertyId: 'resort' };
const unit = { ...property, departmentId: 'housekeeping' };
const neutral = { kind: 'denied' };
const title = { ar: 'مناشف', en: 'Towels' };
const note = 'منشفتان · Two towels';
const start = Date.now() - 3600000;
const end = start + 7200000;

async function publish(p: Pools, operator: string, hotel = property) {
  const profile = {title:{ar:'الواحة',en:'Oasis'},help:{ar:'الاستقبال',en:'Front desk'},
    policy:{ar:'تواصل مع الاستقبال',en:'Ask reception'},defaultLocale:'ar',currency:'JOD',
    color:'#193725',extension:'11',opens:0,closes:1440};
  const page=await changeProperty(p.runtime,operator,hotel,{kind:'publish',expectedRevision:0,profile});
  assert.ok(page.kind==='granted'&&page.value.kind==='published');
  const job=await nextPropertyRefresh(p.projector,hotel);
  assert.ok(job);
  assert.equal(await projectProperty(p.projector,hotel,job),'applied');
  const item={serviceId:'towels',title,description:{ar:'مناشف نظيفة',en:'Clean towels'},opens:0,closes:1440,
    availability:'listed',unitPriceMinor:125,currency:'JOD',maxQuantity:3};
  const published=await officeCatalog(p.runtime,operator,hotel,{kind:'publish',expectedRevision:0,item});
  assert.equal(published.kind,'published');
}

async function labRequest(p: Pools, handle: string, hotel = property) {
  const view=await guestCatalog(p.runtime,handle,hotel,{kind:'read'});
  assert.ok(view.kind==='catalog'&&view.items[0]?.status==='open');
  const draft={version:1,operationKey:randomUUID(),draftId:randomUUID(),draftRevision:1,
    serviceId:'towels',reviewRevision:view.items[0].reviewRevision,quantity:2,note};
  const submitted=await submitGuestService(p.runtime,handle,hotel,draft);
  assert.ok(submitted.kind==='created');
  assert.deepEqual(await submitGuestService(p.runtime,handle,hotel,draft),{kind:'replayed',receipt:submitted.receipt});
  return submitted.receipt.reference;
}

async function seed(p: Pools) {
  await p.admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('river');
    INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman'),('river','resort','Asia/Amman'),('sea','garden','UTC')`);
  const employee = async (department: string, assign = false, accept = false, fulfill = false) => {
    const s = await staff(p.admin, p.issuer);
    if(department!=='reception') await p.admin.query(
      "UPDATE jiwar.staff_grants SET can_manage_property=false WHERE subject_id=$1 AND department_id='office'",[s.id]);
    await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_stays)
      VALUES ('sea','resort',$1,$2,1,true,$3,$4,$3,$4,$5,$6,$7,$8)`,
    [department,s.id,start,end,assign,accept,fulfill,department === 'reception']);
    const handle = s.cookie.slice(s.cookie.indexOf('=')+1);
    return {id:s.id,handle};
  };
  const desk = await employee('reception');
  const manager = await employee('housekeeping',true,true);
  const managerB = await employee('housekeeping',true,true);
  const a = await employee('housekeeping',false,false,true);
  const b = await employee('housekeeping',false,false,true);
  const off = await employee('housekeeping',false,false,true);
  await p.admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=shift_from_ms+1
    WHERE department_id='housekeeping' AND subject_id=$1`,[off.id]);
  const other = await employee('maintenance',true,true,true);
  const front = (command:unknown) => reception(p.runtime, desk.handle, property, command);
  const room = async (label:string) => {
    const v = await front({kind:'read',label}); assert.ok(v.kind==='room'); return v.room;
  };
  for (const label of ['101','102']) assert.equal((await front({kind:'register',label,operationId:randomUUID()})).kind,'changed');
  const vacant=await room('101');
  assert.equal((await front({kind:'arrive', operationId:randomUUID(),roomId:vacant.roomId,
    expectedRevision:vacant.revision,startsAt:null,endsAt:end})).kind,'changed');
  const guest = async (label='101') => {
    const current = await room(label);
    assert.ok(current.stay);
    const issued = await issueGuestProof(p.runtime,desk.handle,property,{
      attemptId:randomUUID(),stayId:current.stay.stayId,expectedRevision:current.stay.revision
    },()=>true);
    assert.ok(issued.kind==='issued');
    const result = await activateGuest(p.issuer,property,{locator:current.locator,proof:issued.proof});
    assert.ok(result.kind==='activated'); return result.handle;
  };
  const handle=await guest(), companion=await guest();
  await publish(p,desk.handle);
  const submit = () => labRequest(p,handle);
  const reference = await submit();
  return {manager,managerB,a,b,off,other,desk,front,room,guest,handle,companion,reference,submit};
}

const op=(reference:string,expectedVersion:number,type:string)=>({reference,expectedVersion,operationId:randomUUID(),type});
const assign=(ref:string,v:number,id:string)=>({...op(ref,v,'assign'),targetId:id,targetRevision:1});
const done=(ref:string,v:number)=>({...op(ref,v,'complete'),delivered:true});

async function dropNextReply(pool: Pool) {
  const client=await pool.connect();
  const query=client.query.bind(client);
  let commits=0;
  client.query=new Proxy(client.query,{
    apply(target,self,args){
      if(args[0]!=='COMMIT')return Reflect.apply(target,self,args);
      commits++;
      return query('COMMIT').then(()=>{throw Object.assign(new Error('lost response'),{code:'EPIPE'});});
    }
  });
  client.release();
  return ()=>commits;
}

const project = (p:Pools) => processServiceNotice(p.projector,property);
const staffRead = (p:Pools,handle:string,cursor?:string) =>
  readStaffNotices(p.runtime, handle, unit, cursor ? {cursor} : {});
const guestRead = (p:Pools,handle:string,cursor?:string) =>
  readGuestNotices(p.runtime, handle, property, cursor ? {cursor} : {});
async function position(result:Promise<NoticeReadV1>,kind:'current'|'snapshot'|'invalidate') {
  const row=await result;
  assert.ok('cursor' in row);
  assert.equal(row.kind,kind);
  assert.deepEqual(Object.keys(row).sort(),['cursor','kind']);
  assert.match(row.cursor,/^[a-f0-9-]{36}$/);
  return row.cursor;
}

test('only authorized generic changes: competition, hidden assignment, contiguous recipient order',async()=>{
  await withDatabase(async p=>{
    const {manager,a,b,off,other,companion,handle,reference}=await seed(p);
    const change=async(who:string,action:unknown)=>
      assert.equal((await changeServiceTask(p.runtime,who,unit,action)).kind,'changed');
    const g0=await position(guestRead(p,handle),'snapshot');
    const m0=await position(staffRead(p,manager.handle),'snapshot');
    const a0=await position(staffRead(p,a.handle),'snapshot');
    const b0=await position(staffRead(p,b.handle),'snapshot');
    const c0=await position(guestRead(p,companion),'snapshot');
    assert.deepEqual(await staffRead(p,off.handle),neutral);
    assert.deepEqual(await staffRead(p,other.handle),neutral);
    assert.equal((await staffRead(p,handle)).kind,'signed_out');
    assert.equal((await guestRead(p,manager.handle)).kind,'signed_out');
    assert.equal((await readGuestNotices(p.runtime,handle,property,{reference})).kind,'invalid');
    assert.equal((await readStaffNotices(p.runtime,manager.handle,unit,{cursor:g0,subjectId:a.id})).kind,'invalid');
    assert.equal((await processServiceNotice(p.runtime,property)).kind,'unavailable');
    assert.equal((await processServiceNotice(p.projector,{...property,organizationId:'river'})).kind,'idle');
    const race=await Promise.all([project(p),project(p)]);
    assert.deepEqual(race.map(x=>x.kind).sort(),['idle','processed']);
    assert.deepEqual(race.find(x=>x.kind==='processed'),{kind:'processed',materialized:3,suppressed:0});
    assert.equal(await position(staffRead(p,a.handle,a0),'current'),a0);
    const m1=await position(staffRead(p,manager.handle,m0),'invalidate');
    const g1=await position(guestRead(p,handle,g0),'invalidate');
    assert.notEqual(m1,g1);
    assert.equal(await position(guestRead(p,handle,g0),'invalidate'),g1);
    assert.equal(await position(guestRead(p,handle,m1),'snapshot'),g1);
    assert.equal(await position(guestRead(p,handle,randomUUID()),'snapshot'),g1);
    await change(manager.handle,assign(reference,1,a.id));
    assert.deepEqual(await project(p),{kind:'processed',materialized:3,suppressed:0});
    const a1=await position(staffRead(p,a.handle,a0),'invalidate');
    assert.equal(await position(guestRead(p,handle,g1),'current'),g1);
    await change(manager.handle,op(reference,2,'accept'));
    await change(a.handle,op(reference,3,'start'));
    await change(a.handle,done(reference,4));
    for(let i=0;i<3;i++) assert.deepEqual(await project(p),{kind:'processed',materialized:4,suppressed:0});
    assert.deepEqual(await project(p),{kind:'idle'});
    assert.equal(await position(guestRead(p,companion,c0),'current'),c0);
    assert.equal(await position(staffRead(p,b.handle,b0),'current'),b0);
    const g2=await position(guestRead(p,handle,g1),'invalidate');
    const a2=await position(staffRead(p,a.handle,a1),'invalidate');
    const row=await p.admin.query(`SELECT count(*)::int AS n,min(position) AS lo,max(position) AS hi,
      count(DISTINCT cursor_token)::int AS tokens FROM jiwar.service_notice_effects
      WHERE decision='materialized' GROUP BY subject_id ORDER BY 1`);
    assert.deepEqual(row.rows.map(x=>x.n),[4,4,5,5]);
    assert.ok(row.rows.every(x=>x.lo==='1'&&Number(x.hi)===x.n&&x.n===x.tokens));
    const db=await p.restart();
    assert.deepEqual(await project(db),{kind:'idle'});
    assert.equal(await position(guestRead(db,handle,g2),'current'),g2);
    assert.equal(await position(staffRead(db,a.handle,a2),'current'),a2);
    assert.equal(await position(staffRead(db,manager.handle,m1),'invalidate'),
      await position(staffRead(db,manager.handle),'snapshot'));
  });
});

test('approval and replay require an unchanged staff duty and the original occupancy',async()=>{
  await withDatabase(async p=>{
    const {manager,managerB,handle,front,room,submit}=await seed(p);
    const m0=await position(staffRead(p,manager.handle),'snapshot');
    const other=await position(staffRead(p,managerB.handle),'snapshot');
    const g0=await position(guestRead(p,handle),'snapshot');
    const revise=async (active:boolean)=>p.admin.query(`UPDATE jiwar.staff_grants
      SET revision=revision+1,active=$2 WHERE subject_id=$1 AND department_id='housekeeping'`,[manager.id,active]);
    await revise(false);
    assert.deepEqual(await staffRead(p,manager.handle,m0),neutral);
    await revise(true);
    assert.deepEqual(await project(p),{kind:'processed',materialized:2,suppressed:1});
    assert.notEqual(await position(staffRead(p,manager.handle,m0),'snapshot'),m0);
    const cursor=await position(staffRead(p,managerB.handle,other),'invalidate');
    await submit();
    const r=await room('101'); assert.ok(r.stay);
    assert.equal((await front({kind:'close',operationId:randomUUID(),roomId:r.roomId,
      expectedRevision:r.revision,stayId:r.stay.stayId,expectedStayRevision:r.stay.revision})).kind,'changed');
    assert.deepEqual(await project(p),{kind:'processed',materialized:0,suppressed:3});
    assert.deepEqual(await guestRead(p,handle,g0),{kind:'signed_out'});
    await position(staffRead(p,managerB.handle,other),'snapshot');
    const boundary=await position(staffRead(p,managerB.handle,cursor),'snapshot');
    assert.notEqual(boundary,cursor);
    assert.equal(await position(staffRead(p,managerB.handle,boundary),'current'),boundary);
  });
});

test('rolled-back effects remain eligible; a committed effect with lost ACK is not repeated',async()=>{
  await withDatabase(async p=>{
    const {handle}=await seed(p);
    const initial=await position(guestRead(p,handle),'snapshot');
    await p.admin.query("ALTER TABLE jiwar.service_notice_effects ADD CONSTRAINT fixture CHECK (decision<>'materialized')");
    assert.deepEqual(await project(p),{kind:'unavailable'});
    assert.equal(await position(guestRead(p,handle,initial),'current'),initial);
    await p.admin.query('ALTER TABLE jiwar.service_notice_effects DROP CONSTRAINT fixture');
    const drops=await dropNextReply(p.projector);
    assert.deepEqual(await project(p),{kind:'unknown'});
    assert.equal(drops(),1);
    const resumed=await p.restart();
    assert.deepEqual(await project(resumed),{kind:'idle'});
    const end=await position(guestRead(resumed,handle,initial),'invalidate');
    assert.equal(await position(guestRead(resumed,handle,end),'current'),end);
    assert.equal((await resumed.admin.query("SELECT * FROM jiwar.service_notice_effects WHERE decision='materialized'")).rowCount,3);
  },{max:1});
});

test('later request can commit first, not a later version of a locked request; assignment handoff resets only the prior attendant',async()=>{
  await withDatabase(async p=>{
    const {manager,a,b,handle,reference,submit}=await seed(p);
    const change=async(action:unknown)=>{
      const response=await changeServiceTask(p.runtime,manager.handle,unit,action);
      assert.equal(response.kind,'changed');
    };
    await change(assign(reference,1,a.id));
    const second=await submit();
    const g0=await position(guestRead(p,handle),'snapshot');
    const a0=await position(staffRead(p,a.handle),'snapshot');
    const b0=await position(staffRead(p,b.handle),'snapshot');
    const holder=await p.admin.connect();
    let g1:string;
    try {
      await holder.query('BEGIN');
      assert.equal((await holder.query(
        'SELECT 1 FROM jiwar.service_notice_jobs WHERE reference=$1 AND version=1 FOR UPDATE',[reference])).rowCount,1);
      assert.deepEqual(await project(p),{kind:'processed',materialized:3,suppressed:0});
      assert.deepEqual(await project(p),{kind:'idle'});
      assert.equal((await holder.query(
        "SELECT reference FROM jiwar.service_notice_jobs WHERE phase='processed'")).rows[0].reference,second);
      g1=await position(guestRead(p,handle,g0),'invalidate');
      assert.equal(await position(staffRead(p,a.handle,a0),'current'),a0);
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
    assert.deepEqual(await project(p),{kind:'processed',materialized:3,suppressed:0});
    const g2=await position(guestRead(p,handle,g1),'invalidate');
    assert.notEqual(g2,g1);
    assert.deepEqual(await project(p),{kind:'processed',materialized:3,suppressed:0});
    const a1=await position(staffRead(p,a.handle,a0),'invalidate');
    await change({...assign(reference,2,b.id),reason:'coverage'});
    // The old recipient must not be refreshed for the old assignment,
    // even before a cleanup effect has been projected.
    assert.equal(await position(staffRead(p,a.handle,a0),'snapshot'),a1);
    assert.deepEqual(await project(p),{kind:'processed',materialized:3,suppressed:1});
    assert.notEqual(await position(staffRead(p,a.handle,a1),'snapshot'),a1);
    await position(staffRead(p,b.handle,b0),'invalidate');
    assert.equal(await position(guestRead(p,handle,g2),'current'),g2);
    const records=await p.admin.query(`SELECT reference FROM jiwar.service_notice_effects
      WHERE topic='guest' ORDER BY position`);
    assert.deepEqual(records.rows.map(row=>row.reference),[second,reference]);
    assert.equal((await p.admin.query(
      "SELECT 1 FROM jiwar.service_notice_effects WHERE decision='reset'")).rowCount,1);
  });
});

test('decision clock follows every recipient stream lock; no stale delivery after a shift deadline',async()=>{
  await withDatabase(async p=>{
    const {manager,managerB,submit}=await seed(p);
    assert.equal((await project(p)).kind,'processed');
    const reference=await submit();
    const [first,later]=manager.id<managerB.id?[manager,managerB] as const:[managerB,manager] as const;
    const holder=await p.admin.connect();
    try {
      await holder.query('BEGIN');
      assert.equal((await holder.query(
        'SELECT 1 FROM jiwar.service_notice_streams WHERE subject_id=$1 FOR UPDATE',[later.id])).rowCount,1);
      await p.admin.query(`UPDATE jiwar.staff_grants
        SET shift_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+450
        WHERE subject_id=$1 AND department_id='housekeeping'`,[first.id]);
      const pending=project(p);
      const limit=Date.now()+700;
      while (!(await holder.query(`SELECT 1 FROM pg_stat_activity
        WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))`)).rowCount) {
        assert.ok(Date.now()<limit,'the projector must actually wait on the final stream');
        await holder.query('SELECT pg_sleep(0.005)');
      }
      await holder.query('SELECT pg_sleep(0.5)');
      await holder.query('COMMIT');
      assert.deepEqual(await pending,{kind:'processed',materialized:2,suppressed:1});
      assert.deepEqual(await staffRead(p,first.handle),neutral);
      const effects=await p.admin.query(`SELECT decision,position,decided_at_ms FROM jiwar.service_notice_effects
        WHERE reference=$1 ORDER BY subject_id`,[reference]);
      assert.equal(new Set(effects.rows.map(r=>r.decided_at_ms)).size,1);
      assert.equal(effects.rows.filter(r=>r.decision==='revoked' && r.position===null).length,1);
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
  });
});

test('a dual-hotel dispatcher cannot use the matching room or cursor to cross organizations',async()=>{
  await withDatabase(async p=>{
    const {desk,manager,a,handle,reference}=await seed(p);
    const hotel={organizationId:'river',propertyId:'resort'};
    const team={...hotel,departmentId:unit.departmentId};
    // A staff account may be independently authorized in both hotels.
    await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_property,can_manage_stays)
      SELECT 'river',property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_property,can_manage_stays
      FROM jiwar.staff_grants WHERE org_id='sea' AND subject_id=ANY($1::uuid[])`,[[desk.id,manager.id,a.id]]);
    const front=(raw:unknown)=>reception(p.runtime,desk.handle,hotel,raw);
    assert.equal((await front({kind:'register',operationId:randomUUID(),label:'101'})).kind,'changed');
    const empty=await front({kind:'read',label:'101'});assert.ok(empty.kind==='room');
    assert.equal((await front({kind:'arrive',operationId:randomUUID(),roomId:empty.room.roomId,
      expectedRevision:empty.room.revision,startsAt:null,endsAt:end})).kind,'changed');
    const occupied=await front({kind:'read',label:'101'});assert.ok(occupied.kind==='room'&&occupied.room.stay);
    const grant=await issueGuestProof(p.runtime,desk.handle,hotel,{
      stayId:occupied.room.stay.stayId,attemptId:randomUUID(),expectedRevision:occupied.room.stay.revision
    },()=>true);
    assert.ok(grant.kind==='issued');
    const visitor=await activateGuest(p.issuer,hotel,{proof:grant.proof,locator:occupied.room.locator});
    assert.ok(visitor.kind==='activated');
    await publish(p,desk.handle,hotel);
    const second=await labRequest(p,visitor.handle,hotel);
    assert.notEqual(second,reference);
    const otherStaff=(cursor?:string)=>readStaffNotices(p.runtime,manager.handle,team,cursor?{cursor}:{});
    const otherGuest=(cursor?:string)=>readGuestNotices(p.runtime,visitor.handle,hotel,cursor?{cursor}:{});
    const m=await position(staffRead(p,manager.handle),'snapshot');
    const g=await position(guestRead(p,handle),'snapshot');
    const n=await position(otherStaff(),'snapshot');
    const h=await position(otherGuest(),'snapshot');
    assert.equal(new Set([m,g,n,h]).size,4);
    assert.deepEqual(await guestRead(p,visitor.handle,h),{kind:'signed_out'});
    assert.deepEqual(await readGuestNotices(p.runtime,handle,hotel,{cursor:g}),{kind:'signed_out'});
    assert.deepEqual(await project(p),{kind:'processed',materialized:3,suppressed:0});
    assert.equal(await position(otherStaff(n),'current'),n);
    assert.equal(await position(otherGuest(h),'current'),h);
    const m1=await position(staffRead(p,manager.handle,m),'invalidate');
    const g1=await position(guestRead(p,handle,g),'invalidate');
    assert.equal(await position(otherStaff(m1),'snapshot'),n);
    assert.equal(await position(otherGuest(g1),'snapshot'),h);
    assert.deepEqual(await processServiceNotice(p.projector,hotel),{kind:'processed',materialized:2,suppressed:0});
    const n1=await position(otherStaff(n),'invalidate');
    const h1=await position(otherGuest(h),'invalidate');
    assert.equal(await position(staffRead(p,manager.handle,n1),'snapshot'),m1);
    assert.equal(await position(guestRead(p,handle,h1),'snapshot'),g1);
    const changed=await changeServiceTask(p.runtime,manager.handle,team,assign(second,1,a.id));
    assert.equal(changed.kind,'changed');
    await p.admin.query("UPDATE jiwar.subjects SET active=false WHERE subject_id=$1",[manager.id]);
    await p.admin.query("UPDATE jiwar.subjects SET active=true WHERE subject_id=$1",[manager.id]);
    assert.deepEqual(await processServiceNotice(p.projector,hotel),{kind:'processed',materialized:1,suppressed:1});
    assert.deepEqual(await otherStaff(n1),{kind:'signed_out'});
    assert.equal(await position(otherGuest(h1),'current'),h1);
    assert.equal((await p.admin.query(`SELECT 1 FROM jiwar.service_notice_effects
      WHERE org_id='river' AND subject_id=$1 AND decision='revoked' AND position IS NULL`,[manager.id])).rowCount,1);
  });
});

test('bounded cursors, two projectors, and a missing source use snapshots without producing ghost effects',async()=>{
  await withDatabase(async p=>{
    const {handle,submit}=await seed(p);
    const origin=await position(guestRead(p,handle),'snapshot');
    assert.equal((await project(p)).kind,'processed');
    const first=await position(guestRead(p,handle,origin),'invalidate');
    for(let i=0;i<128;i++) await submit();
    let processed=0;
    const consume=async()=>{
      for(let i=0;i<=128;i++){
        const outcome=await project(p);
        if(outcome.kind==='idle')return;
        assert.deepEqual(outcome,{kind:'processed',materialized:3,suppressed:0});
        processed++;
      }
      assert.fail('bounded drain exceeded');
    };
    await Promise.all([consume(),consume()]);
    assert.equal(processed,128);
    const high=await position(guestRead(p,handle,origin),'snapshot');
    assert.equal(await position(guestRead(p,handle,first),'invalidate'),high);
    assert.equal(await position(guestRead(p,handle,high),'current'),high);
    const totals=await p.admin.query(`SELECT count(*)::int AS n,max(position),count(DISTINCT position)::int AS positions
      FROM jiwar.service_notice_effects GROUP BY subject_id`);
    assert.equal(totals.rowCount,3);
    assert.ok(totals.rows.every(r=>r.n===129&&r.max==='129'&&r.positions===129));
    const missing=await submit();
    // Disposable damaged-source fixture only. The server may neither
    // infer a recipient nor produce a new position for the missing pair.
    assert.equal((await p.admin.query(`DELETE FROM jiwar.service_outbox
      WHERE event_id=(SELECT event_id FROM jiwar.service_history WHERE reference=$1)`,[missing])).rowCount,1);
    assert.deepEqual(await project(p),{kind:'processed',materialized:0,suppressed:3});
    assert.equal((await p.admin.query(`SELECT 1 FROM jiwar.service_notice_effects
      WHERE decision='review' AND position IS NULL AND cursor_token IS NULL`)).rowCount,3);
    assert.equal(await position(guestRead(p,handle,high),'current'),high);
    assert.equal((await project(p)).kind,'idle');
  });
});

for (const departure of ['close','transfer'] as const) {
  test(departure + ': clear already-visible and unprojected staff views, never unrelated scopes',async()=>{
    await withDatabase(async p=>{
      const {manager,managerB,a,b,off,front,room,guest,handle,reference}=await seed(p);
      const change=assign(reference,1,a.id);
      assert.equal((await changeServiceTask(p.runtime,manager.handle,unit,change)).kind,'changed');
      for (let i=0;i<2;i++) assert.equal((await project(p)).kind,'processed');
      // A new duty holder saw a snapshot, but was not a past recipient.
      await p.admin.query(`UPDATE jiwar.staff_grants SET revision=revision+1,can_assign=true,shift_until_ms=valid_until_ms
        WHERE subject_id=$1 AND department_id='housekeeping'`,[off.id]);
      await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign)
        SELECT x.org_id,'resort',x.dept,$1,1,true,$2,$3,$2,$3,true FROM
        (VALUES ('sea','maintenance'),('river','housekeeping')) AS x(org_id,dept)`,[manager.id,start,end]);
      const contexts=[{...unit,departmentId:'maintenance'},{...unit,organizationId:'river'}];
      const unrelated=await Promise.all(contexts.map(async scope=>({
        scope,cursor:await position(readStaffNotices(p.runtime,manager.handle,scope,{}),'snapshot')
      })));
      const blank=await position(staffRead(p,b.handle),'snapshot');
      const observers=await Promise.all([manager,a,off].map(async actor=>{
        const page=await staffQueue(p.runtime,actor.handle,unit,{reference});
        assert.ok(page.kind==='queue'&&page.items[0]?.kind==='task'&&page.items[0].note===note);
        return {actor,cursor:await position(staffRead(p,actor.handle),'snapshot')};
      }));
      assert.equal((await p.admin.query('SELECT 1 FROM jiwar.service_notice_streams WHERE subject_id=$1',[off.id])).rowCount,0);
      const old=await room('101');
      assert.equal((await front({kind:'rotate',operationId:randomUUID(),roomId:old.roomId,
        expectedRevision:old.revision})).kind,'changed');
      for (const {actor,cursor} of observers) assert.equal(await position(staffRead(p,actor.handle,cursor),'current'),cursor);
      const withdrawn=await position(staffRead(p,managerB.handle),'snapshot');
      await p.admin.query("UPDATE jiwar.staff_grants SET active=false,revision=revision+1 WHERE subject_id=$1",[managerB.id]);
      const source=await room('101'),target=await room('102'); assert.ok(source.stay);
      const operation={kind:departure,operationId:randomUUID(),roomId:source.roomId,expectedRevision:source.revision,
        stayId:source.stay.stayId,expectedStayRevision:source.stay.revision,
        ...(departure==='transfer'?{destinationId:target.roomId,destinationRevision:target.revision}:{})};
      const holder=await p.admin.connect();
      try {
        await holder.query('BEGIN');
        assert.equal((await holder.query(
          'SELECT 1 FROM jiwar.stays WHERE stay_id=$1 FOR SHARE',[source.stay.stayId])).rowCount,1);
        const pending=front(operation);
        const limit=Date.now()+650;
        while(!(await holder.query('SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))')).rowCount){
          assert.ok(Date.now()<limit,'observed live departure lock');
          await holder.query('SELECT pg_sleep(0.005)');
        }
        // Until the actual commit no notification has been made.
        const first=observers[0]; assert.ok(first);
        assert.equal(await position(staffRead(p,manager.handle,first.cursor),'current'),first.cursor);
        await holder.query('COMMIT');
        assert.equal((await pending).kind,'changed');
      } finally {
        await holder.query('ROLLBACK');
        holder.release();
      }
      const latest=await Promise.all(observers.map(async ({actor,cursor})=>{
        const reset=await position(staffRead(p,actor.handle,cursor),'snapshot');
        assert.notEqual(reset,cursor);
        const page=await staffQueue(p.runtime,actor.handle,unit,{reference});
        assert.ok(page.kind==='queue'&&page.items[0]?.kind==='review_required');
        assert.deepEqual(Object.keys(page.items[0]).sort(),['createdAt','kind','reference','status','version']);
        return reset;
      }));
      assert.equal(new Set(latest).size,3);
      assert.equal((await front(operation)).kind,'replayed');
      for (const [i,{actor}] of observers.entries())
        assert.equal(await position(staffRead(p,actor.handle,latest[i]),'current'),latest[i]);
      assert.deepEqual(await staffRead(p,managerB.handle,withdrawn),neutral);
      assert.deepEqual(await guestRead(p,handle),{kind:'signed_out'});
      for (const {scope,cursor} of unrelated)
        assert.equal(await position(readStaffNotices(p.runtime,manager.handle,scope,{cursor}),'current'),cursor);
      assert.equal(await position(staffRead(p,b.handle,blank),'current'),blank);
      assert.equal((await project(p)).kind,'idle');
      const {rows:[totals]}=await p.admin.query(`SELECT
        (SELECT count(*)::int FROM jiwar.service_task_events) AS steps,
        (SELECT count(*)::int FROM jiwar.service_notice_jobs) AS jobs,
        (SELECT count(*)::int FROM jiwar.service_notice_effects) AS effects,
        (SELECT count(*)::int FROM jiwar.service_notice_streams WHERE reset_event=$1) AS cleared`,[operation.operationId]);
      assert.deepEqual(totals,{steps:1,jobs:2,effects:6,cleared:3});
      if(departure==='transfer'){
        const next=await guest('102');
        await labRequest(p,next);
        assert.equal((await project(p)).kind,'processed');
        const newest=await position(staffRead(p,manager.handle,latest[0]),'invalidate');
        assert.equal(await position(staffRead(p,manager.handle,observers[0]?.cursor),'snapshot'),newest);
        assert.equal(await position(staffRead(p,a.handle,latest[1]),'current'),latest[1]);
      }
    });
  });
}
