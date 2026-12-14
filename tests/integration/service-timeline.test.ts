import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { withDatabase } from './database.ts';
import { staff } from './office-lab.ts';
import { staffQueue, changeServiceTask } from '../../modules/service-requests/index.ts';

const unit = { organizationId: 'sea', propertyId: 'resort', departmentId: 'housekeeping' };
type Pools = { admin: Pool; issuer: Pool; runtime: Pool };

// Two organizations and two properties deliberately share a reference. Only
// the original department can inspect its committed actions, not a namesake.
async function setup({ admin, issuer, runtime }: Pools) {
  const reference = randomUUID();
  await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'), ('river');
    INSERT INTO jiwar.properties VALUES ('sea','resort','UTC'), ('sea','bay','UTC'), ('river','resort','UTC');
    INSERT INTO jiwar.rooms(org_id,property_id,label) SELECT org_id,property_id,'101' FROM jiwar.properties;
    INSERT INTO jiwar.stays(org_id,property_id,room_id,state,starts_at_ms,ends_at_ms)
      SELECT org_id,property_id,room_id,'active',0,9999999999999 FROM jiwar.rooms;
    INSERT INTO jiwar.service_drafts(org_id,property_id,stay_id,subject_id,draft_id)
      SELECT org_id,property_id,stay_id::text,gen_random_uuid()::text,'draft' FROM jiwar.stays`);
  await admin.query(`INSERT INTO jiwar.service_requests(org_id,property_id,stay_id,subject_id,reference,
      draft_id,draft_revision,original_key,fingerprint,service_id,review_revision,department_id,
      quantity,note,unit_price_minor,currency,created_at_ms)
    SELECT org_id,property_id,stay_id,subject_id,$1,draft_id,1,'key',repeat('a',64),'towels','1',
      'housekeeping',2,'private note',125,'JOD',1234 FROM jiwar.service_drafts`, [reference]);
  await admin.query(`INSERT INTO jiwar.service_history(org_id,property_id,stay_id,subject_id,reference,
      version,state,actor_kind,department_id,created_at_ms)
      SELECT org_id,property_id,stay_id,subject_id,reference,1,'new','guest',department_id,created_at_ms
      FROM jiwar.service_requests;
    INSERT INTO jiwar.service_outbox SELECT org_id,property_id,stay_id,subject_id,event_id,created_at_ms
      FROM jiwar.service_history;
    DO $fixture$ DECLARE hotel record; BEGIN
      FOR hotel IN SELECT org_id,property_id FROM jiwar.properties LOOP
        PERFORM set_config('jiwar.org_id',hotel.org_id,true), set_config('jiwar.property_id',hotel.property_id,true);
        INSERT INTO jiwar.service_destinations SELECT org_id,property_id,reference,room_id,1,label,'Towels','مناشف'
          FROM jiwar.service_requests JOIN jiwar.rooms USING(org_id,property_id)
          WHERE org_id=hotel.org_id AND property_id=hotel.property_id;
      END LOOP;
    END $fixture$`);

  async function enroll(dispatch: boolean, scope = unit) {
    const s = await staff(admin, issuer, true, scope.organizationId);
    await admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill)
      VALUES ($1,$2,$3,$4,1,true,0,9999999999999,0,9999999999999,$5,$5,$6)`,
    [scope.organizationId,scope.propertyId,scope.departmentId,s.id,dispatch,!dispatch]);
    const handle = s.cookie.slice(s.cookie.indexOf('=')+1);
    return {
      id: s.id,
      read: (query: unknown = { reference, includeHistory: true }) => staffQueue(runtime, handle, scope, query),
      act: (command: unknown) => changeServiceTask(runtime, handle, scope, command)
    };
  }
  const manager = await enroll(true), first = await enroll(false), second = await enroll(false);
  const inspect = async (staffer = manager) => {
    const result = await staffer.read();
    assert.ok(result.kind === 'queue' && !result.more && result.items.length === 1);
    const item = result.items[0];
    assert.ok(item?.kind === 'task' && item.history);
    return item.history;
  };
  const command = (type: string, expectedVersion: number) => ({ reference, type, expectedVersion, operationId: randomUUID() });
  const assign = (v: number, target = first) => ({ ...command('assign', v), targetId: target.id,
    targetRevision: 1, ...(v > 1 ? { reason: 'rotation' } : {}) });
  return { reference, manager, first, second, inspect, enroll, command, assign };
}

test('history reflects real actions, not only status changes, and preserves scope across reassignment', async () => {
  await withDatabase(async p => {
    const { manager, first, second, inspect, reference, command, assign, enroll } = await setup(p);
    const original = await inspect();
    assert.deepEqual(original, { version: 1, earlier: false, steps: [
      { version: 1, actor: 'guest', action: 'submitted', at: 1234, status: 'new', department: unit.departmentId }
    ] });
    const initial = assign(1);
    assert.equal((await manager.act(initial)).kind, 'changed');
    assert.equal((await manager.act(initial)).kind, 'replayed');
    assert.deepEqual(await inspect(first), await inspect());
    assert.equal((await manager.act(command('accept', 2))).kind, 'changed');
    assert.equal((await manager.act(assign(3, second))).kind, 'changed');
    const old = await first.read();
    assert.ok(old.kind === 'queue' && !old.items.length);
    assert.equal((await second.act(command('start', 4))).kind, 'changed');
    const endShift = (at: number) => p.admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=$1
      WHERE org_id='sea' AND property_id='resort' AND department_id='housekeeping' AND subject_id=$2`, [at, second.id]);
    await endShift(1);
    const review = await manager.read();
    assert.ok(review.kind === 'queue');
    assert.deepEqual(review.items, [{ kind: 'review_required', reference, status: 'in_progress', version: 5, createdAt: 1234 }]);
    assert.deepEqual(await second.read(), { kind: 'denied' });
    await endShift(9999999999999);
    assert.equal((await second.act({ ...command('complete', 5), delivered: true })).kind, 'changed');

    // Independent observation: all committed commands, including both
    // assignments with unchanged state. No identity or note is a step.
    const witness = await p.admin.query(`SELECT version::int, state status, command AS action,
      'staff' actor, department_id department, created_at_ms::float8 AS at
      FROM jiwar.service_task_events WHERE org_id='sea' AND property_id='resort' AND reference=$1
      ORDER BY version`, [reference]);
    assert.deepEqual(witness.rows.map(r => r.action), ['assign','accept','assign','start','complete']);
    const full = await inspect();
    assert.deepEqual(full, { version: 6, earlier: false, steps: [...original.steps, ...witness.rows] });
    assert.deepEqual(await inspect(second), full);
    const plain = await manager.read({ reference }), detailed = await manager.read();
    assert.ok(plain.kind === 'queue' && detailed.kind === 'queue');
    assert.deepEqual(detailed.items, [{ ...plain.items[0], history: full }]);
    const queue = await manager.read({ status: 'completed' });
    assert.ok(queue.kind === 'queue');
    assert.deepEqual(queue.items, plain.items);
    for (const scope of [{ ...unit, propertyId: 'bay' }, { ...unit, organizationId: 'river' }]) {
      assert.deepEqual(await inspect(await enroll(true, scope)), original);
    }
    const other = await (await enroll(true, { ...unit, departmentId: 'maintenance' })).read();
    assert.ok(other.kind === 'queue' && !other.items.length);
  });
});

test('newest 64 chronological steps, explicit truncation, no synthetic reconstruction of a missing event', async () => {
  await withDatabase(async p => {
    const { manager, first, second, inspect, assign, command, reference } = await setup(p);
    assert.equal((await manager.act(command('accept', 1))).kind, 'changed');
    for (let v = 2; v <= 67; v++) {
      assert.equal((await manager.act(assign(v, v % 2 ? first : second))).kind, 'changed');
      if (v === 63) {
        const exact = await inspect();
        assert.equal(exact.earlier, false);
        assert.equal(exact.steps.length, 64);
        assert.equal(exact.steps[0]?.action, 'submitted');
      }
    }
    const cut = await inspect();
    assert.equal(cut.version, 68);
    assert.equal(cut.earlier, true);
    assert.deepEqual(cut.steps.map(s => s.version), Array.from({ length: 64 }, (_, i) => i+5));
    assert.ok(cut.steps.every(s => s.action === 'assign' && s.actor === 'staff' && s.status === 'accepted'));
    // A damaged prefix must not look like intentional truncation. Simulate
    // an independently missing scoped event, then restore before testing a gap.
    const route = (department: string) => p.admin.query(`UPDATE jiwar.service_task_events SET department_id=$1
      WHERE org_id='sea' AND property_id='resort' AND reference=$2 AND version=3`, [department, reference]);
    await route('maintenance');
    assert.deepEqual(await manager.read(), { kind: 'unavailable' });
    await route('housekeeping');
    assert.deepEqual(await inspect(), cut);
    await p.admin.query(`DELETE FROM jiwar.service_task_outbox b USING jiwar.service_task_events e
      WHERE b.org_id=e.org_id AND b.property_id=e.property_id AND b.event_id=e.event_id
        AND e.org_id='sea' AND e.property_id='resort' AND e.reference=$1 AND e.version=30`, [reference]);
    assert.equal((await p.admin.query(`DELETE FROM jiwar.service_task_events
      WHERE org_id='sea' AND property_id='resort' AND reference=$1 AND version=30`, [reference])).rowCount, 1);
    assert.deepEqual(await manager.read(), { kind: 'unavailable' });
  });
});

test('a detail read waits for the actual committed version, rechecks shift and strips departed rooms', async () => {
  await withDatabase(async p => {
    const { manager, first, reference, assign, inspect, enroll } = await setup(p);
    const hold = await p.admin.connect();
    const waiting = async (blocker: number) => {
      const limit = Date.now()+700;
      while (Date.now() < limit) {
        // Separate statement snapshots see runtime sessions opened after BEGIN.
        const locked = await p.admin.query('SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))', [blocker]);
        if (locked.rowCount) return Number(locked.rows[0].pid);
        await hold.query('SELECT pg_sleep(0.005)');
      }
      assert.fail('expected an observed database wait');
    };
    try {
      const observer = (await hold.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await hold.query('BEGIN; LOCK TABLE jiwar.service_task_outbox IN SHARE MODE');
      const writing = manager.act(assign(1));
      const writer = await waiting(observer);
      const reading = first.read();
      await waiting(writer);
      await hold.query('COMMIT');
      assert.equal((await writing).kind, 'changed');
      const result = await reading;
      assert.ok(result.kind === 'queue');
      const item = result.items[0];
      assert.ok(item?.kind === 'task' && item.assignedToMe && item.version === 2);
      assert.deepEqual(item.history, await inspect());

      await hold.query("BEGIN; SELECT 1 FROM jiwar.stays WHERE org_id='sea' AND property_id='resort' FOR UPDATE");
      await p.admin.query(`UPDATE jiwar.staff_grants
        SET shift_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+450
        WHERE subject_id=$1 AND department_id='housekeeping'`, [first.id]);
      const late = first.read();
      await waiting(observer);
      await hold.query('SELECT pg_sleep(0.5); COMMIT');
      assert.deepEqual(await late, { kind: 'denied' });
    } finally {
      await hold.query('ROLLBACK');
      hold.release();
    }

    // Movement, departure or a missing origin must not yield a partial history.
    for (const change of [
      "UPDATE jiwar.stays SET occupancy=2 WHERE org_id='sea' AND property_id='resort'",
      "UPDATE jiwar.stays SET occupancy=1,state='closed' WHERE org_id='sea' AND property_id='resort'",
      `UPDATE jiwar.stays SET state='active' WHERE org_id='sea' AND property_id='resort';
       DELETE FROM jiwar.service_outbox WHERE org_id='sea' AND property_id='resort';
       DELETE FROM jiwar.service_history WHERE org_id='sea' AND property_id='resort'`
    ]) {
      await p.admin.query(change);
      const detail = await manager.read(), plain = await manager.read({ reference });
      assert.ok(detail.kind === 'queue' && plain.kind === 'queue');
      assert.deepEqual(detail.items, plain.items);
      assert.deepEqual(detail.items, [{ kind: 'review_required', reference, status: 'new', version: 2, createdAt: 1234 }]);
    }
    assert.equal((await inspect(await enroll(true, { ...unit, organizationId: 'river' }))).version, 1);
  });
});
