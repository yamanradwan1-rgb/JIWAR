import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareArrival, fakeArrivals, manualArrivals,
  type ArrivalFact, type ArrivalScope, type StaySource,
} from '../../modules/stays/index.ts';

const scope: ArrivalScope = { organizationId: 'sea', propertyId: 'ridge', connectionId: 'desk.1' };
const alternate = [
  { ...scope, organizationId: 'lake' }, { ...scope, propertyId: 'park' }, { ...scope, connectionId: 'desk.2' },
];
const snapshot = { ...scope, cutId: 'sample-1', observedAt: 120, freshUntil: 130 };
const first: ArrivalFact = {
  ...scope, contract: 1, stayRef: 'visit-7', roomRef: 'east', state: 'active', startsAt: 100, endsAt: 500,
  eventId: 'start', version: 1, occurredAt: 100, receivedAt: 110, correlationId: 'a',
};
const moved: ArrivalFact = {
  ...first, eventId: 'move', version: 2, roomRef: 'west', occurredAt: 103, receivedAt: 115, correlationId: 'b',
};
const closed: ArrivalFact = {
  ...moved, eventId: 'close', version: 3, state: 'closed', endsAt: 116, occurredAt: 116,
  receivedAt: 119, correlationId: 'c',
};
const feed = [first, moved, closed];
const sources = [
  (facts: readonly ArrivalFact[]) => manualArrivals(snapshot, facts),
  (facts: readonly ArrivalFact[]) => fakeArrivals(snapshot, facts, feed),
];

test('same scoped one-stay contract for desk and fake, without PII, commands or implicit grants', () => {
  for (const open of sources) {
    const input = { ...closed, guestName: 'unused' };
    const source: StaySource = open([input]);
    input.roomRef = 'after-snapshot';
    const answer = source.readOne(scope, first.stayRef, 120);
    assert.deepEqual(answer, { kind: 'found', fact: closed });
    assert.ok(answer.kind === 'found' && Object.isFrozen(answer.fact));
    assert.equal(source.readOne(scope, 'absent', 129).kind, 'missing');
    for (const now of [119, 130, NaN]) assert.equal(source.readOne(scope, 'absent', now).kind, 'stale');
    for (const other of alternate) {
      assert.equal(source.readOne(other, first.stayRef, 126).kind, 'manual_review');
      assert.equal(open([{ ...first, ...other }]).readOne(scope, first.stayRef, 126).kind, 'manual_review');
    }
    assert.equal(open([first, moved]).readOne(scope, first.stayRef, 120).kind, 'manual_review');
    assert.deepEqual(Object.keys(source).sort(), ['changes', 'readOne']);
  }
});

test('manual paging is unsupported; a page is bounded and its position cannot cross property or connection', () => {
  assert.deepEqual(manualArrivals(snapshot, [closed]).changes(scope, null, 1, 120), { kind: 'unsupported' });
  const fake = fakeArrivals(snapshot, [closed], feed);
  for (const size of [0, 1.5, 51, 1e9]) assert.equal(fake.changes(scope, null, size, 120).kind, 'manual_review');
  const start = fake.changes(scope, null, 2, 120);
  assert.ok(start.kind === 'page' && start.more && start.items.length === 2);
  assert.deepEqual(start.items.map(x => x.fact), [first, moved]);
  const position = start.items[1]!.position;
  for (const other of alternate) {
    assert.equal(fake.changes(other, position, 2, 120).kind, 'manual_review');
    assert.equal(fakeArrivals({ ...snapshot, ...other }, [], feed.map(f => ({ ...f, ...other })))
      .changes(other, position, 2, 120).kind, 'manual_review');
  }
  assert.equal(fake.changes(scope, position, 2, 130).kind, 'stale');
  assert.equal(fake.changes(scope, { ...position, token: 'unrecognized' }, 1, 120).kind, 'manual_review');
  const last = fake.changes(scope, position, 2, 120);
  assert.ok(last.kind === 'page' && !last.more && last.items.length === 1);
  assert.deepEqual(last.items[0]!.fact, closed);
  assert.deepEqual(fake.changes(scope, last.items[0]!.position, 1, 121), { kind: 'page', items: [], more: false });
  assert.deepEqual(fake.changes(scope, position, 2, 120), last);
});

test('a replaced sample cannot reuse a position even with the same event ids and clock', () => {
  const firstPage = fakeArrivals(snapshot, [closed], feed).changes(scope, null, 1, 120);
  assert.ok(firstPage.kind === 'page');
  const bookmark = firstPage.items[0]!.position;
  const revised = [{ ...first, roomRef: 'another' }, moved, closed];
  // Two different immutable cuts may be recorded in the same millisecond.
  for (const observedAt of [120, 121]) {
    const next = { ...snapshot, cutId: 'sample-2', observedAt };
    const later = fakeArrivals(next, [closed], revised);
    assert.deepEqual(later.changes(scope, bookmark, 2, 123), { kind: 'manual_review' });
    assert.equal(later.changes(scope, null, 1, 123).kind, 'page');
  }
  assert.equal(fakeArrivals({ ...snapshot, cutId: '' }, [closed], feed)
    .changes(scope, null, 1, 123).kind, 'manual_review');
});

test('snapshot independent from event order, first discontinuity stops progress for review', () => {
  const orders = [[first,moved,closed], [first,closed,moved], [moved,first,closed],
    [moved,closed,first], [closed,first,moved], [closed,moved,first], [first,closed]];
  for (const changes of orders) {
    const src = fakeArrivals(snapshot, [closed], changes);
    const page = src.changes(scope, null, 5, 127);
    assert.ok(page.kind === 'page');
    let previous: ArrivalFact | null = null;
    for (const { fact } of page.items) {
      const verdict = compareArrival(scope, previous, fact, false);
      if (verdict === 'manual_review') break;
      assert.equal(verdict, 'propose');
      assert.equal(compareArrival(scope, fact, { ...fact, receivedAt: 120 }, false), 'duplicate');
      previous = fact;
    }
    const reference = src.readOne(scope, first.stayRef, 127);
    assert.ok(reference.kind === 'found' && reference.fact.state === 'closed');
    assert.equal(previous?.state === 'closed', changes === orders[0]);
  }
});

test('a version cannot change meaning; old arrivals, other stays and late extensions never resurrect a stay', () => {
  assert.equal(compareArrival(scope, moved, first, false), 'stale');
  assert.equal(compareArrival(scope, moved, { ...moved, roomRef: 'other' }, false), 'manual_review');
  assert.equal(compareArrival(scope, moved, { ...closed, stayRef: 'visit-8' }, false), 'manual_review');
  assert.equal(compareArrival(scope, closed, first, false), 'manual_review');
  assert.equal(compareArrival(scope, closed, { ...first, eventId: 'reopen', version: 4 }, false), 'manual_review');
  assert.equal(compareArrival(scope, first, moved, true), 'manual_review');
  for (const other of alternate) assert.equal(compareArrival(scope, { ...first, ...other }, moved, false), 'manual_review');
  for (const patch of [{ version: 0 }, { endsAt: 90 }, { roomRef: null }, { eventId: ' ' }, { receivedAt: 123 }]) {
    const bad = { ...first, ...patch };
    assert.equal(fakeArrivals(snapshot, [bad], [bad]).readOne(scope, bad.stayRef, 120).kind, 'manual_review');
    assert.equal(fakeArrivals(snapshot, [bad], [bad]).changes(scope, null, 1, 120).kind, 'manual_review');
  }
  const planned = { ...first, roomRef: null, state: 'scheduled' } as const;
  assert.equal(manualArrivals(snapshot, [planned]).readOne(scope, first.stayRef, 120).kind, 'found');
});
