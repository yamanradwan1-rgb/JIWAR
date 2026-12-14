import { test } from 'node:test';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:https';
import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { certificate } from '../integration/office-lab.ts';
import { withDatabase } from '../integration/database.ts';

test('one local TLS host serves the two exact entries, never a generic SPA fallback',async()=>{
  await withDatabase(async({runtime})=>{
    const property={organizationId:'lab',propertyId:'hotel'};
    const tls=await certificate();
    const server=createServer(tls);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try {
      const addr=server.address();
      assert.ok(addr&&typeof addr!=='string');
      const origin='https://127.0.0.1:'+addr.port;
      server.on('request',await createOfficePage({origin,property,runtime}));
      const read=(path:string,method='GET')=>new Promise<{status:number;body:Buffer;size:number}>((resolve,reject)=>{
        const req=request(origin+path,{method,ca:tls.cert},res=>{
          const chunks:Buffer[]=[];
          res.on('data',data=>chunks.push(data));
          res.on('error',reject);
          res.on('end',()=>{
            try {
              assert.equal(res.headers['cache-control'],'private, no-store');
              assert.equal(res.headers['referrer-policy'],'no-referrer');
              assert.equal(res.headers['set-cookie'],undefined);
              assert.match(String(res.headers['content-security-policy']??''),/frame-ancestors 'none'/);
              resolve({status:res.statusCode??0,body:Buffer.concat(chunks),size:Number(res.headers['content-length'])});
            } catch(error){reject(error);}
          });
        });
        req.on('error',reject); req.end();
      });
      const guest=await read('/guest');
      assert.equal(guest.status,200);
      const sign='/guest/room/'+randomUUID();
      const issued=await read(sign);
      assert.equal(issued.status,200);
      const desk=await read('/');
      assert.equal(desk.status,200);
      assert.ok(guest.body.equals(issued.body)&&!guest.body.equals(desk.body));
      assert.ok(guest.body.equals(await readFile('build/guest/apps/guest-web/index.html')));
      assert.ok(desk.body.equals(await readFile('build/office/apps/hotel-web/index.html')));
      const headers=await read(sign,'HEAD');
      assert.equal(headers.size,guest.body.length);
      assert.equal(headers.body.length,0);
      const requested=new Set<string>();
      for(const [html,dir] of [[guest.body,'guest'],[desk.body,'office']] as const) {
        const links=Array.from(html.toString().matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g),m=>m[1]!);
        assert.equal(links.length,2);
        for(const asset of links){
          const file=await read(asset);
          assert.equal(file.status,200);
          assert.ok(file.body.equals(await readFile('build/'+dir+asset)));
          requested.add(asset);
        }
      }
      assert.ok(requested.size>=3);
      for(const path of ['/guest/','/guest/room/305',sign+'/details',sign+'?hint=1','/guest?room=a',
        '/guest/room/10000000-0000-0000-0000-000000000000','/apps/guest-web/index.html','/src/main.tsx']) {
        const unknown=await read(path);
        assert.equal(unknown.status,404);
        assert.equal(unknown.body.length,0);
      }
      assert.equal((await read('/guest','POST')).status,404);
    } finally {
      server.closeAllConnections();
      await new Promise<void>(resolve=>server.close(()=>resolve()));
    }
  });
});
