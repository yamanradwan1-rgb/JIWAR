import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { QueueItemV1, StaffTaskV1 } from '../../packages/contracts/src/service-activity.ts';
import { createOfficeApi } from '../../apps/hotel-web/src/office-api.ts';
import {
  readQueue, readCandidates, availableActions, acknowledge, prepareChange, requestReference,
} from '../../apps/hotel-web/src/queue-api.ts';

const ref = '01234567-1234-4556-8901-123456789012';
const target = '12345678-1234-4556-8901-123456789012';
const task = {
  kind: 'task', reference: ref, createdAt: 123, version: 1, status: 'new',
  title: { en: 'Extra towels', ar: 'مناشف إضافية' }, note: 'اتركها عند الباب / room',
  quantity: 2, room: 'D-12', assignedTo: null, firstAcceptedAt: null, assignmentCurrent: false, assignedToMe: false,
} as const satisfies QueueItemV1;
const assigned = { ...task, assignedTo: target, version: 2, assignmentCurrent: true, assignedToMe: true } as const;
const accepted = { ...assigned, status: 'accepted', version: 3, firstAcceptedAt: 130 } as const;
const started = { ...accepted, status: 'in_progress', version: 4 } as const;
const done = { ...started, status: 'completed', version: 5 } as const;
const flagged = { kind: 'review_required', reference: ref, createdAt: 123, version: 3, status: 'accepted' } as const;
const queue = { kind: 'queue', items: [task], asOf: 200, more: false, operations: ['assign', 'accept'] } as const;
const candidate = { targetId: target, targetRevision: 2 };
const unavailable = { kind: 'unavailable' };
const unknown = { kind: 'unknown' };

test('reads are scoped, omit closed by default and accept only a redacted review marker', () => {
  assert.equal(requestReference(' ' + ref.toUpperCase()), ref);
  assert.equal(requestReference(ref.replace('0', '٠')), ref);
  assert.equal(requestReference('123'), null);
  assert.deepEqual(readQueue(queue, {}), queue);
  assert.deepEqual(readQueue({ kind: 'denied' }, {}), { kind: 'denied' });
  assert.equal(readQueue({ ...queue, items: [flagged] }, {}).kind, 'queue');
  assert.equal(readQueue({ ...queue, items: [done] }, { reference: ref }).kind, 'queue');
  assert.equal(readQueue({ ...queue, items: [done] }, { status: 'completed' }).kind, 'queue');
  assert.equal(readQueue({ ...queue, operations: ['fulfill'], items: [assigned] }, {}).kind, 'queue');
  for (const value of [null, {}, { ...queue, more: true }, { ...queue, operations: ['manage_stays'] },
    { ...queue, operations: ['fulfill'] }, { ...queue, items: [task, task] }, { ...queue, items: [done] },
    { ...queue, items: [{ ...task, note: 'n'.repeat(241) }] }, { ...queue, items: [{ ...task, room: 'a!' }] },
    { ...queue, items: [{ ...task, assignmentCurrent: true }] }, { ...queue, items: [{ ...task, quantity: 0 }] },
    { ...queue, items: [{ ...task, firstAcceptedAt: 123 }] }, { ...queue, items: [{ ...flagged, note: 'unexpected' }] },
    { ...queue, items: [{ ...task, extra: 'unexpected' }] }, { ...queue, items: [{ ...task, createdAt: 205 }] },
    { ...queue, items: [{ ...task, title: { en: 'x', ar: '' } }] }]) {
    assert.deepEqual(readQueue(value, {}), unavailable);
  }
  assert.deepEqual(readQueue(queue, { reference: target }), unavailable);
  assert.deepEqual(readQueue(queue, { status: 'completed' }), unavailable);
  assert.deepEqual(readQueue(queue, { before: { reference: ref, createdAt: 123 } }), unavailable);
});

test('assignee pages require distinct eligible references and current revisions, never fabricated names', () => {
  const list = { kind: 'assignees', asOf: 200, items: [candidate], more: false };
  assert.deepEqual(readCandidates(list, {}), list);
  assert.deepEqual(readCandidates(list, { afterId: target }), unavailable);
  for (const items of [[candidate, candidate], [{ ...candidate, targetRevision: -2 }], [null],
    [{ ...candidate, subject: 'extra' }], [{ targetId: '', targetRevision: 1 }]]) {
    assert.deepEqual(readCandidates({ ...list, items }, {}), unavailable);
  }
});

test('assignment is not acceptance; fulfillment is current, assigned and deliberate only', () => {
  const full = ['assign', 'accept', 'fulfill'] as const;
  assert.deepEqual(availableActions(task, full), ['assign', 'accept']);
  assert.deepEqual(availableActions(assigned, ['fulfill']), []);
  assert.deepEqual(availableActions({ ...accepted, assignedToMe: false }, ['fulfill']), []);
  assert.deepEqual(availableActions({ ...accepted, assignmentCurrent: false }, ['fulfill']), []);
  assert.deepEqual(availableActions(accepted, ['fulfill']), ['start']);
  assert.deepEqual(availableActions(started, full), ['complete']);
  assert.deepEqual(availableActions(done, full), []);
  assert.deepEqual(availableActions(flagged, full), []);
  assert.equal(prepareChange(task, full, 'assign', {}), null);
  assert.equal(prepareChange(task, ['fulfill'], 'accept', {}), null);
  assert.equal(prepareChange(assigned, full, 'assign', { target: candidate }), null);
  const other = { targetId: ref, targetRevision: 5 };
  assert.equal(prepareChange(assigned, full, 'assign', { target: other }), null);
  const replacement = prepareChange(assigned, full, 'assign', { target: other, reason: 'coverage' });
  assert.ok(replacement?.type === 'assign' && replacement.reason === 'coverage' && replacement.targetRevision === 5);
  assert.equal(prepareChange(started, full, 'complete', {}), null);
  const change = prepareChange(started, full, 'complete', { delivered: true });
  assert.ok(change?.type === 'complete' && change.delivered && change.expectedVersion === 4);
  assert.ok(Object.isFrozen(change));
});

test('only the expected acknowledgement confirms an action; explicit stale is not a successful change', () => {
  const command: StaffTaskV1 = { reference: ref, expectedVersion: 2, operationId: target, type: 'accept' };
  const reply = { kind: 'changed', version: 3, reference: ref, status: 'accepted' };
  assert.deepEqual(acknowledge(reply, command, 'new'), reply);
  assert.equal(acknowledge({ ...reply, kind: 'replayed' }, command, 'new').kind, 'replayed');
  assert.deepEqual(acknowledge({ kind: 'stale', version: 4, assignedTo: target }, command, 'new'), { kind: 'stale', version: 4 });
  for (const value of [null, {}, { ...reply, note: 'wrong' }, { ...reply, reference: target },
    { ...reply, version: 4 }, { ...reply, status: 'new' }, { kind: 'stale', version: -4 }]) {
    assert.deepEqual(acknowledge(value, command, 'new'), unknown);
  }
});

test('bound same-origin staff transport never appends the current duty, property, identity or grant', async () => {
  const calls: [string, unknown][] = [];
  const client = createOfficeApi(async (url, options) => {
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.cache, 'no-store');
    calls.push([url, JSON.parse(String(options.body))]);
    return Response.json({});
  }).work;
  const change = prepareChange(task, ['accept'], 'accept', {});
  assert.ok(change);
  await client.queue({});
  await client.assignees({ limit: 20 });
  await client.task(change);
  await client.task(change);
  assert.deepEqual(calls, [
    ['/api/v1/staff/queue', {}], ['/api/v1/staff/assignees', { limit: 20 }],
    ['/api/v1/staff/tasks', change], ['/api/v1/staff/tasks', change],
  ]);
  assert.deepEqual(Object.keys(change).sort(), ['expectedVersion', 'operationId', 'reference', 'type']);
});
