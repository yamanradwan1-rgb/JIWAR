import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:https';
import { withDatabase } from '../integration/database.ts';
import { certificate } from '../integration/office-lab.ts';
import { createOfficePage } from '../../apps/api/office-page.ts';

test('staff lab follow-up opt-in is absent by default, without a trusted department, and on both guest entries', async () => {
  await withDatabase(async ({ runtime }) => {
    const tls = await certificate();
    const server = createServer(tls);
    server.listen(0, '127.0.0.1');
    await once(server,'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const origin = 'https://127.0.0.1:' + address.port;
    const property = { organizationId:'sea', propertyId:'resort' };
    const base = { origin, property, runtime };
    const defaultHost = await createOfficePage({...base,serviceDepartment:'housekeeping'});
    const noDepartment = await createOfficePage({...base,followUp:'lab-v1'});
    const enabled = await createOfficePage({...base,serviceDepartment:'housekeeping',followUp:'lab-v1'});
    let host=defaultHost;
    server.on('request',(req,res) => void host(req,res));
    try {
      for (host of [defaultHost,noDepartment,enabled]) {
        for (const path of ['/','/guest','/guest/room/aa2aaaaa-1111-4111-8111-aaaaaaaaaaaa']) {
          const req=request(origin+path,{agent:false,ca:tls.cert});
          req.end();
          const [res]=await once(req,'response') as [import('node:http').IncomingMessage];
          let html='';
          for await(const chunk of res) html+=String(chunk);
          assert.equal(res.statusCode,200);
          assert.match(res.headers['cache-control']??'',/no-store/);
          assert.equal(html.split('<meta name="jiwar-service-follow-up" content="lab-v1">').length,
            host===enabled && path==='/' ? 2 : 1);
        }
      }
    } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
  });
});
