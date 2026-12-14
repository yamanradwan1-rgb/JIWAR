import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, validInput } from '../../modules/staff/domain/access.ts';
import type { Membership, SupervisorAppointment } from '../../modules/staff/domain/access.ts';

const scope = { organizationId: 'one', propertyId: 'east', departmentId: 'housekeeping' };
const actor = '00000000-0000-4000-8000-000000000001';
const membership: Membership = {
  ...scope, subjectId: actor, revision: 4, permissions: [],
  validFrom: 10, validUntil: 100, shiftFrom: 12, shiftUntil: 90,
};
const appointed: SupervisorAppointment = {
  ...scope, subjectId: actor, active: true, subjectVersion: 3,
  membershipRevision: 4, appointmentRevision: 7, validFrom: 20, validUntil: 80,
};
const action = { kind: 'supervise' } as const;
function check(at: number, appointment: SupervisorAppointment | null = appointed,
  held: Membership = membership) {
  return resolve(scope, actor, action, [held], at, appointment);
}

test('supervising a service is not a roster duty and confers none of the queue actions', () => {
  for (const departmentId of ['reception', 'housekeeping', 'maintenance', 'food-beverage']) {
    assert.equal(validInput({ ...scope, departmentId }, action), true);
  }
  for (const departmentId of ['office', 'marketing', 'unknown']) {
    assert.equal(validInput({ ...scope, departmentId }, action), false);
  }
  const claimed = { ...action, appointmentRevision: 7 };
  assert.equal(validInput(scope, claimed), false);
  assert.equal(check(32, null, { ...membership, permissions: ['assign', 'accept', 'fulfill'] }), null);
  assert.equal(resolve(scope, actor, action, [], 32, appointed), null);
  for (const kind of ['accept', 'fulfill', 'queue', 'manage_stays', 'manage_property'] as const) {
    assert.equal(resolve(scope, actor, { kind }, [membership], 32, appointed), null);
  }
  const result = check(32);
  assert.deepEqual(result?.actor.permissions, []);
  assert.deepEqual(result?.supervisor, { appointmentRevision: 7, subjectVersion: 3, validUntil: 80 });
  assert.equal(result?.target, null);
  const ordinary = resolve(scope, actor, { kind: 'accept' }, [{ ...membership, permissions: ['accept'] }], 32, appointed);
  assert.ok(ordinary && !('supervisor' in ordinary));
});

test('a supervisor appointment requires one matching current revision, actor, scope and clock', () => {
  for (const change of [
    { organizationId: 'two' }, { propertyId: 'west' }, { departmentId: 'reception' },
    { subjectId: '00000000-0000-4000-8000-000000000002' }, { active: false },
    { membershipRevision: 3 }, { subjectVersion: 0 }, { appointmentRevision: 0 },
    { appointmentRevision: Number.MAX_SAFE_INTEGER + 1 }, { subjectVersion: 1.5 },
    { validFrom: -1 }, { validUntil: Number.NaN }, { validUntil: 20 }
  ]) assert.equal(check(35, { ...appointed, ...change }), null);
  assert.equal(check(19), null);
  assert.equal(check(20)?.now, 20);
  assert.equal(check(79)?.now, 79);
  assert.equal(check(80), null);
  const extended = { ...appointed, validFrom: 5, validUntil: 110 };
  assert.equal(check(11, extended), null);
  assert.equal(check(12, extended)?.supervisor?.validUntil, 90);
  assert.equal(check(90, extended), null);
  const shorter = { ...membership, validFrom: 30, validUntil: 60 };
  assert.equal(check(29, extended, shorter), null);
  assert.equal(check(30, extended, shorter)?.supervisor?.validUntil, 60);
  assert.equal(check(60, extended, shorter), null);
});
