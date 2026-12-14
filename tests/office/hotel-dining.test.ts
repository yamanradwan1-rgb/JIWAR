import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect, type Page } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import type { MenuEditionV1 } from '../../packages/contracts/src/dining.ts';
import { editorMenus, publishMenu } from '../../modules/menus/index.ts';
import { withDatabase } from '../integration/database.ts';
import { kitchen, menuEditor, menuHotel, token } from '../integration/menu-lab.ts';
import { certificate } from '../integration/office-lab.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

type Hotel = Awaited<ReturnType<typeof menuHotel>>;
type Client = { page: Page; calls: string[] };
type Trial = {
  first: Client; second: Client; reader: Client; visitor: Client;
  db: Parameters<typeof menuHotel>[0]; hotel: Hotel; origin: string;
  publishing: string; checking: string; writes: () => number;
};

async function withMenus(menu: MenuEditionV1, run: (trial: Trial) => Promise<void>) {
  await withDatabase(async db => {
    const { runtime } = db;
    const h = await menuHotel(db);
    const { editor, property } = h;
    const peer = await menuEditor(db);
    const otherGuest = await h.another();
    const directory = await editorMenus(runtime, token(editor), property, { kind: 'list' });
    assert.ok(directory.kind === 'venues' && directory.venues.length === 0);
    assert.deepEqual(await publishMenu(runtime, token(editor), property,
      { kind: 'publish', expectedRevision: 0, menu }, '"' + directory.editorContext + '"'),
    { kind: 'published', revision: 1 });

    const server = createServer(await certificate());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const faults: string[] = [];
    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const origin = 'https://127.0.0.1:' + address.port;
      const publishing = '/api/v1/staff/menus/publish';
      const checking = '/api/v1/guest/menus/select';
      const host = await createOfficePage({ origin, property, runtime, dining: 'lab-v1' });
      let writes = 0;
      server.on('request', (req, res) => {
        if (req.url === publishing) writes++;
        if (req.url?.includes('/menus') && req.headers.referer !== undefined) faults.push('referer');
        void host(req, res);
      });
      const browser = await chromium.launch({ executablePath: process.env.JIWAR_CHROMIUM, headless: true,
        args: ['--disable-background-networking', '--disable-sync'] });
      try {
        async function enter(cookie: string, ar: boolean, guest: boolean) {
          const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
            locale: ar ? 'ar-JO' : 'en-GB', viewport: ar ? { width: 320, height: 800 } : { width: 1366, height: 768 } });
          const [name, value] = cookie.split('=');
          assert.ok(name && value);
          await context.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
          const page = await context.newPage();
          const calls: string[] = [];
          const root = '/api/v1/' + (guest ? 'guest/' : 'staff/');
          page.on('pageerror', () => faults.push('page'));
          page.on('requestfailed', () => faults.push('transport'));
          page.on('console', msg => { if (msg.type() === 'error') faults.push('console'); });
          page.on('request', req => {
            const { origin: site, pathname, search } = new URL(req.url());
            if (site !== origin || search) faults.push('origin');
            if (!pathname.startsWith('/api/')) return;
            if (req.method() !== 'POST' || !pathname.startsWith(root)) faults.push('scope');
            const resource = pathname.slice(root.length);
            if (resource === 'menus') calls.push(req.postDataJSON().kind);
            else if (pathname === (guest ? checking : publishing)) calls.push(guest ? 'check' : 'publish');
            else if (resource !== 'session' && resource !== (guest ? 'home' : 'property')) faults.push('unexpected API');
          });
          page.setDefaultTimeout(8000);
          await page.goto(origin + (guest ? '/guest' : '/'));
          await expect(page.locator(guest ? '.jg-stay' : '.jr-tabs')).toBeVisible();
          assert.equal(calls.length, 0);
          return { page, calls };
        }

        const [first, second, reader, visitor] = await Promise.all([
          enter(editor.cookie, false, false), enter(peer.cookie, true, false),
          enter('__Host-jiwar-guest=' + h.guest, true, true), enter('__Host-jiwar-guest=' + otherGuest, false, true),
        ]);
        assert.equal(browser.contexts().length, 4);
        await run({ first, second, reader, visitor, db, hotel: h, origin, publishing, checking, writes: () => writes });
        assert.deepEqual(faults, []);
      } finally { await browser.close(); }
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
}

test('two menu editors and two guests: one new edition, lost receipt, stale reviews and no order',
  { timeout: 60_000 }, async () => {
    await withMenus(kitchen(), async ({ first, second, reader, visitor, db, hotel, origin, publishing, writes }) => {
      const { admin, runtime } = db;
      const { editor, property } = hotel;
      const a = first.page, b = second.page, ar = reader.page, en = visitor.page;
      await button(a, 'Manage menus').click();
      await button(a, 'The terrace').click();
      await button(a, 'Pancakes').click();
      await a.getByLabel('Price: Pancakes', { exact: true }).fill('٤٫٧٥٠');
      await button(a, 'Review changes').click();
      await expect(a.locator('.jme-diff strong')).toContainText('4.750 JOD');
      await button(b, 'إدارة قوائم الطعام').click();
      await button(b, 'الشرفة').click();
      await button(b, 'فطائر').click();
      await b.getByLabel('السعر: فطائر', { exact: true }).fill('6.000');
      await button(b, 'مراجعة التغييرات').click();
      await expect(b.locator('.jme-diff strong')).toContainText('6.000 JOD');
      await button(ar, 'تصفّح المطاعم').click();
      await button(ar, 'الشرفة').click();
      await button(ar, 'فطائر').click();
      await ar.getByLabel('دبس التمر', { exact: true }).selectOption('1');
      await expect(ar.locator('.jd-estimate')).toContainText(/(?:4\.250|٤٫٢٥٠)/);
      assert.equal(writes(), 0);

      // The server committed. Drop only its acknowledgment before the UI reads it.
      let confirmed = false;
      await a.route(origin + publishing, async route => {
        const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 });
        const receipt = await response.json();
        confirmed = response.status() === 200 && receipt.kind === 'published' && receipt.revision === 2;
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: '' });
      }, { times: 1 });
      await button(a, 'Publish menu').click();
      await expect(a.locator('#jme-status')).toContainText('could not confirm');
      assert.ok(confirmed);
      await expect(button(a, 'Publish menu')).toHaveCount(0);
      await button(a, 'Check current edition').click();
      await expect(a.locator('#jme-status')).toContainText('This does not identify who published it.');
      assert.equal(writes(), 1);

      // The other editor and the Arabic guest still have the previous edition.
      await button(b, 'نشر القائمة').click();
      await expect(b.locator('#jme-status')).toContainText('عُدّلت القائمة من مكان آخر.');
      await expect(button(b, 'نشر القائمة')).toHaveCount(0);
      await button(b, 'التحقّق من النسخة الحالية').click();
      await expect(b.locator('#jme-status')).toContainText('تغيّرت بيانات المطعم.');
      await button(ar, 'تحقّق من الاختيارات').click();
      await expect(ar.locator('.jd [role=alert]')).toContainText('تغيّرت القائمة.');
      await expect(ar.locator('.jd-estimate')).toHaveCount(0);
      await button(en, 'Browse restaurants').click();
      await button(en, 'The terrace').click();
      await button(en, 'Pancakes').click();
      await expect(button(en, 'Check selection')).toBeDisabled();
      await en.getByLabel('Date syrup', { exact: true }).selectOption('1');
      await en.getByLabel('Portions', { exact: true }).selectOption('2');
      await expect(en.locator('.jd-estimate')).toContainText('11.000');
      await button(en, 'Check selection').click();
      await expect(en.getByText('Available now. Nothing has been ordered.', { exact: true })).toBeVisible();

      assert.equal(writes(), 2);
      for (const staff of [first, second]) assert.deepEqual(staff.calls, ['list', 'read', 'publish', 'read']);
      for (const guest of [reader, visitor]) assert.deepEqual(guest.calls, ['list', 'read', 'check']);
      const stored = await editorMenus(runtime, token(editor), property, { kind: 'read', venueId: 'terrace' });
      assert.ok(stored.kind === 'edition' && stored.revision === 2);
      assert.deepEqual(stored.menu, kitchen(4750));
      assert.equal((await admin.query('SELECT 1 FROM jiwar.menu_editions')).rowCount, 2);
      assert.equal((await admin.query('SELECT 1 FROM jiwar.service_requests')).rowCount, 0);
    });
  });

function twoToppings(withdrawn = false): MenuEditionV1 {
  const menu = kitchen(), category = menu.categories[0]!, dish = category.items[0]!;
  const topping = dish.groups[0]!, syrup = topping.choices[0]!;
  return { ...menu, categories: [{ ...category, items: [{ ...dish, groups: [{ ...topping, choices: [
    { ...syrup, availability: withdrawn ? 'out_of_stock' : 'listed' },
    { ...syrup, choiceId: 'fruit', title: { en: 'Fruit', ar: 'فاكهة' }, unitPriceMinor: 0 },
  ] }] }] }] };
}

test('both guests must review after the kitchen withdraws their chosen topping',
  { timeout: 60_000 }, async () => {
    await withMenus(twoToppings(), async ({ first, second, reader, visitor, db, origin, checking, writes }) => {
      const staff = first.page;
      const guests = [
        { ...reader, browse: 'تصفّح المطاعم', venue: 'الشرفة', dish: 'فطائر', syrup: 'دبس التمر', fruit: 'فاكهة',
          check: 'تحقّق من الاختيارات', changed: 'تغيّرت القائمة.', soldOut: 'نفدت الكمية' },
        { ...visitor, browse: 'Browse restaurants', venue: 'The terrace', dish: 'Pancakes', syrup: 'Date syrup',
          fruit: 'Fruit', check: 'Check selection', changed: 'The menu changed.', soldOut: 'Out of stock' },
      ];
      const browse = async ({ page, browse, venue, dish }: typeof guests[number]) => {
        for (const name of [browse, venue, dish]) await button(page, name).click();
      };
      const estimate = /(?:4\.250|٤٫٢٥٠)/;
      await Promise.all(guests.map(async guest => {
        await browse(guest);
        await guest.page.getByLabel(guest.syrup, { exact: true }).selectOption('1');
        await expect(guest.page.locator('.jd-estimate')).toContainText(estimate);
        await expect(button(guest.page, guest.check)).toBeEnabled();
        assert.deepEqual(guest.calls, ['list', 'read']);
      }));

      for (const name of ['Manage menus', 'The terrace', 'Pancakes']) await button(staff, name).click();
      await staff.getByLabel('Availability: Date syrup', { exact: true }).selectOption('out_of_stock');
      await button(staff, 'Review changes').click();
      await expect(staff.locator('.jme-diff strong')).toContainText('Out of stock');
      assert.equal(writes(), 0);
      await button(staff, 'Publish menu').click();
      await expect(staff.locator('#jme-status')).toContainText('Version 2 published');
      assert.equal(writes(), 1);

      // Hold at the browser boundary until both explicit checks are in flight.
      // Release the original two requests unchanged; no response is mocked.
      let pending = 0;
      let release!: () => void;
      const ready = new Promise<void>(resolve => { release = resolve; });
      const checks = guests.map(async ({ page, check }) => {
        await page.route(origin + checking, async route => {
          if (++pending === 2) release();
          await ready;
          await route.continue();
        }, { times: 1 });
        const [response] = await Promise.all([
          page.waitForResponse(origin + checking), button(page, check).click(),
        ]);
        assert.equal(response.status(), 200);
        assert.deepEqual(await response.json(), { kind: 'review_required' });
      });
      try { await Promise.all(checks); } finally { release(); }
      assert.equal(pending, 2);
      await Promise.all(guests.map(async guest => {
        const { page, syrup, fruit, soldOut, check, changed, calls } = guest;
        await expect(page.locator('.jd [role=alert]')).toContainText(changed);
        await expect(page.locator('.jd-estimate')).toHaveCount(0);
        await expect(page.locator('.jd')).not.toContainText(estimate);
        await expect(page.getByLabel(syrup, { exact: true })).toHaveCount(0);
        await browse(guest);
        const row = page.locator('.jd-row').filter({ hasText: syrup });
        await expect(row).toContainText(soldOut);
        await expect(row.locator('select')).toHaveCount(0);
        await expect(page.getByLabel(fruit, { exact: true })).toHaveValue('0');
        await expect(button(page, check)).toBeDisabled();
        await expect(page.locator('.jd')).not.toContainText(estimate);
        assert.deepEqual(calls, ['list', 'read', 'check', 'list', 'read']);
      }));

      assert.equal(writes(), 1);
      assert.deepEqual(first.calls, ['list', 'read', 'publish']);
      assert.deepEqual(second.calls, []);
      assert.deepEqual((await db.admin.query('SELECT revision::int,menu FROM jiwar.menu_editions ORDER BY revision')).rows,
        [{ revision: 1, menu: twoToppings() }, { revision: 2, menu: twoToppings(true) }]);
      assert.equal((await db.admin.query('SELECT 1 FROM jiwar.service_requests UNION ALL SELECT 1 FROM jiwar.service_keys ' +
        'UNION ALL SELECT 1 FROM jiwar.service_history UNION ALL SELECT 1 FROM jiwar.service_outbox')).rowCount, 0);
    });
  });
