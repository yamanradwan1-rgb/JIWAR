import type { GuestAttemptResultV1, GuestProofResultV1 } from '../../../packages/contracts/src/guest-access.ts';
import { createHash, randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import { withStaffGrant } from '../../staff/index.ts';
import { lockStay, isCurrent } from '../../stays/index.ts';
import { proofState, readAttempt, readIssue } from '../domain/handover.ts';

type Property = Readonly<{ organizationId: string; propertyId: string }>;
type Attempt = NonNullable<ReturnType<typeof readAttempt>>;
type Check = Readonly<Attempt & Property & { expectedRevision: number; actorId: string }>;
type Status = {
  room_id: string; occupancy: number; locator_revision: number; issued_at_ms: string;
  proof_until_ms: string; used: boolean; withdrawn: boolean; session_until_ms: string | null;
};

const denied = { kind: 'denied' } as const;
const invalid = { kind: 'invalid' } as const;
const conflict = { kind: 'conflict' } as const;

function reception(property: Property) {
  return { organizationId: property.organizationId, propertyId: property.propertyId, departmentId: 'reception' };
}

async function selectAttempt(client: PoolClient, selected: Property, attempt: Attempt) {
  const stay = await lockStay(client, selected, attempt.stayId);
  if (!stay) return null;
  await client.query("SELECT set_config('jiwar.desk_attempt',$1,true)", [attempt.attemptId]);
  const { rows } = await client.query<Status>('SELECT * FROM jiwar.lock_guest_attempt($1,$2)',
    [attempt.stayId, attempt.attemptId]);
  return { stay, record: rows[0] };
}

function unavailable(error: unknown) {
  return error instanceof CommitUncertain ? { kind: 'unknown' } as const : { kind: 'unavailable' } as const;
}

/** Explicit verified handover only. The trusted desk supplies a local,
 * side-effect-free decision over the exact selected staff member and attempt.
 * No posted verification flag, contact details, provider call or role.
 * Never log, persist, place in a link, or redisplay a returned proof. */
export async function issueGuestProof(
  runtime: Pool, staffHandle: string, property: Property, raw: unknown,
  verifyHandover: (context: Check) => boolean
): Promise<GuestProofResultV1> {
  const request = readIssue(raw);
  if (!request) return invalid;
  const target = reception(property);
  try {
    const result = await withStaffGrant(runtime, staffHandle, target, { kind: 'manage_stays' },
      client => selectAttempt(client, target, request),
      async (client, { actor, now }, locked) => {
        if (!locked || !isCurrent(locked.stay, now)) return denied;
        const { stay, record } = locked;
        if (record || stay.revision !== request.expectedRevision) return conflict;
        const { organizationId, propertyId } = target;
        if (verifyHandover({ ...request, organizationId, propertyId, actorId: actor.subjectId }) !== true) return denied;
        const proof = randomBytes(32).toString('base64url');
        const expiresAt = Math.min(now + 300000, stay.endsAt);
        const inserted = await client.query(`
          INSERT INTO jiwar.guest_handovers(org_id,property_id,stay_id,attempt_id,room_id,
            stay_revision,occupancy,locator_revision,issued_at_ms,proof_until_ms,stay_until_ms,
            issued_by,issuer_revision,proof_hash)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT DO NOTHING`,
          [organizationId, propertyId, stay.stayId, request.attemptId, stay.roomId, stay.revision,
            stay.occupancy, stay.locatorRevision, now, expiresAt, stay.endsAt, actor.subjectId, actor.revision,
            createHash('sha256').update(proof).digest()]);
        return inserted.rowCount === 1 ? { kind: 'issued', proof, expiresAt } as const : conflict;
      });
    return result.kind === 'granted' ? result.value : result;
  } catch (error) { return unavailable(error); }
}

async function deskAttempt(
  runtime: Pool, staffHandle: string, property: Property, raw: unknown, withdraw: boolean
): Promise<GuestAttemptResultV1> {
  const attempt = readAttempt(raw);
  if (!attempt) return invalid;
  const target = reception(property);
  try {
    const result = await withStaffGrant(runtime, staffHandle, target, { kind: 'manage_stays' },
      client => selectAttempt(client, target, attempt),
      async (client, { actor, now }, locked) => {
        if (!locked?.record) return denied;
        const { stay, record } = locked;
        if (withdraw) {
          if (!record.withdrawn) {
            const updated = await client.query(`
              UPDATE jiwar.guest_handovers SET withdrawn_at_ms=$1,withdrawn_by=$2,withdrawal_revision=$3
              WHERE org_id=$4 AND property_id=$5 AND stay_id=$6 AND attempt_id=$7 AND withdrawn_at_ms IS NULL`,
              [now, actor.subjectId, actor.revision, actor.organizationId, actor.propertyId, stay.stayId, attempt.attemptId]);
            if (updated.rowCount !== 1) throw new Error('No withdrawal recorded');
          }
          return { kind: 'withdrawn' } as const;
        }
        if (!record.withdrawn && record.used && (!record.session_until_ms || now >= Number(record.session_until_ms))) {
          return { kind: 'invalidated' } as const;
        }
        return { kind: proofState({
          roomId: record.room_id, occupancy: record.occupancy, locatorRevision: record.locator_revision,
          issuedAt: Number(record.issued_at_ms), expiresAt: Number(record.proof_until_ms),
          used: record.used, withdrawn: record.withdrawn
        }, isCurrent(stay, now) ? stay : null, now) } as const;
      });
    return result.kind === 'granted' ? result.value : result;
  } catch (error) { return unavailable(error); }
}

export function inspectGuestProof(runtime: Pool, staffHandle: string, property: Property, raw: unknown) {
  return deskAttempt(runtime, staffHandle, property, raw, false);
}

export function withdrawGuestProof(runtime: Pool, staffHandle: string, property: Property, raw: unknown) {
  return deskAttempt(runtime, staffHandle, property, raw, true);
}
