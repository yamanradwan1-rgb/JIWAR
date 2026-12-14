import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GuestMenuV1 } from '../../packages/contracts/src/dining.ts';
import { prepareChoice, readChoice } from '../../apps/guest-web/src/menu-choice.ts';

const title = { ar: 'المقهى', en: 'Café' };
const choice = { choiceId: 'date', title, unitPriceMinor: 150, maxQuantity: 2, status: 'available' } as const;
const group = { groupId: 'syrup', title, min: 2, max: 3, choices: [choice,
  { ...choice, choiceId: 'tea', unitPriceMinor: 225 }, { ...choice, choiceId: 'mint', status: 'out_of_stock' },
] } as const;
const item = { itemId: 'tea', title, description: title, dietary: title, image: null, status: 'available',
  unitPriceMinor: 2500, maxQuantity: 4, groups: [group] } as const;
const view: GuestMenuV1 = {
  version: 1, kind: 'menu', reviewRevision: 'a'.repeat(64), timeZone: 'Asia/Amman', serverNow: 1, expiresAt: 2,
  menu: { venueId: 'cafe', title, description: title, cuisine: title, image: null,
    currency: 'JOD', opens: 0, closes: 1440, status: 'open',
    categories: [{ categoryId: 'drinks', title, items: [item] }] },
};
const date = { groupId: 'syrup', choiceId: 'date', quantity: 2 };
const tea = { ...date, choiceId: 'tea', quantity: 1 };
const command = { venueId: 'cafe', itemId: 'tea', quantity: 2, reviewRevision: view.reviewRevision, options: [date, tea] };

test('options and limits are per identical portion; only the selection goes on the wire', () => {
  const options = [{ ...date }, { ...tea }];
  const result = prepareChoice(view, 'tea', 2, options);
  options[0]!.quantity = 1;
  assert.deepEqual(result, { kind: 'ready', command, portionMinor: 3025, totalMinor: 6050 });
  assert.deepEqual(prepareChoice(view, 'tea', 4, [tea]), { kind: 'minimum', groupId: 'syrup' });
  assert.deepEqual(prepareChoice(view, 'tea', 1, [date, { ...tea, quantity: 2 }]),
    { kind: 'maximum', groupId: 'syrup' });
});

test('a stale item, hidden required group, closed venue or unavailable option cannot be proposed', () => {
  for (const status of ['closed', 'paused', 'no_coverage'] as const) {
    assert.equal(prepareChoice({ ...view, menu: { ...view.menu, status } }, 'tea', 1, [date]).kind, 'unavailable');
  }
  for (const status of ['out_of_stock', 'option_unavailable', 'paused'] as const) {
    const categories = [{ categoryId: 'drinks', title, items: [{ ...item, groups: [], status }] }];
    assert.equal(prepareChoice({ ...view, menu: { ...view.menu, categories } }, 'tea', 1, []).kind, 'unavailable');
  }
  assert.equal(prepareChoice(view, 'other', 1, [date]).kind, 'unavailable');
  for (const options of [[date, date], [{ ...date, choiceId: 'mint' }], [{ ...date, groupId: 'elsewhere' }],
    [{ ...date, choiceId: 'absent' }], ...[3, 0, -1, 1.5, NaN].map(quantity => [{ ...date, quantity }])]) {
    assert.notEqual(prepareChoice(view, 'tea', 1, options).kind, 'ready');
  }
  for (const quantity of [5, 0, -1, 1.5, Infinity]) {
    assert.equal(prepareChoice(view, 'tea', quantity, [date]).kind, 'quantity');
  }
});

test('repeated choice names in different groups stay distinct; maximum prices stay exact', () => {
  const high = { ...choice, maxQuantity: 20, unitPriceMinor: 1_000_000_000 };
  const groups = Array.from({ length: 8 }, (_, i) => ({ ...group, groupId: 'pick' + i, min: 0, max: 20, choices: [high] }));
  const categories = [{ categoryId: 'drinks', title, items: [{ ...item, maxQuantity: 20, unitPriceMinor: high.unitPriceMinor, groups }] }];
  const options = groups.map(g => ({ groupId: g.groupId, choiceId: high.choiceId, quantity: 20 }));
  const result = prepareChoice({ ...view, menu: { ...view.menu, categories } }, 'tea', 20, options);
  assert.ok(result.kind === 'ready');
  assert.equal(result.totalMinor, 3_220_000_000_000);
  assert.equal(result.command.options.length, 8);
});

test('availability must echo the exact reviewed selection; it is neither an order nor a quote', () => {
  const ok = { kind: 'available', selection: command };
  assert.deepEqual(readChoice(ok, command), ok);
  for (const kind of ['review_required', 'invalid', 'unavailable', 'signed_out']) {
    assert.deepEqual(readChoice({ kind }, command), { kind });
  }
  for (const change of [{ venueId: 'kiosk' }, { reviewRevision: 'b'.repeat(64) }, { itemId: 'other' }, { quantity: 1 },
    { totalMinor: 6050 }, { options: [date] }, { options: [tea, date] }, { options: [{ ...date, extra: true }, tea] },
    { options: [date, { ...tea, quantity: 2 }] }, { options: [null, tea] }]) {
    assert.deepEqual(readChoice({ kind: 'available', selection: { ...command, ...change } }, command), { kind: 'unavailable' });
  }
  for (const raw of [null, { kind: 'signed_out', extra: true }, { ...ok, order: true }, { kind: 'ordered' }]) {
    assert.deepEqual(readChoice(raw, command), { kind: 'unavailable' });
  }
});
