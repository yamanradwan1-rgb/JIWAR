import type { PropertyProfileV1 } from './property.ts';

/** Read-only guest view. Scanning a sign never selects or replaces an identity.
 * A supplied locator is only compared against the already-authorized room. */
export type GuestHomeQueryV1 = Readonly<{kind:'read';locator?:string}>;
export type GuestHomeV1 = Readonly<
  | {version:1;kind:'home';profile:PropertyProfileV1;revision:number;room:string;
     serverNow:number;expiresAt:number;timeZone:string;officeOpen:boolean}
  | {version:1;kind:'signed_out'|'different_room'|'not_configured'|'unavailable'|'invalid'}
>;
