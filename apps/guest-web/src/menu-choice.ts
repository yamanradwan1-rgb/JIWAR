import type { GuestMenuV1, MenuLineV1 } from '../../../packages/contracts/src/dining.ts';
import type { GuestMenuCheckV1 } from '../../../packages/contracts/src/menu-access.ts';
import { integer, shape } from './guest-api.ts';

export type PickedOption = MenuLineV1['options'][number];
type CheckedChoice = { kind: 'ready'; command: MenuLineV1; portionMinor: number; totalMinor: number }
  | { kind: 'quantity' | 'unavailable' }
  | { kind: 'minimum' | 'maximum'; groupId: string };

// Local, indicative arithmetic only. Each group applies to one portion; the
// server receives no total, stock, department, price or state assertion.
export function prepareChoice(view: GuestMenuV1, itemId: string, quantity: number,
  options: readonly PickedOption[]): CheckedChoice {
  const { menu, reviewRevision } = view;
  const item = menu.categories.flatMap(category => category.items).find(row => row.itemId === itemId);
  if (!item || item.status !== 'available' || menu.status !== 'open') return { kind: 'unavailable' };
  if (!integer(quantity, 1, item.maxQuantity)) return { kind: 'quantity' };

  let portionMinor = item.unitPriceMinor;
  const selected: PickedOption[] = [];
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const pick of options) {
    const { groupId, choiceId } = pick;
    const group = item.groups.find(row => row.groupId === groupId);
    const option = group?.choices.find(row => row.choiceId === choiceId);
    const key = groupId + ':' + choiceId;
    if (seen.has(key) || option?.status !== 'available' || !integer(pick.quantity, 1, option.maxQuantity)) {
      return { kind: 'unavailable' };
    }
    seen.add(key);
    selected.push({ groupId, choiceId, quantity: pick.quantity });
    counts.set(groupId, (counts.get(groupId) ?? 0) + pick.quantity);
    portionMinor += pick.quantity * option.unitPriceMinor;
  }
  for (const { groupId, min, max } of item.groups) {
    const total = counts.get(groupId) ?? 0;
    if (total < min) return { kind: 'minimum', groupId };
    if (total > max) return { kind: 'maximum', groupId };
  }
  const command = { venueId: menu.venueId, reviewRevision, itemId, quantity, options: selected };
  return { kind: 'ready', command, portionMinor, totalMinor: portionMinor * quantity };
}

// The check is a fresh availability read, not an order or reserved quote.
// A late or mismatched echo cannot confirm another venue, revision or edit.
export function readChoice(raw: unknown, sent: MenuLineV1): GuestMenuCheckV1 {
  if (shape(raw, 'kind') && (raw.kind === 'signed_out' || raw.kind === 'review_required' || raw.kind === 'invalid')) {
    return { kind: raw.kind };
  }
  if (shape(raw, 'kind', 'selection') && raw.kind === 'available') {
    const line = raw.selection;
    if (shape(line, 'venueId', 'itemId', 'reviewRevision', 'quantity', 'options')
      && line.venueId === sent.venueId && line.itemId === sent.itemId && line.quantity === sent.quantity
      && line.reviewRevision === sent.reviewRevision && Array.isArray(line.options) && line.options.length === sent.options.length
      && line.options.every((pick, index) => {
        const expected = sent.options[index]!;
        return shape(pick, 'groupId', 'choiceId', 'quantity') && pick.groupId === expected.groupId
          && pick.choiceId === expected.choiceId && pick.quantity === expected.quantity;
      })) return { kind: 'available', selection: structuredClone(sent) };
  }
  return { kind: 'unavailable' };
}
