import { test } from 'node:test';
import assert from 'node:assert/strict';
import type {
  SubmitServiceRequestV1, SubmissionResultV1
} from '../../packages/contracts/src/service-request.ts';
import * as requests from '../../modules/service-requests/index.ts';
import type {
  AuthorizedSubmissionFacts, RecordedSubmission, ServiceRequestStore, SubmissionSnapshot
} from '../../modules/service-requests/index.ts';

const scope = { organizationId: 'org', propertyId: 'east', stayId: 'stay-7', subjectId: 'guest-1' };
const intent = {
  version: 1, operationKey: 'submit-1', draftId: 'draft-1', draftRevision: 2,
  serviceId: 'extra-towels', reviewRevision: 'review-3', quantity: 2, note: 'منشفتان · please'
} as const satisfies SubmitServiceRequestV1;

const offer = {
  serviceId: 'towels', reviewRevision: 'review-3', departmentId: 'housekeeping',
  opensAt: 7 * 3600000, closesAt: 23 * 3600000, staffed: true,
  maxQuantity: 4, maxNoteUnits: 200, unitPriceMinor: 0, currency: 'JOD'
};
const facts: AuthorizedSubmissionFacts = {
  grant: { scope, validFrom: 0, validUntil: 86400000 }, now: offer.opensAt,
  draft: { id: 'draft-1', revision: 2 }, offer, byKey: null, byDraft: null
};
const receipt = {
  reference: 'R-1', version: 1, status: 'new', quantity: 2, unitPriceMinor: 0,
  totalMinor: 0, currency: 'JOD'
} as const;

// Only a synthetic port for the application boundary, not a database or proof of identity.
function runOnce(current: AuthorizedSubmissionFacts, input: unknown) {
  const rows: SubmissionSnapshot[] = [];
  const store: ServiceRequestStore = {
    transact: async (_scope, _intent, apply) => apply({
      facts: current,
      insert: async row => { rows.push(row); return 'R-1'; },
      bindRetry: async () => assert.fail('unexpected retry')
    })
  };
  return { rows, result: requests.submitServiceRequest(store, scope, input) };
}

test('one authorized confirmation routes to the actual department and returns no private text', async () => {
  const { rows, result } = runOnce(facts, intent);
  const outcome: SubmissionResultV1 = await result;
  assert.deepEqual(outcome, { kind: 'created', receipt });
  assert.deepEqual(rows, [{
    serviceId: 'towels', reviewRevision: 'review-3', quantity: 2, note: 'منشفتان · please',
    departmentId: 'housekeeping', createdAt: 25200000, unitPriceMinor: 0, totalMinor: 0, currency: 'JOD'
  }]);
});

test('deny unexpected authority, invalid intent and unsupported versions before starting a transaction', async () => {
  const never: ServiceRequestStore = { transact: async () => assert.fail('invalid input reached transaction') };
  const bad = [
    null, {}, [], ...[0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1, '2'].map(quantity => ({ ...intent, quantity })),
    ...['propertyId', 'role', 'room', 'price', 'departmentId', 'subjectId', 'now'].map(field => ({ ...intent, [field]: 'x' })),
    { ...intent, version: 2 }, { ...intent, operationKey: ' ' }, { ...intent, draftId: '' },
    { ...intent, draftRevision: 0 }, { ...intent, reviewRevision: null }, { ...intent, serviceId: 7 },
    { ...intent, note: null }
  ];
  for (const input of bad) {
    assert.deepEqual(await requests.submitServiceRequest(never, scope, input), { kind: 'denied', reason: 'invalid' });
  }
});

test('stay and service windows include start and exclude end; reject absence of cover or routing', async () => {
  for (const now of [offer.opensAt, offer.closesAt - 1]) {
    for (const quantity of [1, 4]) {
      const { rows, result } = runOnce({ ...facts, now }, { ...intent, quantity });
      assert.equal((await result).kind, 'created');
      assert.equal(rows[0]?.quantity, quantity);
    }
  }
  for (const absent of [
    { offer: null }, { now: offer.opensAt - 1 }, { now: offer.closesAt },
    { offer: { ...offer, departmentId: '' } }, { offer: { ...offer, staffed: false } }
  ]) {
    const { rows, result } = runOnce({ ...facts, ...absent }, intent);
    assert.deepEqual(await result, { kind: 'denied', reason: 'unavailable' });
    assert.deepEqual(rows, []);
  }
});

test('no request when a grant is absent, revoked, outside the stay or for a different subject', async () => {
  for (const grant of [
    null, { scope, validFrom: facts.now + 1, validUntil: facts.now + 50 },
    { scope, validFrom: 0, validUntil: facts.now },
    ...Object.keys(scope).map(field => ({ scope: { ...scope, [field]: 'other' }, validFrom: 0, validUntil: 86400000 }))
  ]) {
    const { rows, result } = runOnce({ ...facts, grant }, intent);
    assert.deepEqual(await result, { kind: 'denied', reason: 'not_authorized' });
    assert.deepEqual(rows, []);
  }
});

test('changed room/catalog review or draft forces explicit review without writing', async () => {
  for (const update of [
    { draft: null }, { draft: { id: intent.draftId, revision: 3 } },
    { draft: { id: 'other', revision: 2 } }, { offer: { ...offer, reviewRevision: 'review-4' } }
  ]) {
    const { rows, result } = runOnce({ ...facts, ...update }, intent);
    assert.deepEqual(await result, { kind: 'review_required' });
    assert.deepEqual(rows, []);
  }
});

test('enforce authoritative limits, preserve Unicode, and never round a price', async () => {
  const priced = { ...facts, offer: { ...offer, unitPriceMinor: 1500 } };
  const note = 'س'.repeat(198) + '🌼';
  const { result, rows } = runOnce(priced, { ...intent, note });
  assert.deepEqual(await result, { kind: 'created', receipt: { ...receipt, unitPriceMinor: 1500, totalMinor: 3000 } });
  assert.equal(rows[0]?.note, note);
  for (const input of [{ ...intent, quantity: 5 }, { ...intent, note: note + '!' }]) {
    const staged = runOnce(facts, input);
    assert.deepEqual(await staged.result, { kind: 'denied', reason: 'invalid' });
    assert.deepEqual(staged.rows, []);
  }
  for (const unitPriceMinor of [-1, 0.1, Number.MAX_SAFE_INTEGER]) {
    const staged = runOnce({ ...facts, offer: { ...offer, unitPriceMinor } }, intent);
    assert.deepEqual(await staged.result, { kind: 'denied', reason: 'unavailable' });
    assert.deepEqual(staged.rows, []);
  }
});

const saved = {
  scope, reference: 'R-1',
  intent: { operationKey: 'submit-1', draftId: 'draft-1', draftRevision: 2, serviceId: 'towels',
    reviewRevision: 'review-3', quantity: 2, note: 'منشفتان · please' },
  unitPriceMinor: 0, totalMinor: 0, currency: 'JOD'
};

test('an equivalent retry recovers the original reference, not a fresh quote or internal row', async () => {
  const { result, rows } = runOnce({
    ...facts, draft: null, offer: null, byKey: saved, byDraft: saved
  }, { ...intent, serviceId: 'towels' });
  assert.deepEqual(await result, { kind: 'replayed', receipt });
  assert.deepEqual(rows, []);
});

test('reauthorize before replay including a replacement guest or another property', async () => {
  const prior = { ...facts, byKey: saved, byDraft: saved };
  for (const current of [
    { ...prior, grant: null }, { ...prior, now: 86400000 },
    ...Object.keys(scope).map(field => ({ ...prior, byDraft: { ...saved, scope: { ...scope, [field]: 'other' } } }))
  ]) {
    const { result, rows } = runOnce(current, intent);
    assert.deepEqual(await result, { kind: 'denied', reason: 'not_authorized' });
    assert.deepEqual(rows, []);
  }
});

test('a reused key with changed business content or split draft mappings conflicts, without new effects', async () => {
  for (const patch of [
    { quantity: 1 }, { note: 'منشفتان' }, { draftId: 'draft-2' },
    { draftRevision: 3 }, { serviceId: 'water' }, { reviewRevision: 'review-4' }
  ]) {
    const staged = runOnce({ ...facts, byKey: saved }, { ...intent, ...patch });
    assert.deepEqual(await staged.result, { kind: 'conflict' });
    assert.deepEqual(staged.rows, []);
  }
  const split = runOnce({ ...facts, byKey: saved, byDraft: { ...saved, reference: 'R-2' } }, intent);
  assert.deepEqual(await split.result, { kind: 'conflict' });
  assert.deepEqual(split.rows, []);
});

test('two keys for one draft serialize to one effect; the second key cannot become a different command', async () => {
  // A single writer is an explicit port assumption here. W05 must prove it with independent DB clients.
  const byKey = new Map<string, RecordedSubmission>();
  const byDraft = new Map<string, RecordedSubmission>();
  let records = 0;
  let boundary = Promise.resolve();
  const store: ServiceRequestStore = {
    async transact(caller, command, apply) {
      const draftKey = [command.draftId, command.draftRevision].join(':');
      const pending = boundary.then(() => apply({
        facts: {
          ...facts, draft: { id: command.draftId, revision: command.draftRevision },
          byKey: byKey.get(command.operationKey) ?? null, byDraft: byDraft.get(draftKey) ?? null
        },
        insert: async row => {
          const reference = 'R-' + ++records;
          const stored = { scope: caller, intent: command, reference, unitPriceMinor: row.unitPriceMinor,
            totalMinor: row.totalMinor, currency: row.currency };
          byKey.set(command.operationKey, stored);
          byDraft.set(draftKey, stored);
          return reference;
        },
        bindRetry: async reference => {
          const stored = byDraft.get(draftKey);
          assert.equal(stored?.reference, reference);
          assert.ok(stored);
          byKey.set(command.operationKey, stored);
        }
      }));
      boundary = pending.then(() => undefined);
      return pending;
    }
  };
  const submit = (operationKey: string, draftId = 'draft-1') =>
    requests.submitServiceRequest(store, scope, { ...intent, operationKey, draftId });
  assert.deepEqual(await Promise.all([submit('one'), submit('one'), submit('two')]), [
    { kind: 'created', receipt }, { kind: 'replayed', receipt }, { kind: 'replayed', receipt }
  ]);
  assert.deepEqual(await submit('two', 'other'), { kind: 'conflict' });
  assert.deepEqual(await submit('three', 'other'), { kind: 'created', receipt: { ...receipt, reference: 'R-2' } });
});

test('a lost commit response never acknowledges success; retry the same intent after reauthorization', async () => {
  const uncertain: ServiceRequestStore = {
    async transact(_scope, _input, apply) {
      await apply({ facts, insert: async () => 'R-1', bindRetry: async () => assert.fail() });
      return { kind: 'unknown' };
    }
  };
  assert.deepEqual(await requests.submitServiceRequest(uncertain, scope, intent), { kind: 'unknown' });
  const after = runOnce({ ...facts, byKey: saved, byDraft: saved }, intent);
  assert.deepEqual(await after.result, { kind: 'replayed', receipt });
  assert.deepEqual(after.rows, []);
});

const serviceScope = { organizationId: 'org', propertyId: 'east', departmentId: 'housekeeping' };
const request = {
  ...serviceScope, reference: 'R-1', status: 'new', version: 1, assignedTo: null, firstAcceptedAt: null
} as const;
const staff = {
  ...serviceScope, subjectId: 'staff-A', onDuty: true, permissions: ['accept', 'assign', 'fulfill']
} as const;
const staffFacts = { actor: staff, target: staff, now: 10, deliveryAllowed: true };
const assign = { type: 'assign', expectedVersion: 1, targetId: 'staff-A' } as const;
const assigned = { ...request, version: 2, assignedTo: 'staff-A' };
const accepted = { ...assigned, version: 3, status: 'accepted', firstAcceptedAt: 11 } as const;
const started = { ...accepted, version: 4, status: 'in_progress' } as const;
const finished = { ...started, version: 5, status: 'completed' } as const;

test('assigning does not imply accepting; only the on-duty assignee can finish a delivered request', () => {
  assert.deepEqual(requests.decideStaffCommand(request, assign, staffFacts), { kind: 'advance', next: assigned });
  assert.deepEqual(requests.decideStaffCommand(assigned, { type: 'accept', expectedVersion: 2 },
    { ...staffFacts, now: 11 }), { kind: 'advance', next: accepted });
  assert.deepEqual(requests.decideStaffCommand(accepted, { type: 'start', expectedVersion: 3 },
    { ...staffFacts, now: 12 }), { kind: 'advance', next: started });
  assert.deepEqual(requests.decideStaffCommand(started, { type: 'complete', expectedVersion: 4, delivered: true },
    { ...staffFacts, now: 13 }), { kind: 'advance', next: finished });
});

test('acceptance may precede assignment; reassigning needs a reason and keeps the first acceptance time', () => {
  const unassigned = { ...request, version: 2, status: 'accepted', firstAcceptedAt: 10 } as const;
  assert.deepEqual(requests.decideStaffCommand(request, { type: 'accept', expectedVersion: 1 }, staffFacts),
    { kind: 'advance', next: unassigned });
  assert.equal(requests.decideStaffCommand(unassigned, { type: 'start', expectedVersion: 2 }, staffFacts).kind, 'denied');
  const next = { ...unassigned, version: 3, assignedTo: 'staff-A' };
  assert.deepEqual(requests.decideStaffCommand(unassigned, { ...assign, expectedVersion: 2 }, staffFacts),
    { kind: 'advance', next });
  const reassign = { ...assign, expectedVersion: 3, targetId: 'staff-B' };
  const handoff = { ...staffFacts, target: { ...staff, subjectId: 'staff-B' }, now: 15 };
  assert.equal(requests.decideStaffCommand(next, reassign, handoff).kind, 'denied');
  assert.deepEqual(requests.decideStaffCommand(next, { ...reassign, reason: 'shift' }, handoff),
    { kind: 'advance', next: { ...next, assignedTo: 'staff-B', version: 4 } });
});

test('scope, shift and permission checks precede disclosure of any stale version', () => {
  const other = { ...staff, subjectId: 'staff-B' };
  assert.deepEqual(requests.decideStaffCommand(assigned, { ...assign, targetId: 'staff-B' },
    { ...staffFacts, actor: other, target: other }), { kind: 'stale', version: 2, assignedTo: 'staff-A' });
  for (const actor of [null, { ...staff, onDuty: false }, { ...staff, permissions: [] },
    ...Object.keys(serviceScope).map(k => ({ ...staff, [k]: 'different' }))]) {
    assert.deepEqual(requests.decideStaffCommand(assigned, assign, { ...staffFacts, actor }),
      { kind: 'denied', reason: 'not_authorized' });
  }
  for (const target of [null, other, { ...staff, permissions: [] }, { ...staff, onDuty: false },
    ...Object.keys(serviceScope).map(k => ({ ...staff, [k]: 'different' }))]) {
    assert.equal(requests.decideStaffCommand(request, assign, { ...staffFacts, target }).kind, 'denied');
  }
  for (const actor of [other, { ...staff, permissions: ['accept'] as const }]) {
    assert.equal(requests.decideStaffCommand(accepted, { type: 'start', expectedVersion: 3 },
      { ...staffFacts, actor, now: 12 }).kind, 'denied');
  }
});

test('no skipped, reversed, repeated or terminal transition, and no delivery after a stay transfer', () => {
  const current = { ...staffFacts, now: 30 };
  const complete = { type: 'complete', expectedVersion: 4, delivered: true } as const;
  const rejected = [
    requests.decideStaffCommand(assigned, { type: 'start', expectedVersion: 2 }, current),
    requests.decideStaffCommand(accepted, { type: 'accept', expectedVersion: 3 }, current),
    requests.decideStaffCommand(accepted, { ...complete, expectedVersion: 3 }, current),
    requests.decideStaffCommand(started, { type: 'accept', expectedVersion: 4 }, current),
    requests.decideStaffCommand(started, { ...complete, delivered: false }, current),
    requests.decideStaffCommand(started, complete, { ...current, deliveryAllowed: false }),
    requests.decideStaffCommand(finished, { ...complete, expectedVersion: 5 }, current),
    requests.decideStaffCommand(finished, { ...assign, expectedVersion: 5 }, current)
  ];
  assert.deepEqual(rejected.map(r => r.kind), Array(8).fill('denied'));
  assert.equal(requests.decideStaffCommand(finished, complete, current).kind, 'stale');
});

test('a missing note stays absent and the submitted selection cannot change while queued', async () => {
  const changed = {
    version: 1, operationKey: 'another-key', draftId: 'draft-1', draftRevision: 2,
    serviceId: 'towels', reviewRevision: 'review-3', quantity: 2
  };
  const caller = { ...scope };
  const store: ServiceRequestStore = {
    async transact(resolved, _input, apply) {
      await Promise.resolve();
      assert.deepEqual(resolved, scope);
      return apply({
        facts,
        insert: async row => {
          assert.equal('note' in row, false);
          return 'R-1';
        },
        bindRetry: async () => assert.fail()
      });
    }
  };
  const pending = requests.submitServiceRequest(store, caller, changed);
  changed.quantity = 4;
  caller.stayId = 'different';
  assert.deepEqual(await pending, { kind: 'created', receipt });
});

test('do not enter a transaction with unresolved scope', async () => {
  const never: ServiceRequestStore = { transact: async () => assert.fail('unresolved scope') };
  for (const field of Object.keys(scope)) {
    assert.deepEqual(await requests.submitServiceRequest(never, { ...scope, [field]: '' }, intent),
      { kind: 'denied', reason: 'not_authorized' });
  }
});

test('no fulfillment without a recorded first acceptance', () => {
  const result = requests.decideStaffCommand({ ...accepted, firstAcceptedAt: null },
    { type: 'start', expectedVersion: 3 }, { ...staffFacts, now: 12 });
  assert.equal(result.kind, 'denied');
});

test('reject notes that cannot round-trip to PostgreSQL text, without normalizing valid authorship', async () => {
  const never: ServiceRequestStore = { transact: async () => assert.fail('invalid text reached storage') };
  for (const note of ['A\u0000B', 'A\uD800B', '\uDC00']) {
    assert.deepEqual(await requests.submitServiceRequest(never, scope, { ...intent, note }),
      { kind: 'denied', reason: 'invalid' });
  }
  const note = 'English · أ · 🌼';
  const { rows, result } = runOnce(facts, { ...intent, note });
  assert.equal((await result).kind, 'created');
  assert.equal(rows[0]?.note, note);
});

test('a property-local catalog decision applies at its checked instant only', async () => {
  const timed = {
    serviceId: offer.serviceId, reviewRevision: offer.reviewRevision, departmentId: offer.departmentId,
    staffed: true, maxQuantity: 4, maxNoteUnits: 240, unitPriceMinor: 1500, currency: 'JOD',
    checkedOpenAt: facts.now
  };
  const onTime = runOnce({ ...facts, offer: timed }, intent);
  assert.equal((await onTime.result).kind, 'created');
  assert.equal(onTime.rows[0]?.totalMinor, 3000);
  for (const now of [facts.now - 1, facts.now + 1]) {
    const stale = runOnce({ ...facts, offer: timed, now }, intent);
    assert.deepEqual(await stale.result, { kind: 'denied', reason: 'unavailable' });
    assert.deepEqual(stale.rows, []);
  }
});
