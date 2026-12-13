import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, ClipboardList, LayoutList, LayoutGrid, Inbox, UserRound, Bell, CalendarDays } from 'lucide-react';
import { Badge, Button, Card, Drawer, EmptyState, SearchField, StatCard, StatusChip, Timeline, InspectionControls } from '@/components';
import { departments, statusLabels, statusTones } from '@/fixtures/shared';
import { departmentIds, historyFor, metrics, minutes, openStatuses, periodRows, requestStatuses, scopedRequests, staff, staffById, transitions, shiftTime } from '@/fixtures/hotel';
import type { Period, RequestFixture } from '@/fixtures/hotel';
import type { RequestStatus } from '@/types';
import { DepartmentFilter, DepartmentLabel, ErrorPreview, HotelEmpty, HotelHeader, HotelLink, HotelSection, HotelSelect, KeyValue, PeriodFilter, Ref, ReviewResult, RoomTag, ShiftLabel, StatusBreakdown, l, useHotel } from './common';
import { DiningOperations } from './commerce-operations';
import { CommerceAnalytics } from './commerce-analytics';
import { useCommerce } from '@/features/hotel-commerce/store';

function RequestPriority({request:r}:{request:RequestFixture}){
  const {tr}=useHotel();
  return r.priority==='urgent'?<span className="hotel-priority"><AlertTriangle size={14} aria-hidden="true"/>{tr('Urgent','عاجل')}</span>:<span className="hotel-muted">{tr('Routine','اعتيادي')}</span>;
}
function priorityOrder(a:RequestFixture,b:RequestFixture){
 const rank=(r:RequestFixture)=>openStatuses.includes(r.status)?(r.priority==='urgent'?0:r.status==='pending'?1:2):3;
 return rank(a)-rank(b)||Date.parse(a.createdAt)-Date.parse(b.createdAt);
}
function Age({request:r}:{request:RequestFixture}){
  const {tr,number,time,date}=useHotel();
  const elapsed=minutes(r.createdAt,r.closedAt??shiftTime);
  return <span className="hotel-age"><strong>{elapsed<60?tr(number(elapsed)+' min',number(elapsed)+' د'):tr(number(Math.floor(elapsed/60))+' h',number(Math.floor(elapsed/60))+' س')}</strong><small>{date(r.createdAt)===date(shiftTime)?time(r.createdAt):date(r.createdAt)}</small></span>;
}
function Assignee({request:r}:{request:RequestFixture}){const {t,tr}=useHotel();const member=staffById(r.assignee);return <span className={'hotel-person '+(!member?'hotel-muted':'')}>{member?<span className="hotel-avatar" aria-hidden="true">{member.name.en.split(' ').map(s=>s[0]).join('')}</span>:<UserRound size={17} aria-hidden="true"/>}{member?t(member.name):tr('Unassigned','غير معيّن')}</span>}
function RequestList({rows,compact=false}:{rows:readonly RequestFixture[];compact?:boolean}){
  const {t,tr,number}=useHotel();
  return <div className="hotel-requests-list"><div className={'hotel-request-grid hotel-request-heading '+(compact?'hotel-compact':'')} aria-hidden="true"><span>{tr('Room / request','الغرفة / الطلب')}</span><span>{tr('Department','القسم')}</span>{!compact&&<span>{tr('Assigned to','المسؤول')}</span>}<span>{tr('Elapsed','المدة')}</span><span>{tr('Status','الحالة')}</span><span/></div>
    {rows.map(r=><Link key={r.id} to={'/hotel/requests/'+r.id} className={'hotel-request-grid hotel-request-row '+(compact?'hotel-compact':'')} aria-label={tr('View request ','عرض طلب ')+r.id+' · '+t(r.name)}>
      <div className="hotel-request-title"><RoomTag number={r.room} small={compact}/><span><strong>{t(r.name)} <bdi dir="ltr">×{number(r.quantity)}</bdi></strong><small><Ref>{r.id}</Ref> · <RequestPriority request={r}/></small></span></div>
      <DepartmentLabel id={r.department}/>{!compact&&<Assignee request={r}/>}<Age request={r}/><StatusChip status={r.status}/><ArrowUpRight size={18} className="ji-directional hotel-row-arrow" aria-hidden="true"/>
    </Link>)}
  </div>;
}
function RequestBoard({rows}:{rows:readonly RequestFixture[]}){
 const {t,tr,number}=useHotel();
 return <div className="hotel-board" aria-label={tr('Request status board','لوحة حالات الطلبات')}>{requestStatuses.map(status=>{
   const group=rows.filter(r=>r.status===status);
   return <section key={status} className={'hotel-board-column hotel-board-'+status}>
     <div className="hotel-board-heading"><StatusChip status={status}/><span>{number(group.length)}</span></div>
     {group.length?group.map(r=><Link key={r.id} to={'/hotel/requests/'+r.id} className="hotel-board-card">
      <div className="hotel-between"><Ref>{r.id}</Ref><RequestPriority request={r}/></div><div className="hotel-between hotel-board-room"><RoomTag number={r.room}/><Age request={r}/></div>
      <strong>{t(r.name)} <bdi dir="ltr">×{number(r.quantity)}</bdi></strong><DepartmentLabel id={r.department}/><Assignee request={r}/><span className="hotel-board-cta">{tr('View details','عرض التفاصيل')} <ArrowUpRight size={15} aria-hidden="true"/></span>
     </Link>):<p className="hotel-board-empty">{tr('No requests','لا توجد طلبات')}</p>}
   </section>
 })}</div>;
}
function DepartmentWorkload({rows}:{rows:readonly RequestFixture[]}){
 const {tr,number}=useHotel();
 const count=rows.filter(r=>openStatuses.includes(r.status)).length;
 return <div className="hotel-workload">{departmentIds.map(id=>{
  const open=rows.filter(r=>r.department===id&&openStatuses.includes(r.status)).length;
  const pending=rows.filter(r=>r.department===id&&r.status==='pending').length;
  return <div key={id}><div className="hotel-between"><DepartmentLabel id={id}/><strong>{number(open)}</strong></div><div className="hotel-bar"><span className="hotel-fill hotel-fill-dept" style={{width:(count?open/count*100:0)+'%'}}/></div><small>{tr(number(pending)+' pending · '+number(staff.filter(s=>s.department===id&&s.duty==='on').length)+' on duty',number(pending)+' بانتظار المعالجة · '+number(staff.filter(s=>s.department===id&&s.duty==='on').length)+' في الخدمة')}</small></div>
 })}</div>;
}
function VolumeChart({rows}:{rows:readonly RequestFixture[]}){
 const {number,tr,date}=useHotel();
 const dates=Array.from({length:7},(_,i)=>new Date(Date.parse(shiftTime)-(6-i)*86400000).toISOString());
 const series=dates.map(d=>({day:date(d),count:rows.filter(r=>date(r.createdAt)===date(d)).length,complete:rows.filter(r=>date(r.createdAt)===date(d)&&r.status==='completed').length}));
 const maximum=Math.max(1,...series.map(s=>s.count));
 return <div className="hotel-volume" aria-label={tr('Requests created during the recorded seven-day period','الطلبات المنشأة خلال الفترة المسجلة من سبعة أيام')}>
   <div className="hotel-chart-legend"><span><i/>{tr('All requests','كل الطلبات')}</span><span><i/>{tr('Completed','مكتملة')}</span></div>
   <div className="hotel-chart-bars">{series.map((s,i)=><div key={s.day} className="hotel-chart-column"><strong>{number(s.count)}</strong><div className="hotel-chart-track"><div className="hotel-chart-outer" style={{height:(s.count/maximum*100)+'%'}}><div className="hotel-chart-inner" style={{height:(s.count?s.complete/s.count*100:0)+'%'}}/></div></div><small>{number(24+i)}</small><span className="hotel-sr-only">{s.day} · {tr('Completed','مكتملة')}: {number(s.complete)}</span></div>)}</div>
   <p className="hotel-muted">{tr('24–30 November','24–30 نوفمبر')}</p>
 </div>;
}
export function Dashboard(){
 const {tr,t,profile,profileId,number,time}=useHotel();
 const {orders}=useCommerce(profileId);
 const activeDining=orders.filter(order=>!['delivered','rejected','cancelled'].includes(order.status)).length;
 const rows=scopedRequests(profileId), today=periodRows(rows,'today'), m=metrics(today);
 const open=rows.filter(r=>openStatuses.includes(r.status)).sort(priorityOrder);
 const history=historyFor(rows).slice(0,4);
 return <>
  <HotelHeader title={l('Operations overview','نظرة عامة على العمليات')} subtitle={l('Prioritize open requests and monitor your teams.','تابع الطلبات المفتوحة وأداء الأقسام.')} actions={<HotelLink to="/hotel/requests" variant="primary">{tr('View requests','عرض الطلبات')}</HotelLink>}/>
  <div className="hotel-shift-banner"><div><span className="hotel-kicker">{tr('Service desk','مكتب خدمات الفندق')}</span><h2>{t(profile.name)}</h2><p className="hotel-shift-location">{t(profile.location)}</p></div><div className="hotel-shift-context"><ShiftLabel/><div><span className="hotel-shift-dot"/>{tr('Afternoon','بعد الظهر')}</div></div></div>
  {activeDining>0&&<Card className="hotel-dining-attention"><div><span className="hotel-kicker">{tr('Hotel dining','مطاعم الفندق')}</span><h3>{tr(number(activeDining)+' open dining orders',number(activeDining)+' طلبات طعام مفتوحة')}</h3><p>{tr('Review new orders and coordinate preparation and delivery.','راجع الطلبات الجديدة ونسّق التجهيز والتوصيل.')}</p></div><HotelLink to="/hotel/requests?type=dining" variant="primary">{tr('Open dining queue','فتح طلبات الطعام')}</HotelLink></Card>}
  <div className="hotel-stat-grid">
    <StatCard label={tr('Open requests','طلبات مفتوحة')} value={number(metrics(rows).open)} icon={ClipboardList} detail={tr('Across the hotel','في الفندق')}/>
    <StatCard label={tr('Awaiting response','بانتظار الرد')} value={number(m.pending)} icon={Inbox} detail={tr('Created on shift date','طلبات تاريخ الوردية')}/>
    <StatCard label={tr('Completed','مكتملة')} value={number(m.completed)} icon={CheckCircle2} detail={tr('Created on shift date','طلبات تاريخ الوردية')}/>
    <StatCard label={tr('Avg. first response','متوسط أول استجابة')} value={m.firstResponse===null?'—':tr(number(m.firstResponse)+' min',number(m.firstResponse)+' د')} icon={Clock3} detail={tr('Accepted shift-date requests','طلبات الوردية المقبولة')}/>
  </div>
  <div className="hotel-dash-main"><HotelSection title={tr('Needs attention','تحتاج إلى متابعة')} subtitle={tr('Open requests · urgent items first','الطلبات المفتوحة · العاجلة أولاً')} action={<Link className="hotel-text-link" to="/hotel/requests">{tr('View all','عرض الكل')} <ArrowUpRight size={15}/></Link>}>
    {open.length?<RequestList rows={open.slice(0,5)} compact/>:<HotelEmpty title={tr('All caught up','تمت معالجة الطلبات')}/>}
  </HotelSection><HotelSection title={tr('Department workload','حجم عمل الأقسام')} subtitle={tr('Open requests by team','الطلبات المفتوحة حسب القسم')} action={<Link className="hotel-text-link" to="/hotel/departments"><ArrowUpRight size={17} aria-label={tr('View departments','عرض الأقسام')}/></Link>}><DepartmentWorkload rows={rows}/></HotelSection></div>
  <div className="hotel-dash-secondary"><HotelSection title={tr('Request volume','حجم الطلبات')} subtitle={tr('Requests created per day','الطلبات المنشأة يومياً')} action={<Link className="hotel-text-link" to="/hotel/analytics">{tr('Analytics','التحليلات')} <ArrowUpRight size={15}/></Link>}><VolumeChart rows={rows}/></HotelSection>
    <HotelSection title={tr('Recent activity','النشاط الأخير')} subtitle={tr('Request history','سجل الطلبات')} action={<Link className="hotel-text-link" to="/hotel/activity">{tr('View log','عرض السجل')} <ArrowUpRight size={15}/></Link>}><div className="hotel-activity-mini">{history.map(e=><Link key={e.id} to={'/hotel/requests/'+e.request.id}><span className={'hotel-event-icon hotel-event-'+e.status}><Bell size={17}/></span><span><strong>{t(e.request.name)} · {t(statusLabels[e.status])}</strong><small>{tr('Room','غرفة')} <Ref>{e.request.room}</Ref> · {t(e.actor)}</small></span><bdi>{time(e.at)}</bdi></Link>)}</div></HotelSection></div>
 </>;
}

type VisualMode='data'|'loading'|'error';
export function Requests(){
 const {tr,profileId,number}=useHotel();
 const {orders}=useCommerce(profileId);
 const [params]=useSearchParams();
 const dining=params.get('type')==='dining';
 const active=orders.filter(order=>!['delivered','rejected','cancelled'].includes(order.status)).length;
 return <>
  <HotelHeader title={dining?l('Dining orders','طلبات الطعام والمشروبات'):l('Service requests','طلبات الخدمات')} subtitle={dining?l('Coordinate orders, preparation and deliveries across the property.','نسّق الطلبات والتجهيز والتوصيل في مرافق الفندق.'):l('Room requests, assigned teams and progress.','طلبات الغرف والأقسام المسؤولة وتقدم التنفيذ.')} actions={<ShiftLabel/>}/>
  <nav className="hotel-request-types" aria-label={tr('Request type','نوع الطلب')}>
   <Link to="/hotel/requests" className="hotel-request-type" aria-current={dining?undefined:'page'}>{tr('Hotel services','خدمات الفندق')}</Link>
   <Link to="/hotel/requests?type=dining" className="hotel-request-type" aria-current={dining?'page':undefined}>{tr('Dining orders','طلبات الطعام والمشروبات')}{active>0&&<span>{number(active)}</span>}</Link>
  </nav>
  {dining?<DiningOperations/>:<ServiceRequests/>}
 </>;
}
function ServiceRequests(){
 const {tr,t,profileId,number}=useHotel();
 const [query,setQuery]=useState(''),[department,setDepartment]=useState('all'),[status,setStatus]=useState('all'),[period,setPeriod]=useState<Period>('all'),[room,setRoom]=useState('all'),[sort,setSort]=useState('priority'),[view,setView]=useState('list'),[visual,setVisual]=useState<VisualMode>('data');
 const {requestId}=useParams(),navigate=useNavigate();
 const all=scopedRequests(profileId);
 const rows=periodRows(all,period).filter(r=>(department==='all'||r.department===department)&&(status==='all'||r.status===status)&&(room==='all'||r.room===room)&&[r.id,r.room,r.name.en,r.name.ar,r.note.en,r.note.ar].join(' ').toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>sort==='oldest'?Date.parse(a.createdAt)-Date.parse(b.createdAt):sort==='newest'?Date.parse(b.createdAt)-Date.parse(a.createdAt):priorityOrder(a,b));
 const selected=all.find(r=>r.id===requestId);
 function reset(){setQuery('');setDepartment('all');setStatus('all');setPeriod('all');setRoom('all');setSort('priority');setVisual('data')}
 const counts=metrics(all);
 return <>
  <div className="hotel-queue-summary"><div><span className="hotel-summary-icon"><Inbox size={22}/></span><span>{tr('Open requests','طلبات مفتوحة')}<strong>{number(counts.open)}</strong></span></div><div><span className="hotel-summary-icon hotel-summary-pending"><Clock3 size={22}/></span><span>{tr('Pending','قيد الانتظار')}<strong>{number(counts.pending)}</strong></span></div><div><span className="hotel-summary-icon hotel-summary-complete"><CheckCircle2 size={22}/></span><span>{tr('Completed','مكتملة')}<strong>{number(counts.completed)}</strong></span></div></div>
  <Card className="hotel-queue">
    <div className="hotel-queue-toolbar"><SearchField value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('Room, ID or service…','الغرفة أو المرجع أو الخدمة…')}/><div className="hotel-toggle" role="group" aria-label={tr('View layout','تخطيط العرض')}><Button variant={view==='list'?'secondary':'ghost'} onClick={()=>setView('list')} aria-pressed={view==='list'} icon={LayoutList}>{tr('List','قائمة')}</Button><Button variant={view==='board'?'secondary':'ghost'} onClick={()=>setView('board')} aria-pressed={view==='board'} icon={LayoutGrid}>{tr('Board','لوحة')}</Button></div></div>
    <div className="hotel-filters"><DepartmentFilter value={department} onChange={setDepartment}/><HotelSelect label={tr('Status','الحالة')} value={status} onChange={setStatus} options={[{value:'all',label:tr('All statuses','كل الحالات')},...requestStatuses.map(s=>({value:s,label:t(statusLabels[s])}))]}/><HotelSelect label={tr('Room','الغرفة')} value={room} onChange={setRoom} options={[{value:'all',label:tr('All rooms','كل الغرف')},...Array.from(new Set(all.map(r=>r.room))).sort().map(r=>({value:r,label:r}))]}/><PeriodFilter value={period} onChange={setPeriod}/><HotelSelect label={tr('Sort by','الترتيب حسب')} value={sort} onChange={setSort} options={[{value:'priority',label:tr('Priority','الأولوية')},{value:'newest',label:tr('Newest','الأحدث')},{value:'oldest',label:tr('Oldest','الأقدم')}]}/><Button variant="ghost" onClick={reset}>{tr('Clear','إزالة التصفية')}</Button></div>
    <div className="hotel-queue-viewhead"><span role="status">{tr(number(rows.length)+' matching requests',number(rows.length)+' طلبات مطابقة')}</span><InspectionControls className="hotel-queue-inspection"><HotelSelect label={tr('Inspect view state','فحص حالة العرض')} value={visual} onChange={v=>setVisual(v as VisualMode)} options={[{value:'data',label:tr('Requests','الطلبات')},{value:'loading',label:tr('Loading','التحميل')},{value:'error',label:tr('Error','خطأ')}]}/></InspectionControls></div>
    {visual==='loading'?<div className="hotel-loading-preview" aria-live="polite"><strong>{tr('Loading — inspection','التحميل — فحص الحالة')}</strong><p>{tr('Illustrated loading state; no requests are being fetched.','حالة تحميل توضيحية؛ لا يجري جلب طلبات.')}</p>{[1,2,3].map(i=><div className="hotel-skeleton" key={i}/>)}<Button variant="secondary" onClick={()=>setVisual('data')}>{tr('Return to requests','العودة إلى الطلبات')}</Button></div>:visual==='error'?<ErrorPreview onReset={()=>setVisual('data')}/>:rows.length===0?<HotelEmpty onReset={reset}/>:view==='list'?<RequestList rows={rows}/>:<RequestBoard rows={rows}/>}
  </Card>
  {requestId&&(selected?<RequestDetails key={profileId+requestId} request={selected} onClose={()=>navigate('/hotel/requests')}/>:<Drawer open onClose={()=>navigate('/hotel/requests')} title={tr('Request not found','الطلب غير موجود')}><EmptyState title={tr('No matching request in this hotel','لا يوجد طلب مطابق في هذا الفندق')} description={<Ref>{requestId}</Ref>} action={<Button onClick={()=>navigate('/hotel/requests')}>{tr('Back to requests','العودة للطلبات')}</Button>}/></Drawer>)}
 </>;
}

const actionText:Record<RequestStatus,{en:string;ar:string}>={pending:l('Pending','قيد الانتظار'),accepted:l('Accept request','قبول الطلب'),in_progress:l('Start service','بدء الخدمة'),completed:l('Complete request','إكمال الطلب'),rejected:l('Reject request','رفض الطلب'),cancelled:l('Cancel request','إلغاء الطلب')};
const journeyStages = [
 {status:'pending',description:l('The guest request is visible to the responsible department, awaiting an initial response.','يظهر طلب النزيل للقسم المسؤول بانتظار أول استجابة.')},
 {status:'accepted',description:l('The team would acknowledge the request and identify the responsible staff member.','يُفترض أن يؤكد الفريق استلام الطلب ويحدد الموظف المسؤول.')},
 {status:'in_progress',description:l('The responsible team would be preparing or delivering the requested service.','يُفترض أن يجهز الفريق المسؤول الخدمة المطلوبة أو ينفذها.')},
 {status:'completed',description:l('The hotel would confirm service delivery; the original sample record here remains unchanged.','يُفترض أن يؤكد الفندق تسليم الخدمة؛ يبقى السجل التجريبي الأصلي هنا دون تغيير.')},
] as const;
function RequestJourney({request}:{request:RequestFixture}){
 const {t,tr,number}=useHotel();
 const [stage,setStage]=useState(0);
 const current=journeyStages[stage];
 return <section className="hotel-journey">
   <div><h3>{tr('Inspect service lifecycle','فحص مراحل تنفيذ الخدمة')}</h3><p>{tr('Explore hypothetical stages; the original status stays unchanged.','استعرض المراحل الافتراضية دون تغيير الحالة الأصلية.')}</p></div>
   <div className="hotel-journey-steps" role="group" aria-label={tr('Hypothetical lifecycle stages','مراحل تنفيذ الخدمة الافتراضية')}>{journeyStages.map((s,i)=><button type="button" key={s.status} className={'hotel-journey-step '+(i===stage?'hotel-journey-current':'')} aria-pressed={i===stage} onClick={()=>setStage(i)}><span>{number(i+1)}</span><strong>{t(statusLabels[s.status])}</strong></button>)}</div>
   <div className="hotel-journey-explain" aria-live="polite"><div className="hotel-between"><StatusChip status={current.status}/><small>{tr('Hypothetical stage','مرحلة افتراضية')}</small></div><p>{t(current.description)}</p><small><Ref>{request.id}</Ref> · {tr('Original status:','الحالة الأصلية:')} {t(statusLabels[request.status])}</small></div>
   <div className="hotel-action-row"><Button size="sm" variant="secondary" disabled={stage===0} onClick={()=>setStage(v=>v-1)}>{tr('Previous stage','المرحلة السابقة')}</Button><Button size="sm" variant="secondary" disabled={stage===journeyStages.length-1} onClick={()=>setStage(v=>v+1)}>{tr('Next stage','المرحلة التالية')}</Button></div>
 </section>;
}
function RequestDetails({request:r,onClose}:{request:RequestFixture;onClose:()=>void}){
 const {tr,t,number,date,time,money,profile}=useHotel();
 const [action,setAction]=useState<RequestStatus|'assign'|null>(null),[assignee,setAssignee]=useState(r.assignee??''),[reason,setReason]=useState(''),[review,setReview]=useState(false);
 const isReason=action==='rejected'||action==='cancelled';
 const isAssignee=action==='assign'||action==='accepted';
 const available=transitions[r.status];
 const timeline=historyFor([r]).slice().reverse();
 const actionName=action==='assign'?tr('Assign / reassign','تعيين / إعادة تعيين'):action?t(actionText[action]):'';
 const members=staff.filter(s=>s.department===r.department);
 const reset=(a:typeof action)=>{setAction(a);setReview(false);setReason('');setAssignee(r.assignee??'')};
 return <Drawer open onClose={onClose} title={tr('Request details','تفاصيل الطلب')} description={<Ref>{r.id}</Ref>} className="hotel-request-drawer">
  <div className="hotel-drawer-content">
   <div className="hotel-detail-hero"><RoomTag number={r.room}/><div><span className="hotel-muted">{t(profile.shortName)}</span><h2>{t(r.name)} <bdi dir="ltr">×{number(r.quantity)}</bdi></h2><div className="hotel-action-row"><StatusChip status={r.status}/><RequestPriority request={r}/></div></div></div>
   <KeyValue rows={[{label:tr('Department','القسم'),value:<DepartmentLabel id={r.department}/>},{label:tr('Assigned to','المسؤول'),value:<Assignee request={r}/>},{label:tr('Received','وقت الاستلام'),value:<bdi>{date(r.createdAt)}, {time(r.createdAt)}</bdi>},{label:tr('Price snapshot','السعر عند الطلب'),value:money(r.priceMinor*r.quantity)},{label:tr('Elapsed','المدة'),value:<Age request={r}/>}]} />
   <div className="hotel-note"><h3>{tr('Guest note','ملاحظة النزيل')}</h3><p>{t(r.note)}</p>{r.reason&&<><h3>{tr('Reason','السبب')}</h3><p>{t(r.reason)}</p></>}</div>
   <section><h3>{tr('Request history','سجل الطلب')}</h3><Timeline items={timeline.map((e,i)=>({id:e.id,title:t(statusLabels[e.status]),detail:t(e.actor),time:<bdi>{time(e.at)}</bdi>,tone:statusTones[e.status],current:i===timeline.length-1}))}/></section>
   <section className="hotel-action-panel"><h3>{tr('Request actions','إجراءات الطلب')}</h3><p>{tr('Review a proposed action. No changes are applied.','راجع الإجراء المقترح. لا تُطبّق التغييرات.')}</p>
     {available.length?<div className="hotel-action-row">{available.map(a=><Button key={a} size="sm" variant={a==='rejected'||a==='cancelled'?'secondary':(a===action||(!action&&a===available[0]))?'primary':'secondary'} onClick={()=>reset(a)} aria-pressed={action===a}>{t(actionText[a])}</Button>)}<Button size="sm" variant="ghost" onClick={()=>reset('assign')} aria-pressed={action==='assign'}>{tr('Assign / reassign','تعيين / إعادة تعيين')}</Button></div>:<Badge tone="neutral">{tr('Closed request · read-only','طلب مغلق · للقراءة فقط')}</Badge>}
     {action&&<form className="hotel-form hotel-action-form" onSubmit={e=>{e.preventDefault();if((!isReason||reason.trim())&&(!isAssignee||assignee))setReview(true)}}>
       <strong>{actionName} · {tr('review','مراجعة')}</strong>
       {isAssignee&&<HotelSelect label={tr('Assign to','التعيين إلى')} value={assignee} onChange={v=>{setAssignee(v);setReview(false)}} options={[{value:'',label:tr('Choose a team member','اختر موظفاً')},...members.map(s=>({value:s.id,label:t(s.name)}))]}/>}
       {isReason&&<label className="hotel-form-label">{tr('Reason (required)','السبب (مطلوب)')}<textarea className="ji-input" required rows={3} value={reason} onChange={e=>{setReason(e.target.value);setReview(false)}} placeholder={tr('Enter a reason…','أدخل السبب…')}/></label>}
       <div className="hotel-action-row"><Button type="submit" disabled={Boolean((isReason&&!reason.trim())||(isAssignee&&!assignee))}>{tr('Review changes','مراجعة التغييرات')}</Button><Button variant="ghost" onClick={()=>reset(null)}>{tr('Discard','إلغاء التعديل')}</Button></div>
       {review&&<><ReviewResult>{tr('Request status remains unchanged.','تبقى حالة الطلب كما هي.')}</ReviewResult><KeyValue rows={[{label:tr('Original status','الحالة الأصلية'),value:<StatusChip status={r.status}/>},{label:tr('Proposed status','الحالة المقترحة'),value:<StatusChip status={action==='assign'?r.status:action}/>},...(isAssignee?[{label:tr('Proposed assignee','المسؤول المقترح'),value:t(staffById(assignee)?.name??l('Unassigned','غير معيّن'))}]:[]),...(isReason?[{label:tr('Proposed reason','السبب المقترح'),value:reason}]:[])]}/></>}
     </form>}
   </section>{available.length>0&&<InspectionControls><RequestJourney request={r}/></InspectionControls>}
  </div>
 </Drawer>;
}

export function Analytics(){
 const {tr,t,profileId,number}=useHotel();const [period,setPeriod]=useState<Period>('week'),[department,setDepartment]=useState('all');
 const rows=periodRows(scopedRequests(profileId),period).filter(r=>department==='all'||r.department===department),m=metrics(rows);
 return <>
  <HotelHeader title={l('Operations analytics','تحليلات العمليات')} subtitle={l('Request volume, completion and response times.','حجم الطلبات ونسبة الإنجاز وأوقات الاستجابة.')} actions={<ShiftLabel/>}/>
  <Card className="hotel-analytics-filter"><PeriodFilter value={period} onChange={setPeriod}/><DepartmentFilter value={department} onChange={setDepartment}/><Button variant="ghost" onClick={()=>{setPeriod('week');setDepartment('all')}}>{tr('Reset filters','إعادة التصفية')}</Button></Card>
  <div className="hotel-stat-grid"><StatCard icon={ClipboardList} label={tr('Requests created','الطلبات المنشأة')} value={number(m.total)} detail={tr('Selected period','الفترة المحددة')}/><StatCard icon={CheckCircle2} label={tr('Completion rate','نسبة الإنجاز')} value={m.completion===null?'—':number(m.completion)+'%'} detail={tr('Completed / all selected requests','المكتملة / كل الطلبات المحددة')}/><StatCard icon={Clock3} label={tr('First response','زمن الاستجابة الأولى')} value={m.firstResponse===null?'—':tr(number(m.firstResponse)+' min',number(m.firstResponse)+' د')} detail={tr('Average of recorded acceptances','متوسط أوقات القبول المسجلة')}/><StatCard icon={Inbox} label={tr('Open','مفتوحة')} value={number(m.open)} detail={tr('Pending, accepted, in progress','قيد الانتظار، مقبولة، قيد التنفيذ')}/></div>
  <div className="hotel-dash-secondary"><HotelSection title={tr('Request status distribution','توزيع حالات الطلبات')}><StatusBreakdown total={rows.length} counts={requestStatuses.map(status=>({status,count:rows.filter(r=>r.status===status).length}))}/></HotelSection><HotelSection title={tr('Daily request volume','الطلبات اليومية')}><VolumeChart rows={rows}/></HotelSection></div>
  <HotelSection title={tr('Department performance','أداء الأقسام')} subtitle={tr('Requests and response times by department.','الطلبات وأوقات الاستجابة حسب القسم.')}><div className="ji-table-wrap" tabIndex={0}><table className="ji-table"><thead><tr>{[tr('Department','القسم'),tr('Requests','الطلبات'),tr('Open','مفتوحة'),tr('Completed','مكتملة'),tr('Avg. response','متوسط الاستجابة')].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{departmentIds.map(d=>{const stats=metrics(rows.filter(r=>r.department===d));return <tr key={d}><td>{t(departments[d])}</td><td>{number(stats.total)}</td><td>{number(stats.open)}</td><td>{number(stats.completed)}</td><td>{stats.firstResponse===null?'—':tr(number(stats.firstResponse)+' min',number(stats.firstResponse)+' د')}</td></tr>})}</tbody></table></div></HotelSection>
  <Card className="hotel-methodology"><CalendarDays size={21}/><div><strong>{tr('Metric definitions','تعريفات المؤشرات')}</strong><p>{tr('Completion = completed / all selected requests, including rejected and cancelled. First response averages time to recorded acceptance. Illustrative records.','نسبة الإنجاز = المكتملة ÷ جميع الطلبات المحددة، بما فيها المرفوضة والملغاة. متوسط الاستجابة الأولى مبني على المدة حتى القبول المسجل. سجلات توضيحية.')}</p></div></Card>
  <CommerceAnalytics/>
 </>;
}
