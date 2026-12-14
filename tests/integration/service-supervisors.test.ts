// Synthetic appointments and issued sessions only; no hotel roster or provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { Pool, PoolClient } from 'pg';
import { withDatabase } from './database.ts';
import { staff } from './office-lab.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { withStaffGrant, changeMembership } from '../../modules/staff/index.ts';
import type { Action, Access, PropertyDepartment } from '../../modules/staff/index.ts';

type Pools = { admin: Pool; issuer: Pool; runtime: Pool };
const property = { organizationId: 'sea', propertyId: 'resort' };
const scope = { ...property, departmentId: 'housekeeping' };
const other = { ...scope, departmentId: 'maintenance' };
const peer = { ...scope, organizationId: 'river' };
const west = { ...scope, propertyId: 'west' };
const operation = { kind: 'supervise' } as const;
const denied = { kind: 'denied' };
const far = 9999999999999;
const never = async () => assert.fail('a protected resource was reached on a refused operation');
const token = (person: {cookie:string}) => person.cookie.split('=')[1]!;

async function seed(p: Pools) {
  await p.admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('river');
    INSERT INTO jiwar.properties(org_id,property_id,timezone) VALUES
      ('sea','resort','Asia/Amman'),('river','resort','Asia/Amman'),('sea','west','Asia/Amman')`);
  const first = await staff(p.admin, p.issuer);
  const session = await p.admin.query('SELECT verified_at_ms FROM jiwar.identity_sessions WHERE subject_id=$1', [first.id]);
  assert.equal(session.rowCount, 1);
  const employee = { ...first, mfaUntil: Number(session.rows[0].verified_at_ms) + 300000 };
  assert.ok(employee.mfaUntil < employee.expiresAt);
  const dispatcher = await staff(p.admin, p.issuer);
  const manager = await staff(p.admin, p.issuer);
  const basic = await staff(p.admin, p.issuer, false);
  await p.admin.query('UPDATE jiwar.staff_grants SET can_manage_staff=true WHERE subject_id=$1', [manager.id]);
  await p.admin.query(`INSERT INTO jiwar.staff_grants
      (org_id,property_id,department_id,subject_id,revision,active,
       valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_accept,can_assign)
    SELECT p.org_id,p.property_id,d,id,1,d<>'maintenance',10,$4,20,$4,id=$2,id=$2
      FROM jiwar.properties p,unnest(ARRAY['housekeeping','maintenance','reception','food-beverage']) d,
      unnest(ARRAY[$1::uuid,$2::uuid,$3::uuid]) id`, [employee.id, dispatcher.id, basic.id, far]);
  return { employee, dispatcher, manager, basic };
}

async function appoint(admin: Pool, id: string, where: PropertyDepartment = scope) {
  await admin.query(`INSERT INTO jiwar.service_supervisors(org_id,property_id,department_id,subject_id,
        subject_version,membership_revision,appointment_revision,active,valid_from_ms,valid_until_ms)
      SELECT org_id,property_id,department_id,subject_id,version,revision,1,true,10,$5
      FROM jiwar.staff_grants JOIN jiwar.subjects USING(subject_id)
      WHERE org_id=$1 AND property_id=$2 AND department_id=$3 AND subject_id=$4`,
  [where.organizationId, where.propertyId, where.departmentId, id, far]);
}
async function check(p: Pools, handle: string, where: PropertyDepartment = scope, action: Action = operation) {
  return withStaffGrant(p.runtime, handle, where, action, async () => null, async (_, access: Access) =>
    ({ revision: access.actor.revision, stamp: access.supervisor ?? null }));
}
function granted(validUntil: number, appointmentRevision = 1, revision = 1, subjectVersion = 1) {
  return { kind: 'granted', value: { revision, stamp: { appointmentRevision, subjectVersion, validUntil } } };
}

test('supervision is explicit, scoped, independently stepped up and grants no service action', async () => {
  await withDatabase(async p => {
    const { employee, dispatcher, manager, basic } = await seed(p);
    const boss = token(employee);
    for (const person of [employee, dispatcher, manager]) {
      assert.deepEqual(await withStaffGrant(p.runtime, token(person), scope, operation, never, never), denied);
    }
    await appoint(p.admin, employee.id);
    await appoint(p.admin, basic.id);
    assert.deepEqual(await check(p, boss), granted(employee.mfaUntil));
    assert.deepEqual(await check(p, token(basic)), { kind: 'step_up' });
    for (const area of [peer, west, other, { ...scope, departmentId: 'reception' },
      { ...scope, departmentId: 'office' }, { ...scope, departmentId: 'marketing' }]) {
      assert.deepEqual(await check(p, boss, area), denied);
    }
    for (const kind of ['accept', 'fulfill', 'queue', 'manage_stays'] as const) {
      assert.deepEqual(await check(p, boss, scope, { kind }), denied);
    }
    assert.deepEqual(await check(p, token(dispatcher), scope, { kind: 'queue' }),
      { kind: 'granted', value: { revision: 1, stamp: null } });
    assert.deepEqual(await check(p, token(dispatcher)), denied);
    for (const area of [peer, west, { ...scope, departmentId: 'food-beverage' }]) {
      await appoint(p.admin, employee.id, area);
      assert.deepEqual(await check(p, boss, area), granted(employee.mfaUntil));
    }
    assert.deepEqual(await check(p, boss), granted(employee.mfaUntil));
    // An otherwise valid appointment never authorizes a session after logout.
    await p.admin.query('UPDATE jiwar.identity_sessions SET revoked_at_ms=issued_at_ms+1 WHERE subject_id=$1', [employee.id]);
    assert.deepEqual(await check(p, boss), { kind: 'signed_out' });
    for (const role of ['jiwar_runtime', 'jiwar_authenticator', 'jiwar_projector']) {
      const acl = await p.admin.query(`SELECT has_table_privilege($1,'jiwar.service_supervisors','SELECT,INSERT,UPDATE,DELETE') AS direct,
        has_function_privilege($1,'jiwar.lock_service_supervisor()','EXECUTE') AS probe`, [role]);
      assert.deepEqual(acl.rows, [{ direct: false, probe: role === 'jiwar_runtime' }]);
    }
    assert.equal((await p.runtime.query('SELECT FROM jiwar.lock_service_supervisor()')).rowCount, 0);
  }, { max: 1 });
});

test('a membership transfer and return never restore a prior appointment, even after a restart', async () => {
  await withDatabase(async p => {
    const { employee, manager } = await seed(p);
    const handle = token(employee);
    await appoint(p.admin, employee.id);
    await appoint(p.admin, employee.id, peer);
    assert.deepEqual(await check(p, handle), granted(employee.mfaUntil));
    const move = (from: string, to: string, revision: number) =>
      changeMembership(p.runtime, token(manager), property, {
        targetId: employee.id, departmentId: from, expectedRevision: revision, reason: 'rotation',
        kind: 'move', toDepartment: to, toRevision: revision, role: 'receiver', shiftFrom: 100, shiftUntil: far,
      });
    assert.equal((await move('housekeeping', 'maintenance', 1)).kind, 'changed');
    assert.deepEqual(await check(p, handle), denied);
    assert.deepEqual(await check(p, handle, other), denied);
    assert.equal((await move('maintenance', 'housekeeping', 2)).kind, 'changed');
    assert.deepEqual(await check(p, handle), denied);
    const fresh = await p.restart();
    assert.deepEqual(await check(fresh, handle), denied);
    assert.deepEqual(await check(fresh, handle, peer), granted(employee.mfaUntil));
    const update = (revision: number, active: boolean) => fresh.admin.query(`UPDATE jiwar.service_supervisors
      SET active=$1, membership_revision=3, appointment_revision=$2 WHERE org_id='sea'`, [active, revision]);
    await assert.rejects(update(1, true), { code: '23514' });
    await update(2, true);
    assert.deepEqual(await check(fresh, handle), granted(employee.mfaUntil, 2, 3));
    await update(3, false);
    assert.deepEqual(await check(fresh, handle), denied);
    await assert.rejects(update(2, true), { code: '23514' });
    await assert.rejects(fresh.admin.query(`DELETE FROM jiwar.service_supervisors WHERE org_id='sea'`), { code: '23514' });
    await update(4, true);
    assert.deepEqual(await check(fresh, handle), granted(employee.mfaUntil, 4, 3));
    assert.deepEqual(await check(fresh, handle, peer), granted(employee.mfaUntil));
  });
});

test('a deactivated subject must be reappointed even under a newly verified session', async () => {
  await withDatabase(async p => {
    const { employee } = await seed(p);
    await appoint(p.admin, employee.id);
    assert.deepEqual(await check(p, token(employee)), granted(employee.mfaUntil));
    for (const active of [false, true]) {
      await p.admin.query('UPDATE jiwar.subjects SET active=$1 WHERE subject_id=$2', [active, employee.id]);
      assert.deepEqual(await check(p, token(employee)), { kind: 'signed_out' });
    }
    await delay(4);
    const reverified = Date.now();
    const session = await establishStaffSession(p.issuer, async () => ({
      issuer: 'local-test', subject: employee.id, verificationId: randomUUID(), audience: 'staff',
      assurance: 'mfa', verifiedAt: reverified, expiresAt: reverified + 3600000
    }));
    assert.ok(session.kind === 'issued');
    assert.deepEqual(await check(p, session.handle), denied);
    await p.admin.query('UPDATE jiwar.service_supervisors SET subject_version=3,appointment_revision=2');
    assert.deepEqual(await check(p, session.handle), granted(reverified + 300000, 2, 1, 3));
  });
});

test('appointment expiry and MFA are rechecked after a resource wait; the earlier deadline is authoritative', async () => {
  await withDatabase(async p => {
    const { employee } = await seed(p);
    await appoint(p.admin, employee.id);
    const handle = token(employee);
    const expected = employee.mfaUntil - 100000; // Shift ends first.
    await p.admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=$2
      WHERE department_id='housekeeping' AND subject_id=$1`, [employee.id, expected]);
    assert.deepEqual(await check(p, handle), granted(expected));
    let locks = 0;
    const pause = async (client: PoolClient) => { locks++; await client.query('SELECT pg_sleep(0.52)'); };
    await p.admin.query(`UPDATE jiwar.service_supervisors SET appointment_revision=2,
      valid_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+400`);
    assert.deepEqual(await withStaffGrant(p.runtime, handle, scope, operation, pause, never), denied);
    assert.equal(locks, 1);
    assert.deepEqual(await withStaffGrant(p.runtime, handle, scope, operation, never, never), denied);
    await p.admin.query('UPDATE jiwar.service_supervisors SET appointment_revision=3, valid_until_ms=$1', [far]);
    await p.admin.query(`UPDATE jiwar.identity_sessions
      SET verified_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint-299600
      WHERE subject_id=$1`, [employee.id]);
    assert.deepEqual(await withStaffGrant(p.runtime, handle, scope, operation, pause, never), { kind: 'step_up' });
    assert.equal(locks, 2);
  });
});

async function blocked(holder: PoolClient, waitingPid: number) {
  const end = Date.now() + 750;
  while (Date.now() < end) {
    const row = await holder.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS blocked', [waitingPid]);
    if (row.rows[0]?.blocked) return;
    await delay(5);
  }
  assert.fail('expected an appointment row wait');
}

test('withdrawal is serialized in both directions against the actual appointment row', async () => {
  await withDatabase(async p => {
    const { employee } = await seed(p);
    const handle = token(employee);
    await appoint(p.admin, employee.id);
    const pid = (await p.runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const holder = await p.admin.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE jiwar.service_supervisors SET active=false, appointment_revision=2');
      const access = withStaffGrant(p.runtime, handle, scope, operation, never, never);
      await blocked(holder, pid);
      await holder.query('COMMIT');
      assert.deepEqual(await access, denied);
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
    await p.admin.query('UPDATE jiwar.service_supervisors SET active=true,appointment_revision=3');
    const access = await withStaffGrant(p.runtime, handle, scope, operation, async () => {
      await assert.rejects(p.admin.query('SELECT FROM jiwar.service_supervisors FOR UPDATE NOWAIT'), { code: '55P03' });
      return true;
    }, async (_, current) => current.supervisor?.appointmentRevision);
    assert.deepEqual(access, { kind: 'granted', value: 3 });
    await p.admin.query('UPDATE jiwar.service_supervisors SET active=false,appointment_revision=4');
    assert.deepEqual(await check(p, handle), denied);
  }, { max: 1 });
});

test('active provisioning cannot pre-authorize a future identity or membership; withdrawal can follow revocation', async () => {
  await withDatabase(async p => {
    const { employee } = await seed(p);
    // Maintenance is pre-enrolled but inactive. No future move may inherit a dormant appointment.
    await assert.rejects(appoint(p.admin, employee.id, other), { code: '23514' });
    await appoint(p.admin, employee.id);
    for (const column of ['membership_revision', 'subject_version']) {
      await assert.rejects(p.admin.query(`UPDATE jiwar.service_supervisors
        SET ${column}=3,appointment_revision=2`), { code: '23514' });
    }
    assert.deepEqual(await check(p, token(employee)), granted(employee.mfaUntil));
    await p.admin.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1', [employee.id]);
    await assert.rejects(appoint(p.admin, employee.id, peer), { code: '23514' });
    const result = await p.admin.query(`UPDATE jiwar.service_supervisors
      SET active=false,appointment_revision=2 RETURNING active,appointment_revision`);
    assert.deepEqual(result.rows, [{ active: false, appointment_revision: '2' }]);
  });
});

for (const [limit, duration] of [['session expiry', 60000], ['recent MFA', 3600000]] as const) {
  test('supervisor display ceiling reflects ' + limit + ' from this exact authorized session', async () => {
    await withDatabase(async p => {
      const { employee } = await seed(p);
      await appoint(p.admin, employee.id);
      const verifiedAt = Date.now() - 250;
      const expiresAt = verifiedAt + duration;
      const session = await establishStaffSession(p.issuer, async () => ({
        issuer: 'local-test', subject: employee.id, verificationId: randomUUID(), audience: 'staff',
        assurance: 'mfa', verifiedAt, expiresAt
      }));
      assert.ok(session.kind === 'issued');
      assert.equal(session.expiresAt, expiresAt);
      const limitAt = limit === 'session expiry' ? expiresAt : verifiedAt + 300000;
      assert.deepEqual(await check(p, session.handle), granted(limitAt));
      // Reading again cannot renew a capability or replace the shorter display ceiling.
      assert.deepEqual(await check(p, session.handle), granted(limitAt));
    });
  });
}
