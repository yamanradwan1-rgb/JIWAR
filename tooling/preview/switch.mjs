// W03-V: single-process rehearsal. No socket, environment access or persistent grant.
// The operator, not the viewer, creates a trusted evidence reader and a local member.
import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';

export const ORIGIN = 'https://w03.invalid';
export const SESSION_MS = 60_000;

const routes = new Set(['/', '/guest/home', '/guest/services', '/guest/services/extra-towels',
  '/guest/activity', '/hotel/requests']);
const fixedHeaders = Object.freeze({
  'cache-control': 'private, no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
});
const empty = (status) => ({ status, headers: fixedHeaders, body: Buffer.alloc(0) });
const same = (a, b) => a && b && a.generation === b.generation && a.stamp === b.stamp
  && a.revision === b.revision && a.artifact === b.artifact && a.run === b.run;

function descriptor(pin) {
  if (!pin) return null;
  return Object.freeze({ revision: pin.revision, generation: pin.generation, artifact: pin.artifact });
}

function probe(candidate, phase) {
  try {
    return candidate.image.health(phase) === true;
  } catch {
    return false;
  }
}

// This interface is for the trusted laboratory adapter only. A viewer only gets
// viewer.read/viewer.info, never a reference to the control side or evidence reader.
export function createSlot(authority, member, clock = () => performance.now()) {
  if (typeof member !== 'symbol') throw new Error('MEMBER');
  const sessions = new Map(), runs = new Set(), journal = [];
  let current = null, backup = null, wanted = null, staged = null, uncertain = null;
  let sequence = 0, serial = 0, state = 'EMPTY', lastTime = -1, withdrawn = false;
  const info = () => Object.freeze({
    state, serial, wanted: descriptor(wanted), actual: descriptor(current?.pin),
    sessions: sessions.size, pending: uncertain !== null, withdrawn,
  });
  function record(code) {
    journal.push(Object.freeze({ sequence: ++sequence, code, ...info() }));
    return code;
  }
  function switchTo(candidate) {
    current = candidate;
    serial += 1; // No ABA: rollback to A never revives an old A client.
    sessions.clear();
  }
  function withdraw() {
    if (withdrawn) return 'WITHDRAWN';
    withdrawn = true;
    staged = uncertain = backup = null;
    switchTo(null);
    state = 'CLOSED';
    return record('WITHDRAWN');
  }
  function now() {
    let ms;
    try { ms = clock(); } catch { ms = null; }
    if (!Number.isFinite(ms) || ms < 0 || ms < lastTime || ms > Number.MAX_SAFE_INTEGER - SESSION_MS) {
      withdraw();
      return null;
    }
    lastTime = ms;
    for (const [session, entry] of sessions) if (ms >= entry.until) sessions.delete(session);
    return ms;
  }
  function open(identity) {
    if (withdrawn || uncertain || identity !== member) return null;
    const start = now();
    if (start === null) return null;
    const session = Symbol();
    sessions.set(session, { until: start + SESSION_MS, serial });
    record('SESSION_OPENED');
    return session;
  }
  function authenticated(session) {
    return !withdrawn && !uncertain && now() !== null && sessions.get(session)?.serial === serial;
  }
  const viewer = Object.freeze({
    info: (session) => authenticated(session) ? Object.freeze({
      state, wanted: descriptor(wanted), actual: descriptor(current?.pin),
    }) : null,
    read(session, method, address) {
      if (!authenticated(session)) return empty(403);
      if (method !== 'GET' && method !== 'HEAD') return empty(405);
      if (!current) return empty(503);
      if (typeof address !== 'string' || !address.startsWith(ORIGIN + '/')) return empty(404);
      const path = address.slice(ORIGIN.length);
      // Do not decode, infer a disk path or fall back to HTML for an unknown resource.
      const file = current.image.read(routes.has(path) ? '/index.html' : path);
      if (!file) return empty(404);
      const headers = {
        ...fixedHeaders, 'content-type': file.type, 'x-w03-revision': current.pin.revision,
        'x-w03-artifact': current.pin.artifact, 'x-w03-generation': String(current.pin.generation),
        'x-w03-state': state, 'x-w03-scope': 'synthetic-local-only',
      };
      return { status: 200, headers, body: method === 'HEAD' ? Buffer.alloc(0) : Buffer.from(file.body) };
    },
  });

  function refuse(why) {
    staged = null;
    state = current ? 'UPDATE_FAILED' : 'UNAVAILABLE';
    return record(why);
  }
  // An expectation observed during final validation counts even if no request
  // was staged for it yet. Conflicting pins burn their entire generation.
  let highest = null, disputed = false;
  function observe() {
    const pin = authority.current();
    if (!Number.isSafeInteger(pin?.generation) || pin.generation < 1) throw new Error('PINS');
    if (!highest || pin.generation > highest.generation) {
      highest = Object.freeze({ ...pin });
      disputed = false;
    } else if (pin.generation < highest.generation) {
      return null;
    } else if (!same(pin, highest)) {
      disputed = true;
    }
    return disputed ? null : highest;
  }

  function prepare() {
    if (withdrawn || uncertain) return { code: record('FENCED') };
    let pin;
    try { pin = observe(); } catch { return { code: refuse('PINS') }; }
    if (!pin) return { code: refuse('STALE') };
    if (pin.generation <= (wanted?.generation ?? 0)) return { code: record('STALE') };
    wanted = pin;
    if (runs.has(pin.run)) return { code: refuse('STALE') };
    runs.add(pin.run);
    staged = null;
    let image;
    try { image = authority.load(wanted); } catch { return { code: refuse('EVIDENCE') }; }
    if (!same(image?.pin, wanted)) return { code: refuse('EVIDENCE') };
    const ticket = Symbol();
    staged = { pin: wanted, image, ticket, prior: serial };
    state = 'CHECKING';
    return { code: record('STAGED'), ticket };
  }
  function valid(item) {
    // Re-read the independent expectation *and* the inputs before a handoff.
    try {
      if (!same(item.pin, observe())) return 'STALE';
      if (!same(item.pin, authority.load(item.pin)?.pin)) return 'EVIDENCE';
      return same(item.pin, observe()) ? null : 'STALE';
    } catch {
      return 'EVIDENCE';
    }
  }
  function rollback(reason) {
    const prior = backup;
    backup = null;
    if (prior && current.image.schema === prior.image.schema && probe(prior, 'restore')) {
      switchTo(prior);
      state = 'ROLLED_BACK';
    } else {
      switchTo(null);
      state = 'UNAVAILABLE';
    }
    return record(reason);
  }
  function complete(item) {
    const invalid = valid(item);
    if (invalid) return rollback(invalid);
    if (!probe(item, 'after')) return rollback('POST_HEALTH');
    state = 'SERVING';
    return record('PROMOTED');
  }
  function interrupt(item) {
    uncertain = item;
    state = 'UNCERTAIN';
    return record('UNKNOWN');
  }
  function commit(ticket, fault = null) {
    if (withdrawn || uncertain) return record('FENCED');
    if (!staged || staged.ticket !== ticket || staged.prior !== serial) return record('STALE');
    if (![null, 'before', 'after'].includes(fault)) return refuse('FAULT');
    const item = staged;
    staged = null;
    if (!probe(item, 'before')) return refuse('PRE_HEALTH');
    const invalid = valid(item);
    if (invalid) return refuse(invalid);
    if (fault === 'before') return interrupt(item);
    // Synchronous compare-and-swap in one process. No second readable slot.
    backup = current;
    switchTo(item);
    if (fault === 'after') return interrupt(item);
    return complete(item);
  }
  function reconcile() {
    if (!uncertain || withdrawn) return record('NO_PENDING');
    const item = uncertain;
    uncertain = null;
    if (current !== item) {
      if (current && !probe(current, 'restore')) {
        backup = null;
        switchTo(null);
      }
      return refuse('NOT_SWITCHED');
    }
    return complete(item);
  }
  function inspect(expectedSerial) {
    if (withdrawn || uncertain || !current || expectedSerial !== serial) return record('FENCED');
    if (probe(current, 'live')) return record('HEALTHY');
    staged = null;
    return rollback('LIVE_HEALTH');
  }
  return Object.freeze({
    viewer, open, withdraw,
    end(session) {
      if (!sessions.delete(session)) return false;
      record('SESSION_ENDED');
      return true;
    },
    prepare, commit, reconcile, inspect, info, history: () => journal.slice(),
  });
}
