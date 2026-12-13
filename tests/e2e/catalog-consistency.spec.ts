import { test, expect, type Page } from '@playwright/test';

async function catalog(page: Page, route: string, card: string, price: string, arabic: boolean) {
  await page.goto(route);
  await expect(page.locator(card)).toHaveCount(8);
  if (arabic) {
    await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  }
  return page.locator(card).evaluateAll((cards, selector) => cards.map(card => ({
    title: card.querySelector('h2')?.textContent?.trim(),
    price: card.querySelector(selector)?.textContent?.trim(),
    image: card.querySelector('img')?.getAttribute('src'),
  })), price);
}

for (const arabic of [false, true]) {
  test(`approved gift catalog matches merchant in ${arabic ? 'Arabic' : 'English'}`, async ({ page }) => {
    await page.setViewportSize({ width: arabic ? 390 : 1440, height: 900 });
    const guest = await catalog(page, '/guest/occasions', '.g-product-card', '.g-price', arabic);
    const merchant = await catalog(page, '/merchant/catalog', '.m-product-card', '.m-product-bottom strong bdi', arabic);
    expect(guest).toEqual(merchant);
    await page.goto('/guest/products/macaron-box');
    if (arabic) await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(page.getByRole('button', { name: arabic ? 'مراجعة تفاصيل الهدية' : 'Review gift details' })).toBeDisabled();
  });
}

test('only approved dining relationship opens a voucher preview', async ({ page }) => {
  await page.goto('/guest/offers/courtyard-table');
  await expect(page.getByRole('link', { name: 'Open voucher preview' })).toHaveAttribute('href', '/guest/vouchers/JW-8K42M');
  for (const id of ['salt-olive', 'juniper-kitchen']) {
    await page.goto(`/guest/offers/${id}`);
    await expect(page.getByRole('button', { name: 'Open voucher preview' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Open voucher preview' })).toHaveCount(0);
  }
  await page.goto('/guest/vouchers/JW-SO10A');
  await expect(page.getByText('This preview is unavailable', { exact: true })).toBeVisible();
});

test('guest unavailable service matches hotel catalog and cannot proceed', async ({ page }) => {
  await page.goto('/guest/services/breakfast-tray');
  await expect(page.getByRole('button', { name: 'Review request' })).toBeDisabled();
  await expect(page.getByText('Currently unavailable', { exact: true }).first()).toBeVisible();
});
