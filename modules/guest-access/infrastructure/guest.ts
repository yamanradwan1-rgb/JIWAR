import { createHash, randomBytes } from 'node:crypto';
import { DatabaseError, type Pool, type PoolClient } from 'pg';
import { withRuntimeTransaction } from '../../../packages/database/src/scope.ts';
import type { SessionViewV1 } from '../../../packages/contracts/src/session.ts';
import { opaque, readActivation } from '../domain/handover.ts';

type Property = Readonly<{ organizationId: string; propertyId: string }>;
export type GuestAccess = Readonly<{
  scope: Property & Readonly<{ stayId: string; subjectId: string }>;
  roomId: string; occupancy: number; validFrom: number; validUntil: number; now: number;
}>;
type AccessRow = {
  org_id: string; property_id: string; stay_id: string; room_id: string; subject_id: string;
  occupancy: number; valid_from_ms: string; valid_until_ms: string; checked_at_ms: string;
};

const denied = Object.freeze({ kind: 'denied' } as const);
const unavailable = { kind: 'unavailable' } as const;
const digest = (value: string) => createHash('sha256').update(value).digest();

/** Only the trusted server receives the new handle. Deliver it as a protected
 * cookie, never as a field in the guest response. One statement, no replay. */
export async function activateGuest(issuer: Pool, property: Property, raw: unknown) {
  const input = readActivation(raw);
  if (!input) return denied;
  const { organizationId, propertyId } = property;
  const handle = randomBytes(32).toString('base64url');
  try {
    const { rows } = await issuer.query<{ expires: string | null }>(
      'SELECT jiwar.activate_guest($1,$2,$3,$4,$5,$6) AS expires',
      [organizationId, propertyId, input.locator, digest(input.proof), digest(handle), randomBytes(32)]);
    const expires = rows[0]?.expires;
    return expires ? { kind: 'activated', handle, expiresAt: Number(expires) } as const : denied;
  } catch (error) {
    // A lost response may follow a committed activation. Reconcile at the desk,
    // not by issuing a second session from the same proof.
    if (error instanceof DatabaseError && error.code && !/^(08|57|40003)/.test(error.code)) return unavailable;
    return { kind: 'unknown' } as const;
  }
}

/** Must run on the protected operation's own open transaction. Check the
 * scope against the selected business resource; never accept it from a form. */
export async function lockGuestAccess(client: PoolClient, handle: string): Promise<GuestAccess | null> {
  if (!opaque(handle)) return null;
  const { rows } = await client.query<AccessRow>('SELECT * FROM jiwar.lock_guest_access($1)', [digest(handle)]);
  const row = rows[0];
  if (!row) return null;
  return {
    scope: { organizationId: row.org_id, propertyId: row.property_id, stayId: row.stay_id, subjectId: row.subject_id },
    roomId: row.room_id, occupancy: row.occupancy, validFrom: Number(row.valid_from_ms),
    validUntil: Number(row.valid_until_ms), now: Number(row.checked_at_ms)
  };
}

/** No mutation, external effects, or content release in the lock phase. Work
 * may be retried by the caller's transaction on a known rollback only. */
export async function withGuestAccess<R, T>(
  runtime: Pool, handle: string, property: Property,
  lock: (client: PoolClient, access: GuestAccess) => Promise<R>,
  apply: (client: PoolClient, access: GuestAccess, resource: R) => Promise<T>
) {
  const { organizationId, propertyId } = property;
  try {
    return await withRuntimeTransaction(runtime, async client => {
      const first = await lockGuestAccess(client, handle);
      if (!first || first.scope.organizationId !== organizationId || first.scope.propertyId !== propertyId) throw denied;
      const { subjectId, stayId } = first.scope;
      await client.query(`
        SELECT set_config('jiwar.org_id',$1,true),set_config('jiwar.property_id',$2,true),
          set_config('jiwar.stay_id',$3,true),set_config('jiwar.subject_id',$4,true),
          set_config('jiwar.department_id','',true),set_config('jiwar.target_id','',true)`,
        [organizationId, propertyId, stayId, subjectId]);
      const resource = await lock(client, first);
      const current = await lockGuestAccess(client, handle);
      if (!current || current.scope.organizationId !== organizationId || current.scope.propertyId !== propertyId ||
          current.scope.subjectId !== subjectId || current.scope.stayId !== stayId ||
          current.roomId !== first.roomId || current.occupancy !== first.occupancy) throw denied;
      return { kind: 'granted', value: await apply(client, current, resource) } as const;
    });
  } catch (error) {
    if (error === denied) return denied;
    throw error;
  }
}

export async function inspectGuestAccess(runtime: Pool, handle: string, property: Property): Promise<SessionViewV1> {
  try {
    const result = await withGuestAccess(runtime, handle, property, async () => null, async (_, access) => access.validUntil);
    return result.kind === 'granted'
      ? { version: 1, kind: 'active', audience: 'guest', expiresAt: result.value }
      : { version: 1, kind: 'signed_out' };
  } catch { return { version: 1, kind: 'unavailable' }; }
}
