import { editorMenus, guestMenus, checkMenuLine, publishMenu } from '../../modules/menus/index.ts';
import type {
  GuestMenuReadV1, GuestMenuCheckV1, EditorReadV1, EditorPublishV1
} from '../../packages/contracts/src/menu-access.ts';
import type { FollowUpResultV1 } from '../../packages/contracts/src/follow-up.ts';
import type { NoticeRelay } from './notice-relay.ts';
import { readGuestNotices, readStaffNotices, serviceFollowUp } from '../../modules/notifications/index.ts';
import type { NoticeReadV1 } from '../../packages/contracts/src/notifications.ts';
import type { SubmissionResultV1 } from '../../packages/contracts/src/service-request.ts';
import type {
  QueueResultV1, AssigneeResultV1, StaffTaskResultV1, ServiceActivityV1
} from '../../packages/contracts/src/service-activity.ts';
import { submitGuestService, staffQueue, serviceAssignees, changeServiceTask, guestServiceActivity } from '../../modules/service-requests/index.ts';
import type { GuestCatalogV1, OfficeCatalogV1, ServiceDepartmentV1 } from '../../packages/contracts/src/service-catalog.ts';
import { officeCatalog, guestCatalog } from '../../modules/services/index.ts';
import { guestHome } from '../../modules/guest-portal/index.ts';
import type { GuestHomeV1 } from '../../packages/contracts/src/guest-home.ts';
import {
  activateGuest, inspectGuestAccess, issueGuestProof, inspectGuestProof, withdrawGuestProof
} from '../../modules/guest-access/index.ts';
import type {
  GuestActivationViewV1, GuestAttemptResultV1, GuestProofResultV1
} from '../../packages/contracts/src/guest-access.ts';
import { roomCode } from './room-code.ts';
import type { RoomCardViewV1 } from '../../packages/contracts/src/room-card.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { TLSSocket } from 'node:tls';
import { Buffer } from 'node:buffer';
import { TextDecoder } from 'node:util';
import { URL } from 'node:url';
import type { Pool } from 'pg';
import { reception } from '../../modules/stays/index.ts';
import type { ReceptionViewV1 } from '../../packages/contracts/src/stays.ts';
import { inspectSession, endSession } from '../../modules/identity/index.ts';
import { readProperty, changeProperty, type PropertyScope } from '../../modules/properties/index.ts';
import type { PropertyViewV1 } from '../../packages/contracts/src/property.ts';
import type { SessionViewV1 } from '../../packages/contracts/src/session.ts';

const guestMenuPath='/api/v1/guest/menus';
const guestSelectionPath='/api/v1/guest/menus/select';
const staffMenuPath='/api/v1/staff/menus';
const staffPublishPath='/api/v1/staff/menus/publish';
const menuPaths:ReadonlySet<string>=new Set([guestMenuPath,guestSelectionPath,staffMenuPath,staffPublishPath]);
const followUpPath='/api/v1/staff/follow-up';
const guestWatch='/api/v1/guest/watch';
const staffWatch='/api/v1/staff/watch';
const guestNoticesPath='/api/v1/guest/notices';
const staffNoticesPath='/api/v1/staff/notices';
const staffQueuePath='/api/v1/staff/queue';
const staffAssigneesPath='/api/v1/staff/assignees';
const staffTaskPath='/api/v1/staff/tasks';
const guestActivityPath='/api/v1/guest/activity';
const guestRequests='/api/v1/guest/requests';
const guestServices='/api/v1/guest/services';
const staffServices='/api/v1/staff/services';
const guestCookieName='__Host-jiwar-guest';
const homePath='/api/v1/guest/home';
const guestSession='/api/v1/guest/session';
const guestActivate='/api/v1/guest/activate';
const issuePath='/api/v1/staff/handover/issue';
const statusPath='/api/v1/staff/handover/status';
const withdrawPath='/api/v1/staff/handover/withdraw';
const sessionPath='/api/v1/staff/session';
const cardPath='/api/v1/staff/room-code';
const receptionPath='/api/v1/staff/reception';
const propertyPath='/api/v1/staff/property';
const cookieName='__Host-jiwar-staff';
const attributes='; Path=/; Secure; HttpOnly; SameSite=Strict';
const byteLimit=16*1024;

/** An already verified, single-use staff sign-in flow may set this header. No client-side token. */
export function staffCookie(handle:string) {
  if(!/^[A-Za-z0-9_-]{43}$/.test(handle)) throw Error('Invalid staff session');
  return cookieName+'='+handle+attributes;
}

function handleFrom(req:IncomingMessage,name=cookieName) {
  const prefix=name+'=';
  const pairs=(req.headers.cookie??'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(prefix));
  return pairs.length===1 ? pairs[0]!.slice(prefix.length) : '';
}

function stop(res:ServerResponse,status:number) {
  res.writeHead(status,{'Content-Length':'0',Connection:'close'});
  res.end();
}

async function readJson(req:IncomingMessage,limit=byteLimit):Promise<{status:400|413}|{status:200;data:Record<string,unknown>}> {
  const chunks:Buffer[]=[];
  let size=0;
  if(Number(req.headers['content-length'])>limit) return {status:413};
  try {
    for await(const chunk of req.iterator({destroyOnReturn:false})) {
      size+=chunk.length;
      if(size>limit) return {status:413};
      chunks.push(chunk);
    }
    const json=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
    const data:unknown=JSON.parse(json);
    if(data && typeof data==='object' && !Array.isArray(data)) return {status:200,data:data as Record<string,unknown>};
  } catch { return {status:400}; }
  return {status:400};
}

async function propertyAction(
  pool:Pool, scope:PropertyScope, handle:string, data:Record<string,unknown>
):Promise<PropertyViewV1> {
  if(data.kind==='read') {
    if(Object.keys(data).length!==1) return {kind:'invalid'};
    const state=await readProperty(pool,handle,scope);
    if(state.kind!=='granted') return {kind:state.kind};
    return state.value ? {kind:'configured',...state.value} : {kind:'empty'};
  }
  const update=await changeProperty(pool,handle,scope,data);
  if(update.kind==='granted') return update.value;
  return {kind:update.kind};
}

// This check is supplied only by an approved independent staff verification
// flow. The browser cannot assert that a guest was identified. No default grant.
type Handover=Readonly<{issuer:Pool;verify:Parameters<typeof issueGuestProof>[4]}>;
type Composition=Readonly<{origin:string;property:PropertyScope;runtime:Pool;serviceDepartment?:ServiceDepartmentV1;followUp?:'lab-v1';dining?:'lab-v1';handover?:Handover;notices?:NoticeRelay}>;
const routes:ReadonlySet<string>=new Set([...menuPaths,followUpPath,sessionPath,propertyPath,receptionPath,cardPath,
  staffQueuePath,staffAssigneesPath,staffTaskPath,guestActivityPath,guestNoticesPath,staffNoticesPath,guestWatch,staffWatch,
  guestRequests,guestServices,staffServices,homePath,guestSession,guestActivate,issuePath,statusPath,withdrawPath]);

async function claim(res:ServerResponse,runtime:Pool,scope:PropertyScope,desk:Handover|undefined,
  previous:string,data:Record<string,unknown>): Promise<GuestActivationViewV1> {
  if(!desk) return {version:1,kind:'unavailable'};
  if(previous) {
    // Do not overwrite an active guest or consume the next proof when a
    // previous activation reply may have been lost. Inspect or sign out first.
    const current=await inspectGuestAccess(runtime,previous,scope);
    if(current.kind!=='signed_out') return {version:1,kind:'unavailable'};
  }
  const result=await activateGuest(desk.issuer,scope,data);
  if(result.kind!=='activated') return {version:1,kind:result.kind==='denied'?'signed_out':result.kind};
  res.setHeader('Set-Cookie',guestCookieName+'='+result.handle+attributes);
  return {version:1,kind:'active',audience:'guest',expiresAt:result.expiresAt};
}

/** Mount on the configured TLS origin only. No forwarded authority, fixture identity or cross-origin API. */
export function createOfficeApi({origin,property,runtime,handover,serviceDepartment,followUp,dining,notices}:Composition) {
  const expected=new URL(origin);
  if(expected.protocol!=='https:' || expected.origin!==origin) throw Error('Expected an exact HTTPS origin');
  if(notices && !notices.matches(property))throw Error('Mismatched notice relay');
  const scope={organizationId:property.organizationId,propertyId:property.propertyId};
  // An operator surface names a department, not a grant. The server must
  // still resolve a separate live staff session, duties and target per call.
  const department=serviceDepartment?{...scope,departmentId:serviceDepartment}:null;
  return async (req:IncomingMessage,res:ServerResponse) => {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    if(!req.url || !routes.has(req.url)) return stop(res,404);
    if(menuPaths.has(req.url) && dining!=='lab-v1')return stop(res,404);
    if(req.url===followUpPath && (followUp!=='lab-v1' || !department))return stop(res,404);
    if(req.method!=='POST') return stop(res,405);
    if(!(req.socket instanceof TLSSocket) || req.headers.host!==expected.host || req.headers.origin!==origin ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')) return stop(res,403);
    if(req.headers['content-encoding'] ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')) return stop(res,415);
    // Raw byte checks include whitespace, UTF-8 expansion and chunked bodies.
    // No unrelated operation inherits the two larger dining limits.
    const limit=req.url===staffPublishPath?128*1024:req.url===guestSelectionPath?32*1024:byteLimit;
    const parsed=await readJson(req,limit);
    if(parsed.status!==200) return stop(res,parsed.status);
    const data=parsed.data;
    const handle=handleFrom(req);
    if(req.url===staffWatch||req.url===guestWatch){
      if(!notices)return stop(res,404);
      const cursor=data.cursor;
      if(typeof cursor!=='string' || cursor.length!==36 || Object.keys(data).length!==1 ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(cursor))return stop(res,400);
      if(req.url===staffWatch){
        if(!department)return stop(res,403);
        return notices.subscribe(res,cursor,()=>readStaffNotices(runtime,handle,department,{cursor}));
      }
      const guest=handleFrom(req,guestCookieName);
      return notices.subscribe(res,cursor,()=>readGuestNotices(runtime,guest,scope,{cursor}));
    }
    let view:EditorReadV1|EditorPublishV1|GuestMenuReadV1|GuestMenuCheckV1|
      FollowUpResultV1|NoticeReadV1|QueueResultV1|AssigneeResultV1|StaffTaskResultV1|ServiceActivityV1|
      SubmissionResultV1|GuestCatalogV1|OfficeCatalogV1|GuestHomeV1|SessionViewV1|PropertyViewV1|ReceptionViewV1|RoomCardViewV1|
      GuestActivationViewV1|GuestProofResultV1|GuestAttemptResultV1;
    if(req.url===sessionPath||req.url===guestSession) {
      if(Object.keys(data).length!==1 || (data.action!=='inspect' && data.action!=='sign_out')) return stop(res,400);
      const staff=req.url===sessionPath;
      const name=staff?cookieName:guestCookieName;
      const current=staff?handle:handleFrom(req,name);
      if(data.action==='inspect') {
        view=staff?await inspectSession(runtime,current,'staff',true):await inspectGuestAccess(runtime,current,scope);
      } else {
        view=await endSession(runtime,current,staff?'staff':'guest');
        // A stale inspection must never clear a newer sign-in.
        if(view.kind==='signed_out') res.setHeader('Set-Cookie',name+'=; Max-Age=0'+attributes);
      }
    } else if(req.url===guestMenuPath) {
      view=await guestMenus(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===guestSelectionPath) {
      view=await checkMenuLine(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===staffMenuPath) {
      view=await editorMenus(runtime,handle,scope,data);
    } else if(req.url===staffPublishPath) {
      view=await publishMenu(runtime,handle,scope,data,req.headers['if-match']);
    } else if(req.url===followUpPath) {
      view=department?await serviceFollowUp(runtime,handle,department,data):{kind:'disabled'};
    } else if(req.url===guestNoticesPath) {
      view=await readGuestNotices(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===staffNoticesPath) {
      view=department?await readStaffNotices(runtime,handle,department,data):{kind:'denied'};
    } else if(req.url===guestActivityPath) {
      view=await guestServiceActivity(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===staffQueuePath||req.url===staffAssigneesPath||req.url===staffTaskPath) {
      if(!department) view={kind:'denied'};
      else if(req.url===staffQueuePath) view=await staffQueue(runtime,handle,department,data);
      else if(req.url===staffAssigneesPath) view=await serviceAssignees(runtime,handle,department,data);
      else view=await changeServiceTask(runtime,handle,department,data);
    } else if(req.url===guestRequests) {
      view=await submitGuestService(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===guestServices) {
      view=await guestCatalog(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===staffServices) {
      view=await officeCatalog(runtime,handle,scope,data);
    } else if(req.url===homePath) {
      view=await guestHome(runtime,handleFrom(req,guestCookieName),scope,data);
    } else if(req.url===guestActivate) {
      try { view=await claim(res,runtime,scope,handover,handleFrom(req,guestCookieName),data); }
      catch { view={version:1,kind:'unknown'}; }
    } else if(req.url===issuePath) {
      view=handover?await issueGuestProof(runtime,handle,scope,data,handover.verify):{kind:'unavailable'};
    } else if(req.url===statusPath) {
      view=await inspectGuestProof(runtime,handle,scope,data);
    } else if(req.url===withdrawPath) {
      view=await withdrawGuestProof(runtime,handle,scope,data);
    } else if(req.url===cardPath) {
      try { view=await roomCode(runtime,scope,handle,origin,data); }
      catch { view={kind:'unavailable'}; }
    } else {
      try {
        view=req.url===receptionPath ? await reception(runtime,handle,scope,data) : await propertyAction(runtime,scope,handle,data);
      }
      catch { view={kind:data.kind==='read'?'unavailable':'unknown'}; }
    }
    if(notices && (req.url===guestRequests || req.url===staffTaskPath || req.url===receptionPath)
      && (view.kind==='created'||view.kind==='changed'||view.kind==='unknown')) notices.nudge();
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(view));
  };
}
