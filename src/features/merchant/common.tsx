import { ArrowLeft, ArrowRight, CircleAlert, LayoutGrid, List } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useUI } from '@/app/providers';
import { Badge, Button, Card, EmptyState, ImageFallback, PageHeader, PreviewNotice } from '@/components';
import { formatMoney } from '@/lib/format';
import { getProfile } from '@/fixtures/shared';
import { demoDate, l, ordersForContext, products } from '@/fixtures/merchant';
import type { Order, Product } from '@/fixtures/merchant';

export function useMerchant() {
  const { locale, t } = useLocale();
  const { profileId } = useUI();
  const tr = (en: string, ar: string) => t(l(en, ar));
  const money = (n: number) => formatMoney(n, locale);
  const time = (iso?: string) => iso ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-JO', {hour:'numeric',minute:'2-digit',timeZone:'Asia/Amman'}).format(new Date(iso)) : tr('Not confirmed','غير مؤكد');
  return { locale, t, tr, money, time, profileId, rows: ordersForContext(profileId) };
}
/** UI-only preview selection; shared Dialog owns focus and modal lifecycle. */
export function usePreview<T>() {
  const [preview,setPreview]=useState<T|null>(null);
  const show=(value:T)=>setPreview(value);
  const close=()=>setPreview(null);
  return {preview,show,close};
}
export function NavButton({to,children,primary=false}: {to:string;children:ReactNode;primary?:boolean}) {
  return <Link to={to} className={'ji-button ji-button--md ji-button--'+(primary?'primary':'secondary')}>{children}</Link>;
}
export function BackLink({ to, children }: { to:string; children:ReactNode }) {
  return <Link to={to} className="m-back"><ArrowLeft size={17} className="ji-directional" aria-hidden="true"/>{children}</Link>;
}
export function SectionTitle({title,action,children}: {title:ReactNode;action?:ReactNode;children?:ReactNode}) {
  return <div className="m-section-heading"><div><h2>{title}</h2>{children && <p>{children}</p>}</div>{action}</div>;
}
export function ViewToggle({value,onChange}: {value:'grid'|'list';onChange:(v:'grid'|'list')=>void}) {
  const {tr}=useMerchant();
  return <div className="m-view-toggle" role="group" aria-label={tr('View mode','نمط العرض')}>
    <Button variant={value==='grid'?'primary':'ghost'} aria-pressed={value==='grid'} onClick={()=>onChange('grid')} aria-label={tr('Grid or board view','عرض الشبكة أو اللوحة')} title={tr('Grid or board view','عرض الشبكة أو اللوحة')}><LayoutGrid size={18}/></Button>
    <Button variant={value==='list'?'primary':'ghost'} aria-pressed={value==='list'} onClick={()=>onChange('list')} aria-label={tr('List view','عرض القائمة')} title={tr('List view','عرض القائمة')}><List size={18}/></Button>
  </div>;
}
export function Availability({available}: {available:boolean}) {
  const {tr}=useMerchant();
  return <Badge tone={available?'success':'neutral'} dot>{available?tr('Available','متوفر'):tr('Unavailable','غير متوفر')}</Badge>;
}
export function ProductImage({product,className=''}:{product:Product;className?:string}) {
  const {t}=useMerchant();
  return <ImageFallback className={'m-product-image m-image-'+product.id+' '+className} src={product.image} alt={t(product.imageAlt)}/>;
}
export function OrderImage({order}:{order:Order}) {
  const p=products.find(p=>p.id===order.productId);
  const {t}=useMerchant();
  return p ? <ProductImage product={p}/> : <ImageFallback alt={t(order.title)}/>;
}
export function PropertyName({order}:{order:Order}) {
  const {t}=useMerchant(); return <>{t(getProfile(order.propertyId).name)}</>;
}
export function NoResults({onReset}: {onReset:()=>void}) {
  const {tr}=useMerchant();
  return <Card><EmptyState title={tr('No matching results','لا توجد نتائج مطابقة')} description={tr('Try another search or clear your filters.','جرّب بحثًا آخر أو امسح عوامل التصفية.')} action={<Button variant="secondary" onClick={onReset}>{tr('Clear filters','مسح التصفية')}</Button>}/></Card>;
}
export function NotFound({to}:{to:string}) {
  const {tr}=useMerchant();
  return <Card><EmptyState title={tr('Record not found','لم يتم العثور على السجل')} description={tr('Choose a record from the list.','اختر سجلًا من القائمة.')} action={<NavButton to={to}>{tr('Back to list','العودة إلى القائمة')}</NavButton>}/></Card>;
}
export function Page({title,subtitle,actions,children,back,className}: {title:ReactNode;subtitle?:ReactNode;actions?:ReactNode;children:ReactNode;back?:ReactNode;className?:string}) {
  const {tr}=useMerchant();
  return <div className={className?`m-page ${className}`:'m-page'}>{back}<PageHeader title={title} subtitle={subtitle} actions={actions}/><div className="m-page-content">{children}</div><PreviewNotice inspectionOnly>{tr('Fictional merchant data. Controls preview interfaces only; no orders, products or external deliveries change.','بيانات متجر افتراضية. عناصر التحكم لمعاينة الواجهات فقط؛ لا تتغير الطلبات أو المنتجات أو عمليات التسليم الخارجية.')}</PreviewNotice></div>;
}
export function SampleDate() { const {t,tr}=useMerchant(); return <span className="m-date">{tr('Date','التاريخ')}: {t(demoDate)}</span>; }
export function PreviewInfo({children}: {children:ReactNode}) { return <div className="m-info"><CircleAlert size={18} aria-hidden="true"/><div>{children}</div></div>; }
export function TextLink({to,children}: {to:string;children:ReactNode}) { return <Link className="m-text-link" to={to}>{children}<ArrowRight size={16} className="ji-directional" aria-hidden="true"/></Link>; }
