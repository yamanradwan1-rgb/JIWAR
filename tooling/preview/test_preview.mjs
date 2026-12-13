// Run with node --test --test-reporter=tap tooling/preview/test_preview.mjs.
// The two byte pins below were computed independently, outside the fixture producer.
import assert from 'node:assert/strict';
import test from 'node:test';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reviewedInput } from './policy.mjs';
import { setImmediate as turn } from 'node:timers/promises';
import { ORIGIN, SESSION_MS } from './switch.mjs';
import { mini } from './fixture.mjs';

const hashes = Object.freeze({
  A: '40d925f050fa6795f7feaa34ead71a965886af7d4a33b54908a898ff2f6fb1dc',
  B: '2f809756d28700d428a0e25f2da8527d886ea459648aec7018626bc60cf3c2e3',
});
const info = (name, generation) => ({ revision: 'mini-' + name, generation, artifact: hashes[name] });
const path = '/guest/services/extra-towels';
const asset = '/assets/lab.css';
const url = p => ORIGIN + p;
const read = (slot, session, p = path) => slot.viewer.read(session, 'GET', url(p));
function denied(response, code) {
  assert.equal(response.status, code);
  assert.equal(response.body.length, 0);
  assert.equal(response.headers['cache-control'], 'private, no-store');
  assert.equal(Object.keys(response.headers).filter(h => h.startsWith('x-w03')).length, 0);
}
function stage(f, name, generation, schema) {
  f.select(name, generation, schema);
  const result = f.slot.prepare();
  assert.equal(result.code, 'STAGED');
  assert.equal(typeof result.ticket, 'symbol');
  return result.ticket;
}
function initial() {
  const f = mini(hashes);
  assert.equal(f.slot.commit(stage(f, 'A', 1)), 'PROMOTED');
  return f;
}
function visible(f, name, generation, state = 'SERVING') {
  const session = f.slot.open(f.member);
  assert.equal(typeof session, 'symbol');
  assert.equal(f.slot.viewer.info(session).state, state);
  assert.deepEqual(f.slot.viewer.info(session).actual, info(name, generation));
  for (const route of [path, asset, '/index.html', '/']) {
    const response = read(f.slot, session, route);
    assert.equal(response.status, 200);
    assert.equal(response.headers['x-w03-revision'], 'mini-' + name);
    assert.equal(response.headers['x-w03-generation'], String(generation));
    assert.equal(response.headers['x-w03-artifact'], hashes[name]);
    assert.equal(response.headers['x-w03-state'], state);
    assert.equal(response.headers['x-w03-scope'], 'synthetic-local-only');
    assert.equal(response.headers['cache-control'], 'private, no-store');
    assert.ok(response.body.includes('W03 MINI ' + name));
  }
  return session;
}
function trace(t, slot) {
  const events = slot.history();
  assert.deepEqual(events.map(e => e.sequence), events.map((_, i) => i + 1));
  assert.ok(events.every(e => !e.actual || e.actual.generation <= e.wanted.generation));
  t.diagnostic(JSON.stringify({ lab: 'W03-MINI-ONLY', events }));
}

test('allow: pinned bytes, distinct sessions, no mutable public handles', t => {
  const f = initial(), s = f.slot;
  const left = visible(f, 'A', 1), right = visible(f, 'A', 1);
  assert.notEqual(left, right);
  const original = read(s, left, asset).body.toString();
  read(s, left, asset).body.fill(0);
  f.alter();
  assert.equal(read(s, right, asset).body.toString(), original);
  const head = s.viewer.read(left, 'HEAD', url(asset));
  assert.equal(head.status, 200);
  assert.equal(head.body.length, 0);
  assert.equal(head.headers['content-type'], 'text/css');
  assert.throws(() => { s.viewer.info(left).actual.generation = 42; }, TypeError);
  assert.throws(() => { s.history()[0].state = 'FALSE'; }, TypeError);
  s.history().pop();
  assert.equal(s.history().length, 4);
  assert.equal(s.end(left), true);
  assert.equal(s.end(left), false);
  denied(read(s, left), 403);
  assert.equal(read(s, right).body.toString().includes('W03 MINI A'), true);
  trace(t, s);
});

test('deny: membership, all resources, explicit routes only and no writes', () => {
  const f = mini(hashes), s = f.slot, ticket = stage(f, 'A', 1);
  const empty = s.open(f.member);
  denied(read(s, empty), 503);
  assert.equal(s.commit(ticket), 'PROMOTED');
  const session = s.open(f.member);
  denied(read(s, empty), 403);
  const blocked = ['/receipt.json', '/inventory.txt', '/artifacts.sha256', '/logs/check.log',
    '/diagnostics', '/api', '/events', '/source.js.map', '/unknown', '/guest/services?a=1', '//'];
  for (const foreign of [undefined, null, 'member', true, { generation: 1 }, ticket, Symbol(), s.info()]) {
    assert.equal(s.open(foreign), null);
    assert.equal(s.viewer.info(foreign), null);
    for (const p of [...blocked, '/', path, asset]) denied(read(s, foreign, p), 403);
  }
  for (const p of blocked) denied(read(s, session, p), 404);
  for (const address of ['https://alt.invalid/', ORIGIN + '.invalid/', null, {}, '/']) {
    denied(s.viewer.read(session, 'GET', address), 404);
  }
  for (const method of ['POST', 'PATCH', 'DELETE', 'OPTIONS', undefined]) {
    denied(s.viewer.read(session, method, url('/')), 405);
  }
});

test('deny: inclusive expiry, membership withdrawal and pending work', t => {
  const f = initial(), s = f.slot, session = visible(f, 'A', 1);
  f.tick(SESSION_MS - 1);
  assert.equal(read(s, session).status, 200);
  f.tick(SESSION_MS);
  denied(read(s, session), 403);
  const next = s.open(f.member), other = s.open(f.member), ticket = stage(f, 'B', 2);
  assert.equal(s.withdraw(), 'WITHDRAWN');
  for (const key of [session, next, other]) {
    denied(read(s, key), 403);
    denied(read(s, key, asset), 403);
    assert.equal(s.viewer.info(key), null);
  }
  assert.equal(s.open(f.member), null);
  assert.equal(s.commit(ticket), 'FENCED');
  assert.equal(s.prepare().code, 'FENCED');
  assert.equal(s.info().actual, null);
  assert.equal(s.info().sessions, 0);
  assert.equal(s.info().state, 'CLOSED');
  trace(t, s);
});

test('deny: regressed or unavailable session clock closes the slot', () => {
  for (const bad of [9, NaN, Infinity, null, Number.MAX_SAFE_INTEGER]) {
    const f = initial();
    f.tick(10);
    const session = f.slot.open(f.member);
    f.tick(bad);
    denied(read(f.slot, session), 403);
    assert.equal(f.slot.info().withdrawn, true);
    f.tick(11);
    assert.equal(f.slot.open(f.member), null);
  }
});

test('deny: a prior digest or a broad generation is not a permit', () => {
  const f = mini({ ...hashes, A: hashes.B });
  f.select('A', 1);
  assert.deepEqual(f.slot.prepare(), { code: 'EVIDENCE' });
  assert.equal(f.slot.info().actual, null);
  denied(read(f.slot, f.slot.open(f.member)), 503);
  for (const generation of [0, -1, 1.1, true, '3', 2 ** 53]) {
    const x = initial();
    x.select('B', generation);
    assert.equal(x.slot.prepare().code, 'PINS');
    visible(x, 'A', 1, 'UPDATE_FAILED');
  }
});

test('deny: failed or changed evidence at stage or commit retains the honest old release', t => {
  for (const action of ['alter', 'breakProof', 'forget']) for (const step of ['stage', 'commit']) {
    const f = initial(), s = f.slot;
    f.select('B', 2);
    const ticket = step === 'commit' ? s.prepare().ticket : null;
    f[action]();
    const code = step === 'stage' ? s.prepare().code : s.commit(ticket);
    assert.equal(code, action === 'forget' && step === 'stage' ? 'PINS' : 'EVIDENCE');
    const session = visible(f, 'A', 1, 'UPDATE_FAILED');
    if (action !== 'forget' || step === 'commit') {
      assert.deepEqual(s.viewer.info(session).wanted, info('B', 2));
    }
    assert.equal(s.info().serial, 1);
    assert.equal(s.commit(ticket), 'STALE');
    trace(t, s);
  }
});

test('deny: changed operator pin or reused trial never advances a staged ticket', () => {
  const f = initial(), s = f.slot, ticket = stage(f, 'B', 2);
  f.select('A', 3);
  assert.equal(s.commit(ticket), 'STALE');
  assert.equal(s.info().serial, 1);
  f.repeatRun(2);
  assert.equal(s.prepare().code, 'STALE');
  f.select('B', 2);
  assert.equal(s.prepare().code, 'STALE');
  visible(f, 'A', 1, 'UPDATE_FAILED');
  const b = stage(f, 'B', 4);
  assert.equal(s.commit(Symbol()), 'STALE');
  assert.equal(s.commit(b), 'PROMOTED');
  assert.equal(s.commit(b), 'STALE');
  assert.equal(s.info().serial, 2);
});

for (let trial = 1; trial <= 10; trial++) {
  test('concurrent: delayed A cannot replace B, round ' + trial, async t => {
    const f = initial(), s = f.slot, old = visible(f, 'A', 1);
    const started = Promise.withResolvers(), later = Promise.withResolvers();
    const a = (async () => {
      const ticket = stage(f, 'A', 2);
      started.resolve();
      await later.promise;
      return s.commit(ticket);
    })();
    const b = (async () => {
      await started.promise;
      const ticket = stage(f, 'B', 3);
      assert.equal(read(s, old, asset).headers['x-w03-revision'], 'mini-A');
      assert.deepEqual(s.info().wanted, info('B', 3));
      await turn();
      const result = s.commit(ticket);
      later.resolve();
      return result;
    })();
    assert.deepEqual(await Promise.all([a, b]), ['STALE', 'PROMOTED']);
    denied(read(s, old), 403);
    denied(read(s, old, asset), 403);
    visible(f, 'B', 3);
    assert.equal(s.info().serial, 2);
    assert.deepEqual(s.history().map(e => e.code), ['STAGED', 'PROMOTED', 'SESSION_OPENED',
      'STAGED', 'STAGED', 'PROMOTED', 'STALE', 'SESSION_OPENED']);
    assert.deepEqual(s.history().filter(e => e.code === 'PROMOTED').map(e => e.actual),
      [info('A', 1), info('B', 3)]);
    trace(t, s);
  });
}

test('recover: unacknowledged switch is read back once, not retried', t => {
  for (const fault of ['before', 'after']) {
    const f = initial(), s = f.slot, old = visible(f, 'A', 1), ticket = stage(f, 'B', 2);
    assert.equal(s.commit(ticket, fault), 'UNKNOWN');
    assert.equal(s.info().pending, true);
    assert.deepEqual(s.info().actual, fault === 'after' ? info('B', 2) : info('A', 1));
    denied(read(s, old), 403);
    assert.equal(s.open(f.member), null);
    assert.equal(s.commit(ticket), 'FENCED');
    assert.equal(s.prepare().code, 'FENCED');
    assert.equal(s.reconcile(), fault === 'after' ? 'PROMOTED' : 'NOT_SWITCHED');
    assert.equal(s.reconcile(), 'NO_PENDING');
    assert.equal(s.commit(ticket), 'STALE');
    assert.equal(s.info().serial, fault === 'after' ? 2 : 1);
    if (fault === 'after') visible(f, 'B', 2);
    else visible(f, 'A', 1, 'UPDATE_FAILED');
    trace(t, s);
  }
});

test('recover: preflight failure cannot alter the current version', () => {
  const f = initial(), s = f.slot;
  f.fail('B', 'before');
  assert.equal(s.commit(stage(f, 'B', 2)), 'PRE_HEALTH');
  assert.equal(s.info().serial, 1);
  visible(f, 'A', 1, 'UPDATE_FAILED');
});

test('recover: recheck proof and health on an uncertain new release, avoid ABA', t => {
  for (const problem of ['health', 'evidence', 'pins']) {
    const f = initial(), s = f.slot, old = visible(f, 'A', 1);
    const ticket = stage(f, 'B', 2);
    assert.equal(s.commit(ticket, 'after'), 'UNKNOWN');
    if (problem === 'health') f.fail('B', 'after');
    if (problem === 'evidence') f.alter();
    if (problem === 'pins') f.select('A', 3);
    assert.equal(s.reconcile(), { health: 'POST_HEALTH', evidence: 'EVIDENCE', pins: 'STALE' }[problem]);
    assert.equal(s.reconcile(), 'NO_PENDING');
    assert.equal(s.info().serial, 3);
    denied(read(s, old), 403);
    const restored = visible(f, 'A', 1, 'ROLLED_BACK');
    assert.deepEqual(s.viewer.info(restored).wanted, info('B', 2));
    trace(t, s);
  }
});

test('recover: delayed health, withdrawal and a single compatible fallback', t => {
  const f = initial(), s = f.slot;
  assert.equal(s.commit(stage(f, 'B', 2)), 'PROMOTED');
  const b = visible(f, 'B', 2);
  f.fail('B', 'live');
  assert.equal(s.inspect(1), 'FENCED');
  assert.equal(s.inspect(2), 'LIVE_HEALTH');
  assert.equal(s.inspect(2), 'FENCED');
  assert.equal(s.inspect(3), 'HEALTHY');
  denied(read(s, b), 403);
  visible(f, 'A', 1, 'ROLLED_BACK');
  assert.equal(s.info().serial, 3);
  trace(t, s);
});

test('recover: failed or incompatible rollback closes instead of exposing either image', () => {
  for (const problem of ['first', 'schema', 'broken']) {
    const f = mini(hashes), s = f.slot;
    if (problem !== 'first') assert.equal(s.commit(stage(f, 'A', 1)), 'PROMOTED');
    if (problem === 'broken') f.fail('A', 'restore');
    f.fail('B', 'after');
    assert.equal(s.commit(stage(f, 'B', 2, problem === 'schema' ? 2 : 1)), 'POST_HEALTH');
    assert.equal(s.info().state, 'UNAVAILABLE');
    assert.equal(s.info().actual, null);
    denied(read(s, s.open(f.member)), 503);
    assert.equal(s.history().filter(e => e.code === 'POST_HEALTH').length, 1);
  }
});

test('deny: an observed generation fences later regressions even without a staged update', t => {
  const f = initial(), s = f.slot, ticket = stage(f, 'B', 2);
  f.select('A', 5);
  assert.equal(s.commit(ticket), 'STALE');
  f.select('B', 4);
  assert.equal(s.prepare().code, 'STALE');
  assert.deepEqual(s.info().actual, info('A', 1));
  assert.equal(s.commit(stage(f, 'A', 5)), 'PROMOTED');
  visible(f, 'A', 5);
  trace(t, s);
});

for (const variant of ['repeated run', 'changed pin at the same generation']) {
  test('deny: invalidate prior ticket after a ' + variant, t => {
    const f = initial(), s = f.slot, ticket = stage(f, 'B', 2);
    if (variant === 'repeated run') {
      f.select('A', 3);
      f.repeatRun(1);
    } else {
      f.select('A', 2);
    }
    assert.equal(s.prepare().code, 'STALE');
    f.select('B', 2);
    assert.equal(s.commit(ticket), 'STALE');
    assert.equal(s.prepare().code, 'STALE');
    assert.deepEqual(s.info().actual, info('A', 1));
    assert.equal(s.info().serial, 1);
    assert.equal(s.commit(stage(f, 'B', 4)), 'PROMOTED');
    visible(f, 'B', 4);
    trace(t, s);
  });
}

test('deny: conflicting unconsumed pins require a strictly newer observation', () => {
  const f = initial(), s = f.slot, ticket = stage(f, 'B', 2);
  f.select('B', 5);
  assert.equal(s.commit(ticket), 'STALE');
  f.select('A', 5);
  assert.equal(s.prepare().code, 'STALE');
  f.select('B', 5);
  assert.equal(s.prepare().code, 'STALE');
  assert.equal(s.info().serial, 1);
  assert.equal(s.commit(stage(f, 'B', 6)), 'PROMOTED');
  visible(f, 'B', 6);
});

// The separate mode is intentionally explicit: the miniature run does not
// discover these checks, does not use a gate decision, and cannot report them.
// node tooling/preview/test_preview.mjs --checked-dist GATE PINS BUILD
if (process.argv.length > 2) {
  const argumentsProvided = process.argv.slice(2);
  const [mode, gate, pins, root] = argumentsProvided;
  const checked = () => {
    assert.equal(argumentsProvided.length, 4);
    assert.equal(mode, '--checked-dist');
    const lab = reviewedInput(gate, pins, root);
    const staged = lab.slot.prepare();
    assert.equal(staged.code, 'STAGED');
    assert.equal(lab.slot.commit(staged.ticket), 'PROMOTED');
    assert.equal(lab.slot.info().serial, 1);
    const label = lab.attest();
    assert.ok(['MARKED_FIXTURE', 'OPERATOR_INPUT'].includes(label));
    return { ...lab, label, ticket: staged.ticket };
  };

  test('dist: direct, nested, and static access; independent manifest audit', t => {
    const { slot, connect, label, ticket, attest } = checked();
    const sha = raw => createHash('sha256').update(raw).digest('hex');
    const digest = '94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59';
    const data = readFileSync(join(root, 'artifacts.sha256'));
    assert.equal(sha(data), digest);
    const rows = data.toString('ascii').trimEnd().split('\n').map(line => line.split('  dist'));
    assert.equal(rows.length, 112);
    assert.equal(new Set(rows.map(row => row[1])).size, 112);
    const session = connect(), second = connect();
    assert.equal(typeof session, 'symbol');
    assert.notEqual(session, second);
    assert.equal(slot.open(ticket), null);
    assert.equal(slot.open(data), null);
    let total = 0;
    for (const [expected, key] of rows) {
      denied(read(slot, null, key), 403);
      denied(read(slot, ticket, key), 403);
      const response = read(slot, session, key);
      const header = slot.viewer.read(second, 'HEAD', url(key));
      assert.equal(response.status, 200);
      assert.equal(header.status, 200);
      assert.equal(header.body.length, 0);
      assert.deepEqual(response.headers, header.headers);
      assert.equal(response.headers['x-w03-revision'], 'f3ab5182dfe1de64e681cf0b9f6ae8843041031f');
      assert.equal(response.headers['x-w03-artifact'], digest);
      assert.equal(response.headers['x-w03-state'], 'SERVING');
      assert.equal(sha(response.body), expected);
      total += response.body.length;
      response.body.fill(0);
      assert.equal(sha(read(slot, second, key).body), expected);
    }
    assert.equal(total, 4562825);
    assert.equal(sha(read(slot, session).body), sha(read(slot, second, '/index.html').body));
    assert.equal(slot.end(session), true);
    denied(read(slot, session), 403);
    assert.equal(read(slot, second).status, 200);
    assert.equal(attest(), label);
    assert.equal(slot.withdraw(), 'WITHDRAWN');
    for (const [, key] of rows) denied(read(slot, second, key), 403);
    assert.equal(connect(), null);
    assert.throws(attest);
    t.diagnostic(JSON.stringify({ lab: label, files: rows.length, total, withdrawn: true }));
  });

  test('dist: status is not an access token; no documents except the fixed image', () => {
    const { slot, connect, attest, label } = checked();
    const session = connect(), metadata = slot.viewer.info(session);
    for (const mistaken of [metadata, metadata.actual, Symbol(), 'owner', 1, null]) {
      assert.equal(slot.open(mistaken), null);
      assert.equal(slot.viewer.info(mistaken), null);
      denied(read(slot, mistaken), 403);
    }
    for (const key of ['/receipt.json', '/inventory.txt', '/artifacts.sha256', '/logs',
      '/operator', '/gate', '/dist/index.html', '/trace', '/api', '/events', '/unknown.js']) {
      denied(read(slot, session, key), 404);
    }
    denied(slot.viewer.read(session, 'POST', url(path)), 405);
    denied(slot.viewer.read(session, 'GET', 'https://other.invalid/'), 404);
    assert.equal(attest(), label);
    slot.withdraw();
    assert.equal(slot.info().actual, null);
  });

  test('dist: no aliases, missing input or exchange of trust and output paths', () => {
    const parent = checked();
    parent.slot.withdraw();
    for (const input of [
      [pins, gate, root], [gate, gate, root], [pins, pins, root], [gate, pins, root + '/.'],
      [join(root, 'receipt.json'), pins, root], [gate, join(root, 'inventory.txt'), root],
      [gate, pins, join(root, 'dist')], [gate, pins, join(root, 'absent')],
    ]) {
      const { slot, connect } = reviewedInput(...input);
      const refusal = slot.prepare();
      assert.ok(['PINS', 'EVIDENCE'].includes(refusal.code));
      assert.equal(refusal.ticket, undefined);
      assert.equal(slot.commit(refusal.ticket), 'STALE');
      assert.equal(slot.info().state, 'UNAVAILABLE');
      assert.equal(slot.info().actual, null);
      denied(read(slot, connect()), 503);
      slot.withdraw();
    }
  });
}
