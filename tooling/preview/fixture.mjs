// W03-V: two miniature, test-only images. No path, code, disk or network input.
// The exercise module never imports the real loader or supplies its expected pins.
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createSlot } from './switch.mjs';

const hash = body => createHash('sha256').update(body).digest('hex');
function bytes(name) {
  const color = name === 'A' ? 'navy' : 'teal';
  return new Map([
    ['/index.html', { type: 'text/html', body: Buffer.from(
      '<!doctype html><link rel="stylesheet" href="/assets/lab.css"><main>W03 MINI ' + name + '</main>\n') }],
    ['/assets/lab.css', { type: 'text/css', body: Buffer.from(
      '/* W03 MINI ' + name + ' */ main { color: ' + color + '; }\n') }],
  ]);
}

export function mini(hashes) {
  const trusted = Object.freeze({ ...hashes });
  const member = Symbol(), failures = new Set();
  let expected = null, candidate = null, time = 0;
  function select(name, generation, schema = 1) {
    if (name !== 'A' && name !== 'B') throw new Error('MINI');
    expected = {
      generation, revision: 'mini-' + name, artifact: trusted[name],
      run: 'mini-run-' + generation, stamp: 'mini-' + generation + '-' + name + '-' + schema,
    };
    candidate = { name, generation, schema, evidence: 'MINI_CHECKED', files: bytes(name) };
  }
  function current() {
    if (!expected) throw new Error('PINS');
    return Object.freeze({ ...expected });
  }
  function load(pin) {
    const { name, generation, files, schema, evidence } = candidate;
    const fixed = [...files.keys()].sort().map(k => hash(files.get(k).body) + '  ' + k + '\n').join('');
    if (pin.revision !== 'mini-' + name || pin.generation !== generation
        || pin.artifact !== hash(fixed) || evidence !== 'MINI_CHECKED') throw new Error('EVIDENCE');
    const copy = new Map([...files].map(([k, { body, type }]) => [k, { body: Buffer.from(body), type }]));
    return Object.freeze({
      pin, schema, read: path => copy.get(path),
      health: phase => !failures.has(name + ':' + phase),
    });
  }
  const slot = createSlot({ current, load }, member, () => time);
  return Object.freeze({
    member, slot, select,
    tick: value => { time = value; },
    fail: (name, phase) => failures.add(name + ':' + phase),
    breakProof: () => { candidate.evidence = 'FAILED'; },
    alter: () => { candidate.files.get('/assets/lab.css').body.fill(0); },
    repeatRun: generation => { expected.run = 'mini-run-' + generation; },
    forget: () => { expected = null; },
  });
}
