import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import process from 'node:process';
import console from 'node:console';

const root = 'docs/reviews/phase01-1';
const base = new URL(process.env.JIWAR_AUDIT_URL || 'http://127.0.0.1:4187/');
const baseline = JSON.parse(await readFile(root + '/before/surface-audit-final-production.json', 'utf8'));
const current = JSON.parse(await readFile(root + '/surface-audit-production.json', 'utf8'));
const baselineRoutes = new Set(baseline.records.map(record => record.route));
const currentRoutes = new Set(current.records.map(record => record.route));
const missingBaseline = [...baselineRoutes].filter(route => !currentRoutes.has(route));
const guestRoutes = [...baselineRoutes].filter(route => /^\/guest(?:\/|\?|$)/.test(route));
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
let active = null;
const records = [];
page.on('pageerror', e => active?.errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') active?.errors.push(m.text()); });
page.on('request', request => {
  const url = new URL(request.url());
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== base.origin) active?.externalRequests.push(request.url());
  if (!['GET', 'HEAD'].includes(request.method())) active?.writes.push(request.method() + ' ' + request.url());
});

async function inspect(route, mode) {
  const record = { route, mode, status: null, heading: '', errors: [], externalRequests: [], writes: [], issues: [] };
  records.push(record);
  active = record;
  try {
    const url = new URL(route, base);
    if (mode === 'framed') url.searchParams.set('view', 'device');
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 15000 });
    record.status = response?.status();
    const framed = mode === 'framed';
    const target = framed ? page.frameLocator('iframe[data-testid="guest-device-frame"]') : page;
    await target.locator('main').first().waitFor({ state: 'visible', timeout: 10000 });
    await target.locator('main h1').first().waitFor({ state: 'visible', timeout: 10000 });
    const details = await target.locator('html').evaluate(async html => {
      const doc = html.ownerDocument;
      const win = doc.defaultView;
      await doc.fonts.ready;
      const text = doc.querySelector('main')?.innerText ?? '';
      return {
        heading: doc.querySelector('main h1')?.textContent?.trim() || '',
        width: win.innerWidth, height: win.innerHeight,
        horizontalOverflow: Math.max(html.scrollWidth, doc.body.scrollWidth) - win.innerWidth,
        missing: /Preview route awaiting feature implementation|Page not found|Route not found|معاينة قيد التطوير|الصفحة غير موجودة/i.test(text),
        brokenImages: [...doc.images].filter(img => img.complete && !img.naturalWidth).map(img => img.src),
        local: win.localStorage.length,
        session: win.sessionStorage.length,
      };
    });
    Object.assign(record, details);
    if (record.status !== 200 || !details.heading || details.missing) record.issues.push('missing route or heading');
    if (details.horizontalOverflow > 2) record.issues.push('horizontal overflow');
    if (details.brokenImages.length) record.issues.push('broken loaded images');
    if (details.local || details.session) record.issues.push('storage writes');
    if (framed) {
      if (details.width !== 390 || details.height !== 844) record.issues.push('wrong logical viewport');
      const iframe = page.getByTestId('guest-device-frame');
      const rect = await iframe.boundingBox();
      if (!rect || rect.x < -1 || rect.y < -1 || rect.x + rect.width > 1441 || rect.y + rect.height > 901) record.issues.push('frame clipped');
      if (await page.getByTestId('demo-controller-trigger').count() !== 1 || await target.getByTestId('demo-controller-trigger').count()) record.issues.push('controller duplicate or missing');
      if (await page.locator('.g-guest').count()) record.issues.push('duplicate guest subtree');
      if (await target.locator('html').evaluate(el => el.ownerDocument.defaultView.matchMedia('(min-width: 768px)').matches)) record.issues.push('desktop media query active inside frame');
    }
  } catch (e) { record.issues.push(String(e)); }
  if (record.errors.length || record.externalRequests.length || record.writes.length) record.issues.push('browser error or non-read/external request');
  console.log(mode + ' ' + route + ' :: ' + record.heading + ' :: ' + record.issues.length + ' issues');
}
try {
  for (const route of missingBaseline) await inspect(route, 'baseline-direct');
  for (const route of guestRoutes) await inspect(route, 'framed');
} finally {
  await browser.close();
  const failed = records.filter(record => record.issues.length);
  const baselineCovered = [...baselineRoutes].filter(route =>
    (currentRoutes.has(route) && !current.issueRecords.some(record => record.route === route)) ||
    records.some(record => record.route === route && record.mode === 'baseline-direct' && !record.issues.length)
  ).length;
  const framedPassed = records.filter(record => record.mode === 'framed' && !record.issues.length).length;
  const result = {
    base: base.href, baselineTotal: baselineRoutes.size, baselineCovered,
    baselineMissingFromCrawl: missingBaseline, baselineCrawlVisited: current.visited,
    baselineCrawlIssues: current.issueRecords.length, framedTotal: guestRoutes.length, framedPassed,
    failed, records,
  };
  await mkdir(root, { recursive: true });
  await writeFile(root + '/guest-device-audit.json', JSON.stringify(result, null, 2));
  console.log('Exact baseline destinations covered: ' + baselineCovered + '/' + baselineRoutes.size);
  console.log('Framed guest destinations passed: ' + framedPassed + '/' + guestRoutes.length + '; ' + failed.length + ' failures');
  if (baselineCovered !== baselineRoutes.size || framedPassed !== guestRoutes.length || current.issueRecords.length || current.truncated) process.exitCode = 1;
}

