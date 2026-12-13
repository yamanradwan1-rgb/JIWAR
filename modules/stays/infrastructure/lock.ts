import type { PoolClient } from 'pg';
import type { StayV1 } from '../../../packages/contracts/src/stays.ts';

export type Hotel = Readonly<{organizationId:string;propertyId:string}>;
export type LockedStay = StayV1 & Readonly<{
  roomId:string; occupancy:number; locator:string; locatorRevision:number;
}>;

/** Server transaction only. Occupancy first, location second. Recheck the DB instant after all waits. */
export async function lockStay(client:PoolClient, scope:Hotel, stayId:string):Promise<LockedStay|null> {
  const tenant=[scope.organizationId,scope.propertyId];
  const {rows:[stay]}=await client.query<{
    room_id:string; occupancy:number; revision:number; state:StayV1['state']; starts_at_ms:string; ends_at_ms:string;
  }>(`SELECT room_id,occupancy,revision,state,starts_at_ms,ends_at_ms FROM jiwar.stays
       WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 FOR SHARE`, [...tenant,stayId]);
  if(!stay) return null;
  const {rows:[room]}=await client.query<{locator:string; locator_revision:number}>(`
    SELECT locator,locator_revision FROM jiwar.rooms
    WHERE org_id=$1 AND property_id=$2 AND room_id=$3 FOR SHARE`,[...tenant,stay.room_id]);
  if(!room) return null;
  return Object.freeze({stayId,roomId:stay.room_id,revision:stay.revision,state:stay.state,occupancy:stay.occupancy,
    startsAt:Number(stay.starts_at_ms),endsAt:Number(stay.ends_at_ms),locator:room.locator,locatorRevision:room.locator_revision});
}
