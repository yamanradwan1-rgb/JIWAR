import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, BedDouble, CheckCircle2, ChefHat, Clock3, MapPin, Utensils, Waves } from 'lucide-react';
import { Badge, Button, Card, Drawer, SearchField, StatCard, Timeline } from '@/components';
import { departments } from '@/fixtures/shared';
import { departmentIds, staff, staffById } from '@/fixtures/hotel';
import { formatMoney } from '@/lib/format';
import { assignOrder, orderTransitions, transitionOrder, useCommerce } from '@/features/hotel-commerce/store';
import type { DiningOrder, DiningStatus } from '@/features/hotel-commerce/types';
import type { Tone } from '@/types';
import { DepartmentLabel, HotelEmpty, HotelSelect, KeyValue, Ref, l, useHotel } from './common';
import './hotel-commerce.css';

const statuses: DiningStatus[] = ['pending','accepted','preparing','ready','on-way','delivered','rejected','cancelled','issue','clarification'];
const statusLabels = {
  pending:l('Pending','بانتظار الرد'), accepted:l('Accepted','مقبول'), preparing:l('Preparing','قيد التجهيز'),
  ready:l('Ready for delivery','جاهز للتوصيل'), 'on-way':l('On the way','في الطريق'), delivered:l('Delivered','تم التسليم'),
  rejected:l('Rejected','مرفوض'), cancelled:l('Cancelled','ملغى'), issue:l('Delivery issue','مشكلة في التوصيل'), clarification:l('Needs clarification','بحاجة إلى توضيح')
};
const actions = {
  pending:l('Return to pending','إعادة الطلب إلى الانتظار'),accepted:l('Accept order','قبول الطلب'),preparing:l('Start preparation','بدء التجهيز'),
  ready:l('Mark ready','تأكيد جاهزية الطلب'),'on-way':l('Dispatch order','إرسال للتوصيل'),delivered:l('Confirm delivery','تأكيد التسليم'),
  rejected:l('Reject order','رفض الطلب'),cancelled:l('Cancel order','إلغاء الطلب'),issue:l('Report issue','الإبلاغ عن مشكلة'),clarification:l('Request clarification','طلب توضيح')
};
const tones:Record<DiningStatus,Tone>={pending:'warning',accepted:'info',preparing:'info',ready:'success','on-way':'info',delivered:'success',rejected:'danger',cancelled:'neutral',issue:'danger',clarification:'warning'};
const kindNames={room:l('Room','الغرفة'),pool:l('Pool','المسبح'),beach:l('Beach','الشاطئ')};
const kindIcons={room:BedDouble,pool:Waves,beach:MapPin};
const settlementNames={hotel:l('Settle directly with the hotel','التسوية مباشرة مع الفندق'),delivery:l('Settle upon delivery','التسوية عند التسليم'),'room-account':l('Add to room account','الإضافة إلى حساب الغرفة')};
const terminal = (status:DiningStatus)=>['delivered','rejected','cancelled'].includes(status);
const needsNote = (status:DiningStatus)=>['rejected','cancelled','issue','clarification'].includes(status);
const matches=(query:string,...values:string[])=>values.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

function OrderStatus({status}:{status:DiningStatus}) {
  const {t}=useHotel();
  return <Badge tone={tones[status]} dot>{t(statusLabels[status])}</Badge>;
}
function OrderDestination({order}:{order:DiningOrder}){
  const {t}=useHotel();
  const Icon=kindIcons[order.destination.kind];
  return <span className="hc-destination"><Icon size={17} aria-hidden="true"/><span><strong>{t(order.destinationLabel)}</strong><small>{t(kindNames[order.destination.kind])}</small></span></span>;
}
function OrderDetails({order,onClose}:{order:DiningOrder;onClose:()=>void}){
  const {tr,t,profileId,locale,date,time,number}=useHotel();
  const [selected,setSelected]=useState<DiningStatus|null>(null);
  const [assignee,setAssignee]=useState(order.assignee??'');
  const [note,setNote]=useState('');
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const possible=orderTransitions(order.status);
  const action=selected&&possible.includes(selected)?selected:null;
  const pricing=order.pricing;
  const money=(value:number)=>formatMoney(value,locale);
  function applyStatus(){
    if(!action)return;
    if(needsNote(action)&&!note.trim()){setError(tr('Enter a reason or clarification before continuing.','أدخل السبب أو التوضيح قبل المتابعة.'));return;}
    try {
      if(transitionOrder(profileId,order.id,action,note.trim()||undefined)){
        setMessage(tr('Order status updated.','تم تحديث حالة الطلب.'));setSelected(null);setNote('');setError('');
      }else setError(tr('The order changed. Select a valid action for its current status.','تغيّرت حالة الطلب. اختر إجراءً مناسباً لحالته الحالية.'));
    }catch{setError(tr('Unable to update this order.','تعذّر تحديث هذا الطلب.'));}
  }
  function applyAssignment(){
    if(!assignee)return;
    try{
      if(assignOrder(profileId,order.id,assignee)){setMessage(tr('Order assignment updated.','تم تحديث تعيين الطلب.'));setError('');}
      else setError(tr('Unable to assign this employee to the current order.','تعذّر تعيين هذا الموظف للطلب الحالي.'));
    }catch{setError(tr('Unable to save the assignment.','تعذّر حفظ التعيين.'));}
  }
  return <Drawer open className="hc-drawer hc-order-drawer" onClose={onClose} title={tr('Dining order','طلب مطعم')} description={<Ref>{order.id}</Ref>}>
    <div className="hc-form">
      <div className="hc-order-hero"><div className="hc-icon"><Utensils size={24}/></div><div><small>{tr('Hotel dining','مطاعم الفندق')}</small><h2>{t(order.venueName)}</h2><OrderStatus status={order.status}/></div><strong className="hc-order-total"><bdi>{money(pricing.totalMinor)}</bdi></strong></div>
      <KeyValue rows={[
        {label:tr('Delivery destination','وجهة التوصيل'),value:<OrderDestination order={order}/>},
        {label:tr('Guest room','غرفة النزيل'),value:<Ref>{order.room}</Ref>},
        {label:tr('Department','القسم'),value:<DepartmentLabel id={order.department}/>},
        {label:tr('Assigned to','الموظف المسؤول'),value:order.assignee?t(staffById(order.assignee)?.name??l(order.assignee,order.assignee)):tr('Unassigned','غير معيّن')},
        {label:tr('Received','وقت الاستلام'),value:<bdi>{date(order.createdAt)}, {time(order.createdAt)}</bdi>},
        {label:tr('Settlement','التسوية'),value:t(settlementNames[order.settlement])}
      ]}/>
      {order.destination.instructions.trim()&&<div className="hc-note"><h3>{tr('Delivery instructions','تعليمات التوصيل')}</h3><p dir="auto">{order.destination.instructions}</p></div>}
      <section className="hc-nested hc-form"><div className="hc-subhead"><h3>{tr('Confirmed order items','أصناف الطلب المؤكدة')}</h3><small>{number(pricing.lines.reduce((sum,line)=>sum+line.quantity,0))} {tr('items','أصناف')}</small></div>
        {pricing.lines.map(line=><div className="hc-pricing-line" key={line.id}><div><strong>{t(line.name)} <bdi>×{number(line.quantity)}</bdi></strong>{line.modifierNames.length>0&&<small>{line.modifierNames.map(t).join(' · ')}</small>}{line.note&&<small dir="auto">{line.note}</small>}<small>{tr('Unit price','سعر الوحدة')}: <bdi>{money(line.unitMinor)}</bdi></small>{line.discountMinor>0&&<small>{tr('Offer discount','خصم العرض')}: <bdi>−{money(line.discountMinor)}</bdi></small>}</div><div><strong><bdi>{money(line.totalMinor)}</bdi></strong>{line.discountMinor>0&&<small><s><bdi>{money(line.originalMinor)}</bdi></s></small>}</div></div>)}
        <KeyValue rows={[
          {label:tr('Subtotal','المجموع الفرعي'),value:<bdi>{money(pricing.subtotalMinor)}</bdi>},
          {label:tr('Discount','الخصم'),value:<bdi>{pricing.discountMinor?'−':''}{money(pricing.discountMinor)}</bdi>},
          {label:tr('Tax','الضريبة'),value:<bdi>{money(pricing.taxMinor)}</bdi>},
          {label:tr('Service','رسوم الخدمة'),value:<bdi>{money(pricing.serviceMinor)}</bdi>},
          {label:<strong>{tr('Total','الإجمالي')}</strong>,value:<strong><bdi>{money(pricing.totalMinor)}</bdi></strong>}
        ]}/>
        <small>{tr('The confirmed prices and delivery details are retained even if the menu or locations change. Settlement is simulated.','تبقى الأسعار وتفاصيل التوصيل المؤكدة محفوظة عند تغيير القائمة أو المواقع. التسوية محاكاة.')}</small>
      </section>
      <section className="hc-form"><h3>{tr('Order timeline','سجل مراحل الطلب')}</h3><Timeline items={order.events.map((event,index)=>({id:order.id+'-'+index,title:t(statusLabels[event.status]),detail:event.note,time:<bdi>{date(event.at)} · {time(event.at)}</bdi>,tone:tones[event.status],current:index===order.events.length-1}))}/></section>
      <section className="hc-nested hc-form"><h3>{tr('Fulfillment actions','إجراءات التنفيذ')}</h3>
        {message&&<p className="hc-success" role="status">{message}</p>}{error&&<p className="hc-error" role="alert">{error}</p>}
        {!terminal(order.status)&&<>
          <div className="hc-inline-end"><HotelSelect label={tr('Assign staff member','تعيين موظف')} value={assignee} onChange={value=>{setAssignee(value);setMessage('');setError('');}} options={[{value:'',label:tr('Choose team member','اختر موظفاً')},...staff.filter(s=>s.duty==='on'&&(s.department===order.department||s.id==='maya')).map(s=>({value:s.id,label:t(s.name)}))]}/><Button disabled={!assignee||assignee===order.assignee} variant="secondary" onClick={applyAssignment}>{tr('Save assignment','حفظ التعيين')}</Button></div>
          <div className="hotel-action-row">{possible.map((status,index)=><Button size="sm" key={status} variant={status===action||(!action&&index===0)?'primary':needsNote(status)?'secondary':'ghost'} aria-pressed={action===status} onClick={()=>{setSelected(status);setNote('');setMessage('');setError('');}}>{t(actions[status])}</Button>)}</div>
          {action&&<div className="hc-action-review"><strong>{t(actions[action])}</strong><label className="hc-field"><span>{needsNote(action)?tr('Reason / clarification (required)','السبب / التوضيح (مطلوب)'):tr('Note (optional)','ملاحظة (اختيارية)')}</span><textarea className="ji-input" dir="auto" rows={3} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="hotel-action-row"><Button variant={action==='rejected'||action==='cancelled'?'danger':'primary'} disabled={needsNote(action)&&!note.trim()} onClick={applyStatus}>{tr('Confirm status update','تأكيد تحديث الحالة')}</Button><Button variant="ghost" onClick={()=>{setSelected(null);setNote('');setError('');}}>{tr('Discard','إلغاء الإجراء')}</Button></div></div>}
        </>}
        {terminal(order.status)&&<p className="hc-hint">{tr('This order is closed. Its history remains available.','أُغلق الطلب. يظل سجله متاحاً.')}</p>}
      </section>
    </div>
  </Drawer>;
}

export function DiningOperations(){
  const {tr,t,profileId,number,locale,time}=useHotel();
  const data=useCommerce(profileId);
  const [params,setParams]=useSearchParams();
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState('all');
  const [destination,setDestination]=useState('all');
  const [venue,setVenue]=useState('all');
  const [department,setDepartment]=useState('all');
  const [assignment,setAssignment]=useState('all');
  const [sort,setSort]=useState('attention');
  const selectedId=params.get('order');
  const selected=data.orders.find(order=>order.id===selectedId);
  const venueChoices=Array.from(new Map([...data.venues.map(v=>[v.id,v.name] as const),...data.orders.map(o=>[o.venueId,o.venueName] as const)]));
  const rows=data.orders.filter(o=>(status==='all'||o.status===status)&&(destination==='all'||o.destination.kind===destination)&&(venue==='all'||o.venueId===venue)&&(department==='all'||o.department===department)&&(assignment==='all'||(assignment==='unassigned'?!o.assignee:o.assignee===assignment))&&matches(query,o.id,o.room,o.venueName.en,o.venueName.ar,o.destinationLabel.en,o.destinationLabel.ar,o.destination.instructions,...o.pricing.lines.flatMap(line=>[line.name.en,line.name.ar,line.note]))).sort((a,b)=>{
    const attention=(order:DiningOrder)=>terminal(order.status)?3:order.status==='pending'||order.status==='issue'||order.status==='clarification'?0:1;
    return sort==='oldest'?Date.parse(a.createdAt)-Date.parse(b.createdAt):sort==='newest'?Date.parse(b.createdAt)-Date.parse(a.createdAt):attention(a)-attention(b)||Date.parse(a.createdAt)-Date.parse(b.createdAt);
  });
  function open(id?:string){
    setParams(previous=>{const next=new URLSearchParams(previous);next.set('type','dining');if(id)next.set('order',id);else next.delete('order');return next;});
  }
  function reset(){setQuery('');setStatus('all');setDestination('all');setVenue('all');setDepartment('all');setAssignment('all');setSort('attention');}
  const counts={open:data.orders.filter(o=>!terminal(o.status)).length,pending:data.orders.filter(o=>o.status==='pending').length,fulfillment:data.orders.filter(o=>['accepted','preparing','ready','on-way'].includes(o.status)).length,delivered:data.orders.filter(o=>o.status==='delivered').length};
  return <section className="hc-operations" aria-label={tr('Dining orders','طلبات المطاعم')}>
    <div className="hc-stat-grid hc-operations-stats"><StatCard label={tr('Open orders','طلبات مفتوحة')} value={number(counts.open)} icon={Utensils}/><StatCard label={tr('Awaiting response','بانتظار الرد')} value={number(counts.pending)} icon={Clock3}/><StatCard label={tr('In fulfillment','قيد التنفيذ')} value={number(counts.fulfillment)} icon={ChefHat}/><StatCard label={tr('Delivered','تم التسليم')} value={number(counts.delivered)} icon={CheckCircle2}/></div>
    <Card className="hc-list">
      <div className="hc-toolbar"><SearchField value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('Search order ID, room, venue or item…','ابحث برقم الطلب أو الغرفة أو المطعم أو الصنف…')}/><Button variant="ghost" onClick={reset}>{tr('Clear filters','إزالة التصفية')}</Button></div>
      <div className="hc-filters">
        <HotelSelect label={tr('Status','الحالة')} value={status} onChange={setStatus} options={[{value:'all',label:tr('All statuses','كل الحالات')},...statuses.map(s=>({value:s,label:t(statusLabels[s])}))]}/>
        <HotelSelect label={tr('Delivery destination','وجهة التوصيل')} value={destination} onChange={setDestination} options={[{value:'all',label:tr('All destinations','كل الوجهات')},...Object.entries(kindNames).map(([value,label])=>({value,label:t(label)}))]}/>
        <HotelSelect label={tr('Venue','المطعم')} value={venue} onChange={setVenue} options={[{value:'all',label:tr('All venues','كل المطاعم')},...venueChoices.map(([value,name])=>({value,label:t(name)}))]}/>
        <HotelSelect label={tr('Department','القسم')} value={department} onChange={setDepartment} options={[{value:'all',label:tr('All departments','كل الأقسام')},...departmentIds.map(value=>({value,label:t(departments[value])}))]}/>
        <HotelSelect label={tr('Assignment','التعيين')} value={assignment} onChange={setAssignment} options={[{value:'all',label:tr('All assignments','كل التعيينات')},{value:'unassigned',label:tr('Unassigned','غير معيّن')},...staff.map(s=>({value:s.id,label:t(s.name)}))]}/>
        <HotelSelect label={tr('Sort by','الترتيب حسب')} value={sort} onChange={setSort} options={[{value:'attention',label:tr('Needs attention','بحاجة إلى متابعة')},{value:'newest',label:tr('Newest','الأحدث')},{value:'oldest',label:tr('Oldest','الأقدم')}]}/>
      </div>
      <div className="hc-subhead"><h3>{tr('Dining orders','طلبات المطاعم')}</h3><small role="status">{number(rows.length)} {tr('matching orders','طلبات مطابقة')}</small></div>
      {!rows.length?<HotelEmpty title={data.orders.length?tr('No matching orders','لا طلبات مطابقة'):tr('No dining orders yet','لا طلبات مطاعم بعد')} description={data.orders.length?tr('Change your filters to see other orders.','غيّر التصفية لعرض الطلبات الأخرى.'):tr('New orders submitted by guests will appear here for the responsible hotel team.','تظهر هنا طلبات النزلاء الجديدة للفريق المسؤول في الفندق.')} onReset={data.orders.length?reset:undefined}/>:<div className="hc-order-list">
        <div className="hc-order-grid hc-order-head" aria-hidden="true"><span>{tr('Order / venue','الطلب / المطعم')}</span><span>{tr('Destination','الوجهة')}</span><span>{tr('Status','الحالة')}</span><span>{tr('Assigned to','المسؤول')}</span><span>{tr('Total','الإجمالي')}</span><span/></div>
        {rows.map(order=><button type="button" key={order.id} className="hc-order-grid hc-order-row" onClick={()=>open(order.id)} aria-label={tr('Open dining order','فتح طلب المطعم')+' '+order.id}><span className="hc-order-name"><Ref>{order.id}</Ref><strong>{t(order.venueName)}</strong><small><bdi>{time(order.createdAt)}</bdi> · {number(order.pricing.lines.reduce((n,line)=>n+line.quantity,0))} {tr('items','أصناف')}</small></span><OrderDestination order={order}/><OrderStatus status={order.status}/><span className="hc-order-person"><DepartmentLabel id={order.department}/><small>{order.assignee?t(staffById(order.assignee)?.name??l(order.assignee,order.assignee)):tr('Unassigned','غير معيّن')}</small></span><strong><bdi>{formatMoney(order.pricing.totalMinor,locale)}</bdi></strong><ArrowRight className="ji-directional" size={18} aria-hidden="true"/></button>)}
      </div>}
    </Card>
    {selectedId&&(selected?<OrderDetails key={profileId+selected.id} order={selected} onClose={()=>open()}/>:<Drawer open onClose={()=>open()} title={tr('Order not found','الطلب غير موجود')} description={<Ref>{selectedId}</Ref>}><HotelEmpty title={tr('No matching order in this property','لا يوجد طلب مطابق في هذا الفندق')}/></Drawer>)}
  </section>;
}

