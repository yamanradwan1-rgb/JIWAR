export type PropertyDepartment = Readonly<{
  organizationId: string;
  propertyId: string;
  departmentId: string;
}>;

export type Action = Readonly<
  { kind: 'assign'; targetId: string } |
  { kind: 'accept' | 'fulfill' | 'manage_property' | 'manage_stays' | 'manage_staff' | 'manage_campaigns' | 'queue' } |
  PropertyDepartment & { kind: 'queued_delivery'; recipientId: string; expectedRevision: number }
>;

export type Permission = Exclude<Action['kind'], 'queue' | 'queued_delivery'>;
export type ServiceDuty = Extract<Permission, 'assign' | 'accept' | 'fulfill'>;

type Assignment = PropertyDepartment & Readonly<{
  subjectId: string;
  revision: number;
  permissions: readonly Permission[];
}>;

export type Membership = Assignment & Readonly<{
  validFrom: number;
  validUntil: number;
  shiftFrom: number;
  shiftUntil: number;
}>;

export type Grant = Assignment & Readonly<{ onDuty: true }>;
export type Access = Readonly<{ actor: Grant; target: Grant | null; now: number }>;

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 &&
    !value.includes('\0') && !/[\uD800-\uDFFF]/u.test(value);
}

export function staffId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
}

export function serviceDepartment(id: string) {
  return ['housekeeping', 'reception', 'maintenance', 'food-beverage'].includes(id);
}

export function serviceDuty(permission: Permission): permission is ServiceDuty {
  return permission === 'assign' || permission === 'accept' || permission === 'fulfill';
}

export function validInput(scope: PropertyDepartment, action: Action): boolean {
  if (!scope || !text(scope.organizationId) || !text(scope.propertyId) || !text(scope.departmentId)) return false;
  if (action?.kind === 'assign') return staffId(action.targetId);
  if (action?.kind === 'manage_staff') return scope.departmentId === 'office';
  if (action?.kind === 'manage_campaigns') return scope.departmentId === 'marketing';
  if (action?.kind === 'queue') return serviceDepartment(scope.departmentId);
  // The same person and revision can be active in two different queues.
  // Match the durable event's coordinates, not just the currently selected assignment.
  if (action?.kind === 'queued_delivery') return serviceDepartment(scope.departmentId) &&
    action.organizationId === scope.organizationId && action.propertyId === scope.propertyId &&
    action.departmentId === scope.departmentId &&
    staffId(action.recipientId) && Number.isSafeInteger(action.expectedRevision) && action.expectedRevision > 0;
  return action?.kind === 'accept' || action?.kind === 'fulfill' ||
    action?.kind === 'manage_property' || action?.kind === 'manage_stays';
}

function eligible(
  scope: PropertyDepartment, membership: Membership | undefined, permission: Permission, now: number
): Grant | null {
  if (!membership) return null;
  const { organizationId, propertyId, departmentId, subjectId, permissions, revision,
    validFrom, validUntil, shiftFrom, shiftUntil } = membership;
  if (scope.organizationId !== organizationId || scope.propertyId !== propertyId || scope.departmentId !== departmentId ||
      ![revision, validFrom, validUntil, shiftFrom, shiftUntil, now].every(Number.isSafeInteger) || revision < 1 ||
      validFrom > now || now >= validUntil || shiftFrom > now || now >= shiftUntil ||
      !permissions.includes(permission)) return null;
  return { organizationId, propertyId, departmentId, subjectId, permissions, revision, onDuty: true };
}

/** Active memberships only, held under lock for the duration of the authorized operation. */
export function resolve(
  scope: PropertyDepartment, actorId: string, action: Action, locked: readonly Membership[], now: number
): Access | null {
  const current = locked.find(x => x.subjectId === actorId);
  if (!validInput(scope, action) || !current) return null;
  if (action.kind === 'queued_delivery' &&
    (action.recipientId !== actorId || action.expectedRevision !== current.revision)) return null;
  const permission = action.kind === 'queue' || action.kind === 'queued_delivery'
    ? current.permissions.find(serviceDuty) : action.kind;
  if (!permission) return null;
  const actor = eligible(scope, current, permission, now);
  if (!actor) return null;
  if (action.kind !== 'assign') return { actor, target: null, now };
  const target = eligible(scope, locked.find(x => x.subjectId === action.targetId), 'fulfill', now);
  return target ? { actor, target, now } : null;
}
