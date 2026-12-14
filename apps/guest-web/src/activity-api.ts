import type { RecentServiceV1, ServiceActivityV1 } from '../../../packages/contracts/src/service-activity.ts';
import { integer, shape, translated } from './guest-api.ts';
import type { Stay } from './service-api.ts';

type Window = Pick<Stay, 'serverNow' | 'expiresAt'>;
export type Recent = Extract<ServiceActivityV1, { kind: 'recent' }>;
export type Progress = Extract<ServiceActivityV1, { kind: 'activity' }> & { readonly currency: Stay['profile']['currency'] };
export type ActivityItem = RecentServiceV1 | Progress;
type Failed = { kind: 'signed_out' | 'denied' | 'unavailable' };
const unavailable = { kind: 'unavailable' } as const;
const stages = ['new', 'accepted', 'in_progress', 'completed'] as const;

function failed(raw: unknown): Failed {
  if (shape(raw, 'kind') && (raw.kind === 'signed_out' || raw.kind === 'denied')) return { kind: raw.kind };
  return unavailable;
}

function matchesItem(raw: Record<string, unknown>) {
  return typeof raw.reference === 'string' && raw.reference.length === 36
    && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(raw.reference)
    && translated(raw.title, 80) && !/[\u202A-\u202E\u2066-\u2069]/u.test(JSON.stringify(raw.title))
    && integer(raw.quantity, 1, 4) && stages.some(status => raw.status === status);
}

function recentItem(raw: unknown, asOf: number): raw is RecentServiceV1 {
  return shape(raw, 'reference', 'title', 'quantity', 'status', 'createdAt')
    && matchesItem(raw) && integer(raw.createdAt, 0, asOf);
}

export function recentRequests(raw: unknown, stay: Window): Recent | Failed {
  if (!shape(raw, 'kind', 'asOf', 'items', 'more') || raw.kind !== 'recent'
      || !integer(raw.asOf, stay.serverNow, stay.expiresAt - 1)
      || !Array.isArray(raw.items) || raw.items.length > 20
      || typeof raw.more !== 'boolean' || (raw.more && raw.items.length !== 20)) return failed(raw);
  const items: RecentServiceV1[] = [];
  for (const row of raw.items) {
    if (!recentItem(row, raw.asOf) || items.some(i => i.reference === row.reference)) return unavailable;
    const prior = items.at(-1);
    if (prior && (prior.createdAt < row.createdAt ||
      (prior.createdAt === row.createdAt && prior.reference <= row.reference))) return unavailable;
    items.push(row);
  }
  return { kind: 'recent', asOf: raw.asOf, more: raw.more, items };
}

/** The only visible events are receipt, acceptance, start and completion.
 * Staff assignments increment version but never become a guest status. */
export function guestProgress(raw: unknown, previous: ActivityItem, stay: Window): Progress | Failed {
  if (!shape(raw, 'kind', 'reference', 'asOf', 'title', 'quantity', 'status', 'version', 'history', 'totalMinor', 'currency')
    || raw.kind !== 'activity' || !matchesItem(raw)
    || raw.reference !== previous.reference || raw.quantity !== previous.quantity
    || !shape(raw.title, 'en', 'ar') || raw.title.en !== previous.title.en || raw.title.ar !== previous.title.ar
    || !integer(raw.asOf, stay.serverNow, stay.expiresAt - 1) || !integer(raw.totalMinor, 0, 4_000_000_000)
    || (raw.currency !== 'JOD' && raw.currency !== 'USD' && raw.currency !== 'AED')
    || !Array.isArray(raw.history) || !raw.history.length || raw.history.length > stages.length
    || !integer(raw.version, raw.history.length) || raw.history.length <= stages.indexOf(previous.status)) return failed(raw);

  const history: { status: Progress['status']; at: number }[] = [];
  for (const event of raw.history) {
    const status = stages[history.length];
    if (!status || !shape(event, 'status', 'at') || event.status !== status
      || !integer(event.at, history.at(-1)?.at ?? 0, raw.asOf)) return unavailable;
    history.push({ status, at: event.at });
  }
  const last = history.at(-1);
  if (!last || last.status !== raw.status) return unavailable;
  if ('version' in previous) {
    if (raw.version < previous.version || raw.asOf < previous.asOf || raw.currency !== previous.currency
      || raw.totalMinor !== previous.totalMinor || previous.history.some((e, i) => history[i]?.at !== e.at)
      || raw.version - previous.version < history.length - previous.history.length) return unavailable;
  } else if (previous.createdAt !== history[0]?.at) return unavailable;
  return {
    kind: 'activity', asOf: raw.asOf, reference: previous.reference, title: previous.title, quantity: previous.quantity,
    currency: raw.currency, totalMinor: raw.totalMinor, version: raw.version, status: last.status, history,
  };
}
