import { DatabaseError, type Pool, type PoolClient } from 'pg';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import type { SubmissionResultV1 } from '../../../packages/contracts/src/service-request.ts';
import type { PropertyScope } from '../../properties/index.ts';
import { withGuestAccess, type GuestAccess } from '../../guest-access/index.ts';
import { displayCatalog, lockCatalog } from '../../services/index.ts';
import { parseSubmission, submitServiceRequest } from '../application/submit.ts';
import type { SubmissionIntent } from '../domain/submission.ts';
import { previous, bindKey, insert } from './postgres.ts';

const invalid={kind:'denied',reason:'invalid'} as const;
const denied={kind:'denied',reason:'not_authorized'} as const;
const unavailable={kind:'denied',reason:'unavailable'} as const;
const conflict={kind:'conflict'} as const;

/** Acquire both uniqueness domains in one order, even before the draft
 * exists. A hash collision can serialize unrelated work, never alias it.
 * Use the original scoped keys for every lookup and every write. */
async function hold(client:PoolClient,access:GuestAccess,intent:SubmissionIntent) {
  const {organizationId,propertyId,stayId,subjectId}=access.scope;
  const property=[organizationId,propertyId];
  const draft=[...property,stayId,intent.draftId];
  const key=[...property,subjectId,'submit',intent.operationKey];
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,6203))',[JSON.stringify(draft)]);
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,6204))',[JSON.stringify(key)]);
  const prior=await previous(client,access.scope,intent);
  // A confirmed receipt is independent of later opening hours, staffing and
  // price edits. Admission is still rechecked before any reply or key bind.
  const catalog=prior.byKey||prior.byDraft ? null : await lockCatalog(client,access);
  return {prior,catalog};
}

export async function submitGuestService(
  runtime:Pool,handle:string,property:PropertyScope,input:unknown
):Promise<SubmissionResultV1> {
  const intent=parseSubmission(input);
  if(!intent) return invalid;
  try {
    const outcome=await withGuestAccess(runtime,handle,property,
      (client,access)=>hold(client,access,intent),
      async (client,access,{prior,catalog}):Promise<SubmissionResultV1>=>{
        const {scope,now,validFrom,validUntil}=access;
        const {organizationId,propertyId,stayId,subjectId}=scope;
        const page=catalog&&displayCatalog(catalog,access);
        const item=page?.items.find(i=>i.serviceId===intent.serviceId);
        // Evaluate the office-local wall clock after waiting, including both
        // repeated DST minutes. This point decision is valid only at "now".
        const offer=item&&item.status==='open'?{
          ...item,staffed:true,checkedOpenAt:now
        }:null;
        if(item?.noteRequired&&!intent.note?.trim()) return invalid;
        return submitServiceRequest({
          transact:async (_scope,_command,apply)=>apply({
            facts:{now,grant:{scope,validFrom,validUntil},offer,
              draft:{id:intent.draftId,revision:1},...prior},
            bindRetry:reference=>bindKey(client,scope,intent,reference),
            insert:async snapshot=>{
              if(!item||!page) throw Error('Missing checked service destination');
              await client.query(`
                INSERT INTO jiwar.service_drafts(org_id,property_id,stay_id,subject_id,draft_id)
                VALUES ($1,$2,$3,$4,$5)`,[organizationId,propertyId,stayId,subjectId,intent.draftId]);
              const reference=await insert(client,scope,intent,snapshot);
              await client.query(`
                INSERT INTO jiwar.service_destinations(org_id,property_id,reference,room_id,occupancy,
                  room_label,title_en,title_ar) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                [organizationId,propertyId,reference,access.roomId,access.occupancy,page.room,item.title.en,item.title.ar]);
              return reference;
            }
          })
        },scope,{version:1,...intent});
      });
    return outcome.kind==='granted'?outcome.value:denied;
  } catch(error) {
    if(error instanceof CommitUncertain) return {kind:'unknown'};
    if(error instanceof DatabaseError&&error.code==='23505'&&error.schema==='jiwar'&&
       ['service_keys_pkey','service_requests_draft_unique','service_drafts_pkey'].includes(error.constraint??''))
      return conflict;
    return unavailable;
  }
}
