import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import type { LinkProps } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BedDouble, CircleAlert, Clock3, Coffee, ConciergeBell, Droplets, Gift, HandHelping, Headset, Hotel, Info, Minus, Plus, ShowerHead, Utensils, Wrench, Flower2, Sparkles, Cake, TicketPercent, CheckCircle2 } from 'lucide-react';
import { useLocale, useUI } from '@/app/providers';
import { useGuestPresentation } from '@/app/guest-presentation';
import { Badge, Button, EmptyState, ImageFallback, InspectionControls, StatusChip } from '@/components';
import { localized as l } from '@/i18n/shared';
import { formatMoney, formatNumber, cx } from '@/lib/format';
import { photo } from '@/fixtures/guest';
import { statusLabels } from '@/fixtures/shared';
import type { LocalizedText } from '@/types';

export { l };
export const g = (path = '') => '/guest' + (path ? '/' + path : '');
export const icons = {housekeeping:BedDouble,'food-beverage':Coffee,bath:ShowerHead,maintenance:Wrench,reception:ConciergeBell,flowers:Flower2,gifts:Gift,sweets:Cake,birthdays:Cake,celebrations:Sparkles,water:Droplets,help:Headset,hotel:Hotel,dining:Utensils,activity:TicketPercent};
export const stayOptions = [
  {value:'active',label:l('Active stay','إقامة نشطة')},
  {value:'inactive',label:l('Inactive stay','إقامة غير نشطة')},
  {value:'expired',label:l('Expired stay','إقامة منتهية')},
  {value:'error',label:l('Access error','خطأ في الوصول')},
] as const;
export const stateOption = (value:string,en:string,ar:string) => ({value,label:l(en,ar)});
export const standardStates = [stateOption('default','Available','متاح'), stateOption('unavailable','Unavailable','غير متاح'),stateOption('error','Error','خطأ')];
export const catalogStates = [stateOption('default','Catalog','الكتالوج'),stateOption('empty','Empty','فارغ'),stateOption('error','Unavailable catalog','الكتالوج غير متاح')];

export function useGuestContext() {
  const { profile, profileId } = useUI();
  const [params, setParams] = useSearchParams();
  const room = profile.rooms.includes(params.get('room') || '') ? params.get('room')! : profile.room;
  const rawStay = params.get('stay');
  const stay = stayOptions.some(s=>s.value===rawStay) ? rawStay! : 'active';
  function contextPath(path:string, extra?:Record<string,string>) {
    const [base, query] = path.split('?');
    const search = new URLSearchParams(query);
    if (params.has('room')) search.set('room', room);
    if (params.has('stay')) search.set('stay', stay);
    if ((base===g()||base.startsWith(g()+'/'))&&params.get('view')==='device') search.set('view','device');
    for (const [key,value] of Object.entries(extra || {})) search.set(key,value);
    const suffix=search.toString();
    return base+(suffix?'?'+suffix:'');
  }
  return {profile, profileId, room, stay, contextPath, params, setParams, isActive:stay==='active'};
}
function useGuestDraftContext() {
  const {profileId,room,stay}=useGuestContext();
  const {contextRevision}=useGuestPresentation();
  return JSON.stringify([profileId,room,stay,contextRevision]);
}
export function GuestLink({to, className, state, ...props}:Omit<LinkProps,'to'> & {to:string}) {
  const {contextPath}=useGuestContext();
  const draftContext=useGuestDraftContext();
  const currentState=useLocation().state;
  const journey=currentState&&typeof currentState==='object'&&'demoJourney' in currentState?currentState.demoJourney:undefined;
  // Explicit form links may carry a draft, but never relabel an old-context draft.
  const formState=state&&typeof state==='object'&&'quantity' in state
    ? (!('guestDraftContext' in state)||state.guestDraftContext===draftContext?{...state,guestDraftContext:draftContext}:undefined)
    : undefined;
  const mergedState=journey!==undefined?{...formState,demoJourney:journey}:formState;
  return <Link to={contextPath(to)} className={className} state={mergedState} {...props}/>;
}
export function ActionLink({to,children,secondary=false, state,className}: {to:string;children:ReactNode;secondary?:boolean;state?:unknown;className?:string}) {
  return <GuestLink to={to} state={state} className={cx('ji-button ji-button--lg',secondary?'ji-button--secondary':'ji-button--primary',className)}>{children}<ArrowRight className="ji-directional" size={17} aria-hidden="true"/></GuestLink>;
}
export function Back({to,label,state}: {to:string;label?:LocalizedText;state?:unknown}) {
  const {t}=useLocale(); return <GuestLink to={to} state={state} className="g-back"><ArrowLeft size={18} className="ji-directional" aria-hidden="true"/>{t(label || l('Back','رجوع'))}</GuestLink>;
}
export function Heading({title,description,back,tag,backState}: {title:LocalizedText;description?:LocalizedText;back?:string;tag?:LocalizedText;backState?:unknown}) {
  const {t}=useLocale();
  return <header className="g-page-heading">{back && <Back to={back} state={backState}/>} {tag&&<p className="g-kicker">{t(tag)}</p>}<h1 className="ji-display">{t(title)}</h1>{description&&<p>{t(description)}</p>}</header>;
}
export function SectionHead({title,description,to,link}: {title:LocalizedText;description?:LocalizedText;to?:string;link?:LocalizedText}) {
  const {t}=useLocale();
  return <header className="g-section-heading"><div><h2>{t(title)}</h2>{description&&<p>{t(description)}</p>}</div>{to&&<GuestLink to={to} className="g-text-link">{t(link||l('View all','عرض الكل'))}<ArrowRight size={17} className="ji-directional" aria-hidden="true"/></GuestLink>}</header>;
}
export function Photo({name,alt,className,eager=false}: {name:string;alt:LocalizedText;className?:string;eager?:boolean}) {
  const {t}=useLocale();
  return <ImageFallback src={photo(name)} alt={t(alt)} className={cx('g-photo',className)} loading={eager?'eager':'lazy'} decoding="async"/>;
}
export function Price({minor,free=true}: {minor:number;free?:boolean}) {
  const {t,locale}=useLocale();
  return <bdi className="g-price">{minor===0&&free?t(l('Complimentary','مجاناً')):formatMoney(minor,locale)}</bdi>;
}
export function Quantity({value,onChange,max=8}:{value:number;onChange:(v:number)=>void;max?:number}) {
  const {t,locale}=useLocale();
  return <div className="g-quantity"><span>{t(l('Quantity','الكمية'))}</span><div className="g-counter"><Button variant="secondary" className="g-counter-button" disabled={value<=1} aria-label={t(l('Decrease quantity','تقليل الكمية'))} onClick={()=>onChange(value-1)}><Minus size={19}/></Button><output aria-live="polite" aria-label={t(l('Quantity','الكمية'))}>{formatNumber(value,locale)}</output><Button variant="secondary" className="g-counter-button" disabled={value>=max} aria-label={t(l('Increase quantity','زيادة الكمية'))} onClick={()=>onChange(value+1)}><Plus size={19}/></Button></div></div>;
}
export function PreviewPicker({options,defaultValue='default',param='state',label}: {options:readonly {value:string;label:LocalizedText}[];defaultValue?:string;param?:string;label?:LocalizedText}) {
  const {t}=useLocale(); const location=useLocation();
  const [params,setParams]=useSearchParams();
  const raw=params.get(param); const value=options.some(o=>o.value===raw)?raw!:defaultValue;
  return <InspectionControls className="g-state-inspection"><div className="g-state-picker"><Info size={16} aria-hidden="true"/><label><span>{t(label||l('Preview state','حالة المعاينة'))}</span><select value={value} onChange={e=>{const next=new URLSearchParams(params);next.set(param,e.target.value);setParams(next,{replace:true,state:location.state});}} aria-label={t(label||l('Preview state','حالة المعاينة'))}>{options.map(o=><option key={o.value} value={o.value}>{t(o.label)}</option>)}</select></label><span className="g-state-caption">{t(l('UI only · does not change records','واجهة فقط · لا تغيّر السجلات'))}</span></div></InspectionControls>;
}
export function usePreviewState<T extends string>(values:readonly T[],fallback:T,param='state'):T {
  const [params]=useSearchParams();const value=params.get(param);return values.includes(value as T)?value as T:fallback;
}
export function statusOptions(values:readonly (keyof typeof statusLabels)[]) {return values.map(value=>({value,label:statusLabels[value]}));}
export function Notice({children,tone='info'}:{children:ReactNode;tone?:'info'|'warning'|'danger'|'success'}) {
  const Icon=tone==='success'?CheckCircle2:CircleAlert;
  return <div className={'g-notice g-notice--'+tone} role={tone==='danger'?'alert':undefined}><Icon size={19} aria-hidden="true"/><div>{children}</div></div>;
}
export function StayWarning() {
  const {t}=useLocale();const {isActive,stay}=useGuestContext();
  if(isActive)return null;
  return <Notice tone="warning"><strong>{t(stayOptions.find(s=>s.value===stay)?.label||l('Stay unavailable','الإقامة غير متاحة'))}</strong><p>{t(l('You can browse the catalog. Requests, vouchers and gifts require an active stay.','يمكنك تصفح الكتالوج. تتطلب الطلبات والقسائم والهدايا إقامة نشطة.'))}</p><GuestLink className="g-text-link" to={g('activate')}>{t(l('Choose stay preview','اختيار معاينة الإقامة'))}</GuestLink></Notice>;
}
export function RoomLine() {
  const {t}=useLocale();const {room,profile}=useGuestContext();
  return <div className="g-room-line"><BedDouble size={20} aria-hidden="true"/><div><strong>{t(l('Room','الغرفة'))} <bdi>{room}</bdi></strong><span>{t(profile.name)}</span></div></div>;
}
export function Missing({to=g('home')}: {to?:string}) {
  const {t}=useLocale();return <div className="g-panel"><h1 className="ji-sr-only">{t(l('Preview not found','المعاينة غير موجودة'))}</h1><EmptyState title={t(l('This preview is unavailable','هذه المعاينة غير متاحة'))} description={t(l('The example you selected could not be found. Return to the directory and try another.','لم يتم العثور على المثال المحدد. عد إلى الدليل وجرّب مثالاً آخر.'))} action={<ActionLink to={to}>{t(l('Go back','الرجوع'))}</ActionLink>}/></div>;
}
export function EmptyCatalog({error=false,reset}: {error?:boolean;reset?:()=>void}) {
  const {t}=useLocale();
  return <div className="g-panel"><EmptyState icon={error?CircleAlert:Info} title={t(error?l('This catalog is unavailable','الكتالوج غير متاح'):l('Nothing to show yet','لا توجد نتائج بعد'))} description={t(error?l('Try again or return to the catalog.','حاول مرة أخرى أو عد إلى الكتالوج.'):l('Try another category or clear the search.','جرّب فئة أخرى أو امسح البحث.'))} action={reset&&<Button variant="secondary" onClick={reset}>{t(l('Clear filters','مسح التصفية'))}</Button>}/></div>;
}
export function PreviewExplanation({children}: {children?:ReactNode}) {
  const {t}=useLocale();
  return <aside className="g-action-disclosure"><Info size={15} aria-hidden="true"/><p>{children||t(l('No live request, booking or payment.','لا طلب أو حجز أو دفع فعلي.'))}</p></aside>;
}
export function SummaryRows({rows}: {rows:readonly {label:LocalizedText;value:ReactNode}[]}) {
  const {t}=useLocale();return <dl className="g-summary">{rows.map((r,i)=><div key={i}><dt>{t(r.label)}</dt><dd>{r.value}</dd></div>)}</dl>;
}
export function ExampleTime({value}: {value:LocalizedText}) {
  const {t}=useLocale();return <span className="g-meta"><Clock3 size={15} aria-hidden="true"/>{t(value)}</span>;
}
export function Availability({available}: {available:boolean}) {
  const {t}=useLocale();return <Badge tone={available?'success':'warning'} dot>{t(available?l('Available','متاح'):l('Unavailable','غير متاح'))}</Badge>;
}
export function RefCopy({value,disabled=false}: {value:string;disabled?:boolean}) {
  const {t}=useLocale();const [result,setResult]=useState<'idle'|'copied'|'error'>('idle');
  return <div className="g-copy"><Button disabled={disabled} variant="secondary" onClick={async event=>{try{const clipboard=event.currentTarget.ownerDocument.defaultView?.navigator.clipboard;if(!clipboard)throw new Error('Clipboard unavailable');await clipboard.writeText(value);setResult('copied')}catch{setResult('error')}}}>{t(l('Copy sample reference','نسخ المرجع التجريبي'))}</Button><span aria-live="polite">{result==='copied'?t(l('Copied','تم النسخ')):result==='error'?t(l('Copy unavailable. Select the reference to copy manually.','تعذر النسخ. حدد المرجع لنسخه يدوياً.')):null}</span></div>;
}
export function Confirmation({title,description,reference,to,back,backState}: {title:LocalizedText;description:LocalizedText;reference:string;to:string;back:string;backState?:unknown}) {
  const {t}=useLocale();
  return <div className="g-confirm-wrap"><Back to={back} state={backState}/><article className="g-panel g-confirm"><div className="g-confirm-icon"><CheckCircle2 size={35} aria-hidden="true"/></div><p className="g-kicker">{t(l('Confirmation preview','معاينة التأكيد'))}</p><h1 className="ji-display">{t(title)}</h1><p>{t(description)}</p><div className="g-reference-block"><span>{t(l('Sample reference','مرجع تجريبي'))}</span><bdi>{reference}</bdi><StatusChip status="pending"/></div><div className="g-actions"><ActionLink to={to}>{t(l('View sample tracking','عرض مثال المتابعة'))}</ActionLink><ActionLink to={g('activity')} secondary>{t(l('My activity','نشاطي'))}</ActionLink></div></article></div>;
}
export function useRouteDraftState():unknown {
  const {state}=useLocation();
  const draftContext=useGuestDraftContext();
  return state&&typeof state==='object'&&state.guestDraftContext===draftContext?state:undefined;
}
export function useRouteForm<T>(fallback:T):T {return (useRouteDraftState()??fallback) as T;}
export function HelpLink(){const {t}=useLocale();return <GuestLink className="g-assistance" to={g('help')}><HandHelping size={23} aria-hidden="true"/><span><strong>{t(l('Need a hand?','تحتاج مساعدة؟'))}</strong><small>{t(l('See reception and support options','عرض خيارات الاستقبال والدعم'))}</small></span><ArrowRight size={17} className="ji-directional"/></GuestLink>;}
