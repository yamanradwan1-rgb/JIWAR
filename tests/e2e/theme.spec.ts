import { expect, test } from '@playwright/test';

test('theme persists and synchronizes the framed guest with language and navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const root = page.locator('html');
  const toggle = page.getByTestId('theme-switcher').filter({ visible: true }).first();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await toggle.click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('jiwar.theme'))).toBe('dark');
  await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
  await expect(root).toHaveAttribute('lang', 'ar');
  await page.getByTestId('presentation-nav-guest').filter({ visible: true }).click();
  const frame = page.frameLocator('iframe[data-testid="guest-device-frame"]');
  await expect(frame.locator('main h1').first()).toBeVisible();
  await expect(frame.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(frame.locator('html')).toHaveAttribute('lang', 'ar');
  const before = page.url();
  await toggle.click();
  await expect(frame.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveAttribute('lang', 'ar');
  expect(page.url()).toBe(before);
  await toggle.click();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(frame.locator('html')).toHaveAttribute('data-theme', 'dark');
});

for (const width of [360, 390]) {
  test(`native mobile theme controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 844 });
    await page.goto('/guest/home');
    const theme = page.getByTestId('theme-switcher').filter({ visible: true }).first();
    await expect(theme).toBeVisible();
    await theme.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('guest-primary-services')).toBeVisible();
    await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth)).toBeLessThanOrEqual(2);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await theme.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
}
