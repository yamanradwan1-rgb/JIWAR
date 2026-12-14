import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { reception } from '../../modules/stays/index.ts';
import { issueGuestProof } from '../../modules/guest-access/index.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog } from '../../modules/services/index.ts';
import { staff } from '../integration/office-lab.ts';

/** Disposable synthetic hotel shared by the manual and push journey checks. */
export async function seedTowels({admin, runtime, issuer, projector}:{
  admin:Pool;runtime:Pool;issuer:Pool;projector:Pool;
}, organizationId: 'sea' | 'river' = 'sea') {
  const property = { organizationId, propertyId: 'resort' };
  const scope = [organizationId, property.propertyId];
  await admin.query('INSERT INTO jiwar.organizations VALUES ($1)', [organizationId]);
  await admin.query("INSERT INTO jiwar.properties VALUES ($1,$2,'Asia/Amman')", scope);
  const desk = await staff(admin, issuer, true, organizationId);
  const dispatcher = await staff(admin, issuer, true, organizationId);
  const carrier = await staff(admin, issuer, true, organizationId);
  const handle = desk.cookie.split('=')[1];
  assert.ok(handle);
  // Seeding one hotel must not alter a peer's operator grants.
  const revoked = await admin.query(`
    UPDATE jiwar.staff_grants SET active=false, revision=revision+1
      WHERE org_id=$1 AND property_id=$2 AND department_id='office' AND subject_id IN ($3,$4)`,
  [...scope, dispatcher.id, carrier.id]);
  assert.equal(revoked.rowCount, 2);
  await admin.query(`
    INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays,can_assign,can_accept,can_fulfill)
    VALUES ($1,$2,'reception',$3,1,true,0,9999999999999,0,9999999999999,true,false,false,false),
           ($1,$2,'housekeeping',$4,1,true,0,9999999999999,0,9999999999999,false,true,true,false),
           ($1,$2,'housekeeping',$5,1,true,0,9999999999999,0,9999999999999,false,false,false,true)`,
  [...scope, desk.id, dispatcher.id, carrier.id]);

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
  // Use the real arrival path: close/transfer require an open visit and
  // a fresh room version, not just an apparently active row in stays.
  const front = (command: unknown) => reception(runtime, handle, property, command);
  const read = async () => {
    const view = await front({ kind: 'read', label: '101' });
    assert.ok(view.kind === 'room');
    return view.room;
  };
  assert.equal((await front({ kind: 'register', label: '101', operationId: randomUUID() })).kind, 'changed');
  const vacant = await read();
  assert.equal(vacant.stay, null);
  assert.equal((await front({ kind: 'arrive', operationId: randomUUID(), roomId: vacant.roomId,
    expectedRevision: vacant.revision, startsAt: null, endsAt: Date.now() + 3600000 })).kind, 'changed');
  const occupied = await read();
  const stay = occupied.stay;
  assert.ok(stay?.state === 'active');
  const rooms = [{ locator: occupied.locator }] as const;
  const rows = [{ stay_id: stay.stayId }] as const;
  // Synthetic local decision. Neither the room sign nor a client-side flag authorizes access.
  const attemptId = randomUUID();
  const proof = await issueGuestProof(runtime, handle, property,
    { stayId: stay.stayId, expectedRevision: stay.revision, attemptId },
    value => value.actorId === desk.id && value.attemptId === attemptId &&
      value.organizationId === organizationId && value.propertyId === property.propertyId &&
      value.stayId === stay.stayId && value.expectedRevision === stay.revision);
  assert.ok(proof.kind === 'issued');
  return {property,desk,dispatcher,carrier,proof,rooms,rows,publish,handle};
}
