import { expect, test, type Page } from '@playwright/test';
import type { DiningCart, HotelDiningVenue, PromotionCampaign, ServiceLocation } from '../../src/features/hotel-commerce/types';

// Exercise the browser's real Vite module; no alternate implementation or mocked store.
// The existing Playwright configuration starts Vite in dev mode.
const moduleUrl = '/src/features/hotel-commerce/store.ts';
const property = 'dead-sea' as const;
const otherProperty = 'maison-noura' as const;
const venueId = 'qa-phase02-venue';
const campaignId = 'qa-phase02-campaign';
const itemId = 'qa-phase02-drink';
const clock = '2026-11-30T15:30:00+03:00';
const labels = (en: string, ar: string) => ({ en, ar });
const fullDay = { start: '00:00', end: '23:59', weekdays: [0, 1, 2, 3, 4, 5, 6] };
const artwork = { src: '/images/hilton-preview/terrace.webp', alt: 'Resort terrace' };
const venue: HotelDiningVenue = {
  id: venueId, name: labels('QA resort venue', 'مطعم اختبار'),
  description: labels('Test dining', 'اختبار الطعام'), cuisine: labels('Beverages', 'مشروبات'),
  image: artwork.src, department: 'food-beverage', hours: fullDay, enabled: true,
  destinations: ['room', 'pool', 'beach'], categories: [{ id: 'drinks', name: labels('Drinks', 'مشروبات') }],
  items: [{ id: itemId, categoryId: 'drinks', name: labels('QA drink', 'مشروب اختبار'),
    description: labels('Fresh drink', 'مشروب طازج'), priceMinor: 5000, image: artwork.src,
    available: true, dietary: labels('No stated allergens', 'لا مسببات حساسية مذكورة'),
    destinations: ['room', 'pool', 'beach'], modifiers: [] }],
  taxBps: 0, serviceBps: 0, settlement: 'room-account', allowCancel: true,
};
const campaign: PromotionCampaign = {
  id: campaignId, name: 'QA forty percent', title: labels('QA forty percent', 'خصم اختبار ٤٠٪'),
  description: labels('A limited offer', 'عرض محدود'), terms: labels('Selected beverages', 'مشروبات مختارة'),
  type: 'percentage', status: 'published', priority: 10, artwork: { en: artwork, ar: { ...artwork, alt: 'تراس المنتجع' } },
  visibility: { ...fullDay, start: '15:00', end: '16:00' },
  availability: { ...fullDay, start: '15:00', end: '16:00' },
  eligibility: { stage: 'active' }, action: { kind: 'menu', venueId },
  discount: { kind: 'percentage', amount: 40, venueIds: [venueId], categoryIds: ['drinks'], itemIds: [itemId], destinations: ['room', 'pool', 'beach'] },
};
const pool: ServiceLocation = {
  id: 'qa-pool', kind: 'pool', name: labels('QA pool', 'مسبح الاختبار'), active: true,
  zones: [{ id: 'qa-pool-zone', name: labels('Pool terrace', 'تراس المسبح'), active: true,
    hours: fullDay, venueIds: [venueId], points: [{ id: 'qa-lounger', name: labels('Lounger 8', 'كرسي ٨'), kind: 'lounger', active: true }] }],
};
const beach: ServiceLocation = {
  id: 'qa-beach', kind: 'beach', name: labels('QA beach', 'شاطئ الاختبار'), active: true,
  zones: [{ id: 'qa-beach-zone', name: labels('Beach terrace', 'تراس الشاطئ'), active: true,
    hours: fullDay, venueIds: [venueId], points: [{ id: 'qa-beach-seat', name: labels('Seat 4', 'مقعد ٤'), kind: 'seat', active: true }] }],
};

async function setup(page: Page) {
  await page.goto('/hotel');
  await expect(page.locator('main h1').first()).toBeVisible();
  await page.evaluate(async ({ moduleUrl, property, clock, venue, campaign, pool, beach }) => {
    const store = await import(moduleUrl) as typeof import('../../src/features/hotel-commerce/store');
    store.resetCommerce();
    store.setDemoTime(property, clock);
    store.saveVenue(property, venue);
    store.saveLocation(property, pool);
    store.saveLocation(property, beach);
    store.saveCampaign(property, campaign);
  }, { moduleUrl, property, clock, venue, campaign, pool, beach });
}

test('Phase 02 scheduling and artwork eligibility respect property, stay, and separate visibility/availability', async ({ page }) => {
  await setup(page);
  const results = await page.evaluate(async ({ moduleUrl, property, otherProperty, campaign, clock }) => {
    const s = await import(moduleUrl) as typeof import('../../src/features/hotel-commerce/store');
    const active = s.getStay(property, '412', 'active');
    const inactive = s.getStay(property, '412', 'inactive');
    const other = s.getStay(otherProperty, '412', 'active');
    const has = (id: string, stay = active) => s.eligibleCampaigns(s.getCommerce(stay.property), stay).some(c => c.id === id);
    const visibleAtStart = has(campaign.id);
    const inactiveHidden = !has(campaign.id, inactive);
    const isolated = !has(campaign.id, other);
    const missingArtwork = { ...campaign, id: 'qa-no-art', artwork: {} };
    s.saveCampaign(property, missingArtwork);
    const noArtworkHidden = !has(missingArtwork.id);
    const delayed = { ...campaign, id: 'qa-later-availability', availability: { ...campaign.availability, start: '15:45' } };
    s.saveCampaign(property, delayed);
    const visibleBeforeAvailable = has(delayed.id);
    const cannotRedeemYet = !s.offerAvailable(delayed, active, clock);
    s.setDemoTime(property, '2026-11-30T14:59:00+03:00');
    const hiddenBefore = !has(campaign.id);
    s.setDemoTime(property, '2026-11-30T16:01:00+03:00');
    const hiddenAfter = !has(campaign.id);
    s.setDemoTime(property, clock);
    s.saveCampaign(property, { ...campaign, status: 'paused' });
    const hiddenPaused = !has(campaign.id);
    s.saveCampaign(property, { ...campaign, status: 'draft' });
    const hiddenDraft = !has(campaign.id);
    s.saveCampaign(property, { ...campaign, status: 'archived' });
    const hiddenArchived = !has(campaign.id);
    return { visibleAtStart, inactiveHidden, isolated, noArtworkHidden, visibleBeforeAvailable, cannotRedeemYet, hiddenBefore, hiddenAfter, hiddenPaused, hiddenDraft, hiddenArchived };
  }, { moduleUrl, property, otherProperty, campaign, clock });
  expect(results).toEqual({ visibleAtStart: true, inactiveHidden: true, isolated: true, noArtworkHidden: true,
    visibleBeforeAvailable: true, cannotRedeemYet: true, hiddenBefore: true, hiddenAfter: true,
    hiddenPaused: true, hiddenDraft: true, hiddenArchived: true });
});

test('Phase 02 quote revalidation prevents stale prices and duplicate orders; confirmed snapshots stay fixed', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(async ({ moduleUrl, property, otherProperty, venueId, itemId, campaign, venue }) => {
    const s = await import(moduleUrl) as typeof import('../../src/features/hotel-commerce/store');
    const stay = s.getStay(property, '412', 'active');
    const cart: DiningCart = { ...s.getCart(s.getCommerce(property), stay.id, venueId),
      lines: [{ id: 'line1', itemId, quantity: 2, modifierIds: [], note: 'No ice' }],
      destination: { kind: 'room', room: '412', instructions: 'Please knock' }, campaignId: campaign.id };
    s.saveCart(property, stay.id, cart);
    const first = s.quoteCart(s.getCommerce(property), stay, cart);
    s.saveCampaign(property, { ...campaign, status: 'paused' });
    const changed = s.submitOrder(property, stay, cart, first.pricing.signature);
    const beforeConfirmation = s.getCommerce(property).orders.filter(o => o.cartId === cart.id).length;
    const revised = s.quoteCart(s.getCommerce(property), stay, cart);
    const confirmed = s.submitOrder(property, stay, cart, revised.pricing.signature);
    if (!confirmed.ok) throw new Error(`Valid quote rejected: ${confirmed.reason} ${confirmed.errors.join(', ')}`);
    s.submitOrder(property, stay, cart, revised.pricing.signature);
    s.saveVenue(property, { ...venue, items: venue.items.map(i => ({ ...i, priceMinor: 9000 })) });
    const orders = s.getCommerce(property).orders.filter(o => o.cartId === cart.id);
    return { first: first.pricing, firstErrors: first.errors, changed, beforeConfirmation, revised: revised.pricing,
      orderCount: orders.length, order: orders[0], otherHasOrder: s.getCommerce(otherProperty).orders.some(o => o.id === confirmed.order.id) };
  }, { moduleUrl, property, otherProperty, venueId, itemId, campaign, venue });
  expect(result.firstErrors).toEqual([]);
  expect(result.first.subtotalMinor).toBe(10000);
  expect(result.first.discountMinor).toBe(4000);
  expect(result.first.totalMinor).toBe(6000);
  expect(result.changed).toMatchObject({ ok: false, reason: 'price-changed' });
  expect(result.beforeConfirmation).toBe(0);
  expect(result.revised.totalMinor).toBe(10000);
  expect(result.revised.signature).not.toBe(result.first.signature);
  expect(result.orderCount).toBe(1);
  expect(result.order).toMatchObject({ property, room: '412', department: 'food-beverage', status: 'pending', pricing: { totalMinor: 10000, discountMinor: 0 } });
  expect(result.order.pricing.lines[0]).toMatchObject({ unitMinor: 5000, quantity: 2, note: 'No ice' });
  expect(result.otherHasOrder).toBe(false);
});

test('Phase 02 room, pool and beach destinations reject invalid points, inactive stays and unavailable items', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(async ({ moduleUrl, property, venueId, itemId, pool, beach, venue }) => {
    const s = await import(moduleUrl) as typeof import('../../src/features/hotel-commerce/store');
    const stay = s.getStay(property, '412', 'active');
    const inactive = s.getStay(property, '412', 'expired');
    const cart: DiningCart = { ...s.getCart(s.getCommerce(property), stay.id, venueId), lines: [{ id: 'line1', itemId, quantity: 1, modifierIds: [], note: '' }] };
    const errors = (draft: DiningCart, ctx = stay) => s.quoteCart(s.getCommerce(property), ctx, draft).errors;
    const room = { ...cart, destination: { kind: 'room' as const, room: '412', instructions: '' } };
    const poolOrder = { ...cart, destination: { kind: 'pool' as const, locationId: pool.id, zoneId: pool.zones[0].id, pointId: pool.zones[0].points[0].id, instructions: '' } };
    const beachOrder = { ...cart, destination: { kind: 'beach' as const, locationId: beach.id, zoneId: beach.zones[0].id, pointId: beach.zones[0].points[0].id, instructions: '' } };
    const validRoom = errors(room);
    const validPool = errors(poolOrder);
    const validBeach = errors(beachOrder);
    const browsing = errors(cart);
    const missingDestination = s.submitOrder(property, stay, cart, s.quoteCart(s.getCommerce(property), stay, cart).pricing.signature);
    const wrongRoom = errors({ ...room, destination: { ...room.destination, room: '410' } });
    const missingPoint = errors({ ...poolOrder, destination: { ...poolOrder.destination, pointId: undefined } });
    const invalidPoint = errors({ ...poolOrder, destination: { ...poolOrder.destination, pointId: 'wrong-point' } });
    const inactiveErrors = errors(room, inactive);
    s.saveLocation(property, { ...pool, zones: pool.zones.map(z => ({ ...z, active: false })) });
    const closedPool = errors(poolOrder);
    s.saveVenue(property, { ...venue, items: venue.items.map(i => ({ ...i, available: false })) });
    const unavailableItem = errors(room);
    return { validRoom, validPool, validBeach, browsing, missingDestination, wrongRoom, missingPoint, invalidPoint, inactiveErrors, closedPool, unavailableItem };
  }, { moduleUrl, property, venueId, itemId, pool, beach, venue });
  expect(result.validRoom).toEqual([]);
  expect(result.validPool).toEqual([]);
  expect(result.validBeach).toEqual([]);
  expect(result.browsing).not.toContain('destination-required');
  expect(result.missingDestination).toMatchObject({ ok: false, reason: 'invalid', errors: expect.arrayContaining(['destination-required']) });
  expect(result.wrongRoom).toContain('room-mismatch');
  expect(result.missingPoint).toContain('point-required');
  expect(result.invalidPoint).toContain('point-unavailable');
  expect(result.inactiveErrors).toContain('stay-inactive');
  expect(result.closedPool).toContain('destination-unavailable');
  expect(result.unavailableItem).toContain('item-unavailable');
});

test('Phase 02 fulfillment is ordered, stay-specific and terminal; reset only affects its property', async ({ page }) => {
  await setup(page);
  const result = await page.evaluate(async ({ moduleUrl, property, otherProperty, venueId, itemId, campaign }) => {
    const s = await import(moduleUrl) as typeof import('../../src/features/hotel-commerce/store');
    const stay = s.getStay(property, '412', 'active');
    const differentRoom = s.getStay(property, '410', 'active');
    const other = s.getStay(otherProperty, '412', 'active');
    const cart: DiningCart = { ...s.getCart(s.getCommerce(property), stay.id, venueId), lines: [{ id: 'line1', itemId, quantity: 1, modifierIds: [], note: '' }], destination: { kind: 'room', room: '412', instructions: '' } };
    s.saveCart(property, stay.id, cart);
    const submitted = s.submitOrder(property, stay, cart, s.quoteCart(s.getCommerce(property), stay, cart).pricing.signature);
    if (!submitted.ok) throw new Error('Order creation failed: ' + submitted.errors.join(', '));
    const order = submitted.order;
    const wrongCancel = s.guestCancelOrder(property, differentRoom.id, order.id);
    const wrongPropertyTransition = s.transitionOrder(otherProperty, order.id, 'accepted');
    const forbiddenSkip = s.transitionOrder(property, order.id, 'delivered');
    const transitions = (['accepted', 'preparing', 'ready', 'on-way', 'delivered'] as const).map(status => s.transitionOrder(property, order.id, status));
    const terminal = s.transitionOrder(property, order.id, 'accepted');
    const final = s.getCommerce(property).orders.find(o => o.id === order.id)!;
    s.recordInteraction(property, stay.id, campaign.id, 'impression', 'home');
    s.recordInteraction(property, stay.id, campaign.id, 'impression', 'home');
    const impressions = s.getCommerce(property).interactions.filter(e => e.stayId === stay.id && e.campaignId === campaign.id && e.kind === 'impression').length;
    s.endDemoStay(property, stay.room);
    const nextStay = s.getStay(property, stay.room, 'active');
    const otherStable = s.getStay(otherProperty, other.room, 'active').id === other.id;
    s.saveCampaign(otherProperty, { ...campaign, id: 'qa-other-campaign' });
    s.resetCommerce(property);
    return { wrongCancel, wrongPropertyTransition, forbiddenSkip, transitions, terminal, final, impressions,
      stayIds: [stay.id, nextStay.id, differentRoom.id, other.id], otherStable,
      resetOrderRemoved: !s.getCommerce(property).orders.some(o => o.id === order.id),
      otherRetained: s.getCommerce(otherProperty).campaigns.some(c => c.id === 'qa-other-campaign') };
  }, { moduleUrl, property, otherProperty, venueId, itemId, campaign });
  expect(result.wrongCancel).toBe(false);
  expect(result.wrongPropertyTransition).toBe(false);
  expect(result.forbiddenSkip).toBe(false);
  expect(result.transitions).toEqual([true, true, true, true, true]);
  expect(result.terminal).toBe(false);
  expect(result.final.status).toBe('delivered');
  expect(result.final.events.map(e => e.status)).toEqual(['pending', 'accepted', 'preparing', 'ready', 'on-way', 'delivered']);
  expect(result.impressions).toBe(1);
  expect(new Set(result.stayIds).size).toBe(4);
  expect(result.otherStable).toBe(true);
  expect(result.resetOrderRemoved).toBe(true);
  expect(result.otherRetained).toBe(true);
});
