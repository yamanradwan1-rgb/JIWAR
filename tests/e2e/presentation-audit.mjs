import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import process from 'node:process';
import console from 'node:console';
import { URL } from 'node:url';

// Independent exact-set verification, in addition to the original link crawler.
// Never use the new crawl as the baseline: the historical JSON is immutable.
const root = 'docs/reviews/phase01-2';
const read = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
const old = await read(root + '/baseline/surface-audit-production.json');
const oldFrame = await read(root + '/baseline/guest-device-audit.json');
const crawl = await read(root + '/surface-audit-production.json');
const base = new URL(process.env.JIWAR_AUDIT_URL || 'http://127.0.0.1:4187/');
const baseline = [...new Set(old.records.map(r => r.route))];
const originalFramed = [...new Set(oldFrame.records.filter(r => r.mode === 'framed').map(r => r.route))];
if (baseline.length !== 241 || originalFramed.length !== 101) throw new Error('Unexpected baseline; stop instead of silently changing coverage.');
const checked = new Map(crawl.records.map(r => [r.route, r]));
const missing = baseline.filter(route => !checked.has(route));
const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined});
const context = await browser.newContext({viewport:{width:1440,height:900}});
const page = await context.newPage();
const records = [];
let active;
page.on('pageerror', e => active?.errors.push(e.message));
page.on('console', m => { if(m.type()==='error') active?.errors.push(m.text()); });
page.on('request', request=>{const url=new URL(request.url());if(!['http:','https:'].includes(url.protocol))return;if(url.origin!==base.origin)active?.external.push(url.href);if(!['GET','HEAD'].includes(request.method()))active?.writes.push(request.method()+' '+url.href);});
async function check(route, mode){
  active={route,mode,issues:[],errors:[],external:[],writes:[]};records.push(active);
  const framed=mode==='framed'||new URL(route,base).searchParams.get('view')==='device';
  try{
    const url=new URL(route,base);if(mode==='framed')url.searchParams.set('view','device');
    const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:15000});
    active.status=response?.status();
    const target=framed?page.frameLocator('iframe[data-testid="guest-device-frame"]'):page;
    await target.locator('main h1').first().waitFor({state:'visible',timeout:10000});
    const result=await target.locator('html').evaluate(async el=>{
      const doc=el.ownerDocument;const win=doc.defaultView;await doc.fonts.ready;
      await Promise.all([...doc.querySelectorAll('main img')].map(img=>{img.loading='eager';return img.decode().catch(()=>{});}));
      return {heading:doc.querySelector('main h1')?.textContent?.trim(),width:win.innerWidth,height:win.innerHeight,
        overflow:Math.max(el.scrollWidth,doc.body.scrollWidth)-win.innerWidth,
        missing:/Preview route awaiting feature implementation|Page not found|Route not found|معاينة قيد التطوير|الصفحة غير موجودة/i.test(doc.querySelector('main')?.innerText||''),
        broken:[...doc.images].filter(img=>img.complete&&!img.naturalWidth).map(img=>img.src),local:win.localStorage.length,session:win.sessionStorage.length};
    });Object.assign(active,result);
    if(active.status!==200||!result.heading||result.missing)active.issues.push('route or heading missing');
    if(result.overflow>2||result.broken.length)active.issues.push('overflow or broken image');
    if(result.local||result.session)active.issues.push('storage writes');
    if(await page.getByTestId('demo-controller-trigger').count()!==1)active.issues.push('wrong controller count');
    if(framed){
      const rect=await page.getByTestId('guest-device-frame').boundingBox();
      if(result.width!==390||result.height!==844||!rect||rect.x< -1||rect.y< -1||rect.x+rect.width>1441||rect.y+rect.height>901)active.issues.push('wrong or clipped real frame');
      if(await target.getByTestId('demo-controller-trigger').count()||await target.getByTestId('presentation-nav').count()||await page.locator('.g-guest').count())active.issues.push('duplicate guest or presenter controls in iframe');
    }
  }catch(error){active.issues.push(String(error));}
  if(active.errors.length||active.external.length||active.writes.length)active.issues.push('browser error or external/non-read HTTP request');
  console.log(mode+' '+route+' :: '+(active.heading||'?')+' :: '+active.issues.length+' issues');
}
try{
  for(const route of missing)await check(route,'baseline-direct');
  for(const route of originalFramed)await check(route,'framed');
}finally{
  await browser.close();
  const failed=records.filter(r=>r.issues.length);
  const badCrawl=new Set(crawl.issueRecords.map(r=>r.route));
  const baselineCovered=baseline.filter(route=>(checked.has(route)&&!badCrawl.has(route))||records.some(r=>r.route===route&&r.mode==='baseline-direct'&&!r.issues.length)).length;
  const framedPassed=records.filter(r=>r.mode==='framed'&&!r.issues.length).length;
  const result={base:base.href,baselineTotal:baseline.length,baselineCovered,baselineMissingFromCrawl:missing,crawlVisited:crawl.visited,crawlIssues:crawl.issueRecords.length,framedTotal:originalFramed.length,framedPassed,failed,records};
  await mkdir(root,{recursive:true});await writeFile(root+'/presentation-audit.json',JSON.stringify(result,null,2));
  console.log('Previous exact destinations '+baselineCovered+'/'+baseline.length+'; framed '+framedPassed+'/'+originalFramed.length+'; '+failed.length+' failures');
  if(baselineCovered!==baseline.length||framedPassed!==originalFramed.length||crawl.issueRecords.length||crawl.truncated||failed.length)process.exitCode=1;
}
