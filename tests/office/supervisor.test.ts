import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect, type Page } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { startFollowUpChecks } from '../../apps/api/follow-up-checks.ts';
import { activateGuest } from '../../modules/guest-access/index.ts';
import { submitGuestService } from '../../modules/service-requests/index.ts';
import { guestCatalog } from '../../modules/services/index.ts';
import type { FollowUpQueryV1 } from '../../packages/contracts/src/follow-up.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';
import { seedTowels } from './towel-lab.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('only appointed supervisors see their own reminders; an uncertain receipt never completes a task',
  { timeout: 60_000 }, async () => {
    await withDatabase(async db => {
      const { admin, runtime, issuer, projector } = db;
      const { property, rooms, proof, dispatcher } = await seedTowels(db);
      const guest = await activateGuest(issuer, property, { locator: rooms[0].locator, proof: proof.proof });
      assert.ok(guest.kind === 'activated');
      const catalog = await guestCatalog(runtime, guest.handle, property, { kind: 'read' });
      assert.ok(catalog.kind === 'catalog' && catalog.items[0]?.status === 'open');
      async function appoint() {
        const person = await staff(admin, issuer);
        await admin.query("UPDATE jiwar.staff_grants SET active=false, revision=revision+1 WHERE subject_id=$1", [person.id]);
        await admin.query(`INSERT INTO jiwar.staff_grants (org_id,property_id,department_id,subject_id,revision,
          active,valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms)
          VALUES ('sea','resort','housekeeping',$1,1,true,0,9999999999999,0,9999999999999)`, [person.id]);
        await admin.query(`INSERT INTO jiwar.service_supervisors VALUES
          ('sea','resort','housekeeping',$1,1,1,1,true,0,9999999999999)`, [person.id]);
        return person;
      }
      const first = await appoint(), second = await appoint();
      const server = createServer(await certificate());
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const faults: string[] = [];
      const checks = startFollowUpChecks(projector, property, kind => faults.push(kind));
      try {
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const origin = 'https://127.0.0.1:' + address.port;
        const url = origin + '/api/v1/staff/follow-up';
        const base = { origin, property, runtime, serviceDepartment: 'housekeeping' } as const;
        let host = await createOfficePage(base);
        server.on('request', (req, res) => {
          if (req.url === '/api/v1/staff/follow-up' && req.headers.referer !== undefined) faults.push('referer');
          void host(req, res);
        });
        const browser = await chromium.launch({ executablePath: process.env.JIWAR_CHROMIUM, headless: true,
          args: ['--disable-background-networking', '--disable-sync'] });
        try {
          async function enter(cookie: string, ar = false) {
            const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
              locale: ar ? 'ar-JO' : 'en-GB', viewport: ar ? { width: 320, height: 800 } : { width: 1366, height: 768 } });
            const [name, value] = cookie.split('=');
            assert.ok(name && value);
            await context.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
            const page = await context.newPage();
            const calls: FollowUpQueryV1[] = [];
            page.on('pageerror', () => faults.push('page'));
            page.on('requestfailed', () => faults.push('transport'));
            page.on('console', message => { if (message.type() === 'error') faults.push('console'); });
            page.on('request', req => {
              if (new URL(req.url()).origin !== origin) faults.push('origin');
              if (req.url() === url && req.method() === 'POST') calls.push(req.postDataJSON());
              else if (req.url().startsWith(origin + '/api/') && !['session', 'property'].some(k =>
                req.url() === origin + '/api/v1/staff/' + k)) faults.push('unexpected API');
            });
            page.setDefaultTimeout(8000);
            await page.goto(origin + '/');
            await expect(page.locator('.jo-notice')).toBeVisible();
            assert.equal(calls.length, 0);
            return { page, calls, panel: page.locator('.jfu') };
          }
          const basic = await enter(dispatcher.cookie);
          await expect(button(basic.page, 'Service follow-up')).toHaveCount(0);
          host = await createOfficePage({ ...base, followUp: 'lab-v1' });
          const denied = await enter(dispatcher.cookie);
          await button(denied.page, 'Service follow-up').click();
          await expect(denied.panel.getByRole('alert')).toContainText('don’t have access');
          const lead = await enter(first.cookie), peer = await enter(second.cookie, true);
          await button(lead.page, 'Service follow-up').click();
          await expect(lead.panel.getByRole('status')).toHaveText('Service alerts are off.');

          // Only this disposable fixture has a policy. The screen cannot create one.
          await admin.query(`INSERT INTO jiwar.service_follow_up_policies VALUES
            ('sea','resort','housekeeping','towels',1,true,0,9999999999999,1,3600000,7200000)`);
          const result = await submitGuestService(runtime, guest.handle, property, {
            version: 1, operationKey: randomUUID(), draftId: randomUUID(), draftRevision: 1, serviceId: 'towels',
            reviewRevision: catalog.items[0].reviewRevision, quantity: 2, note: 'Synthetic delivery note',
          });
          assert.ok(result.kind === 'created');
          await checks.drain();
          await expect.poll(async () => (await admin.query('SELECT 1 FROM jiwar.service_follow_up_recipients')).rowCount).toBe(2);
          await button(lead.page, 'Refresh alerts').click();
          await expect(lead.panel.locator('li h3')).toHaveText('Acceptance overdue');
          const text = await lead.panel.innerText();
          assert.ok(text.includes(result.receipt.reference) && !text.includes('Synthetic delivery note'));

          // Deliver an empty body only after observing the real protected server receipt.
          let committed = false;
          await lead.page.route(url, async route => {
            const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 });
            const receipt = await response.json();
            const sent = route.request().postDataJSON();
            committed = response.status() === 200 && receipt.kind === 'acknowledged' && receipt.alertId === sent.alertId;
            await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: '' });
          }, { times: 1 });
          await button(lead.page, 'Acknowledge alert').click();
          await expect(lead.panel.getByRole('alert')).toContainText('not confirmed');
          assert.ok(committed);
          await button(lead.page, 'Check acknowledgment').click();
          await expect(lead.panel.getByRole('status')).toContainText('Acknowledgment recorded.');
          const [, , sent, checked] = lead.calls;
          assert.ok(sent?.kind === 'acknowledge' && checked?.kind === 'receipt'
            && sent.alertId === checked.alertId && sent.operationId === checked.operationId);
          await button(lead.page, 'Refresh alerts').click();
          await expect(lead.panel.getByRole('status')).toHaveText('No alerts need review.');
          await button(peer.page, 'متابعة الخدمات').click();
          await expect(peer.panel.locator('li h3')).toHaveText('تأخّر قبول الطلب');
          assert.ok((await peer.panel.innerText()).includes(result.receipt.reference));
          await admin.query('UPDATE jiwar.service_supervisors SET active=false,appointment_revision=2 WHERE subject_id=$1', [second.id]);
          await button(peer.page, 'تأكيد الاطّلاع').click();
          await expect(peer.panel.getByRole('alert')).toContainText('صلاحية لعرض');
          await expect(peer.panel.locator('li')).toHaveCount(0);
          assert.deepEqual(lead.calls.map(q => q.kind), ['list', 'list', 'acknowledge', 'receipt', 'list']);
          assert.deepEqual(peer.calls.map(q => q.kind), ['list', 'acknowledge']);
          assert.deepEqual(denied.calls.map(q => q.kind), ['list']);
          for (const [table, count] of [['service_follow_up_acknowledgments', 1],
            ['service_task_events', 0], ['service_task_outbox', 0], ['service_notice_jobs', 1]] as const) {
            assert.equal((await admin.query('SELECT 1 FROM jiwar.' + table)).rowCount, count);
          }
          assert.deepEqual(faults, []);
        } finally { await browser.close(); }
      } finally {
        await checks.close();
        server.closeAllConnections();
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    });
  });
