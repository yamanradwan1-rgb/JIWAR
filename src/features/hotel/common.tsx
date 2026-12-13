import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleAlert, ClipboardCheck, Clock3, Inbox, SearchX } from 'lucide-react';
import { Badge, Button, Card, Drawer, EmptyState, FormField, PageHeader, StatusChip } from '@/components';
import { useLocale, useUI } from '@/app/providers';
import { departments } from '@/fixtures/shared';
import { localized as l } from '@/i18n/shared';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import { departmentIds, periods, shiftTime } from '@/fixtures/hotel';
import type { Period } from '@/fixtures/hotel';
import type { DepartmentId, LocalizedText, Tone } from '@/types';

export { l };
export function useHotel(){
  const locale = useLocale();
  const ui = useUI();
  const tr=(en:string,ar:string)=>locale.locale==='ar'?ar:en;
  const number=(n:number)=>formatNumber(n,locale.locale);
  const date=(s:string)=>formatDate(s,locale.locale);
  const time=(s:string)=>new Intl.DateTimeFormat(locale.locale==='ar'?'ar-JO':'en-GB',{timeZone:'Asia/Amman',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s));
  const money=(n:number)=>n===0?tr('Complimentary','مجانية'):formatMoney(n,locale.locale);
  return {...ui,...locale,tr,number,date,time,money};
}
export function HotelHeader({title,subtitle,actions}:{title:LocalizedText;subtitle:LocalizedText;actions?:ReactNode}){
  const {t}=useHotel();
  return <PageHeader title={t(title)} subtitle={t(subtitle)} actions={actions}/>;
}
export function HotelLink({to,children,variant='secondary'}:{to:string;children:ReactNode;variant?:'primary'|'secondary'|'ghost'}){
  return <Link to={to} className={'ji-button ji-button--'+variant+' ji-button--md'}>{children}<ArrowRight size={16} className="ji-directional" aria-hidden="true"/></Link>;
}
export function HotelSection({title,subtitle,action,children,className=''}:{title:ReactNode;subtitle?:ReactNode;action?:ReactNode;children:ReactNode;className?:string}){
  return <Card className={'hotel-section '+className}><div className="hotel-section-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</Card>;
}
export function HotelEmpty({onReset,title,description}:{onReset?:()=>void;title?:string;description?:string}){
  const {tr}=useHotel();return <EmptyState icon={SearchX} title={title??tr('No matching records','لا توجد سجلات مطابقة')} description={description??tr('Try another filter or clear your search.','جرّب تصفية أخرى أو امسح البحث.')} action={onReset&&<Button variant="secondary" onClick={onReset}>{tr('Clear filters','إزالة عوامل التصفية')}</Button>}/>;
}
export function HotelSelect({label,value,onChange,options}:{label:string;value:string;onChange:(v:string)=>void;options:readonly {value:string;label:string}[]}){
  const id=useId();
  return <div className="hotel-filter-select"><label htmlFor={id}>{label}</label><select id={id} className="ji-input" value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
}
export function DepartmentFilter({value,onChange}:{value:string;onChange:(v:string)=>void}){
  const {t,tr}=useHotel();
  return <HotelSelect label={tr('Department','القسم')} value={value} onChange={onChange} options={[{value:'all',label:tr('All','الكل')},...departmentIds.map(d=>({value:d,label:t(departments[d])}))]}/>;
}
export function PeriodFilter({value,onChange}:{value:Period;onChange:(v:Period)=>void}){
  const {t,tr}=useHotel();return <HotelSelect label={tr('Period','الفترة')} value={value} onChange={v=>onChange(v as Period)} options={Object.entries(periods).map(([value,label])=>({value,label:value==='all'?tr('All records','كل السجلات'):t(label)}))}/>;
}
export function DepartmentLabel({id}:{id:DepartmentId}){const {t}=useHotel();return <span className={'hotel-dept hotel-dept-'+id}><span aria-hidden="true"/>{t(departments[id])}</span>}
export function Ref({children}:{children:ReactNode}){return <bdi className="hotel-ref" dir="ltr">{children}</bdi>}
export function ShiftLabel(){const {tr,date,time}=useHotel();return <span className="hotel-shift-label"><Clock3 size={16} aria-hidden="true"/>{tr('Shift','الوردية')} · <bdi>{date(shiftTime)}, {time(shiftTime)}</bdi></span>}
export function RoomTag({number,small=false}:{number:string;small?:boolean}){const {tr}=useHotel();return <span className={'hotel-room-tag '+(small?'hotel-room-small':'')}><span>{tr('Room','غرفة')}</span><bdi dir="ltr">{number}</bdi></span>}
export function EmptyLink({to,title,description}:{to:string;title:string;description:string}){const {tr}=useHotel();return <HotelSection title={title}><EmptyState icon={Inbox} title={title} description={description} action={<HotelLink to={to}>{tr('Back to directory','العودة إلى الدليل')}</HotelLink>}/></HotelSection>}
export function GenericBadge({text,tone='neutral'}:{text:string;tone?:Tone}){return <Badge tone={tone} dot>{text}</Badge>}
export function KeyValue({rows}:{rows:readonly {label:ReactNode;value:ReactNode}[]}){return <dl className="hotel-key-values">{rows.map((r,i)=><div key={i}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>}
export function ReviewResult({children}:{children?:ReactNode}){const {tr}=useHotel();return <div className="hotel-review-result" role="status"><ClipboardCheck size={22} aria-hidden="true"/><div><strong>{tr('Review complete · unsaved','اكتملت المراجعة · غير محفوظة')}</strong>{children&&<p>{children}</p>}</div></div>}
export type DraftField={id:string;label:LocalizedText;value:string;options?:readonly {value:string;label:LocalizedText}[];type?:'text'|'number'|'textarea'|'date'|'time';required?:boolean;min?:number;max?:number;step?:number};
export type DraftConfig={title:LocalizedText;description?:LocalizedText;fields:readonly DraftField[];summary?:ReactNode};
export function DraftDrawer({config,onClose}:{config:DraftConfig;onClose:()=>void}){
  const {t,tr}=useHotel();
  const prefix=useId();
  const [draft,setDraft]=useState<Record<string,string>>(()=>Object.fromEntries(config.fields.map(f=>[f.id,f.value])));
  const [review,setReview]=useState(false);
  const update=(id:string,value:string)=>{setDraft(prev=>({...prev,[id]:value}));setReview(false)};
  return <Drawer open onClose={onClose} title={t(config.title)} description={<>{tr('Review only · changes are not saved.','للمراجعة فقط · لا تُحفظ التغييرات.')}{config.description&&<> {t(config.description)}</>}</>} className="hotel-draft-drawer">
    <div className="hotel-drawer-content">
      {config.summary}
      <form className="hotel-form" onSubmit={e=>{e.preventDefault();if(config.fields.every(f=>!f.required||draft[f.id]?.trim()))setReview(true)}}>
        {config.fields.map(f=><FormField key={f.id} label={t(f.label)} required={f.required} htmlFor={prefix+f.id}>
          {f.options?<select className="ji-input" id={prefix+f.id} value={draft[f.id]} required={f.required} onChange={e=>update(f.id,e.target.value)}>{f.options.map(o=><option key={o.value} value={o.value}>{t(o.label)}</option>)}</select>:f.type==='textarea'?<textarea className="ji-input" id={prefix+f.id} required={f.required} value={draft[f.id]} onChange={e=>update(f.id,e.target.value)} rows={3}/>:<input className="ji-input" id={prefix+f.id} type={f.type??'text'} min={f.min} max={f.max} step={f.step} required={f.required} value={draft[f.id]} onChange={e=>update(f.id,e.target.value)}/>}
        </FormField>)}
        <div className="hotel-action-row"><Button type="submit" disabled={config.fields.some(f=>f.required&&!draft[f.id]?.trim())}>{tr('Review changes','مراجعة التغييرات')}</Button><Button variant="secondary" onClick={()=>{setDraft(Object.fromEntries(config.fields.map(f=>[f.id,f.value])));setReview(false)}}>{tr('Reset draft','إعادة ضبط المسودة')}</Button></div>
      </form>
      {review&&<div className="hotel-stack"><ReviewResult/><KeyValue rows={config.fields.map(f=>({label:t(f.label),value:f.options?t(f.options.find(o=>o.value===draft[f.id])?.label??l(draft[f.id],draft[f.id])):draft[f.id]||'—'}))}/></div>}
    </div>
  </Drawer>;
}
export function PreviewAction({title,children,onClose}:{title:ReactNode;children:ReactNode;onClose:()=>void}){
 return <Drawer open onClose={onClose} title={title}><div className="hotel-drawer-content">{children}</div></Drawer>
}
export function StatusBreakdown({counts,total}:{counts:readonly {status:'pending'|'accepted'|'in_progress'|'completed'|'rejected'|'cancelled';count:number}[];total:number}){
  const {number,tr}=useHotel();
  if(!total)return <HotelEmpty title={tr('No requests in this period','لا طلبات في هذه الفترة')}/>;
  return <div className="hotel-breakdown">{counts.map(c=><div key={c.status}><StatusChip status={c.status}/><span className="hotel-bar"><span className={'hotel-fill hotel-fill-'+c.status} style={{width:(c.count/total*100)+'%'}}/></span><strong>{number(c.count)}</strong></div>)}</div>
}
export function ErrorPreview({onReset}:{onReset:()=>void}){const {tr}=useHotel();return <div className="hotel-error-preview"><CircleAlert size={30}/><h3>{tr('Unable to load requests — inspection','تعذّر تحميل الطلبات — فحص الحالة')}</h3><p>{tr('Illustrated error; no connection was attempted.','حالة خطأ توضيحية؛ لم يُجرَ أي اتصال.')}</p><Button variant="secondary" onClick={onReset}>{tr('Return to requests','العودة إلى الطلبات')}</Button></div>}
