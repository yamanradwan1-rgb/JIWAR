import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect, type Locator, type Page } from '@playwright/test';
import type { Pool } from 'pg';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { activateGuest } from '../../modules/guest-access/index.ts';
import { changeServiceTask } from '../../modules/service-requests/index.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate } from '../integration/office-lab.ts';
import { seedTowels } from './towel-lab.ts';

const actions = {
  submitted: 'Request submitted', assign: 'Assigned', accept: 'Request accepted',
  start: 'Work started', complete: 'Delivery confirmed',
};
const states = { new: 'Received', accepted: 'Accepted', in_progress: 'In progress', completed: 'Completed' };
type Step = {
  version: number; action: keyof typeof actions; state: keyof typeof states; actor: 'guest' | 'staff'; at: number;
};
const order: Step['action'][] = ['submitted', 'assign', 'accept', 'start', 'complete'];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// Read the two underlying ledgers, not the view or API used to render them.
// One independent, read-only snapshot on the disposable lab's admin pool.
async function ledger(admin: Pool, scope: { organizationId: string; propertyId: string }, reference: string) {
  const observer = await admin.connect();
  try {
    await observer.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    assert.equal((await observer.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
    const { rows } = await observer.query<Step>(`
      SELECT version::int, 'submitted' AS action, state, actor_kind AS actor, created_at_ms::float8 AS at
      FROM jiwar.service_history
      WHERE org_id=$1 AND property_id=$2 AND reference=$3 AND department_id='housekeeping'
      UNION ALL
      SELECT version::int, command, state, 'staff', created_at_ms::float8
      FROM jiwar.service_task_events
      WHERE org_id=$1 AND property_id=$2 AND reference=$3 AND department_id='housekeeping'
      ORDER BY version`, [scope.organizationId, scope.propertyId, reference]);
    return rows;
  } finally {
    try { await observer.query('ROLLBACK'); } finally { observer.release(); }
  }
}

async function verify(rows: Locator, events: Step[]) {
  await expect(rows.locator('strong')).toHaveText(events.map(step => states[step.state]));
  await expect(rows).toHaveCount(events.length);
  for (const time of await rows.locator('time').all()) {
    await expect(time).toBeVisible();
    await expect(time).toHaveText(/\S/);
  }
  assert.deepEqual(await rows.locator('time').evaluateAll(nodes => nodes.map(node => node.getAttribute('datetime'))),
    events.map(step => new Date(step.at).toISOString()));
  assert.deepEqual(await rows.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-current'))),
    events.map((_, index) => index === events.length - 1 ? 'step' : null));
}

test('staff and guest timelines agree with committed versions without exposing assignment to the guest',
  { timeout: 60_000 }, async () => {
    await withDatabase(async pools => {
      const { admin, runtime, issuer } = pools;
      const { property, dispatcher, carrier, proof, rooms } = await seedTowels(pools);
      const guest = await activateGuest(issuer, property, { locator: rooms[0].locator, proof: proof.proof });
      assert.ok(guest.kind === 'activated');
      const server = createServer(await certificate());
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        const address = server.address();
        assert.ok(address && typeof address === 'object');
        const origin = 'https://127.0.0.1:' + address.port;
        const scope = { ...property, departmentId: 'housekeeping' } as const;
        // Manual reads are intentional. The live case separately tests delivery and reconnects.
        server.on('request', await createOfficePage({ origin, runtime, property, serviceDepartment: scope.departmentId }));
        const executablePath = process.env.JIWAR_CHROMIUM;
        const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true,
          args: ['--disable-background-networking', '--disable-sync'] });
        try {
          const errors: string[] = [];
          let submissions = 0;
          async function open(path: '/' | '/guest', cookie: string) {
            const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
              locale: 'en-GB', colorScheme: path === '/' ? 'light' : 'dark',
              viewport: path === '/' ? { width: 1366, height: 768 } : { width: 390, height: 844 } });
            const [name, value] = cookie.split('=');
            assert.ok(name && value);
            await context.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
            const page = await context.newPage();
            page.on('pageerror', () => errors.push('page'));
            page.on('console', entry => { if (entry.type() === 'error') errors.push('console'); });
            page.on('requestfailed', () => errors.push('transport'));
            page.on('request', request => {
              if (new URL(request.url()).origin !== origin) errors.push('origin');
              if (request.url() === origin + '/api/v1/guest/requests') submissions++;
              if (request.url().endsWith('/tasks') || request.url().endsWith('/watch')) errors.push('unexpected action');
            });
            page.setDefaultTimeout(8_000);
            await page.goto(origin + path);
            return page;
          }
          const room = await open('/guest', '__Host-jiwar-guest=' + guest.handle);
          const note = 'Synthetic delivery note';
          await button(room, 'Browse services').click();
          await button(room, 'Choose Extra towels').click();
          await room.getByRole('textbox', { name: 'Note for the team' }).fill(note);
          await button(room, 'Review request').click();
          await button(room, 'Confirm request').click();
          const ref = await room.locator('[data-request-reference]').textContent();
          assert.ok(ref);
          const office = await open('/', dispatcher.cookie);
          const staffSteps = office.locator('[data-staff-history] li');
          const publicSteps = room.locator('[data-activity-history] li');
          const keys = (value: object) => Object.keys(value).sort().join(',');

          async function read(page: Page, name: string, version?: number) {
            const staff = page === office;
            const endpoint = origin + '/api/v1/' + (staff ? 'staff/queue' : 'guest/activity');
            const prior = version && version > 1
              ? await page.locator(staff ? '[data-staff-history]' : '[data-activity-history]').elementHandle() : null;
            const [response] = await Promise.all([page.waitForResponse(endpoint), button(page, name).click()]);
            assert.equal(response.status(), 200);
            assert.equal(response.request().method(), 'POST');
            const sent = response.request().postDataJSON();
            const data = await response.json();
            if (!version) {
              assert.ok(staff ? !('includeHistory' in sent) : sent.kind === 'recent');
              assert.ok(data.kind === (staff ? 'queue' : 'recent') && data.items.length === 1);
              assert.ok(data.items[0].reference === ref && !('history' in data.items[0]));
              return;
            }
            assert.ok(sent.reference === ref);
            if (staff) {
              assert.ok(keys(sent) === 'includeHistory,reference' && sent.includeHistory === true);
              assert.ok(data.kind === 'queue' && data.items.length === 1);
              assert.ok(data.items[0].reference === ref && data.items[0].history.version === version);
            } else {
              assert.ok(keys(sent) === 'reference' && data.kind === 'activity' && data.reference === ref);
              assert.equal(data.version, version);
              assert.ok(keys(data) === 'asOf,currency,history,kind,quantity,reference,status,title,totalMinor,version');
              assert.ok(keys(data.title) === 'ar,en' && data.history.every((row: object) => keys(row) === 'at,status'));
            }
            if (prior) {
              await expect.poll(() => prior.evaluate(node => node.isConnected)).toBe(false);
              await prior.dispose();
            }
          }
          await read(room, 'Recent requests');
          await expect(room.locator('[data-activity-item]')).toContainText(ref);
          await read(room, 'View progress', 1);
          await read(office, 'Service queue');
          await expect(office.locator('[data-queue-item]')).toContainText(ref);
          await read(office, 'View history', 1);

          for (const [index, action] of order.entries()) {
            if (index > 0) {
              const actor = action === 'assign' || action === 'accept' ? dispatcher : carrier;
              const result = await changeServiceTask(runtime, actor.cookie.split('=')[1], scope, {
                operationId: randomUUID(), reference: ref, expectedVersion: index, type: action,
                ...(action === 'assign' ? { targetId: carrier.id, targetRevision: 1 } : {}),
                ...(action === 'complete' ? { delivered: true } : {}),
              });
              assert.equal(result.kind, 'changed');
              // Even the unchanged guest status after assignment requires a fresh read.
              await read(office, 'Refresh history', index + 1);
              await read(room, 'Refresh progress', index + 1);
            }
            const audit = await ledger(admin, property, ref);
            assert.deepEqual(audit.map(event => event.action), order.slice(0, index + 1));
            assert.deepEqual(audit.map(event => event.version), audit.map((_, i) => i + 1));
            await expect(staffSteps.locator('h3')).toHaveText(audit.map(step => actions[step.action]));
            await verify(staffSteps, audit);
            await verify(publicSteps, audit.filter(step => step.action !== 'assign'));
            for (const [page, selector] of [[office, '.jq'], [room, '.jga']] as const) {
              await expect(page.locator(selector)).toHaveAttribute('aria-busy', 'false');
              await expect(page.locator(selector).getByText(ref, { exact: true })).toHaveAttribute('dir', 'ltr');
            }
            for (const [i, event] of audit.entries()) {
              const row = staffSteps.nth(i);
              await expect(row.locator('.jq-meta > span').first()).toHaveText('Version ' + event.version);
              await expect(row.locator('p').first()).toHaveText((event.actor === 'guest' ? 'Guest' : 'Staff') + ' · Housekeeping');
            }
            for (const rows of [staffSteps, publicSteps]) {
              const body = (await rows.allTextContents()).join('');
              assert.ok(![note, dispatcher.id, carrier.id].some(value => body.includes(value)));
            }
          }
          // A successful protected history read must not reopen the old view
          // if connectivity changed while that exact response was pending.
          const queuePath = origin + '/api/v1/staff/queue';
          let held = 0;
          await office.route(queuePath, async route => {
            const intent = route.request().postDataJSON();
            assert.ok(intent.reference === ref && intent.includeHistory === true);
            const response = await route.fetch();
            assert.equal(response.status(), 200);
            const body = await response.json();
            assert.ok(body.kind === 'queue' && body.items[0]?.history?.version === 5);
            held++;
            await office.evaluate(() => {
              window.dispatchEvent(new Event('offline'));
              window.dispatchEvent(new Event('online'));
            });
            await route.fulfill({ response });
          }, { times: 1 });
          await button(office, 'Refresh history').click();
          await expect(office.getByRole('alert')).toContainText('Could not verify this request.');
          await expect(staffSteps).toHaveCount(0);
          assert.equal(held, 1);

          // Reconnection alone does not restore data. A new deliberate read
          // can reopen it, and a later loss also seals an already open view.
          await button(office, 'Refresh queue').click();
          await office.getByRole('textbox', { name: 'Request reference' }).fill(ref);
          await button(office, 'Find request').click();
          await expect(office.locator('[data-queue-item]')).toContainText(ref);
          const [fresh] = await Promise.all([
            office.waitForResponse(queuePath), button(office, 'View history').click(),
          ]);
          assert.equal(fresh.status(), 200);
          const reply = await fresh.json();
          assert.ok(reply.kind === 'queue' && reply.items.length === 1 &&
            reply.items[0].reference === ref && reply.items[0].history?.version === 5);
          await expect(staffSteps.locator('h3')).toHaveText(order.map(action => actions[action]));
          await office.evaluate(() => { window.dispatchEvent(new Event('offline')); });
          await expect(office.getByRole('alert')).toContainText('Could not verify this request.');
          await expect(staffSteps).toHaveCount(0);
          assert.equal(submissions, 1);
          assert.deepEqual(errors, []);
        } finally { await browser.close(); }
      } finally {
        server.closeAllConnections();
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    });
  });
