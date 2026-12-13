import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test('visual foundation guest and operations composition, RTL and dialogs', async ({ page }) => {
  const path = 'docs/reviews/phase01-3/legacy-regression/foundation';
  await mkdir(path, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
    await page.goto('/design-system');
    await expect(page.getByRole('heading', { name: 'A considered foundation' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path + '/en-' + width + '.png', fullPage: true, animations: 'disabled' });
    const enOverflow = await page.evaluate(() => ({width: innerWidth, scroll: document.documentElement.scrollWidth, body: document.body.scrollWidth}));
    expect(enOverflow.scroll - enOverflow.width, 'EN '+width+' '+JSON.stringify(enOverflow)).toBeLessThanOrEqual(2);
    await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'أساس صُمّم بعناية' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path + '/ar-' + width + '.png', fullPage: true, animations: 'disabled' });
    const arOverflow = await page.evaluate(() => ({width: innerWidth, scroll: document.documentElement.scrollWidth, body: document.body.scrollWidth}));
    expect(arOverflow.scroll - arOverflow.width, 'AR '+width+' '+JSON.stringify(arOverflow)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/design-system');
  await page.getByRole('searchbox', {name:'Search records'}).fill('no-matching-reference');
  await expect(page.getByText('No matching records')).toBeVisible();
  await page.getByRole('searchbox', {name:'Search records'}).clear();
  await page.getByRole('button', { name: 'Preview dialog' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: path + '/dialog-en.png', animations:'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name:'Inspect details' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path:path+'/drawer-en.png', animations:'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(errors).toEqual([]);
});

