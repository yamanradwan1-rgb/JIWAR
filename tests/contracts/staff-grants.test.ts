import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve, validInput } from '../../modules/staff/domain/access.ts';
import type { Membership, Action, PropertyDepartment } from '../../modules/staff/domain/access.ts';

const scope = { organizationId: 'one', propertyId: 'east', departmentId: 'housekeeping' };
const actor = '00000000-0000-4000-8000-000000000001';
const target = '00000000-0000-4000-8000-000000000002';
const supervisor: Membership = {
  ...scope, subjectId: actor, revision: 12, validFrom: 800, validUntil: 1700,
  shiftFrom: 900, shiftUntil: 1600, permissions: ['assign']
};
const porter: Membership = { ...supervisor, subjectId: target, revision: 5, permissions: ['fulfill'] };
const assign = { kind: 'assign', targetId: target } as const;

test('both assignment parties must have the exact current scope, assignment and shift', () => {
  for (const now of [900, 1599]) {
    const access = resolve(scope, actor, assign, [supervisor, porter], now);
    assert.equal(access?.actor.revision, 12);
    assert.equal(access?.target?.revision, 5);
  }
  for (const change of [
    { shiftFrom: 1001 }, { shiftUntil: 1000 }, { validFrom: 1001 }, { validUntil: 1000 },
    { revision: 0 }, { validFrom: NaN }, { validUntil: Infinity }, { propertyId: 'west' },
    { departmentId: 'other' }, { organizationId: 'two' }, { permissions: [] }
  ]) {
    assert.equal(resolve(scope, actor, assign, [{ ...supervisor, ...change }, porter], 1000), null);
    assert.equal(resolve(scope, actor, assign, [supervisor, { ...porter, ...change }], 1000), null);
  }
  for (const now of [899, 1600, NaN, Infinity]) {
    assert.equal(resolve(scope, actor, assign, [supervisor, porter], now), null);
  }
  assert.equal(resolve(scope, actor, { kind: 'accept' }, [supervisor], 1000), null);
  assert.equal(resolve(scope, actor, assign, [supervisor], 1000), null);
  assert.equal(resolve(scope, target, assign, [supervisor, porter], 1000), null);
  assert.equal(resolve(scope, target, { kind: 'fulfill' }, [supervisor, porter], 1000)?.actor.subjectId, target);
});

test('invalid staff action and incomplete scope inputs fail closed', () => {
  assert.ok(validInput(scope, assign));
  for (const key of ['organizationId', 'propertyId', 'departmentId']) {
    for (const value of ['', ' ', 'a\x00b', '\udfff', undefined, 3]) {
      const edited = { ...scope, [key]: value } as PropertyDepartment;
      assert.equal(validInput(edited, assign), false);
    }
  }
  for (const action of [
    { kind: 'assign' }, { kind: 'assign', targetId: 'a' }, { kind: 'assign', targetId: target + ' ' },
    { kind: 'assign', targetId: 1 }, { kind: 'upgrade' }, {}, null
  ]) {
    assert.equal(validInput(scope, action as Action), false);
  }
});

test('management actions do not imply one another or an operational permission', () => {
  assert.equal(validInput(scope, { kind: 'manage_property' }), true);
  assert.equal(validInput(scope, { kind: 'manage_stays' }), true);
  const manager: Membership = { ...supervisor, permissions: ['manage_property'] };
  assert.ok(resolve(scope, actor, { kind: 'manage_property' }, [manager], 1000));
  assert.equal(resolve(scope, actor, { kind: 'manage_stays' }, [manager], 1000), null);
  assert.equal(resolve(scope, actor, assign, [manager, porter], 1000), null);
});
