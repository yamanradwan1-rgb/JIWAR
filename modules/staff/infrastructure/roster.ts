import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import { lockActiveStaff } from '../../identity/index.ts';
import { serviceDuty, staffId } from '../domain/access.ts';
import type { Access, PropertyDepartment } from '../domain/access.ts';
import { departmentLabels, editable, plan, readChange } from '../domain/roster.ts';
import type { Enrollment } from '../domain/roster.ts';
import { withStaffGrant } from './postgres.ts';

type Property = Pick<PropertyDepartment, 'organizationId' | 'propertyId'>;
type Target = Readonly<{
  targetId: string; departmentId: Enrollment['departmentId']; toDepartment?: Enrollment['departmentId']
}>;
type Row = {
  department_id: Enrollment['departmentId']; actor_id: string; revision: string; active: boolean;
  valid_from_ms: string; valid_until_ms: string; shift_from_ms: string; shift_until_ms: string;
  can_assign: boolean; can_accept: boolean; can_fulfill: boolean; can_manage_stays: boolean; can_manage_campaigns: boolean;
};

function enrollment(row: Row): Enrollment {
  const duties: Enrollment['duties'][number][] = [];
  if (row.can_assign) duties.push('assign');
  if (row.can_accept) duties.push('accept');
  if (row.can_fulfill) duties.push('fulfill');
  if (row.can_manage_stays) duties.push('manage_stays');
  if (row.can_manage_campaigns) duties.push('manage_campaigns');
  return {
    departmentId: row.department_id, active: row.active, revision: Number(row.revision), duties,
    validFrom: Number(row.valid_from_ms), validUntil: Number(row.valid_until_ms),
    shiftFrom: Number(row.shift_from_ms), shiftUntil: Number(row.shift_until_ms)
  };
}

const denied = { kind: 'denied' } as const;

/** A target never supplies the actor or the hotel. Only identify an existing
 * scoped assignment after the current manager and recent MFA are verified. */
async function lockTarget(client: PoolClient, property: Property, target: Target) {
  const { targetId, departmentId, toDepartment } = target;
  const departments = toDepartment ? [departmentId, toDepartment] : [departmentId];
  await client.query(`
    SELECT set_config('jiwar.roster_target',$1,true), set_config('jiwar.roster_source',$2,true),
      set_config('jiwar.roster_destination',$3,true)`, [targetId, departmentId, toDepartment ?? '']);
  const { rows } = await client.query<Row>(`
    SELECT department_id, current_setting('jiwar.subject_id') AS actor_id, revision, active,
      valid_from_ms, valid_until_ms, shift_from_ms, shift_until_ms,
      can_assign, can_accept, can_fulfill, can_manage_stays, can_manage_campaigns
    FROM jiwar.staff_grants
    WHERE org_id=$1 AND property_id=$2 AND subject_id=$3 AND department_id=ANY($4::text[])
      AND subject_id::text <> current_setting('jiwar.subject_id') AND NOT can_manage_property AND NOT can_manage_staff
    ORDER BY department_id FOR UPDATE`, [property.organizationId, property.propertyId, targetId, departments]);
  const actor = rows[0]?.actor_id;
  if (!actor || rows.length !== departments.length) return [];
  await client.query("SELECT set_config('jiwar.target_id',$1,true)", [targetId]);
  const active = await lockActiveStaff(client, [actor, targetId]);
  await client.query("SELECT set_config('jiwar.target_id','',true)");
  return active ? rows.map(enrollment) : [];
}

function office(property: Property): PropertyDepartment {
  return { organizationId: property.organizationId, propertyId: property.propertyId, departmentId: 'office' };
}

export async function readMembership(
  pool: Pool, handle: string, property: Property, targetId: string, departmentId: string
) {
  if (!staffId(targetId) || !editable(departmentId)) return denied;
  const selected = office(property);
  const result = await withStaffGrant(pool, handle, selected, { kind: 'manage_staff' },
    client => lockTarget(client, selected, { targetId, departmentId }),
    async (_, __, [row]) => row ? { kind: 'found', membership: row } as const : denied);
  return result.kind === 'granted' ? result.value : result;
}

type Command = NonNullable<ReturnType<typeof readChange>>;

async function persist(
  client: PoolClient, access: Access, command: Command, changeId: string, before: Enrollment, after: Enrollment
) {
  const { actor, now } = access;
  const coordinates = [actor.organizationId, actor.propertyId, before.departmentId, command.targetId];
  const { duties } = after;
  const updated = await client.query(`
    UPDATE jiwar.staff_grants SET revision=revision+1, active=$6, shift_from_ms=$7, shift_until_ms=$8,
      can_assign=$9, can_accept=$10, can_fulfill=$11, can_manage_stays=$12, can_manage_campaigns=$13
    WHERE org_id=$1 AND property_id=$2 AND department_id=$3 AND subject_id=$4 AND revision=$5`,
    [...coordinates, before.revision, after.active, after.shiftFrom, after.shiftUntil, duties.includes('assign'),
      duties.includes('accept'), duties.includes('fulfill'), duties.includes('manage_stays'), duties.includes('manage_campaigns')]);
  if (updated.rowCount !== 1) throw new Error('Locked roster row unavailable');
  const audited = await client.query(`
    INSERT INTO jiwar.staff_grant_history(org_id,property_id,department_id,subject_id,revision,change_id,
      actor_id,actor_revision,occurred_at_ms,operation,reason,previous,resulting)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [...coordinates, after.revision, changeId, actor.subjectId, actor.revision, now,
      command.kind, command.reason, before, after]);
  if (audited.rowCount !== 1) throw new Error('Roster change not recorded');
}

/** After an uncertain commit, read the current assignment(s) again. Do not
 * automatically issue another command with a new expected revision. */
export async function changeMembership(pool: Pool, handle: string, property: Property, raw: unknown) {
  const command = readChange(raw);
  if (!command) return { kind: 'invalid' } as const;
  const selected = office(property);
  try {
    const result = await withStaffGrant(pool, handle, selected, { kind: 'manage_staff' },
      client => lockTarget(client, selected, command),
      async (client, access, locked) => {
        const source = locked.find(r => r.departmentId === command.departmentId);
        const destination = command.kind === 'move' ? locked.find(r => r.departmentId === command.toDepartment) : undefined;
        const decision = plan(command, source, destination, access.now);
        if (decision.kind !== 'apply') return decision;
        const changeId = randomUUID();
        for (const { before, after } of decision.changes) {
          await persist(client, access, command, changeId, before, after);
        }
        return { kind: 'changed', revisions: decision.changes.map(({ after: { departmentId, revision } }) =>
          ({ departmentId, revision })) } as const;
      });
    return result.kind === 'granted' ? result.value : result;
  } catch (error) {
    if (error instanceof CommitUncertain) return { kind: 'unknown' } as const;
    throw error;
  }
}

/** Return the viewer's active department duties, not work items or credentials.
 * This display value never authorizes a later action or notification. */
export async function queueEligibility(pool: Pool, handle: string, scope: PropertyDepartment) {
  const result = await withStaffGrant(pool, handle, scope, { kind: 'queue' }, async () => null, async (_, { actor }) => {
    const { departmentId, revision, permissions } = actor;
    if (!editable(departmentId)) return denied;
    return {
      kind: 'eligible', departmentId, label: { ...departmentLabels[departmentId] },
      revision, operations: permissions.filter(serviceDuty)
    } as const;
  });
  return result.kind === 'granted' ? result.value : result;
}
