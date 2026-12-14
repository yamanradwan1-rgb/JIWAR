import { reconcileArrival } from './commands.ts';

/** A connection identifies one configured source generation at a single property.
 * stayRef is the desk's own visit id or a source-local stay id, never a room label. */
export type ArrivalScope = Readonly<{ organizationId: string; propertyId: string; connectionId: string }>;
export type ArrivalFact = ArrivalScope & Readonly<{
  contract: 1; stayRef: string; version: number; eventId: string; correlationId: string;
  occurredAt: number; receivedAt: number;
  state: 'scheduled' | 'active' | 'closed'; roomRef: string | null; startsAt: number; endsAt: number;
}>;
type Snapshot = ArrivalScope & Readonly<{ observedAt: number; freshUntil: number }>;
type Position = ArrivalScope & Readonly<{ token: string }>;
type Change = Readonly<{ position: Position; fact: ArrivalFact }>;
type Unconfirmed = Readonly<{ kind: 'stale' | 'manual_review' }>;

/** Comparison only. A missing stay in a complete snapshot is not checkout.
 * A read position is not a durable acknowledgement. Never advance past an
 * unresolved item or use any result here to issue credentials or change a stay. */
export type StaySource = Readonly<{
  readOne(scope: ArrivalScope, stayRef: string, now: number):
    Unconfirmed | { kind: 'missing' } | { kind: 'found'; fact: ArrivalFact };
  changes(scope: ArrivalScope, after: Position | null, limit: number, now: number):
    Unconfirmed | { kind: 'unsupported' } | { kind: 'page'; items: readonly Change[]; more: boolean };
}>;

const review = Object.freeze({ kind: 'manual_review' } as const);
const id = (value: string) => typeof value === 'string' && value.length > 0 &&
  value.length <= 160 && value.trim() === value;
const instant = (n: number) => Number.isSafeInteger(n) && n >= 0;
function same(a: ArrivalScope, b: ArrivalScope) {
  return a.organizationId === b.organizationId && a.propertyId === b.propertyId && a.connectionId === b.connectionId;
}

function valid(scope: ArrivalScope, fact: ArrivalFact) {
  return same(scope, fact) && id(scope.organizationId) && id(scope.propertyId) && id(scope.connectionId) &&
    fact.contract === 1 && id(fact.stayRef) && id(fact.eventId) && id(fact.correlationId) &&
    Number.isSafeInteger(fact.version) && fact.version > 0 &&
    instant(fact.occurredAt) && instant(fact.receivedAt) && instant(fact.startsAt) &&
    instant(fact.endsAt) && fact.startsAt < fact.endsAt &&
    (fact.state === 'scheduled' || fact.state === 'active' || fact.state === 'closed') &&
    (fact.roomRef === null ? fact.state !== 'active' : id(fact.roomRef));
}

// Derive the identity of the proposed change here, excluding local receipt
// time so a repeated delivery of one event does not become a second action.
function identity(fact: ArrivalFact) {
  const { version, eventId, correlationId, occurredAt, roomRef, state, startsAt, endsAt } = fact;
  return { version, eventId, fingerprint: JSON.stringify([correlationId, occurredAt, roomRef, state, startsAt, endsAt]) };
}

export function compareArrival(scope: ArrivalScope, previous: ArrivalFact | null, fact: ArrivalFact,
  locallyClosed: boolean) {
  if (!valid(scope, fact) || (previous && (!valid(scope, previous) || previous.stayRef !== fact.stayRef)))
    return 'manual_review';
  const closed = locallyClosed || previous?.state === 'closed';
  const decision = reconcileArrival(previous && identity(previous), identity(fact), closed);
  if (closed && decision !== 'duplicate') return 'manual_review';
  if (decision === 'propose' && previous?.state === 'active' && fact.state === 'scheduled') return 'manual_review';
  return decision;
}

function copy(fact: ArrivalFact): ArrivalFact {
  const { organizationId, propertyId, connectionId, contract, stayRef, version, eventId, correlationId,
    occurredAt, receivedAt, state, roomRef, startsAt, endsAt } = fact;
  return Object.freeze({ organizationId, propertyId, connectionId, contract, stayRef, version, eventId, correlationId,
    occurredAt, receivedAt, state, roomRef, startsAt, endsAt });
}

// These are fixed, complete, bounded laboratory samples. Neither adapter
// reads a provider, silently falls back, nor derives its snapshot from a feed.
function source(snapshot: Snapshot, current: readonly ArrivalFact[],
  feed?: Readonly<{ cutId: string; changes: readonly ArrivalFact[] }>): StaySource {
  const { organizationId, propertyId, connectionId, observedAt, freshUntil } = snapshot;
  const selected = { organizationId, propertyId, connectionId };
  const ready = (scope: ArrivalScope, now: number) => {
    if (!same(scope, selected) || !id(organizationId) || !id(propertyId) || !id(connectionId) ||
        !instant(observedAt) || !instant(freshUntil) || observedAt >= freshUntil) return review;
    if (!instant(now) || now < observedAt || now >= freshUntil) return { kind: 'stale' } as const;
  };
  const matches = (f: ArrivalFact) => valid(selected, f) && f.receivedAt <= observedAt;
  const facts = new Map(current.map(f => [f.stayRef, copy(f)]));
  const consistent = facts.size === current.length && current.every(matches);
  const positions = new Map<string, number>();
  const entries = feed?.changes.map((f, i) => {
    // A delivery offset is valid only within this immutable cut. Clock or
    // event ID alone cannot identify a corrected or replaced sample.
    const token = JSON.stringify([feed.cutId, observedAt, i + 1, f.eventId]);
    positions.set(token, i + 1);
    return Object.freeze({ position: Object.freeze({ ...selected, token }), fact: copy(f) });
  });
  return {
    readOne(scope, stayRef, now) {
      const issue = ready(scope, now);
      if (issue) return issue;
      if (!consistent || !id(stayRef)) return review;
      const fact = facts.get(stayRef);
      return fact ? { kind: 'found', fact } : { kind: 'missing' };
    },
    changes(scope, after, limit, now) {
      const issue = ready(scope, now);
      if (issue) return issue;
      if (!feed || !entries) return { kind: 'unsupported' };
      if (!id(feed.cutId)) return review;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50 || (after && !same(selected, after))) return review;
      const start = after === null ? 0 : positions.get(after.token);
      if (start === undefined) return review;
      const items = entries.slice(start, start + limit);
      if (!items.every(item => matches(item.fact))) return review;
      return { kind: 'page', items, more: start + items.length < entries.length };
    },
  };
}

/** Already authorized desk observations; this adapter has no external change stream. */
export function manualArrivals(snapshot: Snapshot, current: readonly ArrivalFact[]) {
  return source(snapshot, current);
}

/** Independent synthetic reference and changes in delivery order. Select a
 * fresh, opaque cutId for each replacement, including same-clock corrections. */
export function fakeArrivals(snapshot: Snapshot & Readonly<{ cutId: string }>,
  current: readonly ArrivalFact[], changes: readonly ArrivalFact[]) {
  return source(snapshot, current, { cutId: snapshot.cutId, changes });
}
