import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

type ApprovedRecord = { audit:{approval:{status:string;scope:string};sourceSha256:string}; variants:{src:string;sha256:string;bytes:number;width:number;height:number}[] };
const readManifest = async ():Promise<Record<string,ApprovedRecord>> => JSON.parse(await readFile('src/lib/hotel-photos.generated.json','utf8'));

test('property image manifest contains only approved, local, hash-verified photo variants',async()=>{
  const manifest=await readManifest();
  for(const record of Object.values(manifest)){
    expect(record.audit.approval.status).toBe('approved');
    expect(['jiwar-private-presentation','jiwar-public-web']).toContain(record.audit.approval.scope);
    expect(record.audit.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(record.variants.map(v=>v.width)).toEqual([640,1280,1920]);
    for(const variant of record.variants){
      expect(variant.src).toMatch(/^\/images\/hilton-approved\/[a-z0-9-]+-[a-f0-9]{64}\.webp$/);
      const bytes=await readFile('public'+variant.src);
      expect(bytes.byteLength).toBe(variant.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(variant.sha256);
    }
  }
});

for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  test(`local photography, responsive hero and non-live property guide at ${viewport.width}`,async({page})=>{
    await page.setViewportSize(viewport);
    const externalImages:string[]=[];
    page.on('request',r=>{if(r.resourceType()==='image'&&!r.url().startsWith('http://127.0.0.1:4173/'))externalImages.push(r.url())});
    await page.goto('/');
    const hero=page.locator('img[data-hotel-photo-slot="hero"]');
    await expect(hero).toBeVisible();
    await expect(hero).toHaveAttribute('data-asset-kind','hilton-property-reference');
    await expect(hero).toHaveAttribute('src','/images/hilton-preview/pool.webp');
    await expect.poll(()=>hero.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
    const imageBox=await hero.boundingBox();
    expect(imageBox).not.toBeNull();
    expect(imageBox!.y+Math.min(imageBox!.height,100)).toBeLessThan(viewport.height);
    const cta=page.getByTestId('showcase-enter-guest');
    await expect(cta).toBeVisible();
    expect((await cta.boundingBox())!.y+(await cta.boundingBox())!.height).toBeLessThanOrEqual(viewport.height);
    await page.getByTestId('theme-switcher').filter({visible:true}).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.getByTestId('language-switcher').filter({visible:true}).first().click();
    await expect(page.locator('html')).toHaveAttribute('lang','ar');
    await expect(hero).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    await page.goto('/guest/info');
    const guide=page.locator('.g-property-reference');
    await expect(guide).toBeVisible();
    await expect(guide.locator('.g-property-reference-card')).toHaveCount(10);
    const photos=guide.locator('img[data-asset-kind="hilton-property-reference"]');
    expect(await photos.count()).toBeGreaterThanOrEqual(9);
    for(const photo of await photos.all()){
      await expect(photo).toHaveAttribute('src',/^\/images\/hilton-preview\/[a-z-]+\.webp$/);
      await photo.scrollIntoViewIfNeeded();
      await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
    }
    await expect(guide.locator('a,button')).toHaveCount(0);
    expect(externalImages).toEqual([]);
  });
}
