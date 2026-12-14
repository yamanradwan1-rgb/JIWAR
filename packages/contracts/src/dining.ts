import type { PropertyProfileV1 } from './property.ts';

type Text = PropertyProfileV1['title'];
type Availability = 'listed' | 'paused' | 'hidden' | 'out_of_stock';
type Media = Readonly<{ key: string; alt: Text }> | null;

// Each publication replaces one complete in-house menu. No account,
// revenue, stock mutation, routing grant or upstream provider on the wire.
type Venue = Readonly<{
  venueId: string; title: Text; description: Text; cuisine: Text; image: Media;
  opens: number; closes: number; currency: PropertyProfileV1['currency'];
}>;
type Category<T> = Readonly<{ categoryId: string; title: Text; items: readonly T[] }>;
type Item<T> = Readonly<{
  itemId: string; title: Text; description: Text; dietary: Text; image: Media;
  unitPriceMinor: number; maxQuantity: number; groups: readonly Group<T>[];
}>;
type Group<T> = Readonly<{
  groupId: string; title: Text; min: number; max: number; choices: readonly T[];
}>;
type Choice = Readonly<{ choiceId: string; title: Text; unitPriceMinor: number; maxQuantity: number }>;
type Stock = Readonly<{ availability: Availability }>;
type MenuItem = Item<Choice & Stock> & Stock;
export type MenuEditionV1 = Venue & Readonly<{
  availability: Exclude<Availability,'out_of_stock'>; categories: readonly Category<MenuItem>[];
}>;
export type MenuPublishV1 = Readonly<{ kind:'publish'; expectedRevision:number; menu:MenuEditionV1 }>;

type Status = 'available' | 'paused' | 'out_of_stock';
type Offer = Item<Choice & Readonly<{ status:Status }>> & Readonly<{ status:Status | 'option_unavailable' }>;
export type GuestMenuV1 = Readonly<{
  version:1; kind:'menu'; serverNow:number; expiresAt:number; timeZone:string; reviewRevision:string;
  menu: Venue & Readonly<{
    status:'open'|'closed'|'paused'|'no_coverage'; categories:readonly Category<Offer>[];
  }>;
}>;

// One line describes identical portions. Option quantities and group limits
// apply to ONE portion. A distinct preparation belongs on another line.
export type MenuLineV1 = Readonly<{
  venueId:string; reviewRevision:string; itemId:string; quantity:number;
  options:readonly Readonly<{groupId:string; choiceId:string; quantity:number}>[];
}>;
export type MenuSelectionV1 = Readonly<{kind:'available';selection:MenuLineV1}> |
  Readonly<{kind:'invalid'|'unavailable'|'review_required'}>;
