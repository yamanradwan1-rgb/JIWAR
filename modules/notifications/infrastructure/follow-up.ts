import type { Pool, PoolClient } from 'pg';
import type { FollowUpAlertV1, FollowUpQueryV1, FollowUpResultV1 } from '../../../packages/contracts/src/follow-up.ts';
import { CommitUncertain, withProjectionScope } from '../../../packages/database/src/scope.ts';
import { withStaffGrant, type PropertyDepartment } from '../../staff/index.ts';
import { displayWindow, parseFollowUp } from '../domain/follow-up.ts';

type Decision = { decision:'issued'|'suppressed'|'review'; recipients:number };
type Result = { kind:'processed' } & Decision | { kind:'idle'|'unavailable'|'unknown' };

/** One due reminder in an explicitly enabled property. No external transmission. */
export async function processServiceFollowUp(
  projector: Pool, property: Pick<PropertyDepartment,'organizationId'|'propertyId'>
): Promise<Result> {
  try {
    return await withProjectionScope(projector, property, async (client): Promise<Result> => {
      const { rows } = await client.query<Decision>('SELECT decision,recipients FROM jiwar.project_service_follow_up()');
      return rows[0] ? { kind:'processed', ...rows[0] } : { kind:'idle' };
    });
  } catch (error) {
    return {kind: error instanceof CommitUncertain ? 'unknown' : 'unavailable'};
  }
}

type Response =
  | { kind:'alerts'; items:FollowUpAlertV1[]; more:boolean; until:number }
  | { kind:'acknowledged'; recordedAt:number; alertId:string }
  | { kind:'stale'|'disabled'|'denied'|'not_recorded' };

async function accessInbox(client: PoolClient, command: FollowUpQueryV1): Promise<Response> {
  const ids = command.kind === 'list' ? [null,null] : [command.alertId, command.operationId];
  const { rows } = await client.query<{ result:Response }>(
    'SELECT jiwar.staff_follow_up($1,$2,$3) AS result', [command.kind, ...ids]);
  return rows[0]?.result ?? { kind:'denied' };
}

/** The first read takes the operation and request locks for receipt/ack.
 * Recheck actor, appointment and MFA after those waits, before any write. */
export async function serviceFollowUp(
  runtime: Pool, handle: string, scope: PropertyDepartment, raw: unknown
): Promise<FollowUpResultV1> {
  const query = parseFollowUp(raw);
  if (!query) return {kind:'invalid'};
  try {
    const result = await withStaffGrant(runtime, handle, scope, {kind:'supervise'},
      client => accessInbox(client, query.kind === 'acknowledge' ? {...query,kind:'receipt'} : query),
      async (client, access, row): Promise<FollowUpResultV1> => {
        if (!access.supervisor) return {kind:'denied'};
        if (row.kind === 'alerts') {
          const validUntil = displayWindow(access.now, access.supervisor.validUntil, [row.until]);
          if (!validUntil) return {kind:'stale'};
          return {kind:'alerts',items:row.items,more:row.more,asOf:access.now,validUntil};
        }
        if (row.kind !== 'not_recorded' || query.kind !== 'acknowledge') return row;
        const receipt = await accessInbox(client, query);
        if (receipt.kind === 'alerts' || receipt.kind === 'not_recorded') return {kind:'unavailable'};
        return receipt;
      });
    return result.kind === 'granted' ? result.value : {kind:result.kind};
  } catch (error) {
    return {kind: query.kind === 'acknowledge' && error instanceof CommitUncertain ? 'unknown' : 'unavailable'};
  }
}
