import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ServiceOfferV1 } from '../../packages/contracts/src/service-catalog.ts';
import type { SubmitServiceRequestV1 } from '../../packages/contracts/src/service-request.ts';
import { createGuestApi } from '../../apps/guest-web/src/guest-api.ts';
import {
  catalogForStay, matchesService, money, prepareIntent, reviewState, validDetails,
} from '../../apps/guest-web/src/service-api.ts';

const home = {
  version: 1, kind: 'home', room: 'D-8', timeZone: 'Asia/Amman', serverNow: 1_800_000_000_000,
  expiresAt: 1_800_000_650_000, revision: 2, officeOpen: true,
  profile: { title: { en: 'Inn', ar: 'نزل' }, policy: { en: 'Check-out', ar: 'المغادرة' },
    help: { en: 'Reception', ar: 'الاستقبال' }, opens: 0, closes: 1440, color: '#738293',
    extension: '012', currency: 'JOD', defaultLocale: 'en' },
} as const;
const item: ServiceOfferV1 = {
  serviceId: 'towels', departmentId: 'housekeeping', title: { en: 'Extra towels', ar: 'مَناشف إضافية' },
  description: { en: 'Bath linens', ar: 'مناشف استحمام' }, availability: 'listed', status: 'open',
  reviewRevision: 'a'.repeat(64), unitPriceMinor: 375, currency: 'JOD',
  opens: 0, closes: 1440, maxQuantity: 4, maxNoteUnits: 240, noteRequired: false,
};
const catalog = {
  version: 1, kind: 'catalog', room: home.room, timeZone: home.timeZone, propertyRevision: home.revision,
  serverNow: home.serverNow + 1, expiresAt: home.expiresAt, items: [item],
} as const;
const receipt = {
  version: 1, reference: 'R-1', status: 'new', quantity: 2, unitPriceMinor: 375, totalMinor: 750, currency: 'JOD',
} as const;

test('only a complete catalog for the active room, property revision and session may be displayed', () => {
  assert.deepEqual(catalogForStay(catalog, home), catalog);
  assert.equal(catalogForStay({ ...catalog, items: [] }, home).kind, 'catalog');
  for (const change of [{ room: 'E-7' }, { timeZone: 'UTC' }, { propertyRevision: 3 }, { expiresAt: home.expiresAt + 1 }]) {
    assert.equal(catalogForStay({ ...catalog, ...change }, home).kind, 'stale');
  }
  assert.equal(catalogForStay({ version: 1, kind: 'signed_out' }, home).kind, 'signed_out');
  for (const value of [null, {}, { ...catalog, extra: true }, { ...catalog, items: [item, item] },
    { ...catalog, serverNow: home.expiresAt }, { ...catalog, serverNow: home.serverNow - 1 },
    { version: 1, kind: 'signed_out', other: 1 }, { ...catalog, items: [{}] }]) {
    assert.equal(catalogForStay(value, home).kind, 'unavailable');
  }
});

test('the browser does not offer hidden, unchecked or contradictory options', () => {
  for (const change of [
    { serviceId: 'mystery' }, { title: { en: 'Only' } }, { description: { en: 'Other', ar: '' } },
    { departmentId: 'reception' }, { availability: 'hidden' }, { availability: 'paused' }, { status: 'out_of_stock' },
    { unitPriceMinor: 0.5 }, { currency: 'USD' }, { maxQuantity: 5 }, { maxNoteUnits: 241 }, { noteRequired: true },
    { opens: 1440 }, { closes: 0 }, { reviewRevision: '' }, { arbitrary: true },
  ]) {
    assert.equal(catalogForStay({ ...catalog, items: [{ ...item, ...change }] }, home).kind, 'unavailable');
  }
  for (const status of ['paused', 'out_of_stock', 'closed', 'no_coverage'] as const) {
    const offer = { ...item, status, availability: status === 'closed' || status === 'no_coverage' ? 'listed' as const : status };
    assert.equal(catalogForStay({ ...catalog, items: [offer] }, home).kind, 'catalog');
    assert.equal(reviewState(item, [offer]), 'unavailable');
    assert.equal(validDetails(offer, 1, ''), false);
  }
  assert.equal(reviewState(item, []), 'unavailable');
  assert.equal(reviewState(item, [{ ...item, reviewRevision: 'b'.repeat(64) }]), 'changed');
  assert.equal(reviewState(item, [{ ...item, unitPriceMinor: 345 }]), 'changed');
  assert.equal(reviewState(item, [item]), 'ready');
});

test('localized search and exact currency minor units are independent of the browser language', () => {
  for (const term of ['مناشف', 'استحمام', 'extra  TOWELS', 'linens', '']) assert.ok(matchesService(item, term));
  assert.ok(!matchesService(item, 'paper'));
  assert.match(money(375, 'JOD', 'en'), /0\.375/);
  assert.match(money(375, 'USD', 'en'), /3\.75/);
  assert.match(money(250, 'AED', 'en'), /2\.50/);
  assert.match(money(375, 'JOD', 'ar'), /٠٫٣٧٥|0\.375/);
  assert.equal(money(0, 'JOD', 'ar'), 'مجاني');
  assert.equal(money(0, 'JOD', 'en'), 'Complimentary');
});

test('required notes, exact quantity and the declared UTF-16 length are validated before review', () => {
  const repair = { ...item, serviceId: 'maintenance', departmentId: 'maintenance',
    noteRequired: true, maxQuantity: 1 } as const;
  assert.ok(validDetails(item, 2, 'منشفتان، من فضلك'));
  assert.ok(validDetails(repair, 1, 'Please check the tap'));
  for (const quantity of [0, 1.1, 5]) assert.ok(!validDetails(item, quantity, ''));
  for (const note of ['', '   ', '\0', '\ud800', '🛎'.repeat(121)]) assert.ok(!validDetails(repair, 1, note));
  assert.ok(validDetails(repair, 1, '🛎'.repeat(120)));
});

test('one deliberate confirmation has one pair of IDs and an explicit exact retry after an unknown response', async () => {
  const calls: SubmitServiceRequestV1[] = [];
  const send = async (body: SubmitServiceRequestV1) => {
    calls.push(body);
    if (calls.length === 1) throw Error('lost');
    return { kind: 'replayed', receipt };
  };
  const confirm = prepareIntent(item, 2, 'منشفتان من فضلك', send);
  assert.equal(calls.length, 0);
  const [first, concurrent] = await Promise.all([confirm(), confirm()]);
  assert.deepEqual(first, { kind: 'unknown' });
  assert.deepEqual(concurrent, first);
  assert.equal(calls.length, 1);
  assert.deepEqual(await confirm(), { kind: 'replayed', receipt });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], calls[0]);
  const { operationKey, draftId } = calls[0]!;
  for (const id of [operationKey, draftId]) assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.notEqual(operationKey, draftId);
  assert.deepEqual(calls[0], { version: 1, operationKey, draftId, draftRevision: 1, serviceId: 'towels',
    reviewRevision: item.reviewRevision, quantity: 2, note: 'منشفتان من فضلك' });
  await prepareIntent(item, 2, '', send)();
  assert.notEqual(calls[2]!.operationKey, operationKey);
  assert.notEqual(calls[2]!.draftId, draftId);
  assert.ok(!Object.hasOwn(calls[2]!, 'note'));
});

test('invalid pricing acknowledgements never become success, and denials are distinct from a lost response', async () => {
  for (const change of [{ currency: 'USD' }, { unitPriceMinor: 400, totalMinor: 800 }, { quantity: 1 }, { other: 1 }]) {
    assert.deepEqual(await prepareIntent(item, 2, '', async () => ({ kind: 'created', receipt: { ...receipt, ...change } }))(),
      { kind: 'unknown' });
  }
  for (const response of [{ kind: 'created', receipt }, { kind: 'review_required' }, { kind: 'conflict' },
    { kind: 'denied', reason: 'not_authorized' }, { kind: 'denied', reason: 'unavailable' }]) {
    assert.deepEqual(await prepareIntent(item, 2, '', async () => response)(), response);
  }
});

test('authenticated catalog and request transports send only the checked payload via the guest origin', async () => {
  const paths: string[] = [];
  const api = createGuestApi(async (path, options) => {
    paths.push(path);
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.referrerPolicy, 'no-referrer');
    const body = JSON.parse(String(options.body));
    if (path.endsWith('/services')) {
      assert.deepEqual(body, { kind: 'read' });
      return Response.json(catalog);
    }
    assert.deepEqual(Object.keys(body).sort(), ['draftId','draftRevision','operationKey','quantity','reviewRevision','serviceId','version']);
    return Response.json({ kind: 'created', receipt });
  });
  const controller = new AbortController();
  assert.deepEqual(await api.services.catalog(controller.signal), catalog);
  const result = await prepareIntent(item, 2, '', body => api.services.request(body, controller.signal))();
  assert.equal(result.kind, 'created');
  controller.abort();
  assert.equal(await api.services.catalog(controller.signal), null);
  assert.deepEqual(paths, ['/api/v1/guest/services', '/api/v1/guest/requests']);
});
