export type PropertyDepartment = Readonly<{
  organizationId: string;
  propertyId: string;
  departmentId: string;
}>;

export type Action = Readonly<
  { kind: 'supervise' | 'manage_menu' } |
  { kind: 'assign'; targetId: string } |
  { kind: 'accept' | 'fulfill' | 'manage_property' | 'manage_stays' | 'manage_staff' | 'manage_campaigns' | 'queue' } |
  PropertyDepartment & { kind: 'queued_delivery'; recipientId: string; expectedRevision: number }
>;

export type Permission = Exclude<Action['kind'], 'queue' | 'queued_delivery' | 'supervise' | 'manage_menu'>;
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
// Server-locked responsibilities, never roster permissions.
type Appointment = PropertyDepartment & Readonly<{
  subjectId: string;
  subjectVersion: number;
  membershipRevision: number;
  appointmentRevision: number;
  active: boolean;
  validFrom: number;
  validUntil: number;
}>;
// An untagged existing appointment is a service appointment only.
export type SupervisorAppointment = Appointment & Readonly<{ kind?: 'supervise' }>;
export type MenuEditorAppointment = Appointment & Readonly<{ kind: 'manage_menu' }>;
type Stamp = Readonly<{
  appointmentRevision: number;
  subjectVersion: number;
  /** Nonrenewable display ceiling, never a grant. The transaction adapter
   * intersects this scope deadline with session expiry and recent MFA. */
  validUntil: number;
}>;
export type ServiceSupervisor = Stamp;
export type MenuEditor = Stamp;
export type Access = Readonly<{
  actor: Grant; target: Grant | null; now: number; supervisor?: ServiceSupervisor; menuEditor?: MenuEditor;
}>;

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
  if (action?.kind === 'supervise' || action?.kind === 'manage_menu') {
    const eligible = action.kind === 'supervise' ? serviceDepartment(scope.departmentId) : scope.departmentId === 'food-beverage';
    return eligible && Object.hasOwn(action, 'kind') && Reflect.ownKeys(action).length === 1;
  }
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

function currentGrant(
  scope: PropertyDepartment, membership: Membership | undefined, now: number
): Grant | null {
  if (!membership) return null;
  const { organizationId, propertyId, departmentId, subjectId, permissions, revision,
    validFrom, validUntil, shiftFrom, shiftUntil } = membership;
  if (scope.organizationId !== organizationId || scope.propertyId !== propertyId || scope.departmentId !== departmentId ||
      ![revision, validFrom, validUntil, shiftFrom, shiftUntil, now].every(Number.isSafeInteger) || revision < 1 ||
      validFrom > now || now >= validUntil || shiftFrom > now || now >= shiftUntil) return null;
  return { organizationId, propertyId, departmentId, subjectId, permissions, revision, onDuty: true };
}

function eligible(
  scope: PropertyDepartment, membership: Membership | undefined, permission: Permission, now: number
): Grant | null {
  const grant = currentGrant(scope, membership, now);
  return grant?.permissions.includes(permission) ? grant : null;
}

function appointmentAccess(
  scope: PropertyDepartment, current: Membership, now: number, appointment: SupervisorAppointment | MenuEditorAppointment
): Access | null {
  const actor = currentGrant(scope, current, now);
  if (!actor || appointment.active !== true ||
      appointment.organizationId !== actor.organizationId || appointment.propertyId !== actor.propertyId ||
      appointment.departmentId !== actor.departmentId || appointment.subjectId !== actor.subjectId ||
      appointment.membershipRevision !== actor.revision) return null;
  const { subjectVersion, appointmentRevision, validFrom, validUntil } = appointment;
  if (![subjectVersion, appointmentRevision, validFrom, validUntil].every(Number.isSafeInteger) ||
      subjectVersion < 1 || appointmentRevision < 1 || validFrom < 0 || validFrom > now || now >= validUntil) return null;
  const stamp = {
    subjectVersion, appointmentRevision, validUntil: Math.min(validUntil, current.validUntil, current.shiftUntil)
  };
  return appointment.kind === 'manage_menu' ? { actor, target: null, now, menuEditor: stamp }
    : { actor, target: null, now, supervisor: stamp };
}

/** Active memberships only, held under lock for the duration of the authorized operation. */
export function resolve(
  scope: PropertyDepartment, actorId: string, action: Action, locked: readonly Membership[], now: number,
  appointment: SupervisorAppointment | MenuEditorAppointment | null = null
): Access | null {
  const current = locked.find(x => x.subjectId === actorId);
  if (!validInput(scope, action) || !current) return null;
  if (action.kind === 'supervise' || action.kind === 'manage_menu') {
    if (locked.length !== 1 || !appointment || (appointment.kind === undefined ? 'supervise' : appointment.kind) !== action.kind) return null;
    return appointmentAccess(scope, current, now, appointment);
  }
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
