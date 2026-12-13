import { createSessionClient } from '../../api-client/src/session.ts';
import type { SessionAudienceV1, SessionViewV1 } from '../../contracts/src/session.ts';

export type SessionTransport = Parameters<typeof createSessionClient>[1];
export type SessionPhase = SessionViewV1['kind'] | 'checking' | 'ending' | 'end_unconfirmed';

/** One mounted view of one account. No session data is persisted or treated as authority. */
export function createSessionHost(
  audience: SessionAudienceV1,
  transport: SessionTransport,
  notify: (phase: SessionPhase) => void,
) {
  const client = createSessionClient(audience, transport);
  let phase: SessionPhase = 'checking';
  let suspended = true;
  let closing = false;
  let disposed = false;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(next: SessionPhase) {
    clearTimeout(timer);
    phase = next;
    notify(next);
  }

  // Check the clock again at the timer boundary (including long waits and early wakeups).
  function checkExpiry() {
    const view = client.current();
    if (view.kind !== 'active') {
      show(view.kind);
      return;
    }
    const remaining = Math.max(0, view.expiresAt - Date.now());
    timer = setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
  }

  async function inspect() {
    if (disposed || suspended || closing) return;
    const request = ++generation;
    show('checking');
    await client.inspect();
    if (request !== generation) return;
    show(client.current().kind);
    if (phase === 'active') checkExpiry();
  }

  function pause() {
    if (disposed || suspended) return;
    suspended = true;
    generation++;
    if (!closing) show('checking');
  }

  async function resume() {
    if (disposed || !suspended) return;
    suspended = false;
    await inspect();
  }

  async function signOut() {
    if (disposed || suspended || (closing && phase !== 'end_unconfirmed')) return;
    // A visibility change must not reset an uncertain sign-out to an ordinary inspection.
    closing = true;
    generation++;
    show('ending');
    const view = await client.signOut();
    if (!disposed) show(view.kind === 'signed_out' ? 'signed_out' : 'end_unconfirmed');
  }

  function dispose() {
    disposed = true;
    generation++;
    clearTimeout(timer);
    client.dispose();
  }

  return { inspect, signOut, pause, resume, dispose };
}
