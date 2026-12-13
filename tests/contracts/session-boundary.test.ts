import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionHost } from '../../packages/ui/src/session-host.ts';

const active = () => ({ version: 1, kind: 'active', audience: 'staff', expiresAt: Date.now() + 45_000 });
const out = { version: 1, kind: 'signed_out' };

function channel() {
  const calls: string[] = [];
  const phases: string[] = [];
  const replies: ((value: unknown) => void)[] = [];
  const host = createSessionHost('staff', action => {
    calls.push(action);
    return new Promise(resolve => replies.push(resolve));
  }, phase => phases.push(phase));
  return { calls, phases, host, answer: (index: number, value: unknown) => replies[index]!(value) };
}

test('hide immediately, inspect once on return and reject an older response', async t => {
  const { host, answer, phases, calls } = channel();
  t.after(host.dispose);
  assert.deepEqual([...calls], []);
  const open = host.resume();
  answer(0, active());
  await open;
  assert.equal(phases.at(-1), 'active');
  host.pause();
  assert.equal(phases.at(-1), 'checking');
  await host.inspect();
  const stale = host.resume();
  host.pause();
  const fresh = host.resume();
  await host.resume();
  answer(2, out);
  await fresh;
  answer(1, active());
  await stale;
  assert.deepEqual(calls, ['inspect', 'inspect', 'inspect']);
  assert.equal(phases.at(-1), 'signed_out');
  assert.equal(phases.filter(name => name === 'active').length, 1);
});

test('uncertain sign-out survives visibility changes until an explicit retry is confirmed', async t => {
  const { host, answer, phases, calls } = channel();
  t.after(host.dispose);
  const open = host.resume();
  answer(0, active());
  await open;
  const ending = host.signOut();
  assert.equal(phases.at(-1), 'ending');
  await host.signOut();
  host.pause();
  await host.resume();
  answer(1, active());
  await ending;
  assert.equal(phases.at(-1), 'end_unconfirmed');
  host.pause();
  await host.resume();
  await host.inspect();
  assert.equal(phases.at(-1), 'end_unconfirmed');
  const retry = host.signOut();
  answer(2, out);
  await retry;
  host.pause();
  await host.resume();
  await host.signOut();
  assert.equal(phases.at(-1), 'signed_out');
  assert.deepEqual(calls, ['inspect', 'sign_out', 'sign_out']);
  assert.equal(phases.filter(name => name === 'active').length, 1);
});

test('a guest cannot see staff verification or staff content; a staff challenge is not access', async t => {
  const wrong = [{ version: 1, kind: 'step_up' }, active()];
  const phases: string[] = [];
  const guest = createSessionHost('guest', async () => wrong.shift(), phase => phases.push(phase));
  t.after(guest.dispose);
  await guest.resume();
  await guest.inspect();
  assert.deepEqual(phases, ['checking', 'unavailable', 'checking', 'unavailable']);
  const staff = createSessionHost('staff', async () => ({ version: 1, kind: 'step_up' }), phase => phases.push(phase));
  t.after(staff.dispose);
  await staff.resume();
  assert.equal(phases.at(-1), 'step_up');
});

test('late inspection, sign-out and return cannot update an unmounted host', async () => {
  for (const ending of [false, true]) {
    const { host, answer, phases, calls } = channel();
    let pending = host.resume();
    if (ending) {
      answer(0, active());
      await pending;
      pending = host.signOut();
    }
    host.dispose();
    const before = [...phases];
    answer(ending ? 1 : 0, ending ? out : active());
    await pending;
    await host.resume();
    await host.signOut();
    await host.inspect();
    assert.deepEqual(phases, before);
    assert.equal(calls.length, ending ? 2 : 1);
  }
});

test('expiry hides the workspace without another request; old timers do not clear a new session', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10_000 });
  const { host, answer, phases, calls } = channel();
  t.after(host.dispose);
  const open = host.resume();
  answer(0, active());
  await open;
  t.mock.timers.tick(10_000);
  host.pause();
  const resumed = host.resume();
  answer(1, active());
  await resumed;
  t.mock.timers.tick(44_999);
  assert.equal(phases.at(-1), 'active');
  t.mock.timers.tick(1);
  assert.equal(phases.at(-1), 'unavailable');
  assert.deepEqual(calls, ['inspect', 'inspect']);
});
