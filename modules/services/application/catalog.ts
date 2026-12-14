import {
  inPropertyHours as serviceWindow
} from '../../properties/index.ts';
import type {
  CatalogEditV1, ServiceItemV1, ServiceIdV1, ServiceDepartmentV1, ServiceOfferV1
} from '../../../packages/contracts/src/service-catalog.ts';

export { serviceWindow };

// This local catalog supports the six core service families. A room-service
// inquiry is not a restaurant ticket. Routing is singular and server-owned.
const routes:Record<ServiceIdV1,{to:ServiceDepartmentV1;max:number}>={
  towels:{to:'housekeeping',max:4}, cleaning:{to:'housekeeping',max:1},
  amenities:{to:'housekeeping',max:2}, maintenance:{to:'maintenance',max:1},
  reception:{to:'reception',max:1}, 'room-service':{to:'food-beverage',max:1}
};
export const departmentFor=(id:ServiceIdV1)=>routes[id].to;
export const serviceIds=Object.freeze(Object.keys(routes) as ServiceIdV1[]);

export function shape(value:unknown,keys:string[]):value is Record<string,unknown> {
  return !!value && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype &&
    Reflect.ownKeys(value).length===keys.length && keys.every(k=>Object.hasOwn(value,k));
}
function int(n:unknown,lo:number,hi:number):n is number {
  return typeof n==='number' && Number.isSafeInteger(n) && n>=lo && n<=hi;
}
function text(value:unknown,max:number):value is string {
  return typeof value==='string' && !!value.trim() && value.length<=max &&
    !/[<>\uD800-\uDFFF\u202A-\u202E\u2066-\u2069]/u.test(value) &&
    Array.from(value).every(c=>c.charCodeAt(0)>=32);
}
function bilingual(pair:unknown,max:number) {
  return shape(pair,['ar','en']) && text(pair.ar,max) && text(pair.en,max)
    ?{ar:pair.ar,en:pair.en}:null;
}

export function parseService(raw:unknown):ServiceItemV1|null {
  if(!shape(raw,['serviceId','title','description','opens','closes','availability',
    'unitPriceMinor','currency','maxQuantity'])) return null;
  const {serviceId:id,opens,closes,availability,unitPriceMinor,currency,maxQuantity}=raw;
  const title=bilingual(raw.title,80),description=bilingual(raw.description,360);
  if(typeof id!=='string'||!Object.hasOwn(routes,id)||!title||!description) return null;
  const serviceId=id as ServiceIdV1;
  if(!int(opens,0,1439)||!int(closes,1,1440)||opens===closes||
    !int(unitPriceMinor,0,1_000_000_000)||!int(maxQuantity,1,routes[serviceId].max)||
    (currency!=='JOD'&&currency!=='USD'&&currency!=='AED')||
    (availability!=='listed'&&availability!=='hidden'&&availability!=='paused'&&availability!=='out_of_stock')) return null;
  return {serviceId,title,description,opens,closes,availability,unitPriceMinor,currency,maxQuantity};
}

export function parseServiceEdit(raw:unknown):CatalogEditV1|null {
  if(!shape(raw,['kind','expectedRevision','item'])|| raw.kind!=='publish' ||
    !int(raw.expectedRevision,0,Number.MAX_SAFE_INTEGER-1)) return null;
  const item=parseService(raw.item);
  return item?{kind:'publish',expectedRevision:raw.expectedRevision,item}:null;
}

type Display=Readonly<{
  reviewRevision:string;coverageUntil:number;timeZone:string;currency:string;now:number;
}>;

export function toOffer(item:ServiceItemV1,context:Display):ServiceOfferV1|null {
  if(item.availability==='hidden'||context.currency!==item.currency) return null;
  const open=serviceWindow(context.timeZone,context.now,item.opens,item.closes);
  if(open===null) return null;
  const status=item.availability!=='listed'?item.availability:!open?'closed':
    context.now<context.coverageUntil?'open':'no_coverage';
  return {...item,departmentId:departmentFor(item.serviceId),reviewRevision:context.reviewRevision,status,
    maxNoteUnits:240,noteRequired:item.serviceId==='maintenance'};
}
