import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const screenshots = 'docs/reviews/phase01-3/legacy-regression/journeys';
async function open(page: Page, route: string) {
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.ok(), route).toBeTruthy();
  await expect(page.locator('main').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Preview route awaiting feature implementation|Page not found|This preview is unavailable|Preview not found/);
}
async function shot(page: Page, name: string) {
  await mkdir(screenshots, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage: true, animations: 'disabled' });
  const size = await page.evaluate(() => [innerWidth, Math.max(document.body.scrollWidth, document.documentElement.scrollWidth)]);
  expect(size[1], `${name} viewport overflow`).toBeLessThanOrEqual(size[0] + 2);
}

for (const arabic of [false, true]) {
  test(`simulated QR entry and voucher illustration in ${arabic ? 'Arabic' : 'English'}`, async ({ page }) => {
    await page.setViewportSize({ width: arabic ? 320 : 390, height: 844 });
    await open(page, '/guest');
    if (arabic) await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    const trigger = page.getByRole('button', { name: arabic ? 'معاينة الدخول عبر رمز QR' : 'Simulated QR entry' });
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.ji-qr-preview')).toBeVisible();
    await shot(page, `guest-qr-entry-${arabic ? 'ar-320' : 'en-390'}`);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await dialog.getByRole('link', { name: arabic ? 'المتابعة للإقامة التجريبية' : 'Continue to sample stay' }).click();
    await expect(page).toHaveURL(/\/guest\/activate/);
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await open(page, '/guest/vouchers/JW-8K42M');
    if (arabic) await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(page.locator('main .ji-qr-preview')).toBeVisible();
    await shot(page, `guest-voucher-qr-${arabic ? 'ar-320' : 'en-390'}`);
  });
}

test('guest service preview is navigable and leaves hotel fixtures unchanged', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/guest/services/extra-towels');
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await page.getByLabel('Optional note').fill('Sample: fresh towels, please.');
  await page.getByRole('link', { name: 'Review request' }).click();
  await expect(page.getByText('Sample: fresh towels, please.', { exact: true })).toBeVisible();
  await shot(page, 'guest-service-review-en-390');
  await page.getByRole('link', { name: 'Open confirmation preview' }).click();
  await expect(page.getByText('JR-1042', { exact: true }).first()).toBeVisible();
  await shot(page, 'guest-service-confirmation-en-390');
  await open(page, '/hotel/requests/JR-1042');
  await expect(page.locator('body')).toContainText('Extra towels');
  await expect(page.locator('body')).toContainText('Pending');
  await shot(page, 'hotel-shared-request-en-390');
  // The guest's locally edited draft is not a hotel record.
  await expect(page.locator('body')).not.toContainText('Sample: fresh towels, please.');
  const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
  expect(storage).toEqual({ local: 0, session: 0 });
});

test('cashier validation and redemption remain separate UI previews', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/restaurant/cashier');
  await page.getByRole('button', { name: 'Validate voucher', exact: true }).click();
  await expect(page.getByText('Enter a sample reference first.')).toBeVisible();
  await page.getByRole('button', { name: 'Use sample reference' }).click();
  await expect(page.getByTestId('cashier-reference')).toHaveValue('JW-8K42M');
  await page.getByRole('button', { name: 'Validate voucher', exact: true }).click();
  await expect(page.getByTestId('cashier-state')).toHaveAttribute('data-state', 'valid');
  await shot(page, 'cashier-valid-en-390');
  await page.getByRole('button', { name: 'Review confirmation', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByTestId('cashier-state')).toHaveAttribute('data-state', 'valid');
  await page.getByRole('button', { name: 'Review confirmation', exact: true }).click();
  await page.getByRole('button', { name: 'Open sample receipt', exact: true }).click();
  await expect(page.getByTestId('cashier-state')).toHaveAttribute('data-state', 'receipt');
  await shot(page, 'cashier-receipt-en-390');
  await open(page, '/guest/vouchers/JW-8K42M');
  await expect(page.locator('main')).toContainText('Issued');
  await open(page, '/restaurant/redemptions');
  await expect(page.locator('main')).not.toContainText('JW-8K42M');
});

test('each cashier outcome can be opened directly in both languages', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const state of ['idle','validating','valid','already-redeemed','expired','revoked','ineligible-branch','not-found','receipt']) {
    await open(page, `/restaurant/cashier?state=${state}`);
    await expect(page.getByTestId('cashier-state')).toHaveAttribute('data-state', state);
    await shot(page, `cashier-${state}-en-390`);
    await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByTestId('cashier-state')).toHaveAttribute('data-state', state);
    await shot(page, `cashier-${state}-ar-390`);
  }
});

test('guest tracking state selectors preserve distinct example lifecycles', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  const domains = [
    { route: '/guest/requests/JR-1042', states: ['pending','accepted','in_progress','completed','rejected','cancelled'] },
    { route: '/guest/vouchers/JW-8K42M', states: ['issued','redeemed','expired','revoked'] },
    { route: '/guest/orders/JO-2031', states: ['pending','accepted','preparing','out_for_delivery','delivered','rejected','cancelled','delivery_failed'] },
  ];
  for (const domain of domains) {
    for (const state of domain.states) {
      await open(page, `${domain.route}?state=${state}`);
      await expect(page.getByLabel('Preview state')).not.toBeVisible();
      await page.getByTestId('demo-controller-trigger').click();
      await page.getByTestId('presentation-inspection-toggle').click();
      await page.keyboard.press('Escape');
      await expect(page.getByLabel('Preview state')).toBeVisible();
      await expect(page.getByLabel('Preview state')).toHaveValue(state);
      await shot(page, `${domain.route.split('/')[2]}-${state}-en-390`);
    }
  }
});

test('demo controller changes presentation only and reset retains language', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/');
  await page.getByTestId('demo-controller-trigger').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('profile-switcher').selectOption('maison-noura');
  await expect(dialog).toContainText('Maison Noura');
  await dialog.getByTestId('language-switcher').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await shot(page, 'demo-context-ar-390');
  await dialog.getByTestId('demo-tab-journeys').click();
  await dialog.getByTestId('demo-scenario-select').selectOption('gift');
  await shot(page, 'demo-gift-journey-ar-390');
  await dialog.getByTestId('demo-tab-feed').click();
  await shot(page, 'demo-feed-ar-390');
  await dialog.getByTestId('demo-reset-request').click();
  await dialog.getByTestId('demo-reset-confirm').click();
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('demo-controller-trigger').click();
  await expect(dialog.getByTestId('profile-switcher')).toHaveValue('dead-sea');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
});
