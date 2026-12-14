import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { issueGuestProof } from '../../modules/guest-access/index.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog } from '../../modules/services/index.ts';
import { staff } from '../integration/office-lab.ts';

/** Disposable synthetic hotel shared by the manual and push journey checks. */
export async function seedTowels({admin, runtime, issuer, projector}:{
  admin:Pool;runtime:Pool;issuer:Pool;projector:Pool;
}) {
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
  return {property,desk,dispatcher,carrier,proof,rooms,rows,publish,handle};
}
