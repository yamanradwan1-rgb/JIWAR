import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import type { Pool } from 'pg';
import { withProjectionScope } from '../../../packages/database/src/scope.ts';

type Property = Readonly<{ organizationId:string; propertyId:string }>;
type Matches = { kind:'ready'; changed:string[] } | { kind:'unavailable' };
const unavailable = {kind:'unavailable'} as const;

/** Server use only, after the protected read established this exact cursor. */
export function noticeBucket(cursor:string):string {
  if(typeof cursor!=='string' || cursor.length!==36 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(cursor)){
    throw new TypeError('Invalid service cursor');
  }
  return createHash('sha256').update('jiwar:service-wake:v1:'+cursor).digest('hex');
}

/** Non-consuming lookup for one server-selected property. An empty batch
 * is an idle pruning tick. A match is only a reason to recheck authority. */
export async function changedNoticeBuckets(
  projector:Pool, property:Property, buckets:readonly string[]
):Promise<Matches> {
  try {
    if(!Array.isArray(buckets) || buckets.length>256) return unavailable;
    const keys=[...new Set<string>(buckets)];
    if(keys.some(key=>typeof key!=='string' || key.length!==64 || !/^[a-f0-9]+$/.test(key))) return unavailable;
    const bytes=keys.map(key=>Buffer.from(key,'hex'));
    const matches=await withProjectionScope(projector,property,async client=>{
      const {rows}=await client.query<{matched:string}>(
        "SELECT encode(bucket,'hex') AS matched FROM jiwar.changed_notice_buckets($1::bytea[]) AS bucket",[bytes]);
      return new Set(rows.map(row=>row.matched));
    });
    return {kind:'ready',changed:keys.filter(key=>matches.has(key))};
  } catch { return unavailable; }
}
