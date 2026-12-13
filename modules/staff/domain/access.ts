export type PropertyDepartment = Readonly<{
  organizationId: string;
  propertyId: string;
  departmentId: string;
}>;

export type Action = Readonly<
  { kind: 'assign'; targetId: string } | { kind: 'accept' | 'fulfill' | 'manage_property' | 'manage_stays' }
>;

type Assignment = PropertyDepartment & Readonly<{
  subjectId: string;
  revision: number;
  permissions: readonly Action['kind'][];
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

export function validInput(scope: PropertyDepartment, action: Action): boolean {
  if (!scope || !text(scope.organizationId) || !text(scope.propertyId) || !text(scope.departmentId)) return false;
  if (action?.kind === 'assign') {
    return text(action.targetId) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(action.targetId);
  }
  return action?.kind === 'accept' || action?.kind === 'fulfill' ||
    action?.kind === 'manage_property' || action?.kind === 'manage_stays';
}

function eligible(
  scope: PropertyDepartment, membership: Membership | undefined, permission: Action['kind'], now: number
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
  const actor = eligible(scope, locked.find(x => x.subjectId === actorId), action.kind, now);
  if (!actor) return null;
  if (action.kind !== 'assign') return { actor, target: null, now };
  const target = eligible(scope, locked.find(x => x.subjectId === action.targetId), 'fulfill', now);
  return target ? { actor, target, now } : null;
}
