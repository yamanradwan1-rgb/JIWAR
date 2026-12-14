import type { PropertyProfileV1 } from './property.ts';

export type ServiceIdV1 = 'towels'|'cleaning'|'amenities'|'maintenance'|'reception'|'room-service';
export type ServiceDepartmentV1 = 'housekeeping'|'maintenance'|'reception'|'food-beverage';
export type ServiceItemV1 = Readonly<{
  serviceId:ServiceIdV1;
  title:PropertyProfileV1['title'];
  description:PropertyProfileV1['title'];
  opens:number;
  closes:number;
  availability:'listed'|'hidden'|'paused'|'out_of_stock';
  unitPriceMinor:number;
  currency:PropertyProfileV1['currency'];
  maxQuantity:number;
}>;

export type CatalogEditV1 = Readonly<{kind:'publish';expectedRevision:number;item:ServiceItemV1}>;
export type OfficeCatalogCommandV1 = {kind:'read'}|CatalogEditV1;
export type OfficeCatalogV1 = Readonly<
  | {kind:'configured';items:readonly {item:ServiceItemV1;revision:number;departmentId:ServiceDepartmentV1}[]}
  | {kind:'published'|'conflict';revision:number}
  | {kind:'invalid'|'unknown'|'unavailable'|'denied'|'signed_out'|'step_up'}
>;

/** No employee IDs, shift detail, unpublished items or grant data. Prices are
 * in currency minor units, never instructions to collect or charge. */
export type ServiceOfferV1 = ServiceItemV1 & Readonly<{
  departmentId:ServiceDepartmentV1;
  status:'open'|'closed'|'paused'|'out_of_stock'|'no_coverage';
  reviewRevision:string;
  maxNoteUnits:number;
  noteRequired:boolean;
}>;
export type GuestCatalogV1 = Readonly<
  | {version:1;kind:'catalog';room:string;timeZone:string;serverNow:number;expiresAt:number;
     propertyRevision:number;items:readonly ServiceOfferV1[]}
  | {version:1;kind:'invalid'|'signed_out'|'not_configured'|'unavailable'}
>;
