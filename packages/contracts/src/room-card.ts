/** A place link never grants guest access. Four blank modules on every edge are part of rows. */
export type RoomCardRequestV1=Readonly<{label:string;revision:number;locator:string}>;
export type RoomCardViewV1=Readonly<
  | {kind:'card';href:string;rows:readonly string[]}
  | {kind:'invalid'|'missing'|'conflict'|'denied'|'step_up'|'signed_out'|'unavailable'}
>;
