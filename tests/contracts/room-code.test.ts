import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encode } from 'uqr';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import { readRoomCard } from '../../apps/hotel-web/src/room-code.ts';

const origin = 'https://example.invalid';
const input = { label: 'A-017', locator: 'a0000000-0000-4000-8000-00000000000a', revision: 3 };
const href = origin + '/guest/room/' + input.locator;
const rows = encode(href, { ecc: 'Q', border: 4 }).data.map(row => row.map(cell => cell ? '1' : '0').join(''));
const card = { kind: 'card', href, rows };
const check = (reply: unknown) => readRoomCard(async () => reply, input, origin);

test('the card request uses only the current room reference on a single same-origin read', async () => {
  let calls = 0;
  const api = createOfficeApi(async (url, options) => {
    calls++;
    assert.equal(url, '/api/v1/staff/room-code');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(String(options.body)), input);
    return Response.json(card);
  });
  const snapshot = { ...input, roomId: 'not-needed', stay: { state: 'active' } };
  assert.deepEqual(await readRoomCard(api.roomCode, snapshot, origin), card);
  assert.equal(calls, 1);
});

test('card projectors require a matching locator, square binary matrix, blank border and finder marks', async () => {
  const bad = { kind: 'unavailable' };
  const mark = rows.map((row, i) => i === 4 ? '00000' + row.slice(5) : row);
  for (const payload of [
    null, 'card', [], { ...card, version: 1 }, { ...card, href: href + '?unused' },
    { ...card, href: origin + '/guest/room/a0000000-0000-4000-8000-00000000000b' },
    { ...card, href: href.replace('example.invalid', 'other.invalid') },
    ...[[], [{}], [rows[0], ...rows], rows.slice(0, -1), rows.map(r => r.slice(1)), mark,
      rows.map(r => '1' + r.slice(1)), rows.map(r => r.slice(0, -1) + 'X'),
      rows.map(r => '0'.repeat(r.length)), new Array(189).fill('0'.repeat(189)),
    ].map(value => ({ ...card, rows: value })),
  ]) assert.deepEqual(await check(payload), bad);
});

test('specific refusals survive and a lost reply is not silently retried', async () => {
  for (const kind of ['invalid', 'missing', 'conflict', 'denied', 'signed_out', 'step_up', 'unavailable']) {
    assert.deepEqual(await check({ kind }), { kind });
    assert.deepEqual(await check({ kind, extra: 1 }), { kind: 'unavailable' });
  }
  let calls = 0;
  assert.deepEqual(await readRoomCard(async () => { calls++; throw Error('offline'); }, input, origin),
    { kind: 'unavailable' });
  assert.equal(calls, 1);
});
