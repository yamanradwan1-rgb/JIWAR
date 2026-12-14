import type { ServiceDepartmentV1 } from './service-catalog.ts';
import type { ServiceRequestStatusV1 as Status } from './service-request.ts';

type Ref = Readonly<{ reference: string }>;
type Order = Ref & Readonly<{ createdAt: number }>;
type Item = Readonly<{ title: Readonly<{ ar: string; en: string }>; quantity: number }>;
type Failure = Readonly<{ kind: 'invalid' | 'denied' | 'signed_out' | 'step_up' | 'unavailable' }>;

export type StaffTaskV1 = Ref & Readonly<{ operationId: string; expectedVersion: number } & (
  | { type: 'assign'; targetId: string; targetRevision: number; reason?: 'coverage' | 'rotation' | 'leave' | 'correction' }
  | { type: 'accept' | 'start' }
  | { type: 'complete'; delivered: true }
)>;
export type StaffTaskResultV1 =
  | Failure
  | Readonly<{ kind: 'unknown' | 'invalid_transition' | 'conflict' | 'review_required' }>
  | Readonly<{ kind: 'stale'; version: number; assignedTo: string | null }>
  | Readonly<{ kind: 'changed' | 'replayed'; reference: string; version: number; status: Status }>;

export type QueueQueryV1 = Readonly<{
  limit?: number; before?: Order; status?: Status; reference?: string; includeHistory?: never;
}>;
export type QueueHistoryQueryV1 = Ref & Readonly<{
  includeHistory: true; limit?: never; before?: never; status?: never;
}>;
export type QueueReadV1 = QueueQueryV1 | QueueHistoryQueryV1;

// The authorized parent is the only correlation handle. Steps contain no
// operation, identity, note, room or client-selected routing data.
export type StaffHistoryStepV1 = Readonly<{
  version: number; action: 'submitted' | 'assign' | 'accept' | 'start' | 'complete';
  actor: 'guest' | 'staff'; at: number; status: Status; department: ServiceDepartmentV1;
}>;
export type StaffHistoryV1 = Readonly<{
  version: number; earlier: boolean; steps: readonly StaffHistoryStepV1[];
}>;

export type QueueItemV1 = Order & Readonly<{ version: number; status: Status }> & (
  | Readonly<{ kind: 'review_required' }>
  | Item & Readonly<{ kind: 'task'; room: string; note: string | null; assignedTo: string | null;
      assignedToMe: boolean; assignmentCurrent: boolean; firstAcceptedAt: number | null;
      history?: StaffHistoryV1 }>
);
export type QueueResultV1 = Failure | Readonly<{
  kind: 'queue'; asOf: number; items: readonly QueueItemV1[]; more: boolean;
  operations: readonly ('assign' | 'accept' | 'fulfill')[];
}>;

export type AssigneeQueryV1 = Readonly<{ limit?: number; afterId?: string }>;
export type AssigneeResultV1 = Failure | Readonly<{
  kind: 'assignees'; asOf: number; items: readonly Readonly<{ targetId: string; targetRevision: number }>[]; more: boolean;
}>;

export type ServiceActivityQueryV1 = Ref | Readonly<{ kind: 'recent' }>;
export type RecentServiceV1 = Order & Item & Readonly<{ status: Status }>;
export type ServiceActivityV1 = Failure
  | Readonly<{ kind: 'recent'; asOf: number; more: boolean; items: readonly RecentServiceV1[] }>
  | Ref & Item & Readonly<{
  kind: 'activity'; asOf: number; status: Status; version: number; totalMinor: number; currency: string;
  history: readonly Readonly<{ status: Status; at: number }>[];
}>;
