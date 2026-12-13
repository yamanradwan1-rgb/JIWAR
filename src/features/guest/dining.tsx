import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, MapPin, ShieldCheck, Utensils } from 'lucide-react';
import { useLocale } from '@/app/providers';
import { Badge, Button, QRPreview, SearchField, StatusChip } from '@/components';
import { useCommerce, venueOpen } from '@/features/hotel-commerce/store';
import { offerById, offerByRef, offers, venues, voucherStates } from '@/fixtures/guest';
import type { OfferFixture } from '@/fixtures/guest';
import type { BranchFixture, Profile } from '@/types';
import { ActionLink, Availability, EmptyCatalog, GuestLink, Heading, HelpLink, Missing, Notice, Photo, PreviewExplanation, PreviewPicker, RefCopy, SectionHead, StayWarning, SummaryRows, catalogStates, g, l, stateOption, statusOptions, useGuestContext, usePreviewState } from './common';
import { PropertyReference } from './property-reference';
import './guest-anywhere-dining.css';

const terms=[l('Dine-in only.','تناول الطعام داخل المطعم فقط.'),l('One voucher per visit.','قسيمة واحدة لكل زيارة.'),l('Present the voucher before settling the bill.','قدّم القسيمة قبل تسديد الفاتورة.'),l('Cannot be combined with another offer.','لا يمكن جمعها مع عرض آخر.')];
const offerStates=[stateOption('default','Available offer','عرض متاح'),stateOption('unavailable','Unavailable offer','عرض غير متاح'),stateOption('expired','Expired offer','عرض منتهٍ'),stateOption('ineligible','Ineligible stay or branch','إقامة أو فرع غير مؤهل'),stateOption('error','Error','خطأ')];
const offerStateKeys=['default','unavailable','expired','ineligible','error'] as const;
function branchesFor(offer:OfferFixture, profile:Profile):readonly BranchFixture[]{
  if(offer.id==='courtyard-table')return profile.branches;
  return [{id:offer.id+'-sample',name:l('Sample main branch','الفرع الرئيسي التجريبي'),location:profile.city,eligible:offer.available}];
}
function Branches({offer}: {offer:OfferFixture}) {
  const {t}=useLocale();const {profile}=useGuestContext();
  return <div className="g-branch-list">{branchesFor(offer,profile).map(b=><div key={b.id} className="g-branch"><span className="g-icon-tile"><MapPin size={21}/></span><div><strong>{t(b.name)}</strong><small>{t(b.location)}</small></div><Badge tone={b.eligible?'success':'warning'}>{t(b.eligible?l('Eligible','مؤهل'):l('Not eligible','غير مؤهل'))}</Badge></div>)}</div>;
}
export function Dining() {
  const {t}=useLocale();const {profileId}=useGuestContext();const [search,setSearch]=useState('');const state=usePreviewState(['default','empty','error'] as const,'default');
  const commerce=useCommerce(profileId);
  const match=(en:string,ar:string)=>[en,ar].some(v=>v.toLowerCase().includes(search.trim().toLowerCase()));
  const shownVenues=commerce.venues.filter(v=>v.enabled&&match(v.name.en,v.name.ar));
  const shownOffers=offers.filter(o=>match(o.name.en,o.name.ar));
  return <><Heading title={l('Dining, near and far','تجارب الطعام، هنا وبجوارك')} description={l('Start with your hotel’s own dining experiences, then discover selected independent partners.','ابدأ بتجارب الطعام داخل فندقك، ثم اكتشف الشركاء المستقلين المختارين.')} back={g('explore')}/><div className="g-filter-row"><SearchField value={search} onChange={e=>setSearch(e.target.value)} placeholder={t(l('Find a dining venue','ابحث عن مطعم'))}/><PreviewPicker options={catalogStates}/></div>
  {state!=='default'||(!shownVenues.length&&!shownOffers.length)?<EmptyCatalog error={state==='error'} reset={()=>setSearch('')}/>:<>
  {!!shownVenues.length&&<section className="g-section"><SectionHead title={l('At your hotel','داخل فندقك')} description={l('Explore your hotel’s menus and order to your room, pool or beach where available.','استكشف قوائم مطاعم فندقك واطلب إلى غرفتك أو المسبح أو الشاطئ حسب التوفر.')}/><div className="g-photo-grid">{shownVenues.map(v=>{const open=venueOpen(v,commerce.now);return <GuestLink to={g('dining/resort/'+v.id)} key={v.id} className="g-photo-card"><Photo name={v.image} alt={v.name}/><div><span className="g-kicker">{t(v.cuisine)}</span><h2>{t(v.name)}</h2><p>{t(v.description)}</p><Badge tone={open?'success':'warning'} dot>{t(open?l('Accepting orders','يستقبل الطلبات'):l('Kitchen closed','المطبخ مغلق'))}</Badge><div className="g-card-meta"><span className="g-meta"><Clock3 size={15}/><bdi>{v.hours.start}–{v.hours.end}</bdi></span><ArrowRight size={18} className="ji-directional"/></div><span className="g-text-link">{t(l('Explore menu & delivery','استكشف القائمة والتوصيل'))}<ArrowRight size={16} className="ji-directional"/></span></div></GuestLink>})}</div></section>}
  {!!shownOffers.length&&<section className="g-section"><SectionHead title={l('Independent local offers','عروض محلية مستقلة')} description={l('Discover offers from independent restaurants.','اكتشف عروض المطاعم المستقلة.')} /><div className="g-photo-grid">{shownOffers.map(o=><GuestLink key={o.id} to={g('dining/'+o.id)} className="g-photo-card g-partner-card"><div className="g-card-image"><Photo name={o.image} alt={o.imageAlt}/><span className="g-image-discount"><bdi>{o.discount}%</bdi> {t(l('off','خصم'))}</span></div><div><Availability available={o.available}/><h2>{t(o.name)}</h2><p>{t(o.description)}</p><span className="g-text-link">{t(l('Restaurant & offer details','تفاصيل المطعم والعرض'))}<ArrowRight size={17} className="ji-directional"/></span></div></GuestLink>)}</div><PreviewExplanation>{t(l('Illustrative venues and offers; no booking or payment.','مطاعم وعروض توضيحية؛ لا حجز أو دفع فعلي.'))}</PreviewExplanation></section>}</>}
  {state==='default'&&!search.trim()&&<PropertyReference enabled={profileId==='dead-sea'} group="dining"/>}<HelpLink/></>;
}
export function VenueDetail() {
  const {t}=useLocale();const {profileId}=useGuestContext();const {id}=useParams();const commerce=useCommerce(profileId);const v=commerce.venues.find(x=>x.id===id);const original=venues.find(x=>x.id===id);
  if(!v)return <Missing to={g('dining')}/>;
  const open=venueOpen(v,commerce.now);
  const destinations={room:l('Your room','غرفتك'),pool:l('Poolside','بجانب المسبح'),beach:l('Beach','الشاطئ')};
  return <><Heading title={v.name} description={v.description} back={g('dining')} tag={l('Hotel dining','مطاعم الفندق')}/><div className="g-detail-layout"><div className="g-detail-visual"><Photo name={v.image} alt={l('Illustrative menu photograph','صورة توضيحية لقائمة الطعام')} eager/><div className="g-detail-caption"><Badge>{t(v.cuisine)}</Badge><Badge tone={open?'success':'warning'} dot>{t(open?l('Kitchen open','المطبخ مفتوح'):l('Kitchen closed','المطبخ مغلق'))}</Badge></div></div><article className="g-panel g-form-panel"><h2>{t(l('Dine wherever you are','استمتع بطعامك أينما كنت'))}</h2><p>{t(l('Choose your dishes and drinks, then tell us where to deliver your order.','اختر أطباقك ومشروباتك، ثم حدد المكان الذي تريد استلام الطلب فيه.'))}</p><SummaryRows rows={[{label:l('Cuisine','نوع المطبخ'),value:t(v.cuisine)},{label:l('Opening hours','ساعات العمل'),value:<bdi>{v.hours.start}–{v.hours.end}</bdi>},{label:l('Delivery destinations','أماكن التوصيل'),value:v.destinations.map(kind=>t(destinations[kind])).join(' · ')||t(l('Unavailable','غير متاح'))},{...(original?{label:l('Location','الموقع'),value:t(original.location)}:{label:l('Location','الموقع'),value:t(l('Your hotel','فندقك'))})},{label:l('Managed by','الجهة المسؤولة'),value:t(l('Your hotel','فندقك'))}]}/><ActionLink to={g('dining/resort/'+v.id+'/menu')}>{t(open?l('View menu & order','عرض القائمة والطلب'):l('Browse menu','تصفح القائمة'))}</ActionLink>{!open&&<Notice tone="warning">{t(l('Orders are not available right now. You can still browse the menu.','الطلبات غير متاحة حالياً. يمكنك تصفح القائمة.'))}</Notice>}<h2>{t(l('Plan a visit','خطط لزيارة'))}</h2><Notice>{t(l('Table reservations are unavailable.','حجز الطاولات غير متاح.'))}</Notice>{original?.service?<ActionLink secondary to={g('services/'+original.service)}>{t(l('Explore room service','استكشف خدمة الغرف'))}</ActionLink>:<ActionLink secondary to={g('services/category/food-beverage')}>{t(l('Explore food & beverage','استكشف الأطعمة والمشروبات'))}</ActionLink>}</article></div><HelpLink/></>;
}
export function RestaurantDetail() {
  const {t}=useLocale();const {id}=useParams();const offer=offerById(id);
  if(!offer)return <Missing to={g('dining')}/>;
  return <><Heading title={offer.name} description={offer.description} back={g('dining')} tag={l('Independent restaurant','مطعم مستقل')}/><div className="g-detail-layout"><div className="g-detail-visual"><Photo name={offer.image} alt={offer.imageAlt} eager/><div className="g-detail-caption"><span>{t(l('Independent partner','شريك مستقل'))}</span><Availability available={offer.available}/></div></div><article className="g-panel g-form-panel"><div className="g-offer-number"><bdi>{offer.discount}%</bdi><span>{t(l('Dining discount','خصم على الطعام'))}</span></div><h2>{t(l('Participating branches','الفروع المشاركة'))}</h2><Branches offer={offer}/><PreviewExplanation>{t(l('Example offer; not valid for a real discount.','عرض تجريبي؛ غير صالح لخصم فعلي.'))}</PreviewExplanation><ActionLink to={g('offers/'+offer.id)}>{t(l('View offer & conditions','عرض تفاصيل العرض وشروطه'))}</ActionLink></article></div><HelpLink/></>;
}
export function OfferDetail() {
  const {t}=useLocale();const {isActive}=useGuestContext();const {id}=useParams();const offer=offerById(id);
  const state=usePreviewState(offerStateKeys,'default');if(!offer)return <Missing to={g('dining')}/>;
  const available=offer.available&&state==='default'&&isActive;
  const errors={
    unavailable:l('This sample offer is not available for new voucher previews.','هذا العرض التجريبي غير متاح لمعاينات قسائم جديدة.'),
    expired:l('This example offer is outside its validity period.','هذا العرض التجريبي خارج فترة الصلاحية.'),
    ineligible:l('This example represents a stay or branch outside the offer terms.','يمثل هذا المثال إقامة أو فرعاً خارج شروط العرض.'),
    error:l('The offer preview could not be opened. Return to the catalog or use inspection tools to change the example.','تعذر فتح معاينة العرض. عد إلى الكتالوج أو استخدم أدوات المعاينة لتغيير المثال.'),
  };
  return <><Heading title={l('Dining offer','عرض المطعم')} description={offer.name} back={g('dining/'+offer.id)} tag={l('Independent partner offer','عرض شريك مستقل')}/><PreviewPicker options={offerStates}/><StayWarning/>{state!=='default'&&<Notice tone={state==='error'?'danger':'warning'}>{t(errors[state])}</Notice>}{!offer.available&&state==='default'&&<Notice tone="warning">{t(errors.unavailable)}</Notice>}<div className="g-detail-layout"><div className="g-detail-visual"><Photo name={offer.image} alt={offer.imageAlt} eager/><div className="g-detail-caption"><span>{t(offer.name)}</span><Availability available={available}/></div></div><article className="g-panel g-form-panel"><div className="g-offer-number"><bdi>{offer.discount}%</bdi><span>{t(l('Off your dining bill','خصم على فاتورة الطعام'))}</span></div><p>{t(offer.description)}</p><SummaryRows rows={[{label:l('Offer period','فترة العرض'),value:t(l('1 Nov – 31 Dec 2026','١ نوفمبر – ٣١ ديسمبر ٢٠٢٦'))},{label:l('Payment','الدفع'),value:t(l('Directly at the restaurant','مباشرة لدى المطعم'))}]}/><h2>{t(l('Conditions','الشروط'))}</h2><ul className="g-terms">{terms.map(term=><li key={term.en}><CheckCircle2 size={17}/>{t(term)}</li>)}</ul><h2>{t(l('Eligible branches','الفروع المؤهلة'))}</h2><Branches offer={offer}/><PreviewExplanation>{t(l('This voucher cannot be used for real redemption.','هذه القسيمة غير صالحة للاستخدام الفعلي.'))}</PreviewExplanation>{available?<ActionLink to={g('vouchers/'+offer.reference)}>{t(l('Open voucher preview','فتح معاينة القسيمة'))}</ActionLink>:<Button disabled size="lg">{t(l('Open voucher preview','فتح معاينة القسيمة'))}</Button>}</article></div><HelpLink/></>;
}
const voucherNotes={
 issued:l('Illustrative issued voucher.','قسيمة صادرة توضيحية.'),
 redeemed:l('Alternate example: this voucher was redeemed on 26 November at 19:24.','مثال بديل: تم استخدام القسيمة في ٢٦ نوفمبر الساعة ١٩:٢٤.'),
 expired:l('Alternate example: this voucher expired on 23 November 2026.','مثال بديل: انتهت صلاحية القسيمة في ٢٣ نوفمبر ٢٠٢٦.'),
 revoked:l('Alternate example: this voucher was revoked by the issuing partner.','مثال بديل: ألغى الشريك المُصدر هذه القسيمة.'),
};
export function Voucher() {
  const {t}=useLocale();const {id}=useParams();const {profile}=useGuestContext();const offer=offerByRef(id);
  const state=usePreviewState(voucherStates,'issued');
  if(!offer||!offer.available)return <Missing to={g('dining')}/>;
  const eligible=branchesFor(offer,profile).filter(b=>b.eligible);
  return <div className="g-voucher-page">
    <Heading title={l('Your dining voucher','قسيمة الطعام الخاصة بك')} back={g('offers/'+offer.id)}/>
    <PreviewPicker options={statusOptions(voucherStates)} defaultValue="issued"/>
    <div className="g-review-layout g-voucher-layout">
      <article className="g-voucher">
        <div className="g-voucher-main">
          <div className="g-voucher-discount"><strong><bdi>{offer.discount}%</bdi></strong><span>{t(l('Off dining','خصم على الطعام'))}</span></div>
          <div className="g-voucher-identity"><span>{t(l('Sample voucher','قسيمة توضيحية'))}</span><h2>{t(offer.name)}</h2><StatusChip status={state}/></div>
        </div>
        <div className="g-voucher-ref">
          <div className="g-voucher-code"><span>{t(l('Voucher reference','مرجع القسيمة'))}</span><bdi>{offer.reference}</bdi><RefCopy value={offer.reference}/></div>
          <QRPreview title={t(l('Voucher QR illustration','رسم توضيحي لرمز القسيمة'))} className="g-voucher-qr"/>
        </div>
        <p className="g-voucher-safety">{t(l('Not valid for real redemption.','لا تصلح للاستخدام الفعلي.'))}</p>
      </article>
      <aside className="g-panel g-form-panel g-voucher-eligibility">
        <h2>{t(l('Eligible branches','الفروع المؤهلة'))}</h2>
        <Branches offer={offer}/>
        <Notice tone={state==='revoked'?'danger':state==='expired'?'warning':state==='redeemed'?'success':'info'}>{t(voucherNotes[state])}</Notice>
        <SummaryRows rows={[{label:l('Source property','الفندق المصدر'),value:t(profile.name)},{label:l('Expiry','انتهاء الصلاحية'),value:t(state==='expired'?l('23 Nov 2026','٢٣ نوفمبر ٢٠٢٦'):l('31 Dec 2026','٣١ ديسمبر ٢٠٢٦'))},...(state==='redeemed'&&eligible[0]?[{label:l('Redemption branch','فرع الاستخدام'),value:t(eligible[0].name)}]:[]),{label:l('Payment','الدفع'),value:t(l('At restaurant only','لدى المطعم فقط'))}]}/>
        <ul className="g-terms">{terms.map(term=><li key={term.en}><CheckCircle2 size={17}/>{t(term)}</li>)}</ul>
        <ActionLink to={g('activity')} secondary>{t(l('Back to my activity','العودة إلى نشاطي'))}</ActionLink>

      </aside>
    </div>
    <div className="g-inline-note"><ShieldCheck size={18}/>{t(l('The restaurant sees voucher and hotel context only, never a guest’s room.','يرى المطعم معلومات القسيمة والفندق فقط، دون رقم غرفة النزيل.'))}<Utensils size={17}/>{t(l('No table booking','لا حجز طاولة'))}</div>
    <HelpLink/>
  </div>;
}
