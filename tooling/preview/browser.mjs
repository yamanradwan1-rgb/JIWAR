// A single disposable, fully intercepted origin. No HTTP server, redirects or
// APIRequestContext. All captured diagnostics stay in a new private directory.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  appendFileSync, createReadStream, lstatSync, mkdirSync, readdirSync, realpathSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout, clearTimeout } from 'node:timers';
import { reviewedInput } from './policy.mjs';
import { ORIGIN } from './switch.mjs';

const revision = 'f3ab5182dfe1de64e681cf0b9f6ae8843041031f';
const artifact = '94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59';
const chromium158 = '78af8b346e62fd075f14f898754c867a217302095cac0efb5560f9307aff3121';
const guest = '/assets/guest-BEQH_tga.js';
const catalog = '/guest/services';
const detail = '/guest/services/extra-towels';
const delayed = '/brand/icon-512.png';
const excluded = new Set(['room', 'suite', 'lobby'].map(k => '/images/hilton-preview/' + k + '.webp'));
const sha = data => createHash('sha256').update(data).digest('hex');
const stamp = () => new Date().toISOString();

function privateRun(path, root) {
  assert.ok(root.startsWith('/') && root !== '/' && resolve(root) === root && realpathSync.native(root) === root);
  assert.ok(path.startsWith('/') && resolve(path) === path && path !== root && !path.startsWith(root + '/'));
  const parent = dirname(path), stat = lstatSync(parent);
  assert.ok(realpathSync.native(parent) === parent && stat.isDirectory()
    && stat.uid === process.getuid() && (stat.mode & 0o7777) === 0o700);
  for (let p = parent; p !== '/'; p = dirname(p)) {
    const marker = join(p, '.git');
    // Sandboxes can mount an empty directory as a reserved pathname.
    // Never write under a gitfile, a symlink or a directory with any entries.
    const entry = lstatSync(marker, { throwIfNoEntry: false });
    if (entry) assert.ok(entry.isDirectory() && readdirSync(marker).length === 0);
  }
  mkdirSync(path, { mode: 0o700 }); // No retry, overwriting or reuse.
  return {
    write(name, body) { writeFileSync(join(path, name), body, { flag: 'wx', mode: 0o600 }); },
    log(type, fields) {
      appendFileSync(join(path, 'events.jsonl'), JSON.stringify({ time: stamp(), type, ...fields })
        + '\n', { mode: 0o600 });
    },
  };
}

async function launchOptions() {
  const executablePath = process.env.W03_CHROMIUM;
  if (executablePath !== undefined) {
    const stat = lstatSync(executablePath);
    assert.ok(stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid()
      && (stat.mode & 0o7777) === 0o700 && realpathSync.native(executablePath) === executablePath);
    const digest = createHash('sha256');
    for await (const part of createReadStream(executablePath)) digest.update(part);
    assert.equal(digest.digest('hex'), chromium158); // Only the recorded offline W00 substitute.
  }
  return {
    executablePath, headless: true,
    args: ['--disable-background-networking', '--disable-component-update',
      '--disable-sync', '--host-resolver-rules=MAP * ~NOTFOUND'],
    env: { HOME: process.env.HOME, PATH: process.env.PATH, TMPDIR: process.env.TMPDIR },
  };
}

async function bounded(promise) {
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('INTERCEPT_TIMEOUT')), 15_000);
    });
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

async function createClient(browser, viewer, session, device, evidence) {
  const mobile = device === 'mobile';
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const context = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, locale: 'en-US',
    timezoneId: 'Asia/Amman', reducedMotion: 'reduce', serviceWorkers: 'block',
    acceptDownloads: false, offline: true,
  });
  const counts = { allowed: 0, denied: 0, unavailableMedia: 0, outside: 0, writes: 0,
    sockets: 0, pageErrors: 0, transportErrors: 0, unexpected: 0 };
  let pause = null;
  function hold(path) {
    assert.equal(pause, null);
    const target = { path, started: Promise.withResolvers(), resume: Promise.withResolvers() };
    pause = target;
    return {
      wait: () => bounded(target.started.promise),
      release() {
        if (pause === target) pause = null;
        target.resume.resolve();
      },
    };
  }
  await context.routeWebSocket('**/*', async socket => {
    counts.sockets++;
    await socket.close({ code: 1008, reason: 'fixture only' });
  });
  await context.route('**/*', async route => {
    const req = route.request(), addr = req.url(), method = req.method();
    try {
      if (!addr.startsWith(ORIGIN + '/')) {
        counts.outside++;
        return await route.abort('blockedbyclient');
      }
      if (!['GET', 'HEAD'].includes(method)) {
        counts.writes++;
        return await route.abort('blockedbyclient');
      }
      const path = addr.slice(ORIGIN.length);
      if (pause?.path === path) {
        const barrier = pause;
        barrier.started.resolve();
        await bounded(barrier.resume.promise);
      }
      // Authorize at delivery, not at arrival before a simulated interruption.
      const reply = viewer.read(session, method, addr);
      if (reply.status === 200) {
        assert.equal(reply.headers['x-w03-revision'], revision);
        assert.equal(reply.headers['x-w03-artifact'], artifact);
        assert.equal(reply.headers['x-w03-state'], 'SERVING');
        counts.allowed++;
      } else {
        assert.equal(reply.body.length, 0);
        if (reply.status === 403) counts.denied++;
        else if (reply.status === 404 && excluded.has(path)) counts.unavailableMedia++;
        else counts.unexpected++;
      }
      evidence.log('delivery', { device, path, method, status: reply.status, bytes: reply.body.length,
        digest: sha(reply.body), generation: reply.headers['x-w03-generation'] ?? null });
      await route.fulfill(reply);
    } catch {
      counts.transportErrors++;
      await route.abort('blockedbyclient').catch(() => {});
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', () => counts.pageErrors++);
  await page.clock.setFixedTime('2026-11-30T16:30:00+03:00');
  return { device, page, context, session, counts, hold, viewport, evidence };
}

async function frame(client, step, lang, theme) {
  const { page, viewport, device, evidence } = client;
  const observation = await page.evaluate(async () => {
    const { document, innerWidth, innerHeight, requestAnimationFrame } = globalThis;
    const root = document.documentElement;
    await document.fonts.ready;
    const loaded = await document.fonts.load('400 14px Alexandria', root.lang === 'ar' ? 'جوار' : 'JIWAR');
    await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
    return {
      lang: root.lang, dir: root.dir, theme: root.dataset.theme,
      width: innerWidth, height: innerHeight, overflow: Math.max(root.scrollWidth, document.body.scrollWidth) - innerWidth,
      font: loaded.length > 0 && loaded.every(item => item.status === 'loaded'),
      heading: document.querySelector('main h1')?.textContent ?? null,
      rows: document.querySelectorAll('.g-service-row').length,
    };
  });
  const file = [device, lang, theme, step].join('-') + '.png';
  const bytes = await page.screenshot({ animations: 'disabled' });
  evidence.write(file, bytes);
  evidence.log('frame', { device, step, file, digest: sha(bytes), ...observation });
  assert.equal(observation.lang, lang);
  assert.equal(observation.dir, lang === 'ar' ? 'rtl' : 'ltr');
  assert.equal(observation.theme, theme);
  assert.equal(observation.width, viewport.width);
  assert.equal(observation.height, viewport.height);
  assert.ok(observation.overflow <= 2 && observation.font);
  if (step === 'loading') return;
  assert.equal(observation.heading, lang === 'ar' ? 'خدمات الفندق' : 'Hotel services');
  assert.equal(observation.rows > 0, step === 'ready' || step === 'returned');
}

async function click(client, locator) {
  if (client.device === 'mobile') await locator.tap();
  else await locator.click();
}

async function load(client) {
  const { page, hold } = client, slow = hold(guest);
  try {
    const response = await page.goto(ORIGIN + catalog, { waitUntil: 'commit' });
    assert.equal(response.status(), 200);
    await slow.wait();
    const pending = page.locator('main.ji-loading[role="status"]');
    const label = () => pending.evaluate(element => [...element.childNodes]
      .filter(text => text.nodeType === 3).map(t => t.textContent).join('').trim());
    await pending.waitFor({ state: 'visible' });
    assert.equal(await label(), 'Loading experience…');
    await frame(client, 'loading', 'en', 'light');
    await click(client, page.getByTestId('demo-controller-trigger'));
    const dialog = page.getByRole('dialog');
    await click(client, dialog.getByTestId('presentation-inspection-toggle'));
    await click(client, dialog.getByTestId('language-switcher'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await label(), 'جارٍ تحميل التجربة…');
    await frame(client, 'loading', 'ar', 'light');
  } finally {
    slow.release();
  }
  await page.locator('main h1').first().waitFor({ state: 'visible' });
}

async function matrix(client) {
  const { page, device, evidence } = client;
  await load(client);
  for (const [lang, theme] of [['ar', 'light'], ['en', 'light'], ['en', 'dark'], ['ar', 'dark']]) {
    const root = page.locator('html');
    if (await root.getAttribute('lang') !== lang) {
      await click(client, page.getByTestId('language-switcher').filter({ visible: true }).first());
    }
    if (await root.getAttribute('data-theme') !== theme) {
      await click(client, page.getByTestId('theme-switcher').filter({ visible: true }).first());
    }
    const picker = page.locator('.g-state-picker select');
    await picker.waitFor({ state: 'visible' });
    await frame(client, 'ready', lang, theme);
    for (const [state, en, ar] of [['empty', 'Nothing to show yet', 'لا توجد نتائج بعد'],
      ['error', 'This catalog is unavailable', 'الكتالوج غير متاح']]) {
      await picker.selectOption(state);
      const notice = page.locator('main .ji-empty').getByRole('heading', {
        name: lang === 'ar' ? ar : en, exact: true, level: 3,
      });
      await notice.waitFor({ state: 'visible' });
      await notice.scrollIntoViewIfNeeded();
      await frame(client, state, lang, theme);
    }
    await picker.selectOption('default');
    await page.locator('.g-service-row').first().waitFor({ state: 'visible' });
    await frame(client, 'returned', lang, theme);
  }
  await click(client, page.locator('a[href="' + detail + '"]').first());
  await page.locator('#service-note').waitFor({ state: 'visible' });
  const attrs = () => page.locator('html').evaluate(el => ({
    lang: el.lang, dir: el.dir, theme: el.dataset.theme, path: el.ownerDocument.location.pathname,
  }));
  const before = await attrs();
  assert.deepEqual(before, { lang: 'ar', dir: 'rtl', theme: 'dark', path: detail });
  const response = await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200);
  await page.locator('#service-note').waitFor({ state: 'visible' });
  const after = await attrs();
  evidence.log('reload', { device, before, after });
  // Baseline deficiency retained as a diagnostic, not a language acceptance.
  assert.deepEqual(after, { lang: 'en', dir: 'ltr', theme: 'dark', path: detail });
}

async function fetchStatus(page, path) {
  return bounded(page.evaluate(async p => {
    const res = await globalThis.fetch(p, { cache: 'no-store', redirect: 'error' });
    return [res.status, (await res.arrayBuffer()).byteLength];
  }, path));
}

async function checkRevocation(lab, clients) {
  const [phone, desktop] = clients;
  assert.ok(lab.slot.end(phone.session));
  assert.deepEqual(await fetchStatus(phone.page, guest), [403, 0]);
  const [code, bytes] = await fetchStatus(desktop.page, guest);
  assert.ok(code === 200 && bytes > 0);
  const hold = desktop.hold(delayed), request = fetchStatus(desktop.page, delayed);
  try {
    await Promise.race([hold.wait(), request.then(() => { throw new Error('NOT_HELD'); })]);
    const start = process.hrtime.bigint();
    lab.slot.withdraw();
    hold.release();
    assert.deepEqual(await request, [403, 0]);
    desktop.evidence.log('revoked', { inFlightMs: Number(process.hrtime.bigint() - start) / 1e6 });
  } finally {
    hold.release();
  }
  assert.equal(lab.connect(), null);
  for (const client of clients) {
    for (const path of [detail, guest, '/brand/favicon.svg']) {
      assert.deepEqual(await fetchStatus(client.page, path), [403, 0]);
    }
  }
}

async function exercise(gate, pins, root, evidence) {
  const lab = reviewedInput(gate, pins, root);
  let browser;
  const clients = [];
  try {
    const attempt = lab.slot.prepare();
    assert.equal(attempt.code, 'STAGED');
    assert.equal(lab.slot.commit(attempt.ticket), 'PROMOTED');
    const input = lab.attest();
    const { chromium } = await import('@playwright/test');
    const options = await launchOptions();
    browser = await chromium.launch(options);
    evidence.log('opened', { input, revision, artifact, browser: browser.version(),
      engine: options.executablePath ? 'W00_CHROMIUM_158' : 'LOCKED_CHROMIUM' });
    const visitor = await createClient(browser, lab.slot.viewer, null, 'outsider', evidence);
    clients.push(visitor);
    const response = await visitor.page.goto(ORIGIN + detail, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 403);
    assert.equal((await response.body()).length, 0);
    assert.equal(visitor.counts.allowed, 0);
    assert.ok(visitor.counts.denied > 0);
    const members = [];
    for (const device of ['mobile', 'desktop']) {
      const session = lab.connect();
      assert.equal(typeof session, 'symbol');
      const client = await createClient(browser, lab.slot.viewer, session, device, evidence);
      members.push(client);
      clients.push(client);
    }
    assert.notEqual(members[0].session, members[1].session);
    const results = await Promise.allSettled(members.map(matrix));
    for (const r of results) if (r.status === 'rejected') throw r.reason;
    assert.equal(lab.attest(), input);
    await checkRevocation(lab, members);
    for (const { counts } of clients) {
      for (const field of ['pageErrors', 'transportErrors', 'unexpected', 'outside', 'writes', 'sockets']) {
        assert.equal(counts[field], 0);
      }
    }
    return {
      outcome: 'OBSERVATION_ONLY', input, deploy: false, ready: false, withdrawn: true,
      browser: browser.version(), catalogViews: 8, localeReset: 2,
      unavailableMedia: clients.reduce((sum, c) => sum + c.counts.unavailableMedia, 0),
    };
  } finally {
    lab.slot.withdraw();
    if (browser) await browser.close();
    evidence.log('closed', { history: lab.slot.history(),
      clients: clients.map(({ device, counts }) => ({ device, counts })) });
  }
}

let sink;
try {
  const args = process.argv.slice(2);
  assert.equal(args.length, 4);
  const [gate, pins, root, output] = args;
  sink = privateRun(output, root);
  const result = await exercise(gate, pins, root, sink);
  const line = JSON.stringify(result) + '\n';
  sink.write('summary.json', line);
  process.stdout.write(line);
} catch (error) {
  if (sink) sink.write('failure.txt', String(error.stack) + '\n');
  process.stdout.write('{"error":"LOCAL_OBSERVATION_FAILED"}\n');
  process.exitCode = 1;
}
