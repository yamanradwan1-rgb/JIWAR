import { test, expect, type Page, type FrameLocator } from '@playwright/test';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] }, reducedMotion: 'reduce' });
const frameSelector = 'iframe[data-testid="guest-device-frame"]';
const target = (page: Page, framed: boolean): Page | FrameLocator => framed ? page.frameLocator(frameSelector) : page;
const routes = [
  '/guest', '/guest/activate', '/guest/home', '/guest/explore', '/guest/services',
  '/guest/services/category/housekeeping', '/guest/services/extra-towels',
  '/guest/services/extra-towels/review', '/guest/services/extra-towels/confirmation',
  '/guest/requests/JR-1042', '/guest/dining', '/guest/dining/courtyard-table',
  '/guest/offers/courtyard-table', '/guest/vouchers/JW-8K42M', '/guest/occasions',
  '/guest/products/rose-bouquet', '/guest/products/rose-bouquet/checkout',
  '/guest/products/rose-bouquet/review', '/guest/products/rose-bouquet/confirmation',
  '/guest/activity', '/guest/orders', '/guest/orders/JO-2031', '/guest/help',
  '/guest/info', '/guest/policies',
];
const open = async (page: Page, route: string, framed: boolean) => {
  const response=await page.goto(route + (framed ? '?view=device' : ''));
  expect(response?.ok()).toBeTruthy();
  const guest = target(page,framed);
  await expect(guest.locator('.g-guest')).toBeVisible();
  await expect(guest.locator('main h1').first()).toBeVisible();
  return guest;
};
const checkScrollbar = async (guest: Page | FrameLocator) => {
  const html=guest.locator('html');
  await expect(html).toHaveClass(/\bji-guest-scroll\b/);
  const metrics=await html.evaluate(el=>{
    const doc=el.ownerDocument,w=doc.defaultView!;
    const scroller=doc.scrollingElement!;
    const style=w.getComputedStyle(el);
    return {
      width:style.scrollbarWidth,
      track:w.getComputedStyle(el,'::-webkit-scrollbar').display,
      gutter:w.innerWidth-el.clientWidth,
      horizontal:el.scrollWidth-w.innerWidth,
      overflow:style.overflowY,
      scrollHeight:scroller.scrollHeight,
      height:scroller.clientHeight,
    };
  });
  expect(metrics.width).toBe('none');
  expect(metrics.track).toBe('none');
  expect(metrics.gutter).toBe(0);
  expect(metrics.horizontal).toBeLessThanOrEqual(2);
  expect(metrics.overflow).not.toMatch(/hidden|clip/);
  return metrics;
};
for(const framed of [true,false]){
  test(`guest-only scrollbar rule covers all 25 representative routes: ${framed?'phone frame':'native mobile'}`,async({page})=>{
    test.setTimeout(150000);
    await page.setViewportSize(framed?{width:1440,height:900}:{width:390,height:844});
    for(const route of routes){
      const guest=await open(page,route,framed);
      await checkScrollbar(guest);
    }
  });
}
for(const framed of [true,false])for(const locale of ['en','ar'])for(const theme of ['light','dark']){
  test(`wheel and keyboard keep scrolling with no gutter: ${framed?'frame':'fullscreen'} ${locale} ${theme}`,async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    await page.addInitScript(t=>localStorage.setItem('jiwar.theme',t),theme);
    const guest=await open(page,'/guest/info',framed);
    if(locale==='ar')await page.getByTestId('language-switcher').filter({visible:true}).first().click();
    await expect(guest.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
    await expect(guest.locator('html')).toHaveAttribute('data-theme',theme);
    const metrics=await checkScrollbar(guest);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.height+100);
    const scroll=()=>guest.locator('html').evaluate(el=>el.ownerDocument.defaultView!.scrollY);
    const frameBox=framed?await page.getByTestId('guest-device-frame').boundingBox():null;
    const main=guest.locator('#guest-main');
    await main.evaluate(el=>el.focus({preventScroll:true}));
    await guest.locator('html').evaluate(el=>el.ownerDocument.defaultView!.scrollTo({top:0,behavior:'instant'}));
    await page.mouse.move(frameBox?frameBox.x+frameBox.width/2:700,frameBox?frameBox.y+frameBox.height*.55:420);
    await page.mouse.wheel(0,520);
    await expect.poll(scroll).toBeGreaterThan(50);
    await page.keyboard.press('End');
    await expect.poll(scroll).toBeGreaterThan(metrics.scrollHeight-metrics.height-30);
    // Native Chromium keyboard scrolling may still be settling when the
    // position first reaches the end threshold. Verify the completed scroll
    // before issuing the next independent keyboard action.
    await guest.locator('html').evaluate(el=>new Promise<void>(resolve=>{
      const view=el.ownerDocument.defaultView!;
      let previous=view.scrollY, stable=0;
      const tick=()=>{
        const next=view.scrollY;
        stable=Math.abs(next-previous)<0.5?stable+1:0;
        previous=next;
        if(stable>=8)resolve();
        else view.requestAnimationFrame(tick);
      };
      view.requestAnimationFrame(tick);
    }));
    await page.keyboard.press('Home');
    await expect.poll(scroll).toBeLessThan(5);
  });
}
test('guest scope is removed during navigation and restored on returning',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await open(page,'/guest/home',true);
  await checkScrollbar(target(page,true));
  await page.getByTestId('guest-device-standalone').click();
  await expect(page.locator('.g-guest')).toBeVisible();
  await checkScrollbar(page);
  await page.getByTestId('guest-device-open').click();
  await expect(page.getByTestId('guest-device-frame')).toBeVisible();
  await checkScrollbar(target(page,true));
  await page.getByTestId('presentation-nav-hotel').filter({visible:true}).click();
  await expect(page.locator('.ji-shell--hotel')).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/\bji-guest-scroll\b/);
  expect(await page.locator('html').evaluate(el=>getComputedStyle(el).scrollbarWidth)).toBe('auto');
  expect(await page.locator('.ji-sidebar').evaluate(el=>getComputedStyle(el).scrollbarWidth)).toBe('auto');
  await page.goBack();
  await expect(page.getByTestId('guest-device-frame')).toBeVisible();
  await checkScrollbar(target(page,true));
});
test('native mobile touch gesture scrolls without scrollbar gutter',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await context.newPage();
    await open(page,'/guest/info',false);
    await checkScrollbar(page);
    const client=await context.newCDPSession(page);
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:190,y:650}]});
    for(let i=1;i<=12;i++){
      await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:190,y:650-i*34}]});
      await page.waitForTimeout(20);
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(100);
  }finally{await context.close()}
});
