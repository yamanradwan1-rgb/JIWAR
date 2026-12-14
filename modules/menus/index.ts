import { inPropertyHours } from '../properties/index.ts';
import { display, parseMenuEdition, type MenuFacts } from './domain/catalog.ts';

export type { MenuFacts };
export { parseMenuEdition };
export { parseMenuPublish, selectMenuLine } from './domain/catalog.ts';

export function projectMenu(raw:unknown, facts:MenuFacts) {
  // A typed DB row can still carry additional fields. Decode and detach the
  // stored edition here, before any field crosses into the guest projection.
  const menu=parseMenuEdition(raw);
  if (!menu) return {kind:'unavailable'} as const;
  return display(menu,facts,inPropertyHours(facts.timeZone,facts.now,menu.opens,menu.closes));
}
