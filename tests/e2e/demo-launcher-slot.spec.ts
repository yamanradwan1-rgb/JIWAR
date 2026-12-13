import { expect, test } from '@playwright/test';

test('operations topbar docks one demo launcher without narrow-screen overflow', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 844 });
  for (const route of ['hotel', 'restaurant', 'merchant']) {
    await page.goto('/' + route);
    const topbar = page.locator('.ji-topbar');
    const slot = page.locator('.ji-topbar-start > [data-demo-launcher-slot]');
    const trigger = page.getByTestId('demo-controller-trigger');
    await expect(slot).toHaveCount(1);
    await expect(slot.getByTestId('demo-controller-trigger')).toBeVisible();
    await expect(trigger).toHaveCount(1);
    for (const locale of ['en', 'ar']) {
      if (locale === 'ar') await topbar.getByTestId('language-switcher').click();
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await page.evaluate(() => document.fonts.ready);
      const bounds = await slot.boundingBox();
      const triggerBounds = await trigger.boundingBox();
      expect(bounds, route + ' ' + locale).not.toBeNull();
      expect(triggerBounds).not.toBeNull();
      expect(bounds!.width).toBe(44);
      expect(bounds!.height).toBe(44);
      expect(triggerBounds!.width).toBe(44);
      expect(triggerBounds!.height).toBe(44);
      expect(triggerBounds!.x).toBeGreaterThanOrEqual(0);
      expect(triggerBounds!.x + triggerBounds!.width).toBeLessThanOrEqual(320);
      const layout = await page.evaluate(() => {
        const header = document.querySelector('.ji-topbar-start')!;
        const children = Array.from(header.children).filter(el => el.getBoundingClientRect().width > 0);
        const rects = children.map(el => el.getBoundingClientRect()).sort((a, b) => a.left - b.left);
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          overlaps: rects.some((rect, i) => i > 0 && rect.left < rects[i - 1].right - 0.5),
        };
      });
      expect(layout.overflow, route + ' ' + locale).toBeLessThanOrEqual(2);
      expect(layout.overlaps, route + ' ' + locale).toBe(false);
      await topbar.screenshot({ path: testInfo.outputPath(route + '-' + locale + '-320.png'), animations: 'disabled' });
      if (route === 'hotel') {
        await trigger.click();
        await expect(page.locator('.dc-drawer')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('.dc-drawer')).not.toBeVisible();
        await expect(trigger).toBeFocused();
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/hotel');
  await expect(page.locator('.ji-topbar-start > [data-demo-launcher-slot]').getByTestId('demo-controller-trigger')).toBeVisible();
  await expect(page.getByTestId('demo-controller-trigger')).toHaveCount(1);
  await page.locator('.ji-topbar').screenshot({ path: testInfo.outputPath('hotel-en-1440.png'), animations: 'disabled' });
});
