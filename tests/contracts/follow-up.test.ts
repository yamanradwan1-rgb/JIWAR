import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { parseFollowUp, displayWindow } from '../../modules/notifications/domain/follow-up.ts';

test('staff follow-up accepts only an explicit list or a single receipt identity', () => {
  const alertId = randomUUID(), operationId = randomUUID();
  assert.deepEqual(parseFollowUp({ kind: 'list' }), { kind: 'list' });
  for (const kind of ['acknowledge', 'receipt']) {
    const request = { kind, alertId, operationId };
    const parsed = parseFollowUp(request);
    assert.deepEqual(parsed, request);
    assert.notEqual(parsed, request);
    for (const key of ['alertId', 'operationId']) {
      for (const value of [null, 7, 'x', ' ', '00000000-0000-0000-0000-000000000000',
        'aaaaaaaa-bbbb-4ccc-Cddd-eeeeeeeeeeee', operationId + ' ']) {
        assert.equal(parseFollowUp({ ...request, [key]: value }), null);
      }
    }
    for (const key of ['subject', 'departmentId', 'reference', 'role', 'at', 'status', Symbol()]) {
      assert.equal(parseFollowUp({ ...request, [key]: 1 }), null);
    }
  }
  for (const bad of [null, 5, 'list', [], {}, Object.create(null), { kind: 'list', cursor: null },
    { kind: 'approve', alertId, operationId }, { kind: 'receipt', operationId }]) {
    assert.equal(parseFollowUp(bad), null);
  }
});

test('a display lease expires at the earliest authority, occupancy or policy boundary', () => {
  assert.equal(displayWindow(100, 90000, []), 30100);
  assert.equal(displayWindow(100, 300, [400, 299]), 299);
  assert.equal(displayWindow(100, 300, [301]), 300);
  for (const bad of [0, 99, 100, NaN, Infinity, 100.1]) {
    assert.equal(displayWindow(100, 300, [bad]), null);
    assert.equal(displayWindow(100, bad, []), null);
  }
});
