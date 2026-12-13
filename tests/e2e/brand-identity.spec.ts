import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const palette = {
  '--color-near-black': '#161616', '--color-sand': '#d3c3b9',
  '--color-slate': '#3d4d55', '--color-greige': '#a79e9c',
  '--color-bronze': '#b58863', '--color-navy': '#102a36',
};
const surfaces = ['/', '/hotel', '/restaurant/cashier', '/merchant'];

test('brand master package is hash-verified, outlined and uses the selected Threshold geometry', async ({ request }) => {
  const manifest = JSON.parse(await readFile('public/brand/manifest.json', 'utf8'));
  expect(manifest.assets).toHaveLength(33);
  expect(manifest.sourceSHA256).toBe('91d3bfe9ce595cd48f4daaa58fe059d23c145758e47d829e7626f4657da3af54');
  expect(manifest.ownerReferenceSHA256).toBe('6da0273f12ed91fac6f703c607d87c8f681fd1c4656cc60f867ca9e572c30c5c');
  expect(manifest.mark).toMatchObject({ width: 630, height: 701, stroke: 116, radius: 257, dotDiameter: 170, center: [315, 472], clearSpace: 340 });
  for (const asset of manifest.assets) {
    const bytes = await readFile('public/brand/' + asset.file);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
    if (asset.file.endsWith('.svg')) expect(bytes.toString('utf8')).not.toMatch(/<(?:text|image)\b/i);
  }
  const favicon = await request.get('/jiwar-mark.svg');
  expect(favicon.ok()).toBeTruthy();
  expect(await favicon.body()).toEqual(await readFile('public/brand/favicon.svg'));
});

for (const route of surfaces) {
  test(`official palette and loaded Alexandria on ${route} in EN and AR`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const fontRequests: string[] = [];
    page.on('request', r => { if (r.resourceType() === 'font') fontRequests.push(r.url()); });
    await page.goto(route);
    await expect(page.locator('main h1').first()).toBeVisible();
    for (const locale of ['en', 'ar']) {
      if (locale === 'ar') await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const result = await page.evaluate(async ({ keys, locale }) => {
        await document.fonts.ready;
        const style = getComputedStyle(document.documentElement);
        const loaded = await document.fonts.load('400 14px Alexandria', locale === 'ar' ? '\u062c\u0650\u0648\u0627\u0631' : 'JIWAR');
        return {
          colors: Object.fromEntries(keys.map(key => [key, style.getPropertyValue(key).trim().toLowerCase()])),
          body: getComputedStyle(document.body).fontFamily,
          heading: getComputedStyle(document.querySelector('main h1')!).fontFamily,
          faces: loaded.map(face => ({ family: face.family.replaceAll('"', ''), status: face.status })),
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      }, { keys: Object.keys(palette), locale });
      expect(result.colors).toEqual(palette);
      expect(result.body).toMatch(/^['"]?Alexandria\b/i);
      expect(result.heading).toMatch(/^['"]?Alexandria\b/i);
      expect(result.faces.length).toBeGreaterThan(0);
      expect(result.faces.every(face => face.family === 'Alexandria' && face.status === 'loaded')).toBeTruthy();
      expect(result.overflow).toBeLessThanOrEqual(2);
    }
    expect(fontRequests.some(url => /alexandria.*\.woff2/i.test(url))).toBeTruthy();
    expect(fontRequests.every(url => /^http:\/\/127\.0\.0\.1:4173\/fonts\/alexandria/i.test(url))).toBeTruthy();
  });
}

test('genuine framed guest inherits approved palette and locally loaded bilingual typography', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/guest/home?view=device');
  const frame = page.frameLocator('iframe[data-testid="guest-device-frame"]');
  await expect(frame.locator('main h1').first()).toBeVisible();
  for (const locale of ['en', 'ar']) {
    if (locale === 'ar') await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
    await expect(frame.locator('html')).toHaveAttribute('lang', locale);
    const result = await frame.locator('html').evaluate(async (el, keys) => {
      const doc = el.ownerDocument;
      const win = doc.defaultView!;
      await doc.fonts.ready;
      const loaded = await doc.fonts.load('400 14px Alexandria', el.getAttribute('lang') === 'ar' ? '\u062c\u0650\u0648\u0627\u0631' : 'JIWAR');
      return { width: win.innerWidth, height: win.innerHeight,
        colors: Object.fromEntries(keys.map(key => [key, win.getComputedStyle(el).getPropertyValue(key).trim().toLowerCase()])),
        font: win.getComputedStyle(doc.querySelector('main h1')!).fontFamily,
        loaded: loaded.some(face => face.status === 'loaded' && face.family.replaceAll('"', '') === 'Alexandria'),
        overflow: el.scrollWidth - win.innerWidth,
      };
    }, Object.keys(palette));
    expect(result.width).toBe(390);
    expect(result.height).toBe(844);
    expect(result.colors).toEqual(palette);
    expect(result.font).toMatch(/^['"]?Alexandria\b/i);
    expect(result.loaded).toBeTruthy();
    expect(result.overflow).toBeLessThanOrEqual(2);
    await expect(page.getByTestId('demo-controller-trigger')).toHaveCount(1);
    await expect(frame.getByTestId('demo-controller-trigger')).toHaveCount(0);
  }
});

test('visible shared brand artwork keeps the approved asset, size, clearance and orientation', async ({ page }) => {
  const manifest = JSON.parse(await readFile('public/brand/manifest.json', 'utf8'));
  const artwork = new Map<string, { artworkWidth: number; minWidth: number; clearSpaceUnits: number }>(
    manifest.assets.filter((a: { artworkWidth?: number }) => a.artworkWidth).map((a: { file: string; artworkWidth: number; minWidth: number; clearSpaceUnits: number }) => [a.file, a]),
  );
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    for (const route of ['/', '/hotel', '/demo']) {
      await page.goto(route);
      await expect(page.locator('main h1').first()).toBeVisible();
      for (const locale of ['en', 'ar']) {
        if (await page.locator('html').getAttribute('lang') !== locale) await page.getByTestId('language-switcher').filter({ visible: true }).first().click();
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.querySelectorAll<HTMLImageElement>('.ji-brand img')].filter(i => i.getClientRects().length).map(i => i.decode()));
        });
        const brands = await page.locator('.ji-brand:visible').evaluateAll(els => els.map(el => {
          const img = el.querySelector('img')!;
          const css = getComputedStyle(el);
          return { file: new URL(img.currentSrc).pathname.split('/').pop()!, width: img.getBoundingClientRect().width,
            loaded: img.naturalWidth > 0, transform: getComputedStyle(img).transform, direction: css.direction,
            padding: [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft].map(parseFloat) };
        }));
        expect(await page.locator('path[d^="M9.5 20.5"]').count()).toBe(0);
        for (const brand of brands) {
          const asset = artwork.get(brand.file);
          expect(asset, brand.file).toBeDefined();
          expect(brand.loaded).toBeTruthy();
          expect(brand.direction).toBe('ltr');
          expect(brand.transform).toBe('none');
          expect(brand.width).toBeGreaterThanOrEqual(asset!.minWidth - .1);
          if (brand.width < 32) expect(brand.file).toMatch(/^threshold-mono-/);
          const clearance = brand.width * asset!.clearSpaceUnits / asset!.artworkWidth;
          expect(Math.min(...brand.padding), brand.file).toBeGreaterThanOrEqual(clearance - .25);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
      }
    }
  }
});
