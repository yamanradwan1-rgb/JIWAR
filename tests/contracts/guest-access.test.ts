import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { readIssue, readAttempt, readActivation, proofState } from '../../modules/guest-access/domain/handover.ts';

const attempt = { stayId: randomUUID(), attemptId: randomUUID() };
const issue = { ...attempt, expectedRevision: 2 };
const input = { locator: randomUUID(), proof: randomBytes(32).toString('base64url') };

test('reception attempts are distinct from guest proof, credentials, scope and claims', () => {
  assert.deepEqual(readIssue(issue), issue);
  assert.deepEqual(readAttempt(attempt), attempt);
  const submitted = { ...issue };
  const parsed = readIssue(submitted);
  submitted.expectedRevision = 3;
  assert.deepEqual(parsed, issue);
  for (const raw of [
    null, [], {}, attempt, { ...issue, propertyId: 'other' }, { ...issue, verified: true },
    { ...issue, attemptId: '00000000-0000-0000-0000-000000000000' },
    { ...issue, attemptId: 1 }, { ...issue, stayId: 'room' }, { ...issue, attemptId: attempt.attemptId + ' ' },
    ...[-1, 0, 1.5, NaN, Infinity, 2147483648].map(expectedRevision => ({ ...issue, expectedRevision }))
  ]) assert.equal(readIssue(raw), null);
  for (const value of [issue, { ...attempt, proof: input.proof }, { ...attempt, stayId: 1 }]) {
    assert.equal(readAttempt(value), null);
  }
});

test('a public room locator is never an independent handover', () => {
  const offered = { ...input };
  const read = readActivation(offered);
  offered.locator = randomUUID();
  assert.ok(read && read.locator === input.locator && read.proof === input.proof);
  for (const raw of [
    { ...input, locator: '00000000-0000-0000-0000-000000000000' },
    null, { locator: input.locator }, { proof: input.proof }, { ...input, role: 'guest' },
    { ...input, stayId: attempt.stayId }, { ...input, locator: 'room' },
    ...['', ' ', 'short', input.proof + '=', input.proof + ' ', input.proof.slice(0, 42) + '!', 0].map(proof => ({ ...input, proof }))
  ]) assert.ok(readActivation(raw) === null);
});

test('proof status separates place rotation, occupancy turnover, expiration and individual withdrawal', () => {
  const claim = { roomId: randomUUID(), locatorRevision: 1, occupancy: 7, issuedAt: 10,
    expiresAt: 25, used: false, withdrawn: false };
  const current = { roomId: claim.roomId, locatorRevision: 1, occupancy: 7 };
  assert.equal(proofState(claim, current, 10), 'pending');
  assert.equal(proofState(claim, current, 24), 'pending');
  assert.equal(proofState(claim, current, 9), 'invalidated');
  assert.equal(proofState(claim, current, 25), 'invalidated');
  assert.equal(proofState(claim, { ...current, locatorRevision: 2 }, 15), 'invalidated');
  assert.equal(proofState({ ...claim, used: true }, { ...current, locatorRevision: 2 }, 25), 'used');
  for (const next of [null, { ...current, occupancy: 9 }, { ...current, roomId: randomUUID() }]) {
    assert.equal(proofState(claim, next, 20), 'invalidated');
    assert.equal(proofState({ ...claim, used: true }, next, 20), 'invalidated');
  }
  assert.equal(proofState({ ...claim, withdrawn: true }, null, 20), 'withdrawn');
});
