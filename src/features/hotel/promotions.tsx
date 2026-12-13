import { useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Archive, CalendarClock, ChartNoAxesCombined, Check, Copy, Eye, ImagePlus, Megaphone, MousePointerClick, Pause, Pencil, Play, Plus, Smartphone, TicketPercent, Upload } from 'lucide-react';
import { Button, Card, ConfirmDialog, Dialog, EmptyState, FormField, PageHeader, SearchField, StatCard, StatusChip } from '@/components';
import { services } from '@/fixtures/guest';
import { campaignState, eligibleCampaigns, getPersistenceError, getStay, makeId, offerAvailable, saveCampaign, useCommerce } from '@/features/hotel-commerce/store';
import type { Artwork, CampaignAction, CampaignType, DestinationKind, DiscountRule, HotelDiningVenue, PromotionCampaign, PropertyCommerce, TimeWindow } from '@/features/hotel-commerce/types';
import type { Locale, LocalizedText, Tone } from '@/types';
import { HotelSelect, l, useHotel } from './common';
import './hotel-promotions.css';

const types: Record<CampaignType, LocalizedText> = {
  announcement: l('Announcement','إعلان'), percentage: l('Percentage discount','خصم بالنسبة المئوية'),
  fixed: l('Fixed discount','خصم بقيمة ثابتة'), menu: l('Menu promotion','عرض قائمة الطعام'),
  service: l('Hotel service','خدمة فندقية'), event: l('Event','فعالية'), breakfast: l('Breakfast','إفطار'),
  upsell: l('Stay upgrade','ترقية الإقامة'), custom: l('Custom','عرض مخصص'),
};
const actions: Record<CampaignAction['kind'], LocalizedText> = {
  details:l('Promotion details','تفاصيل العرض'), venue:l('Dining venue','المطعم'),
  menu:l('Full menu','قائمة الطعام'), category:l('Menu category','فئة من قائمة الطعام'),
  items:l('Selected menu items','أصناف محددة'), service:l('Hotel service','خدمة فندقية'),
  'stay-service':l('Stay service','خدمة الإقامة'), information:l('Hotel information','معلومات الفندق'),
};
const stages: Record<PromotionCampaign['eligibility']['stage'], LocalizedText> = {
  active:l('Any active stay','أي إقامة نشطة'), 'first-day':l('First day of stay','اليوم الأول من الإقامة'),
  'before-morning':l('Before next morning','قبل صباح اليوم التالي'), 'before-checkout':l('Before checkout','قبل المغادرة'),
};
type EffectiveStatus=ReturnType<typeof campaignState>;
const states: Record<EffectiveStatus, LocalizedText> = {
  draft:l('Draft','مسودة'), scheduled:l('Scheduled','مجدول'), active:l('Visible now','ظاهر الآن'),
  paused:l('Paused','متوقف مؤقتاً'), expired:l('Expired','منتهي'), archived:l('Archived','مؤرشف'),
  ineligible:l('Not eligible','غير مؤهل'),
};
const tones:Record<EffectiveStatus,Tone>={draft:'neutral',scheduled:'info',active:'success',paused:'warning',expired:'neutral',archived:'neutral',ineligible:'warning'};
const weekdays = [l('Sun','أحد'),l('Mon','اثنين'),l('Tue','ثلاثاء'),l('Wed','أربعاء'),l('Thu','خميس'),l('Fri','جمعة'),l('Sat','سبت')];
const destinationNames:Record<DestinationKind,LocalizedText>={room:l('Room','الغرفة'),pool:l('Pool','المسبح'),beach:l('Beach','الشاطئ')};
const allDays=[0,1,2,3,4,5,6];
const emptyText=l('','');
const fullWindow=():TimeWindow=>({start:'00:00',end:'24:00',weekdays:[...allDays]});
const toggle=<T,>(values:T[],value:T):T[]=>values.includes(value)?values.filter(v=>v!==value):[...values,value];
function newCampaign():PromotionCampaign {
  return {id:makeId('campaign'),name:'',title:{...emptyText},description:{...emptyText},terms:{...emptyText},type:'announcement',status:'draft',priority:0,artwork:{},visibility:fullWindow(),availability:fullWindow(),eligibility:{stage:'active'},action:{kind:'details'}};
}
function newDiscount(kind:DiscountRule['kind']='percentage'):DiscountRule {
  return {kind,amount:kind==='percentage'?40:1000,venueIds:[],categoryIds:[],itemIds:[],destinations:[]};
}
function imageFor(c:PromotionCampaign,locale:Locale):Artwork|undefined {
  const preferred=c.artwork[locale],other=c.artwork[locale==='en'?'ar':'en'];
  return preferred?.src?preferred:other?.src?{src:other.src,alt:c.title[locale]||other.alt}:undefined;
}
function windowValid(w:TimeWindow) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(w.start)&&(w.end==='24:00'||/^([01]\d|2[0-3]):[0-5]\d$/.test(w.end))
    &&w.weekdays.length>0&&w.weekdays.every(day=>allDays.includes(day))&&(!w.from||!w.until||w.from<=w.until);
}
function metrics(data:PropertyCommerce,id:string) {
  const impressions=data.interactions.filter(i=>i.campaignId===id&&i.kind==='impression').length;
  const clicks=data.interactions.filter(i=>i.campaignId===id&&i.kind==='click').length;
  const orders=data.orders.filter(o=>o.campaignId===id||o.pricing.lines.some(line=>line.campaignId===id));
  const deliveredDiscount=orders.filter(o=>o.status==='delivered').reduce((sum,o)=>sum+o.pricing.lines.filter(line=>line.campaignId===id).reduce((total,line)=>total+line.discountMinor,0),0);
  return {impressions,clicks,orders:orders.length,deliveredDiscount};
}
function validate(c:PromotionCampaign,data:PropertyCommerce,complete:boolean):LocalizedText[] {
  const errors:LocalizedText[]=[];
  if(!c.name.trim()) errors.push(l('Enter an internal campaign name.','أدخل اسماً داخلياً للحملة.'));
  if(!Number.isInteger(c.priority)||c.priority<0||c.priority>999) errors.push(l('Priority must be a whole number from 0 to 999.','يجب أن تكون الأولوية عدداً صحيحاً من 0 إلى 999.'));
  if(!windowValid(c.visibility)||!windowValid(c.availability)) errors.push(l('Check both schedules: valid times, at least one weekday and dates in order.','تحقق من الجدولين: أوقات صحيحة ويوم واحد على الأقل وتواريخ مرتبة.'));
  if(c.eligibility.stage==='before-checkout'&&(!Number.isInteger(c.eligibility.hoursBeforeCheckout)||!c.eligibility.hoursBeforeCheckout||c.eligibility.hoursBeforeCheckout>168||c.eligibility.hoursBeforeCheckout<1)) errors.push(l('Enter 1–168 hours before checkout.','أدخل من ساعة إلى 168 ساعة قبل المغادرة.'));
  const d=c.discount;
  if(d&&(!Number.isInteger(d.amount)||d.amount<=0||(d.kind==='percentage'&&d.amount>100)||(d.kind==='fixed'&&d.amount>1000000))) errors.push(l('Enter a valid discount: 1–100% or up to 1,000 JOD.','أدخل خصماً صالحاً: 1–100% أو حتى 1,000 دينار.'));
  if(d?.maxQuantity!==undefined&&(!Number.isInteger(d.maxQuantity)||d.maxQuantity<1||d.maxQuantity>999)) errors.push(l('Maximum discounted quantity must be a whole number from 1 to 999.','الحد الأقصى للكمية المخفّضة يجب أن يكون عدداً صحيحاً من 1 إلى 999.'));
  if(Object.values(c.artwork).some(a=>a?.src&&!a.alt.trim())) errors.push(l('Add alternative text for every uploaded image.','أضف نصاً بديلاً لكل صورة مرفوعة.'));
  if(!complete) return errors;
  if(!c.title.en.trim()||!c.title.ar.trim()) errors.push(l('Write the guest title in both languages.','اكتب عنوان العرض للنزيل باللغتين.'));
  if(!c.description.en.trim()||!c.description.ar.trim()) errors.push(l('Write the guest description in both languages.','اكتب وصف العرض للنزيل باللغتين.'));
  if((c.type==='percentage'||c.type==='fixed')&&!d) errors.push(l('Configure the discount for this campaign.','اضبط الخصم لهذه الحملة.'));
  if(d&&(c.type==='percentage'||c.type==='fixed')&&c.type!==d.kind) errors.push(l('Match the discount rule to the campaign type.','طابق قاعدة الخصم مع نوع الحملة.'));
  if(d&&(!c.terms.en.trim()||!c.terms.ar.trim())) errors.push(l('Add discount terms in both languages.','أضف شروط الخصم باللغتين.'));
  if(!imageFor(c,'en')) errors.push(l('Add at least one campaign image.','أضف صورة واحدة للحملة على الأقل.'));
  const a=c.action;
  if(['venue','menu','category','items'].includes(a.kind)){
    const venue=data.venues.find(v=>v.id===(a.venueId||(['venue','menu'].includes(a.kind)?a.targetId:undefined))&&v.enabled);
    if(!venue) errors.push(l('Choose an enabled hotel dining venue for the action.','اختر مطعماً فندقياً مفعّلاً لإجراء العرض.'));
    else if(a.kind==='category'&&!venue.categories.some(x=>x.id===a.targetId)) errors.push(l('Choose a menu category.','اختر فئة من قائمة الطعام.'));
    else if(a.kind==='items'&&(!a.itemIds?.length||a.itemIds.some(id=>!venue.items.some(x=>x.id===id&&x.available)))) errors.push(l('Choose available menu items.','اختر أصنافاً متاحة من القائمة.'));
  }
  if((a.kind==='service'||a.kind==='stay-service')&&a.targetId&&!services.some(s=>s.id===a.targetId&&s.available)) errors.push(l('Choose an available hotel service.','اختر خدمة فندقية متاحة.'));
  if(d){
    const venues=data.venues.filter(v=>v.enabled&&(!d.venueIds.length||d.venueIds.includes(v.id)));
    if(!venues.length||d.venueIds.some(id=>!venues.some(v=>v.id===id))) errors.push(l('Choose enabled venues for the discount.','اختر مطاعم مفعّلة للخصم.'));
    if(d.categoryIds.some(id=>!venues.some(v=>v.categories.some(x=>x.id===id)))||d.itemIds.some(id=>!venues.some(v=>v.items.some(x=>x.id===id&&x.available)))) errors.push(l('Review the selected discount categories and items.','راجع فئات وأصناف الخصم المحددة.'));
    if(d.destinations.some(kind=>!data.locations.some(location=>location.kind===kind&&location.active)||!venues.some(v=>v.destinations.includes(kind)))) errors.push(l('Review unavailable delivery destinations.','راجع وجهات التوصيل غير المتاحة.'));
    if(!venues.some(v=>v.items.some(i=>i.available&&(!d.categoryIds.length||d.categoryIds.includes(i.categoryId))&&(!d.itemIds.length||d.itemIds.includes(i.id))&&(!d.destinations.length||d.destinations.some(dest=>v.destinations.includes(dest)&&i.destinations.includes(dest)))))) errors.push(l('No available menu item matches all discount rules.','لا يوجد صنف متاح يطابق جميع قواعد الخصم.'));
  }
  return errors;
}
function TextField({label,value,onChange,required=false,multiline=false,maxLength=160,lang,hint,disabled=false}:{label:string;value:string;onChange:(value:string)=>void;required?:boolean;multiline?:boolean;maxLength?:number;lang?:Locale;hint?:string;disabled?:boolean}) {
  const id=useId();
  const props={id,value,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>onChange(e.target.value),maxLength,required,disabled,lang,dir:lang==='ar'?'rtl':lang==='en'?'ltr':'auto'};
  return <FormField htmlFor={id} label={label} required={required} hint={hint}>{multiline?<textarea {...props} rows={3} className="ji-textarea"/>:<input {...props}/>}</FormField>;
}
function NumberField({label,value,onChange,min=0,max,step=1,hint}:{label:string;value:number|string;onChange:(n:number)=>void;min?:number;max:number;step?:number;hint?:string}){
  const id=useId();
  return <FormField label={label} htmlFor={id} hint={hint}><input id={id} type="number" min={min} max={max} step={step} value={Number.isNaN(value)?'':value} onChange={e=>onChange(e.target.value===''?NaN:Number(e.target.value))}/></FormField>;
}
function SelectField({label,value,options,onChange}:{label:string;value:string;options:readonly {value:string;label:string}[];onChange:(value:string)=>void}){
  const id=useId();return <FormField htmlFor={id} label={label}><select id={id} value={value} onChange={e=>onChange(e.target.value)}>{options.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></FormField>;
}
function ChoiceGroup({legend,options,values,onChange,hint}:{legend:string;options:readonly {value:string;label:string}[];values:string[];onChange:(v:string[])=>void;hint?:string}){
  return <fieldset className="hp-choices"><legend>{legend}</legend>{hint&&<p className="hp-hint">{hint}</p>}<div className="hp-choice-list">{options.map(x=><label key={x.value} className="hp-choice"><input type="checkbox" checked={values.includes(x.value)} onChange={()=>onChange(toggle(values,x.value))}/><span>{x.label}</span></label>)}</div></fieldset>;
}
function EditorSection({number,title,subtitle,children}:{number:string;title:string;subtitle?:string;children:ReactNode}){
  return <Card className="hp-editor-section"><header className="hp-section-head"><span aria-hidden="true" className="hp-section-number">{number}</span><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div></header><div className="hp-fields">{children}</div></Card>;
}
function WindowEditor({value,onChange,label}:{value:TimeWindow;onChange:(value:TimeWindow)=>void;label:string}){
  const {tr,t}=useHotel(),id=useId();
  return <fieldset className="hp-window"><legend>{label}</legend><div className="hp-pair">
    <FormField label={tr('First date (optional)','أول تاريخ (اختياري)')} htmlFor={id+'from'}><input id={id+'from'} type="date" value={value.from??''} onChange={e=>onChange({...value,from:e.target.value||undefined})}/></FormField>
    <FormField label={tr('Last date (optional)','آخر تاريخ (اختياري)')} htmlFor={id+'until'}><input id={id+'until'} type="date" value={value.until??''} min={value.from} onChange={e=>onChange({...value,until:e.target.value||undefined})}/></FormField>
    <FormField label={tr('Daily start','وقت البداية اليومي')} htmlFor={id+'start'}><input id={id+'start'} type="time" value={value.start} onChange={e=>onChange({...value,start:e.target.value})}/></FormField>
    <div className="hp-window-end"><FormField label={tr('Daily end','وقت النهاية اليومي')} htmlFor={id+'end'}><input id={id+'end'} type="time" disabled={value.end==='24:00'} value={value.end==='24:00'?'00:00':value.end} onChange={e=>onChange({...value,end:e.target.value})}/></FormField><label className="hp-midnight"><input type="checkbox" checked={value.end==='24:00'} onChange={e=>onChange({...value,end:e.target.checked?'24:00':'18:00'})}/>{tr('End at midnight (24:00)','النهاية عند منتصف الليل (24:00)')}</label></div>
  </div>
  <ChoiceGroup legend={tr('Days of week','أيام الأسبوع')} options={weekdays.map((day,i)=>({value:String(i),label:t(day)}))} values={value.weekdays.map(String)} onChange={days=>onChange({...value,weekdays:days.map(Number).sort()})}/>
  <p className="hp-hint">{tr('Hotel local time (Amman). For all day, use 00:00–24:00 or equal times. A start later than the end crosses midnight.','بتوقيت الفندق (عمّان). لليوم كاملاً استخدم 00:00–24:00 أو وقتين متساويين. البداية المتأخرة عن النهاية تعبر منتصف الليل.')}</p></fieldset>;
}

const maxUpload=12*1024*1024;
const targetArtworkBytes=160*1024;
async function compressArtwork(file:File):Promise<string>{
  if(!file.size||file.size>maxUpload) throw new Error('size');
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const png=[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
  const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if(!jpeg&&!png&&!webp) throw new Error('format');
  const bitmap=await createImageBitmap(file);
  try {
    if(bitmap.width*bitmap.height>32_000_000||bitmap.width<1||bitmap.height<1) throw new Error('dimensions');
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    if(!ctx) throw new Error('decode');
    for(const maxEdge of [900,720,540,420]){
      const scale=Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [.86,.72,.58]){
        const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));
        if(blob&&blob.size<=targetArtworkBytes&&['image/webp','image/png','image/jpeg'].includes(blob.type)){
          return await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('decode'));reader.onerror=reject;reader.readAsDataURL(blob);});
        }
      }
    }
    throw new Error('compression');
  } finally {bitmap.close();}
}
function ArtworkUpload({locale,value,onChange,onBusy}:{locale:Locale;value?:Artwork;onChange:(value:Artwork|undefined)=>void;onBusy:(busy:boolean)=>void}){
  const {tr}=useHotel(),id=useId(),input=useRef<HTMLInputElement>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[drag,setDrag]=useState(false);
  const lock=useRef(false);
  async function load(files:FileList|null){
    if(!files?.length||lock.current)return;
    if(files.length!==1){setError(tr('Choose one image at a time.','اختر صورة واحدة في كل مرة.'));return;}
    lock.current=true;setBusy(true);onBusy(true);setError('');
    try {const src=await compressArtwork(files[0]);onChange({src,alt:value?.alt??''});}
    catch(e){const reason=e instanceof Error?e.message:'';setError(reason==='size'?tr('Choose an image smaller than 12 MB.','اختر صورة أصغر من 12 ميجابايت.'):reason==='format'?tr('Only valid JPEG, PNG or WebP images are accepted.','تُقبل صور JPEG أو PNG أو WebP الصالحة فقط.'):reason==='dimensions'?tr('Choose an image below 32 megapixels.','اختر صورة أقل من 32 ميجابكسل.'):tr('This image could not be processed. Try a different file.','تعذّرت معالجة الصورة. جرّب ملفاً مختلفاً.'));}
    finally{lock.current=false;setBusy(false);onBusy(false);if(input.current)input.current.value='';}
  }
  return <div className="hp-artwork-upload"><h3>{locale==='en'?tr('English artwork','الصورة الإنجليزية'):tr('Arabic artwork','الصورة العربية')}</h3>
    <div className={'hp-dropzone'+(drag?' hp-drop-active':'')} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);void load(e.dataTransfer.files);}}>
      {value?.src?<img className="hp-upload-image" src={value.src} alt={value.alt||''}/>:<div className="hp-upload-placeholder"><ImagePlus size={28} aria-hidden="true"/><span>{tr('Drop an image here','اسحب الصورة هنا')}</span></div>}
      <input ref={input} id={id} aria-label={locale==='en'?tr('English artwork file','ملف الصورة الإنجليزية'):tr('Arabic artwork file','ملف الصورة العربية')} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>void load(e.target.files)}/>
      <Button icon={Upload} variant="secondary" size="sm" disabled={busy} onClick={()=>input.current?.click()}>{busy?tr('Processing image…','جاري معالجة الصورة…'):value?.src?tr('Replace image','استبدال الصورة'):tr('Choose image','اختيار صورة')}</Button>
      {value?.src&&<Button variant="ghost" size="sm" disabled={busy} onClick={()=>{onChange(undefined);setError('');}}>{tr('Remove','إزالة')}</Button>}
    </div>
    <p className="hp-hint">{tr('JPEG, PNG, WebP · 12 MB max · square crop preview · stored locally','JPEG أو PNG أو WebP · حتى 12 ميجابايت · معاينة مربعة · تخزين محلي')}</p>
    {error&&<p role="alert" className="hp-error">{error}</p>}
    <TextField label={locale==='en'?tr('Alternative text (EN)','النص البديل (EN)'):tr('Alternative text (AR)','النص البديل (AR)')} value={value?.alt??''} onChange={alt=>onChange({src:value?.src??'',alt})} required={!!value?.src} disabled={busy} lang={locale} maxLength={240}/>
  </div>;
}
function CampaignArtwork({campaign,locale,className=''}:{campaign:PromotionCampaign;locale:Locale;className?:string}){
  const artwork=imageFor(campaign,locale);
  return <div className={'hp-campaign-image '+className}>{artwork?<img src={artwork.src} alt={artwork.alt} loading="lazy"/>:<ImagePlus size={32} aria-hidden="true"/>}</div>;
}
function PlacementPreview({campaign,data,forcePublished=false}:{campaign:PromotionCampaign;data:PropertyCommerce;forcePublished?:boolean}){
  const {tr,t,profileId,profile,locale,date,time,number}=useHotel();
  const [language,setLanguage]=useState<Locale>(locale),[room,setRoom]=useState(profile.room),[stayStatus,setStayStatus]=useState('active');
  const stay=getStay(profileId,room,stayStatus);
  const candidate=forcePublished?{...campaign,status:'published' as const}:campaign;
  const proposed={...data,campaigns:[...data.campaigns.filter(c=>c.id!==candidate.id),candidate]};
  const visible=eligibleCampaigns(proposed,stay),index=visible.findIndex(c=>c.id===candidate.id),primary=visible[0];
  const state=campaignState(candidate,stay,data.now),available=offerAvailable(candidate,stay,data.now);
  const word=(en:string,ar:string)=>language==='ar'?ar:en;
  const img=imageFor(candidate,language);
  return <div className="hp-preview-content">
    <div className="hp-preview-controls"><div className="hp-preview-label"><Smartphone size={19} aria-hidden="true"/><strong>{tr('Guest home placement','موضع العرض في الرئيسية')}</strong></div>
    <div className="hp-language" role="group" aria-label={tr('Preview language','لغة المعاينة')}><button type="button" aria-pressed={language==='en'} onClick={()=>setLanguage('en')} lang="en">EN</button><button type="button" aria-pressed={language==='ar'} onClick={()=>setLanguage('ar')} lang="ar">ع</button></div></div>
    <div className="hp-preview-context"><SelectField label={tr('Sample room','غرفة تجريبية')} value={room} options={profile.rooms.map(r=>({value:r,label:r}))} onChange={setRoom}/><SelectField label={tr('Stay','الإقامة')} value={stayStatus} options={[{value:'active',label:tr('Active','نشطة')},{value:'expired',label:tr('Expired','منتهية')},{value:'inactive',label:tr('Inactive','غير نشطة')}]} onChange={setStayStatus}/></div>
    <div className="hp-phone" lang={language} dir={language==='ar'?'rtl':'ltr'}><div className="hp-phone-top"><span>{word('Your digital concierge','رفيق إقامتك الرقمي')}</span><span>{word('Room','الغرفة')} <bdi>{room}</bdi></span></div><h3>{word('Make yourself at home.','أهلاً بك، كأنك في بيتك.')}</h3>
      {primary&&<div className={'hp-phone-promotion'+(index===0?' hp-preview-selected':'')}><CampaignArtwork campaign={primary} locale={language}/><span className="hp-phone-kicker">{word('From your hotel','من فندقك')}</span><div>{primary.discount&&<strong className="hp-phone-discount">{primary.discount.kind==='percentage'?new Intl.NumberFormat(language==='ar'?'ar-JO':'en-JO',{style:'percent'}).format(primary.discount.amount/100):new Intl.NumberFormat(language==='ar'?'ar-JO':'en-JO',{style:'currency',currency:'JOD'}).format(primary.discount.amount/1000)} {word('off','خصم')}</strong>}<strong>{primary.title[language]||word('Promotion title','عنوان العرض')}</strong><small>{primary.description[language]||word('Promotion description','وصف العرض')}</small><small>{word('Offer hours','ساعات العرض')}: <bdi>{primary.availability.start}–{primary.availability.end}</bdi></small>{!offerAvailable(primary,stay,data.now)&&<small>{word('Available during the offer hours','متاح خلال ساعات العرض')}</small>}<span className="hp-preview-link">{word('View offer details','تفاصيل العرض')}<ArrowRight className="ji-directional" size={14} aria-hidden="true"/></span></div></div>}
      {visible.length>1&&<div className="hp-phone-secondary"><strong>{word('More hotel offers','عروض أخرى من الفندق')}</strong>{visible.slice(1).map(c=><div key={c.id} className={c.id===candidate.id?'hp-preview-selected':''}><span>{c.title[language]||word('Promotion title','عنوان العرض')}</span><ArrowRight className="ji-directional" size={13} aria-hidden="true"/></div>)}</div>}
      <div className="hp-phone-shortcuts" aria-hidden="true"><span>{word('Hotel services','خدمات الفندق')}</span><span>{word('Hotel dining','مطاعم الفندق')}</span><span>{word('Gifts & occasions','الهدايا والمناسبات')}</span></div>
    </div>
    <div className="hp-preview-status"><StatusChip tone={tones[state]}>{t(states[state])}</StatusChip><StatusChip tone={available?'success':'neutral'}>{available?tr('Offer available','العرض متاح'):tr('Offer unavailable now','العرض غير متاح الآن')}</StatusChip></div>
    <p className="hp-hint">{tr('Hotel time','وقت الفندق')}: <bdi>{date(data.now)} · {time(data.now)}</bdi>{index>=0?<> · {tr('Placement','الموضع')} {number(index+1)}</>:<> · {tr('Hidden for this stay','مخفي لهذه الإقامة')}</>}</p>
    {img&&candidate.artwork[language]?.src!==img.src&&<p className="hp-hint">{tr('Other-language artwork is used as fallback.','تُستخدم صورة اللغة الأخرى كبديل.')}</p>}
    {forcePublished&&<p className="hp-hint">{tr('Live draft preview assumes publication. No guest impressions are counted.','تفترض معاينة المسودة النشر. لا تُحتسب أي مشاهدات للنزلاء.')}</p>}
  </div>;
}
function ActionEditor({value,venues,onChange}:{value:CampaignAction;venues:HotelDiningVenue[];onChange:(v:CampaignAction)=>void}){
  const {tr,t}=useHotel(),venueId=value.venueId||(['venue','menu'].includes(value.kind)?value.targetId:undefined),venue=venues.find(v=>v.id===venueId),dining=['venue','menu','category','items'].includes(value.kind);
  const select=(kind:CampaignAction['kind'])=>onChange({kind});
  return <div className="hp-fields">
    <SelectField label={tr('Guest action','إجراء النزيل')} value={value.kind} onChange={v=>select(v as CampaignAction['kind'])} options={Object.entries(actions).map(([value,label])=>({value,label:t(label)}))}/>
    {dining&&<SelectField label={tr('Dining venue','المطعم')} value={venueId??''} options={[{value:'',label:tr('Choose venue','اختر المطعم')},...venues.filter(v=>v.enabled||v.id===venueId).map(v=>({value:v.id,label:t(v.name)}))]} onChange={venueId=>onChange({kind:value.kind,venueId:venueId||undefined,targetId:['venue','menu'].includes(value.kind)?venueId||undefined:undefined})}/>}
    {value.kind==='category'&&venue&&<SelectField label={tr('Menu category','فئة قائمة الطعام')} value={value.targetId??''} options={[{value:'',label:tr('Choose category','اختر الفئة')},...venue.categories.map(c=>({value:c.id,label:t(c.name)}))]} onChange={targetId=>onChange({...value,targetId:targetId||undefined})}/>}
    {value.kind==='items'&&venue&&<ChoiceGroup legend={tr('Selected dishes','الأصناف المحددة')} options={venue.items.filter(i=>i.available||value.itemIds?.includes(i.id)).map(i=>({value:i.id,label:t(i.name)}))} values={value.itemIds??[]} onChange={itemIds=>onChange({...value,itemIds})}/>}
    {['service','stay-service'].includes(value.kind)&&<SelectField label={tr('Hotel service','خدمة الفندق')} value={value.targetId??''} options={[{value:'',label:tr('All hotel services','كل خدمات الفندق')},...services.filter(s=>s.available||s.id===value.targetId).map(s=>({value:s.id,label:t(s.name)}))]} onChange={targetId=>onChange({...value,targetId:targetId||undefined})}/>}
  </div>;
}
function DiscountEditor({value,venues,onChange}:{value?:DiscountRule;venues:HotelDiningVenue[];onChange:(v:DiscountRule|undefined)=>void}){
  const {tr,t}=useHotel();
  const applicable=venues.filter(v=>v.enabled&&(!value?.venueIds.length||value.venueIds.includes(v.id)));
  const cats=Array.from(new Map(applicable.flatMap(v=>v.categories.map(c=>[c.id,{value:c.id,label:t(c.name)}] as const))).values());
  const items=Array.from(new Map(applicable.flatMap(v=>v.items.filter(i=>i.available&&(!value?.categoryIds.length||value.categoryIds.includes(i.categoryId))).map(i=>[i.id,{value:i.id,label:t(v.name)+' · '+t(i.name)}] as const))).values());
  const kind=value?.kind??'none';
  return <div className="hp-fields">
    <SelectField label={tr('Discount rule','قاعدة الخصم')} value={kind} options={[{value:'none',label:tr('No discount','بدون خصم')},{value:'percentage',label:tr('Percentage','نسبة مئوية')},{value:'fixed',label:tr('Fixed amount per unit','مبلغ ثابت لكل وحدة')}]} onChange={k=>onChange(k==='none'?undefined:newDiscount(k as DiscountRule['kind']))}/>
    {value&&<><div className="hp-pair"><NumberField label={value.kind==='percentage'?tr('Discount (%)','الخصم (%)'):tr('Discount per unit (JOD)','الخصم لكل وحدة (دينار)')} value={value.kind==='fixed'?value.amount/1000:value.amount} min={value.kind==='fixed'?.001:1} max={value.kind==='fixed'?1000:100} step={value.kind==='fixed'?.001:1} onChange={n=>onChange({...value,amount:value.kind==='fixed'?Math.round(n*1000):n})}/>
    <NumberField label={tr('Maximum discounted quantity','الحد الأقصى للكمية المخفّضة')} value={value.maxQuantity??''} min={1} max={999} hint={tr('Blank = unlimited','فارغ = بلا حد')} onChange={n=>onChange({...value,maxQuantity:Number.isNaN(n)?undefined:n})}/></div>
    <ChoiceGroup legend={tr('Eligible venues','المطاعم المؤهلة')} options={venues.filter(v=>v.enabled).map(v=>({value:v.id,label:t(v.name)}))} values={value.venueIds} hint={tr('Leave empty for all enabled hotel venues.','اتركها فارغة لجميع مطاعم الفندق المفعّلة.')} onChange={venueIds=>{const nextVenues=venues.filter(v=>v.enabled&&(!venueIds.length||venueIds.includes(v.id)));onChange({...value,venueIds,categoryIds:value.categoryIds.filter(id=>nextVenues.some(v=>v.categories.some(c=>c.id===id))),itemIds:value.itemIds.filter(id=>nextVenues.some(v=>v.items.some(i=>i.id===id)))});}}/>
    <ChoiceGroup legend={tr('Eligible categories','الفئات المؤهلة')} options={cats} values={value.categoryIds} hint={tr('Empty means all categories in the selected venues.','فارغ يعني كل الفئات في المطاعم المحددة.')} onChange={categoryIds=>onChange({...value,categoryIds,itemIds:value.itemIds.filter(id=>applicable.some(v=>v.items.some(i=>i.id===id&&(!categoryIds.length||categoryIds.includes(i.categoryId)))) )})}/>
    <ChoiceGroup legend={tr('Eligible items','الأصناف المؤهلة')} options={items} values={value.itemIds} hint={tr('Empty means every item matching the other rules.','فارغ يعني كل الأصناف المطابقة للقواعد الأخرى.')} onChange={itemIds=>onChange({...value,itemIds})}/>
    <ChoiceGroup legend={tr('Delivery destinations','وجهات التوصيل')} options={Object.entries(destinationNames).map(([value,label])=>({value,label:t(label)}))} values={value.destinations} hint={tr('Empty means all supported destinations.','فارغ يعني جميع الوجهات المدعومة.')} onChange={destinations=>onChange({...value,destinations:destinations as DestinationKind[]})}/>
    <p className="hp-hint">{tr('Only eligible dining lines are discounted. The best applicable discount is used per line; offers do not stack.','يُطبّق الخصم على أصناف الطعام المؤهلة فقط. يُستخدم أفضل خصم لكل صنف ولا تُجمع العروض.')}</p></>}
  </div>;
}

function CampaignEditor({initial,data,onClose,onSaved}:{initial:PromotionCampaign;data:PropertyCommerce;onClose:()=>void;onSaved:(text:LocalizedText)=>void}){
  const {tr,t,profileId}=useHotel();
  const [draft,setDraft]=useState(initial),[errors,setErrors]=useState<LocalizedText[]>([]),[busy,setBusy]=useState({en:false,ar:false}),[dirty,setDirty]=useState(false),[confirmClose,setConfirmClose]=useState(false);
  const errorRef=useRef<HTMLDivElement>(null);
  const update=(patch:Partial<PromotionCampaign>)=>{setDraft(prev=>({...prev,...patch}));setDirty(true);setErrors([]);};
  const copyField=(field:'title'|'description'|'terms',language:Locale,value:string)=>{setDraft(prev=>({...prev,[field]:{...prev[field],[language]:value}}));setDirty(true);setErrors([]);};
  const artworkField=(language:Locale,value:Artwork|undefined)=>{setDraft(prev=>({...prev,artwork:{...prev.artwork,[language]:value}}));setDirty(true);setErrors([]);};
  const save=(status:PromotionCampaign['status'])=>{
    const candidate={...draft,status,name:draft.name.trim(),title:{en:draft.title.en.trim(),ar:draft.title.ar.trim()},description:{en:draft.description.en.trim(),ar:draft.description.ar.trim()},terms:{en:draft.terms.en.trim(),ar:draft.terms.ar.trim()}};
    const issues=validate(candidate,data,status==='published');
    if(issues.length){setErrors(issues);requestAnimationFrame(()=>errorRef.current?.focus());return;}
    try{saveCampaign(profileId,candidate);onSaved(getPersistenceError()?l('Campaign updated for this session only. Local storage could not be written.','تم تحديث الحملة لهذه الجلسة فقط. تعذّر حفظ التخزين المحلي.'):status==='published'?l('Campaign published or updated.','تم نشر الحملة أو تحديثها.'):l('Campaign saved.','تم حفظ الحملة.'));}
    catch{setErrors([l('Unable to save this campaign. Local storage may be full; try smaller artwork.','تعذّر حفظ الحملة. قد تكون مساحة التخزين المحلي ممتلئة؛ جرّب صورة أصغر.')]);requestAnimationFrame(()=>errorRef.current?.focus());}
  };
  const back=()=>dirty?setConfirmClose(true):onClose();
  const existing=data.campaigns.some(c=>c.id===initial.id),uploading=busy.en||busy.ar;
  return <div className="hp-page"><Button icon={ArrowLeft} className="hp-back" variant="ghost" onClick={back}>{tr('Back to promotions','العودة إلى العروض')}</Button>
    <PageHeader title={existing?tr('Edit promotion','تعديل العرض'):tr('Create promotion','إنشاء عرض')} subtitle={tr('Prepare the guest message, placement and eligibility for this property.','أعد رسالة النزيل وموضع ظهورها وشروط الأهلية لهذا الفندق.')} actions={<StatusChip tone={draft.status==='published'?'success':'neutral'}>{draft.status==='published'?tr('Published','منشور'):t(states[draft.status])}</StatusChip>}/>
    <div className="hp-editor-grid"><form className="hp-editor-main" noValidate onSubmit={e=>{e.preventDefault();if(!uploading)save(draft.status==='published'?'published':draft.status==='paused'?'paused':'draft');}}>
      {errors.length>0&&<div ref={errorRef} tabIndex={-1} role="alert" className="hp-error-summary"><strong>{tr('Review the following details','راجع التفاصيل التالية')}</strong><ul>{errors.map((error,i)=><li key={i}>{t(error)}</li>)}</ul></div>}
      <EditorSection number="01" title={tr('Campaign details','تفاصيل الحملة')} subtitle={tr('Internal reference, guest copy and display priority.','المرجع الداخلي ونص العرض وأولوية الظهور.')}>
        <TextField label={tr('Internal campaign name','الاسم الداخلي للحملة')} value={draft.name} required onChange={name=>update({name})}/>
        <div className="hp-pair"><SelectField label={tr('Campaign type','نوع الحملة')} value={draft.type} options={Object.entries(types).map(([value,label])=>({value,label:t(label)}))} onChange={value=>{const type=value as CampaignType;update({type,...(['percentage','fixed'].includes(type)?{discount:newDiscount(type as DiscountRule['kind'])}:{})});}}/><NumberField label={tr('Display priority','أولوية الظهور')} value={draft.priority} max={999} onChange={priority=>update({priority})} hint={tr('Higher numbers appear first.','الأرقام الأعلى تظهر أولاً.')}/></div>
        {(['title','description','terms'] as const).map(field=><div key={field} className="hp-pair">{(['en','ar'] as const).map(language=><TextField key={language} label={field==='title'?language==='en'?tr('Guest title (EN)','عنوان النزيل (EN)'):tr('Guest title (AR)','عنوان النزيل (AR)'):field==='description'?language==='en'?tr('Description (EN)','الوصف (EN)'):tr('Description (AR)','الوصف (AR)'):language==='en'?tr('Terms (EN)','الشروط (EN)'):tr('Terms (AR)','الشروط (AR)')} lang={language} value={draft[field][language]} required={field!=='terms'||!!draft.discount} maxLength={field==='title'?100:800} multiline={field!=='title'} onChange={value=>copyField(field,language,value)}/>)}</div>)}
      </EditorSection>
      <EditorSection number="02" title={tr('Guest artwork','صورة العرض للنزيل')} subtitle={tr('Upload separate language versions, or use one image as the fallback.','ارفع نسخة لكل لغة، أو استخدم صورة واحدة كبديل.')}>
        <div className="hp-pair hp-artwork-pair">{(['en','ar'] as const).map(language=><ArtworkUpload key={language} locale={language} value={draft.artwork[language]} onChange={value=>artworkField(language,value)} onBusy={value=>setBusy(prev=>({...prev,[language]:value}))}/>)}</div>
      </EditorSection>
      <EditorSection number="03" title={tr('Scheduling & eligibility','الجدولة والأهلية')} subtitle={tr('Control when the banner is seen separately from when the offer can be used.','تحكم بوقت ظهور الصورة بشكل مستقل عن وقت استخدام العرض.')}>
        <WindowEditor label={tr('Visibility schedule','جدول الظهور')} value={draft.visibility} onChange={visibility=>update({visibility})}/><WindowEditor label={tr('Offer availability','جدول إتاحة العرض')} value={draft.availability} onChange={availability=>update({availability})}/>
        <div className="hp-pair"><SelectField label={tr('Stay eligibility','أهلية الإقامة')} value={draft.eligibility.stage} options={Object.entries(stages).map(([value,label])=>({value,label:t(label)}))} onChange={v=>update({eligibility:{...draft.eligibility,stage:v as PromotionCampaign['eligibility']['stage'],hoursBeforeCheckout:v==='before-checkout'?24:undefined}})}/><SelectField label={tr('Meal plan','خطة الوجبات')} value={draft.eligibility.mealPlan??'all'} options={[{value:'all',label:tr('Any meal plan','أي خطة وجبات')},{value:'room-only',label:tr('Room only','غرفة فقط')},{value:'breakfast-included',label:tr('Breakfast included','شامل الإفطار')},{value:'unknown',label:tr('Unknown','غير محددة')}]} onChange={v=>update({eligibility:{...draft.eligibility,mealPlan:v==='all'?undefined:v as NonNullable<PromotionCampaign['eligibility']['mealPlan']>}})}/></div>
        {draft.eligibility.stage==='before-checkout'&&<NumberField label={tr('Hours before checkout','الساعات قبل المغادرة')} value={draft.eligibility.hoursBeforeCheckout??24} min={1} max={168} onChange={hoursBeforeCheckout=>update({eligibility:{...draft.eligibility,hoursBeforeCheckout}})}/>}
      </EditorSection>
      <EditorSection number="04" title={tr('Guest action','إجراء النزيل')} subtitle={tr('Choose the destination that the promotion opens.','اختر الوجهة التي يفتحها العرض.')}><ActionEditor value={draft.action} venues={data.venues} onChange={action=>update({action})}/></EditorSection>
      <EditorSection number="05" title={tr('Discount configuration','إعدادات الخصم')} subtitle={tr('Set the amount and scope for hotel dining.','حدد قيمة ونطاق الخصم على مطاعم الفندق.')}><DiscountEditor value={draft.discount} venues={data.venues} onChange={discount=>update({discount})}/></EditorSection>
      <div className="hp-save-bar"><span className="hp-hint" role="status">{uploading?tr('Processing artwork…','جاري معالجة الصورة…'):dirty?tr('Unsaved changes','تغييرات غير محفوظة'):tr('Campaign editor','محرر الحملة')}</span><Button variant="secondary" onClick={back}>{tr('Cancel','إلغاء')}</Button>{draft.status!=='published'&&<Button variant="secondary" disabled={uploading} type="submit">{draft.status==='paused'?tr('Save changes','حفظ التغييرات'):tr('Save draft','حفظ المسودة')}</Button>}<Button icon={Check} disabled={uploading} onClick={()=>save('published')}>{draft.status==='published'?tr('Save changes','حفظ التغييرات'):draft.status==='paused'?tr('Save & resume','حفظ واستئناف'):tr('Publish promotion','نشر العرض')}</Button></div>
    </form><Card className="hp-preview-card"><PlacementPreview campaign={draft} data={data} forcePublished/></Card></div>
    {confirmClose&&<ConfirmDialog open title={tr('Discard changes?','تجاهل التغييرات؟')} onClose={()=>setConfirmClose(false)} onConfirm={onClose} confirmLabel={tr('Discard','تجاهل')}>{tr('Your unsaved edits will be lost.','ستُفقد تعديلاتك غير المحفوظة.')}</ConfirmDialog>}
  </div>;
}

function Performance({campaign,data}:{campaign:PromotionCampaign;data:PropertyCommerce}){
  const {tr,number,money}=useHotel(),m=metrics(data,campaign.id);
  return <div className="hp-performance"><div className="hp-metrics"><StatCard label={tr('Impressions','المشاهدات')} value={number(m.impressions)} icon={Eye}/><StatCard label={tr('Clicks','النقرات')} value={number(m.clicks)} icon={MousePointerClick}/><StatCard label={tr('Attributed orders','الطلبات المرتبطة')} value={number(m.orders)} icon={TicketPercent}/><StatCard label={tr('Delivered discounts','خصومات الطلبات المسلّمة')} value={money(m.deliveredDiscount)}/></div><p className="hp-hint">{tr('Counts are derived from this property’s recorded guest interactions and order snapshots. Staff previews do not count.','تُحسب الأرقام من تفاعلات النزلاء المسجلة ولقطات الطلبات في هذا الفندق. معاينات الموظفين لا تُحتسب.')}</p></div>;
}
export function PromotionsManagement(){
  const {tr,t,profileId,profile,locale,number,date,time}=useHotel();
  const data=useCommerce(profileId),stay=getStay(profileId,profile.room,'active');
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[typeFilter,setTypeFilter]=useState('all'),[editor,setEditor]=useState<PromotionCampaign|null>(null),[preview,setPreview]=useState<string|null>(null),[performance,setPerformance]=useState<string|null>(null),[archive,setArchive]=useState<string|null>(null),[notice,setNotice]=useState<LocalizedText|null>(null),[error,setError]=useState<LocalizedText|null>(null);
  const current=(id:string|null)=>data.campaigns.find(c=>c.id===id);
  const status=(c:PromotionCampaign)=>campaignState(c,stay,data.now);
  const rows=data.campaigns.filter(c=>(filter==='all'||status(c)===filter)&&(typeFilter==='all'||c.type===typeFilter)&&[c.name,c.title.en,c.title.ar,c.description.en,c.description.ar].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
  const activeCount=eligibleCampaigns(data,stay).length,scheduledCount=data.campaigns.filter(c=>status(c)==='scheduled').length;
  const interactions=data.interactions.filter(i=>i.kind==='impression').length;
  const changeStatus=(c:PromotionCampaign,status:PromotionCampaign['status'])=>{
    setError(null);setNotice(null);
    if(status==='published'){
      const issues=validate({...c,status},data,true);
      if(issues.length){setError(l('Edit the campaign before resuming: '+issues[0].en,'عدّل الحملة قبل استئنافها: '+issues[0].ar));return;}
    }
    try{saveCampaign(profileId,{...c,status});if(getPersistenceError())setError(l('Status updated for this session only; local storage could not be written.','تم تحديث الحالة لهذه الجلسة فقط؛ تعذّر حفظ التخزين المحلي.'));else setNotice(status==='paused'?l('Promotion paused.','تم إيقاف العرض مؤقتاً.'):status==='archived'?l('Promotion archived.','تمت أرشفة العرض.'):l('Promotion resumed.','تم استئناف العرض.'));}
    catch{setError(l('Unable to save campaign status.','تعذّر حفظ حالة الحملة.'));}
  };
  const duplicate=(c:PromotionCampaign)=>{
    const copy={...structuredClone(c),id:makeId('campaign'),name:c.name+' · '+tr('Copy','نسخة'),status:'draft' as const};
    setError(null);setNotice(null);setEditor(copy);
  };
  const selectedPreview=current(preview),selectedPerformance=current(performance),selectedArchive=current(archive);
  if(editor)return <CampaignEditor key={editor.id} initial={editor} data={data} onClose={()=>{setEditor(null);setError(null);}} onSaved={message=>{setEditor(null);setError(null);setNotice(message);}}/>;
  return <div className="hp-page">
    <PageHeader title={tr('Hotel promotions','عروض الفندق')} subtitle={tr('Manage the offers and announcements guests see at the start of their stay.','أدر العروض والإعلانات التي يراها النزلاء في بداية إقامتهم.')} actions={<Button icon={Plus} onClick={()=>{setEditor(newCampaign());setError(null);}}>{tr('Create promotion','إنشاء عرض')}</Button>}/>
    <div className="hp-overview"><StatCard label={tr('Visible for sample stay','ظاهرة للإقامة التجريبية')} value={number(activeCount)} icon={Megaphone}/><StatCard label={tr('Scheduled campaigns','حملات مجدولة')} value={number(scheduledCount)} icon={CalendarClock}/><StatCard label={tr('Recorded impressions','المشاهدات المسجلة')} value={number(interactions)} icon={Eye}/></div>
    <div className="hp-list-heading"><div><h2>{tr('Campaign library','مكتبة الحملات')}</h2><p>{tr('Hotel time','وقت الفندق')}: <bdi>{date(data.now)} · {time(data.now)}</bdi></p></div><span className="hp-hint">{tr('Visibility is evaluated for the default active sample room.','يُقيّم الظهور للغرفة التجريبية النشطة الافتراضية.')}</span></div>
    {notice&&<div role="status" className="hp-notice"><Check size={18} aria-hidden="true"/>{t(notice)}</div>}{error&&<div role="alert" className="hp-error-summary">{t(error)}</div>}
    <Card className="hp-library"><div className="hp-filters"><SearchField placeholder={tr('Search campaigns…','ابحث عن الحملات…')} value={query} onChange={e=>setQuery(e.target.value)}/><HotelSelect label={tr('Status','الحالة')} value={filter} onChange={setFilter} options={[{value:'all',label:tr('All statuses','كل الحالات')},...Object.entries(states).map(([value,label])=>({value,label:t(label)}))]}/><HotelSelect label={tr('Campaign type','نوع الحملة')} value={typeFilter} onChange={setTypeFilter} options={[{value:'all',label:tr('All types','كل الأنواع')},...Object.entries(types).map(([value,label])=>({value,label:t(label)}))]}/><Button variant="ghost" onClick={()=>{setQuery('');setFilter('all');setTypeFilter('all');}}>{tr('Clear filters','مسح التصفية')}</Button></div><p className="hp-result-count" role="status">{number(rows.length)} {tr('campaigns','حملات')}</p>
    {rows.length?<div className="hp-campaign-list">{rows.map(c=>{const state=status(c),m=metrics(data,c.id);return <article className="hp-campaign-row" key={c.id}><CampaignArtwork campaign={c} locale={locale}/>
      <div className="hp-campaign-copy"><div className="hp-campaign-heading"><h3>{c.name}</h3><StatusChip tone={tones[state]}>{t(states[state])}</StatusChip></div><p>{t(c.title)||tr('Untitled guest promotion','عرض نزيل بلا عنوان')}</p><div className="hp-campaign-meta"><span>{t(types[c.type])}</span><span>{tr('Priority','الأولوية')}: {number(c.priority)}</span>{c.discount&&<span>{c.discount.kind==='percentage'?number(c.discount.amount)+'%':number(c.discount.amount/1000)+' JOD'}</span>}</div><p className="hp-schedule-summary"><CalendarClock size={14} aria-hidden="true"/><bdi>{c.visibility.start}–{c.visibility.end}</bdi>{c.visibility.from&&<bdi>{c.visibility.from}</bdi>}{c.visibility.until&&<bdi>→ {c.visibility.until}</bdi>}</p></div>
      <div className="hp-row-metrics"><span><Eye size={14} aria-hidden="true"/>{number(m.impressions)} {tr('views','مشاهدات')}</span><span><MousePointerClick size={14} aria-hidden="true"/>{number(m.clicks)} {tr('clicks','نقرات')}</span><span>{number(m.orders)} {tr('orders','طلبات')}</span></div>
      <div className="hp-row-actions">{c.status!=='archived'&&<Button size="sm" variant="secondary" icon={Pencil} onClick={()=>{setError(null);setEditor(c);}}>{tr('Edit','تعديل')}</Button>}<Button size="sm" variant="ghost" icon={Eye} onClick={()=>setPreview(c.id)}>{tr('Preview','معاينة')}</Button><Button size="sm" variant="ghost" icon={ChartNoAxesCombined} onClick={()=>setPerformance(c.id)}>{tr('Performance','الأداء')}</Button><Button size="sm" variant="ghost" icon={Copy} onClick={()=>duplicate(c)}>{tr('Duplicate','تكرار')}</Button>{c.status==='published'&&<Button size="sm" variant="ghost" icon={Pause} onClick={()=>changeStatus(c,'paused')}>{tr('Pause','إيقاف')}</Button>}{c.status==='paused'&&<Button size="sm" variant="secondary" icon={Play} onClick={()=>changeStatus(c,'published')}>{tr('Resume','استئناف')}</Button>}{c.status!=='archived'&&<Button size="sm" variant="ghost" icon={Archive} onClick={()=>setArchive(c.id)}>{tr('Archive','أرشفة')}</Button>}</div>
    </article>})}</div>:<EmptyState icon={Megaphone} title={tr('No matching promotions','لا عروض مطابقة')} description={tr('Create a campaign or adjust your filters.','أنشئ حملة أو عدّل عوامل التصفية.')} action={<Button variant="secondary" onClick={()=>{setQuery('');setFilter('all');setTypeFilter('all');}}>{tr('Reset filters','إعادة التصفية')}</Button>}/>}</Card>
    {selectedPreview&&<Dialog className="hp-preview-dialog" open title={tr('Preview promotion','معاينة العرض')} description={selectedPreview.name} onClose={()=>setPreview(null)}><PlacementPreview campaign={selectedPreview} data={data}/></Dialog>}
    {selectedPerformance&&<Dialog className="hp-performance-dialog" open title={tr('Campaign performance','أداء الحملة')} description={selectedPerformance.name} onClose={()=>setPerformance(null)}><Performance campaign={selectedPerformance} data={data}/></Dialog>}
    {selectedArchive&&<ConfirmDialog open title={tr('Archive promotion?','أرشفة العرض؟')} description={selectedArchive.name} onClose={()=>setArchive(null)} confirmLabel={tr('Archive promotion','أرشفة العرض')} onConfirm={()=>{changeStatus(selectedArchive,'archived');setArchive(null);}}>{tr('It will be removed from guest placement. Historical interaction and order records remain available; you can duplicate it later.','سيُزال العرض من واجهة النزيل. تبقى سجلات التفاعلات والطلبات متاحة ويمكنك تكراره لاحقاً.')}</ConfirmDialog>}
  </div>;
}

