import { useServiceRefresh } from '../../../packages/ui/src/service-refresh.ts';
import { useLayoutEffect, useRef, useState } from 'react';
import { History, RefreshCw, X } from 'lucide-react';
import type { GuestApi } from './guest-api.ts';
import { guestProgress, recentRequests, type ActivityItem, type Progress, type Recent } from './activity-api.ts';
import { money, type Stay } from './service-api.ts';
import './guest-activity.css';

type Props = {
  read: GuestApi['activity']; notices: GuestApi['notices']; stay: Stay; locale: 'en' | 'ar'; recheck: () => void;
};
type View = { kind: 'closed' | 'checking' | 'error' } | Recent | Progress;
const secondary = 'ji-button ji-button--secondary';
const primary = 'ji-button ji-button--primary';

export function GuestActivity({ read, notices, stay, locale, recheck }: Props) {
  const [view, show] = useState<View>({ kind: 'closed' });
  const pending = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const open = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const lang = locale === 'ar' ? 'ar-JO' : 'en-GB';
  const t = (en: string, ar: string) => locale === 'ar' ? ar : en;
  const clock = new Intl.DateTimeFormat(lang, {
    timeZone: stay.timeZone, weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
  const status = {
    new: t('Received', 'استُلم الطلب'), accepted: t('Accepted', 'قُبل الطلب'),
    in_progress: t('In progress', 'قيد التنفيذ'), completed: t('Completed', 'اكتمل التنفيذ'),
  };
  const scope = view.kind === 'activity' ? view.reference : view.kind === 'recent' ? 'recent' : null;
  const { masked, paused } = useServiceRefresh(notices, scope, title, async (signal, reset) => {
    if (view.kind !== 'recent' && view.kind !== 'activity') return 'unavailable';
    const item = view.kind === 'activity' && !reset ? view : null;
    const raw = await read(item ? { reference: item.reference } : { kind: 'recent' }, signal);
    const next = item ? guestProgress(raw, item, stay) : recentRequests(raw, stay);
    if (next.kind !== 'activity' && next.kind !== 'recent') return next.kind;
    if (next.asOf < view.asOf) return 'unavailable';
    if (!reset && view.kind === 'recent' && next.kind === 'recent') {
      const sequence = Object.keys(status);
      for (const changed of next.items) {
        const prior = view.items.find(row => row.reference === changed.reference);
        if (prior && (prior.createdAt !== changed.createdAt || prior.quantity !== changed.quantity
          || prior.title.en !== changed.title.en || prior.title.ar !== changed.title.ar
          || sequence.indexOf(changed.status) < sequence.indexOf(prior.status))) return 'unavailable';
      }
    }
    return () => show(next);
  }, reason => {
    if (reason === 'unavailable') show({ kind: 'error' });
    else recheck();
  });
  const checking = view.kind === 'checking' || masked;
  useLayoutEffect(() => () => pending.current?.abort(), []);
  useLayoutEffect(() => {
    // An automatic refresh must not move the keyboard away from a
    // different control, such as an unsent service note.
    if (view.kind !== 'closed' && !checking && (!notices || document.activeElement === document.body)) {
      title.current?.focus();
    }
    if (view.kind === 'closed' && returnFocus.current) {
      returnFocus.current = false;
      open.current?.focus();
    }
  }, [view.kind, checking, notices]);

  // Keep this separate from the original submission. A time, title or amount
  // is never evidence that a particular uncertain draft was received.
  async function inspect(item?: ActivityItem) {
    if (pending.current || document.hidden) return;
    const request = new AbortController();
    pending.current = request;
    show({ kind: 'checking' });
    try {
      const raw = await read(item ? { reference: item.reference } : { kind: 'recent' }, request.signal);
      if (request.signal.aborted) return;
      const receipt = item ? guestProgress(raw, item, stay) : recentRequests(raw, stay);
      if (receipt.kind === 'signed_out' || receipt.kind === 'denied') return recheck();
      show(receipt.kind === 'recent' || receipt.kind === 'activity' ? receipt : { kind: 'error' });
    } catch {
      if (!request.signal.aborted) show({ kind: 'error' });
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }

  function close() {
    pending.current?.abort();
    pending.current = null;
    returnFocus.current = true;
    show({ kind: 'closed' });
  }
  const latest = () => void inspect();
  function stamp(ms: number) {
    return <time dateTime={new Date(ms).toISOString()}>{clock.format(ms)}</time>;
  }
  function label(item: ActivityItem) {
    return <p className="jga-item"><bdi>{item.title[locale]}</bdi> × {item.quantity.toLocaleString(lang)}</p>;
  }

  if (masked) return <p role="status">{t('Checking requests…', 'نتحقّق من طلباتك…')}</p>;
  return <div className="jga" role="region" aria-labelledby="jga-title" aria-busy={checking}>
    <div className="jga-line">
      <h3 id="jga-title" tabIndex={-1} ref={title}><History size={22} aria-hidden/>{t('My requests', 'طلباتي')}</h3>
      {view.kind === 'closed'
        ? <button ref={open} type="button" className={secondary} onClick={latest}>{t('Recent requests', 'الطلبات الأخيرة')}</button>
        : <button type="button" className={secondary} onClick={close} aria-label={t('Close requests', 'إغلاق الطلبات')}>
          <X size={17} aria-hidden/>{t('Close', 'إغلاق')}</button>}
    </div>
    {paused && <p role="status">{t('Live updates paused. Refresh to check the latest status.',
      'التحديث المباشر متوقّف مؤقتًا. حدّث الحالة يدويًا.')}</p>}
    {checking && <p role="status">{t('Checking requests…', 'نتحقّق من طلباتك…')}</p>}
    {view.kind === 'error' && <>
      <p role="alert">{t('Couldn’t check your requests. Try again or ask reception before sending another.',
        'تعذّر التحقّق من طلباتك. حاول مجدّدًا أو راجع الاستقبال قبل إرسال طلب آخر.')}</p>
      <button type="button" className={secondary} onClick={latest}>{t('Check requests again', 'التحقّق من الطلبات مجدّدًا')}</button>
    </>}
    {(view.kind === 'recent' || view.kind === 'activity') && <p className="jga-asof">
      {t('Last checked, hotel time', 'آخر تحقّق بتوقيت الفندق')}: {stamp(view.asOf)}
    </p>}
    {view.kind === 'recent' && <>
      {view.items.length === 0
        ? <p role="status">{t('No requests found for this guest access.', 'لم نجد طلبات مرتبطة بدخولك الحالي.')}</p>
        : <>
          <p>{t('Check the details before repeating a request. If you’re unsure, ask reception.',
            'راجع التفاصيل قبل تكرار أي طلب. إذا لم تكن متأكّدًا، تواصل مع الاستقبال.')}</p>
          {view.more && <p>{t('Showing the 20 most recent requests.', 'نعرض أحدث ٢٠ طلبًا.')}</p>}
          <ul>{view.items.map((item, index) => <li key={item.reference} data-activity-item className="jga-line">
            <div id={'jga-' + index}>
              {label(item)}
              <p aria-live="polite">{status[item.status]} · {stamp(item.createdAt)}</p>
              <bdi dir="ltr">{item.reference}</bdi>
            </div>
            <button type="button" className={secondary} aria-describedby={'jga-' + index}
              onClick={() => void inspect(item)}>{t('View progress', 'متابعة الطلب')}</button>
          </li>)}</ul>
        </>}
      <button type="button" className={secondary} onClick={latest}>
        <RefreshCw size={16} aria-hidden/>{t('Refresh requests', 'تحديث الطلبات')}</button>
    </>}
    {view.kind === 'activity' && <>
      <div>
        {label(view)}
        <p>{t('Request reference', 'مرجع الطلب')}: <bdi dir="ltr">{view.reference}</bdi></p>
        <p>{t('Total at submission', 'الإجمالي عند الطلب')}: <bdi>{money(view.totalMinor, view.currency, locale)}</bdi></p>
      </div>
      <ol data-activity-history aria-live="polite" aria-relevant="additions" aria-label={t('Request history', 'سجلّ الطلب')}>
        {view.history.map((event, i) => <li key={event.status} className="jga-line"
          aria-current={i === view.history.length - 1 ? 'step' : undefined}>
          <strong>{status[event.status]}</strong>{stamp(event.at)}
        </li>)}
      </ol>
      <div className="jga-line jga-actions">
        <button type="button" className={primary} onClick={() => void inspect(view)}>
          <RefreshCw size={16} aria-hidden/>{t('Refresh progress', 'تحديث حالة الطلب')}</button>
        <button type="button" className={secondary} onClick={latest}>{t('Back to requests', 'العودة للطلبات')}</button>
      </div>
    </>}
  </div>;
}
