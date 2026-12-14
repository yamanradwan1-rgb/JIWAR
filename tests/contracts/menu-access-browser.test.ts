import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import { createGuestApi } from '../../apps/guest-web/src/guest-api.ts';
import { guestMenu, editorMenu, publication } from '../../packages/api-client/src/menu-access.ts';

const title = { ar: 'مطعم', en: 'Restaurant' };
const venue = { venueId: 'nur', title, description: title, cuisine: title, opens: 600, closes: 1440 };
const live = { version: 1, serverNow: 1000, expiresAt: 31000, currency: 'JOD', timeZone: 'Asia/Amman' } as const;
const scope = 'a'.repeat(64), review = 'b'.repeat(64);
const directory = { ...live, kind: 'venues', venues: [{ ...venue, status: 'open' }] };
const staff = { ...live, editorContext: scope, kind: 'venues',
  venues: [{ ...venue, availability: 'hidden', revision: 3, currency: 'USD' }] };
const pick = { choiceId: 'p', title, unitPriceMinor: 250, maxQuantity: 2 };
const addon = { groupId: 'g', title, min: 1, max: 2 };
const item = { itemId: 'soup', title, description: title, dietary: title, unitPriceMinor: 1250, maxQuantity: 3, image: null };
const section = { categoryId: 'main', title };
const stored = { ...venue, availability: 'listed', currency: 'JOD', image: null, categories: [{ ...section, items: [
  { ...item, availability: 'listed', groups: [{ ...addon, choices: [{ ...pick, availability: 'hidden' }] }] },
] }] } as const;
const edition = { ...live, editorContext: scope, kind: 'edition', revision: 3, menu: stored };
const dish = { ...item, status: 'available', groups: [{ ...addon, choices: [{ ...pick, status: 'available' }] }] };
const menu = { version: 1, serverNow: 1000, expiresAt: 1001, timeZone: live.timeZone, reviewRevision: review,
  kind: 'menu', menu: { ...venue, currency: 'JOD', image: null, status: 'open', categories: [{ ...section, items: [dish] }] } };
const publish = { kind: 'publish', expectedRevision: 3, menu: stored } as const;
const line = { venueId: 'nur', itemId: 'soup', quantity: 1, reviewRevision: review,
  options: [{ groupId: 'g', choiceId: 'p', quantity: 2 }] };
const read = { kind: 'read', venueId: 'nur' } as const;
const list = { kind: 'list' } as const;

test('directories are bounded, fresh and audience-specific; hidden entries belong only to the managing editor', () => {
  assert.deepEqual(guestMenu(directory, list), directory);
  assert.deepEqual(editorMenu(staff, list), staff);
  assert.equal(editorMenu(directory, list).kind, 'unavailable');
  assert.equal(guestMenu(staff, list).kind, 'unavailable');
  assert.equal(guestMenu(directory, read).kind, 'unavailable');
  for (const venues of [[], Array.from({ length: 24 }, (_, i) => ({ ...venue, venueId: 'r' + i, status: 'closed' }))]) {
    assert.equal(guestMenu({ ...directory, venues }, list).kind, 'venues');
  }
  for (const patch of [
    { venues: [{ ...venue, status: 'hidden' }] }, { venues: [directory.venues[0], directory.venues[0]] },
    { venues: Array.from({ length: 25 }, (_, i) => ({ ...venue, venueId: 'r' + i, status: 'closed' })) },
    { venues: [{ ...venue, status: 'open', closes: 600 }] }, { expiresAt: 31_001 }, { expiresAt: 1000 },
    { timeZone: 'not/a/zone' }, { currency: 'GBP' }, { extra: 'ignored?' }, { version: 2 },
  ]) assert.equal(guestMenu({ ...directory, ...patch }, list).kind, 'unavailable');
  for (const patch of [{ editorContext: 'raw' }, { expiresAt: 0 }, { venues: [{ ...staff.venues[0], revision: 0 }] }]) {
    assert.equal(editorMenu({ ...staff, ...patch }, list).kind, 'unavailable');
  }
});

test('only the requested venue, one edition and a validated, detached public projection may render', () => {
  assert.deepEqual(editorMenu(edition, read), edition);
  const copy = structuredClone(menu);
  const shown = guestMenu(copy, read);
  copy.menu.categories[0]!.items[0]!.title.en = 'changed';
  assert.deepEqual(shown, menu);
  assert.equal(guestMenu(menu, { ...read, venueId: 'elsewhere' }).kind, 'unavailable');
  assert.equal(editorMenu(edition, { ...read, venueId: 'elsewhere' }).kind, 'unavailable');
  for (const patch of [
    { image: { key: 'unapproved', alt: title } }, { categories: [menu.menu.categories[0], menu.menu.categories[0]] },
    { description: { en: 'missing' } }, { title: { ...title, ar: '\u202Etext' } }, { status: 'hidden' },
    { categories: [{ ...section, items: [dish, dish] }] }, { availability: 'listed' },
  ]) assert.equal(guestMenu({ ...menu, menu: { ...menu.menu, ...patch } }, read).kind, 'unavailable');
  const project = (row: object) => guestMenu({ ...menu,
    menu: { ...menu.menu, categories: [{ ...section, items: [row] }] } }, read);
  for (const patch of [
    { status: 'hidden' }, { unitPriceMinor: 1.5 }, { maxQuantity: 0 }, { dietary: { ...title, en: ' ' } },
    { groups: [{ ...addon, choices: [{ ...pick, status: 'paused' }] }] },
    { groups: [{ ...addon, choices: [{ ...pick, status: 'available', department: 'x' }] }] },
    { groups: [dish.groups[0], dish.groups[0]] },
  ]) assert.equal(project({ ...dish, ...patch }).kind, 'unavailable');
  // A hidden required group can disappear from the projection. Never infer eligibility from its absence.
  assert.equal(project({ ...dish, groups: [], status: 'option_unavailable' }).kind, 'menu');
  assert.equal(guestMenu({ ...menu, reviewRevision: 'A'.repeat(64) }, read).kind, 'unavailable');
  assert.equal(editorMenu({ ...edition, menu: { ...stored, image: { key: 'not-approved', alt: title } } }, read).kind, 'unavailable');
  assert.equal(editorMenu({ ...edition, menu: { ...stored, status: 'open' } }, read).kind, 'unavailable');
});

test('an uncertain publication does not become a success, rejection, retriable no-write or stale conflict', () => {
  assert.deepEqual(publication({ kind: 'published', revision: 4 }, 3), { kind: 'published', revision: 4 });
  assert.deepEqual(publication({ kind: 'conflict', revision: 5 }, 3), { kind: 'conflict', revision: 5 });
  for (const raw of [null, {}, { kind: 'published', revision: 3 }, { kind: 'published', revision: 5 },
    { kind: 'published', revision: 4, extra: true }, { kind: 'conflict', revision: 3 },
    { kind: 'oversize' }, { kind: 'denied', grant: 1 }, { kind: 'invalid', menu: {} }]) {
    assert.deepEqual(publication(raw, 3), { kind: 'unknown' });
  }
  for (const kind of ['changed_context', 'unavailable', 'not_configured', 'capacity', 'denied', 'invalid', 'step_up', 'signed_out']) {
    assert.deepEqual(publication({ kind }, 3), { kind });
  }
});

test('opt-in only: four isolated same-origin POSTs, compare-only If-Match only on publish', async () => {
  const calls: { url: string; command: unknown; match: string | null }[] = [];
  const send = async (url: string, init: RequestInit) => {
    assert.equal(init.method, 'POST');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.equal(init.redirect, 'error');
    const headers = new Headers(init.headers);
    assert.equal(headers.get('Content-Type'), 'application/json');
    calls.push({ url, command: JSON.parse(String(init.body)), match: headers.get('If-Match') });
    return Response.json([directory, { kind: 'available', selection: line }, edition, { kind: 'published', revision: 4 }][calls.length - 1]);
  };
  const signal = new AbortController().signal;
  assert.equal(createGuestApi(send).dining, undefined);
  assert.equal(createOfficeApi(send, undefined, true).dining, undefined);
  const guest = createGuestApi(send, undefined, true).dining!;
  const staffApi = createOfficeApi(send, undefined, false, true).dining!;
  assert.equal(calls.length, 0);
  assert.deepEqual(await guest.read(list, signal), directory);
  assert.deepEqual(await guest.select(line, signal), { kind: 'available', selection: line });
  assert.deepEqual(await staffApi.read(read, signal), edition);
  assert.deepEqual(await staffApi.publish(publish, scope, signal), { kind: 'published', revision: 4 });
  assert.deepEqual(calls, [
    { url: '/api/v1/guest/menus', command: list, match: null },
    { url: '/api/v1/guest/menus/select', command: line, match: null },
    { url: '/api/v1/staff/menus', command: read, match: null },
    { url: '/api/v1/staff/menus/publish', command: publish, match: '"' + scope + '"' },
  ]);
  const withPrice = { ...line, price: 1 };
  const withGrant = { ...publish, grant: true };
  await guest.select(withPrice, signal);
  await staffApi.publish(withGrant, scope, signal);
  await staffApi.publish(publish, scope.toUpperCase(), signal);
  assert.equal(calls.length, 4);
});

test('failed transport never retries; only actual 413 is an explicit oversize before publish', async () => {
  const signal = new AbortController().signal;
  let sent = 0;
  for (const response of [null, new Response(null, { status: 413 }), Response.json({ kind: 'oversize' }),
    new Response('bad JSON', { headers: { 'Content-Type': 'application/json' } }), Response.json({ kind: 'published', revision: 4 }, { status: 500 })]) {
    const work = createOfficeApi(async () => {
      sent++;
      if (!response) throw new Error('no response');
      return response;
    }, undefined, false, true).dining!;
    const before = sent;
    assert.deepEqual(await work.publish(publish, scope, signal), { kind: response?.status === 413 ? 'oversize' : 'unknown' });
    assert.equal(sent, before + 1);
  }
});
