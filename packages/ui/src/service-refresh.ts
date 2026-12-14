import { useRef, useLayoutEffect, useMemo, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { NoticeQueryV1 } from '../../contracts/src/notifications.ts';
import type { NoticeWatch } from '../../api-client/src/notice-watch.ts';

type NoticeSource = Readonly<{
  wait: NoticeWatch;
  probe: (query: NoticeQueryV1, signal: AbortSignal) => Promise<unknown>;
}>;
type Failure = 'signed_out' | 'denied' | 'unavailable';
type Scope = string | object;
type Apply = (() => void) | Failure;

function position(reply: unknown, prior?: string) {
  if (reply === null) return 'retry';
  if (!reply || typeof reply !== 'object' || Object.getPrototypeOf(reply) !== Object.prototype || !('kind' in reply)) return;
  const n = Object.keys(reply).length;
  if (n === 1 && reply.kind === 'unavailable') return 'retry';
  if (n === 1 && (reply.kind === 'signed_out' || reply.kind === 'denied')) return reply.kind;
  if (n !== 2 || !('cursor' in reply) || typeof reply.cursor !== 'string' || reply.cursor.length !== 36
    || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(reply.cursor)) return;
  if (reply.kind === 'snapshot' || (prior && ((reply.kind === 'current' && prior === reply.cursor)
    || (reply.kind === 'invalidate' && prior !== reply.cursor)))) return { kind: reply.kind, cursor: reply.cursor };
}

// A committed change may still be pre-empted before the browser paints.
// Never advance while the owning panel is absent, hidden or superseded.
function painted(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    if (signal.aborted) return resolve();
    let frame: number;
    function done() {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', done);
      resolve();
    }
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done); });
    signal.addEventListener('abort', done, { once: true });
  });
}

// Only a reconnect delay; no business operation or identity is generated here.
function rejoinDelay() {
  const sample = crypto.getRandomValues(new Uint16Array(1))[0];
  return 4_000 + Math.floor(sample * 2_001 / 65_536);
}

function after(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    const timer = window.setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

// The lease expires even if an acknowledgement, poll or stream is stuck.
// A current cursor never extends access to the underlying record.
export function useServiceRefresh(
  source: NoticeSource | undefined, scope: Scope | null, heading: RefObject<HTMLElement | null>,
  read: (signal: AbortSignal, reset: boolean) => Promise<Apply>, fail: (why: Failure) => void,
) {
  // Do not retain a task in display state. Even a return to the same
  // reference after closing it must earn a new read before showing details.
  const lease = useMemo(() => source && scope ? Symbol() : null, [source, scope]);
  const [visible, reveal] = useState<{ lease: symbol; paused: boolean } | null>(null);
  const actions = useRef({ read, fail });
  useLayoutEffect(() => { actions.current = { read, fail }; }, [read, fail]);
  useLayoutEffect(() => {
    if (!lease || !source) return;
    if (typeof AbortController !== 'function' || typeof document.hidden !== 'boolean'
      || typeof requestAnimationFrame !== 'function' || typeof cancelAnimationFrame !== 'function') {
      actions.current.fail('unavailable');
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const alive = () => !signal.aborted && !document.hidden;
    let expiry: number, deadline: number;
    function stop() {
      window.clearTimeout(expiry);
      controller.abort();
    }
    function failed(why: Failure = 'unavailable') {
      if (!signal.aborted) {
        stop();
        actions.current.fail(why);
      }
    }
    function renew(start: number) {
      window.clearTimeout(expiry);
      deadline = start + 30_000;
      expiry = window.setTimeout(() => failed(), Math.max(0, deadline - performance.now()));
    }
    // One stream at most. Joining and every close re-check the same authorized
    // notice position. On an unavailable stream poll conditionally at 1 s.
    async function sync(port: NoticeSource, activeLease: symbol) {
      let cursor: string | undefined;
      let retries = 0, retryStreamAt = 0;
      while (alive()) {
        const raw = await port.probe(cursor ? { cursor } : {}, signal);
        if (!alive()) return;
        const now = performance.now();
        if (now >= deadline) return failed();
        const marker = position(raw, cursor);
        if (marker === 'retry' && retries < 3) {
          await after(1_000 * 2 ** retries++, signal);
          continue;
        }
        if (!marker) return failed();
        if (marker === 'signed_out' || marker === 'denied') return failed(marker);
        const paused = marker === 'retry';
        retries = 0;
        const remaining = deadline - 10_000 - now;
        if (!paused && marker.kind === 'current' && remaining > 0) {
          if (now < retryStreamAt) {
            await after(Math.min(1_000, remaining, retryStreamAt - now), signal);
          } else {
            const attempt = new AbortController();
            const cancel = () => attempt.abort();
            signal.addEventListener('abort', cancel, { once: true });
            const timer = window.setTimeout(cancel, remaining);
            let woke = false;
            try {
              woke = await port.wait(marker.cursor, attempt.signal) === 'wake';
            } catch { /* Transport failure: immediately recheck the protected notice endpoint. */ }
            finally {
              const reconnect = !attempt.signal.aborted && !woke;
              clearTimeout(timer);
              signal.removeEventListener('abort', cancel);
              cancel();
              if (reconnect) retryStreamAt = performance.now() + rejoinDelay();
            }
          }
          continue;
        }
        // After repeated notice failure allow exactly one fresh, authorized
        // read. The old view stays sealed until then. No cursor or automatic
        // retries survive this switch to manual updates.
        const reset = !paused && marker.kind === 'snapshot' && !!cursor;
        if (reset || paused) flushSync(() => reveal(null));
        const apply = await actions.current.read(signal, reset);
        if (!alive()) return;
        if (performance.now() >= deadline) return failed();
        if (typeof apply !== 'function') return failed(apply);
        const previous = document.activeElement;
        flushSync(() => { reveal({ lease: activeLease, paused }); apply(); });
        if (!alive()) return;
        if ((!cursor || reset || (previous && !previous.isConnected)) && document.activeElement === document.body) {
          heading.current?.focus();
        }
        await painted(signal);
        if (!alive()) return;
        if (!heading.current?.getClientRects().length || performance.now() >= deadline) return failed();
        renew(now);
        if (paused) return;
        cursor = marker.cursor;
      }
    }
    renew(performance.now());
    window.addEventListener('offline', () => failed(), { signal });
    void sync(source, lease).catch(() => failed());
    return stop;
  }, [lease, source, heading]);
  return { masked: !!lease && visible?.lease !== lease, paused: visible?.lease === lease && visible.paused };
}
