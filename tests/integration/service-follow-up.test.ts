// Isolated synthetic deadlines and explicit appointments. No hotel policy or external channel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { withDatabase } from './database.ts';
import { once } from 'node:events';
import { createServer, request } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import type { FollowUpResultV1 } from '../../packages/contracts/src/follow-up.ts';
import { createOfficeApi, staffCookie } from '../../apps/api/office.ts';
import { startFollowUpChecks } from '../../apps/api/follow-up-checks.ts';
import { staff, certificate } from './office-lab.ts';
import { seedTowels } from '../office/towel-lab.ts';
import { activateGuest } from '../../modules/guest-access/index.ts';
import { guestCatalog } from '../../modules/services/index.ts';
import { changeServiceTask, submitGuestService } from '../../modules/service-requests/index.ts';
import { processServiceFollowUp, serviceFollowUp } from '../../modules/notifications/index.ts';

type Pools = { admin: Pool; runtime: Pool; issuer: Pool; projector: Pool };
const property = { organizationId: 'sea', propertyId: 'resort' };
const unit = { ...property, departmentId: 'housekeeping' };
const handle = (s: {cookie: string}) => s.cookie.split('=')[1]!;
const list = { kind: 'list' };
const stamp = 'floor(extract(epoch FROM clock_timestamp())*1000)::bigint';
const tick = (p: Pools) => processServiceFollowUp(p.projector, property);
const follow = (p: Pools, employee: string, command: unknown = list) =>
  serviceFollowUp(p.runtime, employee, unit, command);

async function appoint(p: Pools, mfa = true, org = 'sea') {
  const s = await staff(p.admin, p.issuer, mfa, org);
  await p.admin.query(`INSERT INTO jiwar.staff_grants (org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms)
    VALUES ($1,'resort','housekeeping',$2,1,true,0,9999999999999,0,9999999999999)`, [org, s.id]);
  await p.admin.query(`INSERT INTO jiwar.service_supervisors VALUES
    ($1,'resort','housekeeping',$2,1,1,1,true,0,9999999999999)`, [org, s.id]);
  return { id: s.id, handle: handle(s) };
}

async function enable(p: Pools, intervals = [1, 3600000, 7200000], org = 'sea') {
  await p.admin.query(`INSERT INTO jiwar.service_follow_up_policies
    (org_id,property_id,department_id,service_id,revision,active,valid_from_ms,valid_until_ms,
     accept_ms,follow_ms,intervene_ms)
    VALUES ($1,'resort','housekeeping','towels',1,true,0,9999999999999,$2,$3,$4)`, [org, ...intervals]);
}

async function hotel(p: Pools, org: 'sea' | 'river' = 'sea') {
  const seed = await seedTowels(p, org);
  const activated = await activateGuest(p.issuer, seed.property, { locator: seed.rooms[0].locator, proof: seed.proof.proof });
  assert.ok(activated.kind === 'activated');
  const guest = activated.handle;
  const submit = async () => {
    const view = await guestCatalog(p.runtime, guest, seed.property, {kind:'read'});
    assert.ok(view.kind === 'catalog' && view.items[0]?.status === 'open');
    const command = {version: 1, operationKey: randomUUID(), draftId: randomUUID(), draftRevision: 1,
      serviceId: 'towels', reviewRevision: view.items[0].reviewRevision, quantity: 2, note: 'private synthetic note'};
    const result = await submitGuestService(p.runtime, guest, seed.property, command);
    assert.ok(result.kind === 'created');
    assert.equal((await submitGuestService(p.runtime, guest, seed.property, command)).kind, 'replayed');
    return result.receipt.reference;
  };
  return { ...seed, guest, submit };
}

async function counts(p: Pools) {
  const tables = ['service_follow_up_jobs','service_follow_up_recipients','service_follow_up_acknowledgments',
    'service_task_events','service_task_outbox','service_notice_jobs'];
  return Promise.all(tables.map(async table =>
    (await p.admin.query('SELECT count(*)::int AS n FROM jiwar.' + table)).rows[0].n));
}

test('default off, no backfill, no implied supervisor rights or queue side effects', async () => {
  await withDatabase(async p => {
    const { dispatcher, desk, guest, submit } = await hotel(p);
    const lead = await appoint(p);
    assert.deepEqual(await follow(p, lead.handle), {kind:'disabled'});
    await submit();
    await enable(p);
    assert.deepEqual(await tick(p), {kind:'idle'});
    assert.deepEqual(await counts(p), [0,0,0,0,0,1]);
    const weak = await appoint(p, false);
    const reference = await submit();
    assert.deepEqual(await counts(p), [3,0,0,0,0,2]);
    for (const caller of [dispatcher, desk]) assert.deepEqual(await follow(p, handle(caller)), {kind:'denied'});
    assert.deepEqual(await follow(p, weak.handle), {kind:'step_up'});
    assert.deepEqual(await follow(p, guest), {kind:'signed_out'});
    assert.deepEqual(await processServiceFollowUp(p.runtime, property), {kind:'unavailable'});
    const race = await Promise.all([tick(p), tick(p)]);
    assert.deepEqual(race.map(r => r.kind).sort(), ['idle','processed']);
    assert.deepEqual(await counts(p), [3,2,0,0,0,2]);
    const view = await follow(p, lead.handle);
    assert.ok(view.kind === 'alerts' && !view.more && view.items.length === 1);
    const item = view.items[0]!;
    assert.ok(item.dueAt <= view.asOf && view.validUntil > view.asOf && view.validUntil <= view.asOf + 30000);
    assert.deepEqual(item, { alertId:item.alertId, reference, department:'housekeeping',
      reason:'acceptance_due', dueAt:item.dueAt });
    const operationId = randomUUID();
    const key = { alertId:item.alertId, operationId };
    const receipt = {kind:'receipt', ...key};
    const ack = {kind:'acknowledge', ...key};
    assert.deepEqual(await follow(p, lead.handle, receipt), {kind:'not_recorded'});
    const acks = await Promise.all([follow(p, lead.handle, ack), follow(p, lead.handle, ack)]);
    assert.equal(acks[0]?.kind, 'acknowledged');
    assert.deepEqual(acks[0], acks[1]);
    const fresh = await p.restart();
    assert.deepEqual(await follow(fresh, lead.handle, receipt), acks[0]);
    assert.deepEqual(await follow(fresh, lead.handle, {...ack, operationId: randomUUID()}), {kind:'stale'});
    const read = await follow(fresh,lead.handle);
    assert.ok(read.kind === 'alerts' && !read.items.length);
    assert.deepEqual(await counts(fresh), [3,2,1,0,0,2]);
  });
});

async function waitDue(p: Pools, reason: string, reference: string) {
  const { rows } = await p.admin.query(`
    SELECT due_at_ms-${stamp} AS remaining FROM jiwar.service_follow_up_jobs
    WHERE reference=$1 AND reason=$2`, [reference, reason]);
  const ms = Number(rows[0].remaining);
  assert.ok(ms < 4000);
  if (ms > 0) await new Promise(r => setTimeout(r, ms + 5));
}

test('acceptance removes its own reminder; later reminders never change the task', async () => {
  await withDatabase(async p => {
    const {dispatcher, carrier, submit} = await hotel(p);
    const lead = await appoint(p);
    await enable(p, [350, 650, 1050]);
    const reference = await submit();
    const task = async (actor: string, expectedVersion: number, fields: object) => {
      const result = await changeServiceTask(p.runtime, actor, unit,
        { operationId:randomUUID(), reference, expectedVersion, ...fields });
      assert.equal(result.kind,'changed');
    };
    assert.deepEqual(await tick(p), {kind:'idle'});
    await task(handle(dispatcher),1,{type:'assign',targetId:carrier.id,targetRevision:1});
    await waitDue(p,'acceptance_due',reference);
    assert.deepEqual(await tick(p),{kind:'processed',decision:'issued',recipients:1});
    const one = await follow(p,lead.handle);
    assert.ok(one.kind === 'alerts' && one.items[0]?.reason==='acceptance_due');
    const cmd = {kind:'acknowledge',alertId:one.items[0].alertId,operationId:randomUUID()};
    await task(handle(dispatcher),2,{type:'accept'});
    assert.equal((await follow(p,lead.handle,cmd)).kind,'stale');
    await waitDue(p,'follow_up_due',reference);
    assert.deepEqual(await tick(p),{kind:'processed',decision:'issued',recipients:1});
    const two = await follow(p,lead.handle);
    assert.ok(two.kind==='alerts' && two.items.length === 1 && two.items[0]?.reason === 'follow_up_due');
    await task(handle(carrier),3,{type:'start'});
    await waitDue(p,'intervention',reference);
    assert.deepEqual(await tick(p),{kind:'processed',decision:'issued',recipients:1});
    const three = await follow(p,lead.handle);
    assert.ok(three.kind==='alerts');
    assert.deepEqual(three.items.map(i=>i.reason),['follow_up_due','intervention']);
    assert.deepEqual(await counts(p),[3,3,0,3,3,4]);
    await task(handle(carrier),4,{type:'complete',delivered:true});
    const terminal = await follow(p,lead.handle);
    assert.ok(terminal.kind === 'alerts' && !terminal.items.length);
    assert.deepEqual(await follow(p,lead.handle, {...cmd,alertId:three.items[0]!.alertId}),{kind:'stale'});
    assert.deepEqual(await counts(p),[3,3,0,4,4,5]);
  });
});

test('uncovered, accepted and departed deadlines are not materialized for an unrelated shift', async () => {
  await withDatabase(async p => {
    const {dispatcher,submit,rows} = await hotel(p);
    await enable(p);
    await submit();
    assert.deepEqual(await tick(p),{kind:'processed',decision:'review',recipients:0});
    const lead = await appoint(p);
    const reference = await submit();
    await changeServiceTask(p.runtime,handle(dispatcher),unit,
      {reference,operationId:randomUUID(),expectedVersion:1,type:'accept'});
    assert.deepEqual(await tick(p),{kind:'processed',decision:'suppressed',recipients:0});
    await submit();
    await p.admin.query(`UPDATE jiwar.stays SET ends_at_ms=${stamp} WHERE stay_id=$1`,[rows[0].stay_id]);
    assert.deepEqual(await tick(p),{kind:'processed',decision:'suppressed',recipients:0});
    const result = await follow(p,lead.handle);
    assert.ok(result.kind === 'alerts' && result.items.length === 0);
    assert.deepEqual(await counts(p),[9,0,0,1,1,4]);
  });
});

test('appointments do not transfer receipts across properties or revisions', async () => {
  await withDatabase(async p => {
    const a = await hotel(p);
    const b = await hotel(p,'river');
    const lead = await appoint(p);
    const peer = await appoint(p,true,'river');
    await enable(p);
    await enable(p,undefined,'river');
    const refA = await a.submit(), refB = await b.submit();
    const seePeer = (raw: unknown) => serviceFollowUp(p.runtime,peer.handle,{...unit,...b.property},raw);
    await tick(p);
    await processServiceFollowUp(p.projector,b.property);
    const first = await follow(p,lead.handle), second = await seePeer(list);
    assert.ok(first.kind==='alerts' && first.items[0]?.reference===refA);
    assert.ok(second.kind==='alerts' && second.items[0]?.reference===refB);
    const ack = {kind:'acknowledge',alertId:first.items[0].alertId,operationId:randomUUID()};
    assert.deepEqual(await seePeer(ack),{kind:'stale'});
    assert.deepEqual(await follow(p,peer.handle,ack),{kind:'denied'});
    await p.admin.query('UPDATE jiwar.service_supervisors SET appointment_revision=2,active=false WHERE subject_id=$1',[lead.id]);
    assert.deepEqual(await follow(p,lead.handle,ack),{kind:'denied'});
    await p.admin.query('UPDATE jiwar.service_supervisors SET appointment_revision=3,active=true WHERE subject_id=$1',[lead.id]);
    assert.deepEqual(await follow(p,lead.handle,ack),{kind:'stale'});
    const empty = await follow(p,lead.handle);
    assert.ok(empty.kind==='alerts' && empty.items.length===0);
    assert.deepEqual(await counts(p),[6,2,0,0,0,2]);
  });
});

test('only explicit host opt-in admits the protected manual route, never on a guest cookie', async () => {
  await withDatabase(async p => {
    const { dispatcher, guest, submit } = await hotel(p);
    const lead = await appoint(p);
    await enable(p);
    await submit();
    const tls = await certificate();
    const server = createServer(tls);
    server.listen(0, '127.0.0.1');
    await once(server,'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const origin = 'https://127.0.0.1:' + address.port;
    const scope = {origin,property,runtime:p.runtime};
    const api = createOfficeApi({...scope,serviceDepartment:'housekeeping',followUp:'lab-v1'});
    const disabled = createOfficeApi({...scope,serviceDepartment:'housekeeping'});
    const noDepartment = createOfficeApi({...scope,followUp:'lab-v1'});
    let active = disabled;
    server.on('request', (req,res) => void active(req,res));
    async function send(cookie: string, body: unknown, expected = 200, sender = origin) {
      const req = request(origin + '/api/v1/staff/follow-up', {method:'POST',agent:false,ca:tls.cert,
        headers:{origin:sender,cookie,'content-type':'application/json'}});
      req.end(JSON.stringify(body));
      const [result] = await once(req,'response') as [import('node:http').IncomingMessage];
      let raw = '';
      for await (const chunk of result) raw += String(chunk);
      assert.equal(result.statusCode, expected);
      assert.match(result.headers['cache-control'] ?? '', /no-store/);
      assert.equal(result.headers['set-cookie'], undefined);
      if (expected !== 200) {assert.equal(raw.length,0); return null;}
      return JSON.parse(raw) as FollowUpResultV1;
    }
    const leadCookie = staffCookie(lead.handle).split(';')[0]!;
    try {
      await send(leadCookie,list,404);
      active = noDepartment;
      await send(leadCookie,list,404);
      active = api;
      await send(leadCookie,list,403,'https://other.invalid');
      assert.deepEqual(await send('__Host-jiwar-guest=' + guest,list),{kind:'signed_out'});
      assert.deepEqual(await send(dispatcher.cookie,list),{kind:'denied'});
      assert.deepEqual(await send(leadCookie,{...list,departmentId:unit.departmentId}),{kind:'invalid'});
      const before = await send(leadCookie,list);
      assert.ok(before?.kind==='alerts' && before.items.length===0);
      const faults: string[]=[];
      const worker = startFollowUpChecks(p.projector,property,kind=>faults.push(kind));
      try {
        await worker.drain();
      } finally { await worker.close(); }
      assert.deepEqual(faults,[]);
      const after = await send(leadCookie,list);
      assert.ok(after?.kind==='alerts' && after.items.length===1);
      const cmd = {operationId:randomUUID(),alertId:after.items[0]!.alertId};
      const result = await send(leadCookie,{kind:'acknowledge',...cmd});
      assert.equal(result?.kind,'acknowledged');
      assert.deepEqual(await send(leadCookie,{kind:'receipt',...cmd}),result);
      assert.deepEqual(await counts(p),[3,1,1,0,0,1]);
    } finally {
      await new Promise<void>(resolve => server.close(()=>resolve()));
    }
  });
});

async function loseCommit(pool: Pool) {
  const c = await pool.connect();
  const original = c.query.bind(c);
  let lost = 0;
  c.query = new Proxy(c.query,{
    apply(target,self,args){
      if (args[0] !== 'COMMIT') return Reflect.apply(target,self,args);
      lost++;
      return original('COMMIT').then(()=>{throw Object.assign(new Error('response lost'),{code:'EPIPE'});});
    }
  });
  c.release();
  return () => lost;
}

test('uncertain projection and acknowledgement both reconcile without a second effect', async () => {
  await withDatabase(async p => {
    const { submit } = await hotel(p);
    const lead = await appoint(p);
    await enable(p);
    const first = await submit();
    const one = await loseCommit(p.projector);
    assert.deepEqual(await tick(p), {kind:'unknown'});
    assert.equal(one(), 1);
    assert.deepEqual(await tick(p), {kind:'idle'});
    await submit();
    await tick(p);
    const read = await follow(p, lead.handle);
    assert.ok(read.kind==='alerts' && read.items[0]?.reference===first && read.items.length===2);
    const key = {operationId:randomUUID(),alertId:read.items[0].alertId};
    const two = await loseCommit(p.runtime);
    assert.deepEqual(await follow(p, lead.handle,{kind:'acknowledge',...key}),{kind:'unknown'});
    assert.equal(two(),1);
    const fresh = await p.restart();
    const receipt = await follow(fresh,lead.handle,{kind:'receipt',...key});
    assert.ok(receipt.kind==='acknowledged' && receipt.alertId===key.alertId && receipt.recordedAt>=read.asOf);
    const alias = {kind:'acknowledge',...key,alertId:read.items[1]!.alertId};
    assert.deepEqual(await follow(fresh,lead.handle,alias),{kind:'stale'});
    const again = await follow(fresh,lead.handle);
    assert.ok(again.kind==='alerts' && again.items.length===1 && again.items[0]?.alertId===alias.alertId);
    assert.deepEqual(await counts(fresh),[6,2,1,0,0,2]);
  },{max:1});
});

test('withheld request lock crosses natural appointment or duty deadline before projection and acknowledgement', async () => {
  await withDatabase(async p => {
    const {submit} = await hotel(p);
    const short = await appoint(p), lead = await appoint(p);
    await enable(p);
    const ref=await submit();
    const holder=await p.admin.connect();
    async function hold() {
      await holder.query('BEGIN');
      await holder.query("SELECT pg_advisory_xact_lock(122,hashtext(jsonb_build_array('sea'::text,'resort'::text,$1::uuid)::text))",[ref]);
    }
    async function observe(poolPid: number) {
      const start = Date.now();
      while (Date.now()-start<900) {
        const result=await holder.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS waiting',[poolPid]);
        if (result.rows[0].waiting) return;
        await delay(5);
      }
      assert.fail('expected the scoped request lock');
    }
    try {
      const projection = (await p.projector.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await holder.query(`UPDATE jiwar.service_supervisors SET appointment_revision=2,
        valid_until_ms=${stamp}+650 WHERE subject_id=$1`,[short.id]);
      await hold();
      const processing = tick(p);
      await observe(projection);
      await delay(700);
      await holder.query('COMMIT');
      assert.deepEqual(await processing,{kind:'processed',decision:'issued',recipients:1});
      assert.deepEqual(await follow(p,short.handle),{kind:'denied'});
      assert.equal((await holder.query(`SELECT count(*) AS n FROM jiwar.service_follow_up_exclusions
        WHERE subject_id=$1 AND appointment_revision=2 AND reason='outside_window'`,[short.id])).rows[0].n,'1');
      const read = await follow(p,lead.handle);
      assert.ok(read.kind==='alerts' && read.items[0]);
      const command={kind:'acknowledge',operationId:randomUUID(),alertId:read.items[0].alertId};
      const pid = (await p.runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await holder.query(`UPDATE jiwar.staff_grants SET shift_until_ms=${stamp}+650
        WHERE subject_id=$1 AND department_id='housekeeping'`,[lead.id]);
      await hold();
      const ack = follow(p,lead.handle,command);
      await observe(pid);
      await delay(700);
      await holder.query('COMMIT');
      assert.deepEqual(await ack,{kind:'denied'});
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
    assert.deepEqual(await counts(p),[3,1,0,0,0,1]);
  },{max:1});
});

test('first page is oldest unacknowledged twenty, immutable retired policy yields no authority', async () => {
  await withDatabase(async p => {
    const {submit} = await hotel(p);
    const lead = await appoint(p);
    await enable(p);
    const refs = [];
    for(let i=0;i<21;i++) {
      refs.push(await submit());
      assert.equal((await tick(p)).kind, 'processed');
    }
    const first = await follow(p,lead.handle);
    assert.ok(first.kind==='alerts' && first.more && first.items.length===20);
    assert.deepEqual(first.items.map(row=>row.reference),refs.slice(0,20));
    await follow(p,lead.handle,{kind:'acknowledge',alertId:first.items[0]!.alertId,operationId:randomUUID()});
    const next = await follow(p,lead.handle);
    assert.ok(next.kind==='alerts' && !next.more && next.items.length===20);
    assert.deepEqual(next.items.map(row=>row.reference),refs.slice(1));
    await assert.rejects(p.admin.query('UPDATE jiwar.service_follow_up_policies SET accept_ms=500'),{code:'23514'});
    await p.admin.query('UPDATE jiwar.service_follow_up_policies SET active=false');
    await assert.rejects(p.admin.query('UPDATE jiwar.service_follow_up_policies SET active=true'),{code:'23514'});
    assert.deepEqual(await follow(p,lead.handle),{kind:'disabled'});
    assert.deepEqual(await counts(p),[63,21,1,0,0,21]);
  });
});

test('only current appointments receive reminders; exclusions are durable but confer no authority', async () => {
  await withDatabase(async p=>{
    const {submit}=await hotel(p);
    const lead=await appoint(p), later=await appoint(p), stale=await appoint(p), off=await appoint(p);
    await enable(p);
    await p.admin.query(`UPDATE jiwar.staff_grants SET shift_from_ms=${stamp}+30000,
      revision=CASE WHEN subject_id=$1 THEN 2 ELSE 1 END WHERE department_id='housekeeping'
      AND subject_id IN ($1,$2)`,[stale.id,later.id]);
    await p.admin.query('UPDATE jiwar.service_supervisors SET active=false,appointment_revision=2 WHERE subject_id=$1',[off.id]);
    await submit();
    await delay(10);
    assert.deepEqual(await tick(p),{kind:'processed',decision:'issued',recipients:1});
    const read=await follow(p,lead.handle);
    assert.ok(read.kind==='alerts' && read.items.length===1);
    const key={alertId:read.items[0]!.alertId,operationId:randomUUID()};
    const reasons=async()=> (await p.admin.query(`SELECT reason, count(*)::integer AS n
      FROM jiwar.service_follow_up_exclusions WHERE org_id='sea' AND property_id='resort'
        AND department_id='housekeeping' AND subject_version=1 AND membership_revision=1 AND appointment_revision=1
        AND (subject_id=$1 AND reason='changed_generation' OR subject_id=$2 AND reason='outside_window')
      GROUP BY reason ORDER BY reason`,[stale.id,later.id])).rows;
    const expected=(n:number)=>[{reason:'changed_generation',n},{reason:'outside_window',n}];
    assert.deepEqual(await reasons(),expected(1));
    await p.admin.query('UPDATE jiwar.service_supervisors SET active=false,appointment_revision=2 WHERE subject_id=$1',[lead.id]);
    await submit();
    await delay(10);
    assert.deepEqual(await tick(p),{kind:'processed',decision:'review',recipients:0});
    assert.deepEqual(await reasons(),expected(2));
    assert.equal((await p.admin.query('SELECT count(*) AS n FROM jiwar.service_follow_up_exclusions')).rows[0].n,'4');
    await p.admin.query("UPDATE jiwar.staff_grants SET shift_from_ms=0 WHERE subject_id=$1 AND department_id='housekeeping'",[later.id]);
    const empty=await follow(p,later.handle);
    assert.ok(empty.kind==='alerts' && !empty.items.length);
    for(const kind of ['acknowledge','receipt']) {
      assert.deepEqual(await follow(p,later.handle,{...key,kind}),{kind:'stale'});
    }
    assert.deepEqual(await counts(p),[6,1,0,0,0,2]);
  });
});
