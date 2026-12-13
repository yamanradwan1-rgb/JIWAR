import { expect, test } from '@playwright/test';

test('conditional dialog unmount restores focus after Escape and button dismissal', async ({ page }) => {
  await page.goto('/design-system');
  const trigger = page.getByRole('button', { name: 'Preview dialog', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Review your selection' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await trigger.click();
  await dialog.getByRole('button', { name: 'Close preview' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('switching a conditional dialog to a drawer preserves native modal focus', async ({ page }) => {
  await page.goto('/design-system');
  const trigger = page.getByRole('button', { name: 'Preview dialog', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Review your selection' });
  await dialog.getByRole('button', { name: 'Inspect details instead' }).click();
  await expect(dialog).toHaveCount(0);
  const drawer = page.getByRole('dialog', { name: 'Request detail preview' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
  await expect(trigger).not.toBeFocused();
  await page.keyboard.press('Tab');
  await expect(trigger).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).not.toBeVisible();
  await expect(trigger).toBeFocused();
});
