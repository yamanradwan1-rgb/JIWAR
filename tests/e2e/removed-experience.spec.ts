import { test, expect, type Page } from '@playwright/test';
const roles = ['arrival','guest','hotel','restaurant','cashier','merchant'];
const forbidden = /^(?:\/)(?:admin|hq)(?:\/|[?#]|$)/i;
async function noRemovedExperience(page:Page) {
  const links = await page.locator('a[href]').evaluateAll(els=>els.map(e=>e.getAttribute('href')||''));
  expect(links.filter(href=>forbidden.test(href))).toEqual([]);
  await expect(page.getByTestId('presentation-nav-hq')).toHaveCount(0);
  await expect(page.getByTestId('showcase-preview-admin')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/\bHQ\b|Control Center|الإدارة المركزية|مركز التحكم/);
}
for (const locale of ['en','ar'] as const) {
  test(`six presentation experiences, no removed role in guide or controls (${locale})`,async({page})=>{
    test.setTimeout(90000);
    await page.setViewportSize({width:1440,height:900});
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    if(locale==='ar') await page.getByTestId('language-switcher').filter({visible:true}).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang',locale);
    const nav=page.getByTestId('presentation-nav').filter({visible:true});
    await expect(nav.locator('a')).toHaveCount(6);
    const cards=page.locator('.sc-role-row');
    await expect(cards).toHaveCount(6);
    for(const role of roles) {
      await expect(nav.getByTestId('presentation-nav-'+role)).toBeVisible();
      const card=page.getByTestId('showcase-preview-'+role);
      await card.click();
      await expect(card).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('#sc-product-preview')).toBeVisible();
      await noRemovedExperience(page);
    }
    await page.getByTestId('demo-controller-trigger').click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.locator('.dc-persona-links > a')).toHaveCount(7);
    await noRemovedExperience(page);
    await page.keyboard.press('Escape');
    await page.goto('/demo');
    await expect(page.locator('main h1')).toBeVisible();
    if(await page.locator('html').getAttribute('lang')!==locale) await page.getByTestId('language-switcher').filter({visible:true}).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang',locale);
    await expect(page.locator('.dc-client-chapters li')).toHaveCount(12);
    await expect(page.locator('[data-testid^="demo-journey-"]')).toHaveCount(6);
    for(const choice of await page.locator('[data-testid^="demo-journey-"]').all()){
      await choice.click();
      await noRemovedExperience(page);
    }
    for(const path of ['/admin','/admin/network','/admin/vouchers','/hq','/HQ/operations','/?experience=admin']){
      await page.goto(path);
      await expect(page.locator(path.startsWith('/?')?'main h1':'.ji-pending .ji-empty h3')).toBeVisible();
      if(await page.locator('html').getAttribute('lang')!==locale) await page.getByTestId('language-switcher').filter({visible:true}).first().click();
      await expect(page.locator('html')).toHaveAttribute('lang',locale);
      if(path.startsWith('/?')){
        await expect(page.getByTestId('showcase-preview-guest')).toHaveAttribute('aria-pressed','true');
      }else{
        await expect(page.locator('.ji-pending .ji-empty h3')).toHaveText(locale==='ar'?'الصفحة غير موجودة':'Page not found');
      }
      await noRemovedExperience(page);
    }
  });
}
for(const locale of ['en','ar'] as const)for(const theme of ['light','dark'] as const){
  test(`six mobile destinations and no overflow ${locale} ${theme}`,async({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(theme=>localStorage.setItem('jiwar.theme',theme),theme);
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    if(locale==='ar')await page.getByTestId('language-switcher').first().click();
    await expect(page.locator('html')).toHaveAttribute('lang',locale);
    const menu=page.getByTestId('presentation-nav-overflow').filter({visible:true});
    await menu.click();
    const nav=page.getByTestId('presentation-nav').filter({visible:true});
    await expect(nav.locator('a')).toHaveCount(6);
    for(const role of roles)await expect(nav.getByTestId('presentation-nav-'+role)).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    await noRemovedExperience(page);
    await nav.getByTestId('presentation-nav-merchant').click();
    await expect(page).toHaveURL(/\/merchant$/);
    await expect(page.locator('main h1')).toBeVisible();
    await noRemovedExperience(page);
  });
}