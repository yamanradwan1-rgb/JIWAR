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

function handleFrom(req:IncomingMessage) {
  const prefix=cookieName+'=';
  const pairs=(req.headers.cookie??'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(prefix));
  return pairs.length===1 ? pairs[0]!.slice(prefix.length) : '';
}

function stop(res:ServerResponse,status:number) {
  res.writeHead(status,{'Content-Length':'0',Connection:'close'});
  res.end();
}

async function readJson(req:IncomingMessage):Promise<{status:400|413}|{status:200;data:Record<string,unknown>}> {
  const chunks:Buffer[]=[];
  let size=0;
  if(Number(req.headers['content-length'])>byteLimit) return {status:413};
  try {
    for await(const chunk of req.iterator({destroyOnReturn:false})) {
      size+=chunk.length;
      if(size>byteLimit) return {status:413};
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

type Composition=Readonly<{origin:string;property:PropertyScope;runtime:Pool}>;

/** Mount on the configured TLS origin only. No forwarded authority, fixture identity or cross-origin API. */
export function createOfficeApi({origin,property,runtime}:Composition) {
  const expected=new URL(origin);
  if(expected.protocol!=='https:' || expected.origin!==origin) throw Error('Expected an exact HTTPS origin');
  const scope={organizationId:property.organizationId,propertyId:property.propertyId};
  return async (req:IncomingMessage,res:ServerResponse) => {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    if(req.url!==sessionPath && req.url!==propertyPath && req.url!==receptionPath && req.url!==cardPath) return stop(res,404);
    if(req.method!=='POST') return stop(res,405);
    if(!(req.socket instanceof TLSSocket) || req.headers.host!==expected.host || req.headers.origin!==origin ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')) return stop(res,403);
    if(req.headers['content-encoding'] ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')) return stop(res,415);
    const parsed=await readJson(req);
    if(parsed.status!==200) return stop(res,parsed.status);
    const data=parsed.data;
    const handle=handleFrom(req);
    let view:SessionViewV1|PropertyViewV1|ReceptionViewV1|RoomCardViewV1;
    if(req.url===sessionPath) {
      if(Object.keys(data).length!==1 || (data.action!=='inspect' && data.action!=='sign_out')) return stop(res,400);
      view=data.action==='inspect' ? await inspectSession(runtime,handle,'staff',true) : await endSession(runtime,handle,'staff');
      // A stale inspection must never clear a newer sign-in. Clear only on confirmed sign-out.
      if(data.action==='sign_out' && view.kind==='signed_out') res.setHeader('Set-Cookie',cookieName+'=; Max-Age=0'+attributes);
    } else if(req.url===cardPath) {
      try { view=await roomCode(runtime,scope,handle,origin,data); }
      catch { view={kind:'unavailable'}; }
    } else {
      try {
        view=req.url===receptionPath ? await reception(runtime,handle,scope,data) : await propertyAction(runtime,scope,handle,data);
      }
      catch { view={kind:data.kind==='read'?'unavailable':'unknown'}; }
    }
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(view));
  };
}
