import { useLayoutEffect, useId, useRef } from 'react';
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { ArrowRight, CheckCircle2, CircleAlert, CircleDot, Inbox, Info, Search, X, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLocale } from '@/app/providers';
import { usePresentation } from '@/app/presentation';
import { cx } from '@/lib/format';
import { copy } from '@/i18n/shared';
import { statusLabels, statusTones } from '@/fixtures/shared';
import type { Tone } from '@/types';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  trailingIcon?: LucideIcon;
};
export function Button({ variant = 'primary', size = 'md', icon: Icon, trailingIcon: TrailingIcon, className, children, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cx('ji-button', 'ji-button--' + variant, 'ji-button--' + size, className)} {...props}>
    {Icon && <Icon size={18} aria-hidden="true" />}{children}{TrailingIcon && <TrailingIcon size={18} aria-hidden="true" />}
  </button>;
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ji-card', className)} {...props} />;
}

export function Badge({ tone = 'neutral', children, className, dot = false, ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone; dot?: boolean }) {
  return <span className={cx('ji-badge', 'ji-badge--' + tone, className)} {...props}>
    {dot && <span className="ji-badge-dot" aria-hidden="true" />}{children}
  </span>;
}
const statusToneIcons: Record<Tone, LucideIcon> = {
  neutral: CircleDot,
  success: CheckCircle2,
  warning: CircleAlert,
  danger: XCircle,
  info: Info,
};

export function StatusChip({ status, tone, children, ...props }: HTMLAttributes<HTMLSpanElement> & { status?: keyof typeof statusLabels; tone?: Tone }) {
  const { t } = useLocale();
  const resolvedTone = tone ?? (status ? statusTones[status] : 'neutral');
  const Icon = statusToneIcons[resolvedTone];
  return <Badge tone={resolvedTone} {...props}><Icon className="ji-status-icon" size={13} strokeWidth={2} aria-hidden="true" />{children ?? (status ? t(statusLabels[status]) : null)}</Badge>;
}

export function PageHeader({ title, subtitle, eyebrow, actions, className }: { title: ReactNode; subtitle?: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; className?: string }) {
  return <header className={cx('ji-page-header', className)}>
    <div className="ji-page-header-copy">
      {eyebrow && <div className="ji-eyebrow">{eyebrow}</div>}
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {actions && <div className="ji-page-header-actions">{actions}</div>}
  </header>;
}

export function StatCard({ label, value, detail, icon: Icon, trend, className }: { label: ReactNode; value: ReactNode; detail?: ReactNode; icon?: LucideIcon; trend?: ReactNode; className?: string }) {
  return <Card className={cx('ji-stat', className)}>
    <div className="ji-stat-top"><span>{label}</span>{Icon && <span className="ji-stat-icon"><Icon size={19} aria-hidden="true" /></span>}</div>
    <div className="ji-stat-value">{value}</div>
    {(detail || trend) && <div className="ji-stat-bottom">{trend && <span className="ji-stat-trend">{trend}</span>}{detail && <span>{detail}</span>}</div>}
  </Card>;
}
export function EmptyState({ title, description, icon: Icon = Inbox, action, className }: { title: ReactNode; description?: ReactNode; icon?: LucideIcon; action?: ReactNode; className?: string }) {
  return <div className={cx('ji-empty', className)}>
    <div className="ji-empty-icon"><Icon size={25} aria-hidden="true" /></div>
    <h3>{title}</h3>{description && <p>{description}</p>}{action}
  </div>;
}

export function SearchField({ label, className, placeholder, ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const { locale } = useLocale();
  const name = label ?? placeholder ?? (locale === 'ar' ? 'بحث' : 'Search');
  return <label className={cx('ji-search', className)}><Search size={18} aria-hidden="true" />
    <input type="search" aria-label={name} placeholder={placeholder ?? name} {...props} />
  </label>;
}

export function FormField({ label, error, hint, children, htmlFor, required, className }: { label: ReactNode; error?: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string; required?: boolean; className?: string }) {
  return <div className={cx('ji-field', className)}>
    <label htmlFor={htmlFor}>{label}{required && <span className="ji-required" aria-hidden="true"> *</span>}</label>
    {children}{error ? <span className="ji-field-error" role="alert">{error}</span> : hint && <span className="ji-field-hint">{hint}</span>}
  </div>;
}

export type TabItem = { value: string; label: ReactNode; disabled?: boolean; count?: number };
export function Tabs({ items, value, onChange, label, className }: { items: readonly TabItem[]; value: string; onChange: (value: string) => void; label?: string; className?: string }) {
  const { locale } = useLocale();
  return <div role="group" aria-label={label ?? (locale === 'ar' ? 'تصفية العرض' : 'Filter view')} className={cx('ji-tabs', className)}>
    {items.map(item => <button type="button" key={item.value} disabled={item.disabled} className={cx('ji-tab', item.value === value && 'ji-tab--active')} aria-pressed={item.value === value} onClick={() => onChange(item.value)}>
      {item.label}{item.count !== undefined && <span className="ji-tab-count">{item.count}</span>}
    </button>)}
  </div>;
}

export function FilterBar({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ji-filter-bar', className)} {...props}>{children}</div>;
}

export interface DataColumn<T> { key: string; header: ReactNode; cell: (row: T) => ReactNode; className?: string }
export function DataTable<T>({ columns, rows, rowKey, label, empty }: { columns: readonly DataColumn<T>[]; rows: readonly T[]; rowKey: (row: T) => string; label?: string; empty?: ReactNode }) {
  return <div className="ji-table-wrap" tabIndex={0} role="region" aria-label={label ?? 'Data table'}>
    <table className="ji-table"><thead><tr>{columns.map(c => <th scope="col" key={c.key} className={c.className}>{c.header}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={rowKey(r)}>{columns.map(c => <td key={c.key} className={c.className}>{c.cell(r)}</td>)}</tr>)}
      {!rows.length && <tr><td colSpan={columns.length}>{empty ?? '—'}</td></tr>}</tbody>
    </table>
  </div>;
}

export type ModalProps = { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string };
function Modal({ open, onClose, title, description, children, footer, className, drawer = false }: ModalProps & { drawer?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLocale();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    // Close while the element is still attached. Native close restores the
    // previously focused element and releases the modal's inert background.
    // Passive cleanup can run after removal, losing native focus restoration.
    return () => { if (dialog.open) dialog.close(); };
  }, [open]);
  return <dialog ref={ref} aria-labelledby={id} aria-describedby={description ? id + '-description' : undefined} className={cx('ji-modal', drawer && 'ji-drawer', className)}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}}>
    <div className="ji-modal-inner">
      <header className="ji-modal-header"><div><h2 id={id}>{title}</h2>{description && <p id={id + '-description'}>{description}</p>}</div>
        <Button variant="ghost" size="sm" className="ji-icon-button" aria-label={t(copy.close)} onClick={onClose}><X size={21} aria-hidden="true" /></Button>
      </header>
      <div className="ji-modal-content">{children}</div>
      {footer && <footer className="ji-modal-footer">{footer}</footer>}
    </div>
  </dialog>;
}
export function Dialog(props: ModalProps) { return <Modal {...props} />; }
export function Drawer(props: ModalProps) { return <Modal {...props} drawer />; }

export function ConfirmDialog({ onConfirm, confirmLabel, cancelLabel, ...props }: ModalProps & { onConfirm: () => void; confirmLabel?: ReactNode; cancelLabel?: ReactNode }) {
  const { locale } = useLocale();
  return <Dialog {...props} footer={<><Button variant="secondary" onClick={props.onClose}>{cancelLabel ?? (locale === 'ar' ? 'إلغاء' : 'Cancel')}</Button>
    <Button onClick={onConfirm}>{confirmLabel ?? (locale === 'ar' ? 'تأكيد' : 'Confirm')}</Button></>} />;
}

/** Keep diagnostic controls mounted; clean presentation only changes visibility. */
export function InspectionControls({ children, className }: { children: ReactNode; className?: string }) {
  const { inspection } = usePresentation();
  return <div className={cx('ji-inspection-controls', className)} hidden={!inspection}>{children}</div>;
}

export function PreviewNotice({ children, compact = false, className, inspectionOnly = false }: { children?: ReactNode; compact?: boolean; className?: string; inspectionOnly?: boolean }) {
  const { t } = useLocale();
  const notice = <aside className={cx('ji-preview', compact && 'ji-preview--compact', className)}><CircleAlert size={16} aria-hidden="true" /><div><strong>{t(copy.preview)}</strong>{!compact && <p>{children ?? t(copy.previewDetail)}</p>}</div></aside>;
  return inspectionOnly ? <InspectionControls>{notice}</InspectionControls> : notice;
}

export type TimelineItem = { id: string; title: ReactNode; detail?: ReactNode; time?: ReactNode; tone?: Tone; current?: boolean };
export function Timeline({ items, className }: { items: readonly TimelineItem[]; className?: string }) {
  return <ol className={cx('ji-timeline', className)}>{items.map(item => <li key={item.id} className={cx('ji-timeline-item', item.current && 'ji-timeline-current')}>
    <span className={cx('ji-timeline-point', item.tone && 'ji-timeline-point--' + item.tone)} aria-hidden="true">{item.tone === 'success' && <CheckCircle2 size={15} />}</span>
    <div><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}</div>{item.time && <span className="ji-timeline-time">{item.time}</span>}
  </li>)}</ol>;
}
export const ActivityFeed = Timeline;

export function ImageFallback({ src, alt, className, ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const { locale } = useLocale();
  return <img className={cx('ji-image', className)} src={src || '/images/jiwar-fallback.svg'} alt={alt ?? (locale === 'ar' ? 'صورة توضيحية' : 'Illustrative image')} loading="lazy" {...props} onError={event => {
    if (!event.currentTarget.src.endsWith('/images/jiwar-fallback.svg')) event.currentTarget.src = '/images/jiwar-fallback.svg';
    props.onError?.(event);
  }} />;
}

export function LinkArrow({ children }: { children: ReactNode }) {
  return <span className="ji-link-arrow">{children}<ArrowRight className="ji-directional" size={17} aria-hidden="true" /></span>;
}
