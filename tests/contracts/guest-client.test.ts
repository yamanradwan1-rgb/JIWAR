import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createGuestApi, landing, projectHome, validCode } from '../../apps/guest-web/src/guest-api.ts';

const locator = randomUUID();
const path = '/guest/room/' + locator;
const scanned = { kind: 'room', locator } as const;
const general = { kind: 'general' } as const;
const invalid = { kind: 'invalid' } as const;
const active = { version: 1, kind: 'active', audience: 'guest', expiresAt: 1_820_000_000_000 };
const out = { version: 1, kind: 'signed_out' };
const unavailable = { version: 1, kind: 'unavailable' };
const profile = {
  title: { en: 'Harbour Inn', ar: 'نُزل المرفأ' }, help: { en: 'Reception', ar: 'الاستقبال' },
  policy: { en: 'Ask about check-out.', ar: 'اسأل عن موعد المغادرة.' }, defaultLocale: 'ar',
  currency: 'JOD', extension: '0012', color: '#62452F', opens: 480, closes: 1320,
};
const welcome = { version: 1, kind: 'home', room: 'D-012', profile, revision: 3,
  timeZone: 'Asia/Amman', serverNow: 1_810_000_000_000, expiresAt: 1_810_001_000_000, officeOpen: true };

test('an exact public guest route is a hint only, never a credential', () => {
  assert.deepEqual(landing('/guest'), general);
  assert.deepEqual(landing(path), scanned);
  for (const value of ['/', '/guest/', '/guest/room/', '/guest/room/101', path + '/', path + '?', path + '#',
    '/guest/room/00000000-0000-4000-8000-00000000000B', path + '\n']) assert.deepEqual(landing(value), invalid);
  assert.deepEqual(landing(path, '?lang=en'), invalid);
  assert.deepEqual(landing(path, '', '#detail'), invalid);
  assert.ok(validCode(randomBytes(32).toString('base64url')));
  assert.ok(!validCode(locator) && !validCode('A'.repeat(42) + 'B') && !validCode('A'.repeat(42)));
});

test('the guest client checks the current cookie before a single attempt; only inspection can establish access', async () => {
  const proof = randomBytes(32).toString('base64url');
  const calls: string[] = [];
  const api = createGuestApi(async (url, options) => {
    assert.equal(options.method, 'POST');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    const input = JSON.parse(String(options.body));
    calls.push(url);
    if (url === '/api/v1/guest/session') {
      assert.ok(isDeepStrictEqual(input, { action: 'inspect' }));
      return Response.json(out);
    }
    assert.ok(url === '/api/v1/guest/activate');
    assert.ok(isDeepStrictEqual(input, { locator, proof }));
    return Response.json(active);
  });
  assert.equal(await api.attempt(scanned, proof, new AbortController().signal), 'inspect');
  assert.deepEqual(calls, ['/api/v1/guest/session', '/api/v1/guest/activate']);
});

test('no room, interrupted preflight, active identity or unavailable session cannot consume a code', async () => {
  const proof = randomBytes(32).toString('base64url');
  for (const response of [active, unavailable, { ...out, stale: true }, { kind: 'signed_out' }, null]) {
    let posts = 0;
    const api = createGuestApi(async () => { posts++; return Response.json(response); });
    const signal = new AbortController().signal;
    assert.equal(await api.attempt(general, proof, signal), 'invalid');
    assert.equal(await api.attempt(invalid, proof, signal), 'invalid');
    assert.equal(await api.attempt(scanned, '101', signal), 'invalid');
    assert.equal(posts, 0);
    assert.equal(await api.attempt(scanned, proof, signal), 'inspect');
    assert.equal(posts, 1);
  }
  let count = 0;
  const abort = new AbortController();
  const api = createGuestApi(async () => { count++; abort.abort(); return Response.json(out); });
  await api.attempt(scanned, proof, abort.signal);
  assert.equal(count, 1);
});

test('a lost activation response does not send the code again', async () => {
  let count = 0;
  const api = createGuestApi(async () => {
    if (++count === 1) return Response.json(out);
    throw new Error('uncertain');
  });
  const result = await api.attempt(scanned, randomBytes(32).toString('base64url'), new AbortController().signal);
  assert.equal(result, 'inspect');
  assert.equal(count, 2);
});

test('home only projects complete effective property data with a current stay clock and valid locale settings', () => {
  assert.deepEqual(projectHome(welcome), welcome);
  for (const kind of ['different_room', 'not_configured', 'invalid', 'signed_out', 'unavailable']) {
    assert.deepEqual(projectHome({ version: 1, kind }), { version: 1, kind });
    assert.deepEqual(projectHome({ version: 1, kind, room: '101' }), unavailable);
  }
  for (const value of [null, {}, { ...welcome, extra: true }, { ...welcome, version: 2 },
    { ...welcome, room: 'room/name' }, { ...welcome, officeOpen: 1 }, { ...welcome, revision: 0 },
    { ...welcome, serverNow: welcome.expiresAt }, { ...welcome, expiresAt: Number.MAX_SAFE_INTEGER },
    { ...welcome, timeZone: 'not a zone' }, { ...welcome, profile: null },
    ...[{ extension: 'x' }, { opens: 1440 }, { closes: profile.opens }, { title: { en: 'Only' } },
      { help: { en: '', ar: '' } }, { color: 'yellow' }, { currency: 'ABC' }, { owner: true }]
      .map(change => ({ ...welcome, profile: { ...profile, ...change } })),
  ]) assert.deepEqual(projectHome(value), unavailable);
});

test('protected home carries the supplied locator only when scanned, never an actor, room choice or grant', async () => {
  const inputs: unknown[] = [];
  const api = createGuestApi(async (url, options) => {
    assert.equal(url, '/api/v1/guest/home');
    inputs.push(JSON.parse(String(options.body)));
    return Response.json(welcome);
  });
  const signal = new AbortController().signal;
  assert.deepEqual(await api.home(scanned, signal), welcome);
  assert.deepEqual(await api.home(general, signal), welcome);
  assert.deepEqual(await api.home(invalid, signal), { version: 1, kind: 'invalid' });
  assert.deepEqual(inputs, [{ kind: 'read', locator }, { kind: 'read' }]);
  for (const broken of [new Response('bad'), Response.json(welcome, { status: 403 })]) {
    assert.deepEqual(await createGuestApi(async () => broken).home(general, signal), unavailable);
  }
});
