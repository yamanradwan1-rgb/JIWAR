import { createHash } from 'node:crypto';
import { DatabaseError, type Pool, type PoolClient } from 'pg';
import { CommitUncertain, withGuestScope } from '../../../packages/database/src/scope.ts';
import type { ServiceRequestStore } from '../application/submit.ts';
import { currentGrant } from '../domain/submission.ts';
import type {
  AuthorizedSubmissionFacts, GuestScope, RecordedSubmission, SubmissionIntent, SubmissionSnapshot
} from '../domain/submission.ts';

type CurrentFacts = Pick<AuthorizedSubmissionFacts, 'grant' | 'offer' | 'now'>;

/**
 * Resolve current authorization, occupancy and the reviewed offer from the
 * server's own records. Keep the relevant rows locked on this transaction.
 */
export type ReadServiceFacts = (
  client: PoolClient, scope: GuestScope, intent: SubmissionIntent
) => Promise<CurrentFacts>;

const races = ['service_keys_pkey', 'service_requests_draft_unique'];
const ids = (s: GuestScope) => [s.organizationId, s.propertyId, s.stayId, s.subjectId];

function fingerprint(i: SubmissionIntent) {
  const businessInput = [i.draftId, i.draftRevision, i.serviceId, i.reviewRevision, i.quantity, i.note ?? null];
  return createHash('sha256').update(JSON.stringify(businessInput)).digest('hex');
}

type Prior = {
  matched: 'byKey' | 'byDraft';
  reference: string;
  draft_id: string;
  draft_revision: string;
  original_key: string;
  service_id: string;
  review_revision: string;
  quantity: string;
  note: string | null;
  unit_price_minor: string;
  total_minor: string;
  currency: string;
  fingerprint: string;
};

function recorded(scope: GuestScope, row: Prior): RecordedSubmission {
  // pg returns bigint as strings; DDL limits all wire amounts and revisions to safe integers.
  const intent = {
    operationKey: row.original_key, draftId: row.draft_id, draftRevision: Number(row.draft_revision),
    serviceId: row.service_id, reviewRevision: row.review_revision, quantity: Number(row.quantity),
    ...(row.note === null ? {} : { note: row.note })
  };
  if (fingerprint(intent) !== row.fingerprint) throw new Error('Stored service snapshot failed integrity check');
  return {
    scope, intent, reference: row.reference, unitPriceMinor: Number(row.unit_price_minor),
    totalMinor: Number(row.total_minor), currency: row.currency
  };
}

export async function previous(client: PoolClient, scope: GuestScope, intent: SubmissionIntent) {
  const prior: Record<Prior['matched'], RecordedSubmission | null> = { byKey: null, byDraft: null };
  const { rows } = await client.query<Prior>(`
    WITH matches AS (
      SELECT 'byKey' AS matched, reference FROM jiwar.service_keys
      WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 AND subject_id=$4
        AND operation='submit' AND operation_key=$5
      UNION ALL
      SELECT 'byDraft', reference FROM jiwar.service_requests
      WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 AND subject_id=$4
        AND draft_id=$6 AND draft_revision=$7
    )
    SELECT m.matched, r.reference, r.draft_id, r.draft_revision, r.original_key,
      r.service_id, r.review_revision, r.quantity, r.note, r.unit_price_minor,
      r.total_minor, r.currency, r.fingerprint
    FROM matches m JOIN jiwar.service_requests r USING (reference)
    WHERE r.org_id=$1 AND r.property_id=$2 AND r.stay_id=$3 AND r.subject_id=$4
  `, [...ids(scope), intent.operationKey, intent.draftId, intent.draftRevision]);
  for (const row of rows) prior[row.matched] = recorded(scope, row);
  return prior;
}

export async function bindKey(client: PoolClient, scope: GuestScope, intent: SubmissionIntent, reference: string) {
  await client.query(`
    INSERT INTO jiwar.service_keys(org_id,property_id,stay_id,subject_id,operation,operation_key,reference)
    VALUES ($1,$2,$3,$4,'submit',$5,$6)`, [...ids(scope), intent.operationKey, reference]);
}

export async function insert(
  client: PoolClient, scope: GuestScope, intent: SubmissionIntent, snapshot: SubmissionSnapshot
) {
  const { rows } = await client.query<{ reference: string }>(`
    INSERT INTO jiwar.service_requests(
      org_id,property_id,stay_id,subject_id,draft_id,draft_revision,original_key,fingerprint,
      service_id,review_revision,department_id,quantity,note,unit_price_minor,currency,created_at_ms
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING reference
  `, [
    ...ids(scope), intent.draftId, intent.draftRevision, intent.operationKey, fingerprint(intent),
    snapshot.serviceId, snapshot.reviewRevision, snapshot.departmentId, snapshot.quantity,
    snapshot.note ?? null, snapshot.unitPriceMinor, snapshot.currency, snapshot.createdAt
  ]);
  const reference = rows[0]?.reference;
  if (!reference) throw new Error('Expected a stored service request');
  await bindKey(client, scope, intent, reference);
  await client.query(`
    WITH event AS (
      INSERT INTO jiwar.service_history(
        org_id,property_id,stay_id,subject_id,reference,version,state,actor_kind,department_id,created_at_ms
      ) VALUES ($1,$2,$3,$4,$5,1,'new','guest',$6,$7) RETURNING event_id
    )
    INSERT INTO jiwar.service_outbox(org_id,property_id,stay_id,subject_id,event_id,ready_at_ms)
    SELECT $1,$2,$3,$4,event_id,$7 FROM event
  `, [...ids(scope), reference, snapshot.departmentId, snapshot.createdAt]);
  return reference;
}

export function createPostgresServiceRequestStore(pool: Pool, currentFacts: ReadServiceFacts): ServiceRequestStore {
  return {
    async transact(scope, intent, apply) {
      try {
        return await withGuestScope(pool, scope, async client => {
          const facts = await currentFacts(client, scope, intent);
          if (!currentGrant(scope, facts)) return { kind: 'denied', reason: 'not_authorized' } as const;
          const { rows } = await client.query<{ revision: string }>(`
            SELECT revision FROM jiwar.service_drafts
            WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 AND subject_id=$4 AND draft_id=$5
            FOR SHARE`, [...ids(scope), intent.draftId]);
          const draft = rows[0] ? { id: intent.draftId, revision: Number(rows[0].revision) } : null;
          return apply({
            facts: { ...facts, draft, ...await previous(client, scope, intent) },
            insert: snapshot => insert(client, scope, intent, snapshot),
            bindRetry: reference => bindKey(client, scope, intent, reference)
          });
        }, races);
      } catch (error) {
        if (error instanceof CommitUncertain) return { kind: 'unknown' };
        // A subject's key can already belong to a different, no longer visible stay.
        // After bounded retries disclose no prior identifiers or text.
        if (error instanceof DatabaseError && error.code === '23505' && error.schema === 'jiwar' &&
            error.table === 'service_keys' && error.constraint === 'service_keys_pkey') {
          return { kind: 'conflict' };
        }
        throw error;
      }
    }
  };
}
