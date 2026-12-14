import type { FollowUpQueryV1 } from '../../../packages/contracts/src/follow-up.ts';

function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
}

export function parseFollowUp(raw: unknown): FollowUpQueryV1 | null {
  if (!raw || typeof raw !== 'object' || Object.getPrototypeOf(raw) !== Object.prototype) return null;
  const fields = Reflect.ownKeys(raw);
  if (!fields.includes('kind') || !('kind' in raw)) return null;
  const kind = raw.kind;
  if (kind === 'list' && fields.length === 1) return { kind };
  if ((kind !== 'acknowledge' && kind !== 'receipt') || fields.length !== 3 ||
      !fields.includes('operationId') || !fields.includes('alertId') ||
      !('operationId' in raw) || !('alertId' in raw)) return null;
  const { alertId, operationId } = raw;
  return identifier(alertId) && identifier(operationId) ? { kind, alertId, operationId } : null;
}

/** Reading an inbox never grants more than 30 seconds on the screen. */
export function displayWindow(now: number, appointmentEnd: number, windows: readonly number[]): number | null {
  if (!Number.isSafeInteger(now) || now < 0) return null;
  let until = now + 30000;
  for (const end of [appointmentEnd, ...windows]) {
    if (!Number.isSafeInteger(end) || end <= now) return null;
    until = Math.min(until, end);
  }
  return until;
}
