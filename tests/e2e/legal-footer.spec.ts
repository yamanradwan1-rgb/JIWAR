import { test, expect } from '@playwright/test';

const routes=['/','/guest','/guest/home','/hotel','/restaurant','/restaurant/cashier','/merchant','/demo','/design-system'];
const obsolete='[data-testid="presentation-about"],.ji-presentation-about,.ji-about-dialog,.g-preview-bar,.rh-disclosure';
const legalName={en:'Presentation information',ar:'معلومات العرض'};
const creditName={en:'Asset credits',ar:'حقوق الأصول'};
for(const locale of ['en','ar'] as const)for(const theme of ['light','dark'] as const)for(const width of [1440,390]){
  test(`legal footers, no obsolete controls: ${locale} ${theme} ${width}`,async({page})=>{
    test.setTimeout(120000);
    await page.setViewportSize({width,height:width===1440?900:844});
    await page.addInitScript(theme=>localStorage.setItem('jiwar.theme',theme),theme);
    for(const route of routes){
      await page.goto(route);
      await expect(page.locator('main h1').first()).toBeVisible();
      if(locale==='ar'&&await page.locator('html').getAttribute('lang')!=='ar')await page.getByTestId('language-switcher').filter({visible:true}).first().click();
      await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
      await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
      await expect(page.locator(obsolete)).toHaveCount(0);
      await expect(page.getByTestId('legal-footer-links').first().getByRole('link',{name:legalName[locale],exact:true})).toHaveAttribute('href','/legal');
      await expect(page.getByTestId('legal-footer-links').first().getByRole('link',{name:creditName[locale],exact:true})).toHaveAttribute('href','/asset-credits');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.getByTestId('legal-footer-links').first().getByRole('link',{name:legalName[locale],exact:true}).click();
    await expect(page.locator('main h1')).toHaveText(legalName[locale]);
    await expect(page.locator('main')).toContainText(locale==='ar'?'هيلتون':'Hilton');
    await expect(page.locator('main')).toContainText(locale==='ar'?'كلمة مرور':'password-protected');
    await page.getByTestId('legal-footer-links').getByRole('link',{name:creditName[locale],exact:true}).click();
    await expect(page.locator('main h1')).toHaveText(creditName[locale]);
    await expect(page.locator('main a[href*="hilton.com"]')).not.toHaveCount(0);
    await expect(page.locator('main a[href*="creativecommons.org"]')).not.toHaveCount(0);
    await expect(page.locator('main a[href*="commons.wikimedia.org"]')).not.toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    if(width===1440){
      await page.goto('/guest/home?view=device');
      const phone=page.frameLocator('iframe[data-testid="guest-device-frame"]');
      await expect(phone.locator('main h1')).toBeVisible();
      if(locale==='ar')await page.getByTestId('language-switcher').filter({visible:true}).first().click();
      await expect(phone.locator(obsolete)).toHaveCount(0);
      await expect(phone.locator('html')).toHaveAttribute('data-theme',theme);
      await expect(phone.getByTestId('legal-footer-links').getByRole('link',{name:legalName[locale],exact:true})).toHaveAttribute('href','/legal');
      await phone.getByTestId('legal-footer-links').getByRole('link',{name:legalName[locale],exact:true}).click();
      await expect(page.locator('main h1')).toHaveText(legalName[locale]);
      await expect(page.getByTestId('guest-device-frame')).toHaveCount(0);
      await page.goBack();
      await expect(page.getByTestId('guest-device-frame')).toBeVisible();
    }
  });
}
