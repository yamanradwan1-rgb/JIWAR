import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarClock, Clock3, MapPin, PackageCheck, Truck, XCircle } from 'lucide-react';
import { Badge, Button, Card, Dialog, FormField, SearchField, StatusChip, Tabs, Timeline } from '@/components';
import { statusLabels, statusTones, getProfile } from '@/fixtures/shared';
import { openStatuses, orderStatuses, total } from '@/fixtures/merchant';
import type { Order } from '@/fixtures/merchant';
import type { MerchantOrderStatus } from '@/types';
import { BackLink, NoResults, NotFound, OrderImage, Page, PreviewInfo, PropertyName, SampleDate, SectionTitle, ViewToggle, useMerchant, usePreview } from './common';

const statuses = ['all', ...orderStatuses] as const;
type StatusFilter = (typeof statuses)[number];

function OrderCard({order:o}: {order:Order}) {
  const {tr,t,money,time}=useMerchant();
  return <Link className="m-board-order" to={'/merchant/orders/'+o.id}><div className="m-board-order-top"><bdi className="m-ref">{o.id}</bdi><strong><bdi>{money(total(o))}</bdi></strong></div><div className="m-board-product"><OrderImage order={o}/><div><strong>{t(o.title)}</strong><small>{o.quantity} × {tr('item','منتج')}</small></div></div><p><MapPin size={14}/><PropertyName order={o}/></p><div className="m-board-time"><Clock3 size={15}/>{o.confirmed?tr('Confirmed','مؤكد'):tr('Requested','مطلوب')}: <bdi>{time(o.confirmed??o.requested)}</bdi></div>{o.reason&&<small>{t(o.reason)}</small>}<StatusChip status={o.status}/></Link>;
}
export function Orders() {
  const {tr,t,time,money,rows}=useMerchant();
  const [params,setParams]=useSearchParams();
  const raw=params.get('status')??'all';
  const status:StatusFilter=statuses.includes(raw as StatusFilter)?raw as StatusFilter:'all';
  const [query,setQuery]=useState(''),[view,setView]=useState<'grid'|'list'>('list'),[sort,setSort]=useState('attention'),[property,setProperty]=useState('all');
  const filtered=rows.filter(o=>(property==='all'||o.propertyId===property)&&[o.id,o.title.en,o.title.ar,getProfile(o.propertyId).name.en,getProfile(o.propertyId).name.ar].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));
  const attentionRank=(o:Order)=>o.status==='pending'?0:openStatuses.includes(o.status)?1:2;
  const deliveryTime=(a:Order,b:Order)=>(a.confirmed??a.requested).localeCompare(b.confirmed??b.requested);
  const visible=filtered.filter(o=>status==='all'||o.status===status).sort((a,b)=>sort==='newest'?b.created.localeCompare(a.created):sort==='requested'?a.requested.localeCompare(b.requested):sort==='attention'?(attentionRank(a)-attentionRank(b)||deliveryTime(a,b)):deliveryTime(a,b));
  const reset=()=>{setQuery('');setProperty('all');setParams({});setSort('attention')};
  const filterTabs=statuses.map(s=>({value:s,label:s==='all'?tr('All orders','كل الطلبات'):t(statusLabels[s]),count:filtered.filter(o=>s==='all'||o.status===s).length}));
  const boardGroups=status==='all'?orderStatuses:[status as MerchantOrderStatus];
  return <Page title={tr('Order queue','قائمة الطلبات')} subtitle={tr('Prepare gifts and coordinate reception handoffs.','جهّز الهدايا ونسّق تسليمها للاستقبال.')} actions={<SampleDate/>}>
    <div className="m-queue-summary m-orders-summary"><div><span className="m-queue-icon"><PackageCheck size={23}/></span><div><strong>{rows.filter(o=>openStatuses.includes(o.status)).length} {tr('open orders','طلبات مفتوحة')}</strong><small>{tr('Across properties','عبر العقارات')}</small></div></div><div><span className="m-queue-icon m-queue-icon-amber"><CalendarClock size={23}/></span><div><strong>{rows.filter(o=>o.status==='pending').length} {tr('awaiting a decision','بانتظار القرار')}</strong><small>{tr('Requested, not confirmed','المطلوب ليس مؤكدًا')}</small></div></div></div>
    <div className="m-order-filter"><Tabs label={tr('Order status','حالة الطلب')} items={filterTabs} value={status} onChange={s=>setParams(s==='all'?{}:{status:s})}/><div className="m-filter"><SearchField label={tr('Search order, gift or property','بحث عن طلب أو هدية أو عقار')} value={query} onChange={e=>setQuery(e.target.value)}/><select className="ji-input" aria-label={tr('Property','العقار')} value={property} onChange={e=>setProperty(e.target.value)}><option value="all">{tr('All properties','كل العقارات')}</option><option value="dead-sea">{t(getProfile('dead-sea').shortName)}</option><option value="maison-noura">{t(getProfile('maison-noura').shortName)}</option></select><select className="ji-input" aria-label={tr('Sort orders','ترتيب الطلبات')} value={sort} onChange={e=>setSort(e.target.value)}><option value="attention">{tr('Attention first','الأولوية للمتابعة')}</option><option value="time">{tr('Handoff time','وقت التسليم')}</option><option value="requested">{tr('Requested time','الوقت المطلوب')}</option><option value="newest">{tr('Newest first','الأحدث أولًا')}</option></select><ViewToggle value={view} onChange={setView}/></div></div>
    <div className="m-result-line"><span aria-live="polite">{visible.length} {tr('orders shown','طلبات معروضة')}</span>{(status!=='all'||property!=='all'||query)&&<Button variant="ghost" onClick={reset}>{tr('Clear filters','مسح التصفية')}</Button>}</div>
    {!visible.length?<NoResults onReset={reset}/>:view==='grid'?<div className="m-board" role="region" tabIndex={0} aria-label={tr('Fulfillment board','لوحة التنفيذ')}>{boardGroups.map(s=><section className="m-board-column" key={s}><div className="m-board-heading"><StatusChip status={s}/><span>{visible.filter(o=>o.status===s).length}</span></div>{visible.filter(o=>o.status===s).map(o=><OrderCard key={o.id} order={o}/>)}{!visible.some(o=>o.status===s)&&<div className="m-board-empty">{tr('No matching orders','لا توجد طلبات مطابقة')}</div>}</section>)}</div>:<Card className="m-order-table-card"><div className="m-order-table"><div className="m-order-table-head" aria-hidden="true"><span>{tr('Order / gift','الطلب / الهدية')}</span><span>{tr('Property','العقار')}</span><span>{tr('Requested','مطلوب')}</span><span>{tr('Confirmed','مؤكد')}</span><span>{tr('Value','القيمة')}</span><span>{tr('Status','الحالة')}</span><span/></div>{visible.map(o=><Link className="m-order-row" to={'/merchant/orders/'+o.id} key={o.id}><div className="m-order-item"><OrderImage order={o}/><div><bdi className="m-ref">{o.id}</bdi><strong>{t(o.title)}</strong><small>{o.quantity} × {tr('item','منتج')}</small></div></div><div className="m-order-cell"><span>{tr('Property','العقار')}</span><PropertyName order={o}/></div><div className="m-order-cell"><span>{tr('Requested','مطلوب')}</span><bdi>{time(o.requested)}</bdi></div><div className="m-order-cell"><span>{tr('Confirmed','مؤكد')}</span><bdi className={o.confirmed?'':'ji-muted'}>{time(o.confirmed)}</bdi></div><div className="m-order-cell m-order-value"><span>{tr('Value','القيمة')}</span><strong><bdi>{money(total(o))}</bdi></strong></div><div><StatusChip status={o.status}/></div><ArrowRight size={17} className="ji-directional m-row-arrow"/></Link>)}</div></Card>}
    <PreviewInfo>{tr('Gifts are prepared by the merchant for handoff at reception.','يجهّز المتجر الهدايا للتسليم في الاستقبال.')}</PreviewInfo>
  </Page>;
}

type PreviewAction='accepted'|'rejected'|'cancelled'|'preparing'|'out_for_delivery'|'delivered'|'delivery_failed';
const allowed: Partial<Record<MerchantOrderStatus, readonly PreviewAction[]>>={pending:['accepted','rejected','cancelled'],accepted:['preparing','cancelled'],preparing:['out_for_delivery','cancelled'],out_for_delivery:['delivered','delivery_failed']};
const labels: Record<PreviewAction, {en:string;ar:string}>={
  accepted:{en:'Review acceptance',ar:'مراجعة القبول'},rejected:{en:'Review rejection',ar:'مراجعة الرفض'},cancelled:{en:'Review cancellation',ar:'مراجعة الإلغاء'},
  preparing:{en:'Review preparation',ar:'مراجعة التجهيز'},out_for_delivery:{en:'Review dispatch',ar:'مراجعة الإرسال'},delivered:{en:'Review delivery',ar:'مراجعة التسليم'},delivery_failed:{en:'Review failed delivery',ar:'مراجعة تعذر التسليم'},
};
const reasons: PreviewAction[]=['rejected','cancelled','delivery_failed'];
function DeliveryPreview({order:o,action,onClose}:{order:Order;action:PreviewAction;onClose:()=>void}) {
  const {tr,t,time,money}=useMerchant();
  const [confirmed,setConfirmed]=useState(o.requested.slice(11,16)),[reason,setReason]=useState(''),[checked,setChecked]=useState(false),[attempted,setAttempted]=useState(false),[review,setReview]=useState(false);
  const needsReason=reasons.includes(action);
  const needsCheck=!needsReason;
  const changed=action==='accepted'&&confirmed!==o.requested.slice(11,16);
  const validTime=action!=='accepted'||(/^([01]\d|2[0-3]):[0-5]\d$/.test(confirmed)&&confirmed>=o.created.slice(11,16)&&confirmed>='09:00'&&confirmed<='20:00');
  const valid=validTime&&(!needsReason||reason.trim().length>0)&&(!needsCheck||checked);
  const notes:Partial<Record<PreviewAction,string>>={
    accepted:tr('Review price, availability and the proposed delivery time.','راجع السعر والتوفر وموعد التسليم المقترح.'),
    preparing:tr('Review the product snapshot, quantity and optional message before preparing.','راجع بيانات المنتج والكمية ورسالة الإهداء قبل التجهيز.'),
    out_for_delivery:tr('Review the prepared gift and the approved reception handoff before dispatch.','راجع الهدية المجهزة ونقطة الاستقبال المصرح بها قبل الإرسال.'),
    delivered:tr('Only an authorized reception handoff would qualify as delivered.','يُعد الطلب مسلّمًا فقط عند التسليم في نقطة استقبال مصرح بها.'),
  };
  return <Dialog open onClose={onClose} title={t(labels[action])+' · '+tr('Review','مراجعة')} description={tr('Order','الطلب')+' '+o.id} footer={review?<Button onClick={onClose}>{tr('Close preview','إغلاق المعاينة')}</Button>:<><Button variant="secondary" onClick={onClose}>{tr('Cancel preview','إلغاء المعاينة')}</Button><Button onClick={()=>{setAttempted(true);if(valid)setReview(true)}}>{tr('Review proposed state','مراجعة الحالة المقترحة')}</Button></>}>
    <div className="ji-stack">
      {review?<><div className="m-preview-result"><StatusChip status={o.status}/><ArrowRight className="ji-directional" size={19}/><StatusChip status={changed?'pending':action}/></div>{changed?<PreviewInfo>{tr('The proposed time differs from the request. Guest approval would be required; no confirmation has been made.','يختلف الوقت المقترح عن الطلب. يلزم قبول النزيل؛ لم يتم تأكيد الموعد.')}</PreviewInfo>:<p>{tr('Proposed state only. This order still has its original status.','الحالة المقترحة للمعاينة فقط. لا يزال الطلب بحالته الأصلية.')}</p>}{action==='accepted'&&<div className="m-time-compare"><div><small>{tr('Requested','مطلوب')}</small><strong>{time(o.requested)}</strong></div><div><small>{tr('Proposed','مقترح')}</small><strong><bdi>{confirmed}</bdi></strong></div></div>}{needsReason&&<p>{tr('Proposed reason','السبب المقترح')}: {reason}</p>}<PreviewInfo>{tr('No action, event, message or delivery was created.','لم يتم تنفيذ إجراء أو إنشاء حدث أو إرسال رسالة أو تسليم.')}</PreviewInfo></>:<>
        {notes[action]&&<p>{notes[action]}</p>}
        <div className="m-modal-order"><OrderImage order={o}/><div><strong>{t(o.title)}</strong><small>{o.quantity} × {money(o.unitPrice)}</small></div><StatusChip status={o.status}/></div>
        {action==='accepted'&&<><div className="m-time-compare"><div><small>{tr('Guest requested','طلب النزيل')}</small><strong>{time(o.requested)}</strong></div><div><small>{tr('Confirmed','مؤكد')}</small><strong>{time(o.confirmed)}</strong></div></div><FormField label={tr('Proposed delivery time (Amman)','موعد التسليم المقترح (عمّان)')} htmlFor="m-confirm-time" error={attempted&&!validTime?tr('Choose a time after receipt, within 09:00–20:00.','اختر موعدًا بعد استلام الطلب وبين 09:00 و20:00.'):undefined}><input id="m-confirm-time" type="time" dir="ltr" value={confirmed} onChange={e=>setConfirmed(e.target.value)} aria-invalid={attempted&&!validTime}/></FormField>{changed&&<PreviewInfo>{tr('A changed time needs guest approval. The order would remain pending.','يحتاج تغيير الموعد إلى موافقة النزيل. سيبقى الطلب قيد الانتظار.')}</PreviewInfo>}</>}
        {needsReason&&<FormField label={tr('Reason for proposed action','سبب الإجراء المقترح')} htmlFor="m-reason" required error={attempted&&!reason.trim()?tr('Enter a reason.','أدخل سببًا.'):undefined}><textarea id="m-reason" aria-required="true" aria-invalid={attempted&&!reason.trim()} value={reason} onChange={e=>setReason(e.target.value)} maxLength={240} rows={3}/></FormField>}
        {needsCheck&&<><label className="m-check"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>{tr('I have reviewed the illustrative details.','راجعت التفاصيل التوضيحية.')}</label>{attempted&&!checked&&<span className="ji-field-error" role="alert">{tr('Review the details before continuing.','راجع التفاصيل قبل المتابعة.')}</span>}</>}
        <PreviewInfo>{tr('This only previews the next screen. The order will not change.','هذه معاينة للشاشة التالية فقط. لن يتغير الطلب.')}</PreviewInfo>
      </>}
    </div>
  </Dialog>;
}
export function OrderDetail() {
  const {id}=useParams();
  const {tr,t,money,time,rows}=useMerchant();
  const {preview:action,show:showAction,close:closeAction}=usePreview<PreviewAction>();
  const o=rows.find(o=>o.id===id);
  if(!o)return <NotFound to="/merchant/orders"/>;
  const options=allowed[o.status]??[];
  return <Page title={<>{tr('Order','الطلب')} <bdi>{o.id}</bdi></>} subtitle={tr('Merchant order','طلب متجر')} back={<BackLink to="/merchant/orders">{tr('Back to order queue','العودة إلى قائمة الطلبات')}</BackLink>} actions={<><StatusChip status={o.status}/>{options[0]&&<Button onClick={()=>showAction(options[0])}>{tr('Review next step','مراجعة الخطوة التالية')}<ArrowRight className="ji-directional" size={17}/></Button>}</>}>
    <div className="m-order-hero"><div><Badge tone="neutral">{tr('Independent merchant','متجر مستقل')}</Badge><h2>{t(o.title)}</h2><p>{tr('Received','تم الاستلام')} · <bdi>{time(o.created)}</bdi> · <PropertyName order={o}/></p></div><div className="m-order-hero-total"><span>{tr('Item total','إجمالي المنتجات')}</span><strong><bdi>{money(total(o))}</bdi></strong><small>{tr('No payment processed','لم تتم معالجة أي دفعة')}</small></div></div>
    <div className="m-detail-grid m-order-detail-grid"><div className="ji-stack">
      <Card className="m-panel m-schedule"><SectionTitle title={tr('Delivery schedule','جدول التسليم')}/><div className="m-time-compare"><div><span><Clock3 size={15}/>{tr('Guest requested','طلب النزيل')}</span><strong><bdi>{time(o.requested)}</bdi></strong><small>{tr('Requested only','موعد مطلوب فقط')}</small></div><div><span><CalendarClock size={15}/>{tr('Merchant confirmed','أكد المتجر')}</span><strong className={o.confirmed?'':'m-not-confirmed'}><bdi>{time(o.confirmed)}</bdi></strong><small>{o.confirmed?tr('Confirmed time','وقت مؤكد'):tr('Awaiting acceptance','بانتظار القبول')}</small></div></div><SampleDate/></Card>
      <Card className="m-panel m-action-panel"><SectionTitle title={tr('Fulfillment review','مراجعة التنفيذ')}>{tr('Review the proposed next step.','راجع الخطوة التالية المقترحة.')}</SectionTitle>{options.length?options.map((a,i)=><Button key={a} variant={i===0?'primary':'secondary'} onClick={()=>showAction(a)} icon={a==='out_for_delivery'?Truck:undefined}>{t(labels[a])}</Button>):<><StatusChip status={o.status}/><PreviewInfo>{tr('This is a terminal state. No further fulfillment action is available in this preview.','هذه حالة نهائية. لا توجد إجراءات تنفيذ إضافية في هذه المعاينة.')}</PreviewInfo></>}</Card>
    </div><div className="ji-stack">
      <Card className="m-panel"><SectionTitle title={tr('Gift details','تفاصيل الهدية')}>{tr('Historical item snapshot','بيانات المنتج وقت الطلب')}</SectionTitle><div className="m-order-detail-item"><OrderImage order={o}/><div><h3>{t(o.title)}</h3><p>{t(o.variant)}</p><small>{o.quantity} × <bdi>{money(o.unitPrice)}</bdi></small></div><strong><bdi>{money(total(o))}</bdi></strong></div><dl className="m-definition"><dt>{tr('Items subtotal','إجمالي المنتجات')}</dt><dd><bdi>{money(total(o))}</bdi></dd><dt>{tr('Delivery fee','رسوم التسليم')}</dt><dd><bdi>{money(0)}</bdi></dd><dt>{tr('Order value','قيمة الطلب')}</dt><dd><strong><bdi>{money(total(o))}</bdi></strong></dd></dl><div className="m-message"><small>{tr('Gift message','رسالة الإهداء')}</small><p>{o.message?t(o.message):tr('No gift message supplied.','لم تُضف رسالة إهداء.')}</p></div></Card>
      <Card className="m-panel"><SectionTitle title={tr('Reception handoff','التسليم في الاستقبال')}/><div className="m-handoff-detail"><span className="m-queue-icon"><MapPin size={23}/></span><div><strong><PropertyName order={o}/></strong><p>{tr('Hotel reception','استقبال الفندق')}</p>{o.room&&<small>{tr('Reference room','الغرفة المرجعية')} <bdi>{o.room}</bdi></small>}</div></div><p>{tr('The merchant delivers to reception. Direct room access requires separate authorization; no guest contact details are shown.','يتولى المتجر التسليم للاستقبال. يتطلب الوصول المباشر للغرفة إذنًا منفصلًا؛ لا تُعرض بيانات اتصال النزيل.')}</p></Card>
      <Card className="m-panel"><SectionTitle title={tr('Fulfillment timeline','المخطط الزمني للتنفيذ')}>{tr('Recorded milestones · 30 November 2026','مراحل الطلب · 30 نوفمبر 2026')}</SectionTitle><Timeline items={o.milestones.map((step,i)=>({id:String(i),title:t(statusLabels[step.status]),time:time(step.time),tone:statusTones[step.status],current:i===o.milestones.length-1}))}/>{o.reason&&<div className="m-exception"><XCircle size={19}/><div><strong>{tr('Recorded reason','السبب المسجل')}</strong><p>{t(o.reason)}</p></div></div>}</Card>
    </div></div>
    {action&&<DeliveryPreview key={o.id+action} order={o} action={action} onClose={closeAction}/>}
  </Page>;
}
