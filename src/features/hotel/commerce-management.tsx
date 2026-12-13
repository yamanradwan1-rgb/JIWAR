import { cloneElement, useId, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { BedDouble, ChevronDown, Clock3, MapPin, Pencil, Plus, Trash2, Utensils, Waves } from 'lucide-react';
import { Badge, Button, Card, Drawer, ImageFallback, SearchField, StatCard, Tabs } from '@/components';
import { departments } from '@/fixtures/shared';
import { departmentIds } from '@/fixtures/hotel';
import { formatMoney } from '@/lib/format';
import { getPersistenceError, makeId, saveLocation, saveVenue, useCommerce, venueOpen } from '@/features/hotel-commerce/store';
import type { DeliveryPoint, DeliveryZone, DestinationKind, HotelDiningVenue, MenuCategory, MenuItem, MenuModifier, ServiceLocation, TimeWindow } from '@/features/hotel-commerce/types';
import type { DepartmentId, LocalizedText } from '@/types';
import { DepartmentLabel, HotelEmpty, HotelHeader, l, useHotel } from './common';
import './hotel-commerce.css';

const kinds: DestinationKind[] = ['room', 'pool', 'beach'];
const kindNames = { room: l('Room', 'الغرفة'), pool: l('Pool', 'المسبح'), beach: l('Beach', 'الشاطئ') };
const pointNames = { lounger: l('Lounger', 'كرسي استلقاء'), table: l('Table', 'طاولة'), cabana: l('Cabana', 'كابانا'), seat: l('Seat', 'مقعد') };
const settlementNames = { hotel: l('Settle directly with hotel', 'التسوية مباشرة مع الفندق'), delivery: l('Settle on delivery', 'التسوية عند التسليم'), 'room-account': l('Room account', 'حساب الغرفة') };
const days = [l('Sun', 'أحد'), l('Mon', 'اثن'), l('Tue', 'ثلا'), l('Wed', 'أرب'), l('Thu', 'خمي'), l('Fri', 'جمع'), l('Sat', 'سبت')];
const defaultWindow = (): TimeWindow => ({ start: '07:00', end: '23:00', weekdays: [0, 1, 2, 3, 4, 5, 6] });
const blank = () => l('', '');
const hasName = (value: LocalizedText) => Boolean(value.en.trim() && value.ar.trim());
const toggle = <T,>(values: T[], item: T): T[] => values.includes(item) ? values.filter(x => x !== item) : [...values, item];
const replace = <T extends { id: string },>(values: T[], item: T) => values.map(x => x.id === item.id ? item : x);
const matches = (query: string, ...values: string[]) => values.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
const imageOptions = [
  ['/images/guest/dining.webp', l('Dining room', 'قاعة الطعام')],
  ['/images/guest/breakfast.webp', l('Breakfast', 'الإفطار')],
  ['/images/guest/coffee.webp', l('Coffee', 'القهوة')],
  ['/images/guest/mezze.webp', l('Mezze', 'المقبلات')],
  ['/images/restaurant/grill.jpg', l('Grilled food', 'المشويات')],
  ['/images/restaurant/mezze.jpg', l('Shared dishes', 'أطباق للمشاركة')],
  ['/images/guest/birthday-cake.webp', l('Dessert', 'الحلويات')],
  ['/images/hilton-preview/spectrum.webp', l('Spectrum reference', 'مرجع سبيكتروم')],
  ['/images/hilton-preview/bacchus.webp', l('Bacchus reference', 'مرجع باخوس')],
  ['/images/hilton-preview/pool-bar.webp', l('Pool bar reference', 'مرجع بار المسبح')],
  ['/images/hilton-preview/beach-bar.webp', l('Beach bar reference', 'مرجع بار الشاطئ')],
] as const;

function Field({ label, children }: { label: string; children: ReactElement<{id?:string}> }) {
  const id=useId();
  return <div className="hc-field"><label htmlFor={id}>{label}</label>{cloneElement(children,{id})}</div>;
}
function TextField({ label, value, onChange, multiline = false, lang }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean; lang?: 'en' | 'ar' }) {
  return <Field label={label}>{multiline ? <textarea className="ji-input" rows={2} lang={lang} dir={lang === 'ar' ? 'rtl' : lang === 'en' ? 'ltr' : 'auto'} value={value} onChange={e => onChange(e.target.value)} /> : <input className="ji-input" lang={lang} dir={lang === 'ar' ? 'rtl' : lang === 'en' ? 'ltr' : 'auto'} value={value} onChange={e => onChange(e.target.value)} />}</Field>;
}
function Bilingual({ label, value, onChange, multiline = false }: { label: string; value: LocalizedText; onChange: (v: LocalizedText) => void; multiline?: boolean }) {
  const { tr } = useHotel();
  return <div className="hc-fields"><TextField label={label + ' · ' + tr('English', 'الإنجليزية')} lang="en" value={value.en} onChange={en => onChange({ ...value, en })} multiline={multiline}/><TextField label={label + ' · ' + tr('Arabic', 'العربية')} lang="ar" value={value.ar} onChange={ar => onChange({ ...value, ar })} multiline={multiline}/></div>;
}
function NumberField({ label, value, onChange, scale = 1, max = 1000000 }: { label: string; value: number; onChange: (n: number) => void; scale?: number; max?: number }) {
  return <Field label={label}><input className="ji-input" dir="ltr" type="number" min={0} max={max / scale} step={1 / scale} value={Number.isFinite(value) ? value / scale : ''} onChange={e => onChange(e.target.value === '' ? NaN : Math.round(e.target.valueAsNumber * scale))}/></Field>;
}
function Check({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="hc-check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span>{label}</span></label>;
}
function DestinationFields({ value, onChange, allowed = kinds }: { value: DestinationKind[]; onChange: (v: DestinationKind[]) => void; allowed?: DestinationKind[] }) {
  const { t, tr, profileId } = useHotel();
  return <fieldset className="hc-fieldset"><legend>{tr('Delivery destinations', 'وجهات التوصيل')}</legend><div className="hc-checks">{allowed.filter(kind=>profileId==='dead-sea'||kind!=='beach').map(kind => <Check key={kind} label={t(kindNames[kind])} checked={value.includes(kind)} onChange={() => onChange(toggle(value, kind))}/>)}</div></fieldset>;
}
function DepartmentField({ value, onChange, optional = false }: { value?: DepartmentId; onChange: (v?: DepartmentId) => void; optional?: boolean }) {
  const { t, tr } = useHotel();
  return <Field label={tr('Responsible department', 'القسم المسؤول')}><select className="ji-input" value={value ?? ''} onChange={e => onChange(e.target.value ? e.target.value as DepartmentId : undefined)}>{optional && <option value="">{tr('Use venue department', 'استخدام قسم المطعم')}</option>}{departmentIds.map(id => <option key={id} value={id}>{t(departments[id])}</option>)}</select></Field>;
}
function WindowFields({ value, onChange }: { value: TimeWindow; onChange: (v: TimeWindow) => void }) {
  const { t, tr } = useHotel();
  return <fieldset className="hc-fieldset"><legend>{tr('Service hours · Jordan time', 'ساعات الخدمة · توقيت الأردن')}</legend><div className="hc-fields"><Field label={tr('Opens', 'يفتح')}><input className="ji-input" type="time" value={value.start} onChange={e => onChange({ ...value, start: e.target.value })}/></Field><Field label={tr('Closes', 'يغلق')}><input className="ji-input" type="time" value={value.end} onChange={e => onChange({ ...value, end: e.target.value })}/></Field></div><div className="hc-checks">{days.map((day, i) => <Check key={i} label={t(day)} checked={value.weekdays.includes(i)} onChange={() => onChange({ ...value, weekdays: toggle(value.weekdays, i).sort() })}/>)}</div><div className="hc-fields"><Field label={tr('From date (optional)', 'من تاريخ (اختياري)')}><input className="ji-input" type="date" value={value.from?.slice(0, 10) ?? ''} onChange={e => onChange({ ...value, from: e.target.value || undefined })}/></Field><Field label={tr('Until date (optional)', 'إلى تاريخ (اختياري)')}><input className="ji-input" type="date" value={value.until?.slice(0, 10) ?? ''} onChange={e => onChange({ ...value, until: e.target.value || undefined })}/></Field></div></fieldset>;
}
const validWindow = (w: TimeWindow) => /^([01]\d|2[0-3]):[0-5]\d$/.test(w.start) && (w.end==='24:00'||/^([01]\d|2[0-3]):[0-5]\d$/.test(w.end)) && w.start!==w.end && w.weekdays.length > 0 && (!w.from || !w.until || w.from <= w.until);
const validNumber = (n: number, max = 1000000) => Number.isSafeInteger(n) && n >= 0 && n <= max;
function PersistenceNotice() {
  const {tr}=useHotel();
  return getPersistenceError()?<p className="hc-error" role="alert">{tr('Changes are active for this session but browser storage is unavailable. They may be lost on refresh.','التغييرات مفعّلة في الجلسة الحالية لكن تخزين المتصفح غير متاح، وقد تُفقد عند التحديث.')}</p>:null;
}
function ArtworkField({ value, onChange, alt }: { value: string; onChange: (v: string) => void; alt: string }) {
  const { t, tr } = useHotel();
  const id = useId();
  const [error, setError] = useState('');
  const known = imageOptions.some(([src]) => src === value);
  return <div className="hc-artwork"><ImageFallback src={value} alt={alt}/><div className="hc-form"><Field label={tr('Image', 'الصورة')}><select className="ji-input" value={known ? value : '__current'} onChange={e => { if(e.target.value !== '__current') onChange(e.target.value); }}><option value="__current">{tr('Current image / uploaded file', 'الصورة الحالية / ملف محلي')}</option>{imageOptions.map(([src, label]) => <option key={src} value={src}>{t(label)}</option>)}</select></Field><label className="hc-field" htmlFor={id}><span>{tr('Choose local image (max 350 KB)', 'اختر صورة محلية (350 كيلوبايت كحد أقصى)')}</span></label><input id={id} className="ji-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 350 * 1024) {setError(tr('Choose a PNG, JPEG or WebP under 350 KB.', 'اختر PNG أو JPEG أو WebP بحجم أقل من 350 كيلوبايت.')); return;}
    const reader = new FileReader(); reader.onload = () => {if (typeof reader.result === 'string') {onChange(reader.result); setError('');}}; reader.onerror = () => setError(tr('Unable to read image.', 'تعذرت قراءة الصورة.')); reader.readAsDataURL(file);
  }}/>{error && <p className="hc-error" role="alert">{error}</p>}</div></div>;
}

const newVenue = (): HotelDiningVenue => ({ id: makeId('venue'), name: blank(), description: blank(), cuisine: blank(), image: '/images/guest/dining.webp', department: 'food-beverage', hours: defaultWindow(), enabled: true, destinations: ['room'], categories: [], items: [], prepMinutes: 20, deliveryMinutes: 10, taxBps: 0, serviceBps: 0, settlement: 'hotel', allowCancel: true });
const newCategory = (): MenuCategory => ({ id: makeId('category'), name: blank() });
const newItem = (categoryId: string, destinations: DestinationKind[]): MenuItem => ({ id: makeId('item'), categoryId, name: blank(), description: blank(), priceMinor: 0, image: '/images/guest/mezze.webp', available: true, dietary: blank(), destinations: [...destinations], modifiers: [] });
const newModifier = (): MenuModifier => ({ id: makeId('modifier'), name: blank(), priceMinor: 0 });

function ItemFields({ item, venue, onChange, onRemove }: { item: MenuItem; venue: HotelDiningVenue; onChange: (v: MenuItem) => void; onRemove: () => void }) {
  const { t, tr, locale } = useHotel();
  const [initiallyOpen]=useState(!item.name.en);
  return <details className="hc-editor-details" open={initiallyOpen || undefined}><summary><ImageFallback src={item.image} alt=""/><span><strong>{t(item.name) || tr('New menu item', 'صنف جديد')}</strong><small>{formatMoney(Number.isFinite(item.priceMinor) ? item.priceMinor : 0, locale)} · {item.available ? tr('Available', 'متاح') : tr('Unavailable', 'غير متاح')}</small></span><ChevronDown size={18}/></summary><div className="hc-editor-body">
    <Bilingual label={tr('Item name', 'اسم الصنف')} value={item.name} onChange={name => onChange({ ...item, name })}/>
    <Bilingual label={tr('Description', 'الوصف')} value={item.description} onChange={description => onChange({ ...item, description })} multiline/>
    <Bilingual label={tr('Dietary / allergens', 'الحمية / مسببات الحساسية')} value={item.dietary} onChange={dietary => onChange({ ...item, dietary })}/>
    <div className="hc-fields"><Field label={tr('Category', 'الفئة')}><select className="ji-input" value={item.categoryId} onChange={e => onChange({ ...item, categoryId: e.target.value })}>{venue.categories.map(c => <option key={c.id} value={c.id}>{t(c.name) || tr('Unnamed category', 'فئة بدون اسم')}</option>)}</select></Field><NumberField label={tr('Price (JOD)', 'السعر (دينار)')} value={item.priceMinor} scale={1000} onChange={priceMinor => onChange({ ...item, priceMinor })}/></div>
    <ArtworkField value={item.image} onChange={image => onChange({ ...item, image })} alt={t(item.name)}/>
    <Check label={tr('Available for ordering', 'متاح للطلب')} checked={item.available} onChange={available => onChange({ ...item, available })}/>
    <DestinationFields value={item.destinations} allowed={venue.destinations} onChange={destinations => onChange({ ...item, destinations })}/>
    <div className="hc-subhead"><h3>{tr('Modifiers / extras', 'الإضافات والخيارات')}</h3><Button size="sm" variant="secondary" icon={Plus} onClick={() => onChange({ ...item, modifiers: [...item.modifiers, newModifier()] })}>{tr('Add modifier', 'إضافة خيار')}</Button></div>
    {item.modifiers.map(m => <div key={m.id} className="hc-nested"><Bilingual label={tr('Modifier name', 'اسم الخيار')} value={m.name} onChange={name => onChange({ ...item, modifiers: replace(item.modifiers, { ...m, name }) })}/><div className="hc-inline-end"><NumberField label={tr('Extra price (JOD)', 'السعر الإضافي (دينار)')} scale={1000} value={m.priceMinor} onChange={priceMinor => onChange({ ...item, modifiers: replace(item.modifiers, { ...m, priceMinor }) })}/><Button variant="danger" size="sm" icon={Trash2} onClick={() => onChange({ ...item, modifiers: item.modifiers.filter(x => x.id !== m.id) })}>{tr('Remove modifier', 'حذف الخيار')}</Button></div></div>)}
    <Button variant="danger" size="sm" icon={Trash2} onClick={onRemove}>{tr('Remove item', 'حذف الصنف')}</Button>
  </div></details>;
}

function VenueEditor({ initial, onClose }: { initial: HotelDiningVenue; onClose: () => void }) {
  const { tr, t, profileId } = useHotel();
  const [draft, setDraft] = useState(() => structuredClone(initial));
  const [tab, setTab] = useState('venue');
  const [error, setError] = useState('');
  const update = (fields: Partial<HotelDiningVenue>) => {setDraft(d => ({ ...d, ...fields })); setError('');};
  function save() {
    if (!hasName(draft.name) || !hasName(draft.description) || !hasName(draft.cuisine) || !validWindow(draft.hours) || !draft.destinations.length || !validNumber(draft.taxBps, 10000) || !validNumber(draft.serviceBps, 10000) || !validNumber(draft.prepMinutes ?? 0, 1440) || !validNumber(draft.deliveryMinutes ?? 0, 1440)) {
      setTab('venue'); setError(tr('Complete bilingual venue details, valid hours, destinations and numeric settings.', 'أكمل بيانات المطعم باللغتين وساعات العمل والوجهات والإعدادات الرقمية الصحيحة.')); return;
    }
    if (draft.categories.some(c => !hasName(c.name)) || draft.items.some(i => !hasName(i.name) || !draft.categories.some(c => c.id === i.categoryId) || !validNumber(i.priceMinor) || !i.destinations.length || i.destinations.some(d => !draft.destinations.includes(d)) || i.modifiers.some(m => !hasName(m.name) || !validNumber(m.priceMinor)))) {
      setTab('menu'); setError(tr('Complete category, item and modifier names, valid prices, and destinations supported by the venue.', 'أكمل أسماء الفئات والأصناف والخيارات والأسعار الصحيحة ووجهات التوصيل المدعومة بالمطعم.')); return;
    }
    try {saveVenue(profileId, draft); onClose();} catch {setError(tr('Could not save. Check the configuration and available browser storage.', 'تعذّر الحفظ. تحقق من الإعدادات ومساحة التخزين في المتصفح.'));}
  }
  return <Drawer open onClose={onClose} className="hc-drawer" title={t(draft.name) || tr('New dining venue', 'مطعم جديد')} description={tr('Configure the venue and its guest-facing menu.', 'اضبط بيانات المطعم وقائمته الظاهرة للنزلاء.')} footer={<><Button variant="secondary" onClick={onClose}>{tr('Discard changes', 'إلغاء التغييرات')}</Button><Button onClick={save}>{tr('Save changes', 'حفظ التغييرات')}</Button></>}>
    <div className="hc-form"><Tabs value={tab} onChange={setTab} items={[{value:'venue',label:tr('Venue settings','إعدادات المطعم')},{value:'menu',label:tr('Menu & categories','القائمة والفئات'),count:draft.items.length}]}/>
      {error && <p className="hc-error" role="alert">{error}</p>}
      <PersistenceNotice/>
      {tab === 'venue' ? <>
        <Bilingual label={tr('Venue name', 'اسم المطعم')} value={draft.name} onChange={name => update({ name })}/>
        <Bilingual label={tr('Cuisine', 'نوع المطبخ')} value={draft.cuisine} onChange={cuisine => update({ cuisine })}/>
        <Bilingual label={tr('Description', 'الوصف')} value={draft.description} onChange={description => update({ description })} multiline/>
        <ArtworkField value={draft.image} alt={t(draft.name)} onChange={image => update({ image })}/>
        <Check label={tr('Venue enabled', 'المطعم مفعّل')} checked={draft.enabled} onChange={enabled => update({ enabled })}/>
        <DepartmentField value={draft.department} onChange={department => {if(department)update({department});}}/>
        <WindowFields value={draft.hours} onChange={hours => update({hours})}/>
        <DestinationFields value={draft.destinations} onChange={destinations => update({destinations,items:draft.items.map(i=>({...i,destinations:i.destinations.filter(d=>destinations.includes(d))}))})}/>
        <div className="hc-fields"><NumberField label={tr('Preparation (minutes)', 'التجهيز (دقائق)')} value={draft.prepMinutes ?? 0} max={1440} onChange={prepMinutes => update({prepMinutes})}/><NumberField label={tr('Delivery (minutes)', 'التوصيل (دقائق)')} value={draft.deliveryMinutes ?? 0} max={1440} onChange={deliveryMinutes => update({deliveryMinutes})}/><NumberField label={tr('Tax (%)', 'الضريبة (%)')} value={draft.taxBps} max={10000} scale={100} onChange={taxBps => update({taxBps})}/><NumberField label={tr('Service charge (%)', 'رسوم الخدمة (%)')} value={draft.serviceBps} max={10000} scale={100} onChange={serviceBps => update({serviceBps})}/></div>
        <Field label={tr('Settlement', 'التسوية')}><select className="ji-input" value={draft.settlement} onChange={e => update({settlement:e.target.value as HotelDiningVenue['settlement']})}>{Object.entries(settlementNames).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></Field>
        <Check label={tr('Allow guest cancellation before preparation', 'السماح للنزيل بالإلغاء قبل التجهيز')} checked={draft.allowCancel} onChange={allowCancel => update({allowCancel})}/>
      </> : <>
        <div className="hc-subhead"><h3>{tr('Menu categories', 'فئات القائمة')}</h3><Button size="sm" variant="secondary" icon={Plus} onClick={() => update({categories:[...draft.categories,newCategory()]})}>{tr('Add category', 'إضافة فئة')}</Button></div>
        {!draft.categories.length && <p className="hc-hint">{tr('Create a category before adding menu items.', 'أنشئ فئة قبل إضافة أصناف القائمة.')}</p>}
        {draft.categories.map(c => <div className="hc-nested" key={c.id}><Bilingual label={tr('Category name', 'اسم الفئة')} value={c.name} onChange={name=>update({categories:replace(draft.categories,{...c,name})})}/><div className="hc-subhead"><small>{draft.items.some(i=>i.categoryId===c.id)?tr('Move or remove its items before deleting this category.','انقل أصنافها أو احذفها قبل حذف الفئة.'):tr('No items in this category','لا أصناف في هذه الفئة')}</small><Button variant="danger" size="sm" icon={Trash2} disabled={draft.items.some(i=>i.categoryId===c.id)} onClick={()=>update({categories:draft.categories.filter(x=>x.id!==c.id)})}>{tr('Remove category','حذف الفئة')}</Button></div></div>)}
        <div className="hc-subhead"><h3>{tr('Menu items','أصناف القائمة')}</h3><Button size="sm" icon={Plus} disabled={!draft.categories.length} onClick={()=>update({items:[...draft.items,newItem(draft.categories[0].id,draft.destinations)]})}>{tr('Add item','إضافة صنف')}</Button></div>
        {draft.items.map(item=><ItemFields key={item.id} venue={draft} item={item} onChange={next=>update({items:replace(draft.items,next)})} onRemove={()=>update({items:draft.items.filter(x=>x.id!==item.id)})}/>)}
      </>}
    </div>
  </Drawer>;
}

export function DiningManagement() {
  const {tr,t,profileId,number,locale}=useHotel();
  const data=useCommerce(profileId);
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('all');
  const [draft,setDraft]=useState<HotelDiningVenue|null>(null);
  const [error,setError]=useState('');
  const venues=data.venues.filter(v=>matches(search,v.name.en,v.name.ar,v.cuisine.en,v.cuisine.ar)&&(filter==='all'||v.enabled===(filter==='enabled')));
  return <><HotelHeader title={l('Hotel dining','مطاعم الفندق')} subtitle={l('Manage hotel-operated dining, menus and guest delivery availability.','إدارة مطاعم الفندق وقوائم الطعام وتوفر التوصيل للنزلاء.')} actions={<Button icon={Plus} onClick={()=>setDraft(newVenue())}>{tr('Add venue','إضافة مطعم')}</Button>}/>
    <div className="hc-stat-grid"><StatCard label={tr('Dining venues','المطاعم')} value={number(data.venues.length)} icon={Utensils}/><StatCard label={tr('Open now','مفتوحة الآن')} value={number(data.venues.filter(v=>venueOpen(v,data.now)).length)} icon={Clock3}/><StatCard label={tr('Available menu items','الأصناف المتاحة')} value={number(data.venues.filter(v=>v.enabled).reduce((sum,v)=>sum+v.items.filter(i=>i.available).length,0))}/></div>
    <PersistenceNotice/>
    <Card className="hc-list"><div className="hc-toolbar"><SearchField value={search} onChange={e=>setSearch(e.target.value)} placeholder={tr('Search venue or cuisine…','ابحث عن مطعم أو نوع مطبخ…')}/><Tabs value={filter} onChange={setFilter} items={[{value:'all',label:tr('All','الكل')},{value:'enabled',label:tr('Enabled','مفعّلة')},{value:'disabled',label:tr('Disabled','متوقفة')}]}/></div>
      {error && <p className="hc-error" role="alert">{error}</p>}
      {!venues.length?<HotelEmpty onReset={()=>{setSearch('');setFilter('all');}}/>:<div className="hc-venue-grid">{venues.map(v=><article key={v.id} className="hc-venue-card"><ImageFallback src={v.image} alt={t(v.name)}/><div className="hc-card-body"><div className="hc-subhead"><Badge tone={venueOpen(v,data.now)?'success':'neutral'} dot>{!v.enabled?tr('Disabled','متوقف'):venueOpen(v,data.now)?tr('Open now','مفتوح الآن'):tr('Closed now','مغلق الآن')}</Badge><DepartmentLabel id={v.department}/></div><h2>{t(v.name)}</h2><p>{t(v.cuisine)} · <bdi>{v.hours.start}–{v.hours.end}</bdi></p><div className="hc-tags">{v.destinations.map(kind=><Badge key={kind}>{t(kindNames[kind])}</Badge>)}</div><div className="hc-menu-summary"><strong>{number(v.categories.length)} {tr('categories','فئات')} · {number(v.items.length)} {tr('items','أصناف')}</strong>{v.items.slice(0,3).map(i=><div key={i.id}><span>{t(i.name)}</span><span>{formatMoney(i.priceMinor,locale)} · {i.available?tr('Available','متاح'):tr('Unavailable','غير متاح')}</span></div>)}</div><div className="hotel-action-row"><Button variant="secondary" size="sm" icon={Pencil} onClick={()=>setDraft(v)}>{tr('Edit venue & menu','تعديل المطعم والقائمة')}</Button><Button variant="ghost" size="sm" onClick={()=>{try{saveVenue(profileId,{...v,enabled:!v.enabled});setError('');}catch{setError(tr('Could not update venue.','تعذّر تحديث المطعم.'));}}}>{v.enabled?tr('Disable','إيقاف'):tr('Enable','تفعيل')}</Button></div></div></article>)}</div>}
    </Card>{draft&&<VenueEditor key={draft.id} initial={draft} onClose={()=>setDraft(null)}/>}</>;
}

const newLocation=():ServiceLocation=>({id:makeId('location'),kind:'pool',name:blank(),active:true,zones:[]});
const newZone=():DeliveryZone=>({id:makeId('zone'),name:blank(),active:true,hours:defaultWindow(),venueIds:[],points:[]});
const newPoint=():DeliveryPoint=>({id:makeId('point'),name:blank(),kind:'lounger',active:true});
const kindIcons={room:BedDouble,pool:Waves,beach:MapPin};

function ZoneFields({ zone, venues, onChange, onRemove }: { zone: DeliveryZone; venues: HotelDiningVenue[]; onChange:(v:DeliveryZone)=>void; onRemove:()=>void }) {
  const {tr,t}=useHotel();
  const [initiallyOpen]=useState(!zone.name.en);
  return <details className="hc-editor-details" open={initiallyOpen||undefined}><summary><MapPin size={20}/><span><strong>{t(zone.name)||tr('New zone','منطقة جديدة')}</strong><small>{zone.points.length} {tr('delivery points','نقاط توصيل')}</small></span><ChevronDown size={18}/></summary><div className="hc-editor-body">
    <Bilingual label={tr('Zone name','اسم المنطقة')} value={zone.name} onChange={name=>onChange({...zone,name})}/>
    <Check label={tr('Zone active','المنطقة مفعّلة')} checked={zone.active} onChange={active=>onChange({...zone,active})}/>
    <DepartmentField optional value={zone.department} onChange={department=>onChange({...zone,department})}/>
    <WindowFields value={zone.hours} onChange={hours=>onChange({...zone,hours})}/>
    <fieldset className="hc-fieldset"><legend>{tr('Venues serving this zone','المطاعم التي تخدم المنطقة')}</legend><small>{tr('No selected venues means all compatible venues can serve this zone. Disable the zone to stop delivery.','عدم اختيار مطاعم يعني السماح لجميع المطاعم المتوافقة بخدمة هذه المنطقة. أوقف المنطقة لإيقاف التوصيل.')}</small>{!venues.length?<small>{tr('No compatible venues. Enable the delivery destination in a venue first.','لا مطاعم متوافقة. فعّل وجهة التوصيل في أحد المطاعم أولاً.')}</small>:<div className="hc-checks">{venues.map(v=><Check key={v.id} label={t(v.name)} checked={zone.venueIds.includes(v.id)} onChange={()=>onChange({...zone,venueIds:toggle(zone.venueIds,v.id)})}/>)}</div>}</fieldset>
    <div className="hc-subhead"><h3>{tr('Delivery points','نقاط التوصيل')}</h3><Button size="sm" variant="secondary" icon={Plus} onClick={()=>onChange({...zone,points:[...zone.points,newPoint()]})}>{tr('Add point','إضافة نقطة')}</Button></div>
    {zone.points.map(point=><div className="hc-nested" key={point.id}><Bilingual label={tr('Point name / number','اسم / رقم النقطة')} value={point.name} onChange={name=>onChange({...zone,points:replace(zone.points,{...point,name})})}/><Field label={tr('Point type','نوع النقطة')}><select className="ji-input" value={point.kind} onChange={e=>onChange({...zone,points:replace(zone.points,{...point,kind:e.target.value as DeliveryPoint['kind']})})}>{Object.entries(pointNames).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></Field><div className="hc-subhead"><Check label={tr('Point active','النقطة مفعّلة')} checked={point.active} onChange={active=>onChange({...zone,points:replace(zone.points,{...point,active})})}/><Button size="sm" variant="danger" icon={Trash2} onClick={()=>onChange({...zone,points:zone.points.filter(p=>p.id!==point.id)})}>{tr('Remove point','حذف النقطة')}</Button></div></div>)}
    <Button size="sm" variant="danger" icon={Trash2} onClick={onRemove}>{tr('Remove zone','حذف المنطقة')}</Button>
  </div></details>;
}
function LocationEditor({initial,venues,onClose}:{initial:ServiceLocation;venues:HotelDiningVenue[];onClose:()=>void}) {
  const {tr,t,profileId}=useHotel();
  const [draft,setDraft]=useState(()=>structuredClone(initial));
  const [error,setError]=useState('');
  const compatible=venues.filter(v=>v.destinations.includes(draft.kind));
  const update=(fields:Partial<ServiceLocation>)=>{setDraft(d=>({...d,...fields}));setError('');};
  function save(){
    if(!hasName(draft.name)||(profileId==='maison-noura'&&draft.kind==='beach')||draft.zones.some(z=>!hasName(z.name)||!validWindow(z.hours)||z.points.some(p=>!hasName(p.name)))){
      setError(tr('Complete bilingual names and valid service hours.','أكمل الأسماء باللغتين وساعات الخدمة الصحيحة.'));return;
    }
    try{saveLocation(profileId,draft);onClose();}catch{setError(tr('Could not save delivery location.','تعذّر حفظ موقع التوصيل.'));}
  }
  return <Drawer open className="hc-drawer" title={t(draft.name)||tr('New delivery location','موقع توصيل جديد')} onClose={onClose} description={tr('Configure the zones, delivery points and routing within this property.','اضبط المناطق ونقاط التوصيل وتوجيه الطلبات داخل الفندق.')} footer={<><Button variant="secondary" onClick={onClose}>{tr('Discard changes','إلغاء التغييرات')}</Button><Button onClick={save}>{tr('Save changes','حفظ التغييرات')}</Button></>}>
    <div className="hc-form">{error&&<p className="hc-error" role="alert">{error}</p>}<Bilingual label={tr('Location name','اسم الموقع')} value={draft.name} onChange={name=>update({name})}/><Field label={tr('Destination type','نوع الوجهة')}><select className="ji-input" value={draft.kind} onChange={e=>{const kind=e.target.value as DestinationKind;update({kind,zones:kind==='room'?[]:draft.zones.map(z=>({...z,venueIds:z.venueIds.filter(id=>venues.some(v=>v.id===id&&v.destinations.includes(kind)))}))});}}>{kinds.filter(k=>profileId==='dead-sea'||k!=='beach').map(k=><option key={k} value={k}>{t(kindNames[k])}</option>)}</select></Field><Check label={tr('Location active','الموقع مفعّل')} checked={draft.active} onChange={active=>update({active})}/>
      {draft.kind==='room'&&<p className="hc-hint">{tr('Room delivery uses the guest’s active room number.','التوصيل إلى الغرفة يستخدم رقم غرفة الإقامة النشطة للنزيل.')}</p>}
      {draft.kind!=='room'&&<div className="hc-subhead"><h3>{tr('Service zones','مناطق الخدمة')}</h3><Button size="sm" variant="secondary" icon={Plus} onClick={()=>update({zones:[...draft.zones,newZone()]})}>{tr('Add zone','إضافة منطقة')}</Button></div>}
      {draft.zones.map(z=><ZoneFields key={z.id} zone={z} venues={compatible} onChange={zone=>update({zones:replace(draft.zones,zone)})} onRemove={()=>update({zones:draft.zones.filter(x=>x.id!==z.id)})}/>)}
      {!draft.zones.length&&draft.kind!=='room'&&<p className="hc-hint">{tr('Add a zone with active delivery points and select the venues that serve it.','أضف منطقة ونقاط توصيل مفعّلة واختر المطاعم التي تخدمها.')}</p>}
    </div></Drawer>;
}
export function LocationsManagement(){
  const {tr,t,profileId,number}=useHotel();
  const data=useCommerce(profileId);
  const [search,setSearch]=useState('');
  const [draft,setDraft]=useState<ServiceLocation|null>(null);
  const [error,setError]=useState('');
  const locations=data.locations.filter(x=>matches(search,x.name.en,x.name.ar,kindNames[x.kind].en,kindNames[x.kind].ar));
  return <><HotelHeader title={l('Delivery locations','مواقع التوصيل')} subtitle={l('Configure where guests can receive hotel dining orders, with zone-level routing.','ضبط مواقع استلام طلبات مطاعم الفندق وتوجيهها حسب المنطقة.')} actions={<Button icon={Plus} onClick={()=>setDraft(newLocation())}>{tr('Add location','إضافة موقع')}</Button>}/>
    <div className="hc-stat-grid"><StatCard label={tr('Active locations','المواقع المفعّلة')} value={number(data.locations.filter(x=>x.active).length)} icon={MapPin}/><StatCard label={tr('Active zones','المناطق المفعّلة')} value={number(data.locations.filter(x=>x.active).reduce((n,x)=>n+x.zones.filter(z=>z.active).length,0))}/><StatCard label={tr('Active delivery points','نقاط التوصيل المفعّلة')} value={number(data.locations.filter(x=>x.active).reduce((n,x)=>n+x.zones.filter(z=>z.active).reduce((a,z)=>a+z.points.filter(p=>p.active).length,0),0))}/></div>
    <PersistenceNotice/>
    <Card className="hc-list"><div className="hc-toolbar"><SearchField value={search} onChange={e=>setSearch(e.target.value)} placeholder={tr('Search delivery locations…','ابحث عن مواقع التوصيل…')}/></div>{error&&<p role="alert" className="hc-error">{error}</p>}{!locations.length?<HotelEmpty onReset={()=>setSearch('')}/>:<div className="hc-location-grid">{locations.map(x=>{const Icon=kindIcons[x.kind];return <article className="hc-location-card" key={x.id}><div className="hc-subhead"><span className="hc-icon"><Icon size={24}/></span><Badge tone={x.active?'success':'neutral'} dot>{x.active?tr('Active','مفعّل'):tr('Inactive','متوقف')}</Badge></div><h2>{t(x.name)}</h2><p>{t(kindNames[x.kind])}</p><div className="hc-zone-summary">{x.zones.map(z=><div key={z.id}><div className="hc-subhead"><strong>{t(z.name)}</strong><Badge tone={z.active?'success':'neutral'}>{z.active?tr('Active','مفعّلة'):tr('Inactive','متوقفة')}</Badge></div><small>{number(z.points.filter(p=>p.active).length)} {tr('active points','نقاط مفعّلة')} · {number(z.venueIds.length)} {tr('venues','مطاعم')} · <bdi>{z.hours.start}–{z.hours.end}</bdi></small>{z.department&&<DepartmentLabel id={z.department}/>}</div>)}{!x.zones.length&&<p>{x.kind==='room'?tr('Guest room number','رقم غرفة النزيل'):tr('No service zones configured','لا مناطق خدمة مضبوطة')}</p>}</div><div className="hotel-action-row"><Button size="sm" variant="secondary" icon={Pencil} onClick={()=>setDraft(x)}>{tr('Edit location','تعديل الموقع')}</Button><Button size="sm" variant="ghost" onClick={()=>{try{saveLocation(profileId,{...x,active:!x.active});setError('');}catch{setError(tr('Could not update location.','تعذّر تحديث الموقع.'));}}}>{x.active?tr('Disable','إيقاف'):tr('Enable','تفعيل')}</Button></div></article>})}</div>}</Card>{draft&&<LocationEditor key={draft.id} initial={draft} venues={data.venues} onClose={()=>setDraft(null)}/>}</>;
}

