import type { MenuReadV1 } from '../../../packages/contracts/src/menu-access.ts';
import type { MenuLineV1 } from '../../../packages/contracts/src/dining.ts';
import { checkSelection, guestMenu, menuQuery, menuTooLarge } from '../../../packages/api-client/src/menu-access.ts';
import type { NoticeQueryV1 } from '../../../packages/contracts/src/notifications.ts';
import type { NoticeWatch } from '../../../packages/api-client/src/notice-watch.ts';
import type { ServiceActivityQueryV1 } from '../../../packages/contracts/src/service-activity.ts';
import type { SubmitServiceRequestV1 } from '../../../packages/contracts/src/service-request.ts';
import type { GuestActivationV1 } from '../../../packages/contracts/src/guest-access.ts';
import type { GuestHomeQueryV1, GuestHomeV1 } from '../../../packages/contracts/src/guest-home.ts';
import type { PropertyProfileV1 } from '../../../packages/contracts/src/property.ts';

export type Landing = Readonly<{ kind: 'general' | 'invalid' } | { kind: 'room'; locator: string }>;
type Send = (url: string, options: RequestInit) => Promise<Response>;
const unavailable = { version: 1, kind: 'unavailable' } as const;
const roomPath = '/guest/room/';
const maxTime = 253402300799999;

function validLocator(value: string) {
  return value.length === 36 && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
}

export function landing(pathname: string, search = '', hash = ''): Landing {
  if (search || hash) return { kind: 'invalid' };
  if (pathname === '/guest') return { kind: 'general' };
  const locator = pathname.slice(roomPath.length);
  return pathname.startsWith(roomPath) && validLocator(locator) ? { kind: 'room', locator } : { kind: 'invalid' };
}

export function validCode(value: string) {
  return value.length === 43 && /^[a-zA-Z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value);
}

export function shape(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function translated(value: unknown, max: number) {
  return shape(value, 'en', 'ar') && [value.en, value.ar].every(label => typeof label === 'string'
    && !!label.trim() && label.length <= max && !/[<>\uD800-\uDFFF]/u.test(label)
    && [...label].every(c => c.charCodeAt(0) >= 32));
}

function isProfile(value: unknown): value is PropertyProfileV1 {
  return shape(value, 'title', 'help', 'policy', 'defaultLocale', 'currency', 'color', 'extension', 'opens', 'closes')
    && translated(value.title, 80) && translated(value.help, 100) && translated(value.policy, 600)
    && (value.defaultLocale === 'en' || value.defaultLocale === 'ar')
    && (value.currency === 'JOD' || value.currency === 'USD' || value.currency === 'AED')
    && typeof value.color === 'string' && /^#[a-fA-F0-9]{6}$/.test(value.color)
    && typeof value.extension === 'string' && /^[0-9]{1,8}$/.test(value.extension)
    && integer(value.opens, 0, 1439) && integer(value.closes, 1, 1440) && value.opens !== value.closes;
}

export function projectHome(value: unknown): GuestHomeV1 {
  if (shape(value, 'version', 'kind') && value.version === 1) {
    const { kind } = value;
    if (kind === 'signed_out' || kind === 'different_room' || kind === 'invalid' || kind === 'not_configured') {
      return { version: 1, kind };
    }
  }
  if (!shape(value, 'version', 'kind', 'profile', 'revision', 'room', 'serverNow', 'expiresAt', 'timeZone', 'officeOpen')
    || value.version !== 1 || value.kind !== 'home') return unavailable;
  const { profile, revision, room, serverNow, expiresAt, timeZone, officeOpen } = value;
  if (!isProfile(profile) || !integer(revision, 1) || typeof room !== 'string' || room.length > 16
    || !/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(room) || !integer(serverNow, 0, maxTime)
    || !integer(expiresAt, serverNow + 1, maxTime) || typeof timeZone !== 'string' || typeof officeOpen !== 'boolean') {
    return unavailable;
  }
  try { new Intl.DateTimeFormat('en', { timeZone }).format(serverNow); }
  catch { return unavailable; }
  return { version: 1, kind: 'home', profile, revision, room, serverNow, expiresAt, timeZone, officeOpen };
}

export function createGuestApi(send: Send = fetch, wait?: NoticeWatch, diningEnabled = false) {
  async function post(resource: 'menus' | 'menus/select' | 'session' | 'activate' | 'home' | 'services' | 'requests' | 'activity' | 'notices', body: unknown, signal?: AbortSignal): Promise<unknown> {
    if (signal?.aborted) return null;
    const request = new AbortController();
    const cancel = () => request.abort();
    const timer = setTimeout(cancel, 15_000);
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      const response = await send('/api/v1/guest/' + resource, {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
        redirect: 'error', referrerPolicy: 'no-referrer', signal: request.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (resource === 'menus/select' && !request.signal.aborted && !response.redirected && response.status === 413) {
        return menuTooLarge;
      }
      const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      if (!request.signal.aborted && response.status === 200 && !response.redirected && mime === 'application/json') {
        return await response.json();
      }
    } catch { /* A transport failure is never an authorization result. */ }
    finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
    return null;
  }

  return {
    dining: diningEnabled ? {
      async read(query: MenuReadV1, signal: AbortSignal) {
        const input = menuQuery(query);
        return guestMenu(await post('menus', input, signal), input);
      },
      async select(command: MenuLineV1, signal: AbortSignal) {
        const problem = checkSelection(command);
        if (problem) return problem.kind === 'oversize' ? menuTooLarge : problem;
        return post('menus/select', command, signal);
      },
    } : undefined,
    transport: (action: 'inspect' | 'sign_out') => post('session', { action }),
    notices: wait && { wait, probe: (query: NoticeQueryV1, signal: AbortSignal) => post('notices', query, signal) },
    activity: (query: ServiceActivityQueryV1, signal: AbortSignal) => post('activity', query, signal),
    services: {
      catalog: (signal: AbortSignal) => post('services', { kind: 'read' }, signal),
      request: (command: SubmitServiceRequestV1, signal: AbortSignal) => post('requests', command, signal),
    },
    async attempt(route: Landing, proof: string, signal: AbortSignal): Promise<'invalid' | 'inspect'> {
      if (route.kind !== 'room' || !validLocator(route.locator) || !validCode(proof)) return 'invalid';
      const current = await post('session', { action: 'inspect' }, signal);
      if (!signal.aborted && shape(current, 'version', 'kind')
        && current.version === 1 && current.kind === 'signed_out') {
        await post('activate', { locator: route.locator, proof } satisfies GuestActivationV1, signal);
      }
      // A lost reply may already have committed. Only a fresh session inspection can open the home.
      return 'inspect';
    },
    async home(route: Landing, signal: AbortSignal): Promise<GuestHomeV1> {
      if (route.kind === 'invalid' || (route.kind === 'room' && !validLocator(route.locator))) {
        return { version: 1, kind: 'invalid' };
      }
      const query: GuestHomeQueryV1 = route.kind === 'room' ? { kind: 'read', locator: route.locator } : { kind: 'read' };
      return projectHome(await post('home', query, signal));
    },
  };
}

export type GuestApi = ReturnType<typeof createGuestApi>;
