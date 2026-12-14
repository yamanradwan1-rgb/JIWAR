import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import { readFollowUp } from '../../apps/hotel-web/src/follow-up-api.ts';
import type { FollowUpQueryV1 } from '../../packages/contracts/src/follow-up.ts';

const alertId = '14ed1d9c-b7f6-4663-a911-ae36995de4cb';
const operationId = '106b0320-7889-43b8-9af1-58a792d04bb0';
const list = { kind: 'list' } as const;
const pending = { kind: 'acknowledge', alertId, operationId } as const;
const receipt = { ...pending, kind: 'receipt' } as const;

test('staff follow-up is opt-in, manual and sends only the agreed query on a protected POST', async () => {
  const seen: FollowUpQueryV1[] = [];
  const send = async (path: string, init: RequestInit) => {
    assert.equal(path, '/api/v1/staff/follow-up');
    assert.equal(init.method, 'POST');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.referrerPolicy, 'no-referrer');
    seen.push(JSON.parse(String(init.body)));
    return Response.json({ kind: 'denied' });
  };
  const wait = async () => 'wake' as const;
  assert.equal(createOfficeApi(send).followUp, undefined);
  assert.equal(createOfficeApi(send, wait).followUp, undefined);
  const { followUp, work } = createOfficeApi(send, undefined, true);
  assert.equal(work.notices, undefined);
  assert.ok(followUp);
  assert.equal(seen.length, 0);
  for (const query of [list, pending, receipt]) {
    const enriched = { ...query, property: 'not a grant', department: 'maintenance' };
    assert.deepEqual(await followUp(enriched), { kind: 'denied' });
  }
  assert.deepEqual(seen, [list, pending, receipt]);
});

const reference = 'edcd3755-f5b7-4323-983b-d457ce709262';
const alert = { alertId, reference, department: 'housekeeping', dueAt: 1, reason: 'acceptance_due' } as const;
const good = { kind: 'alerts', asOf: 5, validUntil: 30_005, more: false, items: [alert] } as const;
const acknowledged = { kind: 'acknowledged', alertId, recordedAt: 12 } as const;
const twenty = Array.from({ length: 20 }, (_, n) => ({ ...alert, alertId: n.toString(16).padStart(8, '0') + alertId.slice(8) }));

test('only the bounded, single-department, ordered list may expose references', () => {
  for (const items of [[], twenty, [{ ...alert, dueAt: good.asOf }]]) {
    const next = { ...good, items };
    assert.deepEqual(readFollowUp(next, list), next);
  }
  const many = { ...good, more: true, items: twenty };
  assert.deepEqual(readFollowUp(many, list), many);
  for (const department of ['housekeeping', 'maintenance', 'food-beverage', 'reception']) {
    for (const reason of ['acceptance_due', 'follow_up_due', 'intervention']) {
      const item = { ...alert, department, reason };
      const parsed = readFollowUp({ ...good, items: [item] }, list);
      assert.ok(parsed.kind === 'alerts');
      item.reason = 'invalid';
      assert.equal(parsed.items[0]?.reason, reason);
    }
  }
  const other = { ...alert, alertId: operationId };
  for (const items of [
    [null], [{ ...alert, privateNote: 'omitted' }], [{ ...alert, alertId: alertId.toUpperCase() }],
    [{ ...alert, reference: 'invalid' }], [{ ...alert, alertId: alertId.replace('-4', '-5') }],
    [{ ...alert, reason: 'auto_complete' }], [{ ...alert, department: 'office' }],
    [{ ...alert, dueAt: 0 }], [{ ...alert, dueAt: 1.5 }], [{ ...alert, dueAt: 6 }],
    [alert, alert], [alert, { ...alert, dueAt: 5 }], [alert, other],
    [{ ...other, dueAt: 3 }, alert], [{ ...other, department: 'reception' }, alert],
    [...twenty, alert],
  ]) assert.deepEqual(readFollowUp({ ...good, items }, list), { kind: 'unavailable' });
  for (const bad of [null, {}, acknowledged, { ...good, extra: true }, { ...good, items: {} },
    { ...good, more: true }, { ...good, more: 0 }, { ...good, validUntil: 5 },
    { ...good, validUntil: 30_006 }, { ...good, validUntil: 7.2 }, { ...good, asOf: 0 },
    { ...good, asOf: 253402300799999, validUntil: 253402300800000 },
  ]) assert.deepEqual(readFollowUp(bad, list), { kind: 'unavailable' });
});

test('lost or unbound answers are not confirmations; only a receipt can say not recorded', () => {
  for (const query of [pending, receipt]) {
    assert.deepEqual(readFollowUp(acknowledged, query), acknowledged);
    for (const response of [
      null, good, { ...acknowledged, alertId: operationId }, { ...acknowledged, recordedAt: 0 },
      { ...acknowledged, operationId }, { kind: 'unavailable' }, { kind: 'unknown' }, { kind: 'denied', actor: 'extra' },
    ]) assert.deepEqual(readFollowUp(response, query), { kind: 'unknown' });
  }
  for (const kind of ['signed_out', 'step_up', 'denied', 'disabled', 'invalid', 'stale']) {
    for (const query of [pending, receipt, list]) assert.deepEqual(readFollowUp({ kind }, query), { kind });
  }
  assert.deepEqual(readFollowUp({ kind: 'not_recorded' }, receipt), { kind: 'not_recorded' });
  assert.deepEqual(readFollowUp({ kind: 'not_recorded' }, pending), { kind: 'unknown' });
  assert.deepEqual(readFollowUp({ kind: 'not_recorded' }, list), { kind: 'unavailable' });
  assert.deepEqual(readFollowUp({ kind: 'unknown' }, list), { kind: 'unavailable' });
});

test('lost response or canceled read never triggers an implicit retry', async () => {
  let calls = 0;
  const { followUp } = createOfficeApi(async () => { calls++; throw new Error('unconfirmed'); }, undefined, true);
  assert.ok(followUp);
  assert.deepEqual(readFollowUp(await followUp(pending), pending), { kind: 'unknown' });
  assert.deepEqual(readFollowUp(await followUp(list, AbortSignal.abort()), list), { kind: 'unavailable' });
  assert.equal(calls, 1);
});
