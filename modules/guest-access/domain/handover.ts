import type { GuestActivationV1, GuestAttemptV1, GuestProofIssueV1 } from '../../../packages/contracts/src/guest-access.ts';

type Place = Readonly<{ roomId: string; locatorRevision: number; occupancy: number }>;
type Proof = Place & Readonly<{ issuedAt: number; expiresAt: number; used: boolean; withdrawn: boolean }>;

function snapshot(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return null;
  const copy: Record<string, unknown> = { ...value };
  return Reflect.ownKeys(copy).length === keys.length && keys.every(key => Object.hasOwn(copy, key)) ? copy : null;
}

function uuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
}

export function opaque(value: unknown): value is string {
  // Unpadded base64url encoding of 32 random bytes, including canonical final bits.
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value);
}

export function readIssue(raw: unknown): GuestProofIssueV1 | null {
  const record = snapshot(raw, ['stayId', 'expectedRevision', 'attemptId']);
  if (!record) return null;
  const { stayId, expectedRevision, attemptId } = record;
  if (!uuid(stayId) || !uuid(attemptId) || typeof expectedRevision !== 'number' ||
      !Number.isInteger(expectedRevision) || expectedRevision <= 0 || expectedRevision > 2147483647) return null;
  return { stayId, expectedRevision, attemptId };
}

export function readAttempt(raw: unknown): GuestAttemptV1 | null {
  const record = snapshot(raw, ['stayId', 'attemptId']);
  if (!record || !uuid(record.stayId) || !uuid(record.attemptId)) return null;
  return { stayId: record.stayId, attemptId: record.attemptId };
}

export function readActivation(raw: unknown): GuestActivationV1 | null {
  const record = snapshot(raw, ['locator', 'proof']);
  if (!record || !uuid(record.locator) || !opaque(record.proof)) return null;
  return { locator: record.locator, proof: record.proof };
}

/** Only for the reception view. Used is historical, not a claim of current access.
 * A completed handover survives a new room sign, never a change of occupancy. */
export function proofState(proof: Proof, current: Place | null, now: number) {
  if (proof.withdrawn) return 'withdrawn';
  if (!current || proof.roomId !== current.roomId || proof.occupancy !== current.occupancy ||
      !Number.isSafeInteger(now) || now < proof.issuedAt) return 'invalidated';
  if (proof.used) return 'used';
  return proof.locatorRevision === current.locatorRevision && now < proof.expiresAt ? 'pending' : 'invalidated';
}
