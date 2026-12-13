import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, BedDouble, CalendarDays, Check, ChevronRight, ConciergeBell, Gift, Headphones, Hotel, MapPin, QrCode, ShieldCheck, Smartphone, TicketPercent, Utensils } from 'lucide-react';
import { useLocale, useUI } from '@/app/providers';
import { useGuestPresentation } from '@/app/guest-presentation';
import { Badge, BrandMark, Button, Dialog, InspectionControls, LegalFooterLinks, QRPreview, SearchField, StatusChip } from '@/components';
import { PropertyPhoto } from '@/components/property-photo';
import { profileList, sampleRefs, statusLabels } from '@/fixtures/shared';
import { categories, offerById, products, regionalDestinations, services } from '@/fixtures/guest';
import type { LocalizedText } from '@/types';
import { ActionLink, EmptyCatalog, GuestLink, Heading, HelpLink, Notice, Photo, PreviewExplanation, PreviewPicker, RoomLine, SectionHead, StayWarning, g, icons, l, stayOptions, useGuestContext, usePreviewState, stateOption } from './common';
import { PropertyReference } from './property-reference';
import { HiltonPreviewPhoto, hiltonPreviewImages } from './hilton-preview-photo';
import { GuestPromotionPlacement } from './promotions';
import { GuestDiningActivity } from './anywhere-dining';
import { getStay, useCommerce } from '@/features/hotel-commerce/store';

const regionalCoast = {src:'/images/guest/dead-sea-landscape.webp',alt:l('Jordanian Dead Sea shoreline with distant buildings','ساحل البحر الميت الأردني ومبانٍ في الأفق'),position:'50% 30%',positionMobile:'50% 5%',width:1068,height:589};

export function Entry({activate=false}: {activate?:boolean}) {
  const {t}=useLocale();
  const {setProfileId}=useUI();
  const {profile,profileId,room,stay,params,setParams}=useGuestContext();
  const {state:routeState}=useLocation();
  const [showQR,setShowQR]=useState(false);
  const active=stay==='active';
  const setRoom=(value:string)=>{const next=new URLSearchParams(params);next.set('room',value);setParams(next,{replace:true,state:routeState});};
  return <div className="g-entry g-entry--arrival">
    <div className="g-entry-visual">
      {profileId==='dead-sea'?<HiltonPreviewPhoto slot="arrival" photo={hiltonPreviewImages.arrival} className="g-photo" eager/>:<PropertyPhoto slot="arrival" enabled={false} fallback={regionalCoast} className="g-photo" eager/>}
      <div className="g-entry-overlay"><div><MapPin size={17} aria-hidden="true"/><span>{t(profileId==='dead-sea'?l('Hilton exterior · reference photo','واجهة هيلتون · صورة مرجعية'):l('Dead Sea region · Jordan','منطقة البحر الميت · الأردن'))}</span></div></div>
    </div>
    <div className="g-entry-content">
      <span className="g-kicker">{t(l('Your digital concierge','رفيق إقامتك الرقمي'))}</span>
      <h1 className="ji-display">{t(activate?l('Your stay, at a glance','تفاصيل إقامتك'):l('Welcome to your stay','أهلاً بك في إقامتك'))}</h1>
      <p className="g-lead">{t(l('Hotel comforts, dining and thoughtful gifts — all close at hand.','خدمات الفندق والمطاعم والهدايا المختارة، كلها بجوارك.'))}</p>
      <div className="g-arrival-room"><BedDouble size={22} aria-hidden="true"/><div><strong>{t(l('Room','الغرفة'))} <bdi>{room}</bdi></strong><span>{t(profile.name)}</span></div></div>
      {!active&&<Notice tone="warning">{t(l('Explore the catalog. Requests, vouchers and gifts require an active stay.','استكشف الكتالوج. تتطلب الطلبات والقسائم والهدايا إقامة نشطة.'))}</Notice>}
      <p className="g-arrival-disclosure">{t(l('Room access is illustrative; no identity verification.','دخول الغرفة توضيحي، دون تحقق من الهوية.'))}</p>
      <GuestLink to={g('home')} className="ji-button ji-button--primary ji-button--lg g-arrival-continue" data-testid="guest-arrival-continue">{t(!active?l('Explore public preview','استكشف المعاينة العامة'):activate?l('Open sample stay','فتح الإقامة التجريبية'):l('Explore your stay','استكشف إقامتك'))}<ArrowRight size={18} className="ji-directional" aria-hidden="true"/></GuestLink>
      <div className="g-entry-secondary">
        <Button variant="ghost" icon={QrCode} className="g-arrival-qr" onClick={()=>setShowQR(true)}>{t(l('Simulated QR entry','معاينة الدخول عبر رمز QR'))}</Button>
        <GuestLink className="g-text-link" to={activate?g('info'):g('activate')}>{t(activate?l('Hotel information','معلومات الفندق'):l('Stay details','تفاصيل الإقامة'))}<ArrowRight size={15} className="ji-directional" aria-hidden="true"/></GuestLink>
      </div>
      {!activate&&<GuestLink className="g-text-link g-arrival-info" to={g('info')}>{t(l('Explore hotel information','استكشاف معلومات الفندق'))}<ArrowRight size={15} className="ji-directional" aria-hidden="true"/></GuestLink>}
      <InspectionControls className="g-entry-inspection">
        <div className="g-entry-group"><h2>{t(l('Choose a sample property','اختر فندقاً تجريبياً'))}</h2><div className="g-property-options">{profileList.map(p=><button type="button" key={p.id} className={'g-property-option'+(profileId===p.id?' g-selected':'')} aria-pressed={profileId===p.id} onClick={()=>setProfileId(p.id)}><Hotel size={22} aria-hidden="true"/><span><strong>{t(p.name)}</strong><small>{t(p.location)}</small></span>{profileId===p.id&&<Check size={20} aria-hidden="true"/>}</button>)}</div></div>
        <fieldset className="g-room-options"><legend>{t(l('Sample room','الغرفة التجريبية'))}</legend><div>{profile.rooms.map(number=><button key={number} type="button" onClick={()=>setRoom(number)} aria-pressed={room===number} className={room===number?'g-selected':''}><BedDouble size={20} aria-hidden="true"/><bdi>{number}</bdi>{room===number&&<Check size={16} aria-hidden="true"/>}</button>)}</div></fieldset>
        {activate&&<PreviewPicker options={stayOptions} defaultValue="active" param="stay" label={l('Stay preview','معاينة الإقامة')}/>}
      </InspectionControls>
      {showQR&&<Dialog open onClose={()=>setShowQR(false)} title={t(l('Simulated room entry','معاينة الدخول إلى الغرفة'))} description={t(l('Illustration only. No camera, QR decoding or stay verification is performed.','رسم توضيحي فقط. لا تُستخدم الكاميرا أو قراءة الرمز أو التحقق من الإقامة.'))} footer={activate?<Button onClick={()=>setShowQR(false)}>{t(l('Return to stay preview','العودة لمعاينة الإقامة'))}</Button>:<GuestLink className="ji-button ji-button--primary ji-button--md" to={g('activate')} onClick={()=>setShowQR(false)}>{t(l('Continue to sample stay','المتابعة للإقامة التجريبية'))}</GuestLink>}><QRPreview/><RoomLine/></Dialog>}
    </div>
  </div>;
}

export function Home() {
  const {t}=useLocale();const {profile,profileId,room,isActive}=useGuestContext();
  const destination=profileId==='dead-sea'?l('Hilton infinity pool · reference photo','مسبح هيلتون اللامتناهي · صورة مرجعية'):l('Discover the Dead Sea region','اكتشف منطقة البحر الميت');
  const shortcuts=[services[0],services[5],services[7],services[9]];
  const courtyardOffer=offerById('courtyard-table');
  const primary=[
    {id:'services',to:g('services'),icon:ConciergeBell,title:l('Hotel services','خدمات الفندق'),description:l('Room service, housekeeping & more','خدمة الغرف والتدبير الفندقي وغيرها'),label:l('Explore hotel services','استكشف خدمات الفندق')},
    {id:'dining',to:g('dining'),icon:Utensils,title:l('Dining at your hotel','مطاعم الفندق'),description:l('Hotel dining & selected local offers','مطاعم الفندق وعروض محلية مختارة'),label:l('Dining at your hotel','مطاعم الفندق')},
    {id:'gifts',to:g('occasions'),icon:Gift,title:l('Gifts & occasions','الهدايا والمناسبات'),description:l('Flowers, treats & thoughtful surprises','ورد وحلويات ومفاجآت مختارة'),label:l('Gifts & occasions','الهدايا والمناسبات')},
  ];
  return <div className="g-home">
    <GuestPromotionPlacement/>
    <section className="g-welcome g-welcome--compact">
      <div className="g-welcome-copy"><span className="g-kicker">{t(l('Your digital concierge','رفيق إقامتك الرقمي'))}</span><h1 className="ji-display">{t(l('Make yourself at home.','أهلاً بك، كأنك في بيتك.'))}</h1><div className="g-welcome-room"><BedDouble size={18} aria-hidden="true"/><span>{t(l('Room','الغرفة'))}</span><bdi>{room}</bdi></div></div>
      <div className="g-welcome-image">{profileId==='dead-sea'?<HiltonPreviewPhoto slot="guest-home" photo={hiltonPreviewImages.pool} className="g-photo" eager/>:<PropertyPhoto slot="guest-home" enabled={false} fallback={regionalCoast} className="g-photo" eager/>}<div className="g-image-caption"><span>{t(destination)}</span></div></div>
    </section>
    <nav className="g-primary-destinations" aria-label={t(l('Explore your stay','استكشف إقامتك'))}>
      {primary.map(item=>{const Icon=item.icon;return <GuestLink key={item.id} to={item.to} className="g-primary-destination" aria-label={t(item.label)} data-testid={'guest-primary-'+item.id}><span className="g-primary-icon"><Icon size={25} strokeWidth={1.65} aria-hidden="true"/></span><span className="g-primary-copy"><strong>{t(item.title)}</strong><small>{t(item.description)}</small></span><ChevronRight className="ji-directional" size={20} aria-hidden="true"/></GuestLink>})}
    </nav>
    <StayWarning/>
    <section className="g-section" aria-label={t(l('Hotel services','خدمات الفندق'))}>
      <SectionHead title={l('Here for you','هنا من أجلك')} description={l('Hotel services, directly from your property.','خدمات الفندق مباشرة من مكان إقامتك.')} to={g('services')} link={l('All services','كل الخدمات')}/>
      <div className="g-quick-grid">{shortcuts.map(s=>{const Icon=icons[s.category];return <GuestLink to={g('services/'+s.id)} className="g-shortcut" key={s.id}><span className="g-icon-tile"><Icon size={25} strokeWidth={1.5}/></span><div><h3>{t(s.name)}</h3><small>{t(s.minutes)}</small></div><ArrowRight size={18} className="ji-directional g-shortcut-arrow"/></GuestLink>})}</div>
      <div className="g-category-rail">{categories.map(c=><GuestLink key={c.id} to={g('services/category/'+c.id)}>{t(c.name)}<ChevronRight className="ji-directional" size={15}/></GuestLink>)}</div>
    </section>
    <RecentActivity/>
    <div className="g-home-feature-grid">
      <section className="g-section g-home-dining"><SectionHead title={l('Dine at the hotel','تناول الطعام في الفندق')} description={l('Discover the flavours of your stay.','اكتشف نكهات إقامتك.')} to={g('dining')}/><GuestLink to={g('dining/resort/seafront-table')} className="g-editorial-card"><Photo name="mezze" alt={l('Levantine food on a plate','طبق من المأكولات الشامية')}/><div><Badge>{t(l('Hotel dining','مطاعم الفندق'))}</Badge><h3 className="ji-display">{t(profileId==='dead-sea'?l('From shore to table','من الشاطئ إلى المائدة'):l('A taste of the city','نكهة المدينة'))}</h3><p>{t(l('Explore the property’s dining venues and menus.','استكشف مطاعم الفندق وقوائم الطعام.'))}</p><span className="g-text-link">{t(l('Discover dining','استكشف المطاعم'))}<ArrowRight size={17} className="ji-directional"/></span></div></GuestLink></section>
      <section className="g-section"><SectionHead title={l('Beyond your stay','خارج حدود إقامتك')} description={l('Selected independent partners.','شركاء مستقلون مختارون.')} to={g('dining')}/><GuestLink to={g('offers/courtyard-table')} className="g-offer-teaser"><Photo name={courtyardOffer?.image??'/images/restaurant/mezze.jpg'} alt={courtyardOffer?.imageAlt??l('Middle Eastern dishes served on a dark table','أطباق شرق أوسطية على مائدة داكنة')}/><div><span className="g-discount">15%</span><span className="g-kicker">{t(l('Independent partner offer','عرض من شريك مستقل'))}</span><h3>{t(profile.restaurant)}</h3><span className="g-text-link">{t(l('View offer','عرض التفاصيل'))}<ArrowRight size={17} className="ji-directional"/></span></div></GuestLink><GuestLink to={g('occasions')} className="g-gift-teaser"><Photo name="rose-bouquet" alt={l('Pink roses','ورد وردي')}/><span><strong>{t(l('Make a moment special','اجعل اللحظة مميزة'))}</strong><small>{t(l('Gifts & occasions','الهدايا والمناسبات'))}</small></span><ArrowRight size={18} className="ji-directional"/></GuestLink></section>
    </div>
    <section className="g-section"><SectionHead title={l('Your stay essentials','أساسيات إقامتك')}/><div className="g-quick-grid g-essentials"><GuestLink to={g('info')} className="g-shortcut"><span className="g-icon-tile"><Hotel size={23}/></span><div><h3>{t(l('Hotel information','معلومات الفندق'))}</h3><small>{t(l('Amenities & hours','المرافق والساعات'))}</small></div><ArrowRight size={18} className="ji-directional"/></GuestLink><GuestLink to={g('activity')} className="g-shortcut"><span className="g-icon-tile"><CalendarDays size={23}/></span><div><h3>{t(l('My activity','نشاطي'))}</h3><small>{t(isActive?l('Requests, vouchers and gifts','الطلبات والقسائم والهدايا'):l('View activity history','عرض سجل النشاط'))}</small></div><ArrowRight size={18} className="ji-directional"/></GuestLink><GuestLink to={g('help')} className="g-shortcut"><span className="g-icon-tile"><Headphones size={23}/></span><div><h3>{t(l('Help & reception','المساعدة والاستقبال'))}</h3><small>{t(l('We are here for you','نحن هنا لمساعدتك'))}</small></div><ArrowRight size={18} className="ji-directional"/></GuestLink></div></section>
  </div>;
}
function RegionalGuide() {
  const {t}=useLocale();
  return <section className="g-section g-region-guide"><SectionHead title={l('Discover the region','اكتشف المنطقة')} description={l('Landmarks and places of interest in the Dead Sea and Madaba area.','معالم وأماكن مميزة في منطقة البحر الميت ومادبا.')}/><div className="g-region-grid">{regionalDestinations.map(place=><article className="g-region-card" key={place.id}><span className="g-icon-tile"><MapPin size={21} aria-hidden="true"/></span><div><h3>{t(place.name)}</h3><p>{t(place.description)}</p></div></article>)}</div><p className="g-region-note">{t(l('Destination information only; these places are not JIWAR partners or bookable here.','معلومات عن الوجهات فقط؛ هذه الأماكن ليست شركاء جِوار ولا يمكن حجزها هنا.'))}</p></section>;
}
export function Explore() {
  const {t}=useLocale();
  const routes=[
    {to:g('services'),name:l('Hotel services','خدمات الفندق'),description:l('Everything you need for a comfortable stay.','كل ما تحتاجه لإقامة مريحة.'),image:'towels',tag:l('By your hotel','من فندقك')},
    {to:g('dining'),name:l('Dining & local offers','المطاعم والعروض المحلية'),description:l('Explore hotel dining first, then selected independent restaurants.','استكشف مطاعم الفندق أولاً ثم المطاعم المستقلة المختارة.'),image:'mezze',tag:l('Hotel & independent partners','الفندق والشركاء المستقلون')},
    {to:g('occasions'),name:l('Gifts & occasions','الهدايا والمناسبات'),description:l('Thoughtful gifts from independent merchants.','هدايا مختارة من متاجر مستقلة.'),image:'rose-bouquet',tag:l('By local merchants','من المتاجر المحلية')},
  ];
  return <><Heading title={l('Discover more','اكتشف المزيد')} description={l('Everything that makes your stay a little more memorable.','كل ما يجعل إقامتك أكثر تميزاً.')} back={g('home')}/><div className="g-photo-grid">{routes.map(r=><GuestLink key={r.to} to={r.to} className="g-photo-card"><Photo name={r.image} alt={r.name}/><div><span className="g-kicker">{t(r.tag)}</span><h2>{t(r.name)}</h2><p>{t(r.description)}</p><span className="g-text-link">{t(l('Explore','استكشف'))}<ArrowRight size={18} className="ji-directional"/></span></div></GuestLink>)}</div><RegionalGuide/><HelpLink/></>;
}
type ActivityItem={type:'service'|'voucher'|'gift'; name:LocalizedText; owner:LocalizedText; ref:string; status:keyof typeof statusLabels; to:string};
function sampleActivityItems(restaurant:LocalizedText):ActivityItem[] {
  return [
    {type:'service',name:services[0].name,owner:l('Hotel · Housekeeping','الفندق · التدبير الفندقي'),ref:sampleRefs.request,status:'pending',to:g('requests/'+sampleRefs.request)},
    {type:'voucher',name:l('15% dining voucher','قسيمة طعام بخصم ١٥٪'),owner:restaurant,ref:sampleRefs.voucher,status:'issued',to:g('vouchers/'+sampleRefs.voucher)},
    {type:'gift',name:products[0].name,owner:products[0].merchant,ref:sampleRefs.order,status:'pending',to:g('orders/'+sampleRefs.order)},
  ];
}
function RecentActivity() {
  const {t}=useLocale();const {profile,room,isActive}=useGuestContext();
  const items=isActive&&room===sampleRefs.room?sampleActivityItems(profile.restaurant):[];
  return <section className="g-section"><SectionHead title={l('Recent activity','النشاط الأخير')} description={l('Requests, vouchers and gifts.','الطلبات والقسائم والهدايا.')} to={g('activity')}/>{items.length?<div className="g-recent-grid">{items.map(row=>{const Icon=row.type==='service'?ConciergeBell:row.type==='voucher'?TicketPercent:Gift;return <GuestLink className="g-recent-item" key={row.ref} to={row.to}><span className="g-icon-tile"><Icon size={21} strokeWidth={1.6}/></span><div><h3>{t(row.name)}</h3><small>{t(row.owner)} · <bdi>{row.ref}</bdi></small><StatusChip status={row.status}/></div><ChevronRight size={17} className="ji-directional"/></GuestLink>})}</div>:<div className="g-recent-empty"><CalendarDays size={21}/><span>{t(l('No activity for this stay.','لا يوجد نشاط لهذه الإقامة.'))}</span><GuestLink className="g-text-link" to={g('activity')}>{t(l('View activity','عرض النشاط'))}</GuestLink></div>}</section>;
}
export function Activity() {
  const {t}=useLocale();const {profile,profileId,room,stay,isActive}=useGuestContext();
  const commerce=useCommerce(profileId);
  const stayContext=getStay(profileId,room,stay);
  const [filter,setFilter]=useState('all'); const [status,setStatus]=useState('all');const [search,setSearch]=useState('');
  const state=usePreviewState(['default','empty','error','new_stay'] as const,'default');
  const items=sampleActivityItems(profile.restaurant);
  const rows=state==='default'&&room===sampleRefs.room&&isActive?items.filter(item=>(filter==='all'||filter===item.type)&&(status==='all'||status===item.status)&&[item.name.en,item.name.ar,item.ref,item.owner.en,item.owner.ar].some(value=>value.toLowerCase().includes(search.toLowerCase()))):[];
  const tabs=[{value:'all',label:l('All activity','كل النشاط')},{value:'service',label:l('Hotel requests','طلبات الفندق')},{value:'dining',label:l('Dining orders','طلبات الطعام')},{value:'voucher',label:l('Vouchers','القسائم')},{value:'gift',label:l('Gift orders','طلبات الهدايا')}];
  const diningStatuses={pending:l('Order received','تم استلام الطلب'),accepted:l('Accepted','مقبول'),preparing:l('Preparing','قيد التجهيز'),ready:l('Ready for delivery','جاهز للتوصيل'),'on-way':l('On the way','في الطريق'),delivered:l('Delivered','تم التسليم'),rejected:l('Rejected','مرفوض'),cancelled:l('Cancelled','ملغى'),issue:l('Delivery issue','مشكلة في التوصيل'),clarification:l('Location clarification','توضيح الموقع')};
  const diningOrders=state==='default'&&isActive&&(filter==='all'||filter==='dining')?commerce.orders.filter(order=>order.stayId===stayContext.id&&(status==='all'||status===order.status||(status==='completed'&&order.status==='delivered')||(status==='in_progress'&&['preparing','ready','on-way','issue','clarification'].includes(order.status)))&&[order.id,order.venueName.en,order.venueName.ar,order.destinationLabel.en,order.destinationLabel.ar,...order.pricing.lines.flatMap(line=>[line.name.en,line.name.ar])].some(value=>value.toLowerCase().includes(search.trim().toLowerCase()))):[];
  return <><Heading title={l('My activity','نشاطي')} description={l('Service requests, dining orders, vouchers and gifts in one place.','طلبات الخدمات والطعام والقسائم والهدايا في مكان واحد.')} back={g('home')}/><RoomLine/><PreviewPicker options={[stateOption('default','Sample history','سجل تجريبي'),stateOption('empty','Empty history','سجل فارغ'),stateOption('new_stay','New stay · no previous activity','إقامة جديدة · لا نشاط سابق'),stateOption('error','Unavailable history','السجل غير متاح')]}/><div className="g-filter-tabs" role="group" aria-label={t(l('Activity type','نوع النشاط'))}>{tabs.map(tab=><button key={tab.value} aria-pressed={tab.value===filter} onClick={()=>{setFilter(tab.value);setStatus('all')}}>{t(tab.label)}</button>)}</div><div className="g-filter-row"><SearchField value={search} onChange={e=>setSearch(e.target.value)} placeholder={t(l('Search activity','ابحث في النشاط'))}/><label className="g-select-label"><span>{t(l('Status','الحالة'))}</span><select className="ji-input" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">{t(l('All statuses','كل الحالات'))}</option>{Object.entries(filter==='dining'?diningStatuses:statusLabels).map(([id,name])=><option key={id} value={id}>{t(name)}</option>)}</select></label></div>
    {diningOrders.length>0&&<GuestDiningActivity filter={filter} status={status} search={search} orders={diningOrders}/>}
    {rows.length>0&&<div className="g-activity-list">{rows.map(row=>{const Icon=row.type==='service'?ConciergeBell:row.type==='gift'?Gift:TicketPercent;return <GuestLink to={row.to} className="g-activity-row" key={row.ref}><span className="g-icon-tile"><Icon size={25}/></span><div><h2>{t(row.name)}</h2><p>{t(row.owner)}</p><bdi className="g-muted">{row.ref}</bdi></div><StatusChip status={row.status}/><ArrowRight size={19} className="ji-directional"/></GuestLink>})}</div>}
    {!rows.length&&!diningOrders.length&&(state==='error'?<EmptyCatalog error/>:<div className="g-panel g-activity-empty"><CalendarDays size={36} aria-hidden="true"/><h2>{t(l('No activity to display','لا يوجد نشاط للعرض'))}</h2><p>{t(l('A new stay has no previous activity. You can also clear your filters or explore the catalog.','لا تحتوي الإقامة الجديدة على نشاط سابق. يمكنك أيضاً مسح التصفية أو استكشاف الكتالوج.'))}</p><div className="g-actions"><Button variant="secondary" onClick={()=>{setFilter('all');setStatus('all');setSearch('')}}>{t(l('Clear filters','مسح التصفية'))}</Button><ActionLink to={g(filter==='dining'?'dining':'services')}>{t(filter==='dining'?l('Explore dining','استكشف المطاعم'):l('Explore services','استكشف الخدمات'))}</ActionLink></div></div>)}
    <HelpLink/></>;
}
const faq=[
  {q:l('How do hotel services work?','كيف تعمل خدمات الفندق؟'),a:l('The hotel handles its own services and any room charges. In this UI preview no request is submitted.','يتولى الفندق خدماته ورسوم الغرفة. في هذه المعاينة لا يتم إرسال أي طلب.')},
  {q:l('Where can I use my dining voucher?','أين يمكن استخدام قسيمة الطعام؟'),a:l('Only eligible branches shown with the offer can accept a real voucher in the future product. Pay the restaurant directly. The displayed reference is fictional.','في المنتج المستقبلي يمكن استخدام القسيمة لدى الفروع المؤهلة الموضحة في العرض فقط. يكون الدفع للمطعم مباشرة. المرجع المعروض افتراضي.')},
  {q:l('Who handles gift delivery?','من يتولى توصيل الهدايا؟'),a:l('The independent merchant prepares and delivers gifts. The requested time is not confirmed until the merchant accepts in the future product.','يتولى المتجر المستقل تجهيز الهدايا وتسليمها. الموعد المطلوب غير مؤكد حتى قبول المتجر في المنتج المستقبلي.')},
  {q:l('Can I cancel an order?','هل يمكنني إلغاء طلب؟'),a:l('Cancellation depends on the relevant hotel or merchant policy and the fulfillment stage. No real cancellation is available in this preview.','يعتمد الإلغاء على سياسة الفندق أو المتجر ومرحلة التنفيذ. لا يوجد إلغاء فعلي في هذه المعاينة.')},
];
export function Help() {
  const {t}=useLocale();
  return <><Heading title={l('We’re here for you','نحن هنا لأجلك')} description={l('Find the right assistance for your stay.','اعثر على المساعدة المناسبة لإقامتك.')} back={g('home')}/><div className="g-support-grid"><article className="g-panel g-support-card"><span className="g-icon-tile"><Headphones size={30}/></span><h2>{t(l('Hotel reception','استقبال الفندق'))}</h2><p>{t(l('For room assistance, amenities, hotel service questions and accessibility needs.','لمساعدة الغرفة والمرافق واستفسارات الفندق واحتياجات الوصول.'))}</p><ActionLink to={g('services/reception-help')}>{t(l('View assistance request','عرض طلب المساعدة'))}</ActionLink></article><article className="g-panel g-support-card"><span className="g-icon-tile"><TicketPercent size={30}/></span><h2>{t(l('Partner offers & gifts','عروض الشركاء والهدايا'))}</h2><p>{t(l('The restaurant handles its discounts; the merchant handles gift preparation and delivery.','يتولى المطعم خصوماته، ويتولى المتجر تجهيز الهدايا وتسليمها.'))}</p><ActionLink to={g('activity')} secondary>{t(l('View activity','عرض النشاط'))}</ActionLink></article></div><section className="g-section"><SectionHead title={l('Frequently asked questions','الأسئلة الشائعة')}/><div className="g-faq">{faq.map(item=><details key={item.q.en}><summary>{t(item.q)}</summary><p>{t(item.a)}</p></details>)}</div></section><div className="g-quick-grid"><GuestLink to={g('info')} className="g-shortcut"><Hotel size={24}/><strong>{t(l('Hotel information','معلومات الفندق'))}</strong><ChevronRight size={18} className="ji-directional"/></GuestLink><GuestLink to={g('policies')} className="g-shortcut"><ShieldCheck size={24}/><strong>{t(l('Stay policies','سياسات الإقامة'))}</strong><ChevronRight size={18} className="ji-directional"/></GuestLink></div><PreviewExplanation>{t(l('Support actions do not contact the hotel.','خيارات المساعدة لا تتواصل مع الفندق فعلياً.'))}</PreviewExplanation></>;
}
export function HotelInfo() {
  const {t}=useLocale();const {profile,profileId}=useGuestContext();
  return <><Heading title={profile.name} description={profile.location} back={g('home')} tag={l('Property guide','دليل الفندق')}/><div className="g-detail-layout">{profileId==='dead-sea'?<figure className="g-info-reference"><HiltonPreviewPhoto photo={hiltonPreviewImages.terrace} className="g-photo g-info-photo" eager/><figcaption>{t(l('Hilton outdoor terrace · reference photo','تراس هيلتون الخارجي · صورة مرجعية'))}</figcaption></figure>:<Photo name={'dead-sea-landscape'} alt={regionalCoast.alt} className="g-info-photo"/>}<article className="g-panel g-support-card"><h2>{t(l('Welcome to the property','أهلاً بك في الفندق'))}</h2><p>{t(profile.tagline)}</p><Notice>{t(l('Illustrative property; facilities and hours are not verified.','فندق توضيحي؛ المرافق والمواعيد غير مؤكدة.'))}</Notice><div className="g-summary"><div><span>{t(l('Check-in','تسجيل الوصول'))}</span><bdi>15:00</bdi></div><div><span>{t(l('Check-out','تسجيل المغادرة'))}</span><bdi>12:00</bdi></div></div><ActionLink to={g('services')}>{t(l('Hotel services','خدمات الفندق'))}</ActionLink></article></div><section className="g-section"><SectionHead title={l('Amenities & experiences','المرافق والتجارب')}/><div className="g-quick-grid">{profile.amenities.map(a=><div className="g-shortcut" key={a.en}><span className="g-icon-tile"><Check size={23}/></span><strong>{t(a)}</strong></div>)}</div></section><div className="g-actions"><ActionLink to={g('dining')}>{t(l('Explore hotel dining','استكشف مطاعم الفندق'))}</ActionLink><ActionLink to={g('policies')} secondary>{t(l('View stay policies','عرض سياسات الإقامة'))}</ActionLink></div><PropertyReference enabled={profileId==='dead-sea'}/><RegionalGuide/><HelpLink/></>;
}
export function Policies() {
  const {t}=useLocale();
  const sections=[
    {title:l('Stay access & privacy','الوصول للإقامة والخصوصية'),body:l('The room and stay shown here are fictional. No identity, real contact details or credentials are requested. Future access will be tied to an eligible stay; the current preview does not verify identity or persist guest records.','الغرفة والإقامة المعروضتان افتراضيتان. لا نطلب هوية أو بيانات اتصال حقيقية أو بيانات اعتماد. سيرتبط الوصول مستقبلاً بإقامة مؤهلة؛ لا تتحقق المعاينة الحالية من الهوية ولا تحفظ سجلات النزيل.')},
    {title:l('Hotel services & cancellation','خدمات الفندق والإلغاء'),body:l('The hotel is responsible for service fulfillment. Charges and cancellations would follow hotel policy; times are illustrative estimates.','الفندق مسؤول عن تنفيذ الخدمات. تخضع الرسوم والإلغاء لسياسة الفندق؛ الأوقات المعروضة تقديرات توضيحية.')},
    {title:l('Independent dining offers','عروض المطاعم المستقلة'),body:l('A dining voucher is not a booking or payment. Only eligible branches and offer terms apply in a future live experience. Pay the restaurant directly.','قسيمة الطعام ليست حجزاً أو دفعاً. في التجربة الفعلية مستقبلاً تنطبق الفروع المؤهلة وشروط العرض فقط. يكون الدفع للمطعم مباشرة.')},
    {title:l('Gifts, delivery & payment','الهدايا والتسليم والدفع'),body:l('Independent merchants handle acceptance, preparation and fulfillment. Requested delivery times are not confirmed until accepted. Reception is the sample approved handover point. No payment is taken in this preview.','تتولى المتاجر المستقلة القبول والتجهيز والتسليم. الموعد المطلوب غير مؤكد حتى القبول. الاستقبال نقطة التسليم المعتمدة في المثال. لا يتم تحصيل أي دفعة في هذه المعاينة.')},
    {title:l('Accessibility and assistance','إمكانية الوصول والمساعدة'),body:l('For assistance with the property or an accessibility request, use the example reception screen. A production hotel should supply verified contact details and accessibility policies.','للمساعدة داخل الفندق أو طلب متعلق بإمكانية الوصول، استخدم شاشة الاستقبال التجريبية. يجب أن يوفر الفندق الفعلي بيانات اتصال وسياسات وصول موثقة.')},
  ];
  return <><Heading title={l('Example stay policies','سياسات إقامة توضيحية')} description={l('An explanatory UI preview, not approved hotel policy or legal terms.','معاينة توضيحية للواجهة، وليست سياسة فندقية معتمدة أو شروطاً قانونية.')} back={g('help')}/><div className="g-policy-list">{sections.map(s=><article className="g-panel" key={s.title.en}><h2>{t(s.title)}</h2><p>{t(s.body)}</p></article>)}</div><HelpLink/></>;
}
export function GuestFooter(){const {t}=useLocale();const {framed,eligible,openDevice}=useGuestPresentation();return <footer className="g-footer"><Link to="/"><BrandMark compact/><span>{t(l('Powered by JIWAR','بدعم من جِوار'))}</span></Link>{eligible&&!framed&&<button className="ji-button ji-button--secondary" type="button" data-testid="guest-device-open" onClick={openDevice}><Smartphone size={15} aria-hidden="true"/>{t(l('Open device presentation','فتح عرض الهاتف'))}</button>}<Link to="/">{t(l('Back to showcase','العودة إلى العرض'))}</Link><GuestLink to={g('policies')}>{t(l('Stay policies','سياسات الإقامة'))}</GuestLink><LegalFooterLinks/></footer>;}
