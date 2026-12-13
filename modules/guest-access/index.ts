// Server-only. The proof and opaque handle are never public page fields.
export { issueGuestProof, inspectGuestProof, withdrawGuestProof } from './infrastructure/reception.ts';
export { activateGuest, inspectGuestAccess, withGuestAccess, lockGuestAccess } from './infrastructure/guest.ts';
export type { GuestAccess } from './infrastructure/guest.ts';
