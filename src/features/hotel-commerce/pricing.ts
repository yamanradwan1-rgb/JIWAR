import type { DeliveryDestination, DiningCart, DiscountRule, HotelDiningVenue, MenuItem, PricingLine, PricingSnapshot, PropertyCommerce, Quote, StayContext } from './types';
import { activeStay, destinationLabel, inWindow, offerAvailable, venueOpen } from './selectors';

const maxQuantity = 20;
const maxNoteLength = 500;
const maxMinor = 100000000;
const validMoney = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= maxMinor;
const validBps = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 10000;
const matches = <T,>(list: T[], value: T) => list.length === 0 || list.includes(value);
const localized = (value: { en: string; ar: string }) => ({ en: value.en, ar: value.ar });

export function destinationErrors(data: PropertyCommerce, stay: StayContext, venue: HotelDiningVenue, destination: DeliveryDestination): string[] {
  if (typeof destination.instructions !== 'string' || destination.instructions.length > maxNoteLength) return ['note-too-long'];
  if (!venue.destinations.includes(destination.kind)) return ['destination-unavailable'];
  if (destination.kind === 'room') {
    if (destination.room !== stay.room) return ['room-mismatch'];
    if (destination.zoneId || destination.pointId || !data.locations.some(l => l.kind === 'room' && l.active && (!destination.locationId || l.id === destination.locationId))) return ['destination-unavailable'];
    return [];
  }
  const location = data.locations.find(l => l.kind === destination.kind && l.id === destination.locationId && l.active);
  if (!location || destination.room) return ['destination-unavailable'];
  const zone = location.zones.find(z => z.id === destination.zoneId && z.active && inWindow(z.hours, data.now) && matches(z.venueIds, venue.id));
  if (!zone) return ['destination-unavailable'];
  if (zone.points.length && !destination.pointId) return ['point-required'];
  if (destination.pointId && !zone.points.some(p => p.id === destination.pointId && p.active)) return ['point-unavailable'];
  return [];
}

function validDiscount(rule: DiscountRule): boolean {
  return Number.isSafeInteger(rule.amount) && rule.amount > 0 &&
    (rule.kind === 'percentage' ? rule.amount <= 100 : rule.kind === 'fixed' && rule.amount <= maxMinor) &&
    (rule.maxQuantity === undefined || (Number.isSafeInteger(rule.maxQuantity) && rule.maxQuantity > 0));
}
function discountMatches(rule: DiscountRule, venue: HotelDiningVenue, item: MenuItem, destination: DeliveryDestination | undefined, data: PropertyCommerce) {
  return validDiscount(rule) && matches(rule.venueIds, venue.id) && matches(rule.categoryIds, item.categoryId) && matches(rule.itemIds, item.id) &&
    (destination ? matches(rule.destinations, destination.kind) : venue.destinations.some(kind => item.destinations.includes(kind) && matches(rule.destinations, kind) && data.locations.some(l => l.kind === kind && l.active)));
}
function rateMinor(minor: number, bps: number) {
  return Math.round(minor * bps / 10000);
}

// Signature is canonical quote content rather than a lossy hash. It includes the
// delivery and settlement context, not the demo clock itself, so an equivalent
// quote stays valid while a price, item, destination or applied discount changes.
export function quoteCart(data: PropertyCommerce, stay: StayContext, cart: DiningCart): Quote {
  const errors = new Set<string>();
  const venue = data.venues.find(v => v.id === cart.venueId);
  if (!activeStay(stay, data.now)) errors.add('stay-inactive');
  if (!venue || !venueOpen(venue, data.now)) errors.add('venue-unavailable');
  if (!cart.id || typeof cart.id !== 'string') errors.add('cart-invalid');
  if (!cart.lines.length) errors.add('cart-empty');
  if (cart.lines.length > 100) errors.add('cart-invalid');
  if (venue && cart.destination) destinationErrors(data, stay, venue, cart.destination).forEach(error => errors.add(error));
  if (venue && (!validBps(venue.taxBps) || !validBps(venue.serviceBps))) errors.add('invalid-price');

  const eligible = data.campaigns.filter(c => c.discount && offerAvailable(c, stay, data.now) && validDiscount(c.discount));
  // Independent of render order. A capped campaign can consume discounted units
  // only once per quote. Each line gets at most one campaign, largest discount
  // first, then explicit priority and stable ID for an exact tie.
  const remaining = new Map(eligible.map(c => [c.id, c.discount!.maxQuantity ?? Infinity]));
  const seen = new Set<string>();
  const calculated = new Map<string, PricingLine>();
  const lineContext = new Map<string, unknown>();
  if (venue) {
    for (const line of [...cart.lines].sort((a, b) => a.id.localeCompare(b.id, 'en'))) {
      if (!line.id || seen.has(line.id)) { errors.add('cart-invalid'); continue; }
      seen.add(line.id);
      const item = venue.items.find(i => i.id === line.itemId);
      if (!item || !item.available || !venue.categories.some(c => c.id === item.categoryId)) { errors.add('item-unavailable'); continue; }
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > maxQuantity) { errors.add('invalid-quantity'); continue; }
      if (typeof line.note !== 'string' || line.note.length > maxNoteLength) errors.add('note-too-long');
      if (cart.destination && !item.destinations.includes(cart.destination.kind)) errors.add('item-destination-unavailable');
      if (!cart.destination && !venue.destinations.some(kind => item.destinations.includes(kind) && data.locations.some(l => l.kind === kind && l.active))) errors.add('item-destination-unavailable');
      const unique = [...new Set(line.modifierIds)].sort();
      const modifiers = unique.map(id => item.modifiers.find(m => m.id === id));
      if (unique.length !== line.modifierIds.length || modifiers.some(m => !m)) { errors.add('modifier-unavailable'); continue; }
      if (!validMoney(item.priceMinor) || modifiers.some(m => !validMoney(m!.priceMinor))) { errors.add('invalid-price'); continue; }
      const unitMinor = item.priceMinor + modifiers.reduce((sum, m) => sum + m!.priceMinor, 0);
      const originalMinor = unitMinor * line.quantity;
      if (!validMoney(unitMinor) || !Number.isSafeInteger(originalMinor)) { errors.add('invalid-price'); continue; }
      const options = eligible.flatMap(c => {
        const rule = c.discount!;
        if (!discountMatches(rule, venue, item, cart.destination, data)) return [];
        const units = Math.min(line.quantity, remaining.get(c.id) ?? 0);
        // Campaign applies to the eligible item price. Paid add-ons retain their
        // separate full price. Round per discounted line in integer JOD fils.
        const base = item.priceMinor * units;
        const amount = rule.kind === 'percentage' ? Math.round(base * rule.amount / 100) : Math.min(item.priceMinor, rule.amount) * units;
        return amount > 0 ? [{ campaign: c, units, amount }] : [];
      }).sort((a, b) => b.amount - a.amount || b.campaign.priority - a.campaign.priority || a.campaign.id.localeCompare(b.campaign.id, 'en'));
      const chosen = options[0];
      if (chosen) remaining.set(chosen.campaign.id, (remaining.get(chosen.campaign.id) ?? Infinity) - chosen.units);
      const discountMinor = chosen?.amount ?? 0;
      calculated.set(line.id, {
        id: line.id, itemId: item.id, name: localized(item.name), quantity: line.quantity,
        modifierNames: modifiers.map(m => localized(m!.name)), note: line.note, unitMinor, originalMinor, discountMinor,
        totalMinor: originalMinor - discountMinor, ...(chosen ? { campaignId: chosen.campaign.id } : {}),
      });
      lineContext.set(line.id, { itemId: item.id, categoryId: item.categoryId, baseMinor: item.priceMinor, modifiers: modifiers.map(m => ({ id: m!.id, priceMinor: m!.priceMinor })), campaign: chosen ? { id: chosen.campaign.id, units: chosen.units, kind: chosen.campaign.discount!.kind, amount: chosen.campaign.discount!.amount } : null });
    }
  }

  const lines = cart.lines.flatMap(l => calculated.has(l.id) ? [calculated.get(l.id)!] : []).filter((line, index, all) => all.findIndex(l => l.id === line.id) === index);
  const subtotalMinor = lines.reduce((sum, l) => sum + l.originalMinor, 0);
  const discountMinor = lines.reduce((sum, l) => sum + l.discountMinor, 0);
  const net = subtotalMinor - discountMinor;
  const serviceMinor = venue && validBps(venue.serviceBps) ? rateMinor(net, venue.serviceBps) : 0;
  const taxMinor = venue && validBps(venue.taxBps) ? rateMinor(net + serviceMinor, venue.taxBps) : 0;
  const totalMinor = net + taxMinor + serviceMinor;
  if (!Number.isSafeInteger(totalMinor)) errors.add('invalid-price');
  const destination = cart.destination ? {
    kind: cart.destination.kind, room: cart.destination.room ?? null, locationId: cart.destination.locationId ?? null,
    zoneId: cart.destination.zoneId ?? null, pointId: cart.destination.pointId ?? null, instructions: cart.destination.instructions,
    label: destinationLabel(data, cart.destination),
  } : null;
  const department = destination && destination.kind !== 'room' ? data.locations.find(l => l.id === destination.locationId)?.zones.find(z => z.id === destination.zoneId)?.department ?? venue?.department : venue?.department;
  const signature = JSON.stringify({
    version: 1, property: stay.property, stay: stay.id, room: stay.room, cart: cart.id, venue: cart.venueId,
    venueName: venue ? localized(venue.name) : null, settlement: venue?.settlement, department, allowCancel: venue?.allowCancel,
    taxBps: venue?.taxBps, serviceBps: venue?.serviceBps, attribution: cart.campaignId ?? null, destination,
    lines: [...lines].sort((a, b) => a.id.localeCompare(b.id, 'en')).map(line => ({ ...line, context: lineContext.get(line.id) })),
    subtotalMinor, discountMinor, taxMinor, serviceMinor, totalMinor,
  });
  const pricing: PricingSnapshot = { lines, subtotalMinor, discountMinor, taxMinor, serviceMinor, totalMinor, signature };
  return { pricing, errors: [...errors] };
}
