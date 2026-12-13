/* global document, window, innerWidth */
import { chromium } from '@playwright/test';
import process from 'node:process';
import console from 'node:console';
const route = process.argv[2] || '/design-system';
const width = Number(process.argv[3] || 390);
const language = process.argv[4] || 'en';
const browser = await chromium.launch({ channel: 'msedge', headless:true });
try {
  const page = await browser.newPage({ viewport:{ width,height:844 } });
  await page.goto('http://127.0.0.1:4173'+route);
  await page.getByRole('heading',{level:1}).first().waitFor();
  if(language==='ar') await page.getByTestId('language-switcher').filter({visible:true}).first().click();
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => ({
    width:innerWidth,scroll:document.documentElement.scrollWidth, body:document.body.scrollWidth,
    elements:[...document.querySelectorAll('body *')].map(e=>{
      const b=e.getBoundingClientRect(), cs=window.getComputedStyle(e);
      return {tag:e.tagName,cls:typeof e.className==='string'?e.className:'SVG',left:Math.round(b.left),right:Math.round(b.right),width:Math.round(b.width),overflow:cs.overflowX,parent:e.parentElement?.className,text:e.textContent?.trim().slice(0,65)};
    }).filter(e=>e.width>0&&(e.right>innerWidth+2||e.left< -2)).slice(0,40)
  }));
  console.log(JSON.stringify(overflow,null,2));
} finally { await browser.close(); }

