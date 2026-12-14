import type { GuestHomeV1 } from '../../../packages/contracts/src/guest-home.ts';
import type {
  GuestCatalogV1, ServiceDepartmentV1, ServiceIdV1, ServiceOfferV1,
} from '../../../packages/contracts/src/service-catalog.ts';
import type { SubmissionResultV1, SubmitServiceRequestV1 } from '../../../packages/contracts/src/service-request.ts';
import { prepareServiceRequest } from '../../../packages/api-client/src/service-request.ts';
import { integer, shape, translated } from './guest-api.ts';

export type Stay = Extract<GuestHomeV1, { kind: 'home' }>;
export type Offer = ServiceOfferV1;
export type Catalog = GuestCatalogV1 | { version: 1; kind: 'stale' };
type Send = (command: SubmitServiceRequestV1) => Promise<unknown>;
const unavailable = { version: 1, kind: 'unavailable' } as const;

// Guard the wire shape against misrouted data. This lookup cannot choose a
// destination: the guest command contains neither a department nor a price.
const catalogLimits: Record<ServiceIdV1, [ServiceDepartmentV1, number]> = {
  towels: ['housekeeping', 4], cleaning: ['housekeeping', 1], amenities: ['housekeeping', 2],
  reception: ['reception', 1], maintenance: ['maintenance', 1], 'room-service': ['food-beverage', 1],
};

function validOffer(raw: unknown, home: Stay): raw is Offer {
  if (!shape(raw, 'serviceId', 'title', 'description', 'opens', 'closes', 'availability', 'unitPriceMinor',
    'currency', 'maxQuantity', 'departmentId', 'status', 'reviewRevision', 'maxNoteUnits', 'noteRequired')) return false;
  const { serviceId, availability, status, title, description } = raw;
  if (typeof serviceId !== 'string' || !Object.hasOwn(catalogLimits, serviceId)) return false;
  const [department, limit] = catalogLimits[serviceId as ServiceIdV1];
  const shown = availability === 'listed' ? (status === 'open' || status === 'closed' || status === 'no_coverage')
    : (availability === 'paused' || availability === 'out_of_stock') && status === availability;
  return shown && raw.departmentId === department && raw.currency === home.profile.currency
    && translated(title, 80) && translated(description, 360)
    && !/[\u202A-\u202E\u2066-\u2069]/u.test(JSON.stringify([title, description]))
    && integer(raw.opens, 0, 1439) && integer(raw.closes, 1, 1440) && raw.opens !== raw.closes
    && integer(raw.unitPriceMinor, 0, 1_000_000_000) && integer(raw.maxQuantity, 1, limit)
    && integer(raw.maxNoteUnits, 1, 240) && raw.noteRequired === (serviceId === 'maintenance')
    && typeof raw.reviewRevision === 'string' && /^[a-f0-9]{64}$/.test(raw.reviewRevision);
}

export function catalogForStay(raw: unknown, home: Stay): Catalog {
  if (shape(raw, 'version', 'kind') && raw.version === 1) {
    const { kind } = raw;
    if (kind === 'signed_out' || kind === 'not_configured' || kind === 'invalid') return { version: 1, kind };
  }
  if (!shape(raw, 'version', 'kind', 'room', 'timeZone', 'serverNow', 'expiresAt', 'propertyRevision', 'items')
    || raw.version !== 1 || raw.kind !== 'catalog' || !Array.isArray(raw.items)
    || raw.items.length > Object.keys(catalogLimits).length) return unavailable;
  if (raw.room !== home.room || raw.timeZone !== home.timeZone || raw.expiresAt !== home.expiresAt
    || raw.propertyRevision !== home.revision) return { version: 1, kind: 'stale' };
  if (!integer(raw.serverNow, home.serverNow, home.expiresAt - 1)) return unavailable;
  const items: Offer[] = [];
  for (const item of raw.items) {
    if (!validOffer(item, home) || items.some(existing => existing.serviceId === item.serviceId)) return unavailable;
    items.push(item);
  }
  return { version: 1, kind: 'catalog', room: home.room, timeZone: home.timeZone, expiresAt: home.expiresAt,
    serverNow: raw.serverNow, propertyRevision: home.revision, items };
}

function searchKey(text: string) {
  return text.normalize('NFKD').toLowerCase().replace(/[\p{M}ـ]/gu, '').replace(/\s+/gu, ' ').trim();
}

export function matchesService(item: Offer, query: string) {
  const key = searchKey(query);
  return [item.title.en, item.title.ar, item.description.en, item.description.ar].some(text => searchKey(text).includes(key));
}

export function money(minor: number, currency: Offer['currency'], locale: 'en' | 'ar') {
  if (!minor) return locale === 'ar' ? 'مجاني' : 'Complimentary';
  const digits = currency === 'JOD' ? 3 : 2;
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-JO' : 'en-GB', {
    style: 'currency', currency, currencyDisplay: 'code', minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(minor / 10 ** digits);
}

/** A changed revision always needs a new review, even when the price did not change. */
export function reviewState(selected: Offer, items: readonly Offer[]) {
  const next = items.find(offer => offer.serviceId === selected.serviceId);
  if (!next || next.status !== 'open' || next.availability !== 'listed') return 'unavailable';
  return next.reviewRevision === selected.reviewRevision && next.departmentId === selected.departmentId
    && next.unitPriceMinor === selected.unitPriceMinor && next.currency === selected.currency
    && next.maxQuantity === selected.maxQuantity && next.maxNoteUnits === selected.maxNoteUnits
    && next.noteRequired === selected.noteRequired && next.opens === selected.opens && next.closes === selected.closes
    && next.title.en === selected.title.en && next.title.ar === selected.title.ar
    && next.description.en === selected.description.en && next.description.ar === selected.description.ar
    ? 'ready' : 'changed';
}

export function validDetails(offer: Offer, quantity: number, note: string) {
  return offer.status === 'open' && offer.availability === 'listed' && integer(quantity, 1, offer.maxQuantity)
    && (!offer.noteRequired || !!note.trim()) && note.length <= offer.maxNoteUnits && !/[\0\uD800-\uDFFF]/u.test(note);
}

/** Create once on explicit confirmation. Keep this closure, not a reconstructed
 * draft, across an uncertain response. Never persist the note or operation keys. */
export function prepareIntent(offer: Offer, quantity: number, note: string, send: Send) {
  if (!validDetails(offer, quantity, note)) throw new TypeError('Review required');
  const { serviceId, reviewRevision, unitPriceMinor, currency } = offer;
  const submit = prepareServiceRequest({
    version: 1, operationKey: crypto.randomUUID(), draftId: crypto.randomUUID(), draftRevision: 1,
    serviceId, reviewRevision, quantity, ...(note.trim() ? { note } : {}),
  }, send);
  return async (): Promise<SubmissionResultV1> => {
    const result = await submit();
    if ((result.kind === 'created' || result.kind === 'replayed') &&
      (result.receipt.unitPriceMinor !== unitPriceMinor || result.receipt.currency !== currency)) return { kind: 'unknown' };
    return result;
  };
}
