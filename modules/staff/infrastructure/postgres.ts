import type { Pool, PoolClient } from 'pg';
import { withRuntimeTransaction } from '../../../packages/database/src/scope.ts';
import { authorizeSession, lockActiveStaff } from '../../identity/index.ts';
import { resolve, validInput } from '../domain/access.ts';
import type { Access, Action, Membership, MenuEditorAppointment, Permission, PropertyDepartment, SupervisorAppointment } from '../domain/access.ts';

type Refusal = Readonly<{ kind: 'denied' | 'signed_out' | 'step_up' }>;
export type GrantResult<T> = Refusal | Readonly<{ kind: 'granted'; value: T }>;

type Row = {
  subject_id: string; revision: string;
  valid_from_ms: string; valid_until_ms: string; shift_from_ms: string; shift_until_ms: string;
  can_assign: boolean; can_accept: boolean; can_fulfill: boolean;
  can_manage_property: boolean; can_manage_stays: boolean; can_manage_staff: boolean; can_manage_campaigns: boolean;
};

const denied = Object.freeze({ kind: 'denied' } as const);
const signedOut = Object.freeze({ kind: 'signed_out' } as const);
const stepUp = Object.freeze({ kind: 'step_up' } as const);

function membership(scope: PropertyDepartment, row: Row): Membership {
  const permissions: Permission[] = [];
  if (row.can_assign) permissions.push('assign');
  if (row.can_accept) permissions.push('accept');
  if (row.can_fulfill) permissions.push('fulfill');
  if (row.can_manage_property) permissions.push('manage_property');
  if (row.can_manage_stays) permissions.push('manage_stays');
  if (row.can_manage_staff) permissions.push('manage_staff');
  if (row.can_manage_campaigns) permissions.push('manage_campaigns');
  return {
    ...scope, subjectId: row.subject_id, revision: Number(row.revision),
    validFrom: Number(row.valid_from_ms), validUntil: Number(row.valid_until_ms),
    shiftFrom: Number(row.shift_from_ms), shiftUntil: Number(row.shift_until_ms), permissions
  };
}

async function lockGrants(client: PoolClient, scope: PropertyDepartment, actorId: string, targetId?: string) {
  const { organizationId, propertyId, departmentId } = scope;
  await client.query(`
    SELECT set_config('jiwar.org_id',$1,true), set_config('jiwar.property_id',$2,true),
      set_config('jiwar.department_id',$3,true), set_config('jiwar.subject_id',$4,true),
      set_config('jiwar.target_id',$5,true), set_config('jiwar.stay_id','',true)
  `, [organizationId, propertyId, departmentId, actorId, targetId ?? '']);
  const ids = targetId ? [...new Set([actorId, targetId])] : [actorId];
  const { rows } = await client.query<Row>(`
    SELECT subject_id, revision, valid_from_ms, valid_until_ms, shift_from_ms, shift_until_ms,
      can_assign, can_accept, can_fulfill, can_manage_property, can_manage_stays, can_manage_staff, can_manage_campaigns
    FROM jiwar.staff_grants
    WHERE org_id=$1 AND property_id=$2 AND department_id=$3 AND active AND subject_id=ANY($4::uuid[])
    ORDER BY subject_id FOR SHARE`, [organizationId, propertyId, departmentId, ids]);
  if (rows.length !== ids.length || !await lockActiveStaff(client, rows.map(r => r.subject_id))) return [];
  return rows.map(row => membership(scope, row));
}

async function lockAppointment(
  client: PoolClient, kind: 'supervise' | 'manage_menu'
): Promise<SupervisorAppointment | MenuEditorAppointment | null> {
  // The function intersects this exact acting subject and generation with
  // an active appointment and holds both until the operation completes.
  const { rows } = await client.query<{
    org_id: string; property_id: string; department_id: string; subject_id: string;
    subject_version: string; membership_revision: string; appointment_revision: string;
    valid_from_ms: string; valid_until_ms: string;
  }>(kind === 'manage_menu' ? 'SELECT * FROM jiwar.lock_menu_editor()' : 'SELECT * FROM jiwar.lock_service_supervisor()');
  if (rows.length !== 1) return null;
  const row = rows[0]!;
  return {
    kind, organizationId: row.org_id, propertyId: row.property_id, departmentId: row.department_id,
    subjectId: row.subject_id, active: true, subjectVersion: Number(row.subject_version),
    membershipRevision: Number(row.membership_revision), appointmentRevision: Number(row.appointment_revision),
    validFrom: Number(row.valid_from_ms), validUntil: Number(row.valid_until_ms)
  };
}

/**
 * Internal staff operation only. The caller supplies the server-selected property,
 * allowed department and action, not a browser role or guest context. Read and
 * lock the scoped resource first. Only apply may mutate it, within this transaction.
 * Neither callback may release data or perform any external effect.
 */
export async function withStaffGrant<R, T>(
  pool: Pool, handle: string, scope: PropertyDepartment, action: Action,
  lockResource: (client: PoolClient) => Promise<R>,
  apply: (client: PoolClient, access: Access, resource: R) => Promise<T>
): Promise<GrantResult<T>> {
  if (!validInput(scope, action)) return denied;
  const selected = {
    organizationId: scope.organizationId, propertyId: scope.propertyId, departmentId: scope.departmentId
  };
  const requested = { ...action };
  const sensitive = requested.kind === 'supervise' || requested.kind === 'manage_menu' ||
    requested.kind === 'manage_property' || requested.kind === 'manage_stays' ||
    requested.kind === 'manage_staff' || requested.kind === 'manage_campaigns';
  try {
    return await withRuntimeTransaction(pool, async client => {
      const initial = await authorizeSession(client, handle, 'staff', sensitive);
      if (initial.kind !== 'authorized') return initial.kind === 'step_up' ? stepUp : signedOut;
      if (initial.principal.kind !== 'staff') return signedOut;
      const actor = initial.principal.subjectId;
      const locked = await lockGrants(client, selected, actor, requested.kind === 'assign' ? requested.targetId : undefined);
      const appointment = (requested.kind === 'supervise' || requested.kind === 'manage_menu') && locked.length === 1
        ? await lockAppointment(client, requested.kind) : null;
      // Check one DB instant for session, recent MFA, membership and any
      // appointment. The resource wait can outlast any of these windows.
      const recheck = async () => {
        const current = await authorizeSession(client, handle, 'staff', sensitive);
        if (current.kind !== 'authorized') throw current.kind === 'step_up' ? stepUp : signedOut;
        if (current.principal.kind !== 'staff' || current.principal.subjectId !== actor) throw signedOut;
        const access = resolve(selected, actor, requested, locked, current.principal.checkedAt, appointment);
        if (!access) throw denied;
        const stamp = access.supervisor ?? access.menuEditor;
        if (!stamp) return access;
        // Same half-open five-minute window as authorizeSession(..., true).
        // A display hint cannot renew a session or confer access to a later operation.
        const validUntil = Math.min(stamp.validUntil, current.principal.expiresAt,
          current.principal.verifiedAt + 300000);
        const bounded = { ...stamp, validUntil };
        return access.supervisor ? { ...access, supervisor: bounded } : { ...access, menuEditor: bounded };
      };
      await recheck();
      const resource = await lockResource(client);
      const access = await recheck();
      return { kind: 'granted', value: await apply(client, access, resource) } as const;
    });
  } catch (error) {
    // A denial after the resource lock must abort any pending database effects.
    if (error === denied) return denied;
    if (error === signedOut) return signedOut;
    if (error === stepUp) return stepUp;
    throw error;
  }
}
