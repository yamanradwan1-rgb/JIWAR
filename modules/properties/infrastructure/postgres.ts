import type { Pool, PoolClient } from 'pg';
import { withProjectionScope } from '../../../packages/database/src/scope.ts';
import { withStaffGrant } from '../../staff/index.ts';
import { readChange } from '../domain/profile.ts';
import type { Profile } from '../domain/profile.ts';

export type PropertyScope = Readonly<{organizationId:string;propertyId:string}>;
const office = (scope: PropertyScope) => ({
  organizationId:scope.organizationId,propertyId:scope.propertyId,departmentId:'office'
});
const action = {kind:'manage_property'} as const;
const tuple = (p:PropertyScope) => [p.organizationId,p.propertyId];

// Serialize even the very first revision. A hash collision only adds contention;
// every subsequent lookup still requires both original key components.
async function lock(client:PoolClient,p:PropertyScope) {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 6201))',[JSON.stringify(tuple(p))]);
}

type Row = { revision:string; profile:Profile; effective:string|null };

async function latest(client:PoolClient,p:PropertyScope) {
  const {rows}=await client.query<Row>(`
    SELECT r.revision,r.profile,c.revision AS effective
      FROM jiwar.property_revisions r LEFT JOIN jiwar.property_publications c USING(org_id,property_id)
      WHERE r.org_id=$1 AND r.property_id=$2 ORDER BY r.revision DESC LIMIT 1`,tuple(p));
  const row=rows[0];
  return row ? {
    revision:Number(row.revision), profile:row.profile,
    effectiveRevision:row.effective===null ? null : Number(row.effective)
  } : null;
}

/** Internal office view. The configured property is chosen and verified by the server. */
export function readProperty(pool:Pool,handle:string,scope:PropertyScope) {
  const p=office(scope);
  return withStaffGrant(pool,handle,p,action,c=>latest(c,p),async (_c,_grant,state)=>state);
}

async function fromHistory(client:PoolClient,p:PropertyScope,revision:number) {
  const result=await client.query<{profile:Profile}>(`
    SELECT profile FROM jiwar.property_revisions
      WHERE org_id=$1 AND property_id=$2 AND revision=$3`,[...tuple(p),revision]);
  if (!result.rows[0]) throw new Error('Incomplete approved property history');
  return result.rows[0].profile;
}

export async function changeProperty(pool:Pool,handle:string,scope:PropertyScope,raw:unknown) {
  const change=readChange(raw);
  if (!change) return {kind:'invalid'} as const;
  const p=office(scope);
  return withStaffGrant(pool,handle,p,action,async client=>{
    await lock(client,p);
    return (await latest(client,p))?.revision ?? 0;
  },async (client,access,current)=>{
    if (current!==change.expectedRevision) return {kind:'conflict',revision:current} as const;
    const previous=change.kind==='restore' ? change.fromRevision : null;
    const value=change.kind==='publish' ? change.profile : await fromHistory(client,p,change.fromRevision);
    const revision=current+1;
    await client.query(`
      INSERT INTO jiwar.property_revisions
        (org_id,property_id,revision,source_revision,profile,actor_id,grant_revision,approved_at_ms)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [...tuple(p),revision,previous,value,access.actor.subjectId,access.actor.revision,access.now]);
    return {kind:'published',revision} as const;
  });
}

/** Trusted worker pool only. Superseded work is coalesced, no caller-supplied content. */
async function pending(client:PoolClient,p:PropertyScope) {
  const {rows}=await client.query<{refresh_id:string;revision:string}>(`
    SELECT r.refresh_id,r.revision FROM jiwar.property_revisions r
      LEFT JOIN jiwar.property_publications c USING(org_id,property_id)
      WHERE r.org_id=$1 AND r.property_id=$2 AND r.revision>COALESCE(c.revision,0)
      ORDER BY r.revision DESC LIMIT 1`,tuple(p));
  return rows[0];
}

export function nextPropertyRefresh(pool:Pool,scope:PropertyScope) {
  const p=office(scope);
  return withProjectionScope(pool,p,async client=>(await pending(client,p))?.refresh_id ?? null);
}

export function projectProperty(pool:Pool,scope:PropertyScope,job:string) {
  const p=office(scope);
  return withProjectionScope(pool,p,async client=>{
    await lock(client,p);
    const row=await pending(client,p);
    if (!row || row.refresh_id!==job) return 'not_current' as const;
    const {rowCount}=await client.query(`
      INSERT INTO jiwar.property_publications AS page (org_id,property_id,revision)
      VALUES ($1,$2,$3) ON CONFLICT (org_id,property_id) DO UPDATE SET revision=EXCLUDED.revision
      WHERE page.revision<EXCLUDED.revision`,[...tuple(p),row.revision]);
    return rowCount===1 ? 'applied' as const : 'not_current' as const;
  });
}
