import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useGuestFormDraft } from '@/app/guest-presentation';
import { ArrowRight, ConciergeBell, ShieldCheck } from 'lucide-react';
import { useLocale } from '@/app/providers';
import { Button, FormField, SearchField, StatusChip, Timeline } from '@/components';
import { categories, requestStates, serviceById, serviceByRef, services } from '@/fixtures/guest';
import type { ServiceFixture } from '@/fixtures/guest';
import { departments, sampleRefs, statusLabels } from '@/fixtures/shared';
import { formatNumber } from '@/lib/format';
import { ActionLink, Availability, Confirmation, EmptyCatalog, ExampleTime, GuestLink, Heading, HelpLink, Missing, Notice, Photo, PreviewExplanation, PreviewPicker, Price, Quantity, RoomLine, SectionHead, StayWarning, SummaryRows, catalogStates, g, icons, l, standardStates, stateOption, statusOptions, useGuestContext, usePreviewState, useRouteDraftState, useRouteForm } from './common';
import { PropertyReference } from './property-reference';

function ServiceRow({service}: {service:ServiceFixture}) {
  const {t}=useLocale();const Icon=icons[service.category];
  return <GuestLink className="g-service-row" to={g('services/'+service.id)}><span className="g-icon-tile"><Icon size={26} strokeWidth={1.5} aria-hidden="true"/></span><div className="g-service-row-copy"><h3>{t(service.name)}</h3><p>{t(service.description)}</p><ExampleTime value={service.minutes}/></div><div className="g-service-end"><Price minor={service.price}/><Availability available={service.available}/></div><ArrowRight className="ji-directional g-row-arrow" size={18} aria-hidden="true"/></GuestLink>;
}
export function ServiceCatalog() {
  const {t}=useLocale();const {profileId}=useGuestContext();const {category}=useParams();const [search,setSearch]=useState('');
  const state=usePreviewState(['default','empty','error'] as const,'default');
  const selected=categories.find(c=>c.id===category);
  if(category&&!selected)return <Missing to={g('services')}/>;
  const filtered=services.filter(s=>(!category||s.category===category)&&[s.name.en,s.name.ar,s.description.en,s.description.ar].some(x=>x.toLowerCase().includes(search.trim().toLowerCase())));
  return <><Heading title={selected?.name||l('Hotel services','خدمات الفندق')} description={selected?.description||l('A little more comfort, whenever you need it. Services are handled by your hotel.','مزيد من الراحة متى احتجت إليها. يتولى فندقك تقديم الخدمات.')} back={selected?g('services'):g('home')} tag={l('Your hotel concierge','رفيقك الفندقي')}/>
    <RoomLine/><StayWarning/>
    <div className="g-filter-row"><SearchField value={search} onChange={e=>setSearch(e.target.value)} placeholder={t(l('Find a hotel service','ابحث عن خدمة فندقية'))}/><PreviewPicker options={catalogStates}/></div>
    <nav className="g-filter-tabs" aria-label={t(l('Service categories','فئات الخدمات'))}><GuestLink to={g('services')} aria-current={!category?'page':undefined}>{t(l('All services','كل الخدمات'))}</GuestLink>{categories.map(c=><GuestLink key={c.id} to={g('services/category/'+c.id)} aria-current={category===c.id?'page':undefined}>{t(c.name)}</GuestLink>)}</nav>
    {state!=='default'||!filtered.length?<EmptyCatalog error={state==='error'} reset={()=>setSearch('')}/>:<div className="g-catalog-layout"><div className="g-service-groups">{categories.filter(c=>filtered.some(s=>s.category===c.id)).map(c=><section className="g-section" key={c.id}><SectionHead title={c.name} description={c.description}/><div className="g-service-list">{filtered.filter(s=>s.category===c.id).map(s=><ServiceRow service={s} key={s.id}/>)}</div></section>)}</div><aside className="g-catalog-aside"><Photo name="towels" alt={l('Folded fresh towels on a bed','مناشف نظيفة مطوية على السرير')}/><div><h2 className="ji-display">{t(l('Comfort is in the details.','الراحة في التفاصيل.'))}</h2><p>{t(l('Find everything you need for a comfortable stay.','كل ما تحتاجه لإقامة مريحة.'))}</p><HelpLink/></div></aside></div>}
    {state==='default'&&!category&&!search.trim()&&<PropertyReference enabled={profileId==='dead-sea'} group="services"/>}
  </>;
}

interface ServiceForm {quantity:number;note:string}
const serviceDefault=(service:ServiceFixture):ServiceForm=>({quantity:service.id==='extra-towels'?sampleRefs.towelsQuantity:1,note:''});
const formStates=[...standardStates,stateOption('invalid','Invalid quantity','كمية غير صالحة')];
const serviceStateValues=['default','unavailable','error','invalid'] as const;
function ServiceIssue({state,available}: {state:typeof serviceStateValues[number];available:boolean}) {
  const {t}=useLocale();
  if(!available||state==='unavailable')return <Notice tone="warning"><strong>{t(l('Currently unavailable','غير متاح حالياً'))}</strong><p>{t(l('Choose another service or explore reception assistance.','اختر خدمة أخرى أو استكشف مساعدة الاستقبال.'))}</p></Notice>;
  if(state==='error')return <Notice tone="danger">{t(l('Unable to review the request. Return to hotel services.','تعذرت مراجعة الطلب. عد إلى خدمات الفندق.'))}</Notice>;
  if(state==='invalid')return <Notice tone="danger">{t(l('Quantity must be between 1 and 8.','يجب أن تكون الكمية بين ١ و٨.'))}</Notice>;
  return null;
}
export function ServiceDetail() {
  const {id}=useParams();const service=serviceById(id);
  return service?<ServiceDetailContent key={service.id} service={service}/>:<Missing to={g('services')}/>;
}
function ServiceDetailContent({service}:{service:ServiceFixture}) {
  const {t}=useLocale();const {isActive,profileId,room,stay}=useGuestContext();
  const initial=useRouteForm(serviceDefault(service));
  const [draft,setDraft]=useGuestFormDraft<ServiceForm>(['service',profileId,room,stay,service.id].join(':'),{quantity:Number.isInteger(initial.quantity)&&initial.quantity>0&&initial.quantity<=8?initial.quantity:serviceDefault(service).quantity,note:typeof initial.note==='string'?initial.note:''});
  const {quantity,note}=draft;
  const state=usePreviewState(serviceStateValues,'default');const canContinue=isActive&&service.available&&state==='default';const Icon=icons[service.category];
  return <><Heading title={service.name} description={service.description} back={g('services/category/'+service.category)} tag={departments[service.department]}/><PreviewPicker options={formStates}/><StayWarning/><ServiceIssue state={state} available={service.available}/>
    <div className="g-detail-layout"><div className="g-detail-visual">{service.image?<Photo name={service.image} alt={service.name} eager/>:<div className="g-detail-symbol"><Icon size={74} strokeWidth={1.1}/><span>{t(departments[service.department])}</span></div>}<div className="g-detail-caption"><Availability available={service.available&&state!=='unavailable'}/><ExampleTime value={service.minutes}/></div></div>
    <div className="g-panel g-form-panel"><RoomLine/><div className="g-title-price"><h2>{t(l('Your request','طلبك'))}</h2><Price minor={service.price}/></div><SummaryRows rows={[{label:l('Hotel department','قسم الفندق'),value:t(departments[service.department])},{label:l('Service hours','ساعات الخدمة'),value:<bdi>{service.hours}</bdi>}]}/>
      <Quantity value={state==='invalid'?0:quantity} onChange={quantity=>setDraft({...draft,quantity})}/><FormField label={t(l('Optional note','ملاحظة اختيارية'))} htmlFor="service-note" hint={t(l('Use sample text only, without personal information.','استخدم نصاً تجريبياً فقط دون معلومات شخصية.'))}><textarea id="service-note" value={note} onChange={e=>setDraft({...draft,note:e.target.value})} maxLength={200} rows={3} placeholder={t(l('e.g. Please leave at the door','مثال: يرجى تركها عند الباب'))}/></FormField>
      <div className="g-total"><span>{t(l('Total','الإجمالي'))}</span><Price minor={service.price*quantity}/></div>
      <PreviewExplanation>{t(l('No request will be sent to the hotel.','لن يتم إرسال أي طلب إلى الفندق.'))}</PreviewExplanation>
      {canContinue?<ActionLink to={g('services/'+service.id+'/review')} state={{quantity,note}}>{t(l('Review request','مراجعة الطلب'))}</ActionLink>:<Button disabled size="lg">{t(l('Review request','مراجعة الطلب'))}</Button>}
    </div></div><HelpLink/></>;
}
export function ServiceReview() {
  const {id}=useParams();const service=serviceById(id);return service?<ServiceReviewContent service={service}/>:<Missing to={g('services')}/>;
}
function ServiceReviewContent({service}:{service:ServiceFixture}) {
  const {t,locale}=useLocale();const {room,profile,isActive}=useGuestContext();
  const form=useRouteForm(serviceDefault(service));const quantity=Number.isInteger(form.quantity)&&form.quantity>=1&&form.quantity<=8?form.quantity:serviceDefault(service).quantity;
  const note=typeof form.note==='string'?form.note:'';
  const state=usePreviewState(serviceStateValues,'default');const canContinue=service.available&&isActive&&state==='default';
  return <><Heading title={l('Review your request','راجع طلبك')} description={l('Check the room, quantity and request details.','تحقق من الغرفة والكمية وتفاصيل الطلب.')} back={g('services/'+service.id)} backState={{quantity,note}}/><PreviewPicker options={formStates}/><StayWarning/><ServiceIssue state={state} available={service.available}/><div className="g-review-layout"><article className="g-panel g-form-panel"><div className="g-review-item">{service.image?<Photo name={service.image} alt={service.name}/>:<span className="g-icon-tile"><ConciergeBell size={32}/></span>}<div><h2>{t(service.name)}</h2><p>{t(departments[service.department])}</p></div><Price minor={service.price}/></div><SummaryRows rows={[{label:l('Quantity','الكمية'),value:formatNumber(state==='invalid'?0:quantity,locale)},{label:l('Room','الغرفة'),value:<bdi>{room}</bdi>},{label:l('Hotel','الفندق'),value:t(profile.name)},{label:l('Estimated time','الوقت المقدر'),value:t(service.minutes)},{label:l('Note','الملاحظة'),value:note||t(l('None','لا توجد'))}]}/><GuestLink to={g('services/'+service.id)} state={{quantity,note}} className="g-text-link">{t(l('Edit request','تعديل الطلب'))}</GuestLink></article><aside className="g-panel g-form-panel"><h2>{t(l('Request summary','ملخص الطلب'))}</h2><SummaryRows rows={[{label:l('Unit price','سعر الوحدة'),value:<Price minor={service.price}/>},{label:l('Quantity','الكمية'),value:formatNumber(quantity,locale)}]}/><div className="g-total"><strong>{t(l('Total','الإجمالي'))}</strong><Price minor={service.price*quantity}/></div><Notice>{t(service.price?l('Any real service charge would be handled by the hotel.','يتولى الفندق أي رسوم خدمة فعلية.'):l('Complimentary service.','خدمة مجانية.'))}</Notice><PreviewExplanation>{t(l('No request will be sent and no charge will be collected.','لن يتم إرسال طلب أو تحصيل رسوم.'))}</PreviewExplanation>{canContinue?<ActionLink to={g('services/'+service.id+'/confirmation')} state={{quantity,note}}>{t(l('Open confirmation preview','فتح معاينة التأكيد'))}</ActionLink>:<Button disabled size="lg">{t(l('Open confirmation preview','فتح معاينة التأكيد'))}</Button>}</aside></div></>;
}
export function ServiceConfirmation() {
  const {t}=useLocale();const {id}=useParams();const service=serviceById(id);const {isActive}=useGuestContext(); const backState=useRouteDraftState();
  const state=usePreviewState(['default','error','unavailable'] as const,'default');
  if(!service)return <Missing to={g('services')}/>;
  return <><PreviewPicker options={standardStates}/>{state==='default'&&isActive&&service.available?<Confirmation title={l('Your request confirmation','تأكيد طلبك')} description={l('Illustrative confirmation. No request was sent to the hotel.','تأكيد توضيحي؛ لم يُرسل أي طلب إلى الفندق.')} reference={service.reference} to={g('requests/'+service.reference)} back={g('services/'+service.id+'/review')} backState={backState}/>:<><Heading title={l('Request confirmation unavailable','تأكيد الطلب غير متاح')} description={l('Return to the review or use inspection tools to change the example.','عد إلى المراجعة أو استخدم أدوات المعاينة لتغيير المثال.')} back={g('services/'+service.id+'/review')} backState={backState}/><div className="g-panel g-form-panel"><StayWarning/><ServiceIssue state={state} available={service.available}/><ActionLink to={g('services/'+service.id+'/review')} state={backState} secondary>{t(l('Return to review','العودة للمراجعة'))}</ActionLink></div></>}</>;
}
const descriptions={
 pending:l('Awaiting the hotel team’s response.','بانتظار رد فريق الفندق.'),
 accepted:l('The hotel team has accepted the example request.','وافق فريق الفندق على الطلب التجريبي.'),
 in_progress:l('The hotel team is preparing the service.','يقوم فريق الفندق بتجهيز الخدمة.'),
 completed:l('The example service has been completed.','اكتملت الخدمة التجريبية.'),
 rejected:l('Example reason: the department cannot fulfill this service at the requested time.','سبب تجريبي: لا يستطيع القسم تنفيذ الخدمة في الوقت المطلوب.'),
 cancelled:l('Example cancellation before fulfillment.','مثال للإلغاء قبل التنفيذ.'),
};
export function ServiceTracking() {
  const {t,locale}=useLocale();const {id}=useParams();const service=serviceByRef(id);const {profile}=useGuestContext();
  const state=usePreviewState(requestStates,'pending');
  if(!service)return <Missing to={g('activity')}/>;
  const quantity=serviceDefault(service).quantity;
  const steps=['pending','accepted','in_progress','completed'] as const;
  const timelineStates=state==='rejected'||state==='cancelled'?['pending',state] as const:steps.slice(0,steps.indexOf(state)+1);
  const times=['13:52','13:55','14:02','14:16'];
  return <><Heading title={l('Hotel request tracking','متابعة طلب الفندق')} description={l('Review the request status and timeline.','راجع حالة الطلب وسجله الزمني.')} back={g('activity')}/><PreviewPicker options={statusOptions(requestStates)} defaultValue="pending"/><div className="g-review-layout"><article className="g-panel g-form-panel"><div className="g-tracking-head"><div><span className="g-kicker">{t(l('Sample request','طلب تجريبي'))}</span><h2>{t(service.name)}</h2><bdi>{service.reference}</bdi></div><StatusChip status={state}/></div><Notice tone={state==='rejected'?'danger':state==='cancelled'?'warning':state==='completed'?'success':'info'}>{t(descriptions[state])}</Notice><SummaryRows rows={[{label:l('Room','الغرفة'),value:<bdi>{sampleRefs.room}</bdi>},{label:l('Hotel','الفندق'),value:t(profile.name)},{label:l('Quantity','الكمية'),value:formatNumber(quantity,locale)},{label:l('Department','القسم'),value:t(departments[service.department])},{label:l('Total','الإجمالي'),value:<Price minor={service.price*quantity}/>},{label:l('Created','وقت الإنشاء'),value:t(l('30 Nov 2026 · 13:52','٣٠ نوفمبر ٢٠٢٦ · ١٣:٥٢'))}]}/><div className="g-actions"><ActionLink secondary to={g('activity')}>{t(l('Back to activity','العودة للنشاط'))}</ActionLink></div></article><aside className="g-panel g-form-panel"><h2>{t(l('Timeline','السجل الزمني'))}</h2><Timeline items={timelineStates.map((s,i)=>({id:s,title:t(statusLabels[s]),detail:t(descriptions[s]),time:<bdi>{times[i]}</bdi>,tone:s==='completed'?'success':s==='rejected'?'danger':s==='cancelled'?'warning':'neutral',current:i===timelineStates.length-1}))}/><PreviewExplanation>{t(l('Illustrative history. No live status changes.','سجل توضيحي؛ لا تحديثات فعلية.'))}</PreviewExplanation><HelpLink/></aside></div><div className="g-inline-note"><ShieldCheck size={18}/>{t(l('Hotel-owned service · no external merchant involved','خدمة يتولاها الفندق · لا يتدخل متجر خارجي'))}</div></>;
}
