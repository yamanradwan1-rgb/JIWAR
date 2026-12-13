/* global document, console */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const out = 'docs/reviews/reference';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto('https://jiwar.oxygenflowers.shop/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('body').waitFor();
  await page.waitForFunction(() => (document.querySelector('#root')?.children.length ?? 0) > 0, undefined, {timeout: 15000});
  await page.screenshot({ path: out + '/landing.png', fullPage: true, animations: 'disabled' });
  const summary = { status: response?.status(), title: await page.title(), body: (await page.locator('body').innerText()).slice(0, 9000), links: await page.getByRole('link').evaluateAll(els => els.map(e => ({text:e.innerText, href:e.getAttribute('href')}))), buttons: await page.getByRole('button').allTextContents(), errors };
  await writeFile(out + '/prototype-observation.json', JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  const personas = ['Guest', 'Hotel', 'Dining', 'Shop', 'Platform'];
  const observations = [];
  for (const name of personas) {
    await page.goto('https://jiwar.oxygenflowers.shop/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    const target = page.getByRole('button', { name, exact: true }).first();
    await target.click({ timeout: 15000 });
    await page.screenshot({ path: out + '/' + name.toLowerCase() + '.png', fullPage: true, animations: 'disabled' });
    observations.push({ persona: name, text: (await page.locator('body').innerText()).slice(0, 6500), buttons: await page.getByRole('button').allTextContents() });
  }
  await writeFile(out + '/prototype-personas.json', JSON.stringify(observations, null, 2));
  console.log(JSON.stringify(observations, null, 2));
  // The public site explicitly labels room entry as fictional and browser-local.
  // Inspect navigation only: do not submit a service, redeem a voucher or order a product.
  await page.goto('https://jiwar.oxygenflowers.shop/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Guest', exact: true }).first().click();
  await page.getByRole('button', { name: 'Enter sample room', exact: true }).click();
  await page.screenshot({ path: out + '/guest-home.png', fullPage: true, animations: 'disabled' });
  const guestHome = await page.locator('body').innerText();
  await page.getByRole('button', { name: 'Dining', exact: true }).first().click();
  await page.getByRole('button', { name: 'Open cashier', exact: true }).click();
  await page.screenshot({ path: out + '/cashier.png', fullPage: true, animations: 'disabled' });
  const cashier = await page.locator('body').innerText();
  await writeFile(out + '/prototype-critical-views.json', JSON.stringify({ guestHome, cashier }, null, 2));
  console.log(JSON.stringify({ guestHome, cashier }, null, 2));
} finally { await browser.close(); }

