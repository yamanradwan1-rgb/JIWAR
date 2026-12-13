// W00 historical diagnostic. From the project root after npm ci:
// node docs/autonomy/evidence/W00-backend-probes.mjs
// Exit 1 = unmet product criteria, 2 = invalid experiment. Not an E2E suite.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import process from 'node:process';
import { URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const source = new URL('../../../src/features/hotel-commerce/', import.meta.url);
const baseline = 'f3ab5182dfe1de64e681cf0b9f6ae8843041031f';
const files = {
  'pricing.ts':   '8a5c195cf2ea3c64d6f659d1b36f7fcf46ea2c5ae4cead672d62ebc3092c6920',
  'seed.ts':      'f722139e2b3325202639fc33c96e007233c8c8c840f3227344a80694e672dcd1',
  'selectors.ts': 'e34565c2076b5be9c48b4d3327c35ed68bf3a546128081b099ed30c61ccee915',
  'store.ts':     '2588bfbb0fb4c445354e66654a324f8363e68d55e8bccac26f6ff055c9e27554',
  'types.ts':     'af99016e218d18a5afc97f63e4013a4e2b9936f5797a96e1412b3498edd4f51d',
};

const results = [];
const copy = value => globalThis.structuredClone(value);
function verify(title, observed, expected) {
  results.push({ title, status: isDeepStrictEqual(observed, expected) ? 'PASS' : 'FAIL', observed, expected });
}
function policy(title, observed) {
  results.push({ title, status: 'OPEN_POLICY', observed });
}

// One isolated process, no browser, no real storage. Each fresh import has
// independent module state; instances deliberately share one synthetic store.
const persisted = new Map();
let failWrite = false;
let sequence = 0;
const openStore = () => import(new URL('store.ts?instance=' + ++sequence, source));
const property = 'dead-sea', city = 'maison-noura', venue = 'seafront-table';
const at = hm => '2026-11-30T' + hm + ':00+03:00';
const room = { kind: 'room', room: '412', instructions: '' };
const line = { id: 'a', itemId: 'iced-coffee', quantity: 2, modifierIds: ['extra-shot'], note: 'بلا ثلج' };
const pool = { kind: 'pool', locationId: 'main-pool', zoneId: 'pool-deck', pointId: 'pool-lounger-1', instructions: '' };

function checkWindows(s, selectors, seed, stay) {
  const hour = seed.campaigns[0];
  verify('Seed: venues, items, locations, campaigns, city locations', [
    seed.venues.length, seed.venues.reduce((n, v) => n + v.items.length, 0),
    seed.locations.length, seed.campaigns.length, s.getCommerce(city).locations.length,
  ], [3, 17, 3, 2, 1]);
  verify('Stay starts inclusive, ends exclusive', [
    selectors.activeStay(stay, stay.checkIn), selectors.activeStay(stay, stay.checkOut),
  ], [true, false]);
  verify('Visibility separate from use', ['11:59', '12:00', '15:59', '16:00', '17:59', '18:00'].map(h =>
    [s.campaignState(hour, stay, at(h)) === 'active', s.offerAvailable(hour, stay, at(h))]),
  [[false, false], [true, false], [true, false], [true, true], [true, true], [false, false]]);
  verify('Breakfast eligibility by meal plan', ['412', '410', '305'].map(r =>
    s.eligibleCampaigns(seed, s.getStay(property, r, 'active')).some(c => c.id === 'breakfast-tomorrow')),
  [true, false, false]);
  const overnight = { start: '22:00', end: '02:00', weekdays: [1], from: '2026-11-30', until: '2026-11-30' };
  verify('Overnight anchors to prior weekday',
    ['2026-11-30T21:59', '2026-11-30T22:00', '2026-12-01T01:59', '2026-12-01T02:00']
      .map(a => s.inWindow(overnight, a)), [false, true, true, false]);
  policy('Equal endpoints: is 12:00 to 12:00 open at 02:30?',
    s.inWindow({ ...overnight, start: '12:00', end: '12:00' }, at('02:30')));
}

function checkQuote(s, seed, stay, cart) {
  const quote = (data = seed, draft = cart) => s.quoteCart(data, stay, draft);
  const fees = copy(seed);
  fees.venues[0].serviceBps = 1000;
  fees.venues[0].taxBps = 1600;
  const { errors, pricing: price } = quote(fees);
  verify('Two coffees + shots, 40% on base, 10% service, 16% tax',
    [errors, price.subtotalMinor, price.discountMinor, price.serviceMinor, price.taxMinor, price.totalMinor],
    [[], 10500, 3600, 690, 1214, 8804]);
  const two = copy(seed), better = { ...copy(seed.campaigns[0]), id: 'better', priority: 1 };
  better.discount.amount = 50;
  two.campaigns.push(better);
  const best = quote(two).pricing;
  verify('Higher benefit wins without stacking', [best.discountMinor, best.lines[0].campaignId], [4500, 'better']);
  const cap = copy(seed);
  cap.campaigns[0].discount.maxQuantity = 1;
  function split(x, y) {
    const items = [
      { ...line, id: x, quantity: 1, modifierIds: [], itemId: 'sparkling-water' },
      { ...line, id: y, quantity: 1, modifierIds: [] },
    ];
    return quote(cap, { ...cart, lines: items }).pricing.discountMinor;
  }
  policy('One-unit cap: same basket with reversed line IDs', [split('a', 'b'), split('b', 'a')]);
  verify('Room mismatch, pool, missing point, unknown point',
    [{ ...room, room: '410' }, pool, { ...pool, pointId: undefined }, { ...pool, pointId: 'absent' }]
      .map(destination => quote(seed, { ...cart, destination }).errors),
    [['room-mismatch'], [], ['point-required'], ['point-unavailable']]);
  const chair = copy(seed);
  chair.locations[1].zones[0].points[0].active = false;
  verify('Recheck closure before order', quote(chair, { ...cart, destination: pool }).errors, ['point-unavailable']);
  verify('Duplicate modifier, quantity cap, empty basket',
    [[{ ...line, modifierIds: ['extra-shot', 'extra-shot'] }], [{ ...line, quantity: 21 }], []]
      .map(lines => quote(seed, { ...cart, lines }).errors),
    [['modifier-unavailable'], ['invalid-quantity'], ['cart-empty']]);
  const draft = { ...cart, destination: undefined };
  const browsing = quote(seed, draft);
  verify('No destination allowed in browsing only',
    [browsing.errors, s.submitOrder(property, stay, draft, browsing.pricing.signature).errors],
    [[], ['destination-required']]);
}

// Independent integer half-up oracle. A vector is one single-line quote,
// not an independent end-to-end order or proof of a hotel's tax policy.
function checkMatrix(s, seed, stay, cart) {
  const roundBps = (n, b) => Number((BigInt(n) * BigInt(b) + 5000n) / 10000n);
  const prices = [0, 1, 5, 500, 2001, 4500, 100000000], discounts = [1, 33, 40, 50, 99, 100];
  const rates = [0, 1, 1000, 1600, 10000], quantities = [1, 2, 7, 20];
  let count = 0, matches = 0;
  for (const amount of prices) for (const pct of discounts) {
    for (const rate of rates) for (const quantity of quantities) {
      const data = copy(seed);
      data.venues[0].items[0].priceMinor = amount;
      data.venues[0].serviceBps = rate;
      data.venues[0].taxBps = rate;
      data.campaigns[0].discount.amount = pct;
      const { errors, pricing } = s.quoteCart(data, stay, { ...cart, lines: [{ ...line, quantity, modifierIds: [] }] });
      const subtotal = amount * quantity, discount = roundBps(subtotal, 100 * pct), net = subtotal - discount;
      const service = roundBps(net, rate), tax = roundBps(net + service, rate);
      count++;
      if (isDeepStrictEqual([errors, pricing.discountMinor, pricing.serviceMinor, pricing.taxMinor, pricing.totalMinor],
        [[], discount, service, tax, net + service + tax])) matches++;
    }
  }
  verify('BigInt: matches / total', [matches, count], [840, 840]);
}

function checkSerial(s, seed, stay, cart, signature) {
  s.saveCart(property, stay.id, cart);
  s.setDemoTime(property, at('18:00'));
  const stale = s.submitOrder(property, stay, cart, signature);
  verify('Expired review requires new confirmation',
    [stale.ok, stale.reason, stale.pricing.totalMinor, s.getCommerce(property).orders.length],
    [false, 'price-changed', 10500, 0]);
  s.setDemoTime(property, at('16:30'));
  const placed = s.submitOrder(property, stay, cart, signature);
  const edit = copy(seed.venues[0]);
  edit.items[0].priceMinor += 1000;
  s.saveVenue(property, edit);
  const retry = s.submitOrder(property, stay, cart, signature);
  verify('Serial replay returns same order after menu edit',
    [retry.order.id === placed.order.id, retry.order.pricing.totalMinor, s.getCommerce(property).orders.length],
    [true, 6900, 1]);
  const changed = s.submitOrder(property, stay, { ...cart, lines: [{ ...line, quantity: 1 }] }, signature);
  verify('Changed payload under used key must not be accepted as identical', changed.ok, false);
  verify('Simple guard and terminal status',
    ['delivered', 'accepted', 'preparing', 'ready', 'on-way', 'delivered', 'accepted']
      .map(status => s.transitionOrder(property, placed.order.id, status)), [false, true, true, true, true, true, false]);
  s.endDemoStay(property, stay.room);
  const next = s.getStay(property, stay.room, 'active');
  policy('After end: previous accepted, epoch changed, replacement status',
    [s.submitOrder(property, stay, cart, signature).ok, next.id !== stay.id, next.status]);
}

async function checkPersistence(stay, cart, signature) {
  persisted.clear();
  const a = await openStore(), b = await openStore();
  const first = a.submitOrder(property, stay, cart, signature);
  const second = b.submitOrder(property, stay, cart, signature);
  const read = await openStore();
  verify('Two stores with one cart must acknowledge the same persisted reference',
    [first.ok, second.ok, first.order.id === second.order.id, read.getCommerce(property).orders.length,
      read.getCommerce(property).orders[0].id === first.order.id], [true, true, true, 1, true]);
  b.setDemoTime(city, at('15:00'));
  a.setDemoTime(property, at('16:00'));
  verify('Other property must retain its newer time', (await openStore()).getCommerce(city).now, at('15:00'));
  persisted.clear();
  const loss = await openStore();
  failWrite = true;
  const dropped = loss.submitOrder(property, stay, cart, signature);
  failWrite = false;
  const recovered = await openStore();
  verify('Failed persistence must not acknowledge a lost order',
    [dropped.ok, loss.getPersistenceError(), recovered.getCommerce(property).orders.length], [false, true, 0]);
}

async function checkHistory(stay, cart, signature) {
  persisted.clear();
  const s = await openStore();
  const id = s.submitOrder(property, stay, cart, signature).order.id;
  verify('Two assignment changes must have audit history in addition to creation',
    [s.assignOrder(property, id, 'leila'), s.assignOrder(property, id, 'maya'), s.getCommerce(property).orders[0].events.length],
    [true, true, 3]);
  verify('Dispatch must not bypass acceptance and preparation via clarification',
    [s.transitionOrder(property, id, 'clarification', 'Question'), s.transitionOrder(property, id, 'on-way')],
    [true, false]);
}

async function main() {
  for (const [name, digest] of Object.entries(files)) {
    const body = readFileSync(new URL(name, source));
    if (createHash('sha256').update(body).digest('hex') !== digest) {
      throw new Error('Historical W00 probe requires the original ' + name + ' at ' + baseline);
    }
  }
  // The application uses Vite extensionless TS imports. Resolve only known,
  // relative domain modules; use the installed project React without a mock.
  const hooks = registerHooks({ resolve(id, context, next) {
    if (context.parentURL?.startsWith(source.href) && ['./selectors', './pricing', './seed'].includes(id)) {
      return { url: new URL(id + '.ts', source).href, shortCircuit: true };
    }
    return next(id, context);
  } });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: key => persisted.get(key) ?? null,
      setItem(key, value) {
        if (failWrite) throw new Error('Synthetic storage write failure');
        persisted.set(key, value);
      },
    } });
    const s = await openStore(), selectors = await import(new URL('selectors.ts', source));
    const stay = s.getStay(property, room.room, 'active'), seed = s.getCommerce(property);
    const cart = { ...s.getCart(seed, stay.id, venue), lines: [line], destination: room };
    const { signature } = s.quoteCart(seed, stay, cart).pricing;
    checkWindows(s, selectors, seed, stay);
    checkQuote(s, seed, stay, cart);
    checkMatrix(s, seed, stay, cart);
    checkSerial(s, seed, stay, cart, signature);
    await checkPersistence(stay, cart, signature);
    await checkHistory(stay, cart, signature);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
    hooks.deregister();
  }
  const counts = { PASS: 0, FAIL: 0, OPEN_POLICY: 0 };
  for (const row of results) counts[row.status]++;
  process.stdout.write(JSON.stringify({ baseline, node: process.version, storage: 'synthetic Map', counts, results }, null, 2) + '\n');
  if (counts.FAIL) process.exitCode = 1;
}

try { await main(); }
catch (error) {
  process.stderr.write('Invalid W00 experiment: ' + error.message + '\n');
  process.exitCode = 2;
}
