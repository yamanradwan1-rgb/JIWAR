import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseMenuEdition, parseMenuPublish, projectMenu, selectMenuLine
} from '../../modules/menus/index.ts';

const name = { en: 'Garden café', ar: 'مقهى الحديقة' };
const image = { key: 'mint-square', alt: { en: 'Mint leaves', ar: 'أوراق نعناع' } };
const syrup = {
  choiceId: 'syrup', title: { en: 'Date syrup', ar: 'دبس تمر' },
  unitPriceMinor: 275, maxQuantity: 2, availability: 'listed'
};
const mint = {
  choiceId: 'mint', title: { en: 'Fresh mint', ar: 'نعناع طازج' },
  unitPriceMinor: 0, maxQuantity: 1, availability: 'listed'
};
const mix = { groupId: 'mix', title: { en: 'Extras', ar: 'إضافات' }, min: 1, max: 2, choices: [mint, syrup] };
const tea = {
  itemId: 'tea', title: { en: 'Iced tea', ar: 'شاي مثلج' }, image,
  description: { en: 'Freshly brewed', ar: 'محضّر طازجاً' },
  dietary: { en: 'Contains caffeine', ar: 'يحتوي على الكافيين' },
  unitPriceMinor: 1875, maxQuantity: 4, availability: 'listed', groups: [mix]
};
const category = { categoryId: 'cold', title: { en: 'Cold drinks', ar: 'مشروبات باردة' }, items: [tea] };
const outlet = {
  venueId: 'garden', title: name, description: {en:'Terrace by the pool', ar:'شرفة بجانب المسبح'},
  cuisine: {en:'Café', ar:'مقهى'}, image, currency: 'JOD', opens: 480, closes: 1080,
  availability: 'listed', categories: [category]
};
const publish = { kind: 'publish', expectedRevision: 0, menu: outlet };
const latest = 'a'.repeat(64);
const at = Date.UTC(2026, 0, 5, 5); // 08:00 in Amman
const images = new Set(['mint-square']);
const facts = {
  timeZone: 'Asia/Amman', currency: 'JOD' as const, reviewRevision: latest, now: at,
  coverageUntil: at + 90_000_000, expiresAt: at + 80_000_000, images
};
const pick = { groupId: 'mix', choiceId: 'syrup', quantity: 2 };
const line = { venueId: 'garden', itemId: 'tea', quantity: 3, reviewRevision: latest, options: [pick] };
function alternate(item: unknown) {
  return { ...outlet, categories: [{ ...category, items: [item] }] };
}
function show(raw: unknown = outlet, context = facts) {
  const stored = parseMenuEdition(raw);
  assert.ok(stored);
  const result = projectMenu(stored,context);
  assert.equal(result.kind, 'menu');
  return result;
}

test('publication validates the whole bilingual edition, including detached choices and scoped media', () => {
  const input = structuredClone(publish);
  const parsed = parseMenuPublish(input, images);
  assert.deepEqual(parsed, publish);
  input.menu.categories[0]!.items[0]!.groups[0]!.choices[0]!.title.ar = 'تعديل لاحق';
  input.menu.image.alt.en = 'Changed';
  assert.deepEqual(parsed, publish);
  assert.equal(parseMenuPublish(publish, new Set()), null);
  for (const edit of [
    { ...publish, expectedRevision: -1 }, { ...publish, expectedRevision: Number.MAX_SAFE_INTEGER },
    { ...publish, propertyId: 'other' }, { ...publish, kind: 'checkout' }
  ]) assert.equal(parseMenuPublish(edit, images), null);
  assert.equal(parseMenuPublish({ ...publish, menu: { ...outlet, image: null } }, new Set()), null);
  const noImage = alternate({ ...tea, image: null });
  assert.ok(parseMenuPublish({ ...publish, menu: { ...noImage, image: null } }, new Set()));
});

test('ambiguous IDs, impossible choices and invalid hidden fields cannot form a partial publication', () => {
  assert.ok(parseMenuEdition(outlet));
  const badMenus: unknown[] = [
    { ...outlet, venueId:' other' }, { ...outlet, title: {en:'Coffee', ar:'   '} },
    { ...outlet, description:{...name,ar:'\u0000'} }, { ...outlet, cuisine:{...name,en:'\ud800'} },
    { ...outlet, availability:'open' }, { ...outlet, organizationId:'x' },
    { ...outlet, currency:'ZZZ' }, { ...outlet, image:{...image,key:'https://invalid.test/a'} },
    { ...outlet, image:{...image,alt:{en:'Tea'}} }, { ...outlet, opens:1080 }, { ...outlet, closes:1441 },
    { ...outlet, categories:[category, {...category,items:[]}] },
    { ...outlet, categories:[category, {...category,categoryId:'second'}] },
    alternate({ ...tea, availability:'hidden', unitPriceMinor: -1 }), alternate({ ...tea, maxQuantity:0 }),
    alternate({ ...tea, departmentId:'delivery' }), alternate({ ...tea, unitPriceMinor:1.25 }),
    alternate({ ...tea, groups:[mix,mix] }), alternate({ ...tea, groups:[{...mix,min:3}] }),
    alternate({ ...tea, groups:[{...mix,max:5}] }), alternate({ ...tea, groups:[{...mix,choices:[mint,mint]}] }),
    alternate({ ...tea, groups:[{...mix,choices:[{...syrup,maxQuantity:0}]}] }),
    alternate({ ...tea, groups:[{...mix,choices:[{...syrup,unitPriceMinor:1_000_000_001}]}] })
  ];
  for (const [i,raw] of badMenus.entries()) assert.equal(parseMenuEdition(raw), null, 'case '+i);
});

test('current property time, coverage, currency and withdrawal remain server facts even on a matching edition', () => {
  const venue = parseMenuEdition(outlet);
  assert.ok(venue);
  assert.equal(show().menu.status,'open');
  assert.equal(show(outlet, {...facts,now:at-1}).menu.status,'closed');
  assert.equal(show(outlet, {...facts,now:at+36_000_000}).menu.status,'closed');
  assert.equal(show({ ...outlet,opens:1320,closes:120 },{...facts,now:at+16*3600_000}).menu.status,'open');
  assert.equal(show(outlet,{...facts,coverageUntil:at}).menu.status,'no_coverage');
  assert.equal(show({...outlet,availability:'paused'}).menu.status,'paused');
  assert.deepEqual(projectMenu(venue,{...facts,timeZone:'not a zone'}),{kind:'unavailable'});
  assert.deepEqual(projectMenu(venue,{...facts,currency:'USD'}),{kind:'not_offered'});
  assert.deepEqual(projectMenu(venue,{...facts,expiresAt:at}),{kind:'unavailable'});
  const hidden = parseMenuEdition({...outlet,availability:'hidden'});
  assert.ok(hidden);
  assert.deepEqual(projectMenu(hidden,facts),{kind:'not_offered'});
});

test('public view strips hidden rows and unapproved images without inventing availability or mixing money', () => {
  const one = { ...tea, groups:[{ ...mix,choices:[{...mint,availability:'hidden'},syrup] }] };
  const two = { ...tea, itemId:'hot',availability:'hidden' };
  const menu = show({...outlet,categories:[{...category,items:[one,two]}]}, {...facts,images:new Set()});
  assert.equal(menu.reviewRevision,latest);
  assert.equal(menu.menu.image,null);
  assert.equal(menu.menu.categories[0]!.items.length,1);
  const item = menu.menu.categories[0]!.items[0]!;
  assert.equal(item.image,null);
  assert.deepEqual(item.dietary,tea.dietary);
  assert.equal(item.unitPriceMinor,1875);
  assert.equal(item.status,'available');
  assert.deepEqual(item.groups[0]!.choices,[{choiceId:'syrup',title:syrup.title,unitPriceMinor:275,maxQuantity:2,status:'available'}]);
  assert.equal('availability' in item,false);
  assert.equal(show({...outlet,categories:[]}).menu.categories.length,0);
});

test('one line validates choice quantities per portion, not per cart or against another restaurant', () => {
  const current=show();
  assert.deepEqual(selectMenuLine(current,line),{kind:'available',selection:line});
  for(const raw of [
    {...line,quantity:0},{...line,quantity:5},{...line,quantity:1.5},{...line,reviewRevision:'x'},
    {...line,venueId:'cove'},{...line,itemId:'cake'},{...line,options:[]},{...line,unitPriceMinor:1},
    {...line,options:[{...pick,choiceId:'cove-only'}]},{...line,options:[{...pick,groupId:'milk'}]},
    {...line,options:[{...pick,quantity:1},{...pick,quantity:1}]},
    {...line,options:[{...pick,quantity:3}]},{...line,options:[{...pick,quantity:0}]},
    {...line,options:[{...pick,quantity:1.5}]},{...line,options:[{...pick,quantity:'1'}]},
    {...line,options:[{...pick,choiceId:'mint'}]},{...line,options:[pick,{...pick,choiceId:'mint',quantity:1}]}
  ]) assert.deepEqual(selectMenuLine(current,raw),{kind:'invalid'});
});

test('disabled options require current review; no implicit substitutions, quantity changes or second choice', () => {
  const changed = alternate({...tea,groups:[{...mix,choices:[mint,{...syrup,availability:'paused'}]}]});
  const current = show(changed,{...facts,reviewRevision:'b'.repeat(64)});
  assert.deepEqual(selectMenuLine(current,line),{kind:'review_required'});
  assert.deepEqual(selectMenuLine(current,{...line,reviewRevision:current.reviewRevision}),{kind:'unavailable'});
  const missing = show(alternate({...tea,groups:[{...mix,min:2,choices:[mint,{...syrup,availability:'out_of_stock'}]}]}));
  assert.equal(missing.menu.categories[0]!.items[0]!.status,'option_unavailable');
  for(const view of [missing,show({...outlet,availability:'paused'}),show(outlet,{...facts,now:at-1}),
    show(outlet,{...facts,coverageUntil:at}),show(alternate({...tea,availability:'out_of_stock'}))])
    assert.deepEqual(selectMenuLine(view,line),{kind:'unavailable'});
});

test('a missing approval registry is not permission to publish or equivalent to decoding a stored edition', () => {
  const stored = parseMenuEdition(outlet);
  assert.ok(stored);
  for (const missing of [undefined, null, {}]) {
    assert.equal(Reflect.apply(parseMenuPublish,undefined,[publish,missing]),null);
    assert.equal(Reflect.apply(parseMenuPublish,undefined,[{ ...publish,menu:alternate({ ...tea,image:null }) },missing]),null);
  }
});

test('a current guest view cannot assume image permission when the registry is unavailable', () => {
  const stored = parseMenuEdition(outlet);
  assert.ok(stored);
  const withdrawn = show(outlet,{ ...facts,images:new Set() });
  for (const missing of [undefined, null, {}]) {
    assert.deepEqual(Reflect.apply(projectMenu,undefined,[stored,{...facts,images:missing}]),withdrawn);
  }
  const available = show(stored);
  assert.equal(withdrawn.menu.image,null);
  assert.equal(withdrawn.menu.categories[0]!.items[0]!.image,null);
  assert.deepEqual(available.menu.image,image);
  assert.deepEqual(available.menu.categories[0]!.items[0]!.image,image);
});

test('the entire publication, not just each field, fits the 128 KiB UTF-8 envelope', () => {
  const bytes=(payload:unknown)=>Buffer.byteLength(JSON.stringify(payload),'utf8');
  const categories=Array.from({length:16},(_,i)=>({
    ...category, categoryId:'c'+i, items:Array.from({length:8},(_,j)=>({
      ...tea,itemId:'i'+i+'-'+j, description:{en:'Tea', ar:'شاي 1'}
    }))
  }));
  const input={...publish, menu:{...outlet,categories}};
  let spare=128*1024-bytes(input);
  assert.ok(spare>0);
  for (const row of categories.flatMap(c=>c.items)) {
    const letters=Math.min(300,Math.floor(spare/2));
    row.description.ar+='ن'.repeat(letters);
    spare-=2*letters;
    if (spare===1) {row.description.en+='!'; spare--;}
    if (spare===0) break;
  }
  assert.equal(bytes(input),131072);
  const units=JSON.stringify(input).length;
  const edition=parseMenuPublish(input,images);
  assert.ok(edition);
  assert.equal(bytes(edition),131072);
  const description=categories[0]!.items[0]!.description;
  description.ar=description.ar.replace('1','١');
  assert.equal(JSON.stringify(input).length,units);
  assert.equal(bytes(input),131073);
  assert.ok(parseMenuEdition(input.menu));
  assert.ok(!parseMenuPublish(input,images));
  description.ar=description.ar.slice(0,-1);
  assert.equal(bytes(input),131071);
  assert.ok(parseMenuPublish(input,images));
});

test('a full per-portion selection can exceed 16 KiB; 32 KiB does not relax count or quantity limits', () => {
  const key=(i:number)=>'k'+String(i).padStart(47,'0');
  const groups=Array.from({length:8},(_,i)=>({
    ...mix,groupId:key(i),min:20,max:20,choices:Array.from({length:24},(_,j)=>({
      ...syrup,choiceId:key(j),maxQuantity:20
    }))
  }));
  const menu=show({...alternate({...tea,itemId:key(1),maxQuantity:20,groups}),venueId:key(2)});
  const choose=(count:number,quantity:number)=>({
    ...line,venueId:key(2),itemId:key(1),quantity:20,
    options:groups.flatMap(g=>g.choices.slice(0,count).map(c=>({groupId:g.groupId,choiceId:c.choiceId,quantity})))
  });
  const legal=choose(20,1);
  assert.ok(Buffer.byteLength(JSON.stringify(legal))>16*1024);
  assert.equal(selectMenuLine(menu,legal).kind,'available');
  const largest=choose(24,20);
  assert.ok(Buffer.byteLength(JSON.stringify(largest))<=32*1024);
  assert.equal(selectMenuLine(menu,largest).kind,'invalid');
  const extra={...legal,options:[...legal.options,...legal.options]};
  assert.ok(Buffer.byteLength(JSON.stringify(extra))>32*1024);
  assert.equal(selectMenuLine(menu,extra).kind,'invalid');
});

test('an enriched menu record may never project staff-only fields at any level', () => {
  const edition=parseMenuEdition(outlet);
  assert.ok(edition);
  const section=edition.categories[0]!,item=section.items[0]!,group=item.groups[0]!,choice=group.choices[0]!;
  assert.ok(edition.image && item.image);
  const levels=[
    edition,edition.title,edition.description,edition.cuisine,edition.image,edition.image.alt,
    section,section.title,item,item.title,item.description,item.dietary,item.image,item.image.alt,
    group,group.title,choice,choice.title
  ];
  let rejected=0;
  for (const row of levels) {
    Object.assign(row,{staffOnly:true});
    const result=projectMenu(edition,facts);
    Reflect.deleteProperty(row,'staffOnly');
    if (result.kind==='unavailable' && Object.keys(result).length===1) rejected++;
  }
  assert.equal(rejected,levels.length);
  assert.equal(projectMenu(edition,facts).kind,'menu');
});

test('ordinary guest snapshots expose only the documented fields, including bilingual labels and media', () => {
  function exact(record:object, fields:string){
    assert.ok(Object.keys(record).sort().join()===fields.split(' ').sort().join(),'unexpected public field set');
  }
  const guest=show(), venue=guest.menu;
  const section=venue.categories[0]!,item=section.items[0]!,group=item.groups[0]!,choice=group.choices[0]!;
  exact(guest,'version kind serverNow expiresAt timeZone reviewRevision menu');
  exact(venue,'venueId title description cuisine image opens closes currency status categories');
  exact(section,'categoryId title items');
  exact(item,'itemId title description dietary image unitPriceMinor maxQuantity groups status');
  exact(group,'groupId title min max choices');
  exact(choice,'choiceId title unitPriceMinor maxQuantity status');
  assert.ok(venue.image && item.image);
  for (const approved of [venue.image,item.image]) exact(approved,'key alt');
  for (const label of [venue.title,venue.description,venue.cuisine,venue.image.alt,section.title,
    item.title,item.description,item.dietary,item.image.alt,group.title,choice.title]) exact(label,'en ar');
});
