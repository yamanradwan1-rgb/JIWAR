import type { ReceptionCommandV1, StayV1 } from '../../../packages/contracts/src/stays.ts';

const ref = (value:unknown): value is string => typeof value === 'string' && value.length === 36 &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const positive = (x:unknown): x is number => typeof x==='number' && Number.isSafeInteger(x) && x>0;
const revision = (x:unknown): x is number => positive(x) && x<2147483647;
const timestamp = (x:unknown): x is number => positive(x) && x<=253402300799999;

export function parseReception(raw:unknown): ReceptionCommandV1|null {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) return null;
  const {kind, label, operationId, roomId, expectedRevision, startsAt, endsAt, stayId,
    expectedStayRevision, destinationId, destinationRevision} = raw as Record<string,unknown>;
  // Construct in a fixed order so semantically identical JSON produces the same operation digest.
  function exact(command:ReceptionCommandV1) {
    const fields=Object.keys(command);
    return Object.keys(raw as object).length===fields.length && fields.every(k=>Object.hasOwn(raw as object,k))
      ? Object.freeze(command) : null;
  }
  if (kind==='read'||kind==='register') {
    if(typeof label!=='string'||label.length>16||!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(label)) return null;
    return kind==='read' ? exact({kind,label}) : ref(operationId) ? exact({kind,label,operationId}) : null;
  }
  if(!ref(operationId)||!ref(roomId)||!revision(expectedRevision)) return null;
  const room={operationId,roomId,expectedRevision};
  if(kind==='rotate') return exact({kind,...room});
  if(kind==='arrive' && timestamp(endsAt) && (startsAt===null||(timestamp(startsAt)&&startsAt<endsAt)))
    return exact({kind,...room,startsAt,endsAt});
  if(!ref(stayId)||!revision(expectedStayRevision)) return null;
  const stay={...room,stayId,expectedStayRevision};
  if(kind==='check_in'||kind==='close') return exact({kind,...stay});
  if(kind==='extend'&&timestamp(endsAt)) return exact({kind,...stay,endsAt});
  if(kind==='transfer'&&ref(destinationId)&&destinationId!==roomId&&revision(destinationRevision))
    return exact({kind,...stay,destinationId,destinationRevision});
  return null;
}

export function isCurrent(stay:Pick<StayV1,'state'|'startsAt'|'endsAt'>,now:number) {
  return stay.state==='active'&&stay.startsAt<=now&&now<stay.endsAt;
}

/** Per property and reservation, using an independently persisted source cursor.
 * This is a reconciliation contract, not an adapter. No arrival can reopen a closed stay. */
export type ArrivalCursor = Readonly<{version:number; eventId:string; fingerprint:string}>;
export function reconcileArrival(previous:ArrivalCursor|null, incoming:ArrivalCursor, closed:boolean) {
  if(!positive(incoming.version)||!incoming.eventId.trim()||!incoming.fingerprint.trim()) return 'manual_review';
  if(previous) {
    if(incoming.version===previous.version && incoming.eventId===previous.eventId &&
      incoming.fingerprint===previous.fingerprint) return 'duplicate';
    if(incoming.eventId===previous.eventId) return 'manual_review';
    if(incoming.version<previous.version) return 'stale';
  }
  return !closed && incoming.version===(previous?.version??0)+1 ? 'propose' : 'manual_review';
}
