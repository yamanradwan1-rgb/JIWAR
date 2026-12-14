import type { FollowUpAlertV1, FollowUpQueryV1, FollowUpResultV1 } from '../../../packages/contracts/src/follow-up.ts';
import { integer, shape } from './office-api.ts';

const uuid = (value: unknown): value is string => typeof value === 'string' && value.length === 36
  && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const time = (value: unknown): value is number => integer(value, 1, 253402300799999);

function alertRow(raw: unknown, asOf: number): FollowUpAlertV1 | null {
  if (!shape(raw, 'alertId', 'reference', 'department', 'reason', 'dueAt')) return null;
  const { alertId, reference, department, reason, dueAt } = raw;
  if (!uuid(alertId) || !uuid(reference) || !integer(dueAt, 1, asOf)
    || (department !== 'housekeeping' && department !== 'maintenance' && department !== 'reception' && department !== 'food-beverage')
    || (reason !== 'acceptance_due' && reason !== 'follow_up_due' && reason !== 'intervention')) return null;
  return { alertId, reference, department, reason, dueAt };
}

// An absent, malformed or mismatched response cannot prove that an acknowledgment
// failed. Never substitute a new operation for an unresolved one.
export function readFollowUp(raw: unknown, query: FollowUpQueryV1): FollowUpResultV1 {
  if (shape(raw, 'kind')) {
    const { kind } = raw;
    if (kind === 'signed_out' || kind === 'step_up' || kind === 'denied' || kind === 'disabled'
      || kind === 'invalid' || kind === 'stale' || (kind === 'not_recorded' && query.kind === 'receipt')) return { kind };
  }
  if (query.kind !== 'list') {
    if (shape(raw, 'kind', 'alertId', 'recordedAt') && raw.kind === 'acknowledged'
      && raw.alertId === query.alertId && time(raw.recordedAt)) {
      return { kind: 'acknowledged', alertId: query.alertId, recordedAt: raw.recordedAt };
    }
    return { kind: 'unknown' };
  }
  const unavailable = { kind: 'unavailable' } as const;
  if (!shape(raw, 'kind', 'asOf', 'validUntil', 'more', 'items') || raw.kind !== 'alerts') return unavailable;
  const { asOf, validUntil, more } = raw;
  if (!time(asOf) || !time(validUntil) || validUntil <= asOf || validUntil - asOf > 30_000
    || !Array.isArray(raw.items) || raw.items.length > 20
    || typeof more !== 'boolean' || (more && raw.items.length !== 20)) return unavailable;
  const items: FollowUpAlertV1[] = [];
  for (const candidate of raw.items) {
    const row = alertRow(candidate, asOf);
    const prior = items.at(-1);
    if (!row || items.some(item => item.alertId === row.alertId)
      || (prior && (prior.department !== row.department || row.dueAt < prior.dueAt
        || (row.dueAt === prior.dueAt && row.alertId <= prior.alertId)))) return unavailable;
    items.push(row);
  }
  return { kind: 'alerts', asOf, validUntil, more, items };
}
