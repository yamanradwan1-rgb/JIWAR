import type { GuestMenuV1, MenuEditionV1, MenuSelectionV1 } from './dining.ts';

export type MenuReadV1 = Readonly<{kind:'list'} | {kind:'read';venueId:string}>;

type Clock = Readonly<{
  version:1; serverNow:number; expiresAt:number;
  timeZone:string; currency:MenuEditionV1['currency'];
}>;
type Summary = Pick<MenuEditionV1,'venueId'|'title'|'description'|'cuisine'|'opens'|'closes'>;

export type GuestDirectoryV1 = Clock & Readonly<{
  kind:'venues'; venues:readonly (Summary & Pick<GuestMenuV1['menu'],'status'>)[];
}>;
export type GuestMenuReadV1 = GuestMenuV1 | GuestDirectoryV1 |
  Readonly<{kind:'invalid'|'not_configured'|'not_offered'|'signed_out'|'unavailable'}>;
export type GuestMenuCheckV1 = MenuSelectionV1 | Readonly<{kind:'signed_out'}>;

// Compare-only continuity for an active editor. The server reauthorizes
// every operation. No command supplies a profile, grant or staff identity.
type Editor = Clock & Readonly<{editorContext:string}>;
export type EditorDirectoryV1 = Editor & Readonly<{
  kind:'venues';
  venues:readonly (Summary & Pick<MenuEditionV1,'availability'|'currency'> & Readonly<{revision:number}>)[];
}>;
export type EditorEditionV1 = Editor & Readonly<{kind:'edition';revision:number;menu:MenuEditionV1}>;
type EditorRefusal = Readonly<{kind:'invalid'|'not_configured'|'signed_out'|'denied'|'step_up'|'unavailable'}>;
export type EditorReadV1 = EditorDirectoryV1 | EditorEditionV1 | EditorRefusal | Readonly<{kind:'missing'}>;

// A lost response is not an invitation to repeat a publication. Reconcile
// against a new authorized read. A conflict is never evidence of authorship.
export type EditorPublishV1 = EditorRefusal | Readonly<{kind:'published'|'conflict';revision:number}> |
  Readonly<{kind:'changed_context'|'capacity'|'unknown'}>;
