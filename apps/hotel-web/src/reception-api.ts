import type {
  ReceptionChangeV1, ReceptionCommandV1, ReceptionViewV1, RoomV1, StayV1,
} from '../../../packages/contracts/src/stays.ts';
import { integer, normalizeDigits, shape, type createOfficeApi } from './office-api.ts';

export type ReceptionTransport = ReturnType<typeof createOfficeApi>['reception'];

export function roomLabel(input: string) {
  const value = normalizeDigits(input.trim());
  return value.length <= 16 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value) ? value.toUpperCase() : null;
}

export function parseUtcMinute(input: string) {
  const iso = normalizeDigits(input);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) return null;
  const ms = Date.parse(iso + ':00.000Z');
  return timestamp(ms) && new Date(ms).toISOString().slice(0, 16) === iso ? ms : null;
}

// Advisory controls only. The server checks the session, interval and revisions at write time.
export function allowedChanges(room: RoomV1, now: number): ReceptionChangeV1['kind'][] {
  const stay = room.stay;
  if (!stay) return ['arrive', 'rotate'];
  if (stay.state === 'closed') return ['rotate'];
  if (now < stay.startsAt || now >= stay.endsAt) return ['close', 'rotate'];
  return stay.state === 'scheduled' ? ['check_in', 'close', 'rotate'] : ['extend', 'transfer', 'close', 'rotate'];
}

function identifier(value: unknown) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

function timestamp(value: unknown): value is number {
  return integer(value, 1, 253402300799999);
}

function visibleStay(value: unknown): value is StayV1 {
  return shape(value, 'stayId', 'revision', 'state', 'startsAt', 'endsAt')
    && identifier(value.stayId) && integer(value.revision, 1)
    && (value.state === 'scheduled' || value.state === 'active' || value.state === 'closed')
    && timestamp(value.startsAt) && timestamp(value.endsAt) && value.startsAt < value.endsAt;
}

function matchingRoom(value: unknown, label: string): value is RoomV1 {
  return shape(value, 'roomId', 'label', 'revision', 'locator', 'stay')
    && identifier(value.roomId) && identifier(value.locator) && integer(value.revision, 1)
    && value.label === label && roomLabel(label) === label && (value.stay === null || visibleStay(value.stay));
}

/** A missing acknowledgement never confirms an edit and never triggers an automatic resubmission. */
export async function readReception(
  send: ReceptionTransport, command: ReceptionCommandV1,
): Promise<ReceptionViewV1> {
  const input = { ...command };
  const failure = input.kind === 'read' ? { kind: 'unavailable' } as const : { kind: 'unknown' } as const;
  let value: unknown;
  try { value = await send(input); }
  catch { return failure; }
  if (shape(value, 'kind')) {
    const kind = value.kind;
    if (kind === 'signed_out' || kind === 'step_up' || kind === 'denied' || kind === 'unavailable' || kind === 'invalid') {
      return { kind };
    }
    if (input.kind === 'read' && kind === 'missing') return { kind };
    if (input.kind !== 'read' && kind === 'conflict') return { kind };
  }
  if (input.kind === 'read') {
    if (shape(value, 'kind', 'room', 'now') && value.kind === 'room'
      && matchingRoom(value.room, input.label) && timestamp(value.now)) {
      return { kind: 'room', room: value.room, now: value.now };
    }
  } else if (shape(value, 'kind', 'revision') && (value.kind === 'changed' || value.kind === 'replayed')
    && integer(value.revision, 1) && value.revision === (input.kind === 'register' ? 1 : input.expectedRevision + 1)) {
    return { kind: value.kind, revision: value.revision };
  }
  return failure;
}
