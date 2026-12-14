import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGuestApi } from '../../apps/guest-web/src/guest-api.ts';
import { guestProgress, recentRequests } from '../../apps/guest-web/src/activity-api.ts';

const reference = '1b5c9994-4b67-4cbc-8f66-946f9b130682';
const second = '2b5c9994-4b67-4cbc-8f66-946f9b130682';
const labels = { en: 'Extra towels', ar: 'مناشف إضافية' };
const item = { reference, createdAt: 3, title: labels, quantity: 2, status: 'new' } as const;
const window = { serverNow: 10, expiresAt: 100 };
const recent = { kind: 'recent', more: false, asOf: 20, items: [item] } as const;
const history = [
  { status: 'new', at: 3 }, { status: 'accepted', at: 6 },
  { status: 'in_progress', at: 9 }, { status: 'completed', at: 11 },
] as const;
const detail = {
  kind: 'activity', asOf: 21, reference, version: 5, title: labels, status: 'completed',
  totalMinor: 750, currency: 'JOD', quantity: 2, history,
} as const;
const unavailable = { kind: 'unavailable' };

test('recent means a bounded descending list from this inspection, never a count or a match guess', () => {
  assert.deepEqual(recentRequests(recent, window), recent);
  assert.deepEqual(recentRequests({ ...recent, items: [] }, window), { ...recent, items: [] });
  const later = { ...item, reference: second };
  const items = [...Array.from({ length: 20 }, (_, i) => ({
    ...item, createdAt: 20 - i, reference: i.toString(16).padStart(8, '0') + reference.slice(8),
  }))];
  assert.equal(recentRequests({ ...recent, items, more: true }, window).kind, 'recent');
  assert.equal(recentRequests({ ...recent, items: [later, item] }, window).kind, 'recent');
  for (const change of [{ items: [...items, item] }, { items: [item, item] }, { items: [item, later] },
    { items: [item, { ...later, createdAt: 4 }] }, { items: [{ ...item, note: 'unexpected' }] },
    { items: [{ ...item, status: 'done' }] }, { items: [{ ...item, quantity: 0 }] }, { items: [null] },
    { items: [{ ...item, reference: '' }] }, { more: true }, { more: 1 }, { asOf: 8 }, { asOf: 100 },
    { items: [{ ...item, createdAt: 21 }] }, { staff: false }]) {
    assert.deepEqual(recentRequests({ ...recent, ...change }, window), unavailable);
  }
});

test('assignment versions do not add guest events; timeline must be a complete ordered prefix', () => {
  assert.deepEqual(guestProgress(detail, item, window), detail);
  for (let i = 1; i <= 4; i++) {
    const next = { ...detail, history: history.slice(0, i), version: i + 2, status: history[i - 1]!.status };
    assert.deepEqual(guestProgress(next, item, window), next);
  }
  for (const change of [
    { reference: second }, { quantity: 1 }, { title: { ...labels, ar: 'مختلف' } },
    { status: 'accepted' }, { version: 2 }, { totalMinor: -1 }, { currency: 'GBP' }, { asOf: 5 },
    { history: [] }, { history: [history[0], history[3]] },
    { history: [...history.slice(0, 3), { status: 'completed', at: 8 }] },
    { history: [...history.slice(0, 3), { status: 'completed', at: 22 }] },
    { history: [{ status: 'new', at: 2 }, ...history.slice(1)] },
    { history: [{ ...history[0], actor: 1 }, ...history.slice(1)] }, { assignedTo: null },
  ]) assert.deepEqual(guestProgress({ ...detail, ...change }, item, window), unavailable);
});

test('a refresh cannot substitute an earlier status, change the snapshot or rewrite prior event times', () => {
  const prior = { ...detail, version: 3, asOf: 17, history: history.slice(0, 2), status: 'accepted' } as const;
  assert.deepEqual(guestProgress(detail, prior, window), detail);
  for (const value of [
    { ...detail, currency: 'USD' }, { ...detail, totalMinor: 800 }, { ...detail, asOf: 16 },
    { ...detail, history: history.map(h => h.status === 'accepted' ? { ...h, at: 7 } : h) },
    { ...prior, version: 2 }, { ...prior, status: 'new', history: history.slice(0, 1) },
  ]) assert.deepEqual(guestProgress(value, prior, window), unavailable);
});

test('lost activity reads or expired sessions never produce placeholder receipts', () => {
  for (const kind of ['signed_out', 'denied']) {
    assert.deepEqual(recentRequests({ kind }, window), { kind });
    assert.deepEqual(guestProgress({ kind }, item, window), { kind });
  }
  for (const value of [null, false, {}, recent, { kind: 'unknown' }, { ...detail, staff: {} }]) {
    assert.deepEqual(guestProgress(value, item, window), unavailable);
  }
});

test('activity is read by explicit POST only; no account, room, staff or note in the query', async () => {
  const calls: unknown[] = [];
  const api = createGuestApi(async (url, options) => {
    assert.equal(url, '/api/v1/guest/activity');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.method, 'POST');
    calls.push(JSON.parse(String(options.body)));
    return Response.json(recent);
  });
  await api.activity({ kind: 'recent' }, new AbortController().signal);
  await api.activity({ reference }, new AbortController().signal);
  assert.deepEqual(calls, [{ kind: 'recent' }, { reference }]);
});
