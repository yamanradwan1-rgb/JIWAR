import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validInput, resolve } from '../../modules/staff/domain/access.ts';
import type { Membership } from '../../modules/staff/domain/access.ts';
import * as roster from '../../modules/staff/domain/roster.ts';

const targetId = '00000000-0000-4000-8000-000000000002';
const scope = { organizationId: 'one', propertyId: 'west', departmentId: 'housekeeping' };
const member: Membership = {
  ...scope, subjectId: targetId, revision: 8, permissions: ['fulfill'],
  validFrom: 10, validUntil: 100, shiftFrom: 20, shiftUntil: 90
};
const queued = { ...scope, kind: 'queued_delivery', recipientId: targetId, expectedRevision: 8 } as const;
const common = { targetId, departmentId: 'housekeeping', expectedRevision: 8, reason: 'rotation' };
const edit = { kind: 'change', ...common, role: 'dispatcher', shiftFrom: 20, shiftUntil: 90 };
const move = { ...edit, kind: 'move', toDepartment: 'maintenance', toRevision: 2 };
const prior = {
  revision: 8, departmentId: 'housekeeping', validFrom: 10, validUntil: 100,
  active: true, duties: ['fulfill'], shiftFrom: 20, shiftUntil: 90
} as const;
const destination = { ...prior, departmentId: 'maintenance', active: false, revision: 2 } as const;

test('only current service duties qualify for a queue; delivery requires its exact recipient and revision', () => {
  assert.equal(validInput(scope, queued), true);
  assert.ok(resolve(scope, targetId, queued, [member], 20));
  assert.ok(resolve(scope, targetId, { kind: 'queue' }, [member], 89));
  assert.equal(resolve(scope, targetId, queued, [member], 90), null);
  assert.equal(resolve(scope, targetId, queued, [{ ...member, revision: 9 }], 22), null);
  assert.equal(resolve(scope, targetId, { ...queued, recipientId: 'other' }, [member], 22), null);
  assert.equal(validInput(scope, { ...queued, expectedRevision: 1.2 }), false);
  assert.equal(validInput(scope, { ...queued, recipientId: '' }), false);
  assert.equal(validInput({ ...scope, departmentId: 'marketing' }, queued), false);
  for (const change of [{ organizationId: 'two' }, { propertyId: 'east' }, { departmentId: 'maintenance' }]) {
    const other = { ...scope, ...change };
    assert.equal(resolve(other, targetId, queued, [{ ...member, ...other }], 22), null);
  }
  assert.equal(validInput({ ...scope, departmentId: 'office' }, { kind: 'manage_staff' }), true);
  assert.equal(validInput(scope, { kind: 'manage_staff' }), false);
  assert.equal(resolve(scope, targetId, queued, [{ ...member, permissions: ['manage_stays'] }], 22), null);
});

test('the six named departments separate marketing, reception, service and roster powers', () => {
  assert.deepEqual(Object.keys(roster.departmentLabels).sort(),
    ['food-beverage', 'housekeeping', 'maintenance', 'marketing', 'office', 'reception']);
  for (const [departmentId, text] of Object.entries(roster.departmentLabels)) {
    assert.match(text.ar, /[\u0600-\u06ff]/);
    assert.match(text.en, /[A-Za-z]/);
    for (const role of ['receiver', 'dispatcher', 'attendant', 'receptionist', 'marketer', 'manager']) {
      const permitted = role === 'receptionist' ? departmentId === 'reception'
        : role === 'marketer' ? departmentId === 'marketing'
        : role !== 'manager' && !['marketing', 'office'].includes(departmentId);
      assert.equal(!!roster.readChange({ ...edit, departmentId, role }), permitted, departmentId + ' / ' + role);
    }
  }
});

test('opaque targets, checked versions and allowlisted changes only, with no ambient authority', () => {
  const submitted = { ...move };
  const parsed = roster.readChange(submitted);
  submitted.targetId = 'unrelated';
  assert.deepEqual(parsed, move);
  for (const row of [
    null, {}, { ...edit, subjectId: targetId }, { ...edit, grant: 'manager' }, { ...edit, departmentId: 'office' },
    { ...edit, departmentId: 'other' }, { ...edit, reason: 'free text' }, { ...edit, kind: 'promote' },
    { ...edit, expectedRevision: 0 }, { ...edit, expectedRevision: 1.2 }, { ...edit, validUntil: 200 },
    { ...move, toDepartment: edit.departmentId }, { ...move, toRevision: 0 }, { ...move, toDepartment: 'office' },
    { ...edit, targetId: '' }, { ...edit, targetId: targetId + ' ' }, { ...edit, shiftUntil: 20 },
    { ...edit, shiftUntil: NaN }, { ...edit, shiftFrom: -1 }, { ...edit, shiftFrom: 30.5 }
  ]) assert.equal(roster.readChange(row), null);
});

test('a shift never extends enrollment, transfers require both versions and no-op does not consume a revision', () => {
  const decide = (input: unknown, into: roster.Enrollment | undefined = undefined) => {
    const command = roster.readChange(input);
    assert.ok(command);
    return roster.plan(command, prior, into, 50);
  };
  assert.deepEqual(decide({ ...edit, role: 'attendant' }), { kind: 'unchanged', revision: 8 });
  assert.equal(decide({ ...edit, shiftUntil: 101 }).kind, 'invalid');
  assert.equal(decide({ ...edit, shiftFrom: 9 }).kind, 'invalid');
  assert.equal(decide({ ...edit, shiftUntil: 50 }).kind, 'invalid');
  assert.equal(decide({ ...edit, shiftFrom: 51, shiftUntil: 100 }).kind, 'apply');
  assert.equal(decide({ ...edit, expectedRevision: 9 }).kind, 'conflict');
  assert.equal(decide(move).kind, 'denied');
  assert.equal(decide(move, { ...destination, active: true }).kind, 'conflict');
  assert.equal(decide(move, { ...destination, revision: 3 }).kind, 'conflict');
  const result = decide(move, destination);
  assert.ok(result.kind === 'apply');
  assert.deepEqual(result.changes.map(x => [x.after.departmentId, x.after.active, x.after.revision, x.after.duties]),
    [['housekeeping', false, 9, []], ['maintenance', true, 3, ['assign']]]);
});
