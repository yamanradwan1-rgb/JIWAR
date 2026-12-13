import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ReceptionChangeV1, ReceptionCommandV1, RoomV1, StayV1 } from '../../packages/contracts/src/stays.ts';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import {
  allowedChanges, parseUtcMinute, readReception, roomLabel,
} from '../../apps/hotel-web/src/reception-api.ts';

const now = Date.UTC(2028, 1, 28, 21, 59);
const operationId = '00000000-0000-4000-8000-000000000001';
const stay = {
  stayId: '00000000-0000-4000-8000-000000000002', revision: 3, state: 'active',
  startsAt: now, endsAt: now + 3600_000,
} as const satisfies StayV1;
const room = {
  roomId: '00000000-0000-4000-8000-000000000003', revision: 8, label: 'A-017',
  locator: '00000000-0000-4000-8000-000000000004', stay,
} as const satisfies RoomV1;
const read = { kind: 'read', label: room.label } as const;
const found = { kind: 'room', room, now };
const close = {
  kind: 'close', operationId, roomId: room.roomId, expectedRevision: room.revision,
  stayId: stay.stayId, expectedStayRevision: stay.revision,
} as const satisfies ReceptionChangeV1;
const canned = (view: unknown, command: ReceptionCommandV1 = read) => readReception(async () => view, command);

test('room lookup normalizes Arabic digits and ASCII case without dropping padding or accepting misleading labels', () => {
  assert.equal(roomLabel(' a-٠١۷ '), 'A-017');
  assert.equal(roomLabel('۰'), '0');
  assert.equal(roomLabel('b-12345678901234'), 'B-12345678901234');
  for (const input of [' ', 'A 1', 'A--1', '-a1', '2-', 'ß', '٠/٢', 'a-123456789012345', 'A\u200e2', 'Ａ２']) {
    assert.equal(roomLabel(input), null);
  }
});

test('calendar entry is UTC, not local time, and rejects calendar rollovers and offsets', () => {
  assert.equal(parseUtcMinute('2028-02-28T21:59'), now);
  assert.equal(parseUtcMinute('٢٠٢٨-٠٢-٢٩T۰۰:۰۱'), Date.UTC(2028, 1, 29, 0, 1));
  for (const value of ['2027-02-29T05:00', '2028-02-30T23:59', '2028-00-31T01:30', '2028-04-31T12:00',
    '2028-02-29T24:00', '2028-02-29T01:60', '2028-02-29T01:59+03:00', '2028-02-29T00:00Z', '']) {
    assert.equal(parseUtcMinute(value), null);
  }
});

test('only genuinely empty rooms are available; the half-open server window gates actions', () => {
  const scheduled: RoomV1 = { ...room, stay: { ...stay, state: 'scheduled' } };
  assert.deepEqual(allowedChanges({ ...room, stay: null }, now), ['arrive', 'rotate']);
  assert.deepEqual(allowedChanges(scheduled, now - 1), ['close', 'rotate']);
  assert.deepEqual(allowedChanges(scheduled, now), ['check_in', 'close', 'rotate']);
  assert.deepEqual(allowedChanges(room, stay.endsAt - 1), ['extend', 'transfer', 'close', 'rotate']);
  assert.deepEqual(allowedChanges(room, stay.endsAt), ['close', 'rotate']);
  assert.deepEqual(allowedChanges(scheduled, stay.endsAt), ['close', 'rotate']);
});

test('desk reads accept only the matching room and exact projections, never actor or proof fields', async () => {
  for (const view of [found, { ...found, room: { ...room, stay: null } }, { kind: 'missing' }, { kind: 'invalid' }]) {
    assert.deepEqual(await canned(view), view);
  }
  for (const value of [null, { kind: 'changed', revision: 2 }, { ...found, now: -1 }, { ...found, now: 0 }, { ...found, actor: 'unexpected' },
    ...[{ label: 'A-018' }, { label: 'a-017' }, { revision: 0 }, { roomId: 'none' }, { locator: '/another/path' },
      { locator: 'a0000000-0000-4000-8000-00000000000A' }, { proof: 'unexpected' },
      { stay: { ...stay, stayId: 'none' } }, { stay: { ...stay, state: 'unknown' } },
      { stay: { ...stay, revision: 2.2 } }, { stay: { ...stay, name: 'unexpected' } },
      { stay: { ...stay, endsAt: now } }].map(change => ({ ...found, room: { ...room, ...change } })),
  ]) assert.deepEqual(await canned(value), { kind: 'unavailable' });
});

test('only a matching source-room receipt confirms a mutation; replay cannot confirm a different version', async () => {
  const register = { kind: 'register', operationId, label: room.label } as const;
  for (const kind of ['changed', 'replayed']) {
    const reply = { kind, revision: 9 };
    assert.deepEqual(await canned(reply, close), reply);
    assert.deepEqual(await canned({ kind, revision: 1 }, register), { kind, revision: 1 });
    assert.deepEqual(await canned(reply, register), { kind: 'unknown' });
  }
  for (const response of [null, found, { kind: 'missing' }, { kind: 'changed', revision: 8 },
    { kind: 'changed', revision: 9, subject: 'unexpected' }, { kind: 'replayed', revision: 4 }]) {
    assert.deepEqual(await canned(response, close), { kind: 'unknown' });
  }
  for (const kind of ['conflict', 'invalid', 'unavailable', 'unknown', 'step_up', 'denied', 'signed_out']) {
    assert.deepEqual(await canned({ kind }, close), { kind });
  }
});

test('a staff command uses a single same-origin POST and only explicit transport results', async () => {
  const calls: ReceptionCommandV1[] = [];
  const api = createOfficeApi(async (url, options) => {
    assert.equal(url, '/api/v1/staff/reception');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.referrerPolicy, 'no-referrer');
    calls.push(JSON.parse(String(options.body)));
    return calls.length === 1 ? Response.json(found) : Response.json({ kind: 'changed', revision: 9 }, { status: 503 });
  });
  assert.deepEqual(await readReception(api.reception, read), found);
  assert.deepEqual(await readReception(api.reception, close), { kind: 'unknown' });
  assert.deepEqual(calls, [read, close]);
  const offline = async () => { throw new Error('unavailable'); };
  assert.deepEqual(await readReception(offline, close), { kind: 'unknown' });
  assert.deepEqual(await readReception(offline, read), { kind: 'unavailable' });
});
