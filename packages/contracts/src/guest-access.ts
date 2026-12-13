/** Public desk and guest shapes. A shared room sign is a locator only.
 * The proof field crosses an approved private, no-store transport once per direction.
 * Never include a proof in a URL, saved command, audit, outbox or browser storage. */
export type GuestAttemptV1 = Readonly<{ stayId: string; attemptId: string }>;
export type GuestProofIssueV1 = GuestAttemptV1 & Readonly<{ expectedRevision: number }>;

type DeskFailure = 'denied' | 'invalid' | 'signed_out' | 'step_up' | 'unavailable' | 'unknown';

export type GuestProofResultV1 =
  | Readonly<{ kind: 'issued'; proof: string; expiresAt: number }>
  | Readonly<{ kind: DeskFailure | 'conflict' }>;

export type GuestAttemptResultV1 = Readonly<{
  kind: 'pending' | 'used' | 'invalidated' | 'withdrawn' | DeskFailure;
}>;

export type GuestActivationV1 = Readonly<{ locator: string; proof: string }>;

/** The session handle belongs in a protected cookie only, never in this view. */
export type GuestActivationViewV1 =
  | Readonly<{ version: 1; kind: 'active'; audience: 'guest'; expiresAt: number }>
  | Readonly<{ version: 1; kind: 'signed_out' | 'unavailable' | 'unknown' }>;
