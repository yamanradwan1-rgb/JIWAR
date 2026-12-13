/* global document, window */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import process from 'node:process';
import console from 'node:console';

// A read-only browser crawl of rendered internal navigation. It supplements the
// Playwright interaction tests; it does not infer semantic or visual completeness.
const base = new URL(process.env.JIWAR_AUDIT_URL || 'http://127.0.0.1:4173/');
const output = process.env.JIWAR_AUDIT_OUTPUT || 'docs/reviews/surface-audit.json';
const entry = ['/', '/demo', '/design-system', '/guest', '/guest/home', '/hotel', '/restaurant', '/merchant'];
const prefixes = ['/guest', '/hotel', '/restaurant', '/merchant', '/demo', '/scenarios', '/design-system'];
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const queued = new Set(entry);
const records = [];
const maximum = 400;
let active = null;
page.on('pageerror', e => active?.errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') active?.errors.push(m.text()); });
page.on('request', request => {
  const url = new URL(request.url());
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    if (url.origin !== base.origin) active?.externalRequests.push({ url: url.href, method: request.method() });
    if (request.method() !== 'GET' && request.method() !== 'HEAD') active?.writes.push({ url: url.href, method: request.method() });
  }
});
const match = path => path === '/' || prefixes.some(prefix => path === prefix || path.startsWith(prefix + '/'));
try {
  for (const route of queued) {
    if (records.length >= maximum) break;
    active = { route, errors: [], externalRequests: [], writes: [], status: null, heading: '', missing: false, overflow: 0, brokenImages: [], unnamedButtons: 0, links: [], storage: null };
    records.push(active);
    try {
      const response = await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded', timeout: 12000 });
      active.status = response?.status() ?? null;
      await page.locator('main').first().waitFor({ state: 'visible', timeout: 6000 });
      await page.getByRole('heading', { level: 1 }).first().waitFor({ state: 'visible', timeout: 6000 }).catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      const result = await page.evaluate(() => {
        const main = document.querySelector('main');
        const text = main?.innerText ?? document.body.innerText;
        return {
          heading: document.querySelector('h1')?.textContent?.trim() || '',
          missing: /Preview route awaiting feature implementation|Page not found|Route not found|مسار معاينة قيد التطوير|الصفحة غير موجودة/i.test(text),
          overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
          brokenImages: [...document.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.currentSrc || i.src),
          links: [...new Set([...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))],
          storage: { local: Object.keys(window.localStorage), session: Object.keys(window.sessionStorage) },
        };
      });
      Object.assign(active, result);
      active.unnamedButtons = await page.getByRole('button', { name: '', exact: true }).count();
      for (const href of active.links) {
        if (!href || href.startsWith('#')) continue;
        const target = new URL(href, page.url());
        if (target.origin !== base.origin || !match(target.pathname)) continue;
        queued.add(target.pathname + target.search);
      }
    } catch (e) { active.errors.push(String(e)); }
    console.log(`${active.status ?? 'ERR'} ${route} :: ${active.heading} :: ${active.errors.length} errors`);
  }
} finally {
  await browser.close();
  const issueRecords = records.filter(r => r.status !== 200 || !r.heading || r.missing || r.errors.length || r.externalRequests.length || r.writes.length || r.brokenImages.length || r.overflow > 2 || r.unnamedButtons || r.storage?.local.length || r.storage?.session.length);
  await mkdir('docs/reviews', { recursive: true });
  await writeFile(output, JSON.stringify({ base: base.href, visited: records.length, queued: queued.size, truncated: records.length < queued.size, issueRecords, records }, null, 2));
  console.log(`Visited ${records.length} of ${queued.size} rendered link destinations; ${issueRecords.length} routes with potential issues. ${output}`);
  if (issueRecords.length || records.length < queued.size) process.exitCode = 1;
}
