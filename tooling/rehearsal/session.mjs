// Local W03 browser exercise. Not application code, HTTP hosting or authentication.
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { fileURLToPath, URL } from 'node:url';

const sha = data => createHash('sha256').update(data).digest('hex');
const origin = 'https://session.invalid';
const service = fileURLToPath(new URL('service.py', import.meta.url));
const [source, executablePath, root, first] = process.argv.slice(2);
const second = first === 'staff-a' ? 'staff-b' : 'staff-a';
const rpc = [];
let blocked = 0, contexts = 0, browser;
const held = Promise.withResolvers();
let resume = null;

function record(row) {
  appendFileSync(join(root, 'trace.jsonl'), JSON.stringify({ step: rpc.length + 1, ...row }) + '\n');
  rpc.push(row);
}

function invoke(actor, body, mode) {
  return new Promise((resolveCall, reject) => {
    const child = spawn('python3', ['-I', '-B', service, root, actor, mode], {
      cwd: root, env: { LANG: 'C.UTF-8' }, timeout: 15_000,
    });
    const output = [], events = [];
    let stderr = 0;
    child.stderr.on('data', b => { stderr += b.length; });
    child.once('error', reject);
    child.stdin.on('error', reject);
    const stream = createInterface({ input: child.stdout });
    stream.on('line', line => {
      if (line === 'LOCKED' && mode === 'hold' && !resume) {
        resume = () => child.stdin.end('go\n');
        events.push(line);
        held.resolve(true);
      } else if (line === 'BUSY' && mode === 'compete' && resume) {
        events.push(line);
        resume();
        resume = null;
      } else output.push(line);
    });
    child.once('close', (code, signal) => {
      try {
        assert.equal(signal, null);
        assert.equal(stderr, 0);
        if (mode === 'hold') held.resolve(false);
        assert.deepEqual(events, mode === 'hold' ? ['LOCKED'] : mode === 'compete' ? ['BUSY'] : []);
        let answer = null;
        if ([81, 82].includes(code)) {
          assert.equal(code, mode === 'before-commit' ? 81 : mode === 'after-commit' ? 82 : 0);
          assert.equal(output.length, 0);
        } else {
          assert.equal(output.length, 1);
          answer = JSON.parse(output[0]);
          assert.equal(code, answer.ok ? 0 : 1);
        }
        record({ actor, mode, body, code, events, answer });
        resolveCall(answer);
      } catch (error) { reject(error); }
    });
    if (mode === 'hold') child.stdin.write(JSON.stringify(body) + '\n');
    else child.stdin.end(JSON.stringify(body) + '\n');
  });
}

async function client(actor) {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
  contexts += 1;
  let mode = 'normal', failure = false;
  await context.route('**/*', async route => {
    const request = route.request();
    try {
      if (request.url() === origin + '/' && request.method() === 'GET') {
        return await route.fulfill({ contentType: 'text/html', body:
          '<!doctype html><title>Isolated transaction check</title><output>Ready</output>' });
      }
      if (request.url() !== origin + '/commands' || request.method() !== 'POST') {
        blocked += 1;
        return await route.abort('blockedbyclient');
      }
      const nextMode = mode;
      mode = 'normal';
      const result = await invoke(actor, request.postDataJSON(), nextMode);
      if (result === null) return await route.abort('failed');
      return await route.fulfill({ json: result, status: result.ok ? 200 : 409 });
    } catch {
      failure = true;
      held.resolve(false);
      await route.abort('failed').catch(() => {});
    }
  });
  const page = await context.newPage();
  await page.goto(origin + '/');
  // A canary only, never service state or identity. Each new context starts empty.
  assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0);
  await page.evaluate(() => globalThis.localStorage.setItem('isolation-check', 'local'));
  return {
    close: () => context.close(),
    async send(body, fault = 'normal') {
      mode = fault;
      const response = await page.evaluate(async value => {
        let entry;
        try {
          const reply = await globalThis.fetch('/commands', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
          });
          entry = await reply.json();
        } catch { entry = { lost: true }; }
        globalThis.document.querySelector('output').textContent = JSON.stringify(entry);
        return entry;
      }, body);
      assert.equal(failure, false);
      assert.deepEqual(JSON.parse(await page.locator('output').innerText()), response);
      return response;
    },
  };
}

async function exercise() {
  const submit = { op: 'submit', key: 'guest-order', quantity: 2 };
  const read = { op: 'read', id: 1 };
  const queue = { op: 'queue' };
  const claim = { op: 'claim', id: 1, version: 1, key: 'claim-order' };
  const finish = { op: 'finish', id: 1, version: 2, key: 'close-order' };
  const receipt = version => ({ id: 1, version, assigned: version === 1 ? null : first,
    quantity: 2, unit_fils: 350, total_fils: 700 });
  const ok = data => ({ ok: true, data });
  const denied = error => ({ ok: false, error });
  assert.deepEqual(await invoke('init', {}, 'normal'), ok({ created: true }));
  let guest = await client('guest');
  const winner = await client(first);
  const loser = await client(second);
  const neighbor = await client('neighbor');
  const foreign = await client('other');
  const expired = await client('expired');
  assert.deepEqual(await expired.send(submit), denied('DENIED'));
  assert.deepEqual(await winner.send(submit), denied('DENIED'));
  assert.deepEqual(await guest.send(queue), denied('DENIED'));
  assert.deepEqual(await guest.send({ ...submit, quantity: true }), denied('INPUT'));
  assert.deepEqual(await guest.send({ ...submit, unit_fils: 1 }), denied('INPUT'));
  assert.deepEqual(await guest.send(submit, 'before-commit'), { lost: true });
  assert.deepEqual(await winner.send(queue), ok({ items: [] }));
  assert.deepEqual(await guest.send(submit, 'after-commit'), { lost: true });
  await guest.close();
  assert.deepEqual(await winner.send(queue), ok({ items: [receipt(1)] }));
  assert.deepEqual(await foreign.send(queue), ok({ items: [] }));
  assert.deepEqual(await neighbor.send(read), denied('NOT_FOUND'));
  assert.deepEqual(await foreign.send(claim), denied('NOT_FOUND'));
  guest = await client('guest');
  assert.deepEqual(await guest.send(submit), ok(receipt(1)));
  assert.deepEqual(await guest.send({ ...submit, quantity: 3 }), denied('CONFLICT'));
  assert.deepEqual(await guest.send(claim), denied('DENIED'));
  // Prove both processes overlapped in SQLite. The loser must see the writer lock first.
  const pending = winner.send(claim, 'hold');
  assert.equal(await held.promise, true);
  const [accepted, conflict] = await Promise.all([pending, loser.send(claim, 'compete')]);
  assert.deepEqual(accepted, ok(receipt(2)));
  assert.deepEqual(conflict, denied('CONFLICT'));
  assert.deepEqual(await winner.send(claim), accepted);
  assert.deepEqual(await loser.send(finish), denied('DENIED'));
  assert.deepEqual(await guest.send(read), ok(receipt(2)));
  assert.deepEqual(await winner.send(finish), ok(receipt(3)));
  await winner.close();
  const reconnected = await client(first);
  assert.deepEqual(await reconnected.send(finish), ok(receipt(3)));
  assert.deepEqual(await guest.send(read), ok(receipt(3)));
  assert.deepEqual(await guest.send(submit), ok(receipt(1)));
  assert.deepEqual(await reconnected.send(queue), ok({ items: [receipt(3)] }));
  assert.deepEqual(await foreign.send(read), denied('NOT_FOUND'));
  assert.equal(blocked, 0);
}

async function main() {
  process.umask(0o077);
  assert.ok(['staff-a', 'staff-b'].includes(first));
  assert.ok(isAbsolute(root) && resolve(root) === root);
  assert.equal(realpathSync(dirname(root)), dirname(root));
  assert.equal(statSync(dirname(root)).mode & 0o777, 0o700);
  assert.equal(realpathSync(source), source);
  assert.equal(realpathSync(executablePath), executablePath);
  mkdirSync(root);
  assert.equal(sha(readFileSync(join(source, 'package-lock.json'))),
    '0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63');
  assert.equal(sha(readFileSync(executablePath)),
    '78af8b346e62fd075f14f898754c867a217302095cac0efb5560f9307aff3121');
  // This package installation and Linux executable are operator-reviewed prerequisites.
  const load = createRequire(join(source, 'package.json'));
  const { chromium } = load('playwright');
  browser = await chromium.launch({ executablePath, headless: true });
  try {
    assert.equal(browser.version(), '158.0.8127.0');
    await exercise();
    const output = { calls: rpc.length, contexts, blocked, first, browser: browser.version(),
      trace: sha(readFileSync(join(root, 'trace.jsonl'))), scope: 'synthetic-only' };
    writeFileSync(join(root, 'browser.json'), JSON.stringify(output) + '\n', { flag: 'wx' });
    process.stdout.write(JSON.stringify(output) + '\n');
  } finally { await browser.close(); }
}

main().catch(() => {
  process.stderr.write('incomplete local exercise\n');
  process.exitCode = 1;
});
