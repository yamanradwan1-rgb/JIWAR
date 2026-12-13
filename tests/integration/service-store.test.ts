import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool, PoolClient } from 'pg';
import { withGuestScope } from '../../packages/database/src/scope.ts';
import { submitServiceRequest } from '../../modules/service-requests/index.ts';
import type { GuestScope, ServiceRequestStore } from '../../modules/service-requests/index.ts';
import * as adapter from '../../modules/service-requests/infrastructure/postgres.ts';
import { withDatabase } from './database.ts';

const scope = { organizationId: 'a', propertyId: 'east', subjectId: 'guest', stayId: 'stay' };
const command = {
  version: 1, draftId: 'draft', draftRevision: 1, operationKey: 'op',
  serviceId: 'extra-towels', quantity: 2, reviewRevision: 'catalog-1', note: 'أ · two 🌼'
} as const;

// These facts exist only inside this synthetic database. Production needs real grant,
// occupancy, catalog and routing adapters, not this projection or a guest-provided scope.
async function seed(admin: Pool) {
  await admin.query(`
    INSERT INTO jiwar.organizations(org_id) VALUES ('a'), ('b');
    INSERT INTO jiwar.properties(org_id,property_id,timezone)
      SELECT org_id,p,'Asia/Amman' FROM jiwar.organizations CROSS JOIN unnest(ARRAY['east','west']) p;
    CREATE TABLE jiwar.test_access AS
      SELECT org_id, property_id, s AS stay_id, 'guest'::text AS subject_id, true AS active, 1234 AS price
      FROM jiwar.properties CROSS JOIN unnest(ARRAY['stay','next']) s;
    GRANT SELECT, UPDATE(active) ON jiwar.test_access TO jiwar_runtime;
    INSERT INTO jiwar.service_drafts(org_id,property_id,stay_id,subject_id,draft_id)
      SELECT org_id,property_id,stay_id,subject_id,'draft' FROM jiwar.test_access;
  `);
}

async function currentFacts(client: PoolClient, who: GuestScope) {
  const { rows } = await client.query<{ price: number }>(`
    SELECT price FROM jiwar.test_access
    WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 AND subject_id=$4 AND active FOR SHARE
  `, [who.organizationId, who.propertyId, who.stayId, who.subjectId]);
  const row = rows[0];
  return {
    now: 1000,
    grant: row ? { scope: who, validFrom: 0, validUntil: 2000 } : null,
    offer: row ? {
      serviceId: 'towels', departmentId: 'housekeeping', staffed: true,
      opensAt: 500, closesAt: 1500, maxQuantity: 4, maxNoteUnits: 200,
      unitPriceMinor: row.price, currency: 'JOD', reviewRevision: 'catalog-1'
    } : null
  };
}

async function totals(reader: Pool | PoolClient) {
  const result = await reader.query(`
    SELECT (SELECT count(*)::int FROM jiwar.service_requests) AS requests,
      (SELECT count(*)::int FROM jiwar.service_keys) AS keys,
      (SELECT count(*)::int FROM jiwar.service_history) AS events,
      (SELECT count(*)::int FROM jiwar.service_outbox) AS outgoing`);
  return result.rows[0];
}

test('commit one reviewed snapshot, event and outbox; replay unchanged across restart and reject revoked grants', async () => {
  await withDatabase(async ({ admin, runtime, restart }) => {
    await seed(admin);
    const store = adapter.createPostgresServiceRequestStore(runtime, currentFacts);
    const first = await submitServiceRequest(store, scope, command);
    assert.ok(first.kind === 'created');
    const { reference } = first.receipt;
    assert.ok(reference.trim());
    assert.deepEqual(first.receipt, {
      reference, version: 1, status: 'new', quantity: 2, unitPriceMinor: 1234, totalMinor: 2468, currency: 'JOD'
    });
    const { rows } = await admin.query(`
      SELECT r.reference, r.service_id, r.department_id, r.note, r.draft_revision, r.review_revision,
        r.created_at_ms, r.total_minor, h.state, h.actor_kind, h.version, o.ready_at_ms
      FROM jiwar.service_requests r
      JOIN jiwar.service_history h USING(org_id,property_id,stay_id,subject_id,reference)
      JOIN jiwar.service_outbox o USING(org_id,property_id,stay_id,subject_id,event_id)`);
    assert.deepEqual(rows, [{
      reference, service_id: 'towels', department_id: 'housekeeping', note: 'أ · two 🌼',
      draft_revision: '1', review_revision: 'catalog-1', created_at_ms: '1000', total_minor: '2468',
      state: 'new', actor_kind: 'guest', version: '1', ready_at_ms: '1000'
    }]);
    const reopened = await restart();
    await reopened.admin.query('UPDATE jiwar.test_access SET price = 2000');
    const resumed = adapter.createPostgresServiceRequestStore(reopened.runtime, currentFacts);
    assert.deepEqual(await submitServiceRequest(resumed, scope, command), { kind: 'replayed', receipt: first.receipt });
    assert.deepEqual(await submitServiceRequest(resumed, scope, { ...command, quantity: 1 }), { kind: 'conflict' });
    await reopened.admin.query('UPDATE jiwar.test_access SET active = false');
    assert.deepEqual(await submitServiceRequest(resumed, scope, command), { kind: 'denied', reason: 'not_authorized' });
    assert.deepEqual(await totals(reopened.admin), { requests: 1, keys: 1, events: 1, outgoing: 1 });
  });
});

test('equal identifiers in four properties remain independent; no disclosure to a replacement stay', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await seed(admin);
    const store = adapter.createPostgresServiceRequestStore(runtime, currentFacts);
    const identifiers = new Set<string>();
    for (const organizationId of ['a', 'b']) {
      for (const propertyId of ['east', 'west']) {
        const active = { ...scope, organizationId, propertyId };
        const result = await submitServiceRequest(store, active, command);
        assert.ok(result.kind === 'created');
        identifiers.add(result.receipt.reference);
        await withGuestScope(runtime, active, async client => {
          assert.deepEqual(await totals(client), { requests: 1, keys: 1, events: 1, outgoing: 1 });
          const rows = await client.query('SELECT reference FROM jiwar.service_requests');
          assert.deepEqual(rows.rows, [{ reference: result.receipt.reference }]);
        });
      }
    }
    assert.equal(identifiers.size, 4);
    const moved = await withGuestScope(runtime, scope, client =>
      client.query("UPDATE jiwar.service_drafts SET revision=2 WHERE property_id='west'"));
    assert.equal(moved.rowCount, 0);
    await assert.rejects(withGuestScope(runtime, scope, client => client.query(
      "UPDATE jiwar.service_requests SET quantity=1")), { code: '42501' });
    await assert.rejects(withGuestScope(runtime, scope, client => client.query(`
      INSERT INTO jiwar.service_outbox(org_id,property_id,stay_id,subject_id,event_id,ready_at_ms)
      VALUES ('a','west','stay','guest',gen_random_uuid(),1000)`)), { code: '42501' });
    await assert.rejects(withGuestScope(runtime, scope, client => client.query(`
      INSERT INTO jiwar.service_outbox(org_id,property_id,stay_id,subject_id,event_id,ready_at_ms)
      VALUES ('a','east','stay','guest',gen_random_uuid(),1000)`)), { code: '23503' });
    const invisible = { requests: 0, keys: 0, events: 0, outgoing: 0 };
    const replacement = { ...scope, stayId: 'next' };
    assert.deepEqual(await submitServiceRequest(store, replacement, command), { kind: 'conflict' });
    assert.deepEqual(await withGuestScope(runtime, replacement, totals), invisible);
    await admin.query("UPDATE jiwar.test_access SET active=false WHERE stay_id='next'");
    assert.deepEqual(await submitServiceRequest(store, replacement, command), { kind: 'denied', reason: 'not_authorized' });
    assert.deepEqual(await withGuestScope(runtime, { ...scope, subjectId: 'other' }, totals), invisible);
    assert.deepEqual(await totals(runtime), invisible);
    assert.deepEqual(await totals(admin), { requests: 4, keys: 4, events: 4, outgoing: 4 });
  }, { max: 1 });
});

test('interruption before commit leaves no row, event or key; stale review and stale draft also leave none', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await seed(admin);
    const store = adapter.createPostgresServiceRequestStore(runtime, currentFacts);
    const none = { requests: 0, keys: 0, events: 0, outgoing: 0 };
    const interrupted: ServiceRequestStore = {
      transact: (who, intent, apply) => store.transact(who, intent, async tx => {
        assert.equal((await apply(tx)).kind, 'created');
        assert.deepEqual(await totals(admin), none);
        throw new Error('interruption before commit');
      })
    };
    await assert.rejects(submitServiceRequest(interrupted, scope, command), /interruption before commit/);
    for (const update of [{ reviewRevision: 'old' }, { draftRevision: 2 }, { draftId: 'missing' }]) {
      assert.deepEqual(await submitServiceRequest(store, scope, { ...command, ...update }), { kind: 'review_required' });
    }
    assert.deepEqual(await totals(admin), none);
    assert.equal((await submitServiceRequest(store, scope, command)).kind, 'created');
  });
});

test('a real commit with a lost acknowledgement is unknown until an authorized retry finds its receipt', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await seed(admin);
    let reads = 0;
    const uncertain = adapter.createPostgresServiceRequestStore(runtime, async (client, who) => {
      reads++;
      const query = client.query.bind(client);
      client.query = new Proxy(client.query, {
        apply(target, self, args) {
          if (args[0] !== 'COMMIT') return Reflect.apply(target, self, args);
          return query('COMMIT').then(() => {
            throw Object.assign(new Error('missing acknowledgement'), { code: 'EPIPE' });
          });
        }
      });
      return currentFacts(client, who);
    });
    assert.deepEqual(await submitServiceRequest(uncertain, scope, command), { kind: 'unknown' });
    assert.equal(reads, 1);
    const { rows } = await admin.query('SELECT reference FROM jiwar.service_requests');
    assert.equal(rows.length, 1);
    const expected = { requests: 1, keys: 1, events: 1, outgoing: 1 };
    assert.deepEqual(await totals(admin), expected);
    const recovered = adapter.createPostgresServiceRequestStore(runtime, currentFacts);
    const replay = await submitServiceRequest(recovered, scope, command);
    assert.ok(replay.kind === 'replayed');
    assert.equal(replay.receipt.reference, rows[0].reference);
    assert.deepEqual(await totals(admin), expected);
  }, { max: 1 });
});

test('two clients: 10 retries, 10 alternative keys and 10 distinct drafts competing for one key', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await seed(admin);
    await admin.query(`
      INSERT INTO jiwar.service_drafts(org_id,property_id,stay_id,subject_id,draft_id)
      SELECT 'a','east','stay','guest','race-' || n FROM generate_series(1,40) n`);
    let expectedKeys = 0;
    for (let n = 1; n <= 30; n++) {
      const draft = { ...command, draftId: 'race-' + n, operationKey: 'submit-' + n };
      const key = n > 10 && n <= 20 ? 'alternative-' + n : draft.operationKey;
      const other = { ...draft, operationKey: key, draftId: n > 20 ? 'race-' + (n + 10) : draft.draftId };
      let checks = 0;
      const sessions = new Set<number>();
      const actual = adapter.createPostgresServiceRequestStore(runtime, async (client, who) => {
        const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
        assert.ok(rows[0]);
        sessions.add(rows[0].pid);
        checks++;
        return currentFacts(client, who);
      });
      // Hold both sessions after reading the empty ledger, before either writes.
      let arrivals = 0;
      let release!: () => void;
      const barrier = new Promise<void>(resolve => { release = resolve; });
      const racing: ServiceRequestStore = {
        transact: (who, intent, apply) => actual.transact(who, intent, async tx => {
          if (++arrivals === 2) release();
          await barrier;
          return apply(tx);
        })
      };
      const [a, b] = await Promise.all([
        submitServiceRequest(racing, scope, draft),
        submitServiceRequest(racing, scope, other)
      ]).finally(() => release());
      if (n <= 20) {
        assert.deepEqual([a.kind, b.kind].sort(), ['created', 'replayed']);
        assert.ok('receipt' in a && 'receipt' in b);
        assert.deepEqual(a.receipt, b.receipt);
      } else {
        const [winner, loser, expected] = a.kind === 'created' ? [a, b, draft] : [b, a, other];
        assert.ok(winner.kind === 'created');
        assert.deepEqual(loser, { kind: 'conflict' });
        const { rows } = await admin.query(`
          SELECT r.draft_id, r.reference FROM jiwar.service_requests r
          JOIN jiwar.service_keys k USING (org_id,property_id,stay_id,subject_id,reference)
          JOIN jiwar.service_history h USING (org_id,property_id,stay_id,subject_id,reference)
          JOIN jiwar.service_outbox o USING (org_id,property_id,stay_id,subject_id,event_id)
          WHERE k.operation_key=$1`, [key]);
        assert.deepEqual(rows, [{ draft_id: expected.draftId, reference: winner.receipt.reference }]);
      }
      assert.ok(sessions.size >= 2);
      assert.equal(checks, 3);
      assert.deepEqual(await submitServiceRequest(actual, scope, { ...draft, operationKey: key, quantity: 3 }),
        { kind: 'conflict' });
      expectedKeys += draft.operationKey === key ? 1 : 2;
      assert.deepEqual(await totals(admin), { requests: n, keys: expectedKeys, events: n, outgoing: n });
    }
    assert.deepEqual(await totals(admin), { requests: 30, keys: 40, events: 30, outgoing: 30 });
  });
});

test('a grant revoked while a confirmation is queued cannot create a request', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await seed(admin);
    const writer = await admin.connect();
    let committed = false;
    try {
      await writer.query('BEGIN; UPDATE jiwar.test_access SET active=false');
      let signal!: (pid: number) => void;
      const waiting = new Promise<number>(resolve => { signal = resolve; });
      const observed = adapter.createPostgresServiceRequestStore(runtime, async (client, who) => {
        const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
        assert.ok(rows[0]);
        signal(rows[0].pid);
        return currentFacts(client, who);
      });
      const pending = submitServiceRequest(observed, scope, command);
      const pid = await Promise.race([waiting, pending.then(() => assert.fail('unexpected early completion'))]);
      const deadline = Date.now() + 750;
      let blocked = false;
      do {
        const result = await writer.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS waited', [pid]);
        blocked = result.rows[0].waited;
      } while (!blocked && Date.now() < deadline);
      await writer.query('COMMIT');
      committed = true;
      assert.deepEqual(await pending, { kind: 'denied', reason: 'not_authorized' });
      assert.ok(blocked);
      assert.deepEqual(await totals(admin), { requests: 0, keys: 0, events: 0, outgoing: 0 });
    } finally {
      if (!committed) await writer.query('ROLLBACK');
      writer.release();
    }
  });
});
