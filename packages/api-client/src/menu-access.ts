import type { GuestMenuV1, MenuLineV1, MenuPublishV1 } from '../../contracts/src/dining.ts';
import type {
  GuestDirectoryV1, GuestMenuReadV1, EditorDirectoryV1, EditorEditionV1, EditorPublishV1, EditorReadV1, MenuReadV1,
} from '../../contracts/src/menu-access.ts';

type Fields = Record<string, unknown>;
const unavailable = { kind: 'unavailable' } as const;
const invalid = { kind: 'invalid' } as const;
const tooLarge = { kind: 'oversize' } as const;
// A server's JSON body cannot manufacture the transport's pre-processing 413.
export const menuTooLarge = Symbol('menu payload too large');
const summary = ['venueId', 'title', 'description', 'cuisine', 'opens', 'closes'];
const clock = ['version', 'kind', 'serverNow', 'expiresAt', 'timeZone'];
const retail = ['title', 'maxQuantity', 'unitPriceMinor'];
function exact(raw: unknown, ...names: string[]): raw is Fields {
  return !!raw && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype
    && Object.keys(raw).length === names.length && names.every(name => Object.hasOwn(raw, name));
}
function number(raw: unknown, min: number, max = Number.MAX_SAFE_INTEGER): raw is number {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && min <= raw && raw <= max;
}
const id = (raw: unknown): raw is string => typeof raw === 'string' && /^[a-z][a-z0-9_-]{0,47}$/.test(raw);
const token = (raw: unknown): raw is string => typeof raw === 'string' && /^[a-f0-9]{64}$/.test(raw);
const currency = (raw: unknown) => raw === 'JOD' || raw === 'USD' || raw === 'AED';
function label(raw: unknown, max = 80) {
  return exact(raw, 'en', 'ar') && [raw.en, raw.ar].every(t => typeof t === 'string' && !!t.trim()
    && t.length <= max && !/[<>\uD800-\uDFFF\u202A-\u202E\u2066-\u2069]/u.test(t)
    && [...t].every(c => c.charCodeAt(0) >= 32));
}
function interval(raw: Fields) {
  const { serverNow, expiresAt, timeZone } = raw;
  if (raw.version !== 1 || !number(serverNow, 0, 253402300799999)
    || !number(expiresAt, serverNow + 1, Math.min(serverNow + 30_000, 253402300799999))
    || typeof timeZone !== 'string') return false;
  try { new Intl.DateTimeFormat('en', { timeZone }).format(serverNow); return true; }
  catch { return false; }
}
function unique(value: unknown, seen: Set<string>) {
  if (!id(value) || seen.has(value)) return false;
  seen.add(value);
  return true;
}
function venue(row: Fields, staff: boolean, seen: Set<string>) {
  const status = staff ? row.availability : row.status;
  return unique(row.venueId, seen) && label(row.title) && label(row.description, 360) && label(row.cuisine)
    && number(row.opens, 0, 1439) && number(row.closes, 1, 1440) && row.opens !== row.closes
    && (staff ? status === 'listed' || status === 'hidden' || status === 'paused'
      : status === 'open' || status === 'paused' || status === 'closed' || status === 'no_coverage');
}

function directory(raw: unknown, staff: boolean): raw is GuestDirectoryV1 | EditorDirectoryV1 {
  if (!exact(raw, ...clock, 'currency', 'venues', ...(staff ? ['editorContext'] : []))
    || raw.kind !== 'venues' || !interval(raw) || !currency(raw.currency) || (staff && !token(raw.editorContext))
    || !Array.isArray(raw.venues) || raw.venues.length > 24) return false;
  const seen = new Set<string>();
  return raw.venues.every(row => (staff
    ? exact(row, ...summary, 'currency', 'availability', 'revision') && currency(row.currency) && number(row.revision, 1)
    : exact(row, ...summary, 'status')) && venue(row, staff, seen));
}
function priced(raw: Fields, staff: boolean, dish = false) {
  const status = staff ? raw.availability : raw.status;
  return label(raw.title) && number(raw.maxQuantity, 1, 20) && number(raw.unitPriceMinor, 0, 1_000_000_000)
    && (status === 'paused' || status === 'out_of_stock' || (staff
      ? status === 'listed' || status === 'hidden' : status === 'available' || (dish && status === 'option_unavailable')));
}

// Text-only guest and editor surfaces. Reject unexpected fields at each level;
// a guest dish can have no displayed groups and still be option_unavailable.
function complete(raw: unknown, staff: boolean, venueId: string) {
  const state = staff ? 'availability' : 'status';
  if (!exact(raw, ...summary, 'currency', 'categories', 'image', state) || raw.image !== null
    || raw.venueId !== venueId || !venue(raw, staff, new Set()) || !currency(raw.currency)
    || !Array.isArray(raw.categories) || raw.categories.length > 16) return false;
  const categories = new Set<string>(), items = new Set<string>();
  let options = 0;
  for (const category of raw.categories) {
    if (!exact(category, 'categoryId', 'items', 'title') || !unique(category.categoryId, categories) || !label(category.title)
      || !Array.isArray(category.items) || (!staff && category.items.length === 0)) return false;
    for (const dish of category.items) {
      if (!exact(dish, ...retail, 'itemId', 'image', 'description', 'dietary', 'groups', state)
        || !unique(dish.itemId, items) || items.size > 128 || dish.image !== null || !priced(dish, staff, true)
        || !label(dish.description, 360) || !label(dish.dietary, 240) || !Array.isArray(dish.groups)
        || dish.groups.length > 8) return false;
      const groups = new Set<string>();
      for (const group of dish.groups) {
        if (!exact(group, 'groupId', 'title', 'min', 'max', 'choices') || !unique(group.groupId, groups)
          || !label(group.title) || !number(group.max, 1, 20) || !number(group.min, 0, group.max)
          || !Array.isArray(group.choices) || !number(group.choices.length, 1, 24)) return false;
        const choices = new Set<string>();
        let capacity = 0;
        for (const choice of group.choices) {
          if (!exact(choice, ...retail, 'choiceId', state) || !unique(choice.choiceId, choices) || !priced(choice, staff)
            || !number(choice.maxQuantity, 1, 20) || ++options > 512) return false;
          if (staff || choice.status === 'available') capacity += choice.maxQuantity;
        }
        if (staff ? capacity < group.max : dish.status === 'available' && capacity < group.min) return false;
      }
    }
  }
  return true;
}

function guestEdition(raw: unknown, venueId: string): raw is GuestMenuV1 {
  return exact(raw, ...clock, 'reviewRevision', 'menu') && raw.kind === 'menu' && interval(raw)
    && token(raw.reviewRevision) && complete(raw.menu, false, venueId);
}
function editorEdition(raw: unknown, venueId: string): raw is EditorEditionV1 {
  return exact(raw, ...clock, 'currency', 'editorContext', 'revision', 'menu') && raw.kind === 'edition' && interval(raw)
    && token(raw.editorContext) && number(raw.revision, 1) && currency(raw.currency) && complete(raw.menu, true, venueId);
}

export function guestMenu(raw: unknown, query: MenuReadV1): GuestMenuReadV1 {
  if (exact(raw, 'kind') && (raw.kind === 'invalid' || raw.kind === 'not_offered'
    || raw.kind === 'not_configured' || raw.kind === 'signed_out')) return { kind: raw.kind };
  if (query.kind === 'list' && directory(raw, false) && !('editorContext' in raw)) return structuredClone(raw);
  if (query.kind === 'read' && guestEdition(raw, query.venueId)) return structuredClone(raw);
  return unavailable;
}
export function editorMenu(raw: unknown, query: MenuReadV1): EditorReadV1 {
  if (exact(raw, 'kind') && (raw.kind === 'invalid' || raw.kind === 'missing' || raw.kind === 'not_configured'
    || raw.kind === 'denied' || raw.kind === 'step_up' || raw.kind === 'signed_out')) return { kind: raw.kind };
  if (query.kind === 'list' && directory(raw, true) && 'editorContext' in raw) return structuredClone(raw);
  if (query.kind === 'read' && editorEdition(raw, query.venueId)) return structuredClone(raw);
  return unavailable;
}

export function publication(raw: unknown, expectedRevision: number): EditorPublishV1 | typeof tooLarge {
  if (raw === menuTooLarge) return tooLarge;
  if (exact(raw, 'kind') && (raw.kind === 'invalid' || raw.kind === 'not_configured' || raw.kind === 'capacity'
    || raw.kind === 'denied' || raw.kind === 'step_up' || raw.kind === 'signed_out' || raw.kind === 'changed_context'
    || raw.kind === 'unavailable')) return { kind: raw.kind };
  if (exact(raw, 'kind', 'revision') && number(raw.revision, 0)
    && ((raw.kind === 'published' && raw.revision === expectedRevision + 1)
      || (raw.kind === 'conflict' && raw.revision !== expectedRevision))) return { kind: raw.kind, revision: raw.revision };
  return { kind: 'unknown' };
}

export function menuQuery(command: MenuReadV1) {
  return command.kind === 'list' ? { kind: 'list' } as const : { kind: 'read', venueId: command.venueId } as const;
}
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

export function checkSelection(line: MenuLineV1) {
  if (!exact(line, 'venueId', 'reviewRevision', 'itemId', 'quantity', 'options') || !id(line.venueId)
    || !id(line.itemId) || !token(line.reviewRevision) || !number(line.quantity, 1, 20)
    || !Array.isArray(line.options) || line.options.length > 192 || !line.options.every(option =>
      exact(option, 'groupId', 'choiceId', 'quantity') && id(option.groupId)
      && id(option.choiceId) && number(option.quantity, 1, 20))) return invalid;
  return bytes(line) > 32_768 ? tooLarge : null;
}
export function checkPublication(command: MenuPublishV1, editorContext: string) {
  if (!token(editorContext) || !exact(command, 'kind', 'expectedRevision', 'menu') || command.kind !== 'publish'
    || !number(command.expectedRevision, 0, Number.MAX_SAFE_INTEGER - 1)
    || !complete(command.menu, true, command.menu?.venueId)) return invalid;
  return bytes(command) > 131_072 ? tooLarge : null;
}
