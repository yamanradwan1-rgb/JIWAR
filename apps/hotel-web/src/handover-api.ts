import type {
  GuestAttemptResultV1, GuestAttemptV1, GuestProofIssueV1, GuestProofResultV1,
} from '../../../packages/contracts/src/guest-access.ts';
import { integer, shape, type createOfficeApi } from './office-api.ts';

export type DeskTransport = ReturnType<typeof createOfficeApi>['handover'];

export function attemptReference(raw: string) {
  const value = raw.trim();
  return /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value) ? value : null;
}

function failure(kind: unknown) {
  if (kind === 'signed_out' || kind === 'step_up' || kind === 'denied'
    || kind === 'invalid' || kind === 'unavailable') return kind;
  return 'unknown';
}

/** No automatic replay. Only a complete, exact response can be shown at the desk. */
export async function issueOnce(send: DeskTransport['issue'], input: GuestProofIssueV1): Promise<GuestProofResultV1> {
  const { stayId, attemptId, expectedRevision } = input;
  let reply: unknown;
  try { reply = await send({ stayId, attemptId, expectedRevision }); }
  catch { return { kind: 'unknown' }; }
  if (shape(reply, 'kind', 'proof', 'expiresAt') && reply.kind === 'issued'
    && integer(reply.expiresAt, 1, 253402300799999) && typeof reply.proof === 'string'
    && /^[a-zA-Z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(reply.proof)) {
    return { kind: 'issued', proof: reply.proof, expiresAt: reply.expiresAt };
  }
  if (!shape(reply, 'kind')) return { kind: 'unknown' };
  return { kind: reply.kind === 'conflict' ? 'conflict' : failure(reply.kind) };
}

/** Looking up an attempt never retrieves a code, a person, or current guest permissions. */
export async function checkHandover(
  transport: Pick<DeskTransport, 'status' | 'withdraw'>, action: 'status' | 'withdraw', { stayId, attemptId }: GuestAttemptV1,
): Promise<GuestAttemptResultV1['kind']> {
  let reply: unknown;
  try { reply = await transport[action]({ stayId, attemptId }); }
  catch { return 'unknown'; }
  if (!shape(reply, 'kind')) return 'unknown';
  const { kind } = reply;
  if (kind === 'withdrawn') return kind;
  if (action === 'status' && (kind === 'pending' || kind === 'used' || kind === 'invalidated')) return kind;
  return failure(kind);
}
