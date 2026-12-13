import type { SessionAudienceV1, SessionViewV1 } from '../../contracts/src/session.ts';

type Transport = (action: 'inspect' | 'sign_out') => Promise<unknown>;
const hidden = Object.freeze({ version: 1, kind: 'unavailable' } as const);

function readView(raw: unknown, audience: SessionAudienceV1): SessionViewV1 {
  if (!raw || typeof raw !== 'object' || Object.getPrototypeOf(raw) !== Object.prototype) return hidden;
  const fields = Object.keys(raw);
  const { version, kind, audience: actual, expiresAt } = raw as Record<string, unknown>;
  if (!fields.includes('version') || !fields.includes('kind') || version !== 1) return hidden;
  if (fields.length === 2 && (kind === 'signed_out' || (kind === 'step_up' && audience === 'staff'))) {
    return Object.freeze({ version, kind });
  }
  if (kind === 'active' && fields.length === 4 && fields.includes('expiresAt') && fields.includes('audience') &&
      actual === audience && typeof expiresAt === 'number' && Number.isSafeInteger(expiresAt) && expiresAt > 0) {
    return Object.freeze({ version, kind, audience, expiresAt });
  }
  return hidden;
}

function displayable(view: SessionViewV1, now: () => number) {
  if (view.kind !== 'active') return view;
  try {
    const time = now();
    if (Number.isSafeInteger(time) && time >= 0 && time < view.expiresAt) return view;
  } catch { /* No trustworthy local clock, so hide the content. */ }
  return hidden;
}

/**
 * One view per session-bound transport. Dispose before replacing the account.
 * The host clears private children and pending actions when the view is hidden;
 * every protected operation still requires a fresh authorization on the server.
 */
export function createSessionClient(audience: SessionAudienceV1, send: Transport, now: () => number = Date.now) {
  if ((audience !== 'guest' && audience !== 'staff') || typeof send !== 'function') {
    throw new TypeError('Expected a session audience and transport');
  }
  let view: SessionViewV1 = hidden;
  let revision = 0;
  let ending: Promise<SessionViewV1> | undefined;
  let sealed = false;
  let disposed = false;

  function current(): SessionViewV1 {
    view = displayable(view, now);
    return view;
  }

  async function request(action: 'inspect' | 'sign_out'): Promise<SessionViewV1> {
    const started = ++revision;
    view = hidden;
    let reply: SessionViewV1;
    try { reply = readView(await send(action), audience); }
    catch { return hidden; }
    if (started !== revision) return hidden;
    if (action === 'inspect' || reply.kind === 'signed_out') view = reply;
    return current();
  }

  function inspect() {
    return sealed ? Promise.resolve(current()) : request('inspect');
  }

  function signOut() {
    if (disposed || (sealed && view.kind === 'signed_out')) return Promise.resolve(current());
    sealed = true;
    ending ??= request('sign_out').finally(() => { ending = undefined; });
    return ending;
  }

  function dispose() {
    disposed = true;
    sealed = true;
    revision++;
    view = hidden;
  }

  return { current, inspect, signOut, dispose };
}
