import type {
  GuestMenuV1, MenuEditionV1, MenuLineV1, MenuPublishV1, MenuSelectionV1
} from '../../../packages/contracts/src/dining.ts';

type Category = MenuEditionV1['categories'][number];
type Item = Category['items'][number];
type Group = Item['groups'][number];
type Choice = Group['choices'][number];
type PublicItem = GuestMenuV1['menu']['categories'][number]['items'][number];
type Quantity = MenuLineV1['options'][number];

// Parsing bounds, not commercial policy. A venue can impose lower limits.
const maxQuantity = 20, maxGroups = 8, maxChoices = 24;
// Count the compact command after decoding, not JS code units or a partial
// edition. The future HTTP route must separately cap incoming wire bytes.
const utf8 = new TextEncoder();
function fits(command:MenuPublishV1|MenuLineV1):boolean {
  const limit = 'kind' in command ? 128*1024 : 32*1024;
  return utf8.encode(JSON.stringify(command)).byteLength<=limit;
}
function shape(input:unknown, names:string[]):input is Record<string,unknown> {
  return !!input && typeof input === 'object' && Object.getPrototypeOf(input) === Object.prototype &&
    Reflect.ownKeys(input).length === names.length && names.every(key => Object.hasOwn(input,key));
}
function id(x:unknown):x is string {
  return typeof x === 'string' && /^[a-z][a-z0-9_-]{0,47}$/.test(x);
}
function token(x:unknown):x is string {
  return typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
}
function integer(x:unknown, min:number, max:number):x is number {
  return typeof x === 'number' && Number.isSafeInteger(x) && x>=min && x<=max;
}
function local(value:unknown, length=80) {
  const valid = (s:unknown):s is string => typeof s==='string' && s.length<=length && !!s.trim() &&
    !/[<>\uD800-\uDFFF\u202A-\u202E\u2066-\u2069]/u.test(s) && [...s].every(c=>c.charCodeAt(0)>=32);
  return shape(value,['en','ar']) && valid(value.en) && valid(value.ar) ? {en:value.en, ar:value.ar} : null;
}
function media(value:unknown, allowed:ReadonlySet<string>|null) {
  if (value === null) return null;
  if (!shape(value,['key','alt']) || !id(value.key) || (allowed!==null && !allowed.has(value.key))) return;
  const alt = local(value.alt,160);
  return alt ? {key:value.key,alt} : undefined;
}
function stock(value:unknown):value is Item['availability'] {
  return value==='hidden' || value==='listed' || value==='paused' || value==='out_of_stock';
}
function list<T>(input:unknown, limit:number, parse:(raw:unknown)=>T|null, key:(value:T)=>string):T[]|null {
  if (!Array.isArray(input) || input.length>limit) return null;
  const seen = new Set<string>(), result:T[] = [];
  for (const raw of input) {
    const row = parse(raw);
    if (row===null || seen.has(key(row))) return null;
    seen.add(key(row));
    result.push(row);
  }
  return result;
}
function choice(raw:unknown):Choice|null {
  if (!shape(raw,['choiceId','title','unitPriceMinor','maxQuantity','availability'])) return null;
  const title = local(raw.title);
  if (!id(raw.choiceId) || !title || !integer(raw.unitPriceMinor,0,1_000_000_000) ||
      !integer(raw.maxQuantity,1,maxQuantity) || !stock(raw.availability)) return null;
  return {choiceId:raw.choiceId,title,unitPriceMinor:raw.unitPriceMinor,maxQuantity:raw.maxQuantity,availability:raw.availability};
}
function group(raw:unknown):Group|null {
  if (!shape(raw,['groupId','title','min','max','choices'])) return null;
  const title = local(raw.title);
  if (!id(raw.groupId) || !title || !integer(raw.max,1,maxQuantity) || !integer(raw.min,0,raw.max)) return null;
  const choices = list(raw.choices,maxChoices,choice,c=>c.choiceId);
  // Out-of-stock options can be restored. Reject structurally impossible
  // groups, not temporary stock shortages.
  if (!choices || choices.reduce((n,c)=>n+c.maxQuantity,0)<raw.max) return null;
  return {groupId:raw.groupId,title,min:raw.min,max:raw.max,choices};
}

function parse(raw:unknown, allowed:ReadonlySet<string>|null):MenuEditionV1|null {
  if (!shape(raw,['venueId','title','description','cuisine','image','opens','closes','currency','availability','categories'])) return null;
  const {venueId,opens,closes,currency,availability}=raw;
  const title=local(raw.title), description=local(raw.description,360), cuisine=local(raw.cuisine), image=media(raw.image,allowed);
  if (!id(venueId) || !title || !description || !cuisine || image===undefined ||
      !integer(opens,0,1439) || !integer(closes,1,1440) || opens===closes ||
      (currency!=='JOD' && currency!=='USD' && currency!=='AED') || !stock(availability) || availability==='out_of_stock') return null;

  const items = new Set<string>();
  let choices = 0;
  function item(input:unknown):Item|null {
    if (!shape(input,['itemId','title','description','dietary','image','unitPriceMinor','maxQuantity','availability','groups'])) return null;
    const {itemId,unitPriceMinor,availability}=input;
    const title=local(input.title), description=local(input.description,360), dietary=local(input.dietary,240), image=media(input.image,allowed);
    if (!id(itemId) || items.has(itemId) || items.size>=128 || !title || !description || !dietary ||
        image===undefined || !integer(unitPriceMinor,0,1_000_000_000) || !integer(input.maxQuantity,1,maxQuantity) ||
        !stock(availability)) return null;
    items.add(itemId);
    const groups = list(input.groups,maxGroups,group,g=>g.groupId);
    if (!groups) return null;
    choices += groups.reduce((n,g)=>n+g.choices.length,0);
    if (choices>512) return null;
    return {itemId,title,description,dietary,image,unitPriceMinor,maxQuantity:input.maxQuantity,availability,groups};
  }
  function category(input:unknown):Category|null {
    if (!shape(input,['categoryId','title','items']) || !id(input.categoryId)) return null;
    const title=local(input.title), rows=list(input.items,128,item,i=>i.itemId);
    return title && rows ? {categoryId:input.categoryId,title,items:rows} : null;
  }
  const categories = list(raw.categories,16,category,c=>c.categoryId);
  return categories ? {venueId,title,description,cuisine,image,opens,closes,currency,availability,categories} : null;
}

// Structural decoding of already stored editions, not permission to publish.
// A later media withdrawal must not make an old edition impossible to read.
export function parseMenuEdition(raw:unknown) { return parse(raw,null); }
export function parseMenuPublish(raw:unknown, images:ReadonlySet<string>):MenuPublishV1|null {
  // Only an explicitly supplied registry may approve new publications.
  if (typeof images?.has!=='function' || !shape(raw,['kind','expectedRevision','menu']) || raw.kind!=='publish' ||
      !integer(raw.expectedRevision,0,Number.MAX_SAFE_INTEGER-1)) return null;
  const menu=parse(raw.menu,images);
  if (!menu) return null;
  const command:MenuPublishV1 = {kind:'publish',expectedRevision:raw.expectedRevision,menu};
  return fits(command) ? command : null;
}

export type MenuFacts = Readonly<{
  timeZone:string; now:number; expiresAt:number; coverageUntil:number;
  currency:MenuEditionV1['currency']; reviewRevision:string; images:ReadonlySet<string>;
}>;

function visibleItem(item:Item, images:ReadonlySet<string>):PublicItem[] {
  const {availability,image,groups,...fields}=item;
  if (availability==='hidden') return [];
  let possible=true;
  const publicGroups = groups.flatMap(({choices,...group})=>{
    const offered=choices.flatMap(({availability,...rest})=>{
      if (availability==='hidden') return [];
      const status = availability==='listed' ? 'available' as const : availability;
      return [{...rest,status}];
    });
    if (offered.reduce((n,c)=>n+(c.status==='available'?c.maxQuantity:0),0)<group.min) possible=false;
    return offered.length ? [{...group,choices:offered}] : [];
  });
  const status = availability!=='listed' ? availability : possible?'available':'option_unavailable';
  return [{...fields,image:image&&images.has(image.key)?image:null,status,groups:publicGroups}];
}

// Caller supplies the locked, effective property facts and a current scoped
// edition. No wall clock, login or provider identity comes from the form.
export function display(edition:MenuEditionV1,facts:MenuFacts,open:boolean|null):
  GuestMenuV1 | Readonly<{kind:'not_offered'|'unavailable'}> {
  const {availability,categories,image,...venue}=edition;
  const {now,expiresAt,coverageUntil,timeZone,reviewRevision}=facts;
  // No registry means no usable media, not a reason to hide text or prices.
  const images=typeof facts.images?.has==='function' ? facts.images : new Set<string>();
  if (open===null || !token(reviewRevision) || ![now,expiresAt,coverageUntil].every(Number.isSafeInteger) ||
      now<0 || now>=expiresAt || coverageUntil<0) return {kind:'unavailable'};
  if (availability==='hidden' || venue.currency!==facts.currency) return {kind:'not_offered'};
  const status = availability==='paused'?'paused':!open?'closed':now<coverageUntil?'open':'no_coverage';
  const visible=categories.flatMap(({items,...category})=>{
    const offered=items.flatMap(item=>visibleItem(item,images));
    return offered.length?[{...category,items:offered}]:[];
  });
  return {version:1,kind:'menu',serverNow:now,expiresAt,timeZone,reviewRevision,
    menu:{...venue,image:image&&images.has(image.key)?image:null,status,categories:visible}};
}

function selection(raw:unknown):Quantity|null {
  if (!shape(raw,['groupId','choiceId','quantity']) || !id(raw.groupId) ||
      !id(raw.choiceId) || !integer(raw.quantity,1,maxQuantity)) return null;
  return {groupId:raw.groupId,choiceId:raw.choiceId,quantity:raw.quantity};
}

// Never accept a serialized view from the browser. Re-project inside the
// authorized transaction before validation. This is not a reservation,
// price calculation, or approval to commit an order.
export function selectMenuLine(current:GuestMenuV1, raw:unknown):MenuSelectionV1 {
  const {menu}=current;
  if (!shape(raw,['venueId','itemId','reviewRevision','quantity','options']) || raw.venueId!==menu.venueId ||
      !id(raw.itemId) || !token(raw.reviewRevision) || !integer(raw.quantity,1,maxQuantity)) return {kind:'invalid'};
  const options=list(raw.options,maxGroups*maxChoices,selection,s=>s.groupId+':'+s.choiceId);
  if (!options) return {kind:'invalid'};
  const command:MenuLineV1={venueId:menu.venueId,itemId:raw.itemId,
    reviewRevision:raw.reviewRevision,quantity:raw.quantity,options};
  if (!fits(command)) return {kind:'invalid'};
  if (raw.reviewRevision!==current.reviewRevision) return {kind:'review_required'};
  if (menu.status!=='open') return {kind:'unavailable'};
  const item=menu.categories.flatMap(c=>c.items).find(i=>i.itemId===raw.itemId);
  if (!item || raw.quantity>item.maxQuantity) return {kind:'invalid'};
  if (item.status!=='available') return {kind:'unavailable'};

  const counts=new Map<string,number>();
  for (const pick of options) {
    const group=item.groups.find(g=>g.groupId===pick.groupId);
    const choice=group?.choices.find(c=>c.choiceId===pick.choiceId);
    if (!choice || pick.quantity>choice.maxQuantity) return {kind:'invalid'};
    if (choice.status!=='available') return {kind:'unavailable'};
    counts.set(pick.groupId,(counts.get(pick.groupId)??0)+pick.quantity);
  }
  for (const group of item.groups) {
    const count=counts.get(group.groupId)??0;
    if (count<group.min || count>group.max) return {kind:'invalid'};
  }
  return {kind:'available',selection:command};
}
