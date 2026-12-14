import type { Pool, PoolClient } from 'pg';
import type { NoticeReadV1 } from '../../../packages/contracts/src/notifications.ts';
import { withProjectionScope, CommitUncertain } from '../../../packages/database/src/scope.ts';
import { withStaffGrant, type PropertyDepartment } from '../../staff/index.ts';
import { withGuestAccess } from '../../guest-access/index.ts';

type Property = Pick<PropertyDepartment, 'organizationId' | 'propertyId'>;
type Projection =
  | Readonly<{ kind:'processed'; materialized:number; suppressed:number }>
  | Readonly<{ kind:'unknown'|'unavailable'|'idle' }>;
const unavailable = {kind:'unavailable'} as const;

/** Dedicated, server-selected projector. One source transaction is its
 * own claim/receipt; a transport failure never authorizes re-emission. */
export async function processServiceNotice(projector:Pool, property:Property): Promise<Projection> {
  try {
    return await withProjectionScope(projector,property,async(client):Promise<Projection>=>{
      const {rows}=await client.query<{materialized:number;suppressed:number}>(
        'SELECT materialized,suppressed FROM jiwar.project_service_notice()');
      return rows[0]?{kind:'processed',...rows[0]}:{kind:'idle'};
    });
  } catch(error) { return error instanceof CommitUncertain ? {kind:'unknown'} : unavailable; }
}

function parseCursor(raw:unknown) {
  if(!raw || typeof raw!=='object' || Object.getPrototypeOf(raw)!==Object.prototype) return false;
  const fields=Reflect.ownKeys(raw);
  if(!fields.length) return null;
  if(fields.length!==1 || fields[0]!=='cursor' || !('cursor' in raw)) return false;
  const value=raw.cursor;
  return typeof value==='string' && value.length===36 &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value) ? value : false;
}

// The advisory cursor confers no permission. The caller holds the scope
// and checks its lifetime again *after* this query may have waited.
async function read(client:PoolClient, prior:string|null):Promise<NoticeReadV1>{
  const {rows}=await client.query<{kind:'snapshot'|'invalidate'|'current';cursor:string}>(
    'SELECT kind,cursor FROM jiwar.read_service_notices($1)',[prior]);
  return rows[0]??{kind:'denied'};
}

export async function readGuestNotices(
  runtime:Pool,handle:string,property:Property,raw:unknown
):Promise<NoticeReadV1> {
  const prior=parseCursor(raw);
  if(prior===false)return {kind:'invalid'};
  try{
    const result=await withGuestAccess(runtime,handle,property,client=>read(client,prior),async(_,__,row)=>row);
    return result.kind==='granted'?result.value:{kind:'signed_out'};
  } catch { return unavailable; }
}

export async function readStaffNotices(
  runtime:Pool,handle:string,department:PropertyDepartment,raw:unknown
):Promise<NoticeReadV1> {
  const prior=parseCursor(raw);
  if(prior===false)return {kind:'invalid'};
  try{
    const result=await withStaffGrant(runtime,handle,department,{kind:'queue'},
      client=>read(client,prior),async(_,__,row)=>row);
    if(result.kind==='granted') return result.value;
    return result.kind==='signed_out'?{kind:'signed_out'}:{kind:'denied'};
  } catch { return unavailable; }
}
