import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  parseActivity, parseAssignees, parseQueue, parseTask, resolveTask
} from '../../modules/service-requests/domain/activity.ts';
import type { RequestState } from '../../modules/service-requests/domain/transition.ts';
import type { Access } from '../../modules/staff/index.ts';

const reference: string = randomUUID(), operationId: string = randomUUID(), targetId: string = randomUUID();
const scope = { organizationId: 'sea', propertyId: 'bay', departmentId: 'housekeeping' };
const base = { reference, operationId, expectedVersion: 1 };
const assigned = { ...base, type: 'assign', targetId, targetRevision: 5 } as const;
const dispatcher: Access = {
  actor: { ...scope, subjectId: randomUUID(), onDuty: true, revision: 1, permissions: ['assign'] },
  target: { ...scope, subjectId: targetId, onDuty: true, revision: 5, permissions: ['fulfill'] },
  now: 12,
};
const initial: RequestState = {
  ...scope, reference, status: 'new', assignedTo: null, firstAcceptedAt: null, version: 1,
};

test('a staff operation takes a canonical snapshot, not a posted authority, clock or arbitrary note', () => {
  for (const task of [assigned, { ...assigned, reason: 'rotation' }, { ...base, type: 'accept' },
    { ...base, type: 'start' }, { ...base, type: 'complete', delivered: true }]) {
    const parsed = parseTask(task);
    assert.deepEqual(parsed, task);
    assert.notEqual(parsed, task);
    assert.equal(JSON.stringify(parsed), JSON.stringify(parseTask(Object.fromEntries(Object.entries(task).reverse()))));
    for (const extra of ['status','room','actorId','role','propertyId','now','stayId','departmentId','note'])
      assert.equal(parseTask({ ...task, [extra]: 'unused' }), null);
  }
  for (const patch of [{ targetRevision: 0 }, { targetRevision: 1.5 }, { expectedVersion: -1 },
    { operationId: operationId + '\n' }, { reason: 'free text' }, { targetId: 'staff' }, { reference: '' }])
    assert.equal(parseTask({ ...assigned, ...patch }), null);
  assert.equal(parseTask({ ...base, type: 'complete', delivered: false }), null);
  assert.equal(parseTask({ ...base, type: 'assign', targetId }), null);
});

test('queue cursor, single-reference detail and target lists have separate bounded shapes', () => {
  const before = { createdAt: 10, reference };
  assert.deepEqual(parseQueue({ before, status: 'new', limit: 20 }), { before, status: 'new', limit: 20 });
  assert.deepEqual(parseQueue({ reference }), { reference, limit: 20 });
  assert.deepEqual(parseQueue({}), { limit: 20 });
  assert.deepEqual(parseActivity({ reference }), { reference });
  assert.deepEqual(parseActivity({ kind: 'recent' }), { kind: 'recent' });
  for (const invalid of [{}, { kind: 'recent', limit: 50 }, { kind: 'recent', reference }, { kind: 'all' }])
    assert.equal(parseActivity(invalid), null);
  assert.deepEqual(parseAssignees({ afterId: targetId }), { afterId: targetId, limit: 20 });
  for (const invalid of [undefined, null, [], { limit: 0 }, { limit: 51 }, { limit: 0.5 }, { propertyId: 'sea' }]) {
    assert.equal(parseQueue(invalid), null);
    assert.equal(parseAssignees(invalid), null);
  }
  for (const invalid of [{ before: { reference } }, { before: { ...before, createdAt: -1 } },
    { status: 'pending' }, { afterId: targetId }, { reference: 'missing' }, { status: undefined }])
    assert.equal(parseQueue(invalid), null);
  assert.equal(parseAssignees({ reference }), null);
  assert.equal(parseActivity({ reference, subjectId: targetId }), null);
});

test('dispatch selection pins a current grant; stale membership cannot silently inherit responsibility', () => {
  const resolved = resolveTask(initial, null, assigned, dispatcher);
  assert.ok(resolved.kind === 'advance');
  assert.equal(resolved.next.status, 'new');
  assert.equal(resolved.assignmentRevision, 5);
  assert.equal(resolveTask(initial, null, { ...assigned, targetRevision: 4 }, dispatcher).kind, 'conflict');
  const task = { ...resolved.next, status: 'accepted', version: 3, firstAcceptedAt: 13 } as const;
  const start = { ...base, type: 'start', expectedVersion: 3 } as const;
  const staff = { actor: dispatcher.target!, target: null, now: 15 };
  assert.equal(resolveTask(task, 5, start, staff).kind, 'advance');
  assert.equal(resolveTask(task, 4, start, staff).kind, 'review_required');
  assert.equal(resolveTask(task, 5, { ...assigned, expectedVersion: 3 }, dispatcher).kind, 'invalid_transition');
});

test('staff history is opt-in on one exact reference and cannot widen, filter or page the scope', () => {
  const request = { reference, includeHistory: true };
  assert.deepEqual(parseQueue(request), { ...request, limit: 1 });
  assert.deepEqual(parseQueue({ reference }), { reference, limit: 20 });
  for (const bad of [
    { includeHistory: true }, { ...request, reference: '' }, { ...request, includeHistory: false },
    { ...request, includeHistory: 1 }, { ...request, includeHistory: 'true' },
    { ...request, limit: 1 }, { ...request, status: 'new' }, { ...request, before: { reference, createdAt: 1 } },
    { ...request, department: 'housekeeping' }, { ...request, version: 1 }
  ]) assert.equal(parseQueue(bad), null);
  assert.equal(parseActivity(request), null);
});
