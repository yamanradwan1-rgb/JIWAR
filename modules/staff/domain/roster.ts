import { serviceDepartment, staffId } from './access.ts';
import type { ServiceDuty } from './access.ts';

export const departmentLabels = {
  office: { en: 'Management', ar: 'الإدارة' },
  reception: { en: 'Reception', ar: 'الاستقبال' },
  housekeeping: { en: 'Housekeeping', ar: 'التدبير الفندقي' },
  maintenance: { en: 'Maintenance', ar: 'الصيانة' },
  'food-beverage': { en: 'Food and beverage', ar: 'الأغذية والمشروبات' },
  marketing: { en: 'Marketing', ar: 'التسويق' },
} as const;

type Department = Exclude<keyof typeof departmentLabels, 'office'>;
type Duty = ServiceDuty | 'manage_stays' | 'manage_campaigns';
type Reason = 'coverage' | 'rotation' | 'leave' | 'ended';
type Role = 'dispatcher' | 'receiver' | 'attendant' | 'receptionist' | 'marketer';
type Shift = Readonly<{ shiftFrom: number; shiftUntil: number }>;
type Edit = Readonly<{ role: Role }> & Shift;
type Change = Readonly<{
  targetId: string; departmentId: Department; expectedRevision: number; reason: Reason;
}> & (
  { kind: 'withdraw' } |
  { kind: 'change' } & Edit |
  { kind: 'move'; toDepartment: Department; toRevision: number } & Edit
);

export type Enrollment = Shift & Readonly<{
  departmentId: Department; revision: number; active: boolean;
  validFrom: number; validUntil: number; duties: readonly Duty[];
}>;

type Decision =
  | { kind: 'denied' | 'conflict' | 'invalid' }
  | { kind: 'unchanged'; revision: number }
  | { kind: 'apply'; changes: { before: Enrollment; after: Enrollment }[] };

const duties: Record<Role, Duty> = {
  dispatcher: 'assign', receiver: 'accept', attendant: 'fulfill',
  receptionist: 'manage_stays', marketer: 'manage_campaigns'
};

export function editable(value: unknown): value is Department {
  return typeof value === 'string' && value !== 'office' && Object.hasOwn(departmentLabels, value);
}

function permitted(departmentId: Department, role: unknown): role is Role {
  if (role === 'receptionist') return departmentId === 'reception';
  if (role === 'marketer') return departmentId === 'marketing';
  return serviceDepartment(departmentId) && (role === 'dispatcher' || role === 'receiver' || role === 'attendant');
}

function integer(n: unknown, minimum: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= minimum;
}

/** Snapshot validated scalar fields only. No posted scope, permission list or enrollment window. */
export function readChange(raw: unknown): Change | null {
  if (!raw || typeof raw !== 'object' || Object.getPrototypeOf(raw) !== Object.prototype) return null;
  const fields: Record<string, unknown> = { ...raw };
  const count = Reflect.ownKeys(fields).length;
  const { kind, targetId, departmentId, expectedRevision, reason, shiftFrom, shiftUntil, role,
    toDepartment, toRevision } = fields;
  if (!staffId(targetId) || !editable(departmentId) || !integer(expectedRevision, 1) ||
      (reason !== 'coverage' && reason !== 'rotation' && reason !== 'leave' && reason !== 'ended')) return null;
  const base = { targetId, departmentId, expectedRevision, reason } as const;
  if (kind === 'withdraw' && count === 5) return { ...base, kind };
  if (!integer(shiftFrom, 0) || !integer(shiftUntil, 1) || shiftFrom >= shiftUntil) return null;
  if (kind === 'change' && count === 8 && permitted(departmentId, role)) {
    return { ...base, kind, role, shiftFrom, shiftUntil };
  }
  if (kind === 'move' && count === 10 && editable(toDepartment) && toDepartment !== departmentId &&
      integer(toRevision, 1) && permitted(toDepartment, role)) {
    return { ...base, kind, toDepartment, toRevision, role, shiftFrom, shiftUntil };
  }
  return null;
}

function revoke(before: Enrollment) {
  return { before, after: { ...before, revision: before.revision + 1, active: false, duties: [] } };
}

export function plan(
  command: Change, source: Enrollment | undefined, destination: Enrollment | undefined, now: number
): Decision {
  if (!source || source.departmentId !== command.departmentId ||
      (command.kind === 'move' && destination?.departmentId !== command.toDepartment)) return { kind: 'denied' };
  if (source.revision !== command.expectedRevision ||
      (command.kind === 'move' && (!source.active || destination?.active ||
        destination?.revision !== command.toRevision))) return { kind: 'conflict' };
  const before = command.kind === 'move' && destination ? destination : source;
  if (![source, before].every(row => row.validFrom <= now && now < row.validUntil)) return { kind: 'denied' };
  if (command.kind === 'withdraw' && !before.active) return { kind: 'unchanged', revision: before.revision };
  if (source.revision >= Number.MAX_SAFE_INTEGER || before.revision >= Number.MAX_SAFE_INTEGER) {
    return { kind: 'conflict' };
  }
  if (command.kind === 'withdraw') return { kind: 'apply', changes: [revoke(source)] };
  const { shiftFrom, shiftUntil, role } = command;
  if (shiftFrom < before.validFrom || shiftUntil > before.validUntil || shiftUntil <= now) return { kind: 'invalid' };
  const duty = duties[role];
  if (before.active && shiftFrom === before.shiftFrom && shiftUntil === before.shiftUntil &&
      before.duties.length === 1 && before.duties[0] === duty) return { kind: 'unchanged', revision: before.revision };
  const after: Enrollment = {
    ...before, revision: before.revision + 1, active: true, shiftFrom, shiftUntil, duties: [duty]
  };
  const edit = { before, after };
  return { kind: 'apply', changes: command.kind === 'move' ? [revoke(source), edit] : [edit] };
}
