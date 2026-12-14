import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { test } from 'node:test';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import { attemptReference, issueOnce, checkHandover } from '../../apps/hotel-web/src/handover-api.ts';

const attempt = { stayId: randomUUID(), attemptId: randomUUID() };
const issue = { ...attempt, expectedRevision: 3 };

test('desk references use a canonical random UUID, not a room label, room link or activation credential', () => {
  assert.ok(attemptReference('  ' + attempt.attemptId + ' ') === attempt.attemptId);
  for (const value of ['101', 'not a reference', randomBytes(32).toString('base64url'),
    '/guest/room/' + randomUUID(), '00000000-0000-1000-8000-000000000000', '00000000-0000-4000-7000-000000000000']) {
    assert.ok(attemptReference(value) === null);
  }
});

test('only the reference, stay and required version reach the same-origin desk; no proof or client verification', async () => {
  let calls = 0;
  const api = createOfficeApi(async (url, init) => {
    const action = ['issue', 'status', 'withdraw'][calls++];
    assert.equal(url, '/api/v1/staff/handover/' + action);
    assert.equal(init.method, 'POST');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.referrerPolicy, 'no-referrer');
    const body = JSON.parse(String(init.body));
    assert.ok(isDeepStrictEqual(body, action === 'issue' ? issue : attempt));
    return Response.json({ kind: action === 'issue' ? 'unavailable' : action === 'withdraw' ? 'withdrawn' : 'pending' });
  }).handover;
  const candidate = { ...issue, approve: true, roomLabel: '101' };
  assert.equal((await issueOnce(api.issue, candidate)).kind, 'unavailable');
  assert.equal(await checkHandover(api, 'status', candidate), 'pending');
  assert.equal(await checkHandover(api, 'withdraw', candidate), 'withdrawn');
  assert.equal(calls, 3);
});

test('only an exact issue result yields the one-use code; uncertain delivery never reissues', async () => {
  const issued = { kind: 'issued', proof: randomBytes(32).toString('base64url'), expiresAt: 1800000000000 };
  const good = await issueOnce(async () => issued, issue);
  assert.ok(good.kind === 'issued' && good.proof === issued.proof && good.expiresAt === issued.expiresAt);
  for (const value of [null, {}, { kind: 'pending' }, { ...issued, more: true }, { ...issued, proof: '' },
    { ...issued, proof: issued.proof.slice(0, -1) + 'B' }, { ...issued, expiresAt: 0 },
    { ...issued, expiresAt: 1800000000000.5 }, { ...issued, expiresAt: Number.MAX_SAFE_INTEGER },
    { kind: 'denied', proof: issued.proof }]) {
    assert.equal((await issueOnce(async () => value, issue)).kind, 'unknown');
  }
  for (const kind of ['conflict', 'invalid', 'denied', 'signed_out', 'step_up', 'unavailable', 'unknown']) {
    assert.equal((await issueOnce(async () => ({ kind }), issue)).kind, kind);
  }
  let calls = 0;
  assert.equal((await issueOnce(async () => { calls++; throw Error('interrupted'); }, issue)).kind, 'unknown');
  assert.equal(calls, 1);
});

test('checks never redisplay a code or invent a successful withdrawal', async () => {
  const check = async (answer: unknown, withdraw = false) => checkHandover({
    status: async () => answer, withdraw: async () => answer,
  }, withdraw ? 'withdraw' : 'status', attempt);
  for (const kind of ['pending', 'used', 'invalidated', 'withdrawn', 'unknown', 'invalid',
    'denied', 'signed_out', 'step_up', 'unavailable']) {
    assert.equal(await check({ kind }), kind);
    assert.equal(await check({ kind, proof: 'not retained' }), 'unknown');
    assert.equal(await check({ kind }, true), ['pending', 'used', 'invalidated'].includes(kind) ? 'unknown' : kind);
  }
  for (const value of [undefined, null, {}, { kind: 'issued' }, { kind: 'active' }, { kind: 'done' }]) {
    assert.equal(await check(value), 'unknown');
  }
  let retries = 0;
  const fail = async () => { retries++; throw Error('uncertain'); };
  assert.equal(await checkHandover({ status: fail, withdraw: fail }, 'withdraw', attempt), 'unknown');
  assert.equal(retries, 1);
});
