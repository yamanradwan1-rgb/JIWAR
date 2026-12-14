import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect, type Locator } from '@playwright/test';
import jsQR from 'jsqr';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';

// Decode actual painted pixels, not the matrix the server intended to display.
async function decoded(image: Locator) {
  const shot = await image.screenshot();
  const pixels = await image.page().evaluate(async encoded => {
    const png = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([png], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    const { width, height } = bitmap;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return { width, height, data: Array.from(ctx.getImageData(0, 0, width, height).data) };
  }, shot.toString('base64'));
  return jsQR(Uint8ClampedArray.from(pixels.data), pixels.width, pixels.height)?.data;
}

test('a room card prints only a revalidated public locator; stale and withdrawn access cannot print', async () => {
  await withDatabase(async ({ admin, runtime, issuer }) => {
    const property = { organizationId: 'sea', propertyId: 'resort' };
    await admin.query("INSERT INTO jiwar.organizations VALUES ('sea'); INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman')");
    const initial = await admin.query("INSERT INTO jiwar.rooms(org_id,property_id,label) VALUES ('sea','resort','101') RETURNING locator");
    const clerk = await staff(admin, issuer);
    await admin.query("UPDATE jiwar.staff_grants SET active=false WHERE subject_id=$1", [clerk.id]);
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
        const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
          viewport: { width: 360, height: 800 }, colorScheme: 'dark', locale: 'ar-JO', hasTouch: true });
        const errors: string[] = [];
        let checks = 0;
        await context.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin) { errors.push('external request'); return route.abort(); }
          if (url.pathname === '/api/v1/staff/room-code') checks++;
          return route.continue();
        });
        const [name, value] = clerk.cookie.split('=');
        assert.ok(name && value);
        await context.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
        const page = await context.newPage();
        page.on('pageerror', () => errors.push('page error'));
        page.on('console', message => { if (message.type() === 'error') errors.push('console error'); });
        page.setDefaultTimeout(8_000);
        // Only intercept the final OS dialog; reads, rendered print CSS and all authorization stay real.
        await page.addInitScript(() => {
          window.print = () => {
            document.dispatchEvent(new Event('test-print'));
          };
        });
        let prints = 0;
        await page.exposeFunction('sawDialog', () => { prints++; });
        await page.goto(origin);
        await page.evaluate(() => document.addEventListener('test-print', () =>
          (window as Window & { sawDialog?: () => void }).sawDialog?.()));
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        await button('الاستقبال').click();
        const label = page.getByLabel('رمز الغرفة', { exact: true });
        await label.fill('١٠١');
        await label.press('Enter');
        const preview = button('معاينة بطاقة الغرفة');
        const print = button('طباعة بطاقة الغرفة');
        await expect(preview).toBeVisible();
        assert.equal(checks, 0);
        await preview.click();
        const picture = page.getByRole('img', { name: 'رمز الغرفة 101', exact: true });
        const location = origin + '/guest/room/' + initial.rows[0].locator;
        assert.equal(await decoded(picture), location);
        await expect(print).toBeVisible();
        assert.equal(checks, 1);
        assert.equal(prints, 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        await page.emulateMedia({ media: 'print' });
        await expect(page.locator('#root')).toBeHidden();
        await expect(page.locator('body > .jr-print')).toHaveCount(0);
        await page.emulateMedia({ media: 'screen' });
        await print.click();
        await expect.poll(() => prints).toBe(1);
        assert.equal(checks, 2);
        await page.emulateMedia({ media: 'print' });
        const paper = page.locator('body > .jr-print');
        await expect(paper).toBeVisible();
        await expect(page.locator('#root')).toBeHidden();
        assert.equal(await decoded(paper.locator('svg')), location);
        assert.equal(await page.locator('body').innerText(), await paper.innerText());
        await page.emulateMedia({ media: 'screen' });
        await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
        await expect(paper).toHaveCount(0);

        await admin.query("UPDATE jiwar.rooms SET revision=revision+1,locator=gen_random_uuid() WHERE label='101'");
        await print.click();
        await expect(page.getByRole('alert')).toContainText('حدّث الغرفة');
        await expect(picture).toHaveCount(0);
        await expect(print).toHaveCount(0);
        assert.equal(checks, 3);
        await button('تحديث الغرفة').click();
        await preview.click();
        await expect(picture).toBeVisible();
        const changed = await admin.query("SELECT locator FROM jiwar.rooms WHERE label='101'");
        assert.equal(await decoded(picture), origin + '/guest/room/' + changed.rows[0].locator);
        await admin.query("UPDATE jiwar.staff_grants SET active=false,revision=revision+1 WHERE department_id='reception'");
        await print.click();
        await expect(page.getByRole('alert')).toHaveText('ليست لديك صلاحية إدارة الإقامات.');
        await expect(print).toHaveCount(0);
        await expect(paper).toHaveCount(0);
        assert.equal(prints, 1);
        assert.equal(checks, 5);
        assert.equal((await admin.query('SELECT count(*) AS n FROM jiwar.reception_events')).rows[0].n, '0');
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
