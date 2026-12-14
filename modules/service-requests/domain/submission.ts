export type GuestScope = Readonly<{
  organizationId: string;
  propertyId: string;
  stayId: string;
  subjectId: string;
}>;

export type SubmissionIntent = Readonly<{
  operationKey: string;
  draftId: string;
  draftRevision: number;
  serviceId: string;
  reviewRevision: string;
  quantity: number;
  note?: string;
}>;

// A catalog route may already have evaluated local hours and coverage
// against the locked database instant. Do not invent a closing time or
// reuse a point-in-time answer at a later authorization check.
type Availability =
  | { opensAt: number; closesAt: number; checkedOpenAt?: never }
  | { checkedOpenAt: number; opensAt?: never; closesAt?: never };

type Offer = Readonly<Availability & {
  serviceId: string;
  reviewRevision: string;
  departmentId: string;
  staffed: boolean;
  maxQuantity: number;
  maxNoteUnits: number;
  unitPriceMinor: number;
  currency: string;
}>;

export type SubmissionSnapshot = Readonly<{
  serviceId: string;
  reviewRevision: string;
  quantity: number;
  note?: string;
  departmentId: string;
  createdAt: number;
  unitPriceMinor: number;
  totalMinor: number;
  currency: string;
}>;

/** Immutable original submission, not the mutable staff-facing request. */
export type RecordedSubmission = Readonly<{
  scope: GuestScope;
  intent: SubmissionIntent;
  reference: string;
  unitPriceMinor: number;
  totalMinor: number;
  currency: string;
}>;

// Time windows are epoch milliseconds resolved by the property policy, not client local time.
export type AuthorizedSubmissionFacts = Readonly<{
  grant: { scope: GuestScope; validFrom: number; validUntil: number } | null;
  now: number;
  draft: { id: string; revision: number } | null;
  offer: Offer | null;
  byKey: RecordedSubmission | null;
  byDraft: RecordedSubmission | null;
}>;

export type SubmissionDecision =
  | { kind: 'record'; snapshot: SubmissionSnapshot }
  | { kind: 'denied'; reason: 'not_authorized' | 'unavailable' | 'invalid' }
  | { kind: 'review_required' }
  | { kind: 'conflict' }
  | { kind: 'repeat'; original: RecordedSubmission; bindKey: boolean };

function sameScope(a: GuestScope, b: GuestScope): boolean {
  return a.organizationId === b.organizationId && a.propertyId === b.propertyId &&
    a.stayId === b.stayId && a.subjectId === b.subjectId;
}

// An alternative transport key for the same reviewed draft is not a second request.
function sameIntent(a: SubmissionIntent, b: SubmissionIntent): boolean {
  return a.draftId === b.draftId && a.draftRevision === b.draftRevision &&
    a.serviceId === b.serviceId && a.reviewRevision === b.reviewRevision &&
    a.quantity === b.quantity && a.note === b.note;
}

export function currentGrant(
  scope: GuestScope, { grant, now }: Pick<AuthorizedSubmissionFacts, 'grant' | 'now'>
): boolean {
  return !!grant && sameScope(scope, grant.scope) && Number.isSafeInteger(now) &&
    grant.validFrom <= now && now < grant.validUntil;
}

export function decideSubmission(
  scope: GuestScope, input: SubmissionIntent, facts: AuthorizedSubmissionFacts
): SubmissionDecision {
  const { now, draft, offer } = facts;
  if (!currentGrant(scope, facts)) return { kind: 'denied', reason: 'not_authorized' };
  // A revoked stay cannot read history. A valid retry must not silently reprice.
  const { byKey, byDraft } = facts;
  const original = byKey ?? byDraft;
  if (original) {
    for (const existing of [byKey, byDraft]) {
      if (existing && !sameScope(scope, existing.scope)) return { kind: 'denied', reason: 'not_authorized' };
    }
    if (!sameIntent(input, original.intent) ||
        (byDraft && (original.reference !== byDraft.reference || !sameIntent(input, byDraft.intent)))) {
      return { kind: 'conflict' };
    }
    return { kind: 'repeat', original, bindKey: !byKey };
  }
  if (!offer || offer.serviceId !== input.serviceId || !offer.staffed ||
      !offer.departmentId.trim() || !(offer.checkedOpenAt === undefined
        ? offer.opensAt <= now && now < offer.closesAt
        : offer.checkedOpenAt === now)) {
    return { kind: 'denied', reason: 'unavailable' };
  }
  if (!draft || draft.id !== input.draftId || draft.revision !== input.draftRevision ||
      offer.reviewRevision !== input.reviewRevision) {
    return { kind: 'review_required' };
  }
  const totalMinor = offer.unitPriceMinor * input.quantity;
  if (!Number.isSafeInteger(offer.unitPriceMinor) || offer.unitPriceMinor < 0 ||
      !Number.isSafeInteger(totalMinor) || !/^[A-Z]{3}$/.test(offer.currency) ||
      !Number.isSafeInteger(offer.maxQuantity) || offer.maxQuantity < 1 ||
      !Number.isSafeInteger(offer.maxNoteUnits) || offer.maxNoteUnits < 0) {
    return { kind: 'denied', reason: 'unavailable' };
  }
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > offer.maxQuantity ||
      (input.note?.length ?? 0) > offer.maxNoteUnits) {
    return { kind: 'denied', reason: 'invalid' };
  }
  return { kind: 'record', snapshot: {
    serviceId: offer.serviceId, reviewRevision: offer.reviewRevision,
    quantity: input.quantity, ...(input.note === undefined ? {} : { note: input.note }),
    departmentId: offer.departmentId, createdAt: now,
    unitPriceMinor: offer.unitPriceMinor, totalMinor, currency: offer.currency
  } };
}
