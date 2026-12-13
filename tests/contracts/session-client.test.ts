import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionClient } from '../../packages/api-client/src/session.ts';
import type { SessionViewV1 } from '../../packages/contracts/src/session.ts';

const guest = { version: 1, kind: 'active', audience: 'guest', expiresAt: 200 } satisfies SessionViewV1;
const staff = { ...guest, audience: 'staff' } satisfies SessionViewV1;
const hidden = { version: 1, kind: 'unavailable' } satisfies SessionViewV1;
const signedOut = { version: 1, kind: 'signed_out' } satisfies SessionViewV1;
const stepUp = { version: 1, kind: 'step_up' } satisfies SessionViewV1;
const now = () => 100;

function deferred() {
  let finish!: (value: unknown) => void;
  const promise = new Promise<unknown>(resolve => { finish = resolve; });
  return { promise, finish };
}

test('no implicit identity or traffic; display state is a detached, frozen view', async () => {
  const sent: string[] = [];
  const reply = { ...guest };
  const session = createSessionClient('guest', async action => {
    sent.push(action);
    return reply;
  }, now);
  assert.deepEqual(session.current(), hidden);
  assert.deepEqual(sent, []);
  const view = await session.inspect();
  assert.deepEqual(sent, ['inspect']);
  assert.deepEqual(view, guest);
  assert.ok(Object.isFrozen(view));
  reply.expiresAt = 10;
  assert.deepEqual(session.current(), guest);
  assert.deepEqual(await session.inspect(), hidden);
});

test('reject wrong audience, extra claims and incompatible replies; step-up belongs only to staff', async () => {
  for (const reply of [
    null, [], 42, {}, { kind: 'active' }, { ...guest, version: 2 }, { ...guest, audience: 'guest-ui' },
    { ...guest, subjectId: 'unexpected' }, { ...guest, grants: [] }, { ...guest, token: 'unexpected' },
    { ...guest, expiresAt: '200' }, { ...guest, expiresAt: 100 }, { ...guest, expiresAt: 100.5 },
    { ...guest, expiresAt: NaN }, { ...guest, expiresAt: Infinity }, { ...guest, expiresAt: 1e18 },
    { ...signedOut, staff: false }, { ...stepUp, audience: 'staff' }, Object.create(guest), staff, stepUp
  ]) {
    assert.deepEqual(await createSessionClient('guest', async () => reply, now).inspect(), hidden);
  }
  assert.deepEqual(await createSessionClient('staff', async () => guest, now).inspect(), hidden);
  for (const reply of [stepUp, staff, signedOut, hidden]) {
    assert.deepEqual(await createSessionClient('staff', async () => reply, now).inspect(), reply);
  }
});

test('advisory expiry hides the view without clock-driven revival or a logout claim', async () => {
  let time = 199;
  const session = createSessionClient('guest', async () => guest, () => time);
  assert.deepEqual(await session.inspect(), guest);
  time = 200;
  assert.deepEqual(session.current(), hidden);
  time = 100;
  assert.deepEqual(session.current(), hidden);
  assert.deepEqual(await session.inspect(), guest);
  time = NaN;
  assert.deepEqual(session.current(), hidden);
});

test('refresh hides old data immediately and late successes cannot undo a later denial', async () => {
  const old = deferred();
  let calls = 0;
  const session = createSessionClient('staff', async () => {
    calls++;
    if (calls === 1) return staff;
    if (calls === 2) return old.promise;
    return signedOut;
  }, now);
  assert.deepEqual(await session.inspect(), staff);
  const slow = session.inspect();
  assert.deepEqual(session.current(), hidden);
  assert.deepEqual(await session.inspect(), signedOut);
  old.finish(staff);
  assert.deepEqual(await slow, hidden);
  assert.deepEqual(session.current(), signedOut);
});

test('a failed or malformed refresh never revives an earlier session or discloses transport details', async () => {
  let n = 0;
  const session = createSessionClient('staff', async () => {
    if (++n === 1) return staff;
    if (n === 2) throw new Error('transport details');
    return { ...staff, profile: 'unexpected' };
  }, now);
  assert.deepEqual(await session.inspect(), staff);
  assert.deepEqual(await session.inspect(), hidden);
  assert.deepEqual(await session.inspect(), hidden);
  assert.deepEqual(session.current(), hidden);
});

test('end immediately seals inspection, coalesces taps, and ignores an outstanding read', async () => {
  const late = deferred(), ending = deferred();
  const sent: string[] = [];
  const session = createSessionClient('guest', async action => {
    sent.push(action);
    if (sent.length === 1) return guest;
    return action === 'inspect' ? late.promise : ending.promise;
  }, now);
  assert.deepEqual(await session.inspect(), guest);
  const read = session.inspect();
  const close = session.signOut(), again = session.signOut();
  assert.deepEqual(session.current(), hidden);
  assert.deepEqual(await session.inspect(), hidden);
  ending.finish(signedOut);
  assert.deepEqual(await Promise.all([close, again]), [signedOut, signedOut]);
  late.finish(guest);
  assert.deepEqual(await read, hidden);
  assert.deepEqual(await session.inspect(), signedOut);
  assert.deepEqual(await session.signOut(), signedOut);
  assert.deepEqual(sent, ['inspect', 'inspect', 'sign_out']);
});

test('only an explicit end acknowledgement means signed out; retrying does not re-open access', async () => {
  const sent: string[] = [];
  const session = createSessionClient('staff', async action => {
    sent.push(action);
    if (sent.length === 1) return staff;
    if (sent.length === 2) throw new Error('response lost');
    if (sent.length === 3) return staff;
    if (sent.length === 4) return stepUp;
    return signedOut;
  }, now);
  assert.deepEqual(await session.inspect(), staff);
  const first = session.signOut();
  assert.deepEqual(session.current(), hidden);
  assert.deepEqual(await first, hidden);
  assert.deepEqual(await session.inspect(), hidden);
  assert.deepEqual(await session.signOut(), hidden);
  assert.deepEqual(await session.signOut(), hidden);
  assert.deepEqual(await session.signOut(), signedOut);
  assert.deepEqual(sent, ['inspect', 'sign_out', 'sign_out', 'sign_out', 'sign_out']);
});

test('a disposed account ignores late answers and cannot operate on its replacement', async () => {
  for (const operation of ['inspect', 'signOut'] as const) {
    const request = deferred();
    let calls = 0;
    const prior = createSessionClient('guest', () => { calls++; return request.promise; }, now);
    const pending = prior[operation]();
    prior.dispose();
    const next = createSessionClient('guest', async () => guest, now);
    assert.deepEqual(await next.inspect(), guest);
    request.finish(operation === 'inspect' ? guest : signedOut);
    assert.deepEqual(await pending, hidden);
    assert.deepEqual(await prior.inspect(), hidden);
    assert.deepEqual(await prior.signOut(), hidden);
    assert.deepEqual(prior.current(), hidden);
    assert.equal(calls, 1);
    assert.deepEqual(next.current(), guest);
  }
});

test('missing transport and an unsupported expected audience are configuration errors', () => {
  const runtime = createSessionClient as (name: string, send?: unknown) => unknown;
  assert.throws(() => runtime('guest'), TypeError);
  assert.throws(() => runtime('staff', null), TypeError);
  assert.throws(() => runtime('operator', async () => ({ ...staff, audience: 'operator' })), TypeError);
});

test('a late earlier refresh cannot replace a newer valid advisory view', async () => {
  const stale = deferred();
  let calls = 0;
  const session = createSessionClient('staff', async () => ++calls === 1 ? stale.promise : staff, now);
  const late = session.inspect();
  assert.deepEqual(await session.inspect(), staff);
  stale.finish(signedOut);
  assert.deepEqual(await late, hidden);
  assert.deepEqual(session.current(), staff);
});
