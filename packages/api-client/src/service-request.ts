import type {
  SubmissionResultV1, SubmitServiceRequestV1, ServiceRequestReceiptV1
} from '../../contracts/src/service-request.ts';

type Transport = (body: SubmitServiceRequestV1) => Promise<unknown>;

const plain = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && Object.getPrototypeOf(raw) === Object.prototype;
const exact = (record: Record<string, unknown>, keys: string[]) =>
  keys.length === Object.keys(record).length && keys.every(key => Object.hasOwn(record, key));
const minor = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function original(raw: unknown, quantity: number): ServiceRequestReceiptV1 | undefined {
  if (!plain(raw) || !exact(raw, [
    'reference', 'version', 'status', 'quantity', 'unitPriceMinor', 'totalMinor', 'currency'
  ])) return;
  const { reference, version, status, unitPriceMinor, totalMinor, currency } = raw;
  if (version !== 1 || status !== 'new' || raw.quantity !== quantity ||
      typeof reference !== 'string' || !reference || reference !== reference.trim() ||
      typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) ||
      !minor(unitPriceMinor) || !minor(totalMinor) || unitPriceMinor * quantity !== totalMinor) return;
  return { reference, version, status, quantity, unitPriceMinor, totalMinor, currency };
}

function result(raw: unknown, quantity: number): SubmissionResultV1 {
  if (!plain(raw)) return { kind: 'unknown' };
  const { kind } = raw;
  if ((kind === 'created' || kind === 'replayed') && exact(raw, ['kind', 'receipt'])) {
    const receipt = original(raw.receipt, quantity);
    if (receipt) return { kind, receipt };
  }
  if (kind === 'denied' && exact(raw, ['kind', 'reason'])) {
    const { reason } = raw;
    if (reason === 'invalid' || reason === 'unavailable' || reason === 'not_authorized') {
      return { kind, reason };
    }
  }
  if ((kind === 'conflict' || kind === 'review_required') && exact(raw, ['kind'])) return { kind };
  return { kind: 'unknown' };
}

/**
 * Bind to one reviewed revision and session-scoped transport. Only a caller's
 * explicit action sends. An unknown outcome can be retried with the same body;
 * no receipt is cached and a replay is not evidence of current staff status.
 */
export function prepareServiceRequest(
  input: SubmitServiceRequestV1, send: Transport
): () => Promise<SubmissionResultV1> {
  if (typeof send !== 'function') throw new TypeError('A service request transport is required');
  const { version, operationKey, draftId, draftRevision, serviceId, reviewRevision, quantity, note } = input;
  const ids = [operationKey, draftId, serviceId, reviewRevision];
  if (version !== 1 || !ids.every(id => typeof id === 'string' && id.trim()) ||
      !Number.isSafeInteger(draftRevision) || draftRevision < 1 ||
      !Number.isSafeInteger(quantity) || quantity < 1 ||
      (note !== undefined && typeof note !== 'string')) {
    throw new TypeError('Invalid service request intent');
  }
  const body = Object.freeze({
    version, operationKey, draftId, draftRevision, serviceId, reviewRevision, quantity,
    ...(note === undefined ? {} : { note })
  });
  let pending: Promise<SubmissionResultV1> | undefined;
  return () => {
    pending ??= Promise.resolve().then(() => send(body))
      .then(response => result(response, quantity))
      .catch((): SubmissionResultV1 => ({ kind: 'unknown' }))
      .finally(() => { pending = undefined; });
    return pending;
  };
}
