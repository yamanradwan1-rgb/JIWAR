import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readHistory, readQueue } from '../../apps/hotel-web/src/queue-api.ts';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import type { StaffHistoryStepV1 } from '../../packages/contracts/src/service-activity.ts';

const reference = 'bc556dfc-46ef-4aa5-9033-eead8bf7c5fc';
const assignedTo = 'f1aead3a-5a9c-4368-a39a-abc7a99bf91c';
const initial = { reference, version: 1, createdAt: 100, asOf: 100, status: 'new' } as const;
const base = { ...initial, kind: 'task', room: '101', note: 'Not for the timeline', quantity: 2,
  title: { en: 'Towels', ar: 'مناشف' }, assignedTo, assignedToMe: false, assignmentCurrent: true };
const { asOf, ...task } = base;

function timeline() {
  const steps: StaffHistoryStepV1[] = [
    { version: 1, actor: 'guest', at: 100, department: 'housekeeping', action: 'submitted', status: 'new' },
    { version: 2, actor: 'staff', at: 110, department: 'housekeeping', action: 'assign', status: 'new' },
    { version: 3, actor: 'staff', at: 110, department: 'housekeeping', action: 'accept', status: 'accepted' },
    { version: 4, actor: 'staff', at: 111, department: 'housekeeping', action: 'assign', status: 'accepted' },
    { version: 5, actor: 'staff', at: 114, department: 'housekeeping', action: 'start', status: 'in_progress' },
    { version: 6, actor: 'staff', at: 122, department: 'housekeeping', action: 'complete', status: 'completed' },
  ];
  const item = { ...task, version: 6, firstAcceptedAt: 110, status: 'completed', history: { steps, version: 6, earlier: false } };
  return { kind: 'queue', asOf: asOf + 30, items: [item] as [typeof item], more: false, operations: ['assign'] };
}

test('staff history is an explicit reference-only queue read; no ordinary list or identity detail', async () => {
  const response = timeline();
  const office = createOfficeApi(async (path, init) => {
    assert.equal(path, '/api/v1/staff/queue');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), { reference, includeHistory: true });
    return Response.json(response);
  });
  const result = readHistory(await office.work.queue({ reference, includeHistory: true }), initial);
  assert.ok(result.kind === 'history');
  assert.deepEqual(result.history, response.items[0].history);
  assert.deepEqual(Object.keys(result).sort(), ['asOf', 'createdAt', 'history', 'kind', 'reference', 'status', 'version']);
  assert.equal(readQueue(response, { reference }).kind, 'unavailable');
  for (const kind of ['denied', 'step_up', 'signed_out', 'invalid', 'unavailable']) {
    assert.deepEqual(readHistory({ kind }, initial), { kind });
  }
  const redacted = { kind: 'review_required', reference, version: 6, createdAt: 100, status: 'completed' };
  for (const items of [[], [redacted], [response.items[0], redacted], [{ ...redacted, history: response.items[0].history }]]) {
    assert.deepEqual(readHistory({ ...response, items }, initial), { kind: 'unavailable' });
  }
});

test('an explicit 64-version tail starts mid-assignment; no synthesized guest or acceptance', () => {
  const page = timeline();
  const row = page.items[0];
  const steps: StaffHistoryStepV1[] = Array.from({ length: 64 }, (_, i) => ({
    version: 5 + i, actor: 'staff', at: 111, department: 'maintenance', action: 'assign', status: 'accepted',
  }));
  row.history = { steps, version: 68, earlier: true };
  row.version = 68;
  row.status = 'accepted';
  const tail = readHistory(page, initial);
  assert.ok(tail.kind === 'history' && tail.history.earlier);
  assert.deepEqual(tail.history.steps.map(s => s.version), Array.from({ length: 64 }, (_, i) => i + 5));
  row.history.earlier = false;
  assert.deepEqual(readHistory(page, initial), { kind: 'unavailable' });
  row.history.earlier = true;
  steps.shift();
  assert.deepEqual(readHistory(page, initial), { kind: 'unavailable' });
});

test('discard mixed, incomplete, stale or overly broad chronological responses', () => {
  const previous = readHistory(timeline(), initial);
  assert.ok(previous.kind === 'history');
  const wrong = { kind: 'unavailable' };
  for (const extra of [{ version: 7 }, { createdAt: 99 }, { status: 'in_progress' as const },
    { reference: assignedTo }, { asOf: 131 }]) {
    assert.deepEqual(readHistory(timeline(), { ...previous, ...extra }), wrong);
  }
  for (const patch of [{ version: 3 }, { at: 105 }, { at: 140 }, { actor: 'guest' }, { department: 'reception' },
    { action: 'ack' }, { action: 'accept' }, { status: 'new' }, { note: 'private' }, { actorId: assignedTo }]) {
    const page = timeline();
    Object.assign(page.items[0].history.steps[3]!, patch);
    assert.deepEqual(readHistory(page, initial), wrong);
  }
  const revised = timeline();
  revised.items[0].history.steps[3] = { ...revised.items[0].history.steps[3]!, at: 112 };
  assert.deepEqual(readHistory(revised, previous), wrong);
  for (const patch of [{ history: null }, { version: 8 }, { status: 'in_progress' }, { firstAcceptedAt: 109 },
    { createdAt: 99 }, { debug: true }]) {
    const page = timeline();
    Object.assign(page.items[0], patch);
    assert.deepEqual(readHistory(page, initial), wrong);
  }
  const page = timeline();
  for (const patch of [{ more: true }, { asOf: 119 }, { operations: [] }, { extras: 1 }]) {
    assert.deepEqual(readHistory({ ...page, ...patch }, initial), wrong);
  }
});
