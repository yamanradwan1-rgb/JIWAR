import type { Pool } from 'pg';
import type { GuestHomeV1 } from '../../../packages/contracts/src/guest-home.ts';
import { withGuestAccess } from '../../guest-access/index.ts';
import { inPropertyHours as deskOpen, readProfile, type PropertyScope } from '../../properties/index.ts';
import { parseHomeQuery } from '../domain/display.ts';

type Row={label:string;locator:string;revision:string|null;profile:unknown;timezone:string};
const signedOut={version:1,kind:'signed_out'} as const;
const unavailable={version:1,kind:'unavailable'} as const;

/** 009 is a narrow read port. Do not bypass the surrounding recheck after
 * waiting for the profile: a once-valid stay may have expired in the meantime. */
export async function guestHome(pool:Pool,handle:string,property:PropertyScope,input:unknown):Promise<GuestHomeV1> {
  const query=parseHomeQuery(input);
  if(!query) return {version:1,kind:'invalid'};
  try {
    const result=await withGuestAccess(pool,handle,property,async(client,{scope})=>{
      const {rows}=await client.query<Row>(
        'SELECT v.*,p.timezone FROM jiwar.read_guest_home() v JOIN jiwar.properties p ON p.org_id=$1 AND p.property_id=$2',
        [scope.organizationId,scope.propertyId]);
      return rows.length===1?rows[0]:undefined;
    },async(_,access,row):Promise<GuestHomeV1>=>{
      if(!row) return unavailable;
      if(query.locator && query.locator!==row.locator) return {version:1,kind:'different_room'};
      if(row.revision===null) return {version:1,kind:'not_configured'};
      const profile=readProfile(row.profile),revision=Number(row.revision);
      if(!profile || !Number.isSafeInteger(revision) || revision<=0) return unavailable;
      const officeOpen=deskOpen(row.timezone,access.now,profile.opens,profile.closes);
      if(officeOpen===null) return unavailable;
      return {version:1,kind:'home',profile,revision,room:row.label,timeZone:row.timezone,
        serverNow:access.now,expiresAt:access.validUntil,officeOpen};
    });
    return result.kind==='granted'?result.value:signedOut;
  } catch { return unavailable; }
}
