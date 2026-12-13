import { Client } from 'pg';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate } from '../../packages/database/src/migrate.ts';
import { withGuestScope } from '../../packages/database/src/scope.ts';
import { withDatabase } from './database.ts';

const a = { organizationId: 'one', propertyId: 'same', stayId: 'night', subjectId: 'sam' };
const b = { ...a, organizationId: 'two' };

test('empty boot, scoped reads, lock failure, pool reuse and durable restart', async () => {
  await withDatabase(async ({ admin, runtime, restart }) => {
    await admin.query("INSERT INTO jiwar.organizations(org_id) VALUES ('one'), ('two')");
    await admin.query(`INSERT INTO jiwar.properties(org_id,property_id,timezone) VALUES
      ('one','same','Asia/Amman'),('one','other','Asia/Amman'),('two','same','UTC')`);
    const read = 'SELECT org_id, property_id, timezone, pg_backend_pid() AS pid FROM jiwar.properties';
    const get = (scope: typeof a) => withGuestScope(runtime, scope, async client => {
      const { rows } = await client.query(read);
      assert.equal(rows.length, 1);
      return rows[0];
    });
    const first = await get(a);
    assert.equal(first.org_id, 'one');
    assert.equal(first.timezone, 'Asia/Amman');
    assert.equal((await runtime.query(read)).rowCount, 0);
    const second = await get(b);
    assert.equal(second.org_id, 'two');
    assert.equal(second.pid, first.pid);
    await assert.rejects(get({ ...a, subjectId: '' }));
    await assert.rejects(withGuestScope(admin, a, async () => assert.fail('owner cannot be runtime')), /runtime role/);
    await assert.rejects(withGuestScope(runtime, a, async tx => {
      await tx.query("UPDATE jiwar.properties SET timezone = 'UTC'");
    }), { code: '42501' });
    assert.equal((await runtime.query(read)).rowCount, 0);
    await withGuestScope(runtime, a, async tx => {
      await tx.query('SAVEPOINT local_change');
      await tx.query("SELECT set_config('jiwar.property_id', 'other', true)");
      await tx.query('ROLLBACK TO local_change');
      assert.equal((await tx.query(read)).rows[0].property_id, 'same');
    });
    assert.equal((await runtime.query(read)).rowCount, 0);
    const lock = await admin.connect();
    try {
      await lock.query('BEGIN; LOCK TABLE jiwar.properties IN ACCESS EXCLUSIVE MODE');
      await assert.rejects(get(b), { code: '55P03' });
    } finally {
      await lock.query('ROLLBACK');
      lock.release();
    }
    assert.equal((await get(a)).pid, first.pid);
    assert.deepEqual(await migrate(admin), []);
    const next = await restart();
    assert.equal((await next.admin.query(read)).rowCount, 3);
    assert.equal((await next.runtime.query(read)).rowCount, 0);
    assert.equal((await withGuestScope(next.runtime, b, tx => tx.query(read))).rows[0].org_id, 'two');
  }, { max: 1 });
});

test('known rolled-back operations may retry, unexpected application errors never do', async () => {
  await withDatabase(async ({ runtime }) => {
    let countApplication = 0;
    await assert.rejects(withGuestScope(runtime, a, async () => {
      countApplication++;
      throw Object.assign(new Error('not from PostgreSQL'), { code: '40001' });
    }), /not from PostgreSQL/);
    assert.equal(countApplication, 1);
    for (const [code, constraint, expected] of [
      ['40001', '', 3], ['40P01', '', 3], ['23505', 'named', 3], ['23505', 'unknown', 1],
      ['08006', '', 1], ['XX000', '', 1],
    ] as const) {
      let count = 0;
      const failing = withGuestScope(runtime, a, async tx => {
        count++;
        // Synthetic error codes only, sent by a real test backend.
        await tx.query(`DO $block$ BEGIN
          RAISE EXCEPTION USING MESSAGE = 'no write', ERRCODE = '${code}', CONSTRAINT = '${constraint}';
        END $block$`);
      }, ['named']);
      await assert.rejects(failing, /no write/);
      assert.equal(count, expected);
    }
  });
});

test('an acknowledgement lost after a real commit neither retries nor returns apparent success', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await admin.query(`CREATE TABLE public.receipts (n int PRIMARY KEY);
      GRANT INSERT ON public.receipts TO jiwar_runtime`);
    let calls = 0;
    let originalPid = -1;
    const pending = withGuestScope(runtime, a, async client => {
      calls++;
      originalPid = (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
      await client.query('INSERT INTO public.receipts VALUES(1)');
      const query = client.query.bind(client);
      client.query = new Proxy(client.query, {
        apply(target, self, args) {
          if (args[0] !== 'COMMIT') return Reflect.apply(target, self, args);
          return query('COMMIT').then(() => {
            throw Object.assign(new Error('synthetic missing acknowledgement'), { code: 'EPIPE' });
          });
        }
      });
      return 'created';
    });
    await assert.rejects(pending, { name: 'CommitUncertain' });
    assert.equal(calls, 1);
    assert.equal((await admin.query('SELECT * FROM public.receipts')).rowCount, 1);
    assert.notEqual((await runtime.query('SELECT pg_backend_pid() AS pid')).rows[0].pid, originalPid);
  }, { max: 1 });
});

test('a swallowed SQL failure never becomes acknowledgement; reject drift in applied history', async () => {
  await withDatabase(async ({ admin, runtime }) => {
    await assert.rejects(withGuestScope(runtime, a, async client => {
      await client.query('SELECT 1/0').catch(() => undefined);
      return 'created';
    }), /rolled back/);
    await assert.rejects(withGuestScope(runtime, { ...a, organizationId: '\ud800' },
      async () => 'invalid'), /Incomplete guest scope/);
    await admin.query("UPDATE jiwar.migrations SET digest = 'changed' WHERE filename = '001_tenancy.sql'");
    await assert.rejects(migrate(admin), /history differs/);
    assert.equal((await admin.query("SELECT * FROM jiwar.migrations WHERE digest = 'changed'")).rowCount, 1);
  });
});

test('disposable server waits for a slow client to close without interrupting the session',async()=>{
  const failures:unknown[]=[];
  let closed:Promise<void>|undefined;
  await withDatabase(async({runtime})=>{
    // A Pool can resolve end() while an idle client's final handshake is still
    // in flight. Keep one independent lab connection alive through that window.
    const peer=new Client(runtime.options);
    peer.on('error',error=>failures.push(error.message));
    await peer.connect();
    closed=new Promise<void>((resolve,reject)=>{
      setTimeout(()=>peer.end().then(resolve,reject),250);
    });
  });
  await closed;
  assert.deepEqual(failures,[]);
});
