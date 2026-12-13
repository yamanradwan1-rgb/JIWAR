import { forwardRef, useRef } from 'react';
import type { HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, QrCode, UserRound, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '@/app/providers';
import { cx, formatNumber } from '@/lib/format';
import { Button, Card, EmptyState } from './ui';
import type { ButtonProps } from './ui';
import type { Tone } from '@/types';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => <input ref={ref} className={cx('ji-input',className)} {...props} />);
Input.displayName = 'Input';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => <textarea ref={ref} className={cx('ji-input','ji-textarea',className)} {...props} />);
Textarea.displayName = 'Textarea';
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...props }, ref) => <select ref={ref} className={cx('ji-input',className)} {...props} />);
Select.displayName = 'Select';

export function IconButton({ label, icon: Icon, className, variant = 'ghost', ...props }: Omit<ButtonProps,'icon'|'children'|'aria-label'> & { label: string; icon: LucideIcon }) {
  return <Button variant={variant} className={cx('ji-icon-button',className)} aria-label={label} {...props}><Icon size={20} aria-hidden="true"/></Button>;
}
export function Avatar({ name, initials, size = 'md', className }: { name?: string; initials?: string; size?: 'sm'|'md'|'lg'; className?: string }) {
  const fallback = initials ?? name?.trim().split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase();
  return <span className={cx('ji-avatar','ji-avatar--'+size,className)} aria-hidden="true">{fallback || <UserRound size={20}/>}</span>;
}
export function ErrorState({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return <EmptyState icon={AlertCircle} title={title} description={description} action={action} className={cx('ji-error-state',className)}/>;
}
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ji-skeleton',className)} aria-hidden="true" {...props}/>;
}
export function Toast({ title, description, tone = 'neutral', onDismiss }: { title: ReactNode; description?: ReactNode; tone?: Tone; onDismiss?: () => void }) {
  const { locale } = useLocale();
  return <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('ji-toast','ji-toast--'+tone)}>
    <AlertCircle size={19} aria-hidden="true"/>
    <div><strong>{title}</strong>{description && <p>{description}</p>}</div>
    {onDismiss && <IconButton label={locale==='ar'?'إغلاق':'Dismiss'} icon={X} onClick={onDismiss}/>}
  </div>;
}
export function ChartPanel({ title, subtitle, data, valueLabel, className }: { title: ReactNode; subtitle?: ReactNode; data: readonly { id: string; label: string; value: number }[]; valueLabel?: string; className?: string }) {
  const { locale } = useLocale();
  const max = Math.max(1, ...data.map(item => Number.isFinite(item.value) ? Math.max(0,item.value) : 0));
  return <Card className={cx('ji-chart',className)}>
    <div><h3>{title}</h3>{subtitle && <p className="ji-muted">{subtitle}</p>}</div>
    {data.length ? <ul className="ji-chart-bars" aria-label={valueLabel ?? (locale==='ar'?'قيم الرسم':'Chart values')}>{data.map(item => {
      const value = Number.isFinite(item.value) ? Math.max(0,item.value) : 0;
      return <li key={item.id}><div><span>{item.label}</span><strong>{formatNumber(value,locale)}</strong></div><span className="ji-chart-track" aria-hidden="true"><span style={{width: String(value/max*100)+'%'}}/></span></li>;
    })}</ul> : <EmptyState title={locale==='ar'?'لا توجد بيانات':'No data'}/>}
  </Card>;
}
export function QRPreview({ title, className }: { title?: ReactNode; className?: string }) {
  const { locale } = useLocale();
  return <div className={cx('ji-qr-preview',className)}><div className="ji-qr-illustration" aria-hidden="true"><QrCode size={68} strokeWidth={1.35}/><span>×</span></div>
    <strong>{title ?? (locale==='ar'?'معاينة رمز الغرفة':'Room code preview')}</strong>
    <p>{locale==='ar'?'رسم توضيحي غير قابل للمسح. إنشاء الرموز مؤجل.':'Non-scannable illustration. Code generation is deferred.'}</p>
  </div>;
}
export function Pagination({ page, pageCount, onChange, className }: { page: number; pageCount: number; onChange: (page: number)=>void; className?: string }) {
  const { locale } = useLocale();
  const total = Math.max(1, pageCount);
  const current = Math.max(1,Math.min(total,page));
  return <nav className={cx('ji-pagination',className)} aria-label={locale==='ar'?'التنقل بين الصفحات':'Pagination'}>
    <IconButton label={locale==='ar'?'الصفحة السابقة':'Previous page'} icon={ChevronLeft} className="ji-directional" disabled={current<=1} onClick={()=>onChange(current-1)}/>
    <span>{locale==='ar'?'صفحة':'Page'} <bdi>{current}</bdi> {locale==='ar'?'من':'of'} <bdi>{total}</bdi></span>
    <IconButton label={locale==='ar'?'الصفحة التالية':'Next page'} icon={ChevronRight} className="ji-directional" disabled={current>=total} onClick={()=>onChange(current+1)}/>
  </nav>;
}
export function Breadcrumbs({ items }: { items: readonly { label: ReactNode; to?: string }[] }) {
  const { locale } = useLocale();
  return <nav aria-label={locale==='ar'?'مسار الصفحة':'Breadcrumb'} className="ji-breadcrumb"><ol>{items.map((item,index)=><li key={index}>
    {index!==0&&<ChevronRight size={14} className="ji-directional" aria-hidden="true"/>}
    {item.to&&index!==items.length-1?<Link to={item.to}>{item.label}</Link>:<span aria-current={index===items.length-1?'page':undefined}>{item.label}</span>}
  </li>)}</ol></nav>;
}
export function Menu({ label, children, className, align = 'start' }: { label: ReactNode; children: ReactNode; className?: string; align?: 'start' | 'end' }) {
  const ref=useRef<HTMLDetailsElement>(null);
  return <details ref={ref} className={cx('ji-menu',align === 'end' && 'ji-menu--end',className)} onKeyDown={event=>{if(event.key==='Escape'&&event.currentTarget.open){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();event.stopPropagation();}}}>
    <summary className="ji-button ji-button--secondary">{label}</summary>
    <div className="ji-menu-content" onClick={event=>{if(event.target instanceof Element&&event.target.closest('button:not(:disabled), a[href]')) { if(ref.current) ref.current.open=false; }}}>{children}</div>
  </details>;
}
