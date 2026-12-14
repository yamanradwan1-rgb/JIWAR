import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import type {
  OfficeCatalogV1, GuestCatalogV1, ServiceItemV1, ServiceDepartmentV1
} from '../../../packages/contracts/src/service-catalog.ts';
import { withGuestAccess, type GuestAccess } from '../../guest-access/index.ts';
import { withStaffGrant } from '../../staff/index.ts';
import type { PropertyScope } from '../../properties/index.ts';
import { shape, parseServiceEdit, parseService, departmentFor, toOffer } from '../application/catalog.ts';

type Edition = Readonly<{revision:number;item:ServiceItemV1}>;
type Current = Readonly<{
  timeZone:string;room:string;propertyRevision:number;
  currency:string;editions:Edition[];coverage:Record<ServiceDepartmentV1,number>;
}>;
type Raw = {
  room_label:string;property_revision:string|null;currency:string;timezone:string;
  editions:unknown;coverage:Current['coverage'];
};

function edition(raw:unknown):Edition {
  if(!shape(raw,['revision','item'])) throw Error('Missing service revision');
  const item=parseService(raw.item);
  const revision=Number(raw.revision);
  if(!item || !Number.isSafeInteger(revision) || revision<1) throw Error('Invalid stored service edition');
  return {revision,item};
}

async function list(client:PoolClient,scope:PropertyScope) {
  const {rows}=await client.query(`
    SELECT DISTINCT ON (service_id) revision,item FROM jiwar.service_editions
    WHERE org_id=$1 AND property_id=$2 ORDER BY service_id,revision DESC`,
    [scope.organizationId,scope.propertyId]);
  return rows.map(edition);
}

/** One editor at a time per property including the first publication. An
 * interrupted response must be reconciled by reading; no automatic writes. */
export async function officeCatalog(pool:Pool,handle:string,scope:PropertyScope,input:unknown):Promise<OfficeCatalogV1> {
  const read=shape(input,['kind']) && input.kind==='read';
  const edit=read?null:parseServiceEdit(input);
  if(!read && !edit) return {kind:'invalid'};
  const {organizationId,propertyId}=scope;
  const p={organizationId,propertyId,departmentId:'office'};
  try {
    const result=await withStaffGrant(pool,handle,p,{kind:'manage_property'},async client=>{
      if(edit) await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,6202))',
        [JSON.stringify([organizationId,propertyId])]);
      return list(client,p);
    },async (client,{actor,now},editions):Promise<OfficeCatalogV1>=>{
      if(!edit) return {kind:'configured',items:editions.map(e=>({...e,departmentId:departmentFor(e.item.serviceId)}))};
      const id=edit.item.serviceId;
      const current=editions.find(e=>e.item.serviceId===id)?.revision??0;
      if(current!==edit.expectedRevision) return {kind:'conflict',revision:current};
      const revision=current+1;
      await client.query(`
        INSERT INTO jiwar.service_editions
          (org_id,property_id,service_id,revision,item,actor_id,grant_revision,approved_at_ms)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [organizationId,propertyId,id,revision,edit.item,actor.subjectId,actor.revision,now]);
      return {kind:'published',revision};
    });
    return result.kind==='granted'?result.value:result;
  } catch(error) {
    return {kind:edit && error instanceof CommitUncertain?'unknown':'unavailable'};
  }
}

/** Call after admission, within that same scoped transaction. Retain locks
 * on the property page (005), current catalog and duty witnesses. */
export async function lockCatalog(client:PoolClient,access:GuestAccess):Promise<Current|null|undefined> {
  const {organizationId,propertyId}=access.scope;
  const key=JSON.stringify([organizationId,propertyId]);
  await client.query('SELECT pg_advisory_xact_lock_shared(hashtextextended($1,6201))',[key]);
  await client.query('SELECT pg_advisory_xact_lock_shared(hashtextextended($1,6202))',[key]);
  const {rows}=await client.query<Raw>(`
    SELECT v.*,p.timezone FROM jiwar.read_service_catalog() v
    JOIN jiwar.properties p ON p.org_id=$1 AND p.property_id=$2`,[organizationId,propertyId]);
  const row=rows[0];
  // 009 may see the stay expire during either publication wait. Let
  // withGuestAccess perform the final identity check before distinguishing
  // an unavailable row from a live stay with no published hotel profile.
  if(!row) return undefined;
  if(row.property_revision===null) return null;
  const propertyRevision=Number(row.property_revision);
  if(!Number.isSafeInteger(propertyRevision)||propertyRevision<1||!Array.isArray(row.editions)||
    !['JOD','USD','AED'].includes(row.currency)) throw Error('Invalid catalog publication');
  return {timeZone:row.timezone,room:row.room_label,propertyRevision,currency:row.currency,
    editions:row.editions.map(edition),coverage:row.coverage};
}

/** Informational revision, never proof of authorization. Re-evaluate prices,
 * coverage, stay and opening hours for the eventual submission. */
export function displayCatalog(current:Current,access:GuestAccess) {
  const {organizationId,propertyId,stayId,subjectId}=access.scope;
  const {room,timeZone,propertyRevision,currency}=current;
  const items=current.editions.flatMap(({item,revision})=>{
    const department=departmentFor(item.serviceId);
    const reviewRevision=createHash('sha256').update(JSON.stringify([
      'service-v1',organizationId,propertyId,stayId,subjectId,access.roomId,access.occupancy,
      room,timeZone,propertyRevision,item.serviceId,revision,department
    ])).digest('hex');
    const offer=toOffer(item,{now:access.now,reviewRevision,timeZone,currency,coverageUntil:current.coverage[department]});
    return offer?[offer]:[];
  });
  return {version:1,kind:'catalog',room,timeZone,propertyRevision,
    serverNow:access.now,expiresAt:access.validUntil,items} as const;
}

export async function guestCatalog(pool:Pool,handle:string,scope:PropertyScope,input:unknown):Promise<GuestCatalogV1> {
  if(!shape(input,['kind'])||input.kind!=='read') return {version:1,kind:'invalid'};
  try {
    const result=await withGuestAccess(pool,handle,scope,lockCatalog,async (_,access,current):Promise<GuestCatalogV1>=>
      current ? displayCatalog(current,access)
        : {version:1,kind:current===null?'not_configured':'unavailable'});
    return result.kind==='granted'?result.value:{version:1,kind:'signed_out'};
  } catch {return {version:1,kind:'unavailable'};}
}
