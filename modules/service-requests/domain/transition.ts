type DepartmentScope = Readonly<{
  organizationId: string;
  propertyId: string;
  departmentId: string;
}>;

type Permission = 'assign' | 'accept' | 'fulfill';
type StaffGrant = DepartmentScope & Readonly<{
  subjectId: string;
  onDuty: boolean;
  permissions: readonly Permission[];
}>;

export type RequestState = DepartmentScope & Readonly<{
  reference: string;
  version: number;
  status: 'new' | 'accepted' | 'in_progress' | 'completed';
  assignedTo: string | null;
  firstAcceptedAt: number | null;
}>;

export type StaffCommand = Readonly<{ expectedVersion: number } & (
  | { type: 'assign'; targetId: string; reason?: string }
  | { type: 'accept' }
  | { type: 'start' }
  | { type: 'complete'; delivered: boolean }
)>;

export type StaffFacts = Readonly<{
  actor: StaffGrant | null;
  target: StaffGrant | null;
  now: number;
  deliveryAllowed: boolean;
}>;

export type StaffDecision =
  | { kind: 'advance'; next: RequestState }
  | { kind: 'denied'; reason: 'not_authorized' | 'invalid_transition' }
  | { kind: 'stale'; version: number; assignedTo: string | null };

function permits(scope: DepartmentScope, staff: StaffGrant | null, permission: Permission): staff is StaffGrant {
  return !!staff && staff.onDuty && staff.permissions.includes(permission) &&
    staff.organizationId === scope.organizationId && staff.propertyId === scope.propertyId &&
    staff.departmentId === scope.departmentId;
}

/** A proposal only. The adapter must still condition the write on version and grants. */
export function decideStaffCommand(
  current: RequestState, command: StaffCommand, facts: StaffFacts
): StaffDecision {
  const { actor, target, now } = facts;
  const required = command.type === 'start' || command.type === 'complete' ? 'fulfill' : command.type;
  if (!permits(current, actor, required) || (required === 'fulfill' && current.assignedTo !== actor.subjectId)) {
    return { kind: 'denied', reason: 'not_authorized' };
  }
  if (current.version !== command.expectedVersion) {
    return { kind: 'stale', version: current.version, assignedTo: current.assignedTo };
  }
  const invalid = { kind: 'denied', reason: 'invalid_transition' } as const;
  const version = current.version + 1;
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(version) || current.status === 'completed' ||
      (current.status === 'new') !== (current.firstAcceptedAt === null) ||
      (current.firstAcceptedAt !== null &&
        (!Number.isSafeInteger(current.firstAcceptedAt) || now < current.firstAcceptedAt))) return invalid;

  switch (command.type) {
    case 'assign':
      if (!permits(current, target, 'fulfill') || command.targetId !== target.subjectId) {
        return { kind: 'denied', reason: 'not_authorized' };
      }
      if (current.status === 'in_progress' || current.assignedTo === command.targetId ||
          (current.assignedTo !== null && !command.reason?.trim())) return invalid;
      return { kind: 'advance', next: { ...current, version, assignedTo: command.targetId } };
    case 'accept':
      if (current.status !== 'new') return invalid;
      return { kind: 'advance', next: { ...current, version, status: 'accepted', firstAcceptedAt: now } };
    case 'start':
      if (current.status !== 'accepted' || !facts.deliveryAllowed) return invalid;
      return { kind: 'advance', next: { ...current, version, status: 'in_progress' } };
    case 'complete':
      if (current.status !== 'in_progress' || !command.delivered || !facts.deliveryAllowed) return invalid;
      return { kind: 'advance', next: { ...current, version, status: 'completed' } };
  }
}
