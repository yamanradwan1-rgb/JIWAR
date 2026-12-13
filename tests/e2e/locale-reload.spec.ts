import { expect, test, type Page } from '@playwright/test';

const detail = '/guest/services/extra-towels';
const control = (page: Page, name: 'theme' | 'language') =>
  page.getByTestId(name + '-switcher').filter({ visible: true }).first();

// A locale edit must not replace the router's draft, index or entry key.
const routeState = (page: Page) => page.evaluate(() => ({
  url: location.href, length: history.length,
  index: history.state?.idx, key: history.state?.key, payload: history.state?.usr,
}));

for (const view of [
  { name: 'phone', width: 390, height: 844, framed: false },
  { name: 'desktop', width: 1440, height: 900, framed: false },
  { name: 'desktop frame', width: 1440, height: 900, framed: true },
]) {
  test('reload restores Arabic and dark mode, not an unsent draft: ' + view.name, async ({ page }) => {
    await page.setViewportSize({ width: view.width, height: view.height });
    const query = view.framed ? '?view=device' : '';
    const guest = view.framed ? page.frameLocator('iframe[data-testid="guest-device-frame"]') : page;
    await page.goto('/guest/services' + query);
    await expect(guest.locator('main h1')).toHaveText('Hotel services');
    await control(page, 'language').click();
    await control(page, 'theme').click();
    await expect(guest.locator('main h1')).toHaveText('خدمات الفندق');
    await guest.locator('a[href="' + detail + query + '"]').first().click();
    await expect(guest.locator('main h1')).toHaveText('مناشف إضافية');
    await guest.locator('#service-note').fill('Unsent example');
    const before = await routeState(page);

    await page.reload();
    await expect(guest.locator('#service-note')).toHaveValue('');
    expect(await routeState(page)).toEqual(before);
    for (const root of view.framed ? [page, guest] : [page]) {
      await expect(root.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(root.locator('html')).toHaveAttribute('lang', 'ar');
      await expect(root.locator('html')).toHaveAttribute('dir', 'rtl');
    }
    await expect(guest.locator('main h1')).toHaveText('مناشف إضافية');
    await control(page, 'language').click();
    await expect(guest.locator('html')).toHaveAttribute('lang', 'en');
    await page.reload();
    await expect(guest.locator('main h1')).toHaveText('Extra towels');
    await expect(guest.locator('html')).toHaveAttribute('dir', 'ltr');
  });
}

test('a new direct entry and an independent tab do not inherit a demo locale', async ({ page, context }) => {
  await page.goto(detail);
  await control(page, 'language').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  const other = await context.newPage();
  try {
    await other.goto(detail);
    await expect(other.locator('main h1')).toHaveText('Extra towels');
    await expect(page.locator('main h1')).toHaveText('مناشف إضافية');
  } finally {
    await other.close();
  }
  await page.goto('/guest/services');
  await expect(page.locator('main h1')).toHaveText('Hotel services');
});

test('an alternate hotel keeps the live locale but does not pass it to the default hotel on reload', async ({ page }) => {
  await page.goto(detail);
  await control(page, 'language').click();
  await page.getByTestId('demo-controller-trigger').click();
  await page.getByRole('dialog').getByTestId('profile-switcher').selectOption('maison-noura');
  await page.keyboard.press('Escape');
  await expect(page.locator('main h1')).toHaveText('مناشف إضافية');
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('Extra towels');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('the last explicit language survives Back, Forward and reload without replacing the review entry', async ({ page }) => {
  await page.goto(detail);
  await page.getByLabel('Optional note').fill('Sample for the review');
  await page.getByRole('link', { name: 'Review request' }).click();
  await expect(page.getByText('Sample for the review', { exact: true })).toBeVisible();
  const before = await routeState(page);
  await control(page, 'language').click();
  await expect(page.locator('main h1')).toHaveText('راجع طلبك');
  expect(await routeState(page)).toEqual(before);
  await page.goBack();
  await expect(page.getByLabel('ملاحظة اختيارية')).toHaveValue('Sample for the review');
  await page.goForward();
  await expect(page.locator('main h1')).toHaveText('راجع طلبك');
  expect(await routeState(page)).toEqual(before);
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('راجع طلبك');
  await expect(page.locator('main')).not.toContainText('Sample for the review');
});

test('the fixed-time preview restores Arabic on reload but not on a new visit', async ({ page }) => {
  await page.clock.setFixedTime('2026-11-30T16:30:00+03:00');
  await page.goto(detail);
  await control(page, 'language').click();
  await expect(page.locator('main h1')).toHaveText('مناشف إضافية');
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('مناشف إضافية');
  await page.goto(detail);
  await expect(page.locator('main h1')).toHaveText('Extra towels');
});
