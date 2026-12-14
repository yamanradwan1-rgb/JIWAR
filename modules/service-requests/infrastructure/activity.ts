import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type {
  StaffTaskResultV1, StaffTaskV1, QueueResultV1, QueueItemV1, QueueQueryV1,
  ServiceActivityV1, AssigneeResultV1, StaffHistoryV1
} from '../../../packages/contracts/src/service-activity.ts';
import type { ServiceRequestStatusV1 as Status } from '../../../packages/contracts/src/service-request.ts';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import { withStaffGrant, type PropertyDepartment, type Access } from '../../staff/index.ts';
import { withGuestAccess } from '../../guest-access/index.ts';
import { parseTask, parseActivity, parseQueue, parseAssignees, resolveTask, taskDuty } from '../domain/activity.ts';

type Scope = Pick<PropertyDepartment, 'organizationId' | 'propertyId'>;
type Row = {
  reference: string; created_at_ms: string; quantity: string; note: string | null;
  title_en: string; title_ar: string; room_label: string; stay_active: boolean;
  starts_at_ms: string; ends_at_ms: string; version: string; state: Status; assigned_to: string | null;
  assignment_revision: string | null; first_accepted_at_ms: string | null; assignee_until_ms: string | null;
  last_at_ms: string; steps?: StaffHistoryV1['steps'] | null;
};
type Candidate = { target: string; revision: string; until_ms: string };
type Receipt = { command_hash: Buffer; reference: string; department_id: string; version: string; state: Status };
type Progress = {
  reference: string; created_at_ms: string; title_en: string; title_ar: string; quantity: string;
  total_minor: string | null; currency: string | null; version: string; state: Status;
  history: { status: Status; at: number }[] | null;
};

const denied = { kind: 'denied' } as const;
const invalid = { kind: 'invalid' } as const;
const unavailable = { kind: 'unavailable' } as const;
const review = { kind: 'review_required' } as const;
const numberOrNull = (n: string | null) => n === null ? null : Number(n);

async function tasks(client: PoolClient, query: QueueQueryV1, take: number) {
  const { rows } = await client.query<Row>('SELECT * FROM jiwar.department_tasks($1,$2,$3,$4,$5)',
    [query.reference,query.status,query.before?.createdAt,query.before?.reference,take]);
  return rows;
}

// A detail read takes the same per-request lock as a mutation, then a new
// READ COMMITTED statement. No overlap between one assignment and another's
// steps. withStaffGrant rechecks the same session and duties after the wait.
async function lockRequest(client: PoolClient, reference: string) {
  await client.query(`SELECT pg_advisory_xact_lock(122,hashtext(jsonb_build_array(
    current_setting('jiwar.org_id'),current_setting('jiwar.property_id'),$1::uuid)::text))`, [reference]);
}

async function detail(client: PoolClient, reference: string) {
  await lockRequest(client, reference);
  const { rows } = await client.query<Row>('SELECT * FROM jiwar.department_task_detail($1)', [reference]);
  return rows;
}

function history(row: Row, department: string): StaffHistoryV1 {
  const { steps } = row;
  const version = Number(row.version);
  // An absent or inconsistent source is not an empty or synthesized timeline.
  if (!steps || steps.length !== Math.min(version, 64)) throw new Error('Incomplete task history');
  let last = Number(row.created_at_ms);
  let previous: Status | undefined;
  for (const [i, step] of steps.entries()) {
    const { action, status, at } = step;
    if (step.version !== version - steps.length + 1 + i || step.department !== department ||
        !Number.isSafeInteger(at) || at < last || step.actor !== (step.version === 1 ? 'guest' : 'staff') ||
        (step.version === 1) !== (action === 'submitted')) throw new Error('Invalid task history');
    const valid =
      (action === 'submitted' && at === last && status === 'new') ||
      (action === 'assign' && (status === 'new' || status === 'accepted') && (!previous || previous === status)) ||
      (action === 'accept' && (!previous || previous === 'new') && status === 'accepted' &&
        at === Number(row.first_accepted_at_ms)) ||
      (action === 'start' && (!previous || previous === 'accepted') && status === 'in_progress') ||
      (action === 'complete' && (!previous || previous === 'in_progress') && status === 'completed');
    if (!valid) throw new Error('Inconsistent task transition');
    last = at;
    previous = status;
  }
  if (last !== Number(row.last_at_ms) || previous !== row.state) throw new Error('Stale task history');
  return { version, earlier: version > steps.length, steps };
}

function needsReview(row: Row, now: number) {
  return !row.stay_active || now < Number(row.starts_at_ms) || now >= Number(row.ends_at_ms) ||
    now < Number(row.last_at_ms) ||
    (row.state === 'in_progress' && now >= Number(row.assignee_until_ms));
}

function project(row: Row, access: Access, includeHistory: boolean): QueueItemV1 {
  const summary = {
    reference: row.reference, version: Number(row.version), status: row.state, createdAt: Number(row.created_at_ms)
  };
  if (needsReview(row, access.now)) return { ...summary, ...review };
  return {
    ...(includeHistory ? { history: history(row, access.actor.departmentId) } : {}),
    ...summary, kind: 'task', title: { en: row.title_en, ar: row.title_ar }, quantity: Number(row.quantity),
    note: row.note, room: row.room_label, firstAcceptedAt: numberOrNull(row.first_accepted_at_ms),
    assignedTo: row.assigned_to, assignedToMe: row.assigned_to === access.actor.subjectId,
    assignmentCurrent: row.assigned_to !== null && access.now < Number(row.assignee_until_ms)
  };
}

/** Current department, keyset page. A fulfillment-only employee receives
 * only assignments to their current membership, never a hotel-wide list. */
export async function staffQueue(pool: Pool, handle: string, scope: PropertyDepartment, raw: unknown): Promise<QueueResultV1> {
  const query = parseQueue(raw);
  if (!query) return invalid;
  try {
    const result = await withStaffGrant(pool, handle, scope, { kind: 'queue' },
      client => query.includeHistory ? detail(client, query.reference) : tasks(client, query, query.limit+1),
      async (_, access, rows): Promise<QueueResultV1> => ({
        kind: 'queue', asOf: access.now, items: rows.slice(0,query.limit).map(r => project(r,access,!!query.includeHistory)),
        more: rows.length > query.limit, operations: access.actor.permissions.filter(taskDuty)
      }));
    return result.kind === 'granted' ? result.value : result;
  } catch { return unavailable; }
}

export async function serviceAssignees(
  pool: Pool, handle: string, scope: PropertyDepartment, raw: unknown
): Promise<AssigneeResultV1> {
  const query = parseAssignees(raw);
  if (!query) return invalid;
  try {
    const result = await withStaffGrant(pool, handle, scope, { kind: 'queue' }, async client => {
      const { rows } = await client.query<Candidate>('SELECT * FROM jiwar.service_candidates($1,$2)',
        [query.afterId,query.limit+1]);
      return rows;
    }, async (_, { actor, now }, rows): Promise<AssigneeResultV1> => {
      if (!actor.permissions.includes('assign')) return denied;
      const eligible = rows.filter(r => now < Number(r.until_ms));
      return { kind: 'assignees', asOf: now, more: eligible.length > query.limit,
        items: eligible.slice(0,query.limit).map(r => ({ targetId: r.target, targetRevision: Number(r.revision) })) };
    });
    return result.kind === 'granted' ? result.value : result;
  } catch { return unavailable; }
}

// Serialise the original operator intent first, then the request. A hash
// collision causes only waiting; lookups still match all tenant coordinates.
async function lockChange(client: PoolClient, task: StaffTaskV1) {
  await client.query(`SELECT pg_advisory_xact_lock(121,hashtext(jsonb_build_array(
    current_setting('jiwar.org_id'),current_setting('jiwar.property_id'),
    current_setting('jiwar.subject_id'),$1::uuid)::text))`, [task.operationId]);
  await lockRequest(client, task.reference);
  const { rows } = await client.query<Receipt>(`
    SELECT department_id,reference,version,state,command_hash
    FROM jiwar.service_task_events WHERE org_id=current_setting('jiwar.org_id')
      AND property_id=current_setting('jiwar.property_id') AND operation_id=$1`, [task.operationId]);
  const [row] = await tasks(client, { reference: task.reference }, 1);
  return { row, prior: rows[0] };
}

async function persist(
  client: PoolClient, task: StaffTaskV1, access: Access, locked: Awaited<ReturnType<typeof lockChange>>
): Promise<StaffTaskResultV1> {
  const { row, prior } = locked;
  if (!row) return denied;
  const { actor, now } = access;
  if (needsReview(row, now)) return review;
  const { organizationId, propertyId, departmentId, subjectId } = actor;
  const { reference, operationId } = task;
  const hash = createHash('sha256').update(JSON.stringify(task)).digest();
  if (prior) {
    if (prior.reference !== reference || prior.department_id !== departmentId || !prior.command_hash.equals(hash)) {
      return { kind: 'conflict' };
    }
    return { kind: 'replayed', reference, status: prior.state, version: Number(prior.version) };
  }
  const current = {
    organizationId, propertyId, departmentId, reference, version: Number(row.version), status: row.state,
    assignedTo: row.assigned_to, firstAcceptedAt: numberOrNull(row.first_accepted_at_ms)
  };
  const choice = resolveTask(current, numberOrNull(row.assignment_revision), task, access);
  if (choice.kind !== 'advance') return choice;
  const { next, assignmentRevision } = choice;
  const eventId = randomUUID();
  await client.query(`INSERT INTO jiwar.service_task_events (
    org_id,property_id,department_id,reference,version,event_id,operation_id,command_hash,
    actor_id,actor_revision,command,state,previous_assignee,assigned_to,assignment_revision,
    reason,first_accepted_at_ms,created_at_ms
  ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`, [
    organizationId, propertyId, departmentId, reference, next.version, eventId, operationId, hash,
    subjectId, actor.revision, task.type, next.status, current.assignedTo, next.assignedTo,
    assignmentRevision, task.type === 'assign' ? task.reason : null, next.firstAcceptedAt, now
  ]);
  await client.query(`INSERT INTO jiwar.service_task_outbox (org_id,property_id,event_id,ready_at_ms)
    VALUES ($1,$2,$3,$4)`, [organizationId, propertyId, eventId, now]);
  return { kind: 'changed', reference, version: next.version, status: next.status };
}

export async function changeServiceTask(
  pool: Pool, handle: string, scope: PropertyDepartment, raw: unknown
): Promise<StaffTaskResultV1> {
  const task = parseTask(raw);
  if (!task) return invalid;
  const permission = task.type === 'assign' ? { kind: 'assign', targetId: task.targetId } as const :
    task.type === 'accept' ? { kind: 'accept' } as const : { kind: 'fulfill' } as const;
  try {
    const result = await withStaffGrant(pool, handle, scope, permission,
      client => lockChange(client,task), (client, access, locked) => persist(client,task,access,locked));
    return result.kind === 'granted' ? result.value : result;
  } catch (error) { return error instanceof CommitUncertain ? { kind: 'unknown' } : unavailable; }
}

/** Authorize on both sides of the read. This is not a receipt replay:
 * it exposes only current public progress and the original quoted total. */
export async function guestServiceActivity(
  pool: Pool, handle: string, scope: Scope, raw: unknown
): Promise<ServiceActivityV1> {
  const query = parseActivity(raw);
  if (!query) return invalid;
  try {
    const result = await withGuestAccess(pool, handle, scope, async client => {
      const selected = 'reference' in query ? query.reference : null;
      const { rows } = await client.query<Progress>('SELECT * FROM jiwar.guest_service_progress($1)', [selected]);
      return rows;
    }, async (_, access, rows): Promise<ServiceActivityV1> => {
      if ('kind' in query) return {
        kind: 'recent', asOf: access.now, more: rows.length > 20, items: rows.slice(0,20).map(row => ({
          reference: row.reference, createdAt: Number(row.created_at_ms), status: row.state,
          title: { en: row.title_en, ar: row.title_ar }, quantity: Number(row.quantity)
        }))
      };
      const row = rows[0];
      if (!row) return denied;
      if (!row.history || !row.currency || row.total_minor === null) return unavailable;
      return {
        kind: 'activity', asOf: access.now, reference: query.reference, version: Number(row.version), status: row.state,
        totalMinor: Number(row.total_minor), currency: row.currency, quantity: Number(row.quantity),
        title: { en: row.title_en, ar: row.title_ar }, history: row.history
      };
    });
    return result.kind === 'granted' ? result.value : { kind: 'signed_out' };
  } catch { return unavailable; }
}
