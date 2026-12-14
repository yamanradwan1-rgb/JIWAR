import type {
  AssigneeQueryV1, AssigneeResultV1, QueueItemV1, QueueQueryV1, QueueResultV1, StaffTaskV1, StaffTaskResultV1,
} from '../../../packages/contracts/src/service-activity.ts';
import type { ServiceRequestStatusV1 } from '../../../packages/contracts/src/service-request.ts';
import { integer, normalizeDigits, shape, validLabel } from './office-api.ts';
import { roomLabel } from './reception-api.ts';

export type Queue = Extract<QueueResultV1, { kind: 'queue' }>;
export type Roster = Extract<AssigneeResultV1, { kind: 'assignees' }>;
export type Task = Extract<QueueItemV1, { kind: 'task' }>;
export type Action = StaffTaskV1['type'];
export type Decision = {
  target?: Roster['items'][number];
  reason?: Extract<StaffTaskV1, { type: 'assign' }>['reason'];
  delivered?: boolean;
};
type Refusal = { kind: 'invalid' | 'denied' | 'signed_out' | 'step_up' | 'unavailable' };
const unavailable = { kind: 'unavailable' } as const;
const uuid = (raw: unknown): raw is string => typeof raw === 'string' && raw.length === 36
  && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(raw);
export function requestReference(text: string) {
  const value = normalizeDigits(text.trim()).toLowerCase();
  return uuid(value) ? value : null;
}

function refusal(raw: unknown): Refusal | undefined {
  if (!shape(raw, 'kind')) return;
  const { kind } = raw;
  if (kind === 'denied' || kind === 'invalid' || kind === 'step_up' || kind === 'signed_out' || kind === 'unavailable') {
    return { kind };
  }
}

function row(raw: unknown, now: number): raw is QueueItemV1 {
  const keys = ['kind', 'reference', 'createdAt', 'version', 'status'];
  if (!shape(raw, ...keys) && !shape(raw, ...keys, 'title', 'quantity', 'room', 'note', 'assignedTo',
    'assignedToMe', 'assignmentCurrent', 'firstAcceptedAt')) return false;
  if (!uuid(raw.reference) || !integer(raw.createdAt, 0, now) || !integer(raw.version, 1)
    || !['new', 'accepted', 'in_progress', 'completed'].some(s => s === raw.status)) return false;
  if (raw.kind === 'review_required') return Object.keys(raw).length === keys.length;
  const { title, quantity, note, room, assignedTo, assignmentCurrent, assignedToMe, firstAcceptedAt } = raw;
  return raw.kind === 'task' && shape(title, 'en', 'ar') && validLabel(title.en, 80) && validLabel(title.ar, 80)
    && integer(quantity, 1, 4) && typeof room === 'string' && roomLabel(room) === room
    && (note === null || (typeof note === 'string' && note.length <= 240 && !/[\0\uD800-\uDFFF]/u.test(note)))
    && typeof assignedToMe === 'boolean' && typeof assignmentCurrent === 'boolean'
    && (assignedTo === null ? !assignedToMe && !assignmentCurrent : uuid(assignedTo))
    && (raw.status === 'new' ? firstAcceptedAt === null : integer(firstAcceptedAt, raw.createdAt, now))
    && ((raw.status !== 'in_progress' && raw.status !== 'completed') || !!assignedTo);
}

/** Advisory projection only. The server rechecks the current session, duties,
 * assignment, occupancy and revision for every read and command. */
export function readQueue(raw: unknown, query: QueueQueryV1): Queue | Refusal {
  const limit = query.limit ?? 20;
  if (!shape(raw, 'kind', 'items', 'more', 'asOf', 'operations') || raw.kind !== 'queue'
    || !integer(raw.asOf, 1, 253402300799999) || !Array.isArray(raw.items) || raw.items.length > limit
    || typeof raw.more !== 'boolean' || (raw.more && raw.items.length !== limit)
    || !Array.isArray(raw.operations) || !raw.operations.length) return refusal(raw) ?? unavailable;
  const operations: Queue['operations'][number][] = [];
  for (const permission of raw.operations) {
    if ((permission !== 'assign' && permission !== 'accept' && permission !== 'fulfill')
      || operations.includes(permission)) return unavailable;
    operations.push(permission);
  }
  const items: QueueItemV1[] = [];
  for (const entry of raw.items) {
    const before = items.at(-1) ?? query.before;
    if (!row(entry, raw.asOf) || items.some(item => item.reference === entry.reference)
      || (query.status && query.status !== entry.status) || (query.reference && query.reference !== entry.reference)
      || (!query.reference && !query.status && entry.status === 'completed')
      || (before && (before.createdAt < entry.createdAt ||
        (before.createdAt === entry.createdAt && before.reference <= entry.reference)))
      || (entry.kind === 'task' && operations.length === 1 && operations[0] === 'fulfill' && !entry.assignedToMe)) {
      return unavailable;
    }
    items.push(entry);
  }
  return { kind: 'queue', operations, items, more: raw.more, asOf: raw.asOf };
}

export function readCandidates(raw: unknown, query: AssigneeQueryV1): Roster | Refusal {
  const limit = query.limit ?? 20;
  if (!shape(raw, 'kind', 'items', 'more', 'asOf') || raw.kind !== 'assignees'
    || !integer(raw.asOf, 1, 253402300799999) || !Array.isArray(raw.items) || raw.items.length > limit
    || typeof raw.more !== 'boolean' || (raw.more && raw.items.length !== limit)) return refusal(raw) ?? unavailable;
  const items: Roster['items'][number][] = [];
  for (const entry of raw.items) {
    const after = items.at(-1)?.targetId ?? query.afterId;
    if (!shape(entry, 'targetId', 'targetRevision') || !uuid(entry.targetId) || !integer(entry.targetRevision, 1)
      || (after && entry.targetId <= after)) return unavailable;
    items.push({ targetId: entry.targetId, targetRevision: entry.targetRevision });
  }
  return { kind: 'assignees', items, more: raw.more, asOf: raw.asOf };
}

export function availableActions(item: QueueItemV1, allowed: Queue['operations']): Action[] {
  if (item.kind !== 'task' || item.status === 'completed') return [];
  const actions: Action[] = [];
  if (allowed.includes('assign') && item.status !== 'in_progress') actions.push('assign');
  if (allowed.includes('accept') && item.status === 'new') actions.push('accept');
  if (allowed.includes('fulfill') && item.assignedToMe && item.assignmentCurrent) {
    if (item.status === 'accepted') actions.push('start');
    if (item.status === 'in_progress') actions.push('complete');
  }
  return actions;
}

export function prepareChange(item: Task, allowed: Queue['operations'], type: Action, decision: Decision): StaffTaskV1 | null {
  if (!availableActions(item, allowed).includes(type)) return null;
  const base = { operationId: crypto.randomUUID(), reference: item.reference, expectedVersion: item.version };
  if (type === 'assign') {
    const { target, reason } = decision;
    if (!target || !uuid(target.targetId) || !integer(target.targetRevision, 1) || target.targetId === item.assignedTo
      || (item.assignedTo && !reason)) return null;
    return Object.freeze({ ...base, type, targetId: target.targetId, targetRevision: target.targetRevision,
      ...(item.assignedTo && reason ? { reason } : {}) });
  }
  if (type === 'complete') return decision.delivered === true ? Object.freeze({ ...base, type, delivered: true as const }) : null;
  return Object.freeze({ ...base, type });
}

type Ack = Exclude<StaffTaskResultV1, { kind: 'stale' }> | { kind: 'stale'; version: number };
export function acknowledge(raw: unknown, command: StaffTaskV1, previous: ServiceRequestStatusV1): Ack {
  const refused = refusal(raw);
  if (refused) return refused;
  if (shape(raw, 'kind')) {
    const { kind } = raw;
    if (kind === 'invalid_transition' || kind === 'conflict' || kind === 'review_required') return { kind };
  }
  if (shape(raw, 'kind', 'version', 'assignedTo') && raw.kind === 'stale'
    && integer(raw.version, 1) && (raw.assignedTo === null || uuid(raw.assignedTo))) return { kind: 'stale', version: raw.version };
  const expected = ({ assign: previous, accept: 'accepted', start: 'in_progress', complete: 'completed' } as const)[command.type];
  if (shape(raw, 'kind', 'version', 'status', 'reference') && (raw.kind === 'changed' || raw.kind === 'replayed')
    && raw.reference === command.reference && integer(raw.version, 1) && raw.version === command.expectedVersion + 1
    && raw.status === expected) {
    return { kind: raw.kind, reference: command.reference, version: raw.version, status: expected };
  }
  return { kind: 'unknown' };
}
