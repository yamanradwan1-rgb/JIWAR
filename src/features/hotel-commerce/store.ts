import { useSyncExternalStore } from 'react';
import type { ProfileId } from '@/types';
import type { CampaignInteraction, CommerceState, DiningCart, DiningOrder, DiningStatus, HotelDiningVenue, PromotionCampaign, PropertyCommerce, ServiceLocation, StayContext, SubmitResult } from './types';
import { createPropertySeed } from './seed';
import { activeStay, destinationLabel, timestamp } from './selectors';
import { quoteCart } from './pricing';

export { campaignState, eligibleCampaigns, offerAvailable, inWindow, venueOpen, destinationLabel } from './selectors';
export { quoteCart } from './pricing';
const storageKey = 'jiwar.hotel-commerce.v1';
const propertyIds: ProfileId[] = ['dead-sea', 'maison-noura'];
const stayRooms = ['412', '410', '305'];
const maxArtworkChars = 1024 * 1024;
const initialState = (): CommerceState => ({ version: 1, properties: { 'dead-sea': createPropertySeed('dead-sea'), 'maison-noura': createPropertySeed('maison-noura') } });
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

let storageFailure = false;
export const getPersistenceError = () => storageFailure;

function validPersistedProperty(value: unknown, property: ProfileId): value is PropertyCommerce {
  if (!isRecord(value) || typeof value.now !== 'string' || !Number.isFinite(timestamp(value.now)) || !isRecord(value.stayEpochs) || !isRecord(value.carts)) return false;
  if (!stayRooms.every(room => Number.isSafeInteger(value.stayEpochs && (value.stayEpochs as Record<string, unknown>)[room]) && Number((value.stayEpochs as Record<string, unknown>)[room]) >= 1)) return false;
  const idRows = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.every(r => isRecord(r) && typeof r.id === 'string') && new Set(v.map(r => r.id)).size === v.length;
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(s => typeof s === 'string');
  const fields = (v: Record<string, unknown>, keys: string[]) => keys.every(k => typeof v[k] === 'string');
  const numbers = (v: Record<string, unknown>, keys: string[]) => keys.every(k => Number.isFinite(v[k]));
  const date = (v: unknown) => typeof v === 'string' && Number.isFinite(timestamp(v));
  const kinds = (v: unknown) => strings(v) && v.every(k => ['room','pool','beach'].includes(k) && !(property === 'maison-noura' && k === 'beach'));
  const destination = (v: unknown) => isRecord(v) && kinds([v.kind]) && typeof v.instructions === 'string' && ['room','locationId','zoneId','pointId'].every(k => v[k] === undefined || typeof v[k] === 'string');
  const statuses = ['pending','accepted','preparing','ready','on-way','delivered','rejected','cancelled','issue','clarification'];
  const window = (v: unknown) => isRecord(v) && typeof v.start === 'string' && typeof v.end === 'string' && Array.isArray(v.weekdays) && v.weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6) && ['from','until'].every(k => v[k] === undefined || typeof v[k] === 'string');
  const localized = (v: unknown) => isRecord(v) && typeof v.en === 'string' && typeof v.ar === 'string';
  const artwork = (v: unknown) => isRecord(v) && Object.entries(v).every(([key, art]) => ['en','ar'].includes(key) && isRecord(art) && typeof art.src === 'string' && validArtwork(art.src) && typeof art.alt === 'string');
  const discount = (v: unknown) => isRecord(v) && ['fixed','percentage'].includes(String(v.kind)) && Number.isFinite(v.amount) && ['venueIds','categoryIds','itemIds','destinations'].every(k => strings(v[k]));
  if (!idRows(value.campaigns) || !value.campaigns.every(c => fields(c,['name','type']) && localized(c.title) && localized(c.description) && localized(c.terms) && window(c.visibility) && window(c.availability) && artwork(c.artwork) && isRecord(c.action) && typeof c.action.kind === 'string' && isRecord(c.eligibility) && typeof c.eligibility.stage === 'string' && Number.isFinite(c.priority) && ['draft','published','paused','archived'].includes(String(c.status)) && (c.discount === undefined || discount(c.discount)))) return false;
  if (!idRows(value.venues) || !value.venues.every(v => fields(v,['image','department','settlement']) && numbers(v,['taxBps','serviceBps']) && typeof v.enabled === 'boolean' && typeof v.allowCancel === 'boolean' && localized(v.name) && localized(v.description) && localized(v.cuisine) && window(v.hours) && kinds(v.destinations) && idRows(v.categories) && v.categories.every(c => localized(c.name)) && idRows(v.items) && v.items.every(i => fields(i,['categoryId','image']) && numbers(i,['priceMinor']) && typeof i.available === 'boolean' && localized(i.name) && localized(i.description) && localized(i.dietary) && kinds(i.destinations) && idRows(i.modifiers) && i.modifiers.every(m => localized(m.name) && numbers(m,['priceMinor']))))) return false;
  if (!idRows(value.locations) || !value.locations.every(l => kinds([l.kind]) && typeof l.active === 'boolean' && localized(l.name) && idRows(l.zones) && l.zones.every(z => typeof z.active === 'boolean' && localized(z.name) && window(z.hours) && strings(z.venueIds) && idRows(z.points) && z.points.every(p => typeof p.active === 'boolean' && typeof p.kind === 'string' && localized(p.name))))) return false;
  const pricing = (v: unknown) => isRecord(v) && numbers(v,['subtotalMinor','discountMinor','taxMinor','serviceMinor','totalMinor']) && typeof v.signature === 'string' && idRows(v.lines) && v.lines.every(l => fields(l,['itemId','note']) && numbers(l,['quantity','unitMinor','originalMinor','discountMinor','totalMinor']) && localized(l.name) && Array.isArray(l.modifierNames) && l.modifierNames.every(localized));
  if (!idRows(value.orders) || !value.orders.every(o => o.property === property && typeof o.stayId === 'string' && o.stayId.startsWith(property + ':') && fields(o,['cartId','room','venueId','department','settlement']) && statuses.includes(String(o.status)) && typeof o.allowCancel === 'boolean' && date(o.createdAt) && pricing(o.pricing) && destination(o.destination) && localized(o.destinationLabel) && localized(o.venueName) && Array.isArray(o.events) && o.events.length > 0 && o.events.every(e => isRecord(e) && statuses.includes(String(e.status)) && date(e.at) && (e.note === undefined || typeof e.note === 'string')))) return false;
  if (!Array.isArray(value.interactions) || !value.interactions.every(i => isRecord(i) && typeof i.stayId === 'string' && i.stayId.startsWith(property + ':') && fields(i,['key','campaignId']) && ['impression','click'].includes(String(i.kind)) && date(i.at))) return false;
  return Object.entries(value.carts).every(([stayId, carts]) => stayId.startsWith(property + ':') && isRecord(carts) && Object.entries(carts).every(([venueId, cart]) => isRecord(cart) && cart.venueId === venueId && typeof cart.id === 'string' && (cart.destination === undefined || destination(cart.destination)) && idRows(cart.lines) && cart.lines.every(l => fields(l,['itemId','note']) && numbers(l,['quantity']) && strings(l.modifierIds))));
}
function restore(): CommerceState {
  const fresh = initialState();
  try {
    if (typeof localStorage === 'undefined') return fresh;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fresh;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.properties)) return fresh;
    for (const property of propertyIds) {
      const saved = parsed.properties[property];
      if (validPersistedProperty(saved, property)) fresh.properties[property] = saved;
    }
  } catch { storageFailure = true; }
  return fresh;
}

let state = freeze(restore());
const subscribers = new Set<() => void>();
const subscribe = (fn: () => void) => { subscribers.add(fn); return () => { subscribers.delete(fn); }; };
function commit(next: CommerceState) {
  state = freeze(next);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, JSON.stringify(state));
    storageFailure = false;
  } catch { storageFailure = true; }
  for (const notify of [...subscribers]) notify();
}
function replaceProperty(property: ProfileId, next: PropertyCommerce) {
  if (next === state.properties[property]) return;
  commit({ version: 1, properties: { ...state.properties, [property]: next } });
}

export function getCommerce(property: ProfileId): PropertyCommerce { return state.properties[property]; }
export function useCommerce(property: ProfileId): PropertyCommerce {
  return useSyncExternalStore(subscribe, () => getCommerce(property), () => getCommerce(property));
}

let idSequence = 0;
export function makeId(prefix: string): string {
  const random = typeof globalThis.crypto?.randomUUID === 'function' ? globalThis.crypto.randomUUID() : Date.now().toString(36) + '-' + (++idSequence).toString(36) + '-' + Math.random().toString(36).slice(2);
  return prefix + '-' + random;
}

const fixtureStays = {
  '412': { checkIn: '2026-11-29T15:00:00+03:00', checkOut: '2026-12-02T12:00:00+03:00', mealPlan: 'room-only' },
  '410': { checkIn: '2026-11-30T12:00:00+03:00', checkOut: '2026-12-03T12:00:00+03:00', mealPlan: 'breakfast-included' },
  // Guest's explicit active preview is supported for each selectable room.
  '305': { checkIn: '2026-11-30T12:00:00+03:00', checkOut: '2026-12-04T12:00:00+03:00', mealPlan: 'unknown' },
} as const;
export function getStay(property: ProfileId, room: string, status: string): StayContext {
  const known = Object.hasOwn(fixtureStays, room);
  const fixture = known ? fixtureStays[room as keyof typeof fixtureStays] : { checkIn: '', checkOut: '', mealPlan: 'unknown' as const };
  let resolvedStatus = known && ['active', 'inactive', 'expired', 'error'].includes(status) ? status : 'error';
  if (resolvedStatus === 'active') {
    const now = timestamp(getCommerce(property).now);
    if (now >= timestamp(fixture.checkOut)) resolvedStatus = 'expired';
    else if (now < timestamp(fixture.checkIn)) resolvedStatus = 'inactive';
  }
  const epoch = known ? getCommerce(property).stayEpochs[room] ?? 1 : 0;
  return { property, room, status: resolvedStatus, id: [property, room, epoch, resolvedStatus].join(':'), ...fixture };
}

function stayIsCurrent(property: ProfileId, stayId: string): boolean {
  const room = stayId.split(':')[1];
  const stay = getStay(property, room, 'active');
  return stay.id === stayId && activeStay(stay, getCommerce(property).now);
}

export function setDemoTime(property: ProfileId, iso: string): void {
  const ms = timestamp(iso);
  if (!Number.isFinite(ms)) return;
  const data = getCommerce(property);
  // Preserve a human-readable Amman offset even when the caller supplies UTC
  // or a datetime-local form value.
  const now = new Date(ms + 3 * 3600000).toISOString().slice(0, 19) + '+03:00';
  if (timestamp(data.now) !== ms) replaceProperty(property, { ...data, now });
}

export function resetCommerce(property?: ProfileId): void {
  if (property) {
    const seed = createPropertySeed(property);
    const old = getCommerce(property);
    for (const room of stayRooms) seed.stayEpochs[room] = (old.stayEpochs[room] ?? 0) + 1;
    replaceProperty(property, seed);
  } else {
    const next = initialState();
    for (const id of propertyIds) for (const room of stayRooms) next.properties[id].stayEpochs[room] = (getCommerce(id).stayEpochs[room] ?? 0) + 1;
    commit(next);
  }
}

export function endDemoStay(property: ProfileId, room: string): void {
  if (!stayRooms.includes(room)) return;
  const data = getCommerce(property);
  const epoch = data.stayEpochs[room] ?? 1;
  const prefix = [property, room, epoch].join(':') + ':';
  const carts = Object.fromEntries(Object.entries(data.carts).filter(([id]) => !id.startsWith(prefix)));
  replaceProperty(property, { ...data, stayEpochs: { ...data.stayEpochs, [room]: epoch + 1 }, carts });
}

function upsert<T extends { id: string }>(rows: T[], value: T): T[] {
  if (!value.id) return rows;
  const copy = clone(value);
  return rows.some(r => r.id === copy.id) ? rows.map(r => r.id === copy.id ? copy : r) : [...rows, copy];
}

function validArtwork(src: string): boolean {
  return typeof src === 'string' && src.length <= maxArtworkChars && (/^\/images\/[a-zA-Z0-9_./-]+\.(?:svg|png|webp|jpe?g|gif)$/i.test(src) && !src.includes('..') || /^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src));
}

export function saveCampaign(property: ProfileId, campaign: PromotionCampaign): void {
  const data = getCommerce(property);
  const copy = clone(campaign);
  for (const lang of ['en', 'ar'] as const) {
    const art = copy.artwork[lang];
    if (art && (!validArtwork(art.src) || typeof art.alt !== 'string')) throw new Error('invalid-artwork');
  }
  replaceProperty(property, { ...data, campaigns: upsert(data.campaigns, copy) });
}
export function saveVenue(property: ProfileId, venue: HotelDiningVenue): void {
  if (property === 'maison-noura' && (venue.destinations.includes('beach') || venue.items.some(item => item.destinations.includes('beach')))) throw new Error('invalid-destination');
  if (!validArtwork(venue.image) || venue.items.some(item => !validArtwork(item.image))) throw new Error('invalid-artwork');
  const data = getCommerce(property);
  replaceProperty(property, { ...data, venues: upsert(data.venues, venue) });
}
export function saveLocation(property: ProfileId, location: ServiceLocation): void {
  if (property === 'maison-noura' && location.kind === 'beach') throw new Error('invalid-destination');
  const data = getCommerce(property);
  replaceProperty(property, { ...data, locations: upsert(data.locations, location) });
}

export function recordInteraction(property: ProfileId, stayId: string, campaignId: string, kind: CampaignInteraction['kind'], key?: string): void {
  const data = getCommerce(property);
  if (!stayIsCurrent(property, stayId) || !data.campaigns.some(c => c.id === campaignId)) return;
  const interactionKey = kind === 'impression' ? 'impression' : key ?? makeId('click');
  if (data.interactions.some(i => i.stayId === stayId && i.campaignId === campaignId && i.kind === kind && i.key === interactionKey)) return;
  replaceProperty(property, { ...data, interactions: [...data.interactions, { stayId, campaignId, kind, key: interactionKey, at: data.now }] });
}

// Empty drafts have deterministic IDs without writing during render. A successful
// submit consumes that ID and advances the next draft's sequence.
export function getCart(data: PropertyCommerce, stayId: string, venueId: string): DiningCart {
  const saved = data.carts[stayId]?.[venueId];
  if (saved) return saved;
  const sequence = data.orders.filter(o => o.stayId === stayId && o.venueId === venueId).length + 1;
  return { id: 'cart:' + stayId + ':' + venueId + ':' + sequence, venueId, lines: [] };
}

export function saveCart(property: ProfileId, stayId: string, cart: DiningCart): void {
  const data = getCommerce(property);
  if (!stayIsCurrent(property, stayId) || !data.venues.some(v => v.id === cart.venueId)) return;
  if (cart.id !== getCart(data, stayId, cart.venueId).id || cart.lines.length > 100) return;
  replaceProperty(property, { ...data, carts: { ...data.carts, [stayId]: { ...data.carts[stayId], [cart.venueId]: clone(cart) } } });
}

export function submitOrder(property: ProfileId, stay: StayContext, cart: DiningCart, reviewedSignature: string): SubmitResult {
  const data = getCommerce(property);
  const currentStay = getStay(property, stay.room, stay.status);
  const quote = quoteCart(data, currentStay, cart);
  const identityValid = stay.property === property && stay.id === currentStay.id && stayIsCurrent(property, currentStay.id);
  if (!identityValid) return { ok: false, reason: 'invalid', errors: [...new Set([...quote.errors, 'stay-inactive'])], pricing: quote.pricing };
  // Idempotency precedes re-pricing: a repeated successful request returns its
  // original immutable order even if the catalog has changed since confirmation.
  const existing = data.orders.find(o => o.cartId === cart.id && o.stayId === currentStay.id && o.venueId === cart.venueId);
  if (existing) return { ok: true, order: existing };
  const errors = [...quote.errors];
  if (!cart.destination) errors.push('destination-required');
  if (cart.id !== getCart(data, stay.id, cart.venueId).id) errors.push('cart-invalid');
  if (errors.length) return { ok: false, reason: 'invalid', errors: [...new Set(errors)], pricing: quote.pricing };
  const stored = data.carts[stay.id]?.[cart.venueId];
  if (stored) {
    const latest = quoteCart(data, currentStay, stored);
    if (latest.pricing.signature !== quote.pricing.signature) return { ok: false, reason: 'price-changed', errors: ['price-changed'], pricing: latest.pricing };
  }
  if (reviewedSignature !== quote.pricing.signature) return { ok: false, reason: 'price-changed', errors: ['price-changed'], pricing: quote.pricing };

  const venue = data.venues.find(v => v.id === cart.venueId)!;
  const destination = clone(cart.destination!);
  const zone = destination.kind === 'room' ? undefined : data.locations.find(l => l.id === destination.locationId)?.zones.find(z => z.id === destination.zoneId);
  const clicked = data.campaigns.find(c => c.id === cart.campaignId);
  const action = clicked?.action;
  const actionVenue = action?.venueId ?? (action?.kind === 'venue' || action?.kind === 'menu' ? action.targetId : undefined);
  const matchingAction = action && actionVenue === venue.id && (
    action.kind === 'venue' || action.kind === 'menu' ||
    (action.kind === 'category' && quote.pricing.lines.some(line => venue.items.some(item => item.id === line.itemId && item.categoryId === action.targetId))) ||
    (action.kind === 'items' && quote.pricing.lines.some(line => action.itemIds?.includes(line.itemId)))
  );
  const hasClick = clicked && data.interactions.some(i => i.kind === 'click' && i.stayId === stay.id && i.campaignId === clicked.id && i.at <= data.now);
  const discounts = new Map<string, number>();
  for (const line of quote.pricing.lines) if (line.campaignId) discounts.set(line.campaignId, (discounts.get(line.campaignId) ?? 0) + line.discountMinor);
  const applied = [...discounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))[0]?.[0];
  const attributedCampaign = matchingAction && hasClick ? clicked?.id : applied;
  let orderId: string;
  do { orderId = 'JD-' + makeId('order').slice(6).replaceAll('-', '').slice(0, 10).toUpperCase(); } while (propertyIds.some(id => getCommerce(id).orders.some(o => o.id === orderId)));
  const order: DiningOrder = freeze({
    id: orderId, property, stayId: stay.id, room: stay.room, venueId: venue.id, venueName: clone(venue.name),
    department: zone?.department ?? venue.department, destination, destinationLabel: clone(destinationLabel(data, destination)),
    pricing: clone(quote.pricing), settlement: venue.settlement, status: 'pending', events: [{ status: 'pending', at: data.now }],
    createdAt: data.now, ...(attributedCampaign ? { campaignId: attributedCampaign } : {}), allowCancel: venue.allowCancel, cartId: cart.id,
  });
  const drafts = { ...data.carts[stay.id] };
  delete drafts[cart.venueId];
  const carts = { ...data.carts };
  if (Object.keys(drafts).length) carts[stay.id] = drafts;
  else delete carts[stay.id];
  replaceProperty(property, { ...data, orders: [...data.orders, order], carts });
  return { ok: true, order };
}

const transitions: Record<DiningStatus, DiningStatus[]> = {
  pending: ['accepted', 'rejected', 'cancelled', 'clarification'],
  accepted: ['preparing', 'cancelled', 'clarification', 'issue'],
  preparing: ['ready', 'issue', 'clarification'],
  ready: ['on-way', 'issue', 'clarification'],
  'on-way': ['delivered', 'issue', 'clarification'],
  delivered: [], rejected: [], cancelled: [],
  issue: ['clarification', 'cancelled', 'accepted', 'preparing', 'ready', 'on-way'],
  clarification: ['accepted', 'preparing', 'ready', 'on-way', 'rejected', 'cancelled', 'issue'],
};
export function orderTransitions(status: DiningStatus): DiningStatus[] { return [...(transitions[status] ?? [])]; }
function replaceOrder(property: ProfileId, data: PropertyCommerce, order: DiningOrder) {
  replaceProperty(property, { ...data, orders: data.orders.map(o => o.id === order.id ? order : o) });
}
export function transitionOrder(property: ProfileId, orderId: string, status: DiningStatus, note?: string): boolean {
  const data = getCommerce(property);
  const order = data.orders.find(o => o.id === orderId);
  if (!order || !orderTransitions(order.status).includes(status) || (note !== undefined && (typeof note !== 'string' || note.length > 500))) return false;
  const at = timestamp(data.now) < timestamp(order.events.at(-1)?.at ?? order.createdAt) ? order.events.at(-1)?.at ?? order.createdAt : data.now;
  replaceOrder(property, data, { ...order, status, events: [...order.events, { status, at, ...(note?.trim() ? { note: note.trim() } : {}) }] });
  return true;
}

export function assignOrder(property: ProfileId, orderId: string, staffId: string): boolean {
  const data = getCommerce(property);
  const order = data.orders.find(o => o.id === orderId);
  const staffDepartments: Record<string, string> = { maya: 'reception', rana: 'housekeeping', sami: 'housekeeping', leila: 'food-beverage', omar: 'maintenance', nour: 'reception' };
  if (!order || !orderTransitions(order.status).length || !Object.hasOwn(staffDepartments, staffId) || (staffDepartments[staffId] !== order.department && staffId !== 'maya') || staffId === 'nour') return false;
  if (order.assignee === staffId) return true;
  replaceOrder(property, data, { ...order, assignee: staffId });
  return true;
}

export function guestCancelOrder(property: ProfileId, stayId: string, orderId: string): boolean {
  if (!stayIsCurrent(property, stayId)) return false;
  const order = getCommerce(property).orders.find(o => o.id === orderId && o.stayId === stayId);
  if (!order || !order.allowCancel || !['pending', 'accepted'].includes(order.status)) return false;
  return transitionOrder(property, orderId, 'cancelled');
}
