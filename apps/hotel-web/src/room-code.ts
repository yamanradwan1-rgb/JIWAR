import type { RoomCardRequestV1, RoomCardViewV1 } from '../../../packages/contracts/src/room-card.ts';
import { shape, type createOfficeApi } from './office-api.ts';

export type RoomCodeTransport = ReturnType<typeof createOfficeApi>['roomCode'];

function matrix(rows: unknown): rows is string[] {
  if (!Array.isArray(rows)) return false;
  const size = rows.length;
  // QR versions 1–40 include four blank modules per edge in this contract.
  if (size < 29 || size > 185 || (size - 29) % 4) return false;
  for (let y = 0; y < size; y++) {
    const row: unknown = rows[y];
    if (typeof row !== 'string' || row.length !== size || /[^01]/.test(row)
      || !row.startsWith('0000') || !row.endsWith('0000')
      || ((y < 4 || y >= size - 4) && row.includes('1'))) return false;
  }
  const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'];
  return finder.every((line, i) => rows[4 + i].slice(4, 11) === line
    && rows[4 + i].slice(-11, -4) === line && rows[size - 11 + i].slice(4, 11) === line);
}

/** The hotel renders the code. A print request uses another read, never cached pixels. */
export async function readRoomCard(
  send: RoomCodeTransport, { label, revision, locator }: RoomCardRequestV1, origin: string,
): Promise<RoomCardViewV1> {
  let value: unknown;
  try { value = await send({ label, revision, locator }); }
  catch { return { kind: 'unavailable' }; }
  if (shape(value, 'kind')) {
    const { kind } = value;
    if (kind === 'denied' || kind === 'step_up' || kind === 'signed_out'
      || kind === 'missing' || kind === 'conflict' || kind === 'invalid') return { kind };
  }
  if (shape(value, 'kind', 'href', 'rows') && value.kind === 'card'
    && value.href === origin + '/guest/room/' + locator && matrix(value.rows)) {
    return { kind: 'card', href: value.href, rows: value.rows };
  }
  return { kind: 'unavailable' };
}
