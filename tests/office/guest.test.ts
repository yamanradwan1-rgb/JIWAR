import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { issueGuestProof } from '../../modules/guest-access/index.ts';
import { reception } from '../../modules/stays/index.ts';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';

test('separate desk and guest browsers: verified handover, bilingual current stay, restart and withdrawal', async () => {
  await withDatabase(async ({ admin, runtime, issuer, projector, restart }) => {
    const property = { organizationId: 'sea', propertyId: 'resort' };
    await admin.query("INSERT INTO jiwar.organizations VALUES ('sea'); INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman')");
    const desk = await staff(admin, issuer);
    const [name, value] = desk.cookie.split('=');
    assert.ok(name && value);
    const published = await changeProperty(runtime, value, property, { kind: 'publish', expectedRevision: 0, profile: {
      title: { ar: 'منتجع البحر', en: 'Sea hotel' }, help: { ar: 'تواصل مع الاستقبال', en: 'Call the front desk' },
      policy: { ar: 'استفسر عن وقت المغادرة', en: 'Ask about checkout' },
      defaultLocale: 'ar', currency: 'JOD', color: '#114C4D', extension: '01', opens: 0, closes: 1440
    } });
    assert.ok(published.kind === 'granted' && published.value.kind === 'published');
    const refresh = await nextPropertyRefresh(projector, property);
    assert.ok(refresh);
    assert.equal(await projectProperty(projector, property, refresh), 'applied');
    await admin.query(`
      INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
      VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true)`, [desk.id]);
    // Use reception so the stay has a matching visit when the room is reused.
    const room = () => reception(runtime, value, property, { kind: 'read', label: '101' });
    assert.equal((await reception(runtime, value, property,
      { kind: 'register', label: '101', operationId: randomUUID() })).kind, 'changed');
    async function arrive() {
      const vacant = await room();
      assert.ok(vacant.kind === 'room' && !vacant.room.stay);
      assert.equal((await reception(runtime, value, property, { kind: 'arrive', operationId: randomUUID(),
        roomId: vacant.room.roomId, expectedRevision: vacant.room.revision, startsAt: null,
        endsAt: Date.now() + 3600000 })).kind, 'changed');
      const next = await room();
      assert.ok(next.kind === 'room' && next.room.stay);
      return { stay: next.room.stay, locator: next.room.locator };
    }
    const first = await arrive();
    const server = createServer(await certificate());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const origin = 'https://127.0.0.1:' + address.port;
      const approved = new Set<string>(); // local synthetic independent decision, separate from the desk browser
      const compose = () => createOfficePage({ origin, runtime, property,
        handover: { issuer, verify: input => input.actorId === desk.id && input.stayId === first.stay.stayId
          && input.expectedRevision === 1 && approved.delete(input.attemptId) } });
      let serve = await compose();
      server.on('request', (req, res) => serve(req, res));
      const executablePath = process.env.JIWAR_CHROMIUM;
      const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true,
        args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'] });
      try {
        const errors: string[] = [];
        let activations = 0;
        async function open(desk: boolean, arabic = desk) {
          const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
            viewport: { width: desk ? 1366 : 320, height: desk ? 768 : 720 }, locale: arabic ? 'ar-JO' : 'en-GB',
            colorScheme: !desk && arabic ? 'dark' : 'light', hasTouch: !desk });
          await ctx.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin || url.search) { errors.push('unexpected request'); return route.abort(); }
            if (url.pathname === '/api/v1/guest/activate') activations++;
            return route.continue();
          });
          if (desk && name && value) await ctx.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
          const page = await ctx.newPage();
          page.on('pageerror', () => errors.push('page error'));
          page.on('console', msg => { if (msg.type() === 'error') errors.push('console error'); });
          page.setDefaultTimeout(8000);
          await page.goto(origin + (desk ? '/' : '/guest/room/' + first.locator));
          return page;
        }
        const guest = await open(false);
        const page = await open(true);
        const deskButton = (name: string) => page.getByRole('button', { name, exact: true });
        const guestButton = (name: string) => guest.getByRole('button', { name, exact: true });
        const entry = guest.locator('#guest-code');
        const title = guest.locator('#hotel-title');
        await expect(entry).toBeVisible();
        await expect(title).toHaveCount(0);
        await deskButton('الاستقبال').click();
        const label = page.getByLabel('رمز الغرفة', { exact: true });
        await label.fill('١٠١');
        await label.press('Enter');
        await deskButton('وصول النزيل').click();
        await deskButton('مراجعة التسليم').click();
        const reference = await page.locator('[data-desk-reference]').textContent();
        assert.ok(reference && reference.length === 36);
        approved.add(reference);
        await deskButton('طلب رمز لمرة واحدة').click();
        // Never log or assert on the proof value. Only the isolated guest input receives it.
        await page.waitForFunction(() => document.querySelector('[data-desk-code]')?.textContent?.length === 43);
        const transferred = await entry.evaluate((el, code) => {
          if (!(el instanceof HTMLInputElement) || !code || code.length !== 43) return false;
          el.value = code;
          return true;
        }, await page.locator('[data-desk-code]').textContent()).catch(() => false);
        assert.ok(transferred);
        await deskButton('إخفاء الرمز').click();
        await guestButton('Continue').click();
        assert.equal(activations, 0);
        await guestButton('Confirm access').click();
        await expect(title).toHaveText('Sea hotel');
        await expect(guest.locator('.jg-room bdi')).toHaveText('101');
        await expect(guest.locator('.jg-extension bdi')).toHaveText('01');
        await guestButton('العربية').click();
        await expect(title).toHaveText('منتجع البحر');
        await expect(guest.locator('html')).toHaveAttribute('dir', 'rtl');
        assert.ok(await guest.evaluate(() => {
          const card = document.querySelector('.jg-stay');
          const shell = document.querySelector('main > section');
          return card && shell && Math.abs(card.clientWidth - shell.clientWidth) <= 1 &&
            document.documentElement.scrollWidth <= innerWidth && !localStorage.length && !sessionStorage.length &&
            !document.cookie && !location.search && !location.hash;
        }));
        ({ admin, runtime, issuer } = await restart());
        serve = await compose();
        await guest.reload();
        await expect(title).toHaveText('Sea hotel');
        await deskButton('التحقّق من الحالة').click();
        await deskButton('سحب الوصول').click();
        await deskButton('تأكيد السحب').click();
        await expect(page.getByRole('status').filter({ hasText: 'تم سحب الوصول' })).toBeVisible();
        await guestButton('Refresh stay').click();
        await expect(entry).toBeVisible();
        await expect(title).toHaveCount(0);
        assert.equal(activations, 1);
        const totals = await admin.query('SELECT count(*) AS n, count(withdrawn_at_ms) AS closed FROM jiwar.guest_handovers');
        assert.deepEqual(totals.rows, [{ n: '1', closed: '1' }]);

        // Same tab, same room card, successive occupants. Neither the URL nor
        // the visible room label identifies a stay. Exercise both system defaults.
        const second = await open(false, true);
        const secondButton = (name: string) => second.getByRole('button', { name, exact: true });
        const prefs = (tab: typeof guest) => tab.evaluate(() => {
          const { lang, dir, dataset } = document.documentElement;
          return [lang, dir, dataset.theme];
        });
        const defaults = [['en', 'ltr', 'light'], ['ar', 'rtl', 'dark']];
        async function admit(tab: typeof guest, stayId: string, expectedRevision: number) {
          const handover = await issueGuestProof(runtime, value, property, {
            attemptId: randomUUID(), stayId, expectedRevision,
          }, () => true);
          assert.ok(handover.kind === 'issued');
          const field = tab.locator('#guest-code');
          await expect(field).toBeVisible();
          assert.ok(await field.evaluate((el, code) => {
            if (!(el instanceof HTMLInputElement)) return false;
            el.value = code;
            return true;
          }, handover.proof).catch(() => false));
          await tab.getByRole('button', { name: /^(Continue|متابعة)$/ }).click();
          await tab.getByRole('button', { name: /^(Confirm access|تأكيد الدخول)$/ }).click();
          await expect(tab.locator('#hotel-title')).toBeVisible();
        }
        await admit(guest, first.stay.stayId, 1);
        await admit(second, first.stay.stayId, 1);
        assert.deepEqual([await prefs(guest), await prefs(second)], defaults);
        await guestButton('العربية').click();
        await guestButton('المظهر الداكن').click();
        await secondButton('EN').click();
        await secondButton('Light theme').click();
        await guestButton('تحديث الإقامة').click();
        await secondButton('Refresh stay').click();
        await expect(title).toHaveText('منتجع البحر');
        await expect(second.locator('#hotel-title')).toHaveText('Sea hotel');
        assert.deepEqual([await prefs(guest), await prefs(second)], [defaults[1], defaults[0]]);

        // An uncertain sign-out is not permission to open a new form.
        await guest.route('**/api/v1/guest/session', route =>
          route.fulfill({ json: { version: 1, kind: 'unavailable' } }), { times: 1 });
        await guestButton('تسجيل الخروج').click();
        const retry = guestButton('إعادة محاولة تسجيل الخروج');
        await expect(retry).toBeVisible();
        await expect(entry).toHaveCount(0);
        await expect(guestButton('فتح إقامة أخرى')).toHaveCount(0);
        await retry.click();
        await guestButton('فتح إقامة أخرى').click();
        await expect(entry).toBeVisible();

        const old = await room();
        assert.ok(old.kind === 'room' && old.room.stay);
        const { roomId, stay } = old.room;
        assert.equal((await reception(runtime, value, property, { kind: 'close', operationId: randomUUID(),
          roomId, expectedRevision: old.room.revision, stayId: stay.stayId, expectedStayRevision: stay.revision })).kind, 'changed');
        const next = await arrive();
        assert.ok(next.stay.stayId !== stay.stayId);
        assert.ok(next.locator === first.locator);
        await secondButton('Refresh stay').click();
        await expect(second.locator('#guest-code')).toBeVisible();
        await expect(second.locator('#hotel-title')).toHaveCount(0);
        const entryPreferences = [await prefs(guest), await prefs(second)];
        await admit(guest, next.stay.stayId, next.stay.revision);
        await admit(second, next.stay.stayId, next.stay.revision);
        assert.deepEqual({ entryPreferences, active: [await prefs(guest), await prefs(second)] },
          { entryPreferences: defaults, active: defaults });
        assert.equal(activations, 5);
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
