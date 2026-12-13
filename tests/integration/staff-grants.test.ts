import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { withDatabase } from './database.ts';
import { withStaffGrant } from '../../modules/staff/index.ts';
import type { Action } from '../../modules/staff/index.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { withGuestScope } from '../../packages/database/src/scope.ts';

const east = { organizationId: 'one', propertyId: 'east', departmentId: 'housekeeping' };
const west = { ...east, propertyId: 'west' };
const denied = { kind: 'denied' } as const;
const accept = { kind: 'accept' } as const;
const fulfill = { kind: 'fulfill' } as const;

type Pools = { admin: Pool; issuer: Pool };

async function account({ admin, issuer }: Pools, kind: 'staff' | 'guest', assurance: 'mfa' | 'single') {
  const id = randomUUID();
  const provider = 'synthetic-issuer';
  const key = createHash('sha256').update(JSON.stringify([provider, id])).digest();
  await admin.query('INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,$2)', [id, kind]);
  await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)', [key, id]);
  const result = await establishStaffSession(issuer, async () => ({
    issuer: provider, subject: id, assurance, audience: 'staff', verificationId: randomUUID(),
    verifiedAt: Date.now() - 100, expiresAt: Date.now() + 3600000
  }));
  if (kind === 'guest') {
    assert.equal(result.kind, 'signed_out');
    return { id, handle: '' };
  }
  assert.ok(result.kind === 'issued');
  return { id, handle: result.handle };
}

async function seedStaff(pools: Pools) {
  return {
    supervisor: await account(pools, 'staff', 'single'), porter: await account(pools, 'staff', 'single'),
    other: await account(pools, 'staff', 'single'), guest: await account(pools, 'guest', 'single')
  };
}

async function seed(pools: Pools) {
  const { admin } = pools;
  const accounts = await seedStaff(pools);
  const { supervisor, porter, other, guest } = accounts;
  await admin.query(`
    INSERT INTO jiwar.organizations(org_id) VALUES ('one'),('two');
    INSERT INTO jiwar.properties(org_id,property_id,timezone)
      VALUES ('one','east','Asia/Amman'),('one','west','Asia/Amman'),('two','east','Asia/Amman');`);
  await admin.query(`
    INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill)
      SELECT 'one', p, 'housekeeping', u, 1, true, 200, 9999999999999, 500, 9999999999999,
        u=$1::uuid, u=$3::uuid, u IN ($2::uuid,$4::uuid)
      FROM unnest(ARRAY['east','west']) p, unnest(ARRAY[$1,$2,$3,$4]::uuid[]) u`,
    [supervisor.id, porter.id, other.id, guest.id]);
  return accounts;
}

async function exercise(runtime: Pool, handle: string, scope: typeof east, action: Action) {
  let locked = 0;
  let applied = 0;
  const result = await withStaffGrant(runtime, handle, scope, action, async client => {
    locked++;
    return (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  }, async (client, grant, pid) => {
    applied++;
    assert.equal((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid, pid);
    assert.equal((await client.query('SELECT * FROM jiwar.service_requests')).rowCount, 0);
    return [grant.actor.revision, grant.target?.revision ?? null];
  });
  assert.equal(locked, result.kind === 'granted' ? 1 : 0);
  assert.equal(applied, locked);
  return result;
}

test('a current staff session only holds the requested action in its assigned department', async () => {
  await withDatabase(async pools => {
    const { runtime, admin } = pools;
    const { supervisor, porter, other, guest } = await seed(pools);
    const assign = { kind: 'assign', targetId: porter.id } as const;
    const local = (handle: string, action: Action) => exercise(runtime, handle, east, action);
    assert.deepEqual(await local(supervisor.handle, assign), { kind: 'granted', value: [1, 1] });
    await assert.rejects(withStaffGrant(runtime, supervisor.handle, east, assign, async client => {
      // A lock grant must not allow changing business permissions or revision.
      assert.equal((await client.query('SELECT * FROM jiwar.staff_grants')).rowCount, 2);
    }, async client => client.query('UPDATE jiwar.staff_grants SET revision=2')), { code: '42501' });
    assert.deepEqual(await local(supervisor.handle, assign), { kind: 'granted', value: [1, 1] });
    assert.deepEqual(await local(porter.handle, fulfill), { kind: 'granted', value: [1, null] });
    assert.deepEqual(await local(other.handle, accept), { kind: 'granted', value: [1, null] });
    assert.deepEqual(await local(supervisor.handle, accept), denied);
    assert.deepEqual(await local(other.handle, assign), denied);
    assert.deepEqual(await local(supervisor.handle, { ...assign, targetId: guest.id }), denied);
    assert.deepEqual(await local(supervisor.handle, { ...assign, targetId: other.id }), denied);
    assert.deepEqual(await local(supervisor.handle, { ...assign, targetId: '' }), denied);
    assert.deepEqual(await local(guest.handle, fulfill), { kind: 'signed_out' });
    for (const scope of [{ ...east, organizationId: 'two' }, { ...east, departmentId: 'reception' }]) {
      assert.deepEqual(await exercise(runtime, supervisor.handle, scope, assign), denied);
    }
    await admin.query(`UPDATE jiwar.staff_grants SET active = false, revision = revision + 1
      WHERE property_id='east' AND subject_id=$1`, [porter.id]);
    assert.deepEqual(await local(supervisor.handle, assign), denied);
    assert.deepEqual(await local(porter.handle, fulfill), denied);
    assert.deepEqual(await exercise(runtime, supervisor.handle, west, assign), { kind: 'granted', value: [1, 1] });
    assert.equal((await runtime.query('SELECT * FROM jiwar.staff_grants')).rowCount, 0);
    assert.equal(await withGuestScope(runtime, { ...east, subjectId: supervisor.id, stayId: 'stay' },
      async client => (await client.query('SELECT * FROM jiwar.staff_grants')).rowCount), 0);
    await admin.query(`UPDATE jiwar.staff_grants SET active=true, revision=revision+1
      WHERE property_id='east' AND subject_id=$1`, [porter.id]);
    assert.deepEqual(await local(supervisor.handle, assign), { kind: 'granted', value: [1, 3] });
    await admin.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1', [porter.id]);
    assert.deepEqual(await local(supervisor.handle, assign), denied);
    assert.deepEqual(await exercise(runtime, supervisor.handle, west, assign), denied);
    assert.deepEqual(await local(porter.handle, fulfill), { kind: 'signed_out' });
  }, { max: 1 });
});

const office = { ...east, departmentId: 'office' };
const reception = { ...east, departmentId: 'reception' };
const settings = { kind: 'manage_property' } as const;
const stays = { kind: 'manage_stays' } as const;
const stepUp = { kind: 'step_up' } as const;

async function managers(pools: Pools) {
  const regular = await account(pools, 'staff', 'single');
  const manager = await account(pools, 'staff', 'mfa');
  const frontDesk = await account(pools, 'staff', 'mfa');
  await pools.admin.query(`
    INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_property,can_manage_stays)
      VALUES ('one','east','office',$1,2,true,0,9999999999999,0,9999999999999,true,false),
        ('one','east','office',$2,3,true,0,9999999999999,0,9999999999999,true,false),
        ('one','east','reception',$3,4,true,0,9999999999999,0,9999999999999,false,true)`,
    [regular.id, manager.id, frontDesk.id]);
  return { regular, manager, frontDesk };
}

test('office and reception require independent permissions and recent MFA; neither confers service powers', async () => {
  await withDatabase(async pools => {
    const { runtime, admin } = pools;
    await seed(pools);
    const { regular, manager, frontDesk } = await managers(pools);
    assert.deepEqual(await exercise(runtime, regular.handle, office, settings), stepUp);
    assert.deepEqual(await exercise(runtime, manager.handle, office, settings), { kind: 'granted', value: [3, null] });
    assert.deepEqual(await exercise(runtime, frontDesk.handle, reception, stays), { kind: 'granted', value: [4, null] });
    assert.deepEqual(await exercise(runtime, manager.handle, office, stays), denied);
    assert.deepEqual(await exercise(runtime, frontDesk.handle, reception, settings), denied);
    assert.deepEqual(await exercise(runtime, manager.handle, reception, stays), denied);
    assert.deepEqual(await exercise(runtime, frontDesk.handle, reception, accept), denied);
    assert.deepEqual(await exercise(runtime, manager.handle, office, fulfill), denied);
    await admin.query('UPDATE jiwar.identity_sessions SET verified_at_ms=verified_at_ms-310000 WHERE subject_id=$1',
      [manager.id]);
    assert.deepEqual(await exercise(runtime, manager.handle, office, settings), stepUp);
  });
});

test('a private resource wait cannot extend target eligibility, a session or recent MFA', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { supervisor, porter } = await seed(pools);
    const { manager } = await managers(pools);
    let locks = 0;
    async function hold(client: PoolClient) {
      locks++;
      await client.query('SELECT pg_sleep(0.55)');
      return 'test-only resource';
    }
    const never = async () => assert.fail('authorization expired while waiting');
    const assign = { kind: 'assign', targetId: porter.id } as const;
    await admin.query(`UPDATE jiwar.staff_grants
      SET shift_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+500
      WHERE property_id='east' AND subject_id=$1`, [porter.id]);
    assert.deepEqual(await withStaffGrant(runtime, supervisor.handle, east, assign, hold, never), denied);
    await admin.query(`UPDATE jiwar.identity_sessions
      SET verified_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint-299500
      WHERE subject_id=$1`, [manager.id]);
    assert.deepEqual(await withStaffGrant(runtime, manager.handle, office, settings, hold, never), stepUp);
    await admin.query(`UPDATE jiwar.identity_sessions
      SET expires_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+500
      WHERE subject_id=$1`, [supervisor.id]);
    assert.deepEqual(await withStaffGrant(runtime, supervisor.handle, west, assign, hold, never), { kind: 'signed_out' });
    assert.equal(locks, 3);
  }, { max: 1 });
});

async function blocked(holder: PoolClient, waitingPid: number) {
  const end = Date.now() + 750;
  do {
    const { rows } = await holder.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS blocked', [waitingPid]);
    if (rows[0].blocked) return;
  } while (Date.now() < end);
  assert.fail('expected a real grant lock wait');
}

test('a manager whose recent MFA lapses waiting on membership cannot read the resource', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    await seed(pools);
    const { manager } = await managers(pools);
    const pid = (await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await admin.query(`UPDATE jiwar.identity_sessions
      SET verified_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint-299500
      WHERE subject_id=$1`, [manager.id]);
    const holder = await admin.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE jiwar.staff_grants SET revision=revision+1 WHERE subject_id=$1', [manager.id]);
      const operation = exercise(runtime, manager.handle, office, settings);
      await blocked(holder, pid);
      await holder.query('SELECT pg_sleep(0.55)');
      await holder.query('COMMIT');
      assert.deepEqual(await operation, stepUp);
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
  }, { max: 1 });
});

test('withdrawal and work serialize both ways; scope changes cannot retarget an operation', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { supervisor, porter } = await seed(pools);
    const actor = supervisor.handle;
    const assign = { kind: 'assign', targetId: porter.id } as const;
    const pid = (await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await admin.query(`CREATE TABLE public.staff_effects (id int PRIMARY KEY);
      GRANT INSERT ON public.staff_effects TO jiwar_runtime`);
    const change = `UPDATE jiwar.staff_grants SET active=$1, revision=revision+1
      WHERE org_id='one' AND property_id='east' AND subject_id=$2`;
    let wins = 0;
    for (const subject of [supervisor.id, porter.id]) {
      for (let i = 0; i < 10; i++) {
        const manager = await admin.connect();
        try {
          await manager.query('BEGIN');
          await manager.query(change, [false, subject]);
          const queued = exercise(runtime, actor, east, assign);
          await blocked(manager, pid);
          await manager.query('COMMIT');
          assert.deepEqual(await queued, denied);
          assert.deepEqual(await exercise(runtime, actor, west, assign), { kind: 'granted', value: [1, 1] });
          await manager.query(change, [true, subject]);

          const writer = (await manager.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
          let withdrawal: Promise<unknown> | undefined;
          const selected = { ...east };
          const requested = { ...assign, targetId: porter.id };
          const operation = withStaffGrant(runtime, actor, selected, requested, async client => {
            withdrawal = manager.query(change, [false, subject]);
            await blocked(client, writer);
            return ++wins;
          }, async (client, access, n) => {
            assert.equal(access.actor.propertyId, east.propertyId);
            assert.equal(access.target?.subjectId, porter.id);
            await client.query('INSERT INTO public.staff_effects(id) VALUES ($1)', [n]);
            return n;
          });
          selected.propertyId = west.propertyId;
          requested.targetId = supervisor.id;
          const result = await operation;
          assert.ok(withdrawal);
          await withdrawal;
          assert.deepEqual(result, { kind: 'granted', value: wins });
          assert.deepEqual(await exercise(runtime, actor, east, assign), denied);
          assert.equal((await manager.query('SELECT count(*)::int AS n FROM public.staff_effects')).rows[0].n, wins);
          await manager.query(change, [true, subject]);
        } finally {
          await manager.query('ROLLBACK');
          manager.release();
        }
      }
    }
    assert.equal(wins, 20);
  }, { max: 1 });
});
