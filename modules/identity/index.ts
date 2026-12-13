// Server-only identity port. Never expose a handle or a scoped principal as a view.
export {
  authorizeSession, endSession, establishStaffSession, inspectSession, lockActiveStaff
} from './infrastructure/sessions.ts';
export type { StaffProof } from './infrastructure/sessions.ts';
