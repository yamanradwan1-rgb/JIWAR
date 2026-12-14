import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MenuEditionV1 } from '../../packages/contracts/src/dining.ts';
import { draftMenu, parsePrice, prepareMenu, priceText } from '../../apps/hotel-web/src/menu-editor.ts';

const label = { ar: 'شاي مثلّج', en: 'Iced tea' };
const add = { choiceId: 'date', title: { ar: 'دبس تمر', en: 'Date syrup' }, availability: 'listed',
  unitPriceMinor: 150, maxQuantity: 2 } as const;
const group = { groupId: 'syrup', title: label, min: 1, max: 2, choices: [add] };
const item = { itemId: 'tea', title: label, description: label, dietary: label, image: null,
  unitPriceMinor: 2500, maxQuantity: 4, availability: 'listed', groups: [group] } as const;
const edition: MenuEditionV1 = { venueId: 'cafe', title: label, description: label, cuisine: label, image: null,
  opens: 1200, closes: 120, currency: 'JOD', availability: 'listed',
  categories: [{ categoryId: 'cold', title: label, items: [item, { ...item, itemId: 'reserve', availability: 'hidden' }] }] };
const draft = () => draftMenu(edition)!;

test('price inputs accept local digits, never coerce currency, round excess precision or parse scientific notation', () => {
  for (const currency of ['JOD', 'USD', 'AED'] as const) {
    for (const value of [0, 1, 17, 25, 123456, 999_999_999, 1_000_000_000]) {
      assert.equal(parsePrice(priceText(value, currency), currency), value);
    }
    for (const invalid of ['-0', '+1', '0.0031', '.5', '2.', '2.3.4', '1e2', '١٬٠٠٠', '1,2', 'NaN', '', '1 2', '10000001']) {
      assert.equal(parsePrice(invalid, currency), null);
    }
  }
  assert.equal(parsePrice(' ٢٫٥ ', 'JOD'), 2500);
  assert.equal(parsePrice('۲.۵', 'USD'), 250);
  assert.equal(parsePrice('٢٫٥٠٠', 'AED'), null);
  assert.equal(parsePrice('1000000.001', 'JOD'), null);
  assert.equal(priceText(1, 'JOD'), '0.001');
  assert.equal(priceText(10, 'AED'), '0.10');
});

test('a whole edition round-trip keeps hidden rows, order, ids and overnight hours; edits stay detached', () => {
  const value = draft();
  assert.equal(value.opens, '20:00');
  assert.equal(value.closes, '02:00');
  const first = prepareMenu(value, 7, 'JOD');
  assert.ok(first.kind === 'ready');
  assert.deepEqual(first.command, { kind: 'publish', expectedRevision: 7, menu: edition });
  assert.equal(first.bytes, Buffer.byteLength(JSON.stringify(first.command)));
  value.title.ar = 'مقهى الحديقة';
  value.categories[0]!.items[0]!.price = '٣٫٠٠٥';
  const syrup = value.categories[0]!.items[0]!.groups[0]!.choices[0]!;
  syrup.availability = 'out_of_stock';
  const edited = prepareMenu(value, 7, 'JOD');
  assert.ok(edited.kind === 'ready');
  assert.deepEqual(edited.shortages, ['tea']);
  assert.equal(edited.command.menu.categories[0]?.items[0]?.unitPriceMinor, 3005);
  assert.equal(edited.command.menu.categories[0]?.items[1]?.availability, 'hidden');
  assert.equal(first.command.menu.title.ar, 'شاي مثلّج');
  assert.equal(edition.title.ar, 'شاي مثلّج');
  syrup.title.ar = 'جديد';
  assert.equal(edited.command.menu.categories[0]?.items[0]?.groups[0]?.choices[0]?.title.ar, 'دبس تمر');
});

test('hours, paired fields, unique identities and group capacity identify a bad control instead of dropping a row', () => {
  const value = draft();
  value.opens = '٠٠:٠٠';
  value.closes = '٢٤:٠٠';
  const allDay = prepareMenu(value, 0, 'JOD');
  assert.ok(allDay.kind === 'ready');
  assert.deepEqual([allDay.command.menu.opens, allDay.command.menu.closes], [0, 1440]);
  assert.equal(prepareMenu(value, 0, 'USD').kind, 'invalid');
  assert.equal(prepareMenu(value, -1, 'JOD').kind, 'invalid');
  assert.equal(prepareMenu(value, Number.MAX_SAFE_INTEGER, 'JOD').kind, 'invalid');
  for (const bad of [' ', 'a'.repeat(81), '<tag>', 'x\u202Ey', 'a\u0000', '\ud800']) {
    const changed = draft();
    changed.cuisine.ar = bad;
    assert.deepEqual(prepareMenu(changed, 1, 'JOD'), { kind: 'invalid', field: 'cuisine.ar' });
  }
  value.closes = value.opens = '09:00';
  assert.deepEqual(prepareMenu(value, 1, 'JOD'), { kind: 'invalid', field: 'closes' });
  const cat = draft().categories[0]!;
  const bad = draft();
  bad.categories.push({ ...cat, categoryId: 'elsewhere' });
  assert.equal(prepareMenu(bad, 1, 'JOD').kind, 'invalid');
  const over = draft();
  over.categories[0]!.items[0]!.groups[0]!.max = 3;
  assert.deepEqual(prepareMenu(over, 1, 'JOD'), { kind: 'invalid', field: 'categories.0.items.0.groups.0.max' });
  const cents = draft();
  cents.categories[0]!.items[0]!.groups[0]!.choices[0]!.price = '3.0001';
  assert.deepEqual(prepareMenu(cents, 1, 'JOD'), { kind: 'invalid', field: 'categories.0.items.0.groups.0.choices.0.price' });
});

test('an absent image registry is no license to discard existing media or silently substitute placeholders', () => {
  const image = { key: 'photo', alt: label };
  assert.equal(draftMenu({ ...edition, image }), null);
  assert.equal(draftMenu({ ...edition, categories: [{ categoryId: 'x', title: label, items: [{ ...item, image }] }] }), null);
});

test('the compact UTF-8 size limit includes the command even for bilingual content below the field limits', () => {
  const value = draft();
  const section = value.categories[0]!;
  const entry = section.items[0]!;
  section.items = Array.from({ length: 128 }, (_, index) => ({
    ...entry, itemId: 'i' + index, groups: [], description: { ar: 'ف'.repeat(360), en: 'T'.repeat(240) },
  }));
  const result = prepareMenu(value, 1, 'JOD');
  assert.ok(result.kind === 'oversize');
  assert.ok(result.bytes > 131072);
  section.items.length = 30;
  assert.equal(prepareMenu(value, 1, 'JOD').kind, 'ready');
  section.items[0]!.title.ar = '🍋'.repeat(40);
  assert.equal(prepareMenu(value, 1, 'JOD').kind, 'ready');
});
