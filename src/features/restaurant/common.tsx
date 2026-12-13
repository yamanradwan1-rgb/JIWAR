import { useState } from 'react';
import type { ReactNode, SelectHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, FileText, ImageOff, Pause, Printer } from 'lucide-react';
import { useLocale, useUI } from '@/app/providers';
import { Badge, BrandMark, Button, Card, EmptyState, ImageFallback, InspectionControls, PageHeader, PreviewNotice } from '@/components';
import { formatDate } from '@/lib/format';
import type { LocalizedText } from '@/types';
import { l, offers, offerStatuses } from '@/fixtures/restaurant';
import type { OfferStatus, ReceiptFixture } from '@/fixtures/restaurant';

export function useRestaurant() {
  const { t, locale } = useLocale();
  const { profile, profileId } = useUI();
  return { t, locale, profile, profileId, tr: (en: string, ar: string) => t(l(en, ar)) };
}
export function LinkButton({ to, children, variant = 'primary', back = false }: { to: string; children: ReactNode; variant?: 'primary'|'secondary'|'ghost'; back?: boolean }) {
  return <Link className={'ji-button ji-button--'+variant+' ji-button--md'} to={to}>{back && <ArrowLeft size={17} className="ji-directional" aria-hidden="true" />}{children}</Link>;
}
export function Back({ to, children }: {to: string;children: ReactNode}) {
  return <Link className="rh-back" to={to}><ArrowLeft className="ji-directional" size={16} aria-hidden="true"/>{children}</Link>;
}
export function ScreenHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: {to:string;label: ReactNode} }) {
  return <>{back && <Back to={back.to}>{back.label}</Back>}<PageHeader title={title} subtitle={subtitle} actions={actions}/></>;
}
export function SampleNotice({children}: {children?: ReactNode}) {
  const {tr}=useRestaurant();
  if (children) return <InspectionControls><p className="rh-inline-notice">{children}</p></InspectionControls>;
  return <PreviewNotice inspectionOnly>{tr('Illustrative restaurant data. No records are created or changed.', 'بيانات مطعم توضيحية؛ لا تُنشأ سجلات ولا تُعدّل.')}</PreviewNotice>;
}
export function PanelTitle({ title, note, action }: {title:ReactNode;note?:ReactNode;action?:ReactNode}) {
  return <div className="rh-panel-title"><div><h2>{title}</h2>{note && <p>{note}</p>}</div>{action}</div>;
}
export function Select({label, children, ...props}: SelectHTMLAttributes<HTMLSelectElement> & {label: string}) {
  return <label className="rh-select"><span>{label}</span><select className="ji-input" {...props}>{children}</select></label>;
}
export function Status({status}: {status: OfferStatus}) {
  const {t}=useRestaurant();const s=offerStatuses[status];
  const Icon = status === 'published' ? CheckCircle2 : status === 'paused' ? Pause : FileText;
  return <Badge tone={s.tone}><Icon size={13} aria-hidden="true"/>{t(s.label)}</Badge>;
}
export function Cover({src,alt,className}: {src:string;alt:LocalizedText;className?:string}) {
  const {t}=useRestaurant();return <div className={'rh-cover '+(className??'')}><ImageFallback src={src} alt={t(alt)}/><span className="rh-image-fallback" aria-hidden="true"><ImageOff size={24}/></span></div>;
}
export function Missing({to}: {to:string}) {
  const {tr}=useRestaurant();
  return <Card className="rh-stack"><EmptyState title={tr('Record not found','السجل غير موجود')} description={tr('This record is unavailable for the selected property.','هذا السجل غير متاح للفندق المحدد.')} action={<LinkButton to={to}>{tr('Back to list','العودة إلى القائمة')}</LinkButton>}/></Card>;
}
export function CopyReference({ value }: {value:string}) {
  const {tr}=useRestaurant();const [status,setStatus]=useState<'idle'|'copied'|'failed'>('idle');
  async function copy(){try{await navigator.clipboard.writeText(value);setStatus('copied')}catch{setStatus('failed')}}
  return <div className="rh-copy"><Button variant="secondary" icon={status==='copied'?Check:Copy} onClick={copy}>{status==='copied'?tr('Copied','تم النسخ'):tr('Copy reference','نسخ المرجع')}</Button><span className="rh-feedback" role="status">{status==='failed'?tr('Copy unavailable. Select the reference manually.','النسخ غير متاح. حدد المرجع يدوياً.'):''}</span></div>;
}
export function Receipt({receipt, sample = false}: {receipt:ReceiptFixture;sample?:boolean}) {
  const {tr,t,locale,profile}=useRestaurant();
  const offer=offers.find(o=>o.id===receipt.offerId)??offers[0];
  const fields = [
    [tr('Voucher','القسيمة'), <bdi className="rh-ref">{receipt.reference}</bdi>],
    [tr('Offer','العرض'), t(offer.title)],
    [tr('Branch','الفرع'), t(profile.branches[receipt.branchIndex].name)],
    [tr('Issuing hotel','الفندق المُصدر'), t(profile.name)],
    [tr('Date & time','التاريخ والوقت'), <>{formatDate(receipt.date, locale)} · <bdi>{receipt.time}</bdi></>],
    [tr('Cashier','أمين الصندوق'), t(receipt.staff)],
  ] as const;
  return <div className="rh-receipt-area">
    <article className="rh-receipt" aria-label={tr('Sample receipt','إيصال تجريبي')}>
      <div className="rh-receipt-head"><BrandMark variant="mono-light" lockup="horizontal" className="rh-receipt-identity"/><span className="rh-receipt-brand">{t(profile.restaurant)}</span><Badge tone="neutral">{tr('Sample receipt','إيصال تجريبي')}</Badge><h2>{tr('Redemption receipt','إيصال استخدام القسيمة')}</h2><bdi className="rh-ref">{receipt.id}</bdi></div>
      <div className="rh-receipt-percent"><strong><bdi>{offer.percent}%</bdi></strong><span>{tr('Dining discount','خصم الطعام')}</span></div>
      <dl className="rh-details">{fields.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p className="rh-receipt-foot">{sample?tr('Sample receipt. No redemption was recorded.','إيصال تجريبي؛ لم يُسجل استخدام فعلي.'):tr('Historical example only. Not proof of a real transaction.','مثال تاريخي فقط، وليس إثباتاً لعملية فعلية.')}</p>
    </article>
    <div className="rh-receipt-actions"><CopyReference value={receipt.id}/><Button variant="secondary" icon={Printer} onClick={()=>window.print()}>{tr('Print sample','طباعة النموذج')}</Button></div>
  </div>;
}
export function SeeAll({to,label}: {to:string;label: ReactNode}) {
  return <Link to={to} className="rh-text-link">{label}<ArrowRight size={16} className="ji-directional" aria-hidden="true"/></Link>;
}
