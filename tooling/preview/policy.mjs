// Strict W03-v1 fixture reader for supervised, local test input only.
// A trusted operator selects a fresh independent pin file. This does not authenticate
// a CI provider or verify a remote branch. There is no listener or deployment action.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync,
} from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import process from 'node:process';
import { createSlot, ORIGIN } from './switch.mjs';

const artifact = '94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59';
const revision = 'f3ab5182dfe1de64e681cf0b9f6ae8843041031f';
const inventory = 'bae847f41e58198afe5c305b3e40a9442e2053f03113b78bf4394b4df3e8010d';
const sourceTree = '831d523a7bedcbccfb5744bbf66c946ec3cb8d09';
const lock = '0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63';
const checks = ['source', 'lock', 'offline-install', 'typecheck', 'lint', 'build',
  'discovery', 'artifact', 'source-recheck'];
const syntheticRun = Buffer.from('W03-V1-FIXTURE!!').toString('hex'); // Label, never a grant.
const media = new Map(Object.entries({
  '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.txt': 'text/plain', '.webp': 'image/webp',
}));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const exact = value => Buffer.from(JSON.stringify(value) + '\n');
const hex = (s, n) => typeof s === 'string' && s.length === n && !/[^0-9a-f]/.test(s);
function requireInput(condition) {
  if (!condition) throw new Error('INPUT');
}

// Only operate on a quiescent, privately exported, operator-owned Linux fixture.
// No symlink expansion, hard-linked files or widening modes. Sample identity at
// both ends of each bounded read. This is not isolation from a hostile local OS.
function pathCheck(path) {
  requireInput(process.platform === 'linux' && typeof path === 'string' && path.startsWith('/')
    && resolve(path) === path && realpathSync.native(path) === path);
}
function entry(stat, directory) {
  const mode = Number(stat.mode & 0o7777n);
  requireInput(stat.uid === BigInt(process.getuid()) && (directory
    ? stat.isDirectory() && [0o700, 0o500].includes(mode)
    : stat.isFile() && stat.nlink === 1n && [0o600, 0o400].includes(mode)));
  return stat;
}
function sameFile(a, b) {
  requireInput(['dev', 'ino', 'size', 'mode', 'nlink', 'ctimeNs', 'mtimeNs'].every(k => a[k] === b[k]));
}
function directory(path) {
  pathCheck(path);
  return entry(lstatSync(path, { bigint: true }), true);
}
function file(path, maximum) {
  pathCheck(path);
  const before = entry(lstatSync(path, { bigint: true }), false);
  requireInput(before.size > 0n && before.size <= BigInt(maximum));
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    sameFile(before, entry(fstatSync(fd, { bigint: true }), false));
    const size = Number(before.size), data = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < data.length) {
      const n = readSync(fd, data, offset, data.length - offset, offset);
      if (n === 0) break;
      offset += n;
    }
    requireInput(offset === size);
    sameFile(before, fstatSync(fd, { bigint: true }));
    sameFile(before, lstatSync(path, { bigint: true }));
    return data.subarray(0, size);
  } finally {
    closeSync(fd);
  }
}

function readPins(path) {
  directory(dirname(path));
  const raw = file(path, 2048);
  const { generation, receipt, run, runner } = JSON.parse(raw.toString('utf8'));
  requireInput(Number.isSafeInteger(generation) && generation > 0
    && hex(receipt, 64) && hex(run, 32) && hex(runner, 64));
  // Sorted flat ASCII keys. Reconstruct all fields to reject duplicate keys,
  // new authority, escaped spellings, numeric aliases, BOM or extra bytes.
  requireInput(raw.equals(exact({
    author: 'prime', current: revision, decision: 'REVIEWED_BUILD_ONLY', generation,
    receipt, reviewer: 'worker-1', run, runner, v: 1,
  })));
  return Object.freeze({ artifact, generation, receipt, revision, run, runner, stamp: hash(raw) });
}

function verifyGate(gate, result, pin) {
  directory(dirname(gate));
  const { generation, receipt, run, runner } = pin;
  requireInput(file(gate, 2048).equals(exact({
    artifact, deploy: false, generation, outcome: 'LOCAL_TEST_ONLY', receipt, revision, run, v: 1,
  })));
  const built = file(join(result, 'receipt.json'), 4096);
  requireInput(hash(built) === receipt && built.equals(exact({
    artifact, checks, deploy: false, e2e: 'NOT_RUN', files: 112, inventory, lock, outcome: 'BUILT_ONLY',
    profile: 'w03-demo-build-v1', revision, run, runner, tests: 270, tree: sourceTree, v: 1,
  })));
  requireInput(hash(file(join(result, 'inventory.txt'), 32768)) === inventory);
  const raw = file(join(result, 'artifacts.sha256'), 16384);
  requireInput(hash(raw) === artifact);
  return raw;
}

function checkedManifest(raw) {
  requireInput(hash(raw) === artifact);
  const records = new Map();
  const lines = raw.toString('ascii').split('\n');
  requireInput(lines.pop() === '' && lines.length === 112);
  for (const line of lines) {
    const [, digest, path] = /^([0-9a-f]{64}) {2}dist(\/[A-Za-z0-9_./-]+)$/.exec(line) ?? [];
    requireInput(path && path.split('/').slice(1).every(s => s && !s.startsWith('.'))
      && media.has(extname(path)) && !records.has(path));
    records.set(path, digest);
  }
  requireInput(records.has('/index.html'));
  return records;
}

function validateTree(result, records) {
  // The only allowed names are derived from a pre-pinned manifest, never from
  // a request path. Reject any unexpected directory or even an empty extra file.
  const tree = new Map([['', new Set(['artifacts.sha256', 'inventory.txt', 'receipt.json'])]]);
  for (const path of records.keys()) {
    let parent = '';
    for (const name of ('dist' + path).split('/')) {
      if (!tree.has(parent)) tree.set(parent, new Set());
      tree.get(parent).add(name);
      parent = parent ? parent + '/' + name : name;
    }
  }
  const directories = [];
  for (const [relative, allowed] of tree) {
    const folder = join(result, relative);
    directories.push([folder, directory(folder)]);
    const names = readdirSync(folder);
    requireInput(names.length === allowed.size && names.every(name => allowed.has(name)));
  }
  const images = new Map();
  for (const [path, digest] of records) {
    const body = file(join(result, 'dist' + path), 524288);
    requireInput(hash(body) === digest);
    images.set(path, { type: media.get(extname(path)), body });
  }
  for (const [folder, before] of directories) sameFile(before, directory(folder));
  return images;
}

function loadImage(gate, pins, result, pin) {
  directory(result);
  requireInput(pin.stamp === readPins(pins).stamp);
  const raw = verifyGate(gate, result, pin);
  const records = checkedManifest(raw);
  const images = validateTree(result, records);
  requireInput(verifyGate(gate, result, pin).equals(raw) && pin.stamp === readPins(pins).stamp);
  function health() {
    const root = images.get('/index.html').body.toString('utf8');
    if (!root.includes('<div id="root"></div>')) return false;
    const refs = [...root.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map(m => m[1]);
    if (!refs.some(name => name.endsWith('.js')) || !refs.every(name => images.has(name))) return false;
    return images.size === 112 && [...records].every(([path, digest]) => hash(images.get(path).body) === digest);
  }
  return Object.freeze({
    pin, schema: 'demo-only-v1', health, read: path => images.get(path),
  });
}

// Only this fixed adapter may supply the rehearsal used by the browser. The
// miniature switch fixtures cannot enter this path. The member stays out of
// the application, headers, wire documents and diagnostics.
export function reviewedInput(gate, pins, result) {
  const member = Symbol();
  let initial;
  const current = () => {
    for (const path of [gate, pins, result]) pathCheck(path);
    requireInput(gate !== pins && ![gate, pins].some(p => p === result || p.startsWith(result + '/')));
    const pin = readPins(pins);
    initial ??= pin;
    requireInput(pin.stamp === initial.stamp);
    return pin;
  };
  const slot = createSlot({ current, load: pin => loadImage(gate, pins, result, pin) }, member);
  function attest() {
    const pin = current(), { actual, state } = slot.info();
    requireInput(state === 'SERVING' && actual.generation === pin.generation
      && actual.revision === pin.revision && actual.artifact === pin.artifact);
    requireInput(loadImage(gate, pins, result, pin).health());
    return pin.run === syntheticRun ? 'MARKED_FIXTURE' : 'OPERATOR_INPUT';
  }
  return Object.freeze({ slot, connect: () => slot.open(member), attest });
}

function rehearsal(gate, pins, result) {
  const { slot, connect, attest } = reviewedInput(gate, pins, result);
  const { viewer } = slot;
  try {
    const { code, ticket } = slot.prepare();
    requireInput(code === 'STAGED' && slot.commit(ticket) === 'PROMOTED');
    const session = connect();
    requireInput(session && slot.open(ticket) === null && viewer.info(session)?.state === 'SERVING');
    const manifest = checkedManifest(file(join(result, 'artifacts.sha256'), 16384));
    for (const [path, digest] of manifest) {
      const address = ORIGIN + path;
      const closed = viewer.read(null, 'GET', address);
      requireInput(closed.status === 403 && closed.body.length === 0);
      const response = viewer.read(session, 'GET', address);
      requireInput(response.status === 200 && hash(response.body) === digest
        && response.headers['x-w03-artifact'] === artifact && response.headers['x-w03-revision'] === revision);
    }
    for (const path of ['/inventory.txt', '/receipt.json', '/artifacts.sha256', '/gate', '/pins', '/api', '/events']) {
      const response = viewer.read(session, 'GET', ORIGIN + path);
      requireInput(response.status === 404 && !response.body.length);
    }
    const input = attest();
    requireInput(slot.inspect(slot.info().serial) === 'HEALTHY');
    slot.withdraw();
    requireInput(!connect() && !viewer.info(session));
    for (const path of manifest.keys()) {
      const denied = viewer.read(session, 'GET', ORIGIN + path);
      requireInput(denied.status === 403 && !denied.body.length);
    }
    return { deploy: false, files: manifest.size, input, outcome: 'LOCAL_CHECK_ONLY', withdrawn: true };
  } finally {
    slot.withdraw();
  }
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    requireInput(args.length === 3);
    process.stdout.write(exact(rehearsal(...args)));
  } catch {
    process.stdout.write('{"error":"LOCAL_CHECK_REFUSED"}\n');
    process.exitCode = 1;
  }
}
