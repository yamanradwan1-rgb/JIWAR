import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { ServerResponse } from 'node:http';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect, type Page, type Request } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { startServiceUpdates } from '../../apps/api/service-updates.ts';
import { activateGuest } from '../../modules/guest-access/index.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate } from '../integration/office-lab.ts';
import { seedTowels } from './towel-lab.ts';

const control = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const displayed = (page: Page) => page.evaluate(() => new Promise<void>(done =>
  requestAnimationFrame(() => requestAnimationFrame(() => done()))));

// Hold one genuine protected response. Do not fabricate content, cursors or grants.
async function delayReply(page: Page, url: string, expectedAbort?: WeakSet<Request>) {
  let release!: () => void;
  let held = false;
  const barrier = new Promise<void>(resolve => { release = resolve; });
  await page.route(url, async route => {
    const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 });
    try {
      assert.equal(response.status(), 200);
      expectedAbort?.add(route.request());
      held = true;
      await barrier;
      await route.fulfill({ response });
    } finally { await response.dispose(); }
  }, { times: 1 });
  return { wait: () => expect.poll(() => held).toBe(true), release };
}

test('protected service updates follow the current stay and duty, not an open socket', { timeout: 90_000 }, async () => {
  await withDatabase(async pools => {
    const { admin, issuer, runtime, projector } = pools;
    const { property, desk, dispatcher, carrier, rooms, proof } = await seedTowels(pools);
    const admitted = await activateGuest(issuer, property, { locator: rooms[0].locator, proof: proof.proof });
    assert.ok(admitted.kind === 'activated');
    // Hosted CI may disclose only fixed source coordinates, never a response,
    // raw event, URL, room, token or assertion body. Preserve every failure.
    const errors: string[] = [];
    const server = createServer(await certificate());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const notices = startServiceUpdates(projector, property, () => errors.push('relay'));
    const active: { guest?: ServerResponse } = {};
    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const origin = 'https://127.0.0.1:' + address.port;
      const serve = await createOfficePage({ origin, runtime, property, serviceDepartment: 'housekeeping', notices });
      server.on('request', (req, res) => {
        if (req.url === '/api/v1/guest/watch') active.guest = res;
        serve(req, res);
      });
      const executablePath = process.env.JIWAR_CHROMIUM;
      const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true,
        args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'] });
      const orders: string[] = [];
      const deliberatelyHeld = new WeakSet<Request>();
      const releases: (() => void)[] = [];
      try {
        const guestCookie = '__Host-jiwar-guest=' + admitted.handle;
        async function open(operator?: typeof dispatcher) {
          const staff = !!operator;
          const api = origin + (staff ? '/api/v1/staff/' : '/api/v1/guest/');
          const info = { notices: 0, streams: 0, protectedReads: 0 };
          // Rendering can precede the follow-up probe. For ordinary user
          // switches require a watch that covers this exact read and probe.
          // A previous stream, even one whose headers arrive late, cannot count.
          let epoch = 0, joinedEpoch = -1;
          const started = new WeakMap<Request, number>();
          const joined = () => expect.poll(() => joinedEpoch === epoch).toBe(true);
          const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
            locale: staff ? 'en-GB' : 'ar-JO', colorScheme: staff ? 'light' : 'dark', hasTouch: !staff,
            viewport: staff ? { width: 1366, height: 768 } : { width: 320, height: 800 } });
          const cookie = operator ? operator.cookie : guestCookie;
          const [name, value] = cookie.split('=');
          assert.ok(name && value);
          await context.addCookies([{ name, value, url: origin + '/', secure: true, httpOnly: true, sameSite: 'Strict' }]);
          const page = await context.newPage();
          if (operator === dispatcher) await page.clock.install({ time: new Date() });
          page.on('request', request => {
            if (request.url() === api + 'watch') started.set(request, epoch);
            if (request.url() === api + 'notices' || request.url() === api + (staff ? 'queue' : 'activity')) epoch++;
            if (request.url() === api + 'notices') info.notices++;
            if (request.url() === api + (staff ? 'queue' : 'activity')) info.protectedReads++;
          });
          await context.route('**/*', route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.origin !== origin || url.search || url.hash) { errors.push('unexpected origin'); return route.abort(); }
            if (url.pathname.startsWith('/api/')) {
              if (!request.url().startsWith(api) || request.method() !== 'POST') errors.push('wrong audience');
              if (request.url() === api + 'watch') {
                const body = request.postDataJSON();
                if (Object.keys(body).join() !== 'cursor' || typeof body.cursor !== 'string' ||
                    request.headers().referer) errors.push('invalid watch envelope');
              }
              if (request.url() === api + 'requests') orders.push('request');
              if (request.url() === api + 'tasks') orders.push(request.postDataJSON().type);
            }
            return route.continue();
          });
          page.on('response', response => {
            if (response.url() !== api + 'watch') return;
            if (response.status() !== 200 || !response.headers()['content-type']?.startsWith('text/event-stream')) {
              errors.push('bad stream');
            } else {
              const covered = started.get(response.request());
              assert.ok(covered !== undefined);
              joinedEpoch = Math.max(joinedEpoch, covered);
              info.streams++;
            }
          });
          page.on('pageerror', () => errors.push('page error'));
          page.on('console', msg => { if (msg.type() === 'error') errors.push('console error'); });
          page.on('requestfailed', request => {
            // The view must abort its old subscription before joining another.
            if (request.failure()?.errorText !== 'net::ERR_ABORTED' ||
                (request.url() !== api + 'watch' && !deliberatelyHeld.has(request))) {
              // Only fixed categories. In particular a cancelled protected
              // read is not automatically a harmless watch cancellation.
              const kind = request.failure()?.errorText === 'net::ERR_ABORTED' ? 'abort' : 'network';
              const endpoint = ['notices', 'activity', 'queue', 'watch', 'property', 'session', 'tasks', 'requests']
                .find(name => request.url() === api + name);
              errors.push(kind + ':' + (endpoint ?? (request.url().startsWith(api) ? 'api' : 'asset')));
            }
          });
          page.setDefaultTimeout(8000);
          await page.goto(origin + (staff ? '/' : '/guest'));
          await expect(page.locator('meta[name="jiwar-service-updates"][content="v1"]')).toHaveCount(1);
          assert.equal(info.streams, 0);
          if (staff) await control(page, 'Service queue').click();
          else await control(page, 'الطلبات الأخيرة').click();
          return { page, info, api, joined };
        }

        const guest = await open();
        const work = await open(dispatcher);
        const delivery = await open(carrier);
        const other = await open(desk);
        await expect(other.page.getByRole('alert')).toContainText('outside your current duties');
        const people = [guest, work, delivery];
        for (const observer of people) await expect.poll(() => observer.info.streams).toBeGreaterThan(0);
        const room = guest.page, dispatch = work.page, staff = delivery.page;
        const listed = dispatch.locator('[data-queue-item]');
        const assigned = staff.locator('[data-queue-item]');
        const requests = room.locator('[data-activity-item]');
        const history = room.locator('[data-activity-history] li strong');
        const phases = ['استُلم الطلب', 'قُبل الطلب', 'قيد التنفيذ', 'اكتمل التنفيذ'];
        for (const selection of [listed, assigned, requests]) await expect(selection).toHaveCount(0);
        const search = dispatch.getByRole('textbox', { name: 'Request reference' });
        await search.fill('local edit');
        await control(room, 'تصفّح الخدمات').click();
        await control(room, 'اختيار مناشف إضافية').click();
        await room.getByRole('combobox', { name: 'الكمية' }).selectOption('2');
        await control(room, 'مراجعة الطلب').click();
        await control(room, 'تأكيد الطلب').click();
        await expect(room.locator('[data-request-reference]')).toBeVisible();
        await expect(requests).toHaveCount(1);
        await expect(listed).toHaveCount(1);
        await expect(assigned).toHaveCount(0);
        await expect(search).toHaveValue('local edit');
        await expect(search).toBeFocused();
        await Promise.all([guest.joined(), work.joined()]);
        const joined = guest.info.streams;
        await control(room, 'متابعة الطلب').click();
        await expect(history).toHaveText(phases.slice(0, 1));
        await expect.poll(() => guest.info.streams).toBeGreaterThan(joined);
        await expect(room.locator('#jga-title')).toBeFocused();
        const monitor = control(room, 'تحديث حالة الطلب');
        await monitor.focus();
        const beforeAssignment = guest.info.protectedReads;
        await control(dispatch, 'Assign').click();
        await dispatch.getByRole('combobox', { name: 'Staff reference' }).selectOption(carrier.id);
        await work.joined();
        await control(dispatch, 'Confirm assignment').click();
        await expect(assigned).toContainText('Assigned to you');
        assert.equal(guest.info.protectedReads, beforeAssignment);
        await expect(history).toHaveText(phases.slice(0, 1));
        await expect(monitor).toBeFocused();

        // Hold the accepted projection, then its first post-application probe.
        // The ACK must not precede the newly visible step, even if writes race it.
        await expect(control(dispatch, 'Accept request')).toBeEnabled();
        await Promise.all([work.joined(), delivery.joined()]);
        const progress = await delayReply(room, guest.api + 'activity');
        releases.push(progress.release);
        await control(dispatch, 'Accept request').click();
        await expect(control(dispatch, 'Confirm acceptance')).toBeEnabled();
        await work.joined();
        await control(dispatch, 'Confirm acceptance').click();
        await progress.wait();
        await expect(assigned).toContainText('Accepted');
        const probes = guest.info.notices;
        await displayed(room);
        await expect(history).toHaveText(phases.slice(0, 1));
        assert.equal(guest.info.notices, probes);
        const after = await delayReply(room, guest.api + 'notices', deliberatelyHeld);
        releases.push(after.release);
        progress.release();
        await after.wait();
        assert.deepEqual(await history.allTextContents(), phases.slice(0, 2));
        await expect(monitor).toBeFocused();
        await room.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
        await expect(room.locator('#hotel-title,[data-activity-history]')).toHaveCount(0);
        after.release();
        await displayed(room);
        await expect(room.locator('#hotel-title,[data-activity-history]')).toHaveCount(0);
        const snapshots = guest.info.protectedReads;
        await room.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
        await control(room, 'الطلبات الأخيرة').click();
        await expect(requests).toHaveCount(1);
        await guest.joined();
        await control(room, 'متابعة الطلب').click();
        await expect(history).toHaveText(phases.slice(0, 2));
        assert.ok(guest.info.protectedReads > snapshots);
        await guest.joined();

        // Close an authenticated stream after headers with no wake. Recovery
        // must use the authorized endpoint, not a reconstructed status.
        await expect.poll(() => active.guest?.headersSent && !active.guest.destroyed && !active.guest.writableEnded).toBe(true);
        const last = guest.info.notices;
        active.guest!.end();
        await expect.poll(() => guest.info.notices).toBeGreaterThan(last);
        await delivery.joined();
        await control(staff, 'Start work').click();
        await expect(control(staff, 'Confirm start')).toBeEnabled();
        await delivery.joined();
        await control(staff, 'Confirm start').click();
        await expect(history).toHaveText(phases.slice(0, 3));
        await expect(control(staff, 'Complete request')).toBeEnabled();
        await delivery.joined();
        await control(staff, 'Complete request').click();
        await staff.getByRole('checkbox', { name: 'I confirmed delivery' }).check();
        await delivery.joined();
        await control(staff, 'Confirm completion').click();
        await expect(history).toHaveText(phases);
        await expect(listed).toContainText('Completed');
        await expect(other.page.locator('[data-queue-item]')).toHaveCount(0);
        assert.equal(other.info.notices + other.info.streams, 0);
        assert.deepEqual(orders, ['request', 'assign', 'accept', 'start', 'complete']);
        const tally = await admin.query(`SELECT (SELECT count(*)::int FROM jiwar.service_requests) AS orders,
          (SELECT count(*)::int FROM jiwar.service_task_events) AS events`);
        assert.deepEqual(tally.rows, [{ orders: 1, events: 4 }]);

        // A "current" marker cannot renew data authority. The actual queue
        // must refresh; a late valid response cannot reopen an expired screen.
        await work.joined();
        await displayed(dispatch);
        const renewal = await delayReply(dispatch, work.api + 'queue', deliberatelyHeld);
        releases.push(renewal.release);
        await dispatch.clock.fastForward(20_100);
        await renewal.wait();
        await dispatch.clock.fastForward(10_100);
        await expect(listed).toHaveCount(0);
        await expect(dispatch.getByRole('alert')).toContainText('Could not verify this request.');
        renewal.release();
        await displayed(dispatch);
        await expect(listed).toHaveCount(0);

        // A separate form may have focus when the live panel recovers.
        await control(room, 'تصفّح الخدمات').click();
        await control(room, 'اختيار مناشف إضافية').click();
        const draft = room.getByRole('textbox', { name: 'ملاحظة للفريق', exact: true });
        await draft.fill('مسودّة لم تُرسل');
        await expect(draft).toBeFocused();

        // Only notices are unavailable. After bounded backoff the panel must
        // replace its old view from the protected endpoint, with no task retry.
        await expect.poll(() => active.guest?.headersSent && !active.guest.destroyed && !active.guest.writableEnded,
          { timeout: 9000 }).toBe(true);
        const start = [guest, work].map(({ info }) => ({ ...info }));
        for (const { page, api } of [guest, work]) {
          await page.route(api + 'notices', route => route.fulfill({ json: { kind: 'unavailable' } }), { times: 4 });
        }
        const manual = await delayReply(room, guest.api + 'activity');
        releases.push(manual.release);
        active.guest!.end();
        await control(dispatch, 'Refresh queue').click();
        await expect.poll(() => guest.info.notices - start[0].notices, { timeout: 12_000 }).toBe(4);
        await manual.wait();
        await expect(history).toHaveCount(0);
        await expect(draft).toBeFocused();
        manual.release();
        const paused = room.getByText('التحديث المباشر متوقّف مؤقتًا.', { exact: false });
        await expect(paused).toBeVisible();
        await expect(draft).toHaveValue('مسودّة لم تُرسل');
        await expect(draft).toBeFocused();
        await expect(history).toHaveText(phases);
        await expect(dispatch.getByText('Live updates paused.', { exact: false })).toBeVisible();
        await expect(control(dispatch, 'Refresh queue')).toBeEnabled();
        assert.equal(guest.info.protectedReads - start[0].protectedReads, 1);
        assert.equal(work.info.protectedReads - start[1].protectedReads, 2);
        assert.equal(work.info.notices - start[1].notices, 4);
        await monitor.click();
        await expect.poll(() => guest.info.streams).toBeGreaterThan(start[0].streams);
        await expect(paused).toHaveCount(0);
        await expect(history).toHaveText(phases);
        await expect(room.locator('#jga-title')).toBeFocused();
        await control(room, 'إغلاق الطلبات').click();
        await expect(control(room, 'الطلبات الأخيرة')).toBeFocused();
        await dispatch.clock.fastForward(30_100);
        await expect(dispatch.getByRole('alert')).toContainText('Could not verify this request.');
        assert.equal(work.info.notices - start[1].notices, 4);
        assert.equal(work.info.protectedReads - start[1].protectedReads, 2);
        assert.equal(orders.length, 5);
        for (const { page } of [...people, other]) {
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
            !document.cookie && !sessionStorage.length && !localStorage.length));
        }
        // Separate assertion coordinates identify the first fault class.
        // Retain the aggregate assertion for any unexpected new class.
        assert.ok(!errors.includes('relay'));
        assert.ok(!errors.includes('unexpected origin'));
        assert.ok(!errors.includes('wrong audience'));
        assert.ok(!errors.includes('invalid watch envelope'));
        assert.ok(!errors.includes('bad stream'));
        assert.ok(!errors.includes('page error'));
        assert.ok(!errors.includes('abort:notices'));
        assert.ok(!errors.includes('abort:activity'));
        assert.ok(!errors.includes('abort:queue'));
        assert.ok(!errors.includes('abort:property'));
        assert.ok(!errors.includes('abort:session'));
        assert.ok(!errors.includes('abort:asset'));
        assert.ok(!errors.some(reason => reason.startsWith('abort:')));
        assert.ok(!errors.includes('network:watch'));
        assert.ok(!errors.some(reason => reason.startsWith('network:')));
        assert.ok(!errors.includes('console error'));
        assert.deepEqual(errors, []);
      } finally {
        for (const release of releases) release();
        await browser.close();
      }
    } finally {
      await notices.close();
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
