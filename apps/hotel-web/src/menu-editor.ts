import type { MenuEditionV1, MenuPublishV1 } from '../../../packages/contracts/src/dining.ts';
import { integer, minutes, normalizeDigits, officeTime, validLabel } from './office-api.ts';

type Currency = MenuEditionV1['currency'];
type Label = { en: string; ar: string };
type Item = MenuEditionV1['categories'][number]['items'][number];
type Stock = Item['availability'];
type Priced = { title: Label; price: string; maxQuantity: number; availability: Stock };
export type ChoiceDraft = Priced & { choiceId: string };
export type GroupDraft = { groupId: string; title: Label; min: number; max: number; choices: ChoiceDraft[] };
export type ItemDraft = Priced & { itemId: string; description: Label; dietary: Label; groups: GroupDraft[] };
export type SectionDraft = { categoryId: string; title: Label; items: ItemDraft[] };
export type MenuDraft = {
  venueId: string; currency: Currency; opens: string; closes: string; availability: MenuEditionV1['availability'];
  title: Label; description: Label; cuisine: Label; categories: SectionDraft[];
};

export function priceText(minor: number, currency: Currency) {
  const digits = currency === 'JOD' ? 3 : 2;
  const text = String(minor).padStart(digits + 1, '0');
  return text.slice(0, -digits) + '.' + text.slice(-digits);
}

// Keep incomplete edits as entered. Never parse a float, round excess digits,
// silently switch currencies or interpret a thousands separator as a decimal.
export function parsePrice(raw: string, currency: Currency) {
  const value = normalizeDigits(raw.trim()).replace('٫', '.');
  const digits = currency === 'JOD' ? 3 : 2;
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(value)) return null;
  const [whole, part = ''] = value.split('.');
  if (part.length > digits) return null;
  const minor = Number(whole + part.padEnd(digits, '0'));
  return integer(minor, 0, 1_000_000_000) ? minor : null;
}

// Called only with an authorized, decoded edition. The text-only editor must
// not strip media if an existing venue is outside its current capabilities.
export function draftMenu(menu: MenuEditionV1): MenuDraft | null {
  if (menu.image || menu.categories.some(c => c.items.some(i => i.image))) return null;
  const { venueId, currency, availability, title, cuisine, description, opens, closes } = menu;
  function priced(row: Pick<Item, 'title' | 'unitPriceMinor' | 'maxQuantity' | 'availability'>) {
    return { title: { ...row.title }, price: priceText(row.unitPriceMinor, currency),
      maxQuantity: row.maxQuantity, availability: row.availability };
  }
  return {
    venueId, currency, availability, title: { ...title }, cuisine: { ...cuisine }, description: { ...description },
    opens: officeTime(opens), closes: officeTime(closes),
    categories: menu.categories.map(category => ({
      categoryId: category.categoryId, title: { ...category.title },
      items: category.items.map(item => ({
        ...priced(item), itemId: item.itemId, description: { ...item.description }, dietary: { ...item.dietary },
        groups: item.groups.map(group => ({
          groupId: group.groupId, title: { ...group.title }, min: group.min, max: group.max,
          choices: group.choices.map(choice => ({ ...priced(choice), choiceId: choice.choiceId })),
        })),
      })),
    })),
  };
}

type Review = { kind: 'invalid'; field: string } | { kind: 'oversize'; bytes: number }
  | { kind: 'ready'; command: MenuPublishV1; bytes: number; shortages: string[] };
const validKey = (key: string) => /^[a-z][a-z0-9_-]{0,47}$/.test(key);

export function prepareMenu(value: MenuDraft, expectedRevision: number, currency: Currency): Review {
  // Return a control path so the UI can take the editor directly to the
  // affected field even if it's in a different section or a hidden dish.
  let field = '';
  function check(ok: boolean, path: string) {
    if (!ok && !field) field = path;
  }
  function identify(keys: Set<string>, key: string, path: string) {
    check(validKey(key) && !keys.has(key), path);
    keys.add(key);
  }
  function label(text: Label, path: string, limit = 80) {
    for (const language of ['ar', 'en'] as const) {
      check(validLabel(text[language], limit) && !/[\u202A-\u202E\u2066-\u2069]/u.test(text[language]), path + '.' + language);
    }
    return { en: text.en, ar: text.ar };
  }
  function priced(row: Priced, path: string) {
    const title = label(row.title, path + '.title');
    const minor = parsePrice(row.price, currency);
    check(minor !== null, path + '.price');
    check(integer(row.maxQuantity, 1, 20), path + '.maxQuantity');
    check(['listed', 'hidden', 'paused', 'out_of_stock'].includes(row.availability), path + '.availability');
    return { title, unitPriceMinor: minor ?? 0, maxQuantity: row.maxQuantity, availability: row.availability };
  }

  check(integer(expectedRevision, 0, Number.MAX_SAFE_INTEGER - 1), 'revision');
  check(validKey(value.venueId), 'venueId');
  check(value.currency === currency, 'currency');
  check(['listed', 'hidden', 'paused'].includes(value.availability), 'availability');
  const title = label(value.title, 'title');
  const cuisine = label(value.cuisine, 'cuisine');
  const description = label(value.description, 'description', 360);
  const opens = minutes(value.opens);
  const closes = minutes(value.closes);
  if (opens === null || opens === 1440) return { kind: 'invalid', field: field || 'opens' };
  if (closes === null || closes === 0 || opens === closes) return { kind: 'invalid', field: field || 'closes' };

  const sections = new Set<string>(), dishes = new Set<string>();
  const shortages = new Set<string>();
  let totalOptions = 0;
  check(value.categories.length <= 16, 'categories');
  const categories = value.categories.map((section, ci) => {
    const path = 'categories.' + ci;
    identify(sections, section.categoryId, path);
    const sectionTitle = label(section.title, path + '.title');
    const items = section.items.map((item, ii) => {
      const dish = path + '.items.' + ii;
      identify(dishes, item.itemId, dish);
      check(dishes.size <= 128, dish);
      const fields = priced(item, dish);
      const description = label(item.description, dish + '.description', 360);
      const dietary = label(item.dietary, dish + '.dietary', 240);
      const ids = new Set<string>();
      check(item.groups.length <= 8, dish + '.groups');
      const groups = item.groups.map((group, gi) => {
        const at = dish + '.groups.' + gi;
        const { groupId, min, max } = group;
        identify(ids, groupId, at);
        const title = label(group.title, at + '.title');
        check(integer(min, 0, 20), at + '.min');
        check(integer(max, 1, 20) && max >= min, at + '.max');
        totalOptions += group.choices.length;
        check(group.choices.length <= 24 && totalOptions <= 512, at + '.choices');
        const keys = new Set<string>();
        let capacity = 0, listed = 0;
        const choices = group.choices.map((choice, oi) => {
          const entry = at + '.choices.' + oi;
          identify(keys, choice.choiceId, entry);
          capacity += choice.maxQuantity;
          if (choice.availability === 'listed') listed += choice.maxQuantity;
          return { choiceId: choice.choiceId, ...priced(choice, entry) };
        });
        check(capacity >= max, at + '.max');
        if (item.availability === 'listed' && listed < min) shortages.add(item.itemId);
        return { groupId, title, min, max, choices };
      });
      return { itemId: item.itemId, ...fields, description, dietary, image: null, groups };
    });
    return { categoryId: section.categoryId, title: sectionTitle, items };
  });
  if (field) return { kind: 'invalid', field };
  const command: MenuPublishV1 = { kind: 'publish', expectedRevision, menu: {
    venueId: value.venueId, title, description, cuisine, image: null, opens, closes, currency,
    availability: value.availability, categories,
  } };
  const bytes = new TextEncoder().encode(JSON.stringify(command)).byteLength;
  return bytes > 131_072 ? { kind: 'oversize', bytes }
    : { kind: 'ready', command, bytes, shortages: [...shortages] };
}
