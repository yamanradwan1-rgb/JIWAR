import type { ServiceDepartmentV1 } from './service-catalog.ts';

/** Manual staff follow-up only. The host supplies the property and department.
 * No identity, grant, room, task state, policy or free-form note in this view. */
export type FollowUpQueryV1 =
  | Readonly<{ kind: 'list' }>
  | Readonly<{ kind: 'acknowledge' | 'receipt'; alertId: string; operationId: string }>;

export type FollowUpAlertV1 = Readonly<{
  alertId: string;
  reference: string;
  department: ServiceDepartmentV1;
  reason: 'acceptance_due' | 'follow_up_due' | 'intervention';
  dueAt: number;
}>;

export type FollowUpResultV1 =
  | Readonly<{ kind: 'alerts'; asOf: number; validUntil: number; more: boolean; items: readonly FollowUpAlertV1[] }>
  | Readonly<{ kind: 'acknowledged'; alertId: string; recordedAt: number }>
  | Readonly<{ kind: 'not_recorded' | 'stale' | 'disabled' | 'invalid' | 'denied' | 'signed_out'
      | 'step_up' | 'unavailable' | 'unknown' }>;
