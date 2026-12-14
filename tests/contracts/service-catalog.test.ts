import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceWindow, parseServiceEdit, toOffer } from '../../modules/services/application/catalog.ts';

const item={
  serviceId:'towels',title:{en:'Extra towels',ar:'مناشف إضافية'},
  description:{en:'Clean bath towels',ar:'مناشف استحمام نظيفة'},
  opens:420,closes:1380,availability:'listed',unitPriceMinor:0,currency:'JOD',maxQuantity:4
} as const;
const change={kind:'publish',expectedRevision:0,item} as const;
const at=Date.parse('2026-12-05T04:00:00Z');

test('office publishes checked bilingual options, never a caller-picked route or guest price',()=>{
  const mutable=structuredClone(change);
  const accepted=parseServiceEdit(mutable);
  assert.deepEqual(accepted,change);
  Object.assign(mutable.item.title,{en:'changed in flight'});
  assert.deepEqual(accepted,change);
  for(const wrong of [
    {title:{en:'Towels',ar:' '}},{description:{en:'Clean',ar:'\u0000'}},{currency:'EUR'},
    {unitPriceMinor:0.5},{unitPriceMinor:-1},{unitPriceMinor:Number.MAX_SAFE_INTEGER},
    {opens:-1},{closes:0},{closes:420},{opens:1440},{closes:1441},
    {serviceId:'extra-towels'},{serviceId:'other'},{maxQuantity:5},{maxQuantity:1.1},
    {serviceId:'maintenance',maxQuantity:2},{departmentId:'reception'},{availability:'fake'},
    {title:{en:'x',ar:'y',id:'injected'}},{description:{en:'x',ar:'\udc00'}}
  ]) assert.equal(parseServiceEdit({...change,item:{...item,...wrong}}),null);
  for(const bad of [null,[],{...change,expectedRevision:-1},{...change,expectedRevision:1.1},
    {...change,propertyId:'other'},{...change,kind:'hide'}]) assert.equal(parseServiceEdit(bad),null);
});

test('property hours: opening inclusive, closing exclusive, midnight, DST and invalid zone',()=>{
  const active=(instant:number,opens=420,closes=1380,zone='Asia/Amman')=>serviceWindow(zone,instant,opens,closes);
  assert.equal(active(at-1),false);
  assert.equal(active(at),true);
  assert.equal(active(at+16*3600000-1),true);
  assert.equal(active(at+16*3600000),false);
  assert.equal(active(at-3*3600000,1380,300),true);
  assert.equal(active(at-2*3600000,1380,300),false);
  assert.equal(active(at,0,1440),true);
  assert.equal(active(at,0,1440,'Invalid/Zone'),null);
  for(const iso of ['2026-11-01T05:15:00Z','2026-11-01T06:15:00Z']) {
    assert.equal(active(Date.parse(iso),60,90,'America/New_York'),true);
  }
});

test('a room-bound review and live coverage are required, with distinct closure reasons',()=>{
  const check=(delta:Record<string,unknown>={},extra:Partial<Parameters<typeof toOffer>[1]>={})=>
    toOffer({...item,...delta},{reviewRevision:'rev',coverageUntil:at+1000,
      timeZone:'Asia/Amman',currency:'JOD',now:at,...extra});
  assert.deepEqual(check(),{...item,departmentId:'housekeeping',status:'open',reviewRevision:'rev',
    maxNoteUnits:240,noteRequired:false});
  assert.equal(check({availability:'hidden'}),null);
  assert.equal(check({availability:'out_of_stock'})?.status,'out_of_stock');
  assert.equal(check({availability:'paused'})?.status,'paused');
  assert.equal(check({},{coverageUntil:at})?.status,'no_coverage');
  assert.equal(check({},{now:at-1})?.status,'closed');
  assert.equal(check({},{currency:'AED'}),null);
  assert.equal(check({serviceId:'maintenance',maxQuantity:1})?.noteRequired,true);
  for(const [id,dept] of [['towels','housekeeping'],['amenities','housekeeping'],
    ['cleaning','housekeeping'],['maintenance','maintenance'],['reception','reception'],
    ['room-service','food-beverage']]) assert.equal(check({serviceId:id,maxQuantity:1})?.departmentId,dept);
});
