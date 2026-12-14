import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import type { GuestMenuV1, MenuEditionV1 } from '../../../packages/contracts/src/dining.ts';
import type {
  EditorPublishV1, EditorReadV1, GuestMenuCheckV1, GuestMenuReadV1
} from '../../../packages/contracts/src/menu-access.ts';
import { withGuestAccess, type GuestAccess } from '../../guest-access/index.ts';
import { withStaffGrant, type Access } from '../../staff/index.ts';
import { inPropertyHours, type PropertyScope } from '../../properties/index.ts';
import { editorCondition, menuLease, menuRead, venueId } from '../domain/access.ts';
import { parseMenuEdition, parseMenuPublish, selectMenuLine } from '../domain/catalog.ts';
import { projectMenu } from '../application/projection.ts';

type Edition = Readonly<{revision:number;menu:MenuEditionV1}>;
type Catalog = Readonly<{
  profile:number; currency:MenuEditionV1['currency']; timeZone:string;
  entries:readonly Edition[]; coverageUntil:number;
}>;
type Snapshot = Catalog|null|undefined;
type Row = {
  profile_revision:string|null;currency:string;zone_name:string;editions:unknown;coverage_until:string;
};

// No approved hotel media supplied. The renderer stays text-only and
// publication refuses media until a scoped, versioned registry is wired.
const images:ReadonlySet<string>=new Set<string>();
const unavailable={kind:'unavailable'} as const;
const invalid={kind:'invalid'} as const;
const version=1 as const;
const digest=(parts:unknown[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');

// Snapshot the host's chosen property before the first asynchronous check.
// The advisory keys and comparison tokens must use the same target as admission.
function copyTarget({organizationId,propertyId}:PropertyScope):PropertyScope {
  return {organizationId,propertyId};
}

function entry(raw:unknown):Edition {
  if(!raw || typeof raw!=='object' || !('revision' in raw) || !('menu' in raw) ||
    typeof raw.revision!=='number' || !Number.isSafeInteger(raw.revision) || raw.revision<1)
    throw Error('Invalid menu revision');
  const menu=parseMenuEdition(raw.menu);
  if(!menu) throw Error('Invalid stored menu');
  return {revision:raw.revision,menu};
}

// One property lock order for directory, detail, recheck and publication.
// All waits precede the final identity/appointment or occupancy check.
async function lock(client:PoolClient,scope:PropertyScope,id:string|null,write=false):Promise<Snapshot> {
  const key=JSON.stringify([scope.organizationId,scope.propertyId]);
  await client.query('SELECT pg_advisory_xact_lock_shared(hashtextextended($1,6201))',[key]);
  await client.query(write?'SELECT pg_advisory_xact_lock(hashtextextended($1,6420))':
    'SELECT pg_advisory_xact_lock_shared(hashtextextended($1,6420))',[key]);
  const row=(await client.query<Row>('SELECT * FROM jiwar.read_inhouse_menus($1)',[id])).rows[0];
  if(!row) return undefined;
  if(row.profile_revision===null) return null;
  const profile=Number(row.profile_revision),coverageUntil=Number(row.coverage_until);
  const {currency,zone_name:timeZone}=row;
  if(!Number.isSafeInteger(profile) || profile<1 || !Number.isSafeInteger(coverageUntil) || coverageUntil<0 ||
    (currency!=='JOD' && currency!=='USD' && currency!=='AED') || !timeZone || !Array.isArray(row.editions) ||
    row.editions.length>(id?1:24)) throw Error('Invalid menu snapshot');
  const entries=row.editions.map(entry);
  if(id && entries.some(e=>e.menu.venueId!==id)) throw Error('Mismatched venue');
  return {profile,currency,timeZone,entries,coverageUntil};
}

function summary({venueId,title,description,cuisine,opens,closes}:Pick<MenuEditionV1,
  'venueId'|'title'|'description'|'cuisine'|'opens'|'closes'>) {
  return {venueId,title,description,cuisine,opens,closes};
}

function editorContext(scope:PropertyScope,handle:string,access:Access,current:Catalog) {
  const appointment=access.menuEditor;
  if(!appointment) throw Error('Missing editor appointment');
  // A non-authorizing intent condition. Never persist or log the handle.
  return digest(['editor-v1',scope.organizationId,scope.propertyId,handle,access.actor.subjectId,
    access.actor.revision,appointment.subjectVersion,appointment.appointmentRevision,
    current.profile,current.timeZone,current.currency]);
}

export async function editorMenus(
  pool:Pool, handle:string, target:PropertyScope, raw:unknown
):Promise<EditorReadV1> {
  const scope=copyTarget(target);
  const command=menuRead(raw);
  if(!command) return invalid;
  try {
    const result=await withStaffGrant(pool,handle,{...scope,departmentId:'food-beverage'},{kind:'manage_menu'},
      client=>lock(client,scope,command.kind==='read'?command.venueId:null),
      async(_,access,current):Promise<EditorReadV1>=>{
        if(current===null) return {kind:'not_configured'};
        if(!current || !access.menuEditor) return unavailable;
        const expiresAt=menuLease(access.now,access.menuEditor.validUntil);
        if(!expiresAt) return unavailable;
        const {currency,timeZone,entries}=current;
        const stamp={version,serverNow:access.now,expiresAt,currency,timeZone,
          editorContext:editorContext(scope,handle,access,current)};
        if(command.kind==='list') return {kind:'venues',...stamp,
          venues:entries.map(({menu,revision})=>({...summary(menu),revision,
            availability:menu.availability,currency:menu.currency}))};
        const one=entries[0];
        return one?{kind:'edition',...stamp,...one}:{kind:'missing'};
      });
    return result.kind==='granted'?result.value:result;
  } catch { return unavailable; }
}

export async function publishMenu(
  pool:Pool, handle:string, target:PropertyScope, raw:unknown, ifMatch:unknown
):Promise<EditorPublishV1> {
  const scope=copyTarget(target);
  const condition=editorCondition(ifMatch);
  const command=parseMenuPublish(raw,images);
  if(!condition || !command) return invalid;
  const {menu,expectedRevision}=command;
  try {
    const result=await withStaffGrant(pool,handle,{...scope,departmentId:'food-beverage'},{kind:'manage_menu'},
      client=>lock(client,scope,null,true),
      async(client,access,current):Promise<EditorPublishV1>=>{
        if(current===null) return {kind:'not_configured'};
        if(!current) return unavailable;
        if(condition!==editorContext(scope,handle,access,current)) return {kind:'changed_context'};
        const prior=current.entries.find(e=>e.menu.venueId===menu.venueId)?.revision??0;
        if(prior!==expectedRevision) return {kind:'conflict',revision:prior};
        if(!prior && current.entries.length>=24) return {kind:'capacity'};
        if(current.currency!==menu.currency) return invalid;
        const {rows}=await client.query<{revision:string|null}>(
          'SELECT jiwar.append_inhouse_menu($1,$2,$3,$4) AS revision',
          [prior,current.profile,menu,access.now]);
        if(Number(rows[0]?.revision)!==prior+1) throw Error('Menu not committed');
        return {kind:'published',revision:prior+1};
      });
    return result.kind==='granted'?result.value:result;
  } catch(error) {
    return error instanceof CommitUncertain?{kind:'unknown'}:unavailable;
  }
}

function guestView(current:Catalog,access:GuestAccess,{menu,revision}:Edition):GuestMenuV1|null {
  const {timeZone,currency,coverageUntil,profile}=current;
  const {organizationId,propertyId,stayId,subjectId}=access.scope;
  const reviewRevision=digest(['guest-menu-v1',organizationId,propertyId,stayId,subjectId,
    access.occupancy,access.roomId,timeZone,currency,profile,menu.venueId,revision]);
  const now=access.now;
  const expiresAt=menuLease(now,access.validUntil);
  if(!expiresAt) return null;
  const view=projectMenu(menu,{timeZone,now,expiresAt,currency,coverageUntil,reviewRevision,images});
  if(view.kind!=='menu') return null;
  let end=view.menu.status==='open'?Math.min(expiresAt,coverageUntil):expiresAt;
  // At most one wall-clock minute boundary is inside this short lease.
  const next=now+60000-now%60000;
  if(next<end && view.menu.status!=='paused' &&
    inPropertyHours(timeZone,next,menu.opens,menu.closes)!==(view.menu.status!=='closed')) end=next;
  return {...view,expiresAt:end};
}

export async function guestMenus(
  pool:Pool,handle:string,target:PropertyScope,raw:unknown
):Promise<GuestMenuReadV1> {
  const scope=copyTarget(target);
  const command=menuRead(raw);
  if(!command) return invalid;
  try {
    const result=await withGuestAccess(pool,handle,scope,
      client=>lock(client,scope,command.kind==='read'?command.venueId:null),
      async(_,access,current):Promise<GuestMenuReadV1>=>{
        if(!current) return current===null?{kind:'not_configured'}:unavailable;
        if(command.kind==='read') {
          const one=current.entries[0];
          return one?(guestView(current,access,one)??unavailable):{kind:'not_offered'};
        }
        const views=current.entries.map(e=>guestView(current,access,e));
        const venues=[];
        const limits=[];
        for(const view of views) {
          if(!view) return unavailable;
          venues.push({...summary(view.menu),status:view.menu.status});
          limits.push(view.expiresAt);
        }
        const expiresAt=menuLease(access.now,access.validUntil,...limits);
        if(!expiresAt) return unavailable;
        return {version,kind:'venues',serverNow:access.now,expiresAt,
          timeZone:current.timeZone,currency:current.currency,venues};
      });
    return result.kind==='granted'?result.value:{kind:'signed_out'};
  } catch { return unavailable; }
}

export async function checkMenuLine(
  pool:Pool,handle:string,target:PropertyScope,raw:unknown
):Promise<GuestMenuCheckV1> {
  const scope=copyTarget(target);
  if(!raw || typeof raw!=='object' || !('venueId' in raw) || !venueId(raw.venueId)) return invalid;
  const id=raw.venueId;
  try {
    const input=structuredClone(raw);
    const result=await withGuestAccess(pool,handle,scope,client=>lock(client,scope,id),
      async(_,access,current):Promise<GuestMenuCheckV1>=>{
        const one=current?.entries[0];
        if(!current || !one) return unavailable;
        const view=guestView(current,access,one);
        return view?selectMenuLine(view,input):unavailable;
      });
    return result.kind==='granted'?result.value:{kind:'signed_out'};
  } catch { return unavailable; }
}
