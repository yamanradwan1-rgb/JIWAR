import { encode } from 'uqr';
import type { Pool } from 'pg';
import { reception } from '../../modules/stays/index.ts';
import type { PropertyScope } from '../../modules/properties/index.ts';
import type { RoomCardViewV1 } from '../../packages/contracts/src/room-card.ts';

/** A public location only. Always refresh the current reception authorization and locator
 * before preparing a card. Never include a hotel guest, device, stay, proof or operation id. */
export async function roomCode(runtime:Pool, scope:PropertyScope, handle:string,
  origin:string, data:Record<string,unknown>):Promise<RoomCardViewV1>{
  const {label,revision,locator}=data;
  if(Object.keys(data).length!==3 || !Number.isSafeInteger(revision) || Number(revision)<1 ||
    typeof locator!=='string'||locator.length!==36||typeof label!=='string') return {kind:'invalid'};
  const result=await reception(runtime,handle,scope,{kind:'read',label});
  if(result.kind!=='room'){
    switch(result.kind) {
      case 'invalid': case 'denied': case 'missing': case 'signed_out': case 'step_up':
        return {kind:result.kind};
      default: return {kind:'unavailable'};
    }
  }
  if(result.room.locator!==locator || result.room.revision!==revision) return {kind:'conflict'};
  // The configured TLS origin was checked when composing the office API.
  const href=origin+'/guest/room/'+result.room.locator;
  const {data:matrix}=encode(href,{ecc:'Q',border:4});
  return {kind:'card',href,rows:matrix.map(row=>row.map(value=>value?'1':'0').join(''))};
}
