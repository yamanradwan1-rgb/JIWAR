import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareServiceRequest } from '../../packages/api-client/src/service-request.ts';
import type {
  ServiceRequestReceiptV1, SubmissionResultV1, SubmitServiceRequestV1
} from '../../packages/contracts/src/service-request.ts';

const intent = {
  version: 1, operationKey: 'attempt-a', draftId: 'draft-a', draftRevision: 2,
  serviceId: 'towels', reviewRevision: 'review-3', quantity: 2, note: 'منشفتان · please'
} satisfies SubmitServiceRequestV1;
const receipt = {
  reference: 'R-1', version: 1, status: 'new', quantity: 2,
  unitPriceMinor: 0, totalMinor: 0, currency: 'JOD'
} satisfies ServiceRequestReceiptV1;
const unknown = { kind: 'unknown' };

test('only explicit confirmation sends a snapshot of the public V1 intent', async () => {
  const draft = { ...intent, propertyId: 'not-a-grant', department: 'not-a-route', totalMinor: 5 };
  const sent: SubmitServiceRequestV1[] = [];
  const submit = prepareServiceRequest(draft, async body => {
    sent.push(body);
    return { kind: 'created', receipt };
  });
  assert.equal(sent.length, 0);
  draft.note = 'edited later';
  draft.quantity = 7;
  assert.deepEqual(await submit(), { kind: 'created', receipt });
  assert.deepEqual(sent, [intent]);
  assert.ok(Object.isFrozen(sent[0]));
});

test('an absent note and an explicit empty note stay distinct', async () => {
  const plain: SubmitServiceRequestV1 = { ...intent };
  const noNote = { ...plain };
  delete noNote.note;
  for (const body of [noNote, { ...plain, note: '' }]) {
    let captured: SubmitServiceRequestV1 | undefined;
    await prepareServiceRequest(body, async input => {
      captured = input;
      return unknown;
    })();
    assert.deepEqual(captured, body);
  }
});

test('a duplicate tap shares the pending request; a lost reply needs an explicit identical retry', async () => {
  const draft = { ...intent };
  const sent: SubmitServiceRequestV1[] = [];
  const submit = prepareServiceRequest(draft, async body => {
    sent.push(body);
    if (sent.length === 1) throw new Error('reply lost');
    return { kind: 'replayed', receipt };
  });
  const first = submit();
  const second = submit();
  draft.operationKey = 'different';
  draft.note = 'another request';
  assert.deepEqual(await Promise.all([first, second]), [unknown, unknown]);
  assert.deepEqual(sent, [intent]);
  assert.deepEqual(await submit(), { kind: 'replayed', receipt });
  assert.deepEqual(sent, [intent, intent]);
});

test('paid receipt is copied; a later denial cannot be replaced by cached success', async () => {
  const paid = { ...receipt, reference: 'طلب·٢', unitPriceMinor: 1250, totalMinor: 2500 };
  let calls = 0;
  const submit = prepareServiceRequest(intent, async () => ++calls === 1
    ? { kind: 'created', receipt: paid }
    : { kind: 'denied', reason: 'not_authorized' });
  const original = { ...paid };
  const result = await submit();
  paid.totalMinor = 0;
  assert.deepEqual(result, { kind: 'created', receipt: original });
  assert.deepEqual(await submit(), { kind: 'denied', reason: 'not_authorized' });
});

test('represent each non-success without interpreting it as a receipt or auto-retrying', async () => {
  const outcomes: SubmissionResultV1[] = [
    { kind: 'denied', reason: 'invalid' }, { kind: 'denied', reason: 'not_authorized' },
    { kind: 'denied', reason: 'unavailable' }, { kind: 'review_required' },
    { kind: 'conflict' }, { kind: 'unknown' }
  ];
  for (const response of outcomes) {
    let calls = 0;
    const submit = prepareServiceRequest(intent, async () => { calls++; return response; });
    assert.deepEqual(await submit(), response);
    assert.equal(calls, 1);
  }
  assert.deepEqual(await prepareServiceRequest(intent, () => { throw new Error('offline'); })(), unknown);
});

test('unsupported or ambiguous response envelopes never become a confirmation or a trusted denial', async () => {
  const malformed: unknown[] = [
    null, 1, 'created', true, [], { ok: true }, { kind: 'success', receipt }, { kind: 'created' },
    { kind: 'denied' }, { kind: 'denied', reason: 'other' }, { kind: 'review_required', receipt },
    { kind: 'conflict', receipt }, { kind: 'denied', reason: 'invalid', receipt },
    { kind: 'created', receipt, note: 'not a public reply' }, { kind: 'replayed', receipt, version: 2 }
  ];
  for (const response of malformed) {
    assert.deepEqual(await prepareServiceRequest(intent, async () => response)(), unknown);
  }
});

test('both receipt kinds require the complete V1 original, matching quantity and exact minor units', async () => {
  const invalid: unknown[] = [
    null, [], {}, ...Object.keys(receipt).map(key => Object.fromEntries(
      Object.entries(receipt).filter(([k]) => k !== key)
    )),
    ...[
      { reference: null }, { reference: '' }, { reference: ' R-1 ' }, { version: 2 }, { status: 'completed' },
      { quantity: 1 }, { quantity: '2' }, { unitPriceMinor: -1, totalMinor: -2 },
      { unitPriceMinor: 0.5, totalMinor: 1 }, { unitPriceMinor: Number.MAX_SAFE_INTEGER, totalMinor: 2 ** 54 },
      { unitPriceMinor: 10, totalMinor: 21 }, { totalMinor: '0' }, { totalMinor: NaN },
      { currency: 'jod' }, { currency: 'JOD ' }, { currency: 123 }, { note: 'not a receipt field' }
    ].map(value => ({ ...receipt, ...value }))
  ];
  for (const kind of ['created', 'replayed']) for (const value of invalid) {
    const response = { kind, receipt: value };
    assert.deepEqual(await prepareServiceRequest(intent, async () => response)(), unknown);
  }
});

test('an invalid V1 snapshot fails locally without transport or an invented server response', () => {
  let called = false;
  const send = async () => { called = true; return { kind: 'created', receipt }; };
  for (const change of [
    { version: 2 }, { draftRevision: 0 }, { draftId: '' }, { reviewRevision: null },
    { operationKey: ' ' }, { serviceId: 1 }, { quantity: 0 }, { quantity: 1.5 },
    { quantity: Number.MAX_SAFE_INTEGER + 1 }, { note: { private: 'wrong wire type' } }
  ]) {
    const invalid = { ...intent, ...change } as unknown as SubmitServiceRequestV1;
    assert.throws(() => prepareServiceRequest(invalid, send), TypeError);
  }
  assert.equal(called, false);
});

test('a missing transport is a setup error, never a demo adapter or an attempted order', () => {
  assert.throws(() => prepareServiceRequest(intent, undefined as never), TypeError);
});
