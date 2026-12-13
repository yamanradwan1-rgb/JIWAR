/** No guest, proof, account, organization or property authority in room links or front-desk commands. */
export type StayV1 = Readonly<{
  stayId:string;
  revision:number;
  state:'scheduled'|'active'|'closed';
  startsAt:number;
  endsAt:number;
}>;
export type RoomV1 = Readonly<{
  roomId:string;
  label:string;
  revision:number;
  locator:string;
  stay:StayV1|null;
}>;
type Current = { roomId:string; expectedRevision:number };
type Occupancy = Current & { stayId:string; expectedStayRevision:number };
export type ReceptionChangeV1 = Readonly<{ operationId:string } & (
  | { kind:'register'; label:string }
  | ({ kind:'rotate' } & Current)
  | ({ kind:'arrive'; startsAt:number|null; endsAt:number } & Current)
  | ({ kind:'check_in'|'close' } & Occupancy)
  | ({ kind:'extend'; endsAt:number } & Occupancy)
  | ({ kind:'transfer'; destinationId:string; destinationRevision:number } & Occupancy)
)>;
export type ReceptionCommandV1 = Readonly<{kind:'read'; label:string}> | ReceptionChangeV1;
export type ReceptionViewV1 = Readonly<
  | {kind:'room'; room:RoomV1; now:number}
  | {kind:'changed'|'replayed'; revision:number}
  | {kind:'missing'|'invalid'|'conflict'|'denied'|'unavailable'|'unknown'|'signed_out'|'step_up'}
>;
