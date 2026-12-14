import type { MenuReadV1 } from '../../../packages/contracts/src/menu-access.ts';
import type { MenuPublishV1 } from '../../../packages/contracts/src/dining.ts';
import { checkPublication, editorMenu, menuQuery, menuTooLarge, publication } from '../../../packages/api-client/src/menu-access.ts';
import type { FollowUpQueryV1 } from '../../../packages/contracts/src/follow-up.ts';
import type { NoticeQueryV1 } from '../../../packages/contracts/src/notifications.ts';
import type { NoticeWatch } from '../../../packages/api-client/src/notice-watch.ts';
import type { AssigneeQueryV1, QueueReadV1, StaffTaskV1 } from '../../../packages/contracts/src/service-activity.ts';
import type { GuestAttemptV1, GuestProofIssueV1 } from '../../../packages/contracts/src/guest-access.ts';
import type { RoomCardRequestV1 } from '../../../packages/contracts/src/room-card.ts';
import type { ReceptionCommandV1 } from '../../../packages/contracts/src/stays.ts';
import type {
  PropertyCommandV1, PropertyProfileV1, PropertyViewV1,
} from '../../../packages/contracts/src/property.ts';

export function normalizeDigits(text: string) {
  return text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)));
}

export function minutes(text: string) {
  const value = normalizeDigits(text.trim());
  if (value === '24:00') return 1440;
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hour, minute] = value.split(':');
  return Number(hour) * 60 + Number(minute);
}

export function officeTime(value: number) {
  return [Math.floor(value / 60), value % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function shape(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
    && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

export function validLabel(value: unknown, max: number) {
  return typeof value === 'string' && !!value.trim() && value.length <= max &&
    !/[<>\uD800-\uDFFF]/u.test(value) && [...value].every(c => c.charCodeAt(0) >= 32);
}

function translated(value: unknown, max: number) {
  return shape(value, 'en', 'ar') && validLabel(value.en, max) && validLabel(value.ar, max);
}

export function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && min <= value && value <= max;
}

function isProfile(p: unknown): p is PropertyProfileV1 {
  return shape(p, 'title', 'help', 'policy', 'defaultLocale', 'currency', 'color', 'extension', 'opens', 'closes')
    && translated(p.title, 80) && translated(p.help, 100) && translated(p.policy, 600)
    && (p.defaultLocale === 'en' || p.defaultLocale === 'ar')
    && (p.currency === 'JOD' || p.currency === 'USD' || p.currency === 'AED')
    && typeof p.color === 'string' && /^#[a-fA-F0-9]{6}$/.test(p.color)
    && typeof p.extension === 'string' && /^[0-9]{1,8}$/.test(p.extension)
    && integer(p.opens, 0, 1439) && integer(p.closes, 1, 1440) && p.opens !== p.closes;
}

// Only a matching acknowledgement confirms an edit. No request is replayed here.
function result(command: PropertyCommandV1, value: unknown): PropertyViewV1 {
  if (shape(value, 'kind')) {
    const { kind } = value;
    if (kind === 'denied' || kind === 'step_up' || kind === 'signed_out') return { kind };
    if (kind === 'empty' && command.kind === 'read') return { kind };
    if (kind === 'invalid' && command.kind !== 'read') return { kind };
  }
  if (command.kind === 'read') {
    if (shape(value, 'kind', 'revision', 'effectiveRevision', 'profile')) {
      const { kind, revision, effectiveRevision, profile } = value;
      if (kind === 'configured' && integer(revision, 1) && isProfile(profile)
          && (effectiveRevision === null || integer(effectiveRevision, 1, revision))) {
        return { kind, revision, effectiveRevision, profile };
      }
    }
    return { kind: 'unavailable' };
  }
  if (shape(value, 'kind', 'revision')) {
    const { kind, revision } = value;
    if (kind === 'conflict' && integer(revision, 0)) return { kind, revision };
    if (kind === 'published' && integer(revision, 1) && revision === command.expectedRevision + 1) {
      return { kind, revision };
    }
  }
  return { kind: 'unknown' };
}

type Send = (url: string, options: RequestInit) => Promise<Response>;

export function createOfficeApi(send: Send = fetch, wait?: NoticeWatch, followUpEnabled = false, diningEnabled = false) {
  type Resource = 'menus' | 'menus/publish' | 'follow-up' | 'session' | 'property' | 'reception' | 'room-code' | 'handover/issue' | 'handover/status' | 'handover/withdraw'
    | 'notices' | 'queue' | 'assignees' | 'tasks';
  async function post(resource: Resource, body: unknown, signal?: AbortSignal, context?: string): Promise<unknown> {
    if (signal?.aborted) return null;
    const timeout = new AbortController();
    const cancel = () => timeout.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => timeout.abort(), 15_000);
    try {
      const response = await send('/api/v1/staff/' + resource, {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
        redirect: 'error', referrerPolicy: 'no-referrer', signal: timeout.signal,
        headers: {
          'Content-Type': 'application/json', Accept: 'application/json',
          ...(resource === 'menus/publish' && context ? { 'If-Match': '"' + context + '"' } : {}),
        },
        body: JSON.stringify(body),
      });
      if (resource === 'menus/publish' && !timeout.signal.aborted && !response.redirected && response.status === 413) {
        return menuTooLarge;
      }
      const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      if (!timeout.signal.aborted && response.status === 200 && !response.redirected && mime === 'application/json') {
        return await response.json();
      }
    } catch { /* On transport failure the caller distinguishes reads from uncertain writes. */ }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
    return null;
  }

  return {
    dining: diningEnabled ? {
      async read(query: MenuReadV1, signal: AbortSignal) {
        const input = menuQuery(query);
        return editorMenu(await post('menus', input, signal), input);
      },
      async publish(command: MenuPublishV1, editorContext: string, signal: AbortSignal) {
        const invalid = checkPublication(command, editorContext);
        if (invalid) return invalid;
        const revision = command.expectedRevision;
        return publication(await post('menus/publish', command, signal, editorContext), revision);
      },
    } : undefined,
    transport: (action: 'inspect' | 'sign_out') => post('session', { action }),
    followUp: followUpEnabled ? (query: FollowUpQueryV1, signal?: AbortSignal) =>
      post('follow-up', query.kind === 'list' ? { kind: 'list' }
        : { kind: query.kind, alertId: query.alertId, operationId: query.operationId }, signal) : undefined,
    work: {
      notices: wait && { wait, probe: (query: NoticeQueryV1, signal: AbortSignal) => post('notices', query, signal) },
      queue: (query: QueueReadV1, signal?: AbortSignal) => post('queue', query, signal),
      assignees: (query: AssigneeQueryV1, signal?: AbortSignal) => post('assignees', query, signal),
      task: (command: StaffTaskV1) => post('tasks', command),
    },
    handover: {
      issue: (input: GuestProofIssueV1) => post('handover/issue', input),
      status: (input: GuestAttemptV1) => post('handover/status', input),
      withdraw: (input: GuestAttemptV1) => post('handover/withdraw', input),
    },
    roomCode: (input: RoomCardRequestV1) => post('room-code', input),
    reception: (command: ReceptionCommandV1) => post('reception', command),
    request: async (command: PropertyCommandV1) => result(command, await post('property', command)),
  };
}
