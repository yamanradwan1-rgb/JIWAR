import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { once } from 'node:events';
import { chromium, expect } from '@playwright/test';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';
import { nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { createOfficePage } from '../../apps/api/office-page.ts';

test('hotel office: Arabic edit, English read, scoped publication and confirmed logout on loopback TLS', async()=>{
  await withDatabase(async({admin,runtime,issuer,projector})=>{
    const property={organizationId:'sea',propertyId:'resort'};
    await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('city');
      INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman'),('city','resort','UTC')`);
    const manager=await staff(admin,issuer);
    const peer=await staff(admin,issuer);
    const server=createServer(await certificate());
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try {
      const address=server.address();
      assert.ok(address && typeof address!=='string');
      const origin='https://127.0.0.1:'+address.port;
      const handler=await createOfficePage({origin,runtime,property});
      server.on('request',handler);
      const executablePath=process.env.JIWAR_CHROMIUM;
      const browser=await chromium.launch({
        ...(executablePath?{executablePath}:{}), headless:true,
        args:['--disable-background-networking','--disable-component-update','--disable-sync']
      });
      try {
        const errors:string[]=[];
        const enter=async(cookie:string,ar:boolean)=>{
          // Ephemeral self-signed TLS is local only. Never allow non-lab traffic.
          const context=await browser.newContext({
            ignoreHTTPSErrors:true,serviceWorkers:'block',locale:ar?'ar-JO':'en-GB',
            colorScheme:ar?'light':'dark',hasTouch:ar,
            viewport:ar?{width:390,height:844}:{width:1366,height:768}
          });
          await context.route('**/*',route=>{
            if(new URL(route.request().url()).origin===origin) return route.continue();
            errors.push('external request');
            return route.abort();
          });
          const [name,value]=cookie.split('=');
          assert.ok(name && value);
          await context.addCookies([{name,value,url:origin+'/',httpOnly:true,secure:true,sameSite:'Strict'}]);
          const page=await context.newPage();
          page.on('pageerror',()=>errors.push('page error'));
          page.on('console',m=>{if(m.type()==='error') errors.push('console error');});
          page.on('response',r=>{if(r.status()>=400) errors.push('unexpected response status');});
          await page.goto(origin);
          await page.locator('[name="title.en"]').waitFor();
          await expect(page.locator('html')).toHaveAttribute('dir',ar?'rtl':'ltr');
          assert.equal(await page.evaluate(()=>document.cookie), '');
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          return page;
        };
        const mobile=await enter(manager.cookie,true);
        for(const [field,value] of Object.entries({
          'title.en':'Sea Hotel','title.ar':'فندق البحر','help.en':'Front desk','help.ar':'الاستقبال',
          'policy.en':'Ask our team','policy.ar':'تواصل مع فريقنا',extension:'١٢',opens:'٠٦:٠٠',closes:'٢٤:٠٠'
        })) await mobile.locator('[name="'+field+'"]').fill(value);
        await mobile.getByRole('button',{name:'نشر الإعدادات'}).click();
        await expect(mobile.getByText('بانتظار تطبيق التحديث')).toBeVisible();
        const job=await nextPropertyRefresh(projector,property);
        assert.ok(job);
        assert.equal(await projectProperty(projector,property,job),'applied');
        const desktop=await enter(peer.cookie,false);
        await expect(desktop.getByText('Applied version 1')).toBeVisible();
        await expect(desktop.locator('[name="title.ar"]')).toHaveValue('فندق البحر');
        await expect(desktop.locator('[name="extension"]')).toHaveValue('12');
        const logout=desktop.getByRole('button',{name:'Sign out',exact:true});
        await logout.click();
        await expect(desktop.getByText('You’re signed out',{exact:true})).toBeVisible();
        assert.equal((await desktop.context().cookies()).length,0);
        await desktop.reload();
        await expect(desktop.getByText('You’re signed out',{exact:true})).toBeVisible();
        assert.equal(await desktop.locator('[name="title.en"]').count(),0);
        assert.equal((await admin.query('SELECT * FROM jiwar.property_revisions')).rowCount,1);
        assert.deepEqual(errors,[]);
      } finally {await browser.close();}
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve=>server.close(()=>resolve()));
    }
  });
});
