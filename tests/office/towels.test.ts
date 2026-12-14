import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { test } from 'node:test';
import { chromium, expect, type Page } from '@playwright/test';
import type { Pool } from 'pg';
import type { SubmitServiceRequestV1 } from '../../packages/contracts/src/service-request.ts';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { issueGuestProof } from '../../modules/guest-access/index.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog } from '../../modules/services/index.ts';
import { withDatabase } from '../integration/database.ts';
import { certificate, staff } from '../integration/office-lab.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// This lab-only observer has a separate connection from every app pool.
// Do not return raw guest data, device tokens, or operation keys in failures.
async function observe(admin: Pool, command: SubmitServiceRequestV1, reference: string,
  stay: string, note: string, completed: boolean) {
  const observer = await admin.connect();
  try {
    await observer.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const mode = await observer.query(`
      SELECT current_setting('transaction_read_only') AS ro,
             current_setting('transaction_isolation') AS isolation`);
    assert.deepEqual(mode.rows, [{ ro: 'on', isolation: 'repeatable read' }]);
    const result = await observer.query(`
      SELECT count(*)::int AS matched
      FROM jiwar.service_requests r
      JOIN jiwar.service_keys k USING (org_id,property_id,stay_id,subject_id,reference)
      JOIN jiwar.service_history h USING (org_id,property_id,stay_id,subject_id,reference)
      JOIN jiwar.service_outbox x USING (org_id,property_id,stay_id,subject_id,event_id)
      JOIN jiwar.service_destinations d USING (org_id,property_id,reference)
      JOIN jiwar.guest_handovers g ON g.org_id=r.org_id AND g.property_id=r.property_id
        AND g.stay_id::text=r.stay_id AND g.guest_id::text=r.subject_id AND g.activated_at_ms IS NOT NULL
        AND g.room_id=d.room_id AND g.occupancy=d.occupancy
      WHERE r.org_id='sea' AND r.property_id='resort' AND r.stay_id=$1 AND r.reference=$2
        AND r.service_id='towels' AND r.quantity=2 AND r.note=$3 AND r.review_revision=$4
        AND r.department_id='housekeeping' AND r.draft_id=$5 AND r.draft_revision=1
        AND r.original_key=$6 AND k.operation='submit' AND k.operation_key=r.original_key
        AND r.total_minor=0 AND r.currency='JOD' AND d.room_label='101' AND d.occupancy=1
        AND h.actor_kind='guest' AND h.state='new' AND h.version=1 AND h.department_id=r.department_id
        AND h.created_at_ms=r.created_at_ms AND x.ready_at_ms=h.created_at_ms`,
    [stay, reference, note, command.reviewRevision, command.draftId, command.operationKey]);
    assert.deepEqual(result.rows, [{ matched: 1 }]);
    const effects = await observer.query(`
      SELECT e.version::int, e.created_at_ms >= lag(e.created_at_ms,1,r.created_at_ms)
        OVER (ORDER BY e.version) AS ordered
      FROM jiwar.service_requests r
      JOIN jiwar.service_task_events e USING (org_id,property_id,reference,department_id)
      JOIN jiwar.service_task_outbox o ON o.org_id=e.org_id AND o.property_id=e.property_id
        AND o.event_id=e.event_id AND o.ready_at_ms=e.created_at_ms
      WHERE r.org_id='sea' AND r.property_id='resort' AND r.reference=$1
      ORDER BY e.version`, [reference]);
    assert.deepEqual(effects.rows, (completed ? [2, 3, 4, 5] : []).map(version => ({ version, ordered: true })));
  } finally {
    try { await observer.query('ROLLBACK'); } finally { observer.release(true); }
  }
}

for (const guestAr of [false, true]) for (const staffAr of [false, true]) {
  const g = (en: string, ar: string) => guestAr ? ar : en;
  const s = (en: string, ar: string) => staffAr ? ar : en;
  const states = ['Received', 'Accepted', 'In progress', 'Completed'];
  const statesAr = ['استُلم الطلب', 'قُبل الطلب', 'قيد التنفيذ', 'اكتمل التنفيذ'];
  const timeline = guestAr ? statesAr : states;
  const pair = g('EN', 'AR') + '/' + s('EN', 'AR');

  test('two towels ' + pair + ': recover one receipt, dispatch, fulfil and inspect the guest timeline after restart', async () => {
    await withDatabase(async ({ admin, runtime, issuer, projector, restart }) => {
      const property = { organizationId: 'sea', propertyId: 'resort' };
      await admin.query("INSERT INTO jiwar.organizations VALUES ('sea'); INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman')");
      const desk = await staff(admin, issuer);
      const dispatcher = await staff(admin, issuer);
      const carrier = await staff(admin, issuer);
      const handle = desk.cookie.split('=')[1];
      assert.ok(handle);
      // The two operational identities have no property editing access.
      await admin.query("UPDATE jiwar.staff_grants SET active=false,revision=revision+1 WHERE department_id='office' AND subject_id<>$1", [desk.id]);
      await admin.query(`
        INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
          valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays,can_assign,can_accept,can_fulfill)
        VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true,false,false,false),
               ('sea','resort','housekeeping',$2,1,true,0,9999999999999,0,9999999999999,false,true,true,false),
               ('sea','resort','housekeeping',$3,1,true,0,9999999999999,0,9999999999999,false,false,false,true)`,
      [desk.id, dispatcher.id, carrier.id]);

      const published = await changeProperty(runtime, handle, property, { kind: 'publish', expectedRevision: 0, profile: {
        title: { ar: 'منتجع البحر', en: 'Sea hotel' }, help: { ar: 'تواصل مع الاستقبال', en: 'Call the front desk' },
        policy: { ar: 'استفسر عن وقت المغادرة', en: 'Ask about checkout' },
        defaultLocale: 'ar', currency: 'JOD', color: '#114C4D', extension: '01', opens: 0, closes: 1440
      } });
      assert.ok(published.kind === 'granted' && published.value.kind === 'published');
      const refresh = await nextPropertyRefresh(projector, property);
      assert.ok(refresh);
      assert.equal(await projectProperty(projector, property, refresh), 'applied');
      const item = {
        serviceId: 'towels', title: { ar: 'مناشف إضافية', en: 'Extra towels' },
        description: { ar: 'مناشف للغرفة', en: 'Fresh towels for the room' }, opens: 0, closes: 1440,
        availability: 'listed', unitPriceMinor: 0, currency: 'JOD', maxQuantity: 4
      };
      const publish = async (expectedRevision: number, opens = 0, closes = 1440) => {
        const catalog = await officeCatalog(runtime, handle, property,
          { kind: 'publish', expectedRevision, item: { ...item, opens, closes } });
        assert.equal(catalog.kind, 'published');
      };
      await publish(0);
      const { rows: rooms } = await admin.query("INSERT INTO jiwar.rooms(org_id,property_id,label) VALUES ('sea','resort','101') RETURNING locator");
      const { rows } = await admin.query(`
        INSERT INTO jiwar.stays(org_id,property_id,room_id,revision,occupancy,state,starts_at_ms,ends_at_ms)
        SELECT org_id,property_id,room_id,1,1,'active',$1,$2 FROM jiwar.rooms RETURNING stay_id`,
      [Date.now() - 10000, Date.now() + 3600000]);
      // Synthetic local decision. Neither the room sign nor a client-side flag authorizes access.
      const attemptId = randomUUID();
      const proof = await issueGuestProof(runtime, handle, property,
        { stayId: rows[0].stay_id, expectedRevision: 1, attemptId },
        value => value.actorId === desk.id && value.attemptId === attemptId &&
          value.stayId === rows[0].stay_id && value.expectedRevision === 1);
      assert.ok(proof.kind === 'issued');
      const server = createServer(await certificate());
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const origin = 'https://127.0.0.1:' + address.port;
        const compose = () => createOfficePage({ origin, runtime, property, serviceDepartment: 'housekeeping',
          handover: { issuer, verify: () => false } });
        let serve = await compose();
        server.on('request', (req, res) => serve(req, res));
        const executablePath = process.env.JIWAR_CHROMIUM;
        const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true,
          args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'] });
        try {
          const errors: string[] = [];
          const sends: string[] = [];
          const submitted: SubmitServiceRequestV1[] = [];
          const completions: string[] = [];
          let expectedOffline = false;
          let failedReads = 0;
          async function open(operator?: typeof dispatcher) {
            const ar = operator ? staffAr : guestAr;
            const colorScheme = (operator ? guestAr : staffAr) ? 'dark' : 'light';
            const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block',
              viewport: operator ? { width: 1366, height: 768 } : { width: 390, height: 844 },
              locale: ar ? 'ar-JO' : 'en-GB', hasTouch: !operator, colorScheme });
            await ctx.route('**/*', async route => {
              const request = route.request();
              const url = new URL(request.url());
              if (url.origin !== origin || url.search) { errors.push('unexpected request'); return route.abort(); }
              const guestOrder = url.pathname === '/api/v1/guest/requests';
              const completed = url.pathname === '/api/v1/staff/tasks' && request.postDataJSON().type === 'complete';
              if (guestOrder || completed) {
                if (guestOrder) submitted.push(request.postDataJSON());
                const attempts = guestOrder ? sends : completions;
                attempts.push(createHash('sha256').update(request.postDataBuffer() ?? '').digest('hex'));
                if (attempts.length === 1) {
                  // The real server commits. The browser never receives the first receipt.
                  const upstream = await route.fetch({ maxRetries: 0, maxRedirects: 0 });
                  if (upstream.status() !== 200) errors.push('submission transport');
                  await upstream.dispose();
                  return route.fulfill({ status: 200, contentType: 'application/json', body: '' });
                }
              }
              return route.continue();
            });
            if (operator) {
              const [name, value] = operator.cookie.split('=');
              assert.ok(name && value);
              await ctx.addCookies([{ name, value, url: origin + '/', httpOnly: true, secure: true, sameSite: 'Strict' }]);
            }
            const page = await ctx.newPage();
            page.on('pageerror', () => errors.push('page error'));
            page.on('requestfailed', req => {
              if (expectedOffline && req.url() === origin + '/api/v1/staff/queue' &&
                  req.failure()?.errorText === 'net::ERR_INTERNET_DISCONNECTED') failedReads++;
              else errors.push('unexpected failed request');
            });
            page.on('console', msg => {
              if (msg.type() !== 'error') return;
              if (expectedOffline && msg.location().url === origin + '/api/v1/staff/queue'
                && msg.text().includes('net::ERR_INTERNET_DISCONNECTED')) return;
              errors.push('console error');
            });
            page.setDefaultTimeout(8000);
            await page.goto(origin + (operator ? '/' : '/guest/room/' + rooms[0].locator));
            await expect(page.locator('html')).toHaveAttribute('dir', ar ? 'rtl' : 'ltr');
            await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
            return page;
          }
          const guest = await open();
          const entry = guest.locator('#guest-code');
          await expect(entry).toBeVisible();
          // No proof values in assertions, snapshots or logs.
          assert.ok(await entry.evaluate((el, code) => {
            if (!(el instanceof HTMLInputElement)) return false;
            el.value = code;
            return true;
          }, proof.proof).catch(() => false));
          await button(guest, g('Continue', 'متابعة')).click();
          await button(guest, g('Confirm access', 'تأكيد الدخول')).click();
          await expect(guest.locator('#hotel-title')).toHaveText(g('Sea hotel', 'منتجع البحر'));
          await button(guest, g('Browse services', 'تصفّح الخدمات')).click();
          const choose = button(guest, g('Choose Extra towels', 'اختيار مناشف إضافية'));
          const refreshList = button(guest, g('Refresh list', 'تحديث القائمة'));
          const offer = guest.locator('.jgs-offer');
          await expect(choose).toBeVisible();
          await expect(offer).toContainText(g('Housekeeping', 'التدبير الفندقي'));
          await expect(offer).toContainText(g('24 hours', 'على مدار الساعة'));
          await expect(offer).toContainText(g('Complimentary', 'مجاني'));
          // Move today's service window away from the actual hotel clock,
          // not the browser's locale or time zone, then re-read the live menu.
          const hour = await admin.query(`
            SELECT extract(hour FROM clock_timestamp() AT TIME ZONE 'Asia/Amman')::int AS h`);
          const later = ((hour.rows[0].h + 12) % 24) * 60;
          await publish(1, later, later + 60);
          await refreshList.click();
          await expect(offer).toContainText(g('Outside service hours', 'خارج ساعات الخدمة'));
          await expect(choose).toHaveCount(0);
          assert.equal(sends.length, 0);
          await publish(2);
          await refreshList.click();
          await choose.click();
          await guest.getByRole('combobox', { name: g('Quantity', 'الكمية') }).selectOption('2');
          const note = 'منشفتان، من فضلك / please knock';
          await guest.getByRole('textbox', { name: g('Note for the team', 'ملاحظة للفريق') }).fill('Please leave by the door.');
          await button(guest, g('Review request', 'مراجعة الطلب')).click();
          await button(guest, g('Edit request', 'تعديل الطلب')).click();
          await guest.getByRole('textbox', { name: g('Note for the team', 'ملاحظة للفريق') }).fill(note);
          await button(guest, g('Review request', 'مراجعة الطلب')).click();
          await expect(button(guest, g('Confirm request', 'تأكيد الطلب'))).toBeVisible();
          await expect(guest.getByText(note, { exact: true })).toBeVisible();
          const amount = await guest.evaluate(ar => (2).toLocaleString(ar ? 'ar-JO' : 'en-GB'), guestAr);
          await expect(guest.getByText(g('Quantity', 'الكمية') + ': ' + amount, { exact: true })).toBeVisible();
          assert.equal(sends.length, 0);
          await button(guest, g('Confirm request', 'تأكيد الطلب')).click();
          await expect(button(guest, g('Retry same request', 'إعادة إرسال الطلب نفسه'))).toBeVisible();
          assert.equal(sends.length, 1);
          const early = await admin.query('SELECT reference FROM jiwar.service_requests');
          assert.equal(early.rowCount, 1);
          const reference = String(early.rows[0].reference);
          ({ admin, runtime, issuer } = await restart());
          serve = await compose();
          await button(guest, g('Recent requests', 'الطلبات الأخيرة')).click();
          await expect(guest.locator('[data-activity-item]')).toHaveCount(1);
          await button(guest, g('View progress', 'متابعة الطلب')).click();
          const history = guest.locator('[data-activity-history] li strong');
          await expect(history).toHaveText(timeline.slice(0, 1));
          await button(guest, g('Retry same request', 'إعادة إرسال الطلب نفسه')).click();
          await expect(guest.locator('[data-request-reference]')).toHaveText(reference);
          assert.equal(sends.length, 2);
          assert.equal(sends[0], sends[1]);
          const command = submitted[0];
          assert.ok(command && command.quantity === 2 && command.note === note && command.draftRevision === 1);
          await observe(admin, command, reference, rows[0].stay_id, note, false);
          await expect(history).toHaveText(timeline.slice(0, 1));
          const work = await open(dispatcher);
          await expect(button(work, s('Service queue', 'طلبات الخدمات'))).toBeVisible();
          const showQueue = async (page: Page) => button(page, s('Service queue', 'طلبات الخدمات')).click();
          await showQueue(work);
          const row = work.locator('[data-queue-item]');
          await expect(row).toHaveCount(1);
          await expect(row).toContainText(reference);
          await expect(row).toContainText(note);
          await expect(row).toContainText('101');
          assert.ok(await work.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          const unrelated = await open(desk);
          const forbidden = async () => {
            const [reply] = await Promise.all([
              unrelated.waitForResponse(r => r.request().method() === 'POST' && r.url() === origin + '/api/v1/staff/queue'),
              showQueue(unrelated)
            ]);
            assert.equal(reply.status(), 200);
            const body: unknown = await reply.json();
            assert.ok(body && typeof body === 'object' && 'kind' in body && body.kind === 'denied'
              && Object.keys(body).length === 1);
          };
          await forbidden();
          await expect(unrelated.getByRole('alert')).toContainText(s('outside your current duties', 'خارج مهامك الحالية'));
          await expect(unrelated.locator('[data-queue-item]')).toHaveCount(0);
          const delivery = await open(carrier);
          await showQueue(delivery);
          await expect(button(delivery, s('Refresh queue', 'تحديث قائمة الطلبات'))).toBeVisible();
          const assigned = delivery.locator('[data-queue-item]');
          await expect(assigned).toHaveCount(0);
          await button(work, s('Assign', 'إسناد')).click();
          await work.getByRole('combobox', { name: s('Staff reference', 'مرجع الموظف') }).selectOption(carrier.id);
          await button(work, s('Confirm assignment', 'تأكيد الإسناد')).click();
          await expect(row).toContainText(s('Assigned to staff reference', 'مُسند إلى مرجع الموظف'));
          const refreshProgress = async () => {
            const [reply] = await Promise.all([
              guest.waitForResponse(r => r.request().method() === 'POST' && r.url() === origin + '/api/v1/guest/activity'),
              button(guest, g('Refresh progress', 'تحديث حالة الطلب')).click()
            ]);
            assert.equal(reply.status(), 200);
            const body: unknown = await reply.json();
            assert.ok(body && typeof body === 'object' && 'kind' in body && body.kind === 'activity');
          };
          await refreshProgress();
          await expect(history).toHaveText(timeline.slice(0, 1));
          expectedOffline = true;
          await delivery.context().setOffline(true);
          await button(delivery, s('Refresh queue', 'تحديث قائمة الطلبات')).click();
          await expect(delivery.getByRole('alert')).toContainText(s('Could not verify this request.', 'تعذّر التحقّق من الطلب.'));
          assert.equal(failedReads, 1);
          await expect(assigned).toHaveCount(0);
          await button(work, s('Accept request', 'قبول الطلب')).click();
          await button(work, s('Confirm acceptance', 'تأكيد القبول')).click();
          await expect(row).toContainText(s('Accepted', 'قُبل الطلب'));
          await delivery.context().setOffline(false);
          expectedOffline = false;
          await button(delivery, s('Refresh queue', 'تحديث قائمة الطلبات')).click();
          await expect(assigned).toContainText(s('Assigned to you', 'مُسند إليك'));
          await expect(assigned).toContainText(s('Accepted', 'قُبل الطلب'));
          await button(delivery, s('Start work', 'بدء التنفيذ')).click();
          await button(delivery, s('Confirm start', 'تأكيد البدء')).click();
          await expect(assigned).toContainText(s('In progress', 'قيد التنفيذ'));
          await refreshProgress();
          await expect(history).toHaveText(timeline.slice(0, 3));
          await button(delivery, s('Complete request', 'إنهاء الطلب')).click();
          await expect(button(delivery, s('Confirm completion', 'تأكيد الإنهاء'))).toBeDisabled();
          await delivery.getByRole('checkbox', { name: s('I confirmed delivery', 'تأكّدت من التسليم') }).check();
          await button(delivery, s('Confirm completion', 'تأكيد الإنهاء')).click();
          await expect(button(delivery, s('Retry same action', 'إعادة إرسال الإجراء نفسه'))).toBeVisible();
          assert.equal(completions.length, 1);
          ({ admin, runtime, issuer } = await restart());
          serve = await compose();
          await button(delivery, s('Retry same action', 'إعادة إرسال الإجراء نفسه')).click();
          await expect(assigned).toContainText(s('Completed', 'اكتمل التنفيذ'));
          assert.equal(completions.length, 2);
          assert.equal(completions[0], completions[1]);
          await observe(admin, command, reference, rows[0].stay_id, note, true);
          await button(delivery, s('Refresh queue', 'تحديث قائمة الطلبات')).click();
          await expect(delivery.getByText(s('No matching requests for your current duties.',
            'لا توجد طلبات مطابقة ضمن مهامك الحالية.'), { exact: true })).toBeVisible();
          await expect(assigned).toHaveCount(0);
          await unrelated.reload();
          await expect(button(unrelated, s('Service queue', 'طلبات الخدمات'))).toBeVisible();
          await forbidden();
          await refreshProgress();
          await expect(history).toHaveText(timeline);
          await expect(guest.locator('[data-activity-history] [aria-current=step]')).toHaveCount(1);
          await button(guest, guestAr ? 'EN' : 'العربية').click();
          await expect(history).toHaveText(guestAr ? states : statesAr);
          await expect(guest.locator('html')).toHaveAttribute('dir', guestAr ? 'ltr' : 'rtl');
          // Direction and translated text commit before the replacement SVG loads.
          // Verify the actual themed mark before navigating away from this document.
          const verifyMark = async (ar: boolean) => {
            const image = guest.locator('.jsb > header > img');
            const asset = '/brand/compact-' + (ar ? 'ar' : 'en') + '-' + (staffAr ? 'reversed' : 'primary') + '.svg';
            await expect(image).toHaveAttribute('src', asset);
            assert.ok(await image.evaluate(async node => {
              if (!(node instanceof HTMLImageElement)) return false;
              await node.decode();
              return node.complete && node.naturalWidth > 0 && node.naturalHeight > 0;
            }));
          };
          await verifyMark(!guestAr);
          await guest.reload();
          await button(guest, g('Recent requests', 'الطلبات الأخيرة')).click();
          await expect(guest.locator('[data-activity-item]')).toHaveCount(1);
          await button(guest, g('View progress', 'متابعة الطلب')).click();
          await expect(history).toHaveText(timeline);
          await verifyMark(guestAr);
          assert.ok(await guest.evaluate(() => !document.cookie && !localStorage.length && !sessionStorage.length
            && !location.search && !location.hash && document.documentElement.scrollWidth <= innerWidth));
          const counts = await admin.query(`
            SELECT (SELECT count(*)::int FROM jiwar.service_requests) AS requests,
                (SELECT count(*)::int FROM jiwar.service_keys) AS bindings,
                (SELECT count(*)::int FROM jiwar.service_history) AS initial,
                (SELECT count(*)::int FROM jiwar.service_outbox) AS pending,
                (SELECT count(*)::int FROM jiwar.service_task_events) AS steps,
                (SELECT count(*)::int FROM jiwar.service_task_outbox) AS notices`);
          assert.deepEqual(counts.rows, [{ requests: 1, bindings: 1, initial: 1, pending: 1, steps: 4, notices: 4 }]);
          const events = await admin.query(`
            SELECT version::int,command,state,actor_id=$2 AS dispatcher,actor_id=$3 AS carrier
            FROM jiwar.service_task_events WHERE reference=$1 ORDER BY version`, [reference, dispatcher.id, carrier.id]);
          assert.deepEqual(events.rows, [
            { version: 2, command: 'assign', state: 'new', dispatcher: true, carrier: false },
            { version: 3, command: 'accept', state: 'accepted', dispatcher: true, carrier: false },
            { version: 4, command: 'start', state: 'in_progress', dispatcher: false, carrier: true },
            { version: 5, command: 'complete', state: 'completed', dispatcher: false, carrier: true },
          ]);
          assert.equal(sends.length, 2);
          assert.equal(failedReads, 1);
          assert.deepEqual(errors, []);
        } finally { await browser.close(); }
      } finally {
        server.closeAllConnections();
        await new Promise<void>(resolve => server.close(() => resolve()));
      }
    });
  });
}
