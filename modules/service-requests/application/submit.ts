import type { SubmissionResultV1, SubmitServiceRequestV1 } from '../../../packages/contracts/src/service-request.ts';
import { decideSubmission } from '../domain/submission.ts';
import type { AuthorizedSubmissionFacts, GuestScope, SubmissionIntent, SubmissionSnapshot } from '../domain/submission.ts';

export interface ServiceRequestTransaction {
  readonly facts: AuthorizedSubmissionFacts;
  insert(snapshot: SubmissionSnapshot): Promise<string>;
  bindRetry(reference: string): Promise<void>;
}

/**
 * Server port, never a browser capability. Scope is resolved from authentication.
 * Read current grant, owned draft and routing under the same transaction that
 * serializes both uniqueness keys. Insert includes history, audit and outbox.
 * Resolve only after commit; an uncertain commit must return unknown.
 */
export interface ServiceRequestStore {
  transact(
    scope: GuestScope, intent: SubmissionIntent,
    apply: (tx: ServiceRequestTransaction) => Promise<SubmissionResultV1>
  ): Promise<SubmissionResultV1>;
}

const fields: ReadonlySet<keyof SubmitServiceRequestV1> = new Set([
  'version', 'operationKey', 'draftId', 'draftRevision', 'serviceId', 'reviewRevision', 'quantity', 'note'
]);
const token = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(value);
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function parseSubmission(raw: unknown): SubmissionIntent | null {
  if (!raw || typeof raw !== 'object' || Object.getPrototypeOf(raw) !== Object.prototype ||
      Object.keys(raw).some(key => !fields.has(key as keyof SubmitServiceRequestV1))) return null;
  const { version, operationKey, draftId, draftRevision, serviceId, reviewRevision, quantity, note } =
    raw as Record<string, unknown>;
  if (version !== 1 || !token(operationKey) || !token(draftId) || !positive(draftRevision) ||
      !token(serviceId) || !token(reviewRevision) || !positive(quantity) ||
      (Object.hasOwn(raw, 'note') && typeof note !== 'string')) return null;
  // PostgreSQL text excludes NUL. A lone surrogate would change on UTF-8 encoding.
  if (typeof note === 'string' && (note.includes('\0') || /[\uD800-\uDFFF]/u.test(note))) return null;
  return {
    operationKey, draftId, draftRevision, serviceId: serviceId === 'extra-towels' ? 'towels' : serviceId,
    reviewRevision, quantity, ...(typeof note === 'string' ? { note } : {})
  };
}

export async function submitServiceRequest(
  store: ServiceRequestStore, caller: GuestScope, raw: unknown
): Promise<SubmissionResultV1> {
  const { organizationId, propertyId, stayId, subjectId } = caller;
  if (![organizationId, propertyId, stayId, subjectId].every(id => typeof id === 'string' && id.trim())) {
    return { kind: 'denied', reason: 'not_authorized' };
  }
  // A queued operation must not follow a later change of caller or draft.
  const scope = { organizationId, propertyId, stayId, subjectId };
  const intent = parseSubmission(raw);
  if (!intent) return { kind: 'denied', reason: 'invalid' };
  return store.transact(scope, intent, async tx => {
    const decision = decideSubmission(scope, intent, tx.facts);
    if (decision.kind === 'repeat') {
      const { reference, unitPriceMinor, totalMinor, currency } = decision.original;
      if (decision.bindKey) await tx.bindRetry(reference);
      return { kind: 'replayed', receipt: {
        reference, status: 'new', version: 1, quantity: intent.quantity, unitPriceMinor, totalMinor, currency
      } };
    }
    if (decision.kind !== 'record') return decision;
    const { quantity, unitPriceMinor, totalMinor, currency } = decision.snapshot;
    const reference = await tx.insert(decision.snapshot);
    return { kind: 'created', receipt: {
      reference, status: 'new', version: 1, quantity, unitPriceMinor, totalMinor, currency
    } };
  });
}
