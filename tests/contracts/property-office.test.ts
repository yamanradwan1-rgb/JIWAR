import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PropertyCommandV1, PropertyProfileV1 } from '../../packages/contracts/src/property.ts';
import { createOfficeApi, officeTime, normalizeDigits, minutes } from '../../apps/hotel-web/src/office-api.ts';

const profile = {
  title: { en: 'Orchard House', ar: 'بيت البستان' },
  help: { en: 'Front desk', ar: 'الاستقبال' },
  policy: { en: 'Ask about check-out.', ar: 'تواصل معنا لمعرفة موعد المغادرة.' },
  defaultLocale: 'ar', currency: 'JOD', color: '#224664', extension: '0012', opens: 0, closes: 1440,
} as const satisfies PropertyProfileV1;

const configured = { kind: 'configured', revision: 2, effectiveRevision: 1, profile };
const read = { kind: 'read' } as const;
const publish = { kind: 'publish', expectedRevision: 2, profile } as const;
const restore = { kind: 'restore', expectedRevision: 2, fromRevision: 1 } as const;
const updated = { kind: 'published', revision: 3 };

function canned(body: unknown, command: PropertyCommandV1 = read) {
  return createOfficeApi(async () => Response.json(body)).request(command);
}

test('an office request carries only the staff action or versioned command to its same-origin endpoint', async () => {
  const actions = ['inspect', 'sign_out'] as const;
  const calls: unknown[] = [];
  const api = createOfficeApi(async (url, init) => {
    assert.equal(init.method, 'POST');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.equal(new Headers(init.headers).get('content-type'), 'application/json');
    assert.ok(init.signal);
    calls.push([url, JSON.parse(String(init.body))]);
    return Response.json(url.endsWith('/session') ? { version: 1, kind: 'signed_out' } : updated);
  });
  for (const action of actions) assert.deepEqual(await api.transport(action), { version: 1, kind: 'signed_out' });
  assert.deepEqual(await api.request(publish), updated);
  assert.deepEqual(await api.request(restore), updated);
  assert.deepEqual(calls, [
    ['/api/v1/staff/session', { action: 'inspect' }], ['/api/v1/staff/session', { action: 'sign_out' }],
    ['/api/v1/staff/property', publish], ['/api/v1/staff/property', restore],
  ]);
});

test('reads keep authorized and effective versions separate, including no projection', async () => {
  for (const effectiveRevision of [1, null, 2]) {
    const view = { ...configured, effectiveRevision };
    assert.deepEqual(await canned(view), view);
  }
  for (const kind of ['empty', 'denied', 'signed_out', 'step_up', 'unavailable']) {
    assert.deepEqual(await canned({ kind }), { kind });
  }
});

test('unrecognized data and unconfirmed writes are never a displayed profile or a success', async () => {
  for (const bad of [
    updated, null, { ...configured, revision: 0 }, { ...configured, effectiveRevision: 3 },
    { ...configured, actor: 'not-public' }, { ...configured, profile: { ...profile, extension: '1a' } },
    { ...configured, profile: { ...profile, color: 'brown' } },
    { ...configured, profile: { ...profile, closes: 1441 } },
    { ...configured, profile: { ...profile, title: { en: 'Only' } } },
    { ...configured, profile: { ...profile, policy: { en: 'x', ar: '' } } },
  ]) assert.deepEqual(await canned(bad), { kind: 'unavailable' });
  for (const bad of [
    null, { kind: 'empty' }, configured, { kind: 'published', revision: 2 }, { kind: 'published', revision: 4 },
    { ...updated, actor: 'not-public' }, { kind: 'conflict' }, { kind: 'unavailable' },
  ]) assert.deepEqual(await canned(bad, publish), { kind: 'unknown' });
  for (const valid of [updated, { kind: 'invalid' }, { kind: 'conflict', revision: 4 }, { kind: 'step_up' }]) {
    assert.deepEqual(await canned(valid, restore), valid);
  }
});

test('failed or non-JSON responses require explicit reconciliation, not automatic resubmission', async () => {
  for (const send of [
    () => Promise.reject(new Error('test offline')),
    async () => Response.json(updated, { status: 503 }),
    async () => new Response(JSON.stringify(updated)),
    async () => new Response('{', { headers: { 'Content-Type': 'application/json' } }),
  ]) {
    let calls = 0;
    const api = createOfficeApi(() => { calls++; return send(); });
    assert.deepEqual(await api.request(read), { kind: 'unavailable' });
    assert.deepEqual(await api.request(publish), { kind: 'unknown' });
    assert.equal(calls, 2);
  }
});

test('24-hour office times round trip exactly and extensions preserve leading zeroes', () => {
  for (let n = 0; n <= 1440; n++) assert.equal(minutes(officeTime(n)), n);
  assert.equal(minutes('٢٣:٠٥'), 1385);
  assert.equal(minutes('۲۴:۰۰'), 1440);
  assert.equal(normalizeDigits('۰۰١٢'), '0012');
  for (const time of ['-1:00', '24:01', '12:60', '25:12', '1', '', '13:0a']) {
    assert.equal(minutes(time), null);
  }
});
