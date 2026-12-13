import { test, expect, type Page, type Locator } from '@playwright/test';

const routes = [['arrival','/guest?view=device'],['guest','/guest/home?view=device'],['hotel','/hotel'],['restaurant','/restaurant'],['cashier','/restaurant/cashier'],['merchant','/merchant']] as const;
const phone = (page:Page) => page.frameLocator('iframe[data-testid="guest-device-frame"]');
async function open(page:Page, route:string) {
  expect((await page.goto(route))?.ok()).toBeTruthy();
  await expect(page.locator('main').first()).toBeVisible();
  await expect(page.locator('main h1').first()).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
}
async function language(page:Page, locale:'en'|'ar') {
  if(await page.locator('html').getAttribute('lang')!==locale) await page.getByTestId('language-switcher').filter({visible:true}).first().click();
  await expect(page.locator('html')).toHaveAttribute('lang',locale);
  await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
  if(await page.getByTestId('guest-device-frame').count()) await expect(phone(page).locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
}
async function inspect(page:Page, enable=true) {
  await page.getByTestId('demo-controller-trigger').click();
  const toggle = page.getByTestId('presentation-inspection-toggle');
  await expect(toggle).toBeVisible();
  const state = await toggle.getAttribute('aria-pressed') ?? await toggle.getAttribute('aria-checked');
  if(state!==String(enable)) await toggle.click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('presentation-inspection-toggle')).not.toBeVisible();
}
async function overflow(page:Page) {
  expect(await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth)).toBeLessThanOrEqual(2);
}
// Preserve the legacy clean-home layout contract at a time when neither
// seeded promotion is visible. The Phase 02 suite checks active artwork.
async function cleanHomeClock(page:Page) {
  await page.getByTestId('demo-controller-trigger').filter({visible:true}).click();
  await page.getByTestId('demo-clock-input').fill('2026-11-30T10:00');
  await page.getByTestId('demo-clock-apply').click();
  await expect(page.getByTestId('demo-clock-input')).toHaveValue('2026-11-30T10:00');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('demo-clock-input')).not.toBeVisible();
}
async function aboveFold(locator:Locator, minimumHeight=0) {
  await expect(locator).toBeVisible();
  const bounds=await locator.evaluate(el=>{
    const rect=el.getBoundingClientRect(); const doc=el.ownerDocument; const win=doc.defaultView!;
    const nav=doc.querySelector('.g-mobile-nav');
    const bottom=nav&&win.getComputedStyle(nav).display!=='none'?nav.getBoundingClientRect().top:win.innerHeight;
    return {top:rect.top,bottom:rect.bottom,height:rect.height,left:rect.left,right:rect.right,width:win.innerWidth,limit:bottom};
  });
  expect(bounds.top).toBeGreaterThanOrEqual(0);
  expect(bounds.bottom).toBeLessThanOrEqual(bounds.limit+2);
  expect(bounds.height).toBeGreaterThanOrEqual(minimumHeight);
  expect(bounds.left).toBeGreaterThanOrEqual(-1);expect(bounds.right).toBeLessThanOrEqual(bounds.width+1);
}

for(const locale of ['en','ar'] as const) {
  test(`six direct desktop destinations, active context and history (${locale})`,async({page})=>{
    test.setTimeout(90000);
    await page.setViewportSize({width:1440,height:900}); await open(page,'/');await language(page,locale);
    const initialNav=page.getByTestId('presentation-nav');await expect(initialNav).toBeVisible();
    await expect(initialNav.getByTestId('presentation-nav-arrival')).toHaveAttribute('aria-current','page');
    for(const [name,destination] of routes) {
      const nav=page.getByTestId('presentation-nav').filter({visible:true});
      for(const [id,path] of routes){const link=nav.getByTestId('presentation-nav-'+id);await expect(link).toBeVisible();await expect(link).toHaveAttribute('href',path);}
      await nav.getByTestId('presentation-nav-'+name).click();
      await expect(page).toHaveURL(new RegExp(destination.replace('?','\\?')+'$'));
      await expect(page.getByTestId('presentation-nav-'+name).filter({visible:true})).toHaveAttribute('aria-current','page');
      await expect(page.locator('html')).toHaveAttribute('lang',locale);
      await expect(page.getByTestId('demo-controller-trigger')).toHaveCount(1);
      if(name==='guest'||name==='arrival') {
        await expect(phone(page).locator('main h1')).toBeVisible();await expect(phone(page).getByTestId('presentation-nav')).toHaveCount(0);
        await expect(phone(page).getByTestId('demo-controller-trigger')).toHaveCount(0);
      } else await expect(page.getByTestId('guest-device-frame')).toHaveCount(0);
      await overflow(page);
    }
    await page.goBack();await expect(page).toHaveURL(/\/restaurant\/cashier$/);
    await expect(page.getByTestId('presentation-nav-cashier').filter({visible:true})).toHaveAttribute('aria-current','page');
    await page.goForward();await expect(page).toHaveURL(/\/merchant$/);
  });

  for(const [width,height] of [[320,844],[360,800],[390,844],[768,1024]] as const){
    test(`native guest home and compact arrival ${width}x${height} (${locale})`,async({page})=>{
      await page.setViewportSize({width,height});await open(page,'/guest?view=device');await cleanHomeClock(page);await language(page,locale);
      await expect(page.getByTestId('guest-device-frame')).toHaveCount(0);
      await expect(page.getByTestId('presentation-nav')).toHaveCount(0);
      await expect(page.locator('main')).toContainText('412');
      await expect(page.locator('main').getByRole('button',{name:/choose a sample property|اختر فندقاً تجريبياً/i})).not.toBeVisible();
      const enter=page.getByTestId('guest-arrival-continue');await expect(enter).toBeVisible();
      if(width>=360)await aboveFold(enter,44);
      await enter.click();await expect(page).toHaveURL(/\/guest\/home/);
      await expect(page.getByTestId('guest-promotion-placement')).toHaveCount(0);
      await expect(page.locator('.g-mobile-nav')).toBeVisible();
      for(const id of ['services','dining','gifts']) {
        const shortcut=page.getByTestId('guest-primary-'+id);await expect(shortcut).toBeVisible();
        if(width===360||width===390) await aboveFold(shortcut,44);
      }
      await overflow(page);
    });
  }
  for(const [width,height] of [[360,800],[390,844]] as const){
    test(`voucher reference and non-scannable QR accessible in first viewport ${width} (${locale})`,async({page})=>{
      await page.setViewportSize({width,height});await open(page,'/guest/vouchers/JW-8K42M');await language(page,locale);
      const main=page.locator('main');await expect(main).toContainText('15%');
      const ref=main.getByText('JW-8K42M',{exact:true}).first();await aboveFold(ref);
      await aboveFold(main.locator('.ji-qr-preview').first());
      const copy=main.getByRole('button',{name:locale==='en'?/copy/i:/نسخ/}).first();await aboveFold(copy,40);
      await expect(main).toContainText(locale==='en'?/issued/i:/صادرة|صدرت/);
      await expect(main.locator('.ji-inspection-controls').filter({visible:true})).toHaveCount(0);
      await overflow(page);
    });
  }
}

for(const [width,height] of [[1024,768],[1366,768],[1440,900],[1920,1080]] as const){
  test(`genuine device clean home and shared inspection ${width}x${height}`,async({page})=>{
    await page.setViewportSize({width,height});await open(page,'/guest/home?view=device');await cleanHomeClock(page);
    const frame=page.getByTestId('guest-device-frame');await expect(frame).toBeVisible();
    for(const locale of ['en','ar'] as const){await language(page,locale);
      await expect(phone(page).getByTestId('guest-promotion-placement')).toHaveCount(0);
      await expect.poll(()=>phone(page).locator('html').evaluate(el=>[el.ownerDocument.defaultView!.innerWidth,el.ownerDocument.defaultView!.innerHeight])).toEqual([390,844]);
      for(const id of ['services','dining','gifts'])await aboveFold(phone(page).getByTestId('guest-primary-'+id),44);
      const b=await frame.boundingBox();expect(b).not.toBeNull();expect(b!.y+b!.height).toBeLessThanOrEqual(height+1);await overflow(page);
    }
    await language(page,'en');await page.getByTestId('demo-controller-trigger').click();
    await page.getByTestId('presentation-inspection-toggle').click();
    await page.getByTestId('guest-device-size').selectOption('360');await page.keyboard.press('Escape');
    await expect.poll(()=>phone(page).locator('html').evaluate(el=>[el.ownerDocument.defaultView!.innerWidth,el.ownerDocument.defaultView!.innerHeight])).toEqual([360,800]);
    for(const id of ['services','dining','gifts'])await aboveFold(phone(page).getByTestId('guest-primary-'+id),44);
  });
}

test('inspection reveal/hide preserves route, draft and explicit state without persistent writes',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await open(page,'/guest/services/extra-towels?room=410&view=device');
  const guest=phone(page);await guest.getByLabel('Optional note').fill('Keep my note');
  await expect(guest.locator('.ji-inspection-controls').filter({visible:true})).toHaveCount(0);
  const before=page.url();await inspect(page,true);
  await expect(guest.getByLabel('Optional note')).toHaveValue('Keep my note');expect(page.url()).toBe(before);
  await inspect(page,false);await expect(guest.getByLabel('Optional note')).toHaveValue('Keep my note');expect(page.url()).toBe(before);
  await open(page,'/guest/requests/JR-1042?state=completed&view=device');
  await expect(guest.locator('main')).toContainText('Completed');
  await expect(guest.getByLabel('Preview state')).not.toBeVisible();await inspect(page,true);
  await expect(guest.getByLabel('Preview state')).toHaveValue('completed');
  await guest.getByLabel('Preview state').selectOption('accepted');await expect(page).toHaveURL(/state=accepted/);
  await inspect(page,false);await expect(guest.getByLabel('Preview state')).not.toBeVisible();await expect(guest.locator('main')).toContainText('Accepted');
  expect(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}))).toEqual({local:0,session:0});
});

test('direct-entry legal information and compact nav keyboard access',async({page})=>{
  await page.setViewportSize({width:320,height:844});await open(page,'/hotel');
  await expect(page.getByTestId('presentation-about')).toHaveCount(0);
  await page.getByTestId('legal-footer-links').getByRole('link',{name:'Presentation information'}).click();
  await expect(page).toHaveURL(/\/legal$/);
  const legal=page.locator('main');
  await expect(legal).toContainText(/Hilton/i);await expect(legal).toContainText(/fictional/i);await expect(legal).toContainText(/affiliated/i);await expect(legal).toContainText(/live|real/i);
  await page.goBack();await expect(page.locator('.ji-shell--hotel')).toBeVisible();
  const compact=page.getByTestId('presentation-nav-overflow');await compact.focus();await page.keyboard.press('Enter');await expect(compact).toHaveAttribute('aria-expanded','true');
  for(const [id] of routes)await expect(page.getByTestId('presentation-nav-'+id)).toBeVisible();
  await page.keyboard.press('Escape');await expect(compact).toHaveAttribute('aria-expanded','false');await expect(compact).toBeFocused();
  await compact.click();await page.getByTestId('presentation-nav-cashier').click();await expect(page).toHaveURL(/\/restaurant\/cashier$/);await overflow(page);
});
