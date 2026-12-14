import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { once } from 'node:events';
import type { IncomingMessage } from 'node:http';
import { createServer, request } from 'node:https';
import { readFile } from 'node:fs/promises';
import { prepareOfficePage } from '../../apps/api/office-page.ts';
import { startServiceUpdates } from '../../apps/api/service-updates.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate } from '../integration/office-lab.ts';
import { seedTowels } from './towel-lab.ts';

test('dining is explicit on both document entries and a room sign without changing staff-only markers', async () => {
  await withDatabase(async db => {
    const { property, rooms } = await seedTowels(db);
    const guest = await readFile('build/guest/apps/guest-web/index.html', 'utf8');
    const staff = await readFile('build/office/apps/hotel-web/index.html', 'utf8');
    const tls = await certificate();
    const server = createServer(tls);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const origin = 'https://127.0.0.1:' + address.port;
    const faults: string[] = [];
    const notices = startServiceUpdates(db.projector, property, kind => faults.push(kind));
    try {
      const base = { origin, property, runtime: db.runtime };
      const prior = { ...base, notices, serviceDepartment: 'housekeeping', followUp: 'lab-v1' } as const;
      const menu = '<meta name="jiwar-hotel-dining" content="lab-v1">';
      const live = '<meta name="jiwar-service-updates" content="v1">';
      const follow = '<meta name="jiwar-service-follow-up" content="lab-v1">';
      const plain = await prepareOfficePage(base);
      let host = plain;
      server.on('request', (req, res) => host.serve(req, res));
      for (const [config, extra, enabled] of [
        [base, false, false], [{ ...base, dining: 'lab-v1' }, false, true],
        [prior, true, false], [{ ...prior, dining: 'lab-v1' }, true, true]
      ] as const) {
        host = await prepareOfficePage(config);
        assert.equal(host.artifact, plain.artifact);
        for (const path of ['/', '/guest', '/guest/room/' + rooms[0].locator]) {
          const original = path === '/' ? staff : guest;
          assert.ok(!original.includes('jiwar-hotel-dining'));
          const updates = extra ? live + (path === '/' ? follow : '') : '';
          const expected = original.replace('</head>', updates + (enabled ? menu : '') + '</head>');
          for (const method of ['GET', 'HEAD']) {
            const req = request(origin + path, { method, agent: false, ca: tls.cert });
            req.end();
            const [res] = await once(req, 'response') as [IncomingMessage];
            let html = '';
            res.setEncoding('utf8');
            for await (const chunk of res) html += chunk;
            assert.equal(res.statusCode, 200);
            assert.equal(res.headers['cache-control'], 'private, no-store');
            assert.equal(res.headers['referrer-policy'], 'no-referrer');
            assert.equal(res.headers['set-cookie'], undefined);
            assert.equal(Number(res.headers['content-length']), Buffer.byteLength(expected));
            assert.ok(html === (method === 'HEAD' ? '' : expected));
          }
        }
      }
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
      await notices.close();
    }
    assert.deepEqual(faults, []);
  });
});
