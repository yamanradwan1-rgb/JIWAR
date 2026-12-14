import type { StaffTaskV1, QueueQueryV1, AssigneeQueryV1, ServiceActivityQueryV1 }
  from '../../../packages/contracts/src/service-activity.ts';
import { decideStaffCommand } from './transition.ts';
import type { RequestState, StaffFacts } from './transition.ts';

const uuid = (x: unknown): x is string => typeof x === 'string' && x.length === 36 &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
const integer = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
const fields = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype ? { ...x } : null;
const keys = (x: object) => Reflect.ownKeys(x).length;

export function parseTask(raw: unknown): StaffTaskV1 | null {
  const o = fields(raw);
  if (!o) return null;
  const { reference, operationId, expectedVersion, type, targetId, targetRevision, reason, delivered } = o;
  if (!uuid(reference) || !uuid(operationId) || !integer(expectedVersion) || expectedVersion < 1) return null;
  const base = { reference, operationId, expectedVersion };
  if ((type === 'accept' || type === 'start') && keys(o) === 4) return { ...base, type };
  if (type === 'complete' && keys(o) === 5 && delivered === true) return { ...base, type, delivered };
  if (type !== 'assign' || !uuid(targetId) || !integer(targetRevision) || targetRevision < 1) return null;
  if (keys(o) === 6) return { ...base, type, targetId, targetRevision };
  return keys(o) === 7 && (reason === 'rotation' || reason === 'leave' || reason === 'coverage' || reason === 'correction')
    ? { ...base, type, targetId, targetRevision, reason } : null;
}

type Page<T> = T & { limit: number };
function page(o: Record<string, unknown>) {
  if (!Object.hasOwn(o, 'limit')) return 20;
  return integer(o.limit) && o.limit >= 1 && o.limit <= 50 ? o.limit : null;
}

type QueuePage = Page<QueueQueryV1>
  | Readonly<{ reference: string; includeHistory: true; limit: 1 }>;

export function parseQueue(raw: unknown): QueuePage | null {
  const o = fields(raw);
  if (!o) return null;
  if (Object.hasOwn(o, 'includeHistory')) {
    return o.includeHistory === true && uuid(o.reference) && keys(o) === 2
      ? { reference: o.reference, includeHistory: true, limit: 1 } : null;
  }
  const limit = page(o);
  const { status, reference } = o;
  if (!limit) return null;
  const before = fields(o.before);
  const query = {
    limit,
    ...(status === 'new' || status === 'accepted' || status === 'in_progress' || status === 'completed' ? { status } as const : {}),
    ...(uuid(reference) ? { reference } : {}),
    ...(before && keys(before) === 2 && integer(before.createdAt) && uuid(before.reference)
      ? { before: { createdAt: before.createdAt, reference: before.reference } } : {})
  };
  return keys(query) === keys(o) + Number(!Object.hasOwn(o, 'limit')) ? query : null;
}

export function parseAssignees(raw: unknown): Page<AssigneeQueryV1> | null {
  const o = fields(raw);
  if (!o) return null;
  const limit = page(o);
  if (!limit) return null;
  const query = { limit, ...(uuid(o.afterId) ? { afterId: o.afterId } : {}) };
  return keys(query) === keys(o) + Number(!Object.hasOwn(o, 'limit')) ? query : null;
}

export function parseActivity(raw: unknown): ServiceActivityQueryV1 | null {
  const o = fields(raw);
  if (!o || keys(o) !== 1) return null;
  if (o.kind === 'recent') return { kind: 'recent' };
  return uuid(o.reference) ? { reference: o.reference } : null;
}

type ServiceRole = NonNullable<StaffFacts['actor']>;
type Verified = Omit<ServiceRole, 'permissions'> & { permissions: readonly string[]; revision: number };
type Current = Readonly<{ actor: Verified; target: Verified | null; now: number }>;

export function taskDuty(permission: string): permission is ServiceRole['permissions'][number] {
  return permission === 'accept' || permission === 'assign' || permission === 'fulfill';
}

function duty(grant: Verified) {
  return { ...grant, permissions: grant.permissions.filter(taskDuty) };
}

/** Caller has already locked the same active stay, destination, actor and any target. */
export function resolveTask(state: RequestState, assignedRevision: number | null, task: StaffTaskV1, access: Current) {
  const { actor, target, now } = access;
  if (task.type === 'assign' && task.targetRevision !== target?.revision) return { kind: 'conflict' } as const;
  if ((task.type === 'start' || task.type === 'complete') &&
      state.assignedTo === actor.subjectId && assignedRevision !== actor.revision) {
    return { kind: 'review_required' } as const;
  }
  const result = decideStaffCommand(state, task, {
    actor: duty(actor), target: target && duty(target), now, deliveryAllowed: true
  });
  if (result.kind === 'denied') {
    return { kind: result.reason === 'not_authorized' ? 'denied' : 'invalid_transition' } as const;
  }
  if (result.kind === 'stale') return result;
  return { ...result, assignmentRevision: task.type === 'assign' ? task.targetRevision : assignedRevision };
}
