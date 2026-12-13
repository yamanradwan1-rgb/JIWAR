import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';

test('reception: a lost transfer response is reconciled without replay or a second stay', async () => {
  await withDatabase(async ({ admin, issuer, runtime }) => {
    const property = { organizationId: 'sea', propertyId: 'resort' };
    await admin.query(`
      INSERT INTO jiwar.organizations VALUES ('sea'),('city');
      INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman'),('city','resort','UTC');
      INSERT INTO jiwar.rooms(org_id,property_id,label) VALUES ('sea','resort','102'),('city','resort','101')`);
    const clerk = await staff(admin, issuer);
    const manager = await staff(admin, issuer);
    await admin.query('UPDATE jiwar.staff_grants SET active=false WHERE subject_id=$1', [clerk.id]);
    await admin.query(`
      INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
      VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true)`, [clerk.id]);
    const server = createServer(await certificate());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const origin = 'https://127.0.0.1:' + address.port;
      server.on('request', await createOfficePage({ origin, runtime, property }));
      const executablePath = process.env.JIWAR_CHROMIUM;
      const browser = await chromium.launch({
        ...(executablePath ? { executablePath } : {}), headless: true,
        args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
      });
      try {
        const errors: string[] = [];
        const writes: string[] = [];
        let lost = false;
        async function workspace(cookie: string, ar: boolean) {
          const context = await browser.newContext({
            ignoreHTTPSErrors: true, serviceWorkers: 'block', timezoneId: 'Asia/Amman',
            locale: ar ? 'ar-JO' : 'en-GB', colorScheme: ar ? 'light' : 'dark', hasTouch: ar,
            viewport: ar ? { width: 390, height: 844 } : { width: 1366, height: 768 },
          });
          let reads = 0;
          await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) {
              errors.push('external request');
              return route.abort();
            }
            if (url.pathname === '/api/v1/staff/reception') {
              const { kind } = route.request().postDataJSON();
              if (kind === 'read') reads++;
              else writes.push(kind);
              if (kind === 'transfer' && !lost) {
                // Let the real server commit. Only its response is withheld from the clerk.
                const reply = await route.fetch();
                lost = (await reply.json()).kind === 'changed';
                return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
              }
            }
            return route.continue();
          });
          const [name, value] = cookie.split('=');
          assert.ok(name && value);
          await context.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
          const page = await context.newPage();
          page.on('pageerror', () => errors.push('page error'));
          page.on('console', message => { if (message.type() === 'error') errors.push('console error'); });
          page.setDefaultTimeout(8_000);
          const button = (name: string) => page.getByRole('button', { name, exact: true });
          await page.goto(origin);
          await button(ar ? 'الاستقبال' : 'Reception').click();
          const label = page.getByLabel(ar ? 'رمز الغرفة' : 'Room label', { exact: true });
          await expect(label).toBeFocused();
          assert.equal(reads, 0);
          await label.fill(ar ? '١٠١' : '101');
          await label.press('Enter');
          return { page, button, reads: () => reads };
        }

        const office = await workspace(manager.cookie, false);
        await expect(office.page.getByRole('alert')).toHaveText('You do not have permission to manage stays.');
        const { page, button, reads } = await workspace(clerk.cookie, true);
        const confirm = async () => {
          await expect(button('إلغاء')).toBeFocused();
          await button('تأكيد التغيير').click();
        };
        await button('إضافة الغرفة').click();
        assert.equal(writes.length, 0);
        await confirm();
        await button('تسجيل إقامة').click();
        const end = new Date(Date.now() + 86400_000).toISOString().slice(0, 16);
        await page.getByLabel('المغادرة (UTC)', { exact: true }).fill(end);
        await button('مراجعة الإقامة').click();
        await confirm();
        await button('نقل الإقامة').click();
        await page.getByLabel('الغرفة الجديدة', { exact: true }).fill('۱۰۲');
        await button('التحقّق من الغرفة الجديدة').click();
        await confirm();
        const check = button('التحقّق من الوضع الحالي');
        await expect(check).toBeVisible();
        assert.equal(lost, true);
        const before = reads();
        await check.click();
        await expect(page.getByRole('heading', { name: 'الغرفة 102', exact: true })).toBeVisible();
        assert.equal(reads(), before + 2);
        await expect(button('إعادة محاولة التغيير نفسه')).toHaveCount(0);
        await button('اعتماد الوضع الحالي').click();
        await expect(page.getByRole('group', { name: 'إجراءات الغرفة 101', exact: true })).toBeVisible();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const { rows } = await admin.query(`
          SELECT s.ends_at_ms,r.label,s.occupancy,
            (SELECT count(*) FROM jiwar.reception_events) AS events,
            (SELECT count(*) FROM jiwar.stay_visits WHERE left_at_ms IS NULL) AS open_visits
          FROM jiwar.stays s JOIN jiwar.rooms r USING (org_id,property_id,room_id)
          WHERE s.org_id='sea' AND s.state='active'`);
        assert.deepEqual(rows, [{ ends_at_ms: String(Date.parse(end + 'Z')), label: '102', occupancy: 2,
          events: '3', open_visits: '1' }]);
        assert.deepEqual(writes, ['register', 'arrive', 'transfer']);
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
