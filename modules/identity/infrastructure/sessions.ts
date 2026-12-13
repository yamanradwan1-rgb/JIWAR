import { createHash, randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';
import type { Pool, PoolClient } from 'pg';
import { withRuntimeTransaction } from '../../../packages/database/src/scope.ts';

type Audience = 'guest' | 'staff';
type Assurance = 'single' | 'mfa';

export type StaffProof = Readonly<{
  issuer: string;
  subject: string;
  audience: 'staff';
  assurance: Assurance;
  verificationId: string;
  verifiedAt: number;
  expiresAt: number;
}>;

type SessionPrincipal = Readonly<{
  subjectId: string;
  kind: Audience;
  assurance: Assurance;
  verifiedAt: number;
  checkedAt: number;
  expiresAt: number;
}>;

type Authorization =
  | { kind: 'authorized'; principal: SessionPrincipal }
  | { kind: 'signed_out' | 'step_up' };

type SignIn =
  | { kind: 'issued'; handle: string; expiresAt: number }
  | { kind: 'signed_out' | 'unavailable' };

const signedOut = { version: 1, kind: 'signed_out' } as const;
const unavailable = { version: 1, kind: 'unavailable' } as const;
const sha = (value: string) => createHash('sha256').update(value).digest();
const binding = (issuer: string, id: string) => sha(JSON.stringify([issuer, id]));
const validHandle = (handle: string) => typeof handle === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(handle);
const opaque = (v: unknown) => typeof v === 'string' && v.length <= 512 && v.trim().length > 0 &&
  !v.includes('\0') && Buffer.from(v).toString() === v;

function proper(proof: unknown): proof is StaffProof {
  if (!proof || typeof proof !== 'object') return false;
  const p = proof as Partial<StaffProof>;
  return p.audience === 'staff' && (p.assurance === 'single' || p.assurance === 'mfa') &&
    opaque(p.issuer) && opaque(p.subject) && opaque(p.verificationId) &&
    Number.isSafeInteger(p.verifiedAt) && Number.isSafeInteger(p.expiresAt);
}

async function issue(client: PoolClient, proof: StaffProof): Promise<SignIn> {
  const role = await client.query(`
    SELECT 1 FROM pg_roles WHERE rolname=current_user AND current_user=session_user
      AND NOT rolsuper AND NOT rolbypassrls AND pg_has_role('jiwar_authenticator','USAGE')
      AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN
        ('jiwar_owner','jiwar_runtime','jiwar_projector') AND pg_has_role(oid,'MEMBER'))`);
  if (role.rowCount !== 1) return { kind: 'unavailable' };
  const handle = randomBytes(32).toString('base64url');
  const { rows } = await client.query<{ expires: string | null }>(
    'SELECT jiwar.issue_staff_session($1,$2,$3,$4,$5,$6) AS expires',
    [binding(proof.issuer,proof.subject), binding(proof.issuer,proof.verificationId), sha(handle),
      proof.assurance, proof.verifiedAt, proof.expiresAt]);
  const expires = rows[0]?.expires;
  return expires ? { kind: 'issued', handle, expiresAt: Number(expires) } : { kind: 'signed_out' };
}

/**
 * Server composition only. The trusted verifier owns issuer trust, challenge,
 * signature, audience and factor verification. Never use a posted object as proof.
 * Keep the issued handle out of JS, URLs, logs and public projections.
 */
export async function establishStaffSession(
  issuer: Pool, verify: () => Promise<unknown>
): Promise<SignIn> {
  try {
    const value = await verify(); // no external work under a database lock
    if (!value || typeof value !== 'object') return { kind: 'signed_out' };
    const proof = { ...value }; // detach primitive claims before waiting for a pooled client
    if (!proper(proof)) return { kind: 'signed_out' };
    const client = await issuer.connect();
    try { return await issue(client, proof); }
    finally { client.release(); }
  } catch {
    return { kind: 'unavailable' };
  }
}

type SessionRow = {
  subject_id: string;
  assurance: Assurance;
  verified_at_ms: string;
  expires_at_ms: string;
  checked_at_ms: string;
};

/** Lock current session, subject and binding on the caller's action transaction.
 * Recheck after other waits. Neither this result nor a view confers property rights. */
export async function authorizeSession(
  client: PoolClient, handle: string, audience: Audience, sensitive = false
): Promise<Authorization> {
  if (!validHandle(handle) || (audience !== 'guest' && audience !== 'staff')) return { kind: 'signed_out' };
  const { rows } = await client.query<SessionRow>('SELECT * FROM jiwar.lock_session($1,$2)',[sha(handle),audience]);
  const row = rows[0];
  if (!row) return { kind: 'signed_out' };
  const verifiedAt = Number(row.verified_at_ms);
  const checkedAt = Number(row.checked_at_ms);
  if (sensitive && audience !== 'staff') return { kind: 'signed_out' };
  if (sensitive && (row.assurance !== 'mfa' || checkedAt - verifiedAt >= 300000)) {
    return { kind: 'step_up' };
  }
  return { kind: 'authorized', principal: {
    subjectId: row.subject_id, kind: audience, assurance: row.assurance,
    verifiedAt, checkedAt, expiresAt: Number(row.expires_at_ms)
  } };
}

/** Call after resolving scoped staff memberships. No enumeration or guest identities. */
export async function lockActiveStaff(client: PoolClient, ids: readonly string[]): Promise<boolean> {
  const unique = [...new Set(ids)];
  if (!unique.length || unique.length > 2 || unique.some(id => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))) {
    return false;
  }
  const { rows } = await client.query<{ ok: boolean }>('SELECT jiwar.active_staff($1) AS ok',[unique]);
  return rows[0]?.ok === true;
}

/** No identifier or grant information in the display response. */
export async function inspectSession(pool: Pool, handle: string, audience: Audience, sensitive = false) {
  try {
    const result = await withRuntimeTransaction(pool, client => authorizeSession(client, handle, audience, sensitive));
    if (result.kind !== 'authorized') return { version: 1, kind: result.kind } as const;
    return { version: 1, kind: 'active', audience, expiresAt: result.principal.expiresAt } as const;
  } catch { return unavailable; }
}

export async function endSession(pool: Pool, handle: string, audience: Audience) {
  if (!validHandle(handle)) return signedOut;
  try {
    await withRuntimeTransaction(pool, client =>
      client.query('SELECT jiwar.close_session($1,$2)', [sha(handle),audience]));
    return signedOut;
  } catch { return unavailable; }
}
