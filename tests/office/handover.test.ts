import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';

test('a verified desk handover is shown once; a lost reply is checked by reference and withdrawn without replay', async () => {
  await withDatabase(async ({ admin, runtime, issuer }) => {
    const property = { organizationId: 'sea', propertyId: 'resort' };
    await admin.query("INSERT INTO jiwar.organizations VALUES ('sea'); INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman')");
    const desk = await staff(admin, issuer);
    await admin.query(`
      INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
      VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true)`, [desk.id]);
    await admin.query("INSERT INTO jiwar.rooms(org_id,property_id,label) VALUES ('sea','resort','101')");
    const { rows } = await admin.query(`
      INSERT INTO jiwar.stays(org_id,property_id,room_id,revision,occupancy,state,starts_at_ms,ends_at_ms)
      SELECT org_id,property_id,room_id,1,1,'active',$1,$2 FROM jiwar.rooms RETURNING stay_id`,
    [Date.now() - 10000, Date.now() + 3600000]);
    const server = createServer(await certificate());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const origin = 'https://127.0.0.1:' + address.port;
      // This independent approval exists only in this disposable lab, never in browser state.
      const allowed = new Set<string>();
      server.on('request', await createOfficePage({ origin, runtime, property,
        handover: { issuer, verify: input => input.actorId === desk.id && input.stayId === rows[0].stay_id
          && input.expectedRevision === 1 && allowed.delete(input.attemptId) } }));
      const executablePath = process.env.JIWAR_CHROMIUM;
      const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true,
        args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'] });
      try {
        const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
          viewport: { width: 390, height: 844 }, locale: 'ar-JO', hasTouch: true });
        const errors: string[] = [];
        const actions: string[] = [];
        let lost = false;
        await context.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin || url.search) { errors.push('unexpected request'); return route.abort(); }
          if (url.pathname.startsWith('/api/v1/staff/handover/')) {
            const action = url.pathname.split('/').at(-1)!;
            actions.push(action);
            if (action === 'issue' && actions.filter(k => k === 'issue').length === 2) {
              // Withhold only the actual committed acknowledgement; record no private value.
              const reply = await route.fetch();
              lost = (await reply.json()).kind === 'issued';
              return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
            }
          }
          return route.continue();
        });
        const [name, value] = desk.cookie.split('=');
        assert.ok(name && value);
        await context.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
        const page = await context.newPage();
        page.on('pageerror', () => errors.push('page error'));
        page.on('console', message => { if (message.type() === 'error') errors.push('console error'); });
        page.setDefaultTimeout(8_000);
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        const navigate = async () => {
          await page.goto(origin);
          await button('الاستقبال').click();
          const label = page.getByLabel('رمز الغرفة', { exact: true });
          await label.fill('١٠١');
          await label.press('Enter');
          await button('وصول النزيل').click();
        };
        const prepare = async () => {
          await button('مراجعة التسليم').click();
          const reference = await page.locator('[data-desk-reference]').textContent();
          assert.ok(reference && reference.length === 36);
          allowed.add(reference);
          return reference;
        };
        const issue = button('طلب رمز لمرة واحدة');
        const secret = page.locator('[data-desk-code]');
        await navigate();
        await prepare();
        assert.deepEqual(actions, []);
        await issue.evaluate(el => { if (el instanceof HTMLButtonElement) { el.click(); el.click(); } });
        await page.waitForFunction(() => document.querySelector('[data-desk-code]')?.textContent?.length === 43);
        assert.ok(await page.evaluate(() => !localStorage.length && !sessionStorage.length
          && location.pathname === '/' && !location.search && !location.hash && !document.cookie
          && document.documentElement.scrollWidth <= innerWidth));
        await button('إخفاء الرمز').click();
        await expect(secret).toHaveCount(0);
        await button('التحقّق من الحالة').click();
        await expect(button('سحب الوصول')).toBeVisible();
        await expect(secret).toHaveCount(0);
        await button('سحب الوصول').click();
        assert.deepEqual(actions, ['issue', 'status']);
        await button('تأكيد السحب').click();
        await expect(page.getByRole('status').filter({ hasText: 'تم سحب الوصول' })).toBeVisible();
        await navigate();
        const ref = await prepare();
        await issue.click();
        await expect(page.getByRole('alert')).toContainText('لم يصل تأكيد');
        assert.equal(lost, true);
        await expect(secret).toHaveCount(0);
        await expect(issue).toHaveCount(0);
        await navigate();
        await page.getByLabel('مرجع التسليم', { exact: true }).fill(ref);
        await button('التحقّق من الحالة').click();
        await expect(secret).toHaveCount(0);
        await button('سحب الوصول').click();
        await button('تأكيد السحب').click();
        await expect(page.getByRole('status').filter({ hasText: 'تم سحب الوصول' })).toBeVisible();
        assert.deepEqual(actions, ['issue', 'status', 'withdraw', 'issue', 'status', 'withdraw']);
        const { rows: totals } = await admin.query('SELECT count(*) AS n, count(withdrawn_at_ms) AS closed FROM jiwar.guest_handovers');
        assert.deepEqual(totals, [{ n: '2', closed: '2' }]);
        assert.ok(await page.evaluate(() => !localStorage.length && !sessionStorage.length));
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
