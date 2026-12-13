import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { reception } from '../../modules/stays/index.ts';
import type { RoomV1 } from '../../packages/contracts/src/stays.ts';
import { setTimeout as delay } from 'node:timers/promises';
import { submitServiceRequest } from '../../modules/service-requests/index.ts';
import { createPostgresServiceRequestStore } from '../../modules/service-requests/infrastructure/postgres.ts';
import { withDatabase } from './database.ts';
import { establishStaffSession, endSession } from '../../modules/identity/index.ts';
import {
  issueGuestProof, inspectGuestProof, withdrawGuestProof, activateGuest,
  withGuestAccess, inspectGuestAccess, lockGuestAccess
} from '../../modules/guest-access/index.ts';

const a = { organizationId: 'one', propertyId: 'east' };
const b = { organizationId: 'two', propertyId: 'east' };
const hidden = { version: 1, kind: 'signed_out' };
const denied = { kind: 'denied' };
// Keep even synthetic proof or handle values out of failing assertion output.
function statusOnly(value: { kind: string }) {
  assert.deepEqual(Object.keys(value), ['kind']);
  return { kind: value.kind };
}
const verified = () => true;
const start = Date.now() - 3600000;
const end = start + 7200000;
type P = { admin: Pool; runtime: Pool; issuer: Pool };

async function staff({ admin, issuer }: P, assurance: 'single' | 'mfa', reception: boolean) {
  const id = randomUUID();
  const key = createHash('sha256').update(JSON.stringify(['lab', id])).digest();
  await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')", [id]);
  await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)', [key, id]);
  await admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
    valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
    VALUES ('one','east','reception',$1,1,true,$2,$3,$2,$3,$4)`, [id, start, end, reception]);
  const result = await establishStaffSession(issuer, async () => ({
    issuer: 'lab', subject: id, assurance, audience: 'staff', verificationId: randomUUID(),
    verifiedAt: Date.now() - 100, expiresAt: end
  }));
  assert.ok(result.kind === 'issued');
  return result.handle;
}

async function seed(p: P) {
  const { admin } = p;
  await admin.query(`
    INSERT INTO jiwar.organizations(org_id) VALUES ('one'),('two');
    INSERT INTO jiwar.properties(org_id,property_id,timezone)
      VALUES ('one','east','Asia/Amman'),('two','east','Asia/Amman')`);
  const [room, other] = [randomUUID(), randomUUID()];
  const stayId: string = randomUUID(), locator: string = randomUUID();
  for (const property of [a, b]) {
    await admin.query(`INSERT INTO jiwar.rooms(org_id,property_id,room_id,label,locator,revision,locator_revision)
      VALUES ($1,'east',$2,'101',$3,1,1),($1,'east',$4,'102',$5,1,1)`,
      [property.organizationId, room, property === a ? locator : randomUUID(), other, randomUUID()]);
    await admin.query(`INSERT INTO jiwar.stays(org_id,property_id,stay_id,room_id,revision,occupancy,state,starts_at_ms,ends_at_ms)
      VALUES ($1,'east',$2,$3,1,1,'active',$4,$5)`, [property.organizationId, stayId, room, start, end]);
  }
  await admin.query(`INSERT INTO jiwar.stay_visits(org_id,property_id,stay_id,room_id,occupancy,entered_at_ms)
    SELECT org_id,property_id,stay_id,room_id,occupancy,starts_at_ms FROM jiwar.stays`);
  const reception = await staff(p, 'mfa', true);
  const attempt = { stayId, attemptId: randomUUID() };
  return { reception, room, other, locator, attempt, issue: { ...attempt, expectedRevision: 1 } };
}

type Data = Awaited<ReturnType<typeof seed>>;

async function handover(p: P, data: Data, attemptId: string = randomUUID()) {
  const issue = { ...data.issue, attemptId };
  const result = await issueGuestProof(p.runtime, data.reception, a, issue, verified);
  assert.ok(result.kind === 'issued');
  assert.ok(result.expiresAt <= Date.now() + 300000 && result.expiresAt <= end);
  return { locator: data.locator, proof: result.proof };
}

async function activate(p: P, data: Data, attemptId?: string) {
  const input = await handover(p, data, attemptId);
  const activation = await activateGuest(p.issuer, a, input);
  assert.ok(activation.kind === 'activated');
  return activation;
}

test('verified current reception only, one protected attempt, no subject until correct handover', async () => {
  await withDatabase(async p => {
    const { admin, runtime, issuer } = p;
    const d = await seed(p);
    const issue = (actor: string) => issueGuestProof(runtime, actor, a, d.issue, verified);
    assert.deepEqual(statusOnly(await issue('')), { kind: 'signed_out' });
    assert.deepEqual(statusOnly(await issue(await staff(p, 'single', true))), { kind: 'step_up' });
    assert.deepEqual(statusOnly(await issue(await staff(p, 'mfa', false))), denied);
    assert.deepEqual(statusOnly(await issueGuestProof(runtime, d.reception, a, d.issue, () => false)), denied);
    assert.deepEqual(statusOnly(await issueGuestProof(runtime, d.reception, b, d.issue, verified)), denied);
    assert.deepEqual(statusOnly(await issueGuestProof(runtime, d.reception, a, { ...d.issue, expectedRevision: 2 }, verified)),
      { kind: 'conflict' });
    assert.equal((await admin.query('SELECT * FROM jiwar.guest_handovers')).rowCount, 0);
    const input = await handover(p, d, d.attempt.attemptId);
    assert.deepEqual(statusOnly(await issue(d.reception)), { kind: 'conflict' });
    assert.deepEqual(await inspectGuestProof(runtime, d.reception, a, d.attempt), { kind: 'pending' });
    assert.deepEqual(await inspectGuestProof(runtime, d.reception, b, d.attempt), denied);
    assert.deepEqual(statusOnly(await activateGuest(issuer, b, input)), denied);
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, { ...input, locator: randomUUID() })), denied);
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, { locator: d.locator })), denied);
    assert.equal((await admin.query("SELECT * FROM jiwar.subjects WHERE kind='guest'")).rowCount, 0);
    const activated = await activateGuest(issuer, a, input);
    assert.ok(activated.kind === 'activated');
    const { handle, expiresAt } = activated;
    assert.ok(handle !== input.proof && expiresAt <= end);
    assert.deepEqual(await inspectGuestAccess(runtime, handle, a), { version: 1, kind: 'active', audience: 'guest', expiresAt });
    assert.deepEqual(await inspectGuestAccess(runtime, handle, b), hidden);
    assert.deepEqual(await inspectGuestAccess(runtime, d.reception, a), hidden);
    assert.deepEqual(await inspectGuestProof(runtime, d.reception, a, d.attempt), { kind: 'used' });
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, input)), denied);
    assert.equal((await admin.query("SELECT * FROM jiwar.identity_sessions WHERE audience='guest'")).rowCount, 1);
    for (const table of ['identity_sessions', 'identity_bindings', 'guest_handovers']) {
      const rows = JSON.stringify((await admin.query('SELECT * FROM jiwar.' + table)).rows);
      assert.ok(!rows.includes(input.proof) && !rows.includes(handle));
    }
    await assert.rejects(issuer.query('SELECT * FROM jiwar.guest_handovers'), { code: '42501' });
    await assert.rejects(runtime.query('SELECT proof_hash FROM jiwar.guest_handovers'), { code: '42501' });
  });
});

test('one proof, two clients, one guest; independent companion and withdrawal survive restart', async () => {
  await withDatabase(async p => {
    const d = await seed(p);
    // Duplicate staff taps may return the secret once; stale retries receive status only.
    const attempt = { ...d.issue, attemptId: randomUUID() };
    const submit = () => issueGuestProof(p.runtime, d.reception, a, attempt, verified);
    const results = await Promise.all([submit(), submit()]);
    assert.deepEqual(results.map(value => value.kind).sort(), ['conflict', 'issued']);
    assert.equal((await p.admin.query('SELECT * FROM jiwar.guest_handovers')).rowCount, 1);
    assert.deepEqual(await withdrawGuestProof(p.runtime, d.reception, a,
      { attemptId: attempt.attemptId, stayId: attempt.stayId }), { kind: 'withdrawn' });
    for (let n = 0; n < 10; n++) {
      const input = await handover(p, d);
      const pair = await Promise.all([activateGuest(p.issuer, a, input), activateGuest(p.issuer, a, input)]);
      assert.deepEqual(pair.map(x => x.kind).sort(), ['activated', 'denied']);
    }
    assert.equal((await p.admin.query("SELECT * FROM jiwar.subjects WHERE kind='guest'")).rowCount, 10);
    const first = await activate(p, d, d.attempt.attemptId);
    const companionAttempt = { ...d.attempt, attemptId: randomUUID() };
    const companion = await activate(p, d, companionAttempt.attemptId);
    const profile = (handle: string) => withGuestAccess(p.runtime, handle, a, async () => null, async (_, access) => access.scope);
    const guest = await profile(first.handle), other = await profile(companion.handle);
    assert.ok(guest.kind === 'granted' && other.kind === 'granted');
    assert.equal(guest.value.stayId, other.value.stayId);
    assert.notEqual(guest.value.subjectId, other.value.subjectId);
    await p.admin.query('INSERT INTO jiwar.service_drafts VALUES ($1,$2,$3,$4,$5,7)',
      [a.organizationId, a.propertyId, guest.value.stayId, guest.value.subjectId, 'test-only']);
    const drafts = (handle: string) => withGuestAccess(p.runtime, handle, a, async client =>
      (await client.query('SELECT revision FROM jiwar.service_drafts')).rowCount, async (_, __, count) => count);
    assert.deepEqual(await drafts(first.handle), { kind: 'granted', value: 1 });
    assert.deepEqual(await drafts(companion.handle), { kind: 'granted', value: 0 });
    assert.deepEqual(await withdrawGuestProof(p.runtime, d.reception, b, d.attempt), denied);
    assert.deepEqual(await withdrawGuestProof(p.runtime, d.reception, a, d.attempt), { kind: 'withdrawn' });
    assert.deepEqual(await drafts(first.handle), denied);
    const after = await p.restart();
    assert.deepEqual(await inspectGuestAccess(after.runtime, first.handle, a), hidden);
    assert.deepEqual(await inspectGuestProof(after.runtime, d.reception, a, d.attempt), { kind: 'withdrawn' });
    assert.deepEqual(await withdrawGuestProof(after.runtime, d.reception, a, d.attempt), { kind: 'withdrawn' });
    assert.equal((await inspectGuestAccess(after.runtime, companion.handle, a)).kind, 'active');
    await endSession(after.runtime, companion.handle, 'guest');
    assert.deepEqual(await inspectGuestAccess(after.runtime, companion.handle, a), hidden);
    assert.deepEqual(await inspectGuestProof(after.runtime, d.reception, a, companionAttempt), { kind: 'invalidated' });
    assert.equal((await after.admin.query("SELECT * FROM jiwar.guest_handovers WHERE withdrawn_at_ms IS NOT NULL")).rowCount, 2);
  });
});

// Drive actual 007 lifecycle commands, never an invented browser stay scope.
function desk(p: P, data: Data) {
  const send = (command: unknown) => reception(p.runtime, data.reception, a, command);
  const read = async (label = '101') => {
    const result = await send({ kind: 'read', label });
    assert.ok(result.kind === 'room');
    return result.room;
  };
  const change = async (command: object) => {
    const result = await send({ operationId: randomUUID(), ...command });
    assert.equal(result.kind, 'changed');
  };
  return { read, change };
}

function selected(room: RoomV1) {
  assert.ok(room.stay);
  return { roomId: room.roomId, expectedRevision: room.revision,
    stayId: room.stay.stayId, expectedStayRevision: room.stay.revision };
}

function move(from: RoomV1, to: RoomV1) {
  return { kind: 'transfer', ...selected(from), destinationId: to.roomId, destinationRevision: to.revision };
}

test('room sign rotation, extension, A-B-A transfer and closure recheck the right generation', async () => {
  await withDatabase(async p => {
    const d = await seed(p), { read, change } = desk(p, d);
    const guest = await activate(p, d, d.attempt.attemptId);
    const challenge = { ...d.attempt, attemptId: randomUUID() };
    const pending = await handover(p, d, challenge.attemptId);
    await change({ kind: 'rotate', roomId: d.room, expectedRevision: 1 });
    const rotated = await read();
    assert.notEqual(rotated.locator, pending.locator);
    assert.deepEqual(statusOnly(await activateGuest(p.issuer, a, pending)), denied);
    assert.deepEqual(statusOnly(await activateGuest(p.issuer, a, { ...pending, locator: rotated.locator })), denied);
    assert.equal((await inspectGuestProof(p.runtime, d.reception, a, challenge)).kind, 'invalidated');
    assert.equal((await inspectGuestProof(p.runtime, d.reception, a, d.attempt)).kind, 'used');
    d.locator = rotated.locator;
    const during = await handover(p, d);
    await change({ kind: 'extend', ...selected(rotated), endsAt: end + 36000000 });
    const companion = await activateGuest(p.issuer, a, during);
    assert.ok(companion.kind === 'activated');
    assert.equal(companion.expiresAt, end);
    assert.deepEqual(await inspectGuestAccess(p.runtime, guest.handle, a),
      { version: 1, kind: 'active', audience: 'guest', expiresAt: end });
    const extended = await read();
    d.issue.expectedRevision = selected(extended).expectedStayRevision;
    const fresh = await activate(p, d);
    assert.ok(fresh.expiresAt > end && fresh.expiresAt <= Date.now() + 28800000);
    const prior = await handover(p, d);
    await change(move(extended, await read('102')));
    assert.deepEqual(await inspectGuestAccess(p.runtime, companion.handle, a), hidden);
    await change(move(await read('102'), await read()));
    assert.deepEqual(await inspectGuestAccess(p.runtime, guest.handle, a), hidden);
    assert.deepEqual(statusOnly(await activateGuest(p.issuer, a, prior)), denied);
    assert.equal((await inspectGuestProof(p.runtime, d.reception, a, d.attempt)).kind, 'invalidated');
    const returned = await read();
    assert.equal(returned.roomId, d.room);
    assert.equal(returned.stay?.stayId, d.attempt.stayId);
    d.issue.expectedRevision = selected(returned).expectedStayRevision;
    const replacement = await activate(p, d);
    const unconsumed = await handover(p, d);
    await change({ kind: 'close', ...selected(returned) });
    assert.deepEqual(statusOnly(await activateGuest(p.issuer, a, unconsumed)), denied);
    assert.deepEqual(await inspectGuestAccess(p.runtime, replacement.handle, a), hidden);
    assert.deepEqual(statusOnly(await issueGuestProof(p.runtime, d.reception, a, d.issue, verified)), denied);
    const restarted = await p.restart();
    assert.deepEqual(await inspectGuestAccess(restarted.runtime, fresh.handle, a), hidden);
    assert.deepEqual(await inspectGuestAccess(restarted.runtime, replacement.handle, a), hidden);
    const rows = (await restarted.admin.query(`SELECT occupancy FROM jiwar.stay_visits
      WHERE org_id='one' AND left_at_ms IS NOT NULL ORDER BY occupancy`)).rows;
    assert.deepEqual(rows.map(row => row.occupancy), [1, 2, 3]);
  });
});

test('no early or expired arrival, no unverified claim; current proof and issuer are checked on use', async () => {
  await withDatabase(async p => {
    const { admin, issuer, runtime } = p;
    const d = await seed(p);
    const issue = () => issueGuestProof(runtime, d.reception, a, d.issue, verified);
    for (const [state, from, until] of [
      ['scheduled', start, end], ['active', end, end + 1000], ['active', start, Date.now()]
    ]) {
      await admin.query("UPDATE jiwar.stays SET state=$1,starts_at_ms=$2,ends_at_ms=$3 WHERE org_id='one'",
        [state, from, until]);
      assert.deepEqual(statusOnly(await issue()), denied);
    }
    await admin.query("UPDATE jiwar.stays SET starts_at_ms=$1,ends_at_ms=$2 WHERE org_id='one'", [start, end]);
    const pending = await handover(p, d, d.attempt.attemptId);
    await admin.query(`UPDATE jiwar.guest_handovers SET issued_at_ms=issued_at_ms-5000,
      proof_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint`);
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, pending)), denied);
    assert.deepEqual(await inspectGuestProof(runtime, d.reception, a, d.attempt), { kind: 'invalidated' });
    const cancel = { ...d.attempt, attemptId: randomUUID() };
    const revoked = await handover(p, d, cancel.attemptId);
    assert.deepEqual(await withdrawGuestProof(runtime, d.reception, a, cancel), { kind: 'withdrawn' });
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, revoked)), denied);
    assert.equal((await admin.query("SELECT * FROM jiwar.subjects WHERE kind='guest'")).rowCount, 0);
    const live = await handover(p, d);
    await admin.query('GRANT jiwar_projector TO jiwar_test_issuer');
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, live)), denied);
    await admin.query('REVOKE jiwar_projector FROM jiwar_test_issuer');
    const session = await activateGuest(issuer, a, live);
    assert.ok(session.kind === 'activated');
    await admin.query("UPDATE jiwar.subjects SET active=false WHERE kind='guest'");
    assert.deepEqual(await inspectGuestAccess(runtime, session.handle, a), hidden);
    await admin.query("UPDATE jiwar.subjects SET active=true WHERE kind='guest'");
    assert.deepEqual(await inspectGuestAccess(runtime, session.handle, a), hidden);
  });
});

test('uncertain desk issue and activation are reconciled without recreating secrets or orphaning grants', async () => {
  await withDatabase(async p => {
    const { admin, runtime, issuer } = p;
    const d = await seed(p);
    const connection = await runtime.connect();
    const original = connection.query.bind(connection);
    connection.query = new Proxy(connection.query, {
      apply(target, self, args) {
        if (args[0] !== 'COMMIT') return Reflect.apply(target, self, args);
        return original('COMMIT').then(() => { throw new Error('Synthetic lost commit confirmation'); });
      }
    });
    connection.release();
    const issue = () => issueGuestProof(runtime, d.reception, a, d.issue, verified);
    assert.deepEqual(statusOnly(await issue()), { kind: 'unknown' });
    assert.deepEqual(statusOnly(await issue()), { kind: 'conflict' });
    assert.deepEqual(await inspectGuestProof(runtime, d.reception, a, d.attempt), { kind: 'pending' });
    assert.deepEqual(await withdrawGuestProof(runtime, d.reception, a, d.attempt), { kind: 'withdrawn' });
    const next = { ...d.attempt, attemptId: randomUUID() };
    const input = await handover(p, d, next.attemptId);
    // A real database rejection rolls back the new identity and session as well as proof consumption.
    await admin.query('ALTER TABLE jiwar.guest_handovers ADD CONSTRAINT test_abort CHECK(guest_id IS NULL)');
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, input)), { kind: 'unavailable' });
    assert.equal((await admin.query("SELECT * FROM jiwar.identity_sessions WHERE audience='guest'")).rowCount, 0);
    assert.equal((await admin.query("SELECT * FROM jiwar.subjects WHERE kind='guest'")).rowCount, 0);
    await admin.query('ALTER TABLE jiwar.guest_handovers DROP CONSTRAINT test_abort');
    const query = issuer.query;
    issuer.query = new Proxy(query, {
      apply(target, self, args) {
        return Promise.resolve(Reflect.apply(target, self, args))
          .then(() => { throw new Error('Synthetic lost response'); });
      }
    });
    try { assert.deepEqual(statusOnly(await activateGuest(issuer, a, input)), { kind: 'unknown' }); }
    finally { issuer.query = query; }
    assert.deepEqual(statusOnly(await activateGuest(issuer, a, input)), denied);
    assert.deepEqual(await inspectGuestProof(runtime, d.reception, a, next), { kind: 'used' });
    assert.deepEqual(await withdrawGuestProof(runtime, d.reception, a, next), { kind: 'withdrawn' });
    const result = await admin.query("SELECT revoked_at_ms FROM jiwar.identity_sessions WHERE audience='guest'");
    assert.equal(result.rowCount, 1);
    assert.ok(result.rows[0].revoked_at_ms !== null);
  }, { max: 1 });
});

// Hold a real room row until the first command and its follower are observable
// in order. This exercises database lock order without synchronizing by elapsed sleeps.
async function behindRoom<X, Y>(p: P, roomId: string, first: () => Promise<X>, second: () => Promise<Y>) {
  const controller = await p.admin.connect();
  const blocker = async (pid: number) => {
    for (let i = 0; i < 100; i++) {
      const { rows } = await p.admin.query<{ pid: number }>(
        'SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))', [pid]);
      if (rows[0]) return rows[0].pid;
      await delay(3);
    }
    throw new Error('Expected a blocked session in the synthetic database');
  };
  try {
    await controller.query('BEGIN');
    const { rows } = await controller.query<{ pid: number }>(
      "SELECT pg_backend_pid() AS pid FROM jiwar.rooms WHERE org_id='one' AND room_id=$1 FOR UPDATE", [roomId]);
    assert.ok(rows[0]);
    const x = first();
    const firstPid = await blocker(rows[0].pid);
    const y = second();
    await blocker(firstPid);
    await controller.query('COMMIT');
    return await Promise.all([x, y]);
  } finally {
    controller.release(true);
  }
}

test('rotation and scanning are serialized; capability expiry during a wait denies the protected action', async () => {
  await withDatabase(async p => {
    const d = await seed(p), { change, read } = desk(p, d);
    const rotate = (expectedRevision: number) => change({ kind: 'rotate', roomId: d.room, expectedRevision });
    const expiredSign = await handover(p, d);
    const [, lost] = await behindRoom(p, d.room, () => rotate(1), () => activateGuest(p.issuer, a, expiredSign));
    assert.equal(lost.kind, 'denied');
    d.locator = (await read()).locator;
    const next = await handover(p, d, d.attempt.attemptId);
    const [first] = await behindRoom(p, d.room, () => activateGuest(p.issuer, a, next), () => rotate(2));
    assert.ok(first.kind === 'activated');
    assert.equal((await inspectGuestAccess(p.runtime, first.handle, a)).kind, 'active');

    await p.admin.query(`UPDATE jiwar.identity_sessions SET expires_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)+500
      WHERE audience='guest'`);
    let locked = false, applied = false;
    const decision = await withGuestAccess(p.runtime, first.handle, a,
      async client => {
        locked = true;
        // Simulated slow resource, beyond this session's grant but not the stay.
        await client.query('SELECT pg_sleep(0.55)');
      }, async () => { applied = true; });
    assert.ok(locked && !applied);
    assert.deepEqual(decision, denied);
    assert.deepEqual(await inspectGuestProof(p.runtime, d.reception, a, d.attempt), { kind: 'invalidated' });
    assert.equal((await p.admin.query("SELECT * FROM jiwar.subjects WHERE kind='guest'")).rowCount, 1);
  });
});

// Scope and database operations are real. Only the catalog facts here are
// synthetic; not a production service, employee queue, or end-to-end fulfilment.
async function serviceGuest(p: P, handle: string) {
  const selected = await withGuestAccess(p.runtime, handle, a, async () => null, async (_, access) => access.scope);
  assert.ok(selected.kind === 'granted');
  const scope = selected.value;
  const empty = { grant: null, now: 0, offer: null };
  const store = createPostgresServiceRequestStore(p.runtime, async (client, who, intent) => {
    const initial = await lockGuestAccess(client, handle);
    if (!initial || initial.scope.organizationId !== who.organizationId || initial.scope.propertyId !== who.propertyId ||
        initial.scope.stayId !== who.stayId || initial.scope.subjectId !== who.subjectId) return empty;
    await client.query('SELECT revision FROM jiwar.service_drafts WHERE draft_id=$1 FOR SHARE', [intent.draftId]);
    const current = await lockGuestAccess(client, handle);
    if (!current) return empty;
    return { grant: current, now: current.now, offer: {
      serviceId: 'towels', reviewRevision: 'lab', departmentId: 'housekeeping', staffed: true,
      opensAt: start, closesAt: end, maxQuantity: 3, maxNoteUnits: 100, unitPriceMinor: 0, currency: 'JOD'
    } };
  });
  const submit = (draftId: string) => submitServiceRequest(store, scope, {
    version: 1, operationKey: 'request-' + draftId, draftId, draftRevision: 1,
    serviceId: 'extra-towels', reviewRevision: 'lab', quantity: 2, note: 'منشفتان · Two towels'
  });
  const draft = (draftId: string) => p.admin.query(
    'INSERT INTO jiwar.service_drafts(org_id,property_id,stay_id,subject_id,draft_id) VALUES ($1,$2,$3,$4,$5)',
    [scope.organizationId, scope.propertyId, scope.stayId, scope.subjectId, draftId]);
  const visible = () => withGuestAccess(p.runtime, handle, a, async () => null, async client => {
    const { rows } = await client.query(`SELECT
      (SELECT count(*)::int FROM jiwar.service_drafts) AS drafts,
      (SELECT count(*)::int FROM jiwar.service_keys) AS keys,
      (SELECT count(*)::int FROM jiwar.service_history) AS history,
      (SELECT count(*)::int FROM jiwar.service_outbox) AS outbox,
      (SELECT reference FROM jiwar.service_requests) AS reference`);
    return rows[0];
  });
  return { scope, submit, draft, visible };
}

test('FR-02: close wins a delayed write, next arrival sees no receipt, draft, history or outbox from the first', async () => {
  await withDatabase(async p => {
    const d = await seed(p), { read, change } = desk(p, d);
    const device = await activate(p, d);
    const first = await serviceGuest(p, device.handle);
    await first.draft('same');
    await first.draft('late');
    const request = await first.submit('same');
    assert.ok(request.kind === 'created');
    assert.deepEqual(await first.submit('same'), { kind: 'replayed', receipt: request.receipt });
    const room = await read();
    const [, late] = await behindRoom(p, d.room, () => change({ kind: 'close', ...selected(room) }),
      () => first.submit('late'));
    assert.deepEqual(late, { kind: 'denied', reason: 'not_authorized' });
    const empty = await read();
    await change({ kind: 'arrive', roomId: d.room, expectedRevision: empty.revision, startsAt: null, endsAt: end });
    const newStay = selected(await read());
    assert.notEqual(newStay.stayId, d.attempt.stayId);
    d.issue.stayId = newStay.stayId;
    const other = await activate(p, d);
    const second = await serviceGuest(p, other.handle);
    assert.notEqual(first.scope.subjectId, second.scope.subjectId);
    assert.deepEqual(await first.visible(), denied);
    assert.deepEqual(await first.submit('same'), { kind: 'denied', reason: 'not_authorized' });
    assert.deepEqual(await second.visible(), { kind: 'granted', value: {
      drafts: 0, keys: 0, history: 0, outbox: 0, reference: null
    } });
    await second.draft('same');
    const another = await second.submit('same');
    assert.ok(another.kind === 'created');
    assert.notEqual(another.receipt.reference, request.receipt.reference);
    const resumed = await p.restart();
    assert.deepEqual(await inspectGuestAccess(resumed.runtime, device.handle, a), hidden);
    const restored = await serviceGuest(resumed, other.handle);
    assert.deepEqual(await restored.visible(), { kind: 'granted', value: {
      drafts: 1, keys: 1, history: 1, outbox: 1, reference: another.receipt.reference
    } });
    const { rows } = await resumed.admin.query(`SELECT r.stay_id, r.reference, r.subject_id
      FROM jiwar.service_requests r JOIN jiwar.service_history h USING(org_id,property_id,stay_id,subject_id,reference)
      JOIN jiwar.service_outbox o USING(org_id,property_id,stay_id,subject_id,event_id)`);
    assert.equal(rows.length, 2);
    for (const [scope, receipt] of [[first.scope, request.receipt], [second.scope, another.receipt]] as const) {
      assert.ok(rows.some(row => row.stay_id === scope.stayId && row.subject_id === scope.subjectId &&
        row.reference === receipt.reference));
    }
  });
});
