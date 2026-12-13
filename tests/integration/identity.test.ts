import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { withRuntimeTransaction } from '../../packages/database/src/scope.ts';
import {
  authorizeSession, endSession, establishStaffSession, inspectSession, lockActiveStaff
} from '../../modules/identity/index.ts';
import type { StaffProof } from '../../modules/identity/index.ts';
import { withDatabase } from './database.ts';

const a = '00000000-0000-4000-8000-000000000001';
const b = '00000000-0000-4000-8000-000000000002';
const guest = '00000000-0000-4000-8000-000000000003';
const key = (issuer: string) => createHash('sha256').update(JSON.stringify([issuer, 'same'])).digest();

async function seed(admin: Pool) {
  await admin.query("INSERT INTO jiwar.subjects (subject_id,kind) VALUES ($1,'staff'),($2,'staff'),($3,'guest')", [a,b,guest]);
  await admin.query(`INSERT INTO jiwar.identity_bindings(binding_hash,subject_id)
    VALUES ($1,$2),($3,$4),($5,$6)`, [key('one'),a,key('two'),b,key('other'),guest]);
}

function proof(extra: Partial<StaffProof> = {}): StaffProof {
  return {
    issuer: 'one', subject: 'same', audience: 'staff', verificationId: randomUUID(),
    verifiedAt: Date.now() - 100, expiresAt: Date.now() + 3600000, assurance: 'single', ...extra
  };
}

async function issue(issuer: Pool, p: StaffProof = proof()) {
  const response = await establishStaffSession(issuer, async () => p);
  assert.ok(response.kind === 'issued');
  return response.handle;
}

const locked = (pool: Pool, handle: string, sensitive = false) =>
  withRuntimeTransaction(pool, client => authorizeSession(client, handle, 'staff', sensitive));

test('a verified assertion binds one issuer and subject, not a contact field or browser-selected profile', async () => {
  await withDatabase(async ({ admin, runtime, issuer }) => {
    await seed(admin);
    const p = proof();
    const pair = await Promise.all([1,2].map(() => establishStaffSession(issuer, async () => p)));
    assert.deepEqual(pair.map(x => x.kind).sort(), ['issued','signed_out']);
    const first = pair.find(x => x.kind === 'issued');
    assert.ok(first);
    const second = await issue(issuer, proof({ issuer: 'two' }));
    const { handle } = first;
    assert.ok(handle.length === 43 && handle !== second);
    const before = await afterChange(admin, p.verifiedAt);
    const result = await locked(runtime, handle);
    const peer = await locked(runtime, second);
    assert.ok(result.kind === 'authorized' && result.principal.subjectId === a);
    assert.ok(peer.kind === 'authorized' && peer.principal.subjectId === b);
    const after = await afterChange(admin, before);
    assert.ok(Number.isSafeInteger(result.principal.checkedAt));
    assert.ok(result.principal.checkedAt >= before && result.principal.checkedAt <= after);
    assert.ok(peer.principal.checkedAt >= result.principal.checkedAt && peer.principal.checkedAt <= after);
    // The database decision timestamp belongs to the server only.
    assert.deepEqual(await inspectSession(runtime, handle, 'staff'), {
      version: 1, kind: 'active', audience: 'staff', expiresAt: p.expiresAt
    });
    assert.equal((await inspectSession(runtime, handle, 'guest')).kind, 'signed_out');
    assert.equal((await inspectSession(runtime, '', 'staff')).kind, 'signed_out');
    const { rows } = await admin.query("SELECT to_jsonb(s)::text AS text FROM jiwar.identity_sessions s");
    assert.equal(rows.length, 2);
    assert.ok(rows.every(r => !r.text.includes(handle) && !r.text.includes(p.verificationId)));
    await assert.rejects(runtime.query('SELECT * FROM jiwar.identity_sessions'), { code: '42501' });
    await assert.rejects(runtime.query('SELECT * FROM jiwar.subjects'), { code: '42501' });
    await assert.rejects(issuer.query('SELECT * FROM jiwar.properties'), { code: '42501' });
    assert.equal((await establishStaffSession(runtime, async () => proof())).kind, 'unavailable');
    assert.equal((await admin.query('SELECT * FROM jiwar.identity_sessions')).rowCount, 2);
  });
});

test('proof failure, stale or wrong audience, and incomplete step-up fail closed', async () => {
  await withDatabase(async ({ admin, runtime, issuer }) => {
    await seed(admin);
    assert.equal((await establishStaffSession(issuer, async () => null)).kind, 'signed_out');
    assert.equal((await establishStaffSession(issuer, async () => { throw Error('no provider'); })).kind, 'unavailable');
    for (const change of [{issuer:'unknown'},{issuer:'other'},{subject:''},{subject:'same\0'},
      {verificationId:''},{expiresAt:Date.now()-1},{verifiedAt:Date.now()+50000},{verifiedAt:Date.now()-301000},
      {audience:'guest'},{assurance:'unknown'}]) {
      const response = await establishStaffSession(issuer, async () => ({ ...proof(), ...change }));
      assert.equal(response.kind, 'signed_out');
    }
    assert.equal((await admin.query('SELECT * FROM jiwar.identity_sessions')).rowCount, 0);
    const regular = await issue(issuer);
    const elevated = await issue(issuer, proof({assurance:'mfa'}));
    assert.equal((await locked(runtime, regular, true)).kind, 'step_up');
    assert.equal((await locked(runtime, elevated, true)).kind, 'authorized');
    await admin.query("UPDATE jiwar.identity_sessions SET verified_at_ms=verified_at_ms-310000 WHERE assurance='mfa'");
    assert.equal((await locked(runtime, elevated, true)).kind, 'step_up');
    assert.equal((await locked(runtime, elevated)).kind, 'authorized');
    await admin.query('UPDATE jiwar.identity_sessions SET expires_at_ms=verified_at_ms+1');
    assert.equal((await locked(runtime, elevated)).kind, 'signed_out');
    assert.equal((await locked(runtime, regular)).kind, 'signed_out');
  });
});

test('local logout survives a restart; re-enabling a binding or subject cannot revive a prior session', async () => {
  await withDatabase(async ({ admin, runtime, issuer, restart }) => {
    await seed(admin);
    const h = await issue(issuer);
    const other = await issue(issuer);
    const peer = await issue(issuer, proof({issuer:'two'}));
    await endSession(runtime, h, 'guest');
    assert.equal((await locked(runtime, h)).kind, 'authorized');
    for (let i=0;i<2;i++) assert.deepEqual(await endSession(runtime,h,'staff'), {version:1,kind:'signed_out'});
    const next = await restart();
    assert.equal((await locked(next.runtime,h)).kind, 'signed_out');
    assert.equal((await locked(next.runtime,other)).kind, 'authorized');
    await next.admin.query('UPDATE jiwar.identity_bindings SET active=false WHERE subject_id=$1',[a]);
    assert.equal((await locked(next.runtime,other)).kind, 'signed_out');
    const change = await next.admin.query('UPDATE jiwar.identity_bindings SET active=true WHERE subject_id=$1 RETURNING changed_at_ms',[a]);
    assert.equal((await locked(next.runtime,other)).kind, 'signed_out');
    const verifiedAt = await afterChange(next.admin,Number(change.rows[0].changed_at_ms));
    const fresh = await issue(next.issuer, proof({ verifiedAt }));
    await next.admin.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1',[a]);
    assert.equal((await establishStaffSession(next.issuer,async () => proof())).kind, 'signed_out');
    await next.admin.query('UPDATE jiwar.subjects SET active=true WHERE subject_id=$1',[a]);
    assert.equal((await locked(next.runtime,fresh)).kind, 'signed_out');
    assert.equal((await locked(next.runtime,peer)).kind, 'authorized');
  }, {max:1});
});

async function waitForLock(reader: PoolClient, pid: number) {
  const deadline = Date.now() + 750;
  while (Date.now() < deadline) {
    const { rows } = await reader.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS waited',[pid]);
    if (rows[0].waited) return;
  }
  assert.fail('expected a real database wait');
}

test('session locks serialize staff decisions and withdrawal in both transaction orders', async () => {
  await withDatabase(async ({ admin, runtime, issuer }) => {
    await seed(admin);
    const h = await issue(issuer);
    const actor = await runtime.connect();
    const manager = await admin.connect();
    try {
      const pid = async (c: PoolClient) => (await c.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      const mp = await pid(manager);
      const ap = await pid(actor);
      await actor.query('BEGIN');
      assert.equal((await authorizeSession(actor,h,'staff')).kind,'authorized');
      await actor.query("SELECT set_config('jiwar.subject_id',$1,true),set_config('jiwar.target_id',$2,true)",[a,b]);
      assert.equal(await lockActiveStaff(actor,[b,a]),true);
      assert.equal(await lockActiveStaff(actor,[a,b,guest]),false);
      const revoke = manager.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1',[b]);
      await waitForLock(actor,mp);
      await actor.query('COMMIT');
      assert.equal((await revoke).rowCount,1);
      await actor.query('BEGIN');
      assert.equal((await authorizeSession(actor,h,'staff')).kind,'authorized');
      await actor.query("SELECT set_config('jiwar.subject_id',$1,true),set_config('jiwar.target_id',$2,true)",[a,b]);
      assert.equal(await lockActiveStaff(actor,[a,b]),false);
      await actor.query('COMMIT');
      await manager.query('BEGIN');
      await manager.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1',[a]);
      await actor.query('BEGIN');
      const pending=authorizeSession(actor,h,'staff');
      await waitForLock(manager,ap);
      await manager.query('COMMIT');
      assert.equal((await pending).kind,'signed_out');
      await actor.query('COMMIT');
      assert.equal((await locked(runtime,h)).kind,'signed_out');
    } finally {
      await Promise.all([manager.query('ROLLBACK'),actor.query('ROLLBACK')]);
      actor.release();manager.release();
    }
  });
});

test('a pooled sign-in consumes exactly the verified snapshot and bounds withdrawal waits', async () => {
  await withDatabase(async ({ admin, runtime, issuer }) => {
    await seed(admin);
    const occupied = await issuer.connect();
    const assertion = { ...proof() };
    const pending = establishStaffSession(issuer, async () => assertion);
    await new Promise<void>(resolve => setImmediate(resolve));
    assertion.issuer = 'two';
    occupied.release();
    const login = await pending;
    assert.ok(login.kind === 'issued');
    const authenticated = await locked(runtime,login.handle);
    assert.ok(authenticated.kind === 'authorized' && authenticated.principal.subjectId === a);
    const writer = await admin.connect();
    try {
      await writer.query('BEGIN');
      await writer.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1',[a]);
      const attempt = establishStaffSession(issuer, async () => proof());
      const timeout = AbortSignal.timeout(1800);
      const result = await Promise.race([attempt, new Promise<null>(resolve =>
        timeout.addEventListener('abort',() => resolve(null),{ once:true }))]);
      await writer.query('COMMIT');
      await attempt;
      assert.deepEqual(result,{kind:'unavailable'});
      assert.equal((await locked(runtime,login.handle)).kind,'signed_out');
    } finally {
      await writer.query('ROLLBACK'); writer.release();
    }
  }, {max:1});
});

async function afterChange(admin: Pool, latest: number) {
  // This is a database timestamp, not a wall-clock sleep or a mocked provider.
  const result = await admin.query(
    'SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS n FROM pg_sleep(0.002)');
  const now = Number(result.rows[0].n);
  assert.ok(now > latest);
  return now;
}

for (const relation of ['identity_bindings', 'subjects']) {
  test('require a new verification strictly after the last change: ' + relation, async () => {
    await withDatabase(async ({ admin, issuer }) => {
      await seed(admin);
      await admin.query('UPDATE jiwar.' + relation + ' SET active=false WHERE subject_id=$1', [a]);
      const updated = await admin.query('UPDATE jiwar.' + relation +
        ' SET active=true WHERE subject_id=$1 RETURNING changed_at_ms', [a]);
      const changed = Number(updated.rows[0].changed_at_ms);
      for (const verifiedAt of [changed-1,changed]) {
        const result = await establishStaffSession(issuer, async () => proof({verifiedAt}));
        assert.equal(result.kind, 'signed_out');
      }
      assert.equal((await admin.query('SELECT * FROM jiwar.identity_sessions')).rowCount,0);
      await issue(issuer, proof({verifiedAt:await afterChange(admin,changed)}));
    });
  });
}

test('the issuing login remains separate from the background profile projector', async () => {
  await withDatabase(async ({ admin, issuer, projector }) => {
    await seed(admin);
    const token = proof({assurance:'mfa'});
    await admin.query('GRANT jiwar_projector TO jiwar_test_issuer');
    assert.equal((await establishStaffSession(issuer, async () => token)).kind, 'unavailable');
    await admin.query('GRANT jiwar_authenticator TO jiwar_test_projector');
    assert.equal((await establishStaffSession(projector, async () => token)).kind, 'unavailable');
    assert.equal((await admin.query('SELECT * FROM jiwar.identity_sessions')).rowCount, 0);
    await admin.query('REVOKE jiwar_projector FROM jiwar_test_issuer');
    await issue(issuer,token);
    assert.equal((await admin.query('SELECT * FROM jiwar.identity_sessions')).rowCount, 1);
  });
});
