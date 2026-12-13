import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const screenshots = 'docs/reviews/phase01-3/legacy-regression/screenshots';
const mainRoutes = [
  '/', '/demo', '/design-system',
  '/guest', '/guest/activate', '/guest/home', '/guest/explore', '/guest/services', '/guest/dining',
  '/guest/occasions', '/guest/activity', '/guest/help', '/guest/info', '/guest/policies',
  '/hotel', '/hotel/requests', '/hotel/rooms', '/hotel/stays', '/hotel/qr', '/hotel/departments',
  '/hotel/services', '/hotel/partners', '/hotel/team', '/hotel/properties', '/hotel/notifications',
  '/hotel/activity', '/hotel/analytics', '/hotel/branding', '/hotel/settings',
  '/restaurant', '/restaurant/offers', '/restaurant/branches', '/restaurant/cashier', '/restaurant/redemptions',
  '/restaurant/reports', '/restaurant/team', '/restaurant/settings',
  '/merchant', '/merchant/catalog', '/merchant/orders', '/merchant/delivery', '/merchant/team',
  '/merchant/reports', '/merchant/settings',
] as const;

const majorRoutes = ['/', '/demo', '/guest', '/guest/home', '/guest/services', '/guest/dining', '/guest/occasions', '/guest/activity',
  '/hotel', '/hotel/requests', '/restaurant', '/restaurant/cashier', '/merchant', '/merchant/catalog', '/merchant/orders'] as const;
const criticalRoutes = ['/', '/demo', '/guest/activate', '/guest/home', '/guest/services', '/guest/dining', '/guest/occasions', '/guest/activity', '/restaurant/cashier'] as const;
const secondaryRoutes = [
  '/guest/services/category/housekeeping', '/guest/services/extra-towels', '/guest/services/extra-towels/review', '/guest/services/extra-towels/confirmation', '/guest/requests/JR-1042',
  '/guest/dining/courtyard-table', '/guest/offers/courtyard-table', '/guest/vouchers/JW-8K42M', '/guest/products/rose-bouquet', '/guest/products/rose-bouquet/checkout', '/guest/products/rose-bouquet/confirmation', '/guest/orders/JO-2031',
  '/hotel/requests/JR-1042', '/hotel/rooms/412', '/restaurant/offers/new', '/restaurant/offers/courtyard-15', '/restaurant/offers/courtyard-15/edit', '/restaurant/offers/courtyard-15/publish', '/restaurant/branches/courtyard-sweimeh', '/restaurant/redemptions/RD-2086',
  '/merchant/catalog/new', '/merchant/catalog/signature-roses', '/merchant/catalog/signature-roses/edit', '/merchant/orders/JO-2031',
] as const;

function slug(route: string) {
  return route === '/' ? 'showcase' : route.slice(1).replace(/[^a-zA-Z0-9-]+/g, '-');
}
async function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}
async function ready(page: Page, route: string) {
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.ok(), 'SPA response for ' + route).toBeTruthy();
  await expect(page.locator('main').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Preview route awaiting feature implementation|Page not found|This preview is unavailable|Preview not found|مسار معاينة قيد التطوير|الصفحة غير موجودة/);
  await page.evaluate(() => document.fonts.ready);
}
async function switchArabic(page: Page) {
  const shared = page.getByTestId('language-switcher').filter({ visible: true }).first();
  if (await shared.count()) {
    await shared.click();
  } else {
    await page.getByRole('button', { name: 'Switch to Arabic', exact: true }).first().click();
  }
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.evaluate(() => document.fonts.ready);
}
async function verifyLayout(page: Page, route: string) {
  const measure = await page.evaluate(() => ({
    width: window.innerWidth,
    scroll: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth),
  }));
  expect(measure.scroll, route + ' page-level horizontal overflow').toBeLessThanOrEqual(measure.width + 2);
  // Every loaded image must have a usable intrinsic size. Lazy offscreen images
  // are checked after full-page capture where the browser chooses to load them.
  const broken = await page.locator('main img').evaluateAll(images => images
    .filter(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth === 0)
    .map(image => (image as HTMLImageElement).currentSrc || (image as HTMLImageElement).src));
  expect(broken, route + ' broken loaded images').toEqual([]);
}
async function capture(page: Page, route: string, locale: string, width: number) {
  await mkdir(screenshots, { recursive: true });
  // Full-page evidence should include images normally loaded on scroll.
  await page.locator('main img').evaluateAll(async images => {
    const elements = images.filter((image): image is HTMLImageElement => image instanceof HTMLImageElement);
    for (const image of elements) image.loading = 'eager';
    await Promise.all(elements.map(image => image.decode().catch(() => undefined)));
  });
  await page.screenshot({ path: join(screenshots, slug(route) + '-' + locale + '-' + width + '.png'), fullPage: true, animations: 'disabled' });
  await verifyLayout(page, route);
}

test.describe('Phase 01 route coverage and render QA', () => {
  for (const route of mainRoutes) {
    test('desktop English ' + route, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      const errors = await watch(page);
      await ready(page, route);
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
      await capture(page, route, 'en', 1440);
      expect(errors, route + ' console/runtime errors').toEqual([]);
    });
  }
  for (const route of majorRoutes) {
    test('desktop Arabic ' + route, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      const errors = await watch(page);
      await ready(page, route);
      await switchArabic(page);
      await capture(page, route, 'ar', 1440);
      expect(errors).toEqual([]);
    });
  }
  for (const route of secondaryRoutes) {
    test('secondary desktop ' + route, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      const errors = await watch(page);
      await ready(page, route);
      await capture(page, route, 'en', 1440);
      // Direct request links open a native modal drawer. Its background is
      // intentionally inert; dismiss it, switch locale, and reopen via the row.
      if (route === '/hotel/requests/JR-1042') {
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).not.toBeVisible();
        await switchArabic(page);
        await page.locator(`main a[href="${route}"]`).first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
      } else {
        await switchArabic(page);
      }
      await capture(page, route, 'ar', 1440);
      expect(errors).toEqual([]);
    });
  }
  for (const route of mainRoutes.filter(route => !criticalRoutes.some(r => r === route))) {
    test('main narrow ' + route, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const errors = await watch(page);
      await ready(page, route);
      await capture(page, route, 'en', 390);
      await switchArabic(page);
      await capture(page, route, 'ar', 390);
      expect(errors).toEqual([]);
    });
  }
  for (const route of criticalRoutes) {
    for (const width of [320, 360, 390, 768, 1024]) {
      test('critical responsive ' + route + ' at ' + width, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 960 });
        const errors = await watch(page);
        await ready(page, route);
        await capture(page, route, 'en', width);
        await switchArabic(page);
        await capture(page, route, 'ar', width);
        expect(errors).toEqual([]);
      });
    }
  }
});

test('shared presentation selectors navigate and preserve locale in SPA', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, '/hotel');
  await switchArabic(page);
  await page.getByTestId('demo-controller-trigger').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByTestId('profile-switcher').selectOption('maison-noura');
  await expect(dialog.getByTestId('profile-switcher')).toHaveValue('maison-noura');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await page.getByTestId('presentation-nav-restaurant').filter({visible:true}).click();
  await expect(page).toHaveURL(/\/restaurant\/?$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('demo-controller-trigger').click();
  await expect(dialog.getByTestId('profile-switcher')).toHaveValue('maison-noura');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/hotel\/?$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/restaurant\/?$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});

test('reduced-motion presentation remains usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, '/');
  await verifyLayout(page, '/');
  await ready(page, '/guest/home');
  await verifyLayout(page, '/guest/home');
  await ready(page, '/restaurant/cashier');
  await verifyLayout(page, '/restaurant/cashier');
});

