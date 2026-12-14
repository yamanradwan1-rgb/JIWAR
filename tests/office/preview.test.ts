import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createServer, request } from 'node:https';
import { createHash, X509Certificate } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { certificate } from '../integration/office-lab.ts';
import { withDatabase } from '../integration/database.ts';
import { seedTowels } from './towel-lab.ts';
import { startServiceUpdates } from '../../apps/api/service-updates.ts';
import { createDevelopmentPreview, type PreviewBuild } from '../../apps/api/development-preview.ts';

async function bytes(r: IncomingMessage) {
  const pieces:Buffer[]=[];
  for await(const chunk of r)pieces.push(chunk);
  return Buffer.concat(pieces);
}

// Compute the independent pin from both build directories, not the host's route list.
async function pin(){
  const list:string[]=[];
  for(const folder of ['build/guest','build/office']){
    for(const entry of await readdir(folder,{recursive:true,withFileTypes:true})){
      if(!entry.isFile())continue;
      const path=entry.parentPath+'/'+entry.name;
      const data=await readFile(path);
      list.push(path+' '+data.length+' '+createHash('sha256').update(data).digest('hex'));
    }
  }
  assert.equal(list.length,18);
  return createHash('sha256').update(list.sort().join('\n')+'\n').digest('hex');
}

test('one local development origin: trusted devices, exact build, failed update, recovery and withdrawal', {timeout:30_000},async()=>{
  await withDatabase(async db=>{
    const {property,rooms,dispatcher}=await seedTowels(db);
    const [tls,owner,other]=await Promise.all([certificate(),certificate(),certificate()]);
    const allowed=new X509Certificate(owner.cert).fingerprint256;
    const membership=new AbortController();
    const server=createServer({...tls,ca:[owner.cert,other.cert],requestCert:true,rejectUnauthorized:false});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const address=server.address();
    assert.ok(address&&typeof address!=='string');
    const origin='https://127.0.0.1:'+address.port;
    const faults:string[]=[];
    const notices=startServiceUpdates(db.projector,property,reason=>faults.push(reason));
    try{
      const digest=await pin();
      const candidate=(generation:number):PreviewBuild=>({
        generation,revision:generation.toString(16).padStart(40,'a'),
        builtAt:'2026-12-14T00:00:00.000Z',artifact:digest
      });
      let wanted={...candidate(1),revision:'db18f8be06a7b6649f92755faaa56328ae35cfa9'}, unavailable=false;
      let noPin=false;
      const hold=new Map<number,()=>Promise<boolean>>();
      const unhealthy=new Set<number>();
      const host=createDevelopmentPreview({
        origin,property,notices,runtime:db.runtime,serviceDepartment:'housekeeping'
      },{
        membership:fingerprint=>{
          if(unavailable)throw Error('Identity temporarily unavailable');
          return !membership.signal.aborted && fingerprint===allowed ? membership.signal:undefined;
        },
        desired:()=>{
          if(noPin)throw Error('Control plane temporarily unavailable');
          return wanted;
        },
        healthy:async(r,phase)=>{
          const wait=hold.get(r.generation);
          if(wait&&phase==='before')return await wait();
          if(unhealthy.has(r.generation))return false;
          const {rows}=await db.runtime.query("SELECT to_regclass('jiwar.service_notice_wakes') IS NOT NULL AS ready");
          return rows[0].ready;
        }
      });
      server.on('request',host.handle);
      async function open(path:string,member:typeof owner|null=owner,data?:object,cookie=''){
        const call=request(origin+path,{method:data?'POST':'GET',ca:tls.cert,...(member??{}),agent:false,
          headers:{origin,cookie,'sec-fetch-site':'same-origin','content-type':'application/json',accept:'text/event-stream'}});
        call.end(data?JSON.stringify(data):undefined);
        const [r]=await once(call,'response') as [IncomingMessage];
        assert.equal(r.headers['cache-control'],'private, no-store');
        return r;
      }
      async function read(path:string) {
        const response=await open(path);
        assert.equal(response.statusCode,200);
        return (await bytes(response)).toString('utf8');
      }
      async function denied(path:string,member:typeof owner|null){
        const response=await open(path,member,path.startsWith('/api/')?{}:undefined,dispatcher.cookie);
        assert.equal(response.statusCode,403);
        assert.equal(response.headers['set-cookie'],undefined);
        assert.equal((await bytes(response)).length,0);
      }
      assert.equal((await open('/')).statusCode,503);
      assert.equal(await host.refresh(),'ready');
      const selected=wanted;
      noPin=true;
      assert.equal(await host.refresh(),'failed');
      const outage=JSON.parse(await read('/__preview'));
      assert.equal(outage.controllerUnavailable,true);
      assert.equal(outage.failed,false);
      assert.equal(outage.desired,null);
      const heldDoc=await read('/');
      assert.ok(heldDoc.includes('Update status unavailable')&&!heldDoc.includes('Update failed'));
      noPin=false;
      assert.equal(await host.refresh(),'ready');
      assert.equal(JSON.parse(await read('/__preview')).controllerUnavailable,false);
      assert.ok(!(await read('/')).includes('Update status unavailable'));
      const card='/guest/room/'+rooms[0].locator;
      const docs=await Promise.all(['/','/guest',card].map(read));
      for(const doc of docs){
        assert.ok(doc.includes(selected.revision)&&doc.includes(selected.builtAt));
        assert.ok(doc.includes('W13')&&doc.includes('بيانات تجريبية')&&doc.includes('Test data'));
      }
      const assets=[...new Set(docs.flatMap(doc=>[...doc.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]!)))];
      assert.equal(assets.length,4);
      const resources=['/','/guest',card,...assets,'/brand/compact-en-primary.svg','/fonts/alexandria-variable.woff2',
        '/api/v1/staff/queue','/api/v1/staff/watch','/api/v1/guest/session','/__preview','/build/'+digest];
      for(const path of resources){
        await denied(path,null);
        await denied(path,other);
      }
      unavailable=true;
      await denied('/guest',owner);
      unavailable=false;
      const browser=await chromium.launch({executablePath:process.env.JIWAR_CHROMIUM,args:['--disable-background-networking','--disable-sync']});
      try{
        const context=await browser.newContext({ignoreHTTPSErrors:true,locale:'ar-JO',colorScheme:'dark',
          clientCertificates:[{origin,cert:owner.cert,key:owner.key}],viewport:{width:320,height:640}});
        const mobile=await context.newPage();
        const requests=new Set<string>();
        await context.route('**/*',route=>{
          const url=new URL(route.request().url());
          if(url.origin!==origin||url.search){requests.add('external');return route.abort()}
          requests.add(url.pathname.startsWith('/api/')?'api':'asset');
          return route.continue();
        });
        const opened=await mobile.goto(origin+card);
        assert.equal(opened?.status(),200);
        await expect(mobile.locator('#guest-code')).toBeVisible({timeout:5_000});
        const note=mobile.locator('body > aside[role="note"]');
        await expect(note).toBeVisible();
        await expect(note).toContainText(selected.revision);
        async function checkStamp(failed:boolean){
          await expect(note).toContainText(selected.revision);
          await mobile.evaluate(async()=>{
            await document.fonts.ready;
            await Promise.all(Array.from(document.images,img=>img.decode()));
          });
          const width=await note.evaluate(el=>[el.scrollWidth,el.clientWidth,document.documentElement.scrollWidth]);
          assert.ok(width[0]!<=width[1]! && width[2]!<=320,'preview stamp must fit 320px; '+width.join('/'));
          await expect(note).toContainText('Build 1');
          if(failed){
            await expect(note).toContainText('Requested build 2');
            await expect(note).toContainText(wanted.revision);
          }
        }
        await checkStamp(false);
        wanted={...candidate(2),revision:'8'.repeat(40),artifact:'0'.repeat(64)};
        assert.equal(await host.refresh(),'failed');
        await mobile.reload();
        await expect(mobile.locator('#guest-code')).toBeVisible();
        await checkStamp(true);
        await mobile.goto(origin+'/');
        await expect(mobile.locator('body > aside[role="note"]')).toBeVisible();
        await checkStamp(true);
        assert.deepEqual([...requests].sort(),['api','asset']);
      }finally{await browser.close()}
      const state=JSON.parse(await read('/__preview'));
      assert.equal(state.actual.artifact,digest);
      assert.equal((await open('/build/'+digest)).statusCode,404);
      assert.equal((await open('/api/v1/staff/session',owner,{})).statusCode,400);
      const noGrant=await open('/api/v1/staff/session',owner,{action:'inspect'});
      assert.equal(noGrant.statusCode,200);
      assert.equal(JSON.parse((await bytes(noGrant)).toString()).kind,'signed_out');
      const before=await bytes(await open(assets[0]!));
      assert.ok(before.length>0);
      assert.equal(state.actual.generation,1);
      assert.equal(state.desired.generation,2);
      assert.equal(state.failed,true);
      const failed=await read('/');
      assert.ok(failed.includes('Update failed')&&failed.includes(wanted.revision)&&failed.includes(selected.revision));
      assert.ok(before.equals(await bytes(await open(assets[0]!))));
      // Losing the controller cannot convert a bad update into success or
      // reset the high-water mark to the last successful build.
      const rejected=wanted;
      noPin=true;
      assert.equal(await host.refresh(),'failed');
      noPin=false;
      wanted=selected;
      assert.equal(await host.refresh(),'stale');
      const stale=JSON.parse(await read('/__preview'));
      assert.equal(stale.failed,true);
      assert.equal(stale.failedBuild.generation,2);
      assert.equal(stale.actual.generation,1);
      wanted=rejected;
      assert.equal(await host.refresh(),'stale');
      assert.equal(JSON.parse(await read('/__preview')).controllerUnavailable,false);
      wanted=candidate(3);
      assert.equal(await host.refresh(),'ready');
      unhealthy.add(3);
      assert.equal(await host.check(),'rolled_back');
      assert.ok((await read('/guest')).includes(selected.revision));
      assert.equal(await host.refresh(),'stale');
      for(let i=0;i<10;i++){
        const slow=4+2*i;
        let entered!:()=>void,release!:()=>void;
        const block=new Promise<void>(ok=>{release=ok});
        const seen=new Promise<void>(ok=>{entered=ok});
        hold.set(slow,async()=>{entered();await block;return true});
        wanted=candidate(slow);
        const first=host.refresh();
        await seen;
        wanted=candidate(slow+1);
        assert.equal(await host.refresh(),'ready');
        release();
        assert.equal(await first,'stale');
        assert.ok((await read(card)).includes(wanted.revision));
      }
      wanted=candidate(24);
      hold.set(24,async()=>{noPin=true;return true});
      assert.equal(await host.refresh(),'failed');
      const gap=JSON.parse(await read('/__preview'));
      assert.equal(gap.controllerUnavailable,true);
      assert.equal(gap.failed,false);
      assert.equal(gap.actual.generation,23);
      noPin=false;
      hold.delete(24);
      assert.equal(await host.refresh(),'ready');
      assert.equal(JSON.parse(await read('/__preview')).actual.generation,24);
      const auth=await open('/api/v1/staff/notices',owner,{},dispatcher.cookie);
      const {cursor}=JSON.parse((await bytes(auth)).toString());
      assert.ok(typeof cursor==='string');
      const watch=await open('/api/v1/staff/watch',owner,{cursor},dispatcher.cookie);
      assert.equal(watch.statusCode,200);
      const [first]=await once(watch,'data');
      assert.equal(String(first),'data: ready\n\n');
      let extra=false;
      watch.on('data',()=>{extra=true});
      watch.on('error',()=>{ /* deliberate client stream withdrawal */ });
      const ended=new Promise<void>(ok=>watch.once('close',ok));
      membership.abort();
      await ended;
      assert.equal(extra,false);
      await denied('/api/v1/staff/watch',owner);
      await denied('/',owner);
      host.withdraw();
      assert.equal(await host.refresh(),'stale');
      assert.deepEqual(faults,[]);
    }finally{
      await notices.close();
      server.closeAllConnections();
      await new Promise<void>(ok=>server.close(()=>ok()));
    }
  });
});
