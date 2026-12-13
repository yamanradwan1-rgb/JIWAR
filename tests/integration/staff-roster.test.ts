import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { withDatabase } from './database.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { changeMembership, readMembership, queueEligibility, withStaffGrant } from '../../modules/staff/index.ts';
import type { Action } from '../../modules/staff/index.ts';

const property = { organizationId: 'one', propertyId: 'east' };
const scope = { ...property, departmentId: 'housekeeping' };
const west = { ...scope, propertyId: 'west' };
const assignment = { kind: 'change', departmentId: 'housekeeping', expectedRevision: 1,
  reason: 'coverage', role: 'dispatcher', shiftFrom: 100, shiftUntil: 9999999999999 };
const denied = { kind: 'denied' };
const conflict = { kind: 'conflict' };
const dispatch = { kind: 'changed', revisions: [{ departmentId: 'housekeeping', revision: 2 }] };

type Pools = { admin: Pool; issuer: Pool };

async function account({ admin, issuer }: Pools, assurance: 'mfa' | 'single' = 'mfa') {
  const id = randomUUID();
  const provider = 'synthetic';
  const key = createHash('sha256').update(JSON.stringify([provider, id])).digest();
  await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')", [id]);
  await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)', [key, id]);
  const result = await establishStaffSession(issuer, async () => ({
    issuer: provider, subject: id, assurance, audience: 'staff', verificationId: randomUUID(),
    verifiedAt: Date.now() - 100, expiresAt: Date.now() + 3600000
  }));
  assert.ok(result.kind === 'issued');
  return { id, handle: result.handle };
}

async function seed(pools: Pools) {
  const { admin } = pools;
  const [manager, second, employee, editor, basic, peer] = await Promise.all([
    account(pools), account(pools), account(pools), account(pools), account(pools, 'single'), account(pools)
  ]);
  await admin.query(`
    INSERT INTO jiwar.organizations(org_id) VALUES ('one'),('two');
    INSERT INTO jiwar.properties(org_id,property_id,timezone)
      VALUES ('one','east','Asia/Amman'),('one','west','Asia/Amman'),('two','east','Asia/Amman');`);
  await admin.query(`
    INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_staff,can_manage_property)
      SELECT 'one','east','office',id,1,true,0,9999999999999,0,9999999999999,id<>$4::uuid,id=$4::uuid
        FROM unnest(ARRAY[$1,$2,$3,$4]::uuid[]) id`, [manager.id, second.id, basic.id, editor.id]);
  await admin.query(`
    INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_fulfill)
      SELECT 'one',p,dept,id,1,dept='housekeeping',50,9999999999999,100,9999999999999,dept='housekeeping'
        FROM unnest(ARRAY['east','west']) p,
          unnest(ARRAY['housekeeping','reception','food-beverage','maintenance','marketing']) dept,
          unnest(ARRAY[$1,$2,$3]::uuid[]) id`, [employee.id, manager.id, peer.id]);
  return { manager, second, employee, editor, basic, peer };
}

async function check(runtime: Pool, handle: string, departmentId: string, action: Action) {
  return withStaffGrant(runtime, handle, { ...property, departmentId }, action, async () => null,
    async (_, access) => access.actor.revision);
}

test('roster authority is distinct from property editing and cannot edit self, office or another property', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { manager, employee, editor, basic } = await seed(pools);
    const edit = { ...assignment, targetId: employee.id };
    const submit = (handle: string, input: unknown) => changeMembership(runtime, handle, property, input);
    assert.deepEqual(await submit('', edit), { kind: 'signed_out' });
    assert.deepEqual(await submit(basic.handle, edit), { kind: 'step_up' });
    assert.deepEqual(await submit(editor.handle, edit), denied);
    assert.deepEqual(await submit(employee.handle, edit), denied);
    assert.deepEqual(await submit(manager.handle, { ...edit, targetId: manager.id }), denied);
    assert.deepEqual(await submit(manager.handle, { ...edit, targetId: editor.id }), denied);
    assert.deepEqual(await submit(manager.handle, { ...edit, departmentId: 'office' }), { kind: 'invalid' });
    assert.deepEqual(await submit(manager.handle, { ...edit, canManageProperty: true }), { kind: 'invalid' });
    assert.deepEqual(await check(runtime, manager.handle, 'office', { kind: 'manage_property' }), denied);
    for (const selection of [west, { ...property, organizationId: 'two' }]) {
      assert.deepEqual(await readMembership(runtime, manager.handle, selection, employee.id, 'housekeeping'), denied);
      assert.deepEqual(await changeMembership(runtime, manager.handle, selection, edit), denied);
    }
    assert.deepEqual(await readMembership(runtime, editor.handle, property, employee.id, 'housekeeping'), denied);
    assert.deepEqual(await submit(manager.handle, { ...edit, role: 'attendant' }), { kind: 'unchanged', revision: 1 });
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grant_history')).rowCount, 0);
    const submitted = { ...edit };
    const selection = { ...property };
    const pending = changeMembership(runtime, manager.handle, selection, submitted);
    submitted.role = 'receiver';
    selection.propertyId = 'west';
    assert.deepEqual(await pending, dispatch);
    assert.deepEqual(await submit(manager.handle, edit), conflict);
    const view = await readMembership(runtime, manager.handle, property, employee.id, 'housekeeping');
    assert.deepEqual(view, { kind: 'found', membership: {
      departmentId: 'housekeeping', active: true, revision: 2, duties: ['assign'],
      validFrom: 50, validUntil: 9999999999999, shiftFrom: 100, shiftUntil: 9999999999999
    } });
    await admin.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1', [employee.id]);
    assert.deepEqual(await readMembership(runtime, manager.handle, property, employee.id, 'housekeeping'), denied);
    assert.deepEqual(await submit(manager.handle, { ...edit, expectedRevision: 2, role: 'receiver' }), denied);
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grant_history')).rowCount, 1);
    assert.equal((await runtime.query('SELECT * FROM jiwar.staff_grants')).rowCount, 0);
    await assert.rejects(runtime.query('SELECT * FROM jiwar.staff_grant_history'), { code: '42501' });
  }, { max: 1 });
});

test('distinct shifts and duties in six departments, including a future shift and a live role change', async () => {
  await withDatabase(async pools => {
    const { runtime } = pools;
    const { manager, employee, peer } = await seed(pools);
    const edit = (departmentId: string, role: string, expectedRevision = 1, shiftFrom = 100) =>
      changeMembership(runtime, manager.handle, property, {
        ...assignment, departmentId, role, targetId: employee.id, expectedRevision, shiftFrom
      });
    const can = (dept: string, action: Action) => check(runtime, employee.handle, dept, action);
    const profile = (departmentId: string) => queueEligibility(runtime, employee.handle, { ...scope, departmentId });
    assert.deepEqual(await profile('housekeeping'), {
      kind: 'eligible', departmentId: 'housekeeping', label: { ar: 'التدبير الفندقي', en: 'Housekeeping' },
      revision: 1, operations: ['fulfill']
    });
    assert.deepEqual(await profile('maintenance'), denied);
    assert.equal((await edit('maintenance', 'receiver', 1, Date.now() + 3600000)).kind, 'changed');
    assert.deepEqual(await profile('maintenance'), denied);
    assert.equal((await edit('maintenance', 'receiver', 2)).kind, 'changed');
    assert.deepEqual(await can('maintenance', { kind: 'accept' }), { kind: 'granted', value: 3 });
    assert.deepEqual(await can('maintenance', { kind: 'fulfill' }), denied);
    assert.equal((await edit('reception', 'receptionist')).kind, 'changed');
    assert.deepEqual(await can('reception', { kind: 'manage_stays' }), { kind: 'granted', value: 2 });
    assert.deepEqual(await profile('reception'), denied);
    assert.equal((await edit('marketing', 'marketer')).kind, 'changed');
    assert.deepEqual(await can('marketing', { kind: 'manage_campaigns' }), { kind: 'granted', value: 2 });
    assert.deepEqual(await profile('marketing'), denied);
    assert.equal((await edit('food-beverage', 'attendant')).kind, 'changed');
    assert.deepEqual(await can('food-beverage', { kind: 'fulfill' }), { kind: 'granted', value: 2 });
    assert.deepEqual(await can('office', { kind: 'manage_staff' }), denied);
    assert.deepEqual(await edit('housekeeping', 'dispatcher'), dispatch);
    assert.deepEqual(await can('housekeeping', { kind: 'fulfill' }), denied);
    assert.deepEqual(await can('housekeeping', { kind: 'assign', targetId: peer.id }), { kind: 'granted', value: 2 });
    assert.deepEqual(await can('housekeeping', { kind: 'accept' }), denied);
    assert.deepEqual(await profile('housekeeping'), {
      kind: 'eligible', departmentId: 'housekeeping', label: { ar: 'التدبير الفندقي', en: 'Housekeeping' },
      revision: 2, operations: ['assign']
    });
  });
});

test('atomic department move, withdrawal and reactivation retain audit and reject queued stale work after restart', async () => {
  await withDatabase(async pools => {
    let { runtime, admin } = pools;
    const { manager, employee, peer } = await seed(pools);
    const command = { targetId: employee.id, departmentId: 'housekeeping', expectedRevision: 1, reason: 'rotation' };
    const move = { ...assignment, ...command, kind: 'move', toDepartment: 'maintenance', toRevision: 1, role: 'receiver' };
    const queue = { ...scope, kind: 'queued_delivery', expectedRevision: 1, recipientId: employee.id } as const;
    const deliver = (handle = employee.handle) => check(runtime, handle, 'housekeeping', queue);
    const edit = (input: unknown) => changeMembership(runtime, manager.handle, property, input);
    assert.deepEqual(await deliver(), { kind: 'granted', value: 1 });
    assert.deepEqual(await deliver(peer.handle), denied);
    assert.deepEqual(await withStaffGrant(runtime, employee.handle, west, queue, async () => null, async () => true), denied);
    assert.deepEqual(await edit({ ...move, toRevision: 2 }), conflict);
    assert.deepEqual(await edit(move), { kind: 'changed', revisions: [
      { departmentId: 'housekeeping', revision: 2 }, { departmentId: 'maintenance', revision: 2 }
    ] });
    assert.deepEqual(await deliver(), denied);
    assert.deepEqual(await queueEligibility(runtime, employee.handle, scope), denied);
    assert.deepEqual(await check(runtime, employee.handle, 'maintenance', { kind: 'accept' }), { kind: 'granted', value: 2 });
    const withdrawal = { ...command, kind: 'withdraw', departmentId: 'maintenance', expectedRevision: 2, reason: 'leave' };
    assert.deepEqual(await edit(withdrawal), { kind: 'changed', revisions: [{ departmentId: 'maintenance', revision: 3 }] });
    assert.deepEqual(await edit(withdrawal), conflict);
    assert.deepEqual(await edit({ ...withdrawal, expectedRevision: 3 }), { kind: 'unchanged', revision: 3 });
    ({ runtime, admin } = await pools.restart());
    assert.deepEqual(await check(runtime, employee.handle, 'maintenance', { kind: 'accept' }), denied);
    assert.deepEqual(await deliver(), denied);
    assert.equal((await queueEligibility(runtime, employee.handle, west)).kind, 'eligible');
    assert.equal((await edit({ ...assignment, ...command, expectedRevision: 2, role: 'attendant' })).kind, 'changed');
    assert.deepEqual(await deliver(), denied);
    assert.deepEqual(await check(runtime, employee.handle, 'housekeeping', { ...queue, expectedRevision: 3 }),
      { kind: 'granted', value: 3 });
    const { rows } = await admin.query(`
      SELECT change_id, actor_id, actor_revision, subject_id, department_id, operation, reason,
        previous, resulting, occurred_at_ms
      FROM jiwar.staff_grant_history ORDER BY occurred_at_ms, revision, department_id`);
    assert.equal(rows.length, 4);
    assert.ok(rows.every(r => r.actor_id === manager.id && r.actor_revision === '1' && r.subject_id === employee.id &&
      r.resulting.revision === r.previous.revision + 1));
    assert.equal(new Set(rows.map(r => r.change_id)).size, 3);
    assert.equal(rows[0].change_id, rows[1].change_id);
    assert.equal(rows[0].operation, 'move');
    assert.deepEqual(rows[0].previous.duties, ['fulfill']);
    assert.deepEqual(rows[0].resulting.duties, []);
    assert.deepEqual(rows[1].resulting.duties, ['accept']);
    assert.equal(rows[2].reason, 'leave');
    assert.equal(rows[2].resulting.active, false);
  }, { max: 1 });
});

test('two managers racing with one observed version produce one change and one audit record per turn', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { manager, second, employee } = await seed(pools);
    for (let revision = 1; revision <= 10; revision++) {
      const edit = { ...assignment, expectedRevision: revision, targetId: employee.id, shiftFrom: 100 + revision };
      const operations = await Promise.all([
        changeMembership(runtime, manager.handle, property, edit),
        changeMembership(runtime, second.handle, property, { ...edit, role: 'receiver' })
      ]);
      assert.deepEqual(operations.map(o => o.kind).sort(), ['changed', 'conflict']);
      const { rows } = await admin.query(`
        SELECT h.actor_id, h.resulting, h.previous, g.can_assign, g.can_accept, g.revision
        FROM jiwar.staff_grant_history h JOIN jiwar.staff_grants g
          USING (org_id,property_id,department_id,subject_id,revision)`);
      assert.equal(rows.length, 1);
      const row = rows[0];
      const first = operations[0].kind === 'changed';
      assert.equal(row.actor_id, first ? manager.id : second.id);
      assert.equal(row.can_assign, first);
      assert.equal(row.can_accept, !first);
      assert.equal(Number(row.revision), revision + 1);
      assert.equal(row.resulting.shiftFrom, 100 + revision);
      assert.equal(row.previous.shiftFrom, 99 + revision);
    }
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grant_history')).rowCount, 10);
  });
});

test('a failed second transfer audit rolls back both changes and the first audit', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { manager, employee } = await seed(pools);
    await admin.query("ALTER TABLE jiwar.staff_grant_history ADD CHECK (department_id <> 'maintenance')");
    const move = { ...assignment, kind: 'move', targetId: employee.id, toDepartment: 'maintenance', toRevision: 1 };
    await assert.rejects(changeMembership(runtime, manager.handle, property, move), { code: '23514' });
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grant_history')).rowCount, 0);
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grants WHERE revision <> 1')).rowCount, 0);
    assert.deepEqual(await check(runtime, employee.handle, 'housekeeping', { kind: 'fulfill' }), { kind: 'granted', value: 1 });
    assert.deepEqual(await queueEligibility(runtime, employee.handle, { ...scope, departmentId: 'maintenance' }), denied);
    assert.deepEqual(await changeMembership(runtime, manager.handle, property, { ...assignment, targetId: employee.id }), dispatch);
  });
});

test('a lost commit acknowledgement requires a fresh authorized read; the old edit cannot silently repeat', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { manager, employee } = await seed(pools);
    const edit = { ...assignment, targetId: employee.id };
    const client = await runtime.connect();
    let commits = 0;
    const query = client.query.bind(client);
    client.query = new Proxy(client.query, {
      apply(target, self, args) {
        if (args[0] !== 'COMMIT') return Reflect.apply(target, self, args);
        commits++;
        return query('COMMIT').then(() => {
          throw Object.assign(new Error('missing acknowledgement'), { code: 'EPIPE' });
        });
      }
    });
    client.release();
    assert.deepEqual(await changeMembership(runtime, manager.handle, property, edit), { kind: 'unknown' });
    assert.equal(commits, 1);
    assert.deepEqual(await changeMembership(runtime, manager.handle, property, edit), conflict);
    const view = await readMembership(runtime, manager.handle, property, employee.id, 'housekeeping');
    assert.ok(view.kind === 'found');
    assert.equal(view.membership.revision, 2);
    assert.deepEqual(view.membership.duties, ['assign']);
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grant_history')).rowCount, 1);
  }, { max: 1 });
});

test('an actual target lock wait cannot extend either the manager shift or target enrollment', async () => {
  await withDatabase(async pools => {
    const { admin, runtime } = pools;
    const { manager, second, employee } = await seed(pools);
    const pid = (await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    for (const current of [manager, second]) {
      const holder = await admin.connect();
      try {
        await holder.query('BEGIN');
        await holder.query(`SELECT 1 FROM jiwar.staff_grants WHERE property_id='east'
          AND department_id='housekeeping' AND subject_id=$1 FOR UPDATE`, [employee.id]);
        if (current === manager) {
          await admin.query(`UPDATE jiwar.staff_grants
            SET shift_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+500
            WHERE department_id='office' AND subject_id=$1`, [manager.id]);
        } else {
          await holder.query(`UPDATE jiwar.staff_grants
            SET valid_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+500
            WHERE property_id='east' AND department_id='housekeeping' AND subject_id=$1`, [employee.id]);
        }
        const change = changeMembership(runtime, current.handle, property, { ...assignment, targetId: employee.id });
        const end = Date.now() + 750;
        while (!(await holder.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS blocked', [pid])).rows[0].blocked) {
          assert.ok(Date.now() < end, 'expected a real target row wait');
        }
        await holder.query('SELECT pg_sleep(0.55)');
        await holder.query('COMMIT');
        assert.deepEqual(await change, denied);
      } finally {
        await holder.query('ROLLBACK');
        holder.release();
      }
    }
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grant_history')).rowCount, 0);
    assert.equal((await admin.query('SELECT * FROM jiwar.staff_grants WHERE revision <> 1')).rowCount, 0);
  }, { max: 2 });
});
