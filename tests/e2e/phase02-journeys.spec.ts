import { test, expect, type Page, type FrameLocator } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const evidence = 'docs/reviews/phase02/after';
const frame = (page: Page) => page.frameLocator('iframe[data-testid="guest-device-frame"]');
const menu = '/guest/dining/resort/seafront-table/menu';
test.setTimeout(90000);

async function open(page: Page, route: string) {
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.ok(), route).toBeTruthy();
  await expect(page.locator('main h1').first()).toBeVisible();
}

async function capture(page: Page, name: string, target: Page | FrameLocator = page) {
  await mkdir(evidence, { recursive: true });
  await target.locator('html').evaluate(async el => {
    await el.ownerDocument.fonts.ready;
    const images = Array.from(el.ownerDocument.querySelectorAll('main img')) as HTMLImageElement[];
    for (const img of images) img.loading = 'eager';
    await Promise.all(images.map(img => img.decode().catch(() => undefined)));
  });
  const metrics = await target.locator('html').evaluate(el => {
    const doc = el.ownerDocument, view = doc.defaultView!;
    return { width: view.innerWidth, scroll: Math.max(el.scrollWidth, doc.body.scrollWidth),
      guest: !!doc.querySelector('.g-guest'), gutter: view.innerWidth - el.clientWidth,
      scrollbar: view.getComputedStyle(el).scrollbarWidth,
      broken: [...doc.querySelectorAll('main img')].filter(img => img instanceof HTMLImageElement && img.complete && !img.naturalWidth).map(img => (img as HTMLImageElement).src) };
  });
  expect(metrics.scroll - metrics.width, `${name}: horizontal overflow`).toBeLessThanOrEqual(2);
  expect(metrics.broken, `${name}: broken images`).toEqual([]);
  if (metrics.guest) { expect(metrics.scrollbar).toBe('none'); expect(metrics.gutter).toBe(0); }
  await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: target === page, animations: 'disabled' });
}

async function addCoffee(page: Page, framed = false) {
  const target = framed ? frame(page) : page;
  await target.getByRole('button', { name: 'Add Iced coffee', exact: true }).click();
  await target.getByRole('checkbox', { name: /Extra espresso shot/ }).check();
  await target.getByLabel('Kitchen note (optional)').fill('Less ice, please');
  await target.getByRole('button', { name: /Add to cart/ }).click();
  await expect(target.getByRole('status').filter({ hasText: 'Added to cart' })).toBeVisible();
  await target.getByRole('link', { name: /Your cart/ }).first().click();
  await expect(target.getByRole('heading', { name: 'Your cart', exact: true })).toBeVisible();
  await expect(target.locator('.gad-pricing')).toContainText('3.45');
  await target.getByRole('link', { name: 'Choose delivery' }).click();
  await expect(target.getByRole('heading', { name: 'Delivery & confirmation' })).toBeVisible();
  return target;
}

test('Phase 02 hotel campaign controls remove the guest placement, restore a square artwork, and open a curated menu', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/hotel/promotions');
  await capture(page, 'hotel-promotions-en-light');
  const happy = page.locator('.hp-campaign-row').filter({ hasText: 'Happy Hour · 40%' });
  const breakfast = page.locator('.hp-campaign-row').filter({ hasText: 'Breakfast tomorrow' });
  await happy.getByRole('button', { name: 'Pause', exact: true }).click();
  await breakfast.getByRole('button', { name: 'Pause', exact: true }).click();
  await open(page, '/guest/home?view=device');
  const guest = frame(page);
  await expect(guest.getByTestId('guest-promotion-placement')).toHaveCount(0);
  await expect(guest.getByTestId('guest-primary-services')).toBeVisible();
  await capture(page, 'guest-home-no-campaign-frame-en-light', guest);
  await page.getByTestId('presentation-nav-hotel').filter({visible:true}).click();
  await page.getByRole('link', { name: 'Promotions & campaigns' }).click();
  await happy.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.getByTestId('presentation-nav-guest').filter({visible:true}).click();
  await expect(guest.getByTestId('guest-promotion-primary')).toContainText('Happy Hour');
  const artwork = guest.getByTestId('guest-promotion-primary').locator('img');
  const bounds = await artwork.evaluate(img => { const r = img.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, bottom: r.bottom, viewport: img.ownerDocument.defaultView!.innerHeight }; });
  expect(Math.abs(bounds.w - bounds.h)).toBeLessThanOrEqual(2);
  expect(bounds.top).toBeLessThan(bounds.viewport);
  await capture(page, 'guest-home-campaign-frame-en-light', guest);
  await guest.getByTestId('guest-promotion-primary').click();
  await expect(guest.getByRole('heading', { name: 'Happy Hour', exact: true })).toBeVisible();
  await capture(page, 'guest-promotion-detail-frame-en-light', guest);
  await guest.getByRole('link', { name: 'Explore eligible menu' }).click();
  await expect(page).toHaveURL(/still-lounge\/menu\?.*campaign=happy-hour/);
  await expect(guest.getByRole('button', { name: 'Drinks', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(guest.getByRole('heading', { name: 'Pastry selection' })).toHaveCount(0);
  await page.getByTestId('guest-device-standalone').click();
  await expect(page.getByRole('heading', { name: 'The Still Lounge', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/campaign=happy-hour/);
  await page.setViewportSize({width:390,height:844});
  await page.getByTestId('language-switcher').filter({visible:true}).first().click();
  await page.getByTestId('theme-switcher').filter({visible:true}).first().click();
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await capture(page, 'guest-curated-menu-native-ar-dark');
});

test('Phase 02 room order re-reviews changed prices and follows hotel fulfillment through to guest tracking', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, menu);
  const guest = await addCoffee(page);
  await guest.getByRole('radio', { name: 'My room' }).check();
  await guest.getByLabel('Delivery instructions (optional)').fill('Please knock');
  await guest.getByRole('button', { name: 'Review total & continue' }).click();
  await expect(guest.getByRole('button', { name: 'Confirm sample order' })).toBeVisible();
  // Expire the offer through the real demo controller while checkout stays mounted.
  await page.getByTestId('demo-controller-trigger').click();
  await page.getByTestId('demo-clock-input').fill('2026-11-30T18:01');
  await page.getByTestId('demo-clock-apply').click();
  await page.keyboard.press('Escape');
  await expect(guest.getByText('The order price or offer has changed.', { exact: false })).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Confirm sample order' })).toHaveCount(0);
  await expect(guest.locator('.gad-pricing')).toContainText('5.25');
  await capture(page, 'guest-checkout-price-changed-native-en-light');
  await guest.getByRole('button', { name: 'Review total & continue' }).click();
  await guest.getByRole('button', { name: 'Confirm sample order' }).click();
  await expect(page).toHaveURL(/\/guest\/dining-orders\//);
  const id = new URL(page.url()).pathname.split('/').pop()!;
  await expect(page.getByRole('heading', { name: 'Your dining order' })).toBeVisible();
  await expect(page.locator('.gad-tracking-hero')).toContainText('Order received');
  await capture(page, 'guest-room-order-native-en-light');
  await page.setViewportSize({width:1440,height:900});
  await open(page, '/hotel/requests?type=dining');
  await page.getByRole('button', { name: `Open dining order ${id}`, exact: true }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('Room 412');
  await expect(drawer).toContainText('Please knock');
  await expect(drawer).toContainText('Less ice, please');
  await expect(drawer).toContainText('5.25');
  await expect(drawer.getByRole('button', { name: 'Confirm delivery', exact: true })).toHaveCount(0);
  await drawer.getByLabel('Assign staff member').selectOption('leila');
  await drawer.getByRole('button', { name: 'Save assignment' }).click();
  await expect(drawer.getByText('Order assignment updated.')).toBeVisible();
  await capture(page, 'hotel-dining-order-drawer-en-light');
  for (const action of ['Accept order', 'Start preparation', 'Mark ready', 'Dispatch order', 'Confirm delivery']) {
    await drawer.getByRole('button', { name: action, exact: true }).click();
    await drawer.getByRole('button', { name: 'Confirm status update' }).click();
    await expect(drawer.getByText('Order status updated.')).toBeVisible();
  }
  await expect(drawer.getByText('This order is closed.', { exact:false })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await open(page, '/hotel/analytics');
  await expect(page.getByTestId('commerce-analytics')).toBeVisible();
  await capture(page, 'hotel-analytics-after-delivery-en-light');
  await page.setViewportSize({width:390,height:844});
  await open(page, `/guest/dining-orders/${id}`);
  await expect(page.locator('.gad-tracking-hero')).toContainText('Delivered');
  await page.getByTestId('language-switcher').filter({visible:true}).first().click();
  await page.getByTestId('theme-switcher').filter({visible:true}).first().click();
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await capture(page, 'guest-delivered-tracking-native-ar-dark');
  await open(page, `/guest/dining-orders/${id}?room=410`);
  await expect(page.getByRole('heading', { name: 'Your dining order' })).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Please knock');
  await open(page, '/guest/activity?room=410');
  await expect(page.locator('main')).not.toContainText(id);
});

for (const kind of ['pool','beach'] as const) {
  test(`Phase 02 ${kind} location selection routes the exact point and instructions to hotel requests`, async ({ page }) => {
    await page.setViewportSize({width:1440,height:900});
    await open(page, `${menu}?view=device`);
    const guest = await addCoffee(page, true);
    await guest.getByRole('radio', {name:kind === 'pool' ? 'Poolside' : 'Beach', exact: true}).check();
    await expect(guest.getByRole('button', {name:'Review total & continue'})).toBeDisabled();
    await guest.getByRole('combobox', {name:'Location',exact:true}).selectOption(kind === 'pool' ? 'main-pool' : 'dead-sea-beach');
    await guest.getByRole('combobox', {name:'Area / zone',exact:true}).selectOption(kind === 'pool' ? 'pool-deck' : 'beach-seating');
    await guest.getByRole('combobox', {name:'Delivery point',exact:true}).selectOption(kind === 'pool' ? 'pool-lounger-2' : 'beach-table-3');
    await guest.getByLabel('Delivery instructions (optional)').fill(`QA ${kind} delivery`);
    await capture(page, `guest-${kind}-checkout-frame-en-light`, guest);
    await guest.getByRole('button', {name:'Review total & continue'}).click();
    await guest.getByRole('button', {name:'Confirm sample order'}).click();
    await expect(page).toHaveURL(/\/guest\/dining-orders\//);
    const id = new URL(page.url()).pathname.split('/').pop()!;
    const expectedPoint = kind === 'pool' ? 'Lounger 2' : 'Table 3';
    await expect(guest.locator('.gad-page')).toContainText(expectedPoint);
    await page.getByTestId('presentation-nav-hotel').filter({visible:true}).click();
    await page.goto('/hotel/requests?type=dining');
    await page.getByRole('button', {name:`Open dining order ${id}`, exact:true}).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toContainText(expectedPoint);
    await expect(drawer).toContainText(`QA ${kind} delivery`);
    await expect(drawer).toContainText('3.45');
    await page.keyboard.press('Escape');
    await open(page, `/guest/dining-orders/${id}?view=device`);
    await guest.getByRole('button', {name:'Cancel order', exact:true}).click();
    await guest.getByRole('button', {name:'Yes, cancel order'}).click();
    await expect(guest.locator('.gad-tracking-hero')).toContainText('Cancelled');
    await open(page, '/hotel/requests?type=dining');
    await expect(page.getByRole('button', {name:`Open dining order ${id}`, exact:true})).toContainText('Cancelled');
  });
}

test('Phase 02 hotel location and venue controls affect the guest and retain property isolation', async ({ page }) => {
  await page.setViewportSize({width:1440,height:900});
  await open(page, '/hotel/locations');
  await page.locator('.hc-location-card').filter({has:page.getByRole('heading',{name:'Pool',exact:true})}).getByRole('button',{name:'Disable',exact:true}).click();
  await capture(page, 'hotel-locations-disabled-en-light');
  await open(page, menu);
  const guest = await addCoffee(page);
  await expect(guest.getByRole('radio',{name:/Poolside/})).toBeDisabled();
  await expect(guest.getByRole('radio',{name:'Beach',exact:true})).toBeEnabled();
  await open(page,'/hotel/dining');
  await page.locator('.hc-venue-card').filter({has:page.getByRole('heading',{name:'Shoreline Dining',exact:true})}).getByRole('button',{name:'Disable',exact:true}).click();
  await capture(page,'hotel-dining-disabled-en-light');
  await open(page,menu);
  await expect(page.getByRole('button',{name:'Add Iced coffee',exact:true})).toBeDisabled();
  await page.getByTestId('demo-controller-trigger').click();
  await page.getByTestId('profile-switcher').selectOption('maison-noura');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading',{name:'Noura Table',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Add Iced coffee',exact:true})).toBeEnabled();
  await expect(page.getByRole('link',{name:/Your cart/}).first()).toContainText('0');
  await capture(page,'guest-menu-other-property-en-light');
});

test('Phase 02 demo clock drives visibility and availability separately; breakfast is stay eligible', async ({ page }) => {
  await page.setViewportSize({width:1440,height:900});
  await open(page, '/guest/home?view=device');
  const guest = frame(page);
  const time = async (value: string) => {
    await page.getByTestId('demo-controller-trigger').click();
    await page.getByTestId('demo-clock-input').fill(value);
    await page.getByTestId('demo-clock-apply').click();
    await expect(page.getByTestId('demo-clock-input')).toHaveValue(value);
    await page.keyboard.press('Escape');
  };
  await time('2026-11-30T15:30');
  await expect(guest.getByTestId('guest-promotion-primary')).toContainText('Happy Hour');
  await guest.getByTestId('guest-promotion-primary').click();
  await expect(guest.getByText('Outside offer hours', {exact:true})).toBeVisible();
  await expect(guest.getByRole('link',{name:'Explore eligible menu'})).toHaveCount(0);
  await capture(page,'guest-promotion-outside-hours-frame-en-light',guest);
  await time('2026-11-30T16:00');
  await expect(guest.getByRole('link',{name:'Explore eligible menu'})).toBeVisible();
  await time('2026-11-30T18:01');
  await open(page,'/guest/home?view=device&room=412');
  await expect(guest.getByTestId('guest-promotion-primary')).toContainText('Breakfast tomorrow');
  await expect(guest.getByTestId('guest-promotion-placement')).not.toContainText('Happy Hour');
  await capture(page,'guest-breakfast-frame-en-light',guest);
  await open(page,'/guest/home?view=device&room=410');
  await expect(guest.getByTestId('guest-promotion-placement')).toHaveCount(0);
});

test('Phase 02 responsive visual evidence covers Arabic dark hotel pages and guest native and device layouts', async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  const arabic = async () => {
    if (await page.locator('html').getAttribute('lang') !== 'ar') await page.getByTestId('language-switcher').filter({visible:true}).first().click();
    await expect(page.locator('html')).toHaveAttribute('dir','rtl');
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  };
  await page.setViewportSize({width:1440,height:900});
  await open(page,'/hotel/promotions');
  await page.getByTestId('language-switcher').filter({visible:true}).first().click();
  await page.getByTestId('theme-switcher').filter({visible:true}).first().click();
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await capture(page,'hotel-promotions-desktop-ar-dark');
  await open(page,'/guest/home?view=device');
  await arabic();
  const guest = frame(page);
  await expect(guest.locator('html')).toHaveAttribute('dir','rtl');
  await expect(guest.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(guest.getByTestId('guest-promotion-primary')).toBeVisible();
  await capture(page,'guest-home-campaign-frame-ar-dark',guest);
  await page.setViewportSize({width:320,height:720});
  await open(page,menu);
  await arabic();
  await expect(page.getByRole('button',{name:/أضف|إضافة/}).first()).toBeVisible();
  await capture(page,'guest-menu-native-320-ar-dark');
  await page.setViewportSize({width:390,height:844});
  for (const route of ['promotions','dining','locations','requests?type=dining','analytics']) {
    await open(page,`/hotel/${route}`);
    await arabic();
    await capture(page,`hotel-${route.split('?')[0]}-mobile-ar-dark`);
  }
  expect(runtimeErrors).toEqual([]);
});
