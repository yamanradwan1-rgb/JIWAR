import type { Pool } from 'pg';
import { changedNoticeBuckets, noticeBucket, processServiceNotice } from '../../modules/notifications/index.ts';
import { startNoticeRelay } from './notice-relay.ts';

/** The caller owns one closeable consumer per configured property.
 * No bearer, room, person or business identifier is exposed on its channel. */
export function startServiceUpdates(projector:Pool,
  property:Readonly<{organizationId:string;propertyId:string}>,
  onFault:(kind:'retry'|'paused')=>void){
  const scope={organizationId:property.organizationId,propertyId:property.propertyId};
  return startNoticeRelay(scope,{
    bucket:noticeBucket,
    project:()=>processServiceNotice(projector,scope),
    changed:keys=>changedNoticeBuckets(projector,scope,keys)
  },onFault);
}
