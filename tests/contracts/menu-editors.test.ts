import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, validInput } from '../../modules/staff/domain/access.ts';
import type { Membership, MenuEditorAppointment, SupervisorAppointment } from '../../modules/staff/domain/access.ts';

const scope = { organizationId: 'inn', propertyId: 'east', departmentId: 'food-beverage' };
const actor = '00000000-0000-4000-8000-000000000001';
const action = { kind: 'manage_menu' } as const;
const duty: Membership = {
  ...scope, subjectId: actor, revision: 7, permissions: [],
  validFrom: 10, validUntil: 100, shiftFrom: 15, shiftUntil: 85,
};
const supervisor: SupervisorAppointment = {
  ...scope, subjectId: actor, active: true, subjectVersion: 2,
  membershipRevision: 7, appointmentRevision: 9, validFrom: 25, validUntil: 65,
};
const editor: MenuEditorAppointment = { ...supervisor, kind: 'manage_menu' };

test('menu editing requires a separate F&B appointment; matching supervision is not interchangeable', () => {
  assert.ok(validInput(scope, action));
  for (const departmentId of ['reception', 'office', 'marketing', 'maintenance', 'housekeeping', '']) {
    assert.ok(!validInput({ ...scope, departmentId }, action));
  }
  for (const extra of [{ subjectId: actor }, { expectedRevision: 7 }, { targetId: actor }]) {
    assert.ok(!validInput(scope, { ...action, ...extra }));
  }
  const baseline = { actor: { ...scope, subjectId: actor, revision: 7, permissions: [], onDuty: true },
    now: 42, target: null };
  const stamp = { subjectVersion: 2, appointmentRevision: 9, validUntil: 65 };
  const supervise = { kind: 'supervise' } as const;
  assert.deepEqual(resolve(scope, actor, supervise, [duty], 42, supervisor), { ...baseline, supervisor: stamp });
  assert.deepEqual(resolve(scope, actor, action, [duty], 42, editor), { ...baseline, menuEditor: stamp });
  assert.equal(resolve(scope, actor, action, [duty], 42, supervisor), null);
  assert.equal(resolve(scope, actor, supervise, [duty], 42, editor), null);
  assert.equal(resolve(scope, actor, action, [{ ...duty, permissions: ['assign','fulfill','accept','manage_property'] }], 42), null);
  for (const kind of ['queue','manage_staff','manage_stays','manage_property','accept','fulfill'] as const) {
    assert.equal(resolve(scope, actor, { kind }, [duty], 42, editor), null);
  }
});

test('editing is limited to the one actor, exact generation and half-open appointment, membership and shift', () => {
  const check = (now:number, changes:Partial<MenuEditorAppointment> = {}, roster:Membership = duty) =>
    resolve(scope, actor, action, [roster], now, { ...editor, ...changes });
  for (const change of [
    { active:false }, { organizationId:'other' }, { propertyId:'west' }, { departmentId:'reception' },
    { subjectId:'00000000-0000-4000-8000-000000000002' }, { subjectVersion:0 }, { membershipRevision:6 },
    { appointmentRevision:Number.MAX_SAFE_INTEGER+1 }, { appointmentRevision:0.1 }, { validUntil:Number.NaN }
  ]) assert.equal(check(42,change),null);
  assert.equal(resolve(scope, actor, action, [], 42, editor), null);
  assert.equal(resolve(scope, actor, action, [duty,duty], 42, editor), null);
  assert.equal(check(24),null);
  assert.equal(check(25)?.menuEditor?.validUntil,65);
  assert.equal(check(65),null);
  const wide = { validFrom:1, validUntil:110 };
  assert.equal(check(14,wide),null);
  assert.equal(check(15,wide)?.menuEditor?.validUntil,85);
  assert.equal(check(85,wide),null);
  const narrow = { ...duty, validUntil:50 };
  assert.equal(check(49,wide,narrow)?.menuEditor?.validUntil,50);
  assert.equal(check(50,wide,narrow),null);
});
