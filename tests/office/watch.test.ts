import { startServiceUpdates } from '../../apps/api/service-updates.ts';
import { once } from 'node:events';
import { createServer, request } from 'node:https';
import type { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { activateGuest } from '../../modules/guest-access/index.ts';
import { guestCatalog } from '../../modules/services/index.ts';
import { submitGuestService } from '../../modules/service-requests/index.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate } from '../integration/office-lab.ts';
import { seedTowels } from './towel-lab.ts';

async function body(r:IncomingMessage){
  let text='';
  for await(const chunk of r)text+=String(chunk);
  return text;
}

test('optional watch host uses the same sessions, revalidates every recipient and emits only fixed wake frames', {timeout:30_000}, async()=>{
  await withDatabase(async db=>{
    const {property,rooms,proof,desk,dispatcher,carrier}=await seedTowels(db);
    const guest=await activateGuest(db.issuer,property,{locator:rooms[0].locator,proof:proof.proof});
    assert.ok(guest.kind==='activated');
    const guestCookie='__Host-jiwar-guest='+guest.handle;
    const tls=await certificate();
    const server=createServer(tls);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const address=server.address();
    assert.ok(address&&typeof address!=='string');
    const origin='https://127.0.0.1:'+address.port;
    const faults:string[]=[];
    const notices=startServiceUpdates(db.projector,property,kind=>faults.push(kind));
    try{
      const page=await createOfficePage({origin,runtime:db.runtime,property,serviceDepartment:'housekeeping',notices});
      server.on('request',page);
      async function open(path:string,cookie='',data?:object){
        const req=request(origin+path,{method:data?'POST':'GET',ca:tls.cert,agent:false,
          headers:{origin,cookie,'sec-fetch-site':'same-origin','content-type':'application/json',accept:'text/event-stream'}});
        req.end(data?JSON.stringify(data):undefined);
        const [r]=await once(req,'response') as [IncomingMessage];
        assert.equal(r.headers['cache-control'],'private, no-store');
        assert.equal(r.headers['set-cookie'],undefined);
        assert.equal(r.headers['referrer-policy'],'no-referrer');
        return r;
      }
      for(const path of ['/','/guest','/guest/room/'+rooms[0].locator]){
        const html=await body(await open(path));
        assert.equal(html.split('<meta name="jiwar-service-updates" content="v1">').length,2);
      }
      const watch='/api/v1/staff/watch';
      for(const [cookie,query,code] of [
        [guestCookie,{cursor:randomUUID()},403],[desk.cookie,{cursor:randomUUID()},403],
        [dispatcher.cookie,{},400],[dispatcher.cookie,{cursor:randomUUID(),department:'housekeeping'},400]
      ] as const){
        const r=await open(watch,cookie,query);
        assert.equal(r.statusCode,code);
        assert.equal(await body(r),'');
      }
      async function cursor(role:string,cookie:string){
        const data=JSON.parse(await body(await open('/api/v1/'+role+'/notices',cookie,{})));
        assert.ok(data.kind==='snapshot'&&typeof data.cursor==='string');
        return data.cursor as string;
      }
      const g=await cursor('guest',guestCookie), d=await cursor('staff',dispatcher.cookie);
      const unseen=await cursor('staff',carrier.cookie);
      const views=await Promise.all([
        open(watch,dispatcher.cookie,{cursor:d}),open('/api/v1/guest/watch',guestCookie,{cursor:g}),
        open(watch,carrier.cookie,{cursor:unseen})
      ]);
      const output=views.map(r=>{
        assert.equal(r.statusCode,200);
        assert.equal(r.headers['content-type'],'text/event-stream; charset=utf-8');
        return body(r);
      });
      const catalog=await guestCatalog(db.runtime,guest.handle,property,{kind:'read'});
      assert.ok(catalog.kind==='catalog'&&catalog.items[0]?.status==='open');
      const made=await submitGuestService(db.runtime,guest.handle,property,{
        version:1,draftId:randomUUID(),draftRevision:1,operationKey:randomUUID(),
        serviceId:'towels',quantity:2,reviewRevision:catalog.items[0].reviewRevision
      });
      assert.equal(made.kind,'created');
      for(const r of output.slice(0,2))assert.equal(await r,'data: ready\n\ndata: wake\n\n');
      // An already applied receipt is an advisory cursor, not permission.
      assert.equal(await body(await open(watch,dispatcher.cookie,{cursor:d})),'data: wake\n\n');
      await db.admin.query(
        'UPDATE jiwar.staff_grants SET active=false,revision=revision+1 WHERE subject_id=$1 AND department_id=$2',
        [dispatcher.id,'housekeeping']);
      const refused=await open(watch,dispatcher.cookie,{cursor:d});
      assert.equal(refused.statusCode,403);assert.equal(await body(refused),'');
      await notices.close();
      assert.equal(await output[2],'data: ready\n\n');
      assert.deepEqual(faults,[]);
    }finally{
      await notices.close();
      server.closeAllConnections();
      await new Promise<void>(resolve=>server.close(()=>resolve()));
    }
  });
});
