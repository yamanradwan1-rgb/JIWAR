import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import type { CommerceState } from '../../src/features/hotel-commerce/types';

const output = 'docs/reviews/phase01-3/legacy-regression/framed';
const canvas = 'guest-device-canvas';
const frameId = 'guest-device-frame';
const frameSelector = 'iframe[data-testid="guest-device-frame"]';
const phone = (page: Page) => page.frameLocator(frameSelector);
const framed = (route: string) => route + (route.includes('?') ? '&' : '?') + 'view=device';
const device = (page: Page) => page.getByTestId(frameId);
const image = async (page: Page, label: string) => {
  await mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  if (await device(page).count()) await phone(page).locator('html').evaluate(() => document.fonts.ready);
  await page.screenshot({ path: output + '/' + label + '.png', animations: 'disabled' });
};
const errorsFor = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
async function assertOnlyPromotionImpressions(page: Page) {
  const key = 'jiwar.hotel-commerce.v1';
  await expect.poll(() => page.evaluate(k => ({keys:Object.keys(localStorage), session:sessionStorage.length, data:localStorage.getItem(k)}),key).then(v => v.keys)).toEqual([key]);
  const storage = await page.evaluate(k => ({keys:Object.keys(localStorage), session:sessionStorage.length, data:localStorage.getItem(k)}),key);
  expect(storage.keys).toEqual([key]);
  expect(storage.session).toBe(0);
  const data = JSON.parse(storage.data!) as CommerceState;
  expect(data.version).toBe(1);
  let impressions = 0;
  for (const property of Object.values(data.properties)) {
    expect(property.orders).toEqual([]);
    expect(property.carts).toEqual({});
    expect(property.interactions.every(i => i.kind === 'impression')).toBe(true);
    impressions += property.interactions.length;
  }
  expect(impressions).toBeGreaterThan(0);
}
async function openDevice(page: Page, route: string) {
  const response = await page.goto(framed(route));
  expect(response?.ok()).toBeTruthy();
  await expect(page.getByTestId(canvas)).toBeVisible();
  await expect(device(page)).toBeVisible();
  await expect(phone(page).locator('main h1').first()).toBeVisible();
}
async function switchArabic(page: Page) {
  await page.getByTestId('language-switcher').filter({visible:true}).first().click();
  await expect(page.locator('html')).toHaveAttribute('lang','ar');
  if (await device(page).count()) await expect(phone(page).locator('html')).toHaveAttribute('dir','rtl');
}
async function assertPhone(page: Page, width = 390, height = 844) {
  await expect(device(page)).toHaveCount(1);
  await expect(device(page)).toHaveAttribute('title', /.+/);
  const measure = () => phone(page).locator('html').evaluate(el => ({
    width: el.ownerDocument.defaultView!.innerWidth,
    height: el.ownerDocument.defaultView!.innerHeight,
    scrollWidth: el.scrollWidth,
    mobile: el.ownerDocument.defaultView!.matchMedia('(max-width: 767px)').matches,
  }));
  await expect.poll(async () => { const {width, height, mobile} = await measure(); return {width,height,mobile}; }).toEqual({width,height,mobile:true});
  const inner = await measure();
  expect(inner.scrollWidth).toBeLessThanOrEqual(width + 2);
  const bounds = await device(page).boundingBox();
  const outer = page.viewportSize()!;
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(-1);
  expect(bounds!.y).toBeGreaterThanOrEqual(-1);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(outer.width + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(outer.height + 1);
  expect(bounds!.width / width).toBeGreaterThanOrEqual(.675);
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - innerWidth,
    y: document.documentElement.scrollHeight - innerHeight,
  }));
  expect(overflow.x).toBeLessThanOrEqual(2);
  expect(overflow.y).toBeLessThanOrEqual(2);
  await expect(page.getByTestId('demo-controller-trigger')).toHaveCount(1);
  await expect(phone(page).getByTestId('demo-controller-trigger')).toHaveCount(0);
}
async function assertNative(page: Page) {
  await expect(page.getByTestId(canvas)).toHaveCount(0);
  await expect(device(page)).toHaveCount(0);
  await expect(page.locator('.g-guest main h1').first()).toBeVisible();
  await expect(page.getByTestId('demo-controller-trigger')).toHaveCount(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(2);
}

for (const [width,height] of [[1024,768],[1366,768],[1440,900],[1920,1080]]) {
  test(`framed home is a genuine mobile viewport at ${width}×${height} EN/AR`, async ({page}) => {
    await page.setViewportSize({width,height});
    const errors=errorsFor(page);
    await openDevice(page,'/guest/home');
    await assertPhone(page);
    const nav = phone(page).locator('.g-mobile-nav');
    await expect(nav).toBeVisible();
    await expect(phone(page).locator('.g-desktop-nav')).not.toBeVisible();
    expect(await nav.evaluate(el=>({bottom:Math.round(el.getBoundingClientRect().bottom),height:el.ownerDocument.defaultView!.innerHeight}))).toEqual({bottom:844,height:844});
    await image(page,`guest-home-en-${width}x${height}`);
    await switchArabic(page);
    await assertPhone(page);
    await expect(nav).toBeVisible();
    await image(page,`guest-home-ar-${width}x${height}`);
    expect(errors).toEqual([]);
  });
}

for (const [width,height] of [[320,844],[360,800],[390,844],[393,852],[768,1024]]) {
  test(`requested device mode falls back to native ${width}×${height} EN/AR`,async({page})=>{
    await page.setViewportSize({width,height});
    const errors=errorsFor(page);
    await page.goto(framed('/guest/home'));
    await assertNative(page);
    await expect(page.locator('.g-mobile-nav')).toBeVisible();
    await image(page,`native-home-en-${width}x${height}`);
    await switchArabic(page);
    await assertNative(page);
    await image(page,`native-home-ar-${width}x${height}`);
    expect(errors).toEqual([]);
  });
}

test('coarse-pointer tablet stays native even with desktop dimensions',async({browser})=>{
  const context=await browser.newContext({viewport:{width:1366,height:900},hasTouch:true,isMobile:true});
  try {
    const page=await context.newPage();
    await page.goto(framed('/guest/home'));
    await assertNative(page);
  } finally { await context.close(); }
});

test('showcase guest launch and guide guest routes use device mode, staff routes stay native', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const errors=errorsFor(page);
  await page.goto('/');
  await page.getByTestId('showcase-enter-guest').click();
  await expect(page).toHaveURL(/\/guest.*view=device/);
  await expect(phone(page).locator('main h1').first()).toBeVisible();
  await assertPhone(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/demo?journey=dining');
  await page.getByRole('link',{name:'Open preview: Inspect the dining offer'}).click();
  await expect(page).toHaveURL(/\/guest\/offers\/courtyard-table.*view=device/);
  await expect(phone(page).locator('main h1')).toHaveText('Dining offer');
  await assertPhone(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/demo\?journey=dining/);
  await page.getByRole('link',{name:'Open preview: Open cashier preview'}).click();
  await expect(page).toHaveURL(/\/restaurant\/cashier/);
  await expect(device(page)).toHaveCount(0);
  await expect(page.getByTestId('cashier-state')).toBeVisible();
  await page.goBack();
  await page.getByRole('link',{name:'Open preview: Inspect the example voucher'}).click();
  await expect(phone(page).locator('main h1')).toHaveText('Your dining voucher');
  await image(page,'guided-voucher-en-1440');
  expect(errors).toEqual([]);
});

test('framed room QR dialog, Escape, focus and real guest scroll', async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  const errors=errorsFor(page);
  await openDevice(page,'/guest/activate?room=410');
  const guest=phone(page);
  const trigger=guest.getByRole('button',{name:'Simulated QR entry'});
  await trigger.click();
  await expect(guest.getByRole('dialog')).toBeVisible();
  await expect(guest.getByRole('dialog').locator('.ji-qr-preview')).toBeVisible();
  await image(page,'framed-qr-dialog-en-1366');
  await page.keyboard.press('Escape');
  await expect(guest.getByRole('dialog')).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await guest.getByRole('link',{name:'Open sample stay'}).click();
  await expect(page).toHaveURL(/\/guest\/home.*room=410/);
  await expect(guest.locator('.g-mobile-nav')).toBeVisible();
  await expect(guest.locator('main h1')).toBeVisible();
  await guest.locator('.g-mobile-nav').getByRole('link',{name:'Explore'}).click();
  await expect(page).toHaveURL(/\/guest\/explore.*view=device/);
  const scroll=await guest.locator('html').evaluate(el=>el.ownerDocument.defaultView!.scrollY);
  expect(scroll).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

for (const locale of ['en','ar']) {
  test(`framed modal keeps sequential keyboard focus inside the dialog (${locale})`, async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    await openDevice(page,'/guest');
    if(locale==='ar') await switchArabic(page);
    const guest=phone(page);
    const trigger=guest.getByRole('button',{name:locale==='ar'?'معاينة الدخول عبر رمز QR':'Simulated QR entry'});
    await trigger.click();
    const dialog=guest.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const focusedInside=()=>dialog.evaluate(el=>el.contains(el.ownerDocument.activeElement));
    for(let i=0;i<6;i++) { await page.keyboard.press('Tab'); expect(await focusedInside()).toBe(true); }
    for(let i=0;i<6;i++) { await page.keyboard.press('Shift+Tab'); expect(await focusedInside()).toBe(true); }
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });
}

test('service draft survives mode changes, browser history, review and confirmation', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const errors=errorsFor(page);
  await openDevice(page,'/guest/services/extra-towels?room=410');
  const guest=phone(page);
  await guest.getByRole('button',{name:'Increase quantity'}).click();
  await guest.getByLabel('Optional note').fill('Phase 01.1 sample note');
  await image(page,'service-detail-framed-en-1440');
  await page.getByTestId('guest-device-standalone').click();
  await assertNative(page);
  await expect(page.getByLabel('Optional note')).toHaveValue('Phase 01.1 sample note');
  await expect(page.locator('.g-counter output')).toHaveText('3');
  await image(page,'service-detail-fullscreen-en-1440');
  await page.getByTestId('guest-device-open').click();
  await expect(guest.getByLabel('Optional note')).toHaveValue('Phase 01.1 sample note');
  await expect(guest.locator('.g-counter output')).toHaveText('3');
  await guest.getByRole('link',{name:'Review request'}).click();
  await expect(guest.getByText('Phase 01.1 sample note',{exact:true})).toBeVisible();
  await image(page,'service-review-framed-en-1440');
  await page.goBack();
  await expect(guest.getByLabel('Optional note')).toHaveValue('Phase 01.1 sample note');
  await page.goForward();
  await expect(guest.getByText('Phase 01.1 sample note',{exact:true})).toBeVisible();
  await guest.getByRole('link',{name:'Open confirmation preview'}).click();
  await expect(guest.getByText('JR-1042',{exact:true}).first()).toBeVisible();
  await image(page,'service-confirmation-framed-en-1440');
  await guest.getByRole('link',{name:'Back',exact:true}).click();
  await expect(guest.getByText('Phase 01.1 sample note',{exact:true})).toBeVisible();
  await page.getByTestId('guest-device-standalone').click();
  await expect(page.getByText('Phase 01.1 sample note',{exact:true})).toBeVisible();
  await expect(page).toHaveURL(/\/guest\/services\/extra-towels\/review\?room=410/);
  expect(errors).toEqual([]);
});

test('changing fictional property invalidates a previous guest draft, even when switching back', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await openDevice(page,'/guest/services/extra-towels');
  const guest=phone(page);
  await guest.getByLabel('Optional note').fill('Previous context sample note');
  await guest.getByRole('button',{name:'Increase quantity'}).click();
  await guest.getByRole('link',{name:'Review request'}).click();
  await expect(guest.getByText('Previous context sample note',{exact:true})).toBeVisible();
  await page.getByTestId('demo-controller-trigger').click();
  await page.getByRole('dialog').getByTestId('profile-switcher').selectOption('maison-noura');
  await page.keyboard.press('Escape');
  await expect(guest.locator('main')).not.toContainText('Previous context sample note');
  await page.getByTestId('demo-controller-trigger').click();
  await page.getByRole('dialog').getByTestId('profile-switcher').selectOption('dead-sea');
  await page.keyboard.press('Escape');
  await expect(guest.locator('main')).not.toContainText('Previous context sample note');
  await guest.getByRole('link',{name:'Edit request'}).click();
  await expect(guest.getByLabel('Optional note')).toHaveValue('');
  await expect(guest.locator('.g-counter output')).toHaveText('2');
});

test('locale/profile and room state are shared, drawer remains outside phone',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const errors=errorsFor(page);
  await openDevice(page,'/guest/home?room=410');
  await switchArabic(page);
  await page.getByTestId('demo-controller-trigger').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('profile-switcher').selectOption('maison-noura');
  await image(page,'demo-controller-framed-ar-1440');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByTestId('demo-controller-trigger')).toBeFocused();
  await expect(phone(page).locator('.g-hotel-brand')).toContainText('ميزون');
  await page.getByTestId('guest-device-standalone').click();
  await assertNative(page);
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await expect(page.locator('.g-hotel-brand')).toContainText('ميزون');
  await expect(page).toHaveURL(/room=410/);
  await page.getByTestId('guest-device-open').click();
  await expect(phone(page).locator('html')).toHaveAttribute('dir','rtl');
  await expect(phone(page).locator('.g-hotel-brand')).toContainText('ميزون');
  await page.setViewportSize({width:390,height:844});
  await assertNative(page);
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await page.setViewportSize({width:1440,height:900});
  await expect(phone(page).locator('html')).toHaveAttribute('dir','rtl');
  await assertPhone(page);
  await assertOnlyPromotionImpressions(page);
  expect(errors).toEqual([]);
});

test('all three logical viewport presets render real mobile guest and usable nav',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await openDevice(page,'/guest/home');
  await page.getByTestId('demo-controller-trigger').click();
  await page.getByTestId('presentation-inspection-toggle').click();
  await page.keyboard.press('Escape');
  for(const [w,h] of [[360,800],[393,852],[390,844]]){
    await page.getByTestId('demo-controller-trigger').click();
    await page.getByRole('dialog').getByTestId('guest-device-size').selectOption(String(w));
    await page.keyboard.press('Escape');
    await assertPhone(page,w,h);
    await expect(phone(page).locator('.g-mobile-nav')).toBeVisible();
    await image(page,`guest-preset-${w}x${h}`);
  }
});

test('representative device routes and states render in English and Arabic',async({page})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:1440,height:900});
  const errors=errorsFor(page);
  for(const route of [
    '/guest/services','/guest/services/extra-towels','/guest/services/extra-towels/review','/guest/services/extra-towels/confirmation','/guest/requests/JR-1042?state=completed',
    '/guest/offers/courtyard-table','/guest/vouchers/JW-8K42M','/guest/products/rose-bouquet','/guest/products/rose-bouquet/checkout','/guest/products/rose-bouquet/confirmation','/guest/orders/JO-2031?state=preparing','/guest/activity'
  ]){
    await openDevice(page,route);
    await assertPhone(page);
    const name=route.replace(/^\/guest\//,'').replace(/[^a-zA-Z0-9-]+/g,'-');
    await image(page,`framed-${name}-en`);
    await switchArabic(page);
    await assertPhone(page);
    await image(page,`framed-${name}-ar`);
  }
  expect(errors).toEqual([]);
});

test('reduced motion presentation makes no external requests or transactional writes; only promotion impressions persist',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  const issues:string[]=[];
  page.on('request',r=>{const url=new URL(r.url());if((url.protocol==='http:'||url.protocol==='https:')&&(url.origin!=='http://127.0.0.1:4173'||!['GET','HEAD'].includes(r.method()))) issues.push(r.method()+' '+r.url());});
  await openDevice(page,'/guest/home');
  await assertPhone(page);
  await phone(page).locator('.g-mobile-nav').getByRole('link',{name:'My activity'}).click();
  await expect(phone(page).locator('main h1')).toHaveText('My activity');
  expect(issues).toEqual([]);
  await assertOnlyPromotionImpressions(page);
});

