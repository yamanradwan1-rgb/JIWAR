import { useLayoutEffect, useRef, useState } from 'react';
import { Bell, Brush, CheckCircle2, ConciergeBell, Package, RefreshCw, Search, Waves, Wrench, X } from 'lucide-react';
import type { ServiceRequestReceiptV1 } from '../../../packages/contracts/src/service-request.ts';
import type { GuestApi } from './guest-api.ts';
import {
  catalogForStay, matchesService, money, prepareIntent, reviewState, validDetails,
  type Catalog, type Offer, type Stay,
} from './service-api.ts';
import './guest-services.css';

type Menu = Extract<Catalog, { kind: 'catalog' }>;
type Draft = { offer: Offer; quantity: number; note: string };
type Submit = ReturnType<typeof prepareIntent>;
type Notice = 'changed' | 'unavailable' | 'invalid' | 'conflict' | 'offline';
type View =
  | { kind: 'closed' | 'checking' | 'sending' }
  | { kind: 'list'; menu: Menu; notice?: Notice }
  | ({ kind: 'edit' | 'review' } & Draft)
  | { kind: 'error'; notice: Notice }
  | { kind: 'uncertain'; retry: Submit; offer: Offer }
  | { kind: 'receipt'; offer: Offer; receipt: ServiceRequestReceiptV1; replay: boolean };
type Props = {
  api: GuestApi['services']; stay: Stay; locale: 'en' | 'ar';
  setHolding: (value: boolean) => void; recheck: () => void;
};
const icons = {
  towels: Waves, cleaning: Brush, maintenance: Wrench, reception: Bell, 'room-service': ConciergeBell, amenities: Package,
};
const primary = 'ji-button ji-button--primary ji-button--lg';
const secondary = 'ji-button ji-button--secondary';

function controls(locale: Props['locale']) {
  const t = (en: string, ar: string) => locale === 'ar' ? ar : en;
  const departments = {
    housekeeping: t('Housekeeping', 'التدبير الفندقي'), maintenance: t('Maintenance', 'الصيانة'),
    reception: t('Reception', 'الاستقبال'), 'food-beverage': t('Food and beverage', 'الأطعمة والمشروبات'),
  };
  const status = {
    open: t('Available', 'متاح'), closed: t('Outside service hours', 'خارج ساعات الخدمة'),
    paused: t('Temporarily paused', 'متوقّف مؤقتًا'), out_of_stock: t('Out of stock', 'نفدت الكمية'),
    no_coverage: t('No team on duty', 'الفريق غير متاح حاليًا'),
  };
  const notices: Record<Notice, string> = {
    changed: t('The details changed. Check the latest offer before making a new request.',
      'تغيّرت التفاصيل. تحقّق من الخدمة والسعر قبل طلبها مجدّدًا.'),
    unavailable: t('This service is no longer available. Check with the hotel.',
      'هذه الخدمة لم تعد متاحة. يرجى التواصل مع الفندق.'),
    invalid: t('Check the quantity and note before trying again.', 'تحقّق من الكمية والملاحظة قبل المحاولة مجدّدًا.'),
    conflict: t('We couldn’t match this request. Check with reception before sending another.',
      'تعذّرت مطابقة الطلب. راجع الاستقبال قبل إرسال طلب آخر.'),
    offline: t('We couldn’t check availability. Check your connection and refresh the list.',
      'تعذّر التحقّق من توفّر الخدمات. تحقّق من اتصالك وحدّث القائمة.'),
  };
  return { t, departments, status, notices };
}

function OfferDetails({ item, locale }: { item: Offer; locale: Props['locale'] }) {
  const { t, departments, status } = controls(locale);
  const Icon = icons[item.serviceId];
  const clock = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-GB',
    { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true });
  return <div className="jgs-offer">
    <Icon size={23} aria-hidden/>
    <div>
      <h4><bdi>{item.title[locale]}</bdi></h4>
      <p><bdi>{item.description[locale]}</bdi></p>
      <p className="jgs-meta">{departments[item.departmentId]} · {item.opens === 0 && item.closes === 1440
        ? t('24 hours', 'على مدار الساعة') : <>
          <bdi>{clock.format(item.opens * 60000)}</bdi> – <bdi>{clock.format(item.closes * 60000)}</bdi>
          {item.closes <= item.opens && t(' next day', ' من اليوم التالي')}</>}</p>
      <strong>{status[item.status]} · <bdi>{money(item.unitPriceMinor, item.currency, locale)}</bdi>
        {!!item.unitPriceMinor && item.maxQuantity > 1 && t(' each', ' للوحدة')}</strong>
    </div>
  </div>;
}

function ServiceList({ menu, choose, refresh, locale }:
  { menu: Menu; choose: (offer: Offer) => void; refresh: () => void; locale: Props['locale'] }) {
  const { t, departments } = controls(locale);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const options = [...new Set(menu.items.map(item => item.departmentId))];
  const shown = menu.items.filter(item => (!department || department === item.departmentId) && matchesService(item, search));
  const stamp = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-GB',
    { timeZone: menu.timeZone, hour: 'numeric', minute: '2-digit', hour12: true }).format(menu.serverNow);
  return <>
    <div className="jgs-tools">
      <p>{t('Availability at', 'التوفّر الساعة')}: <bdi>{stamp}</bdi></p>
      <button type="button" className={secondary} onClick={refresh}>
        <RefreshCw size={16} aria-hidden/>{t('Refresh list', 'تحديث القائمة')}</button>
    </div>
    {menu.items.length > 0 && <div className="jgs-filter">
      <label><span><Search size={16} aria-hidden/>{t('Search services', 'البحث في الخدمات')}</span>
        <input type="search" dir="auto" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)}/></label>
      <label>{t('Department', 'القسم')}<select value={department} onChange={e => setDepartment(e.target.value)}>
        <option value="">{t('All departments', 'جميع الأقسام')}</option>
        {options.map(id => <option key={id} value={id}>{departments[id]}</option>)}
      </select></label>
    </div>}
    {shown.length > 0 ? <ul>{shown.map(item => <li key={item.serviceId}>
      <OfferDetails item={item} locale={locale}/>
      {item.status === 'open' && <button type="button" className="ji-button ji-button--primary"
        aria-label={t('Choose ', 'اختيار ') + item.title[locale]} onClick={() => choose(item)}>{t('Choose', 'اختيار')}</button>}
    </li>)}</ul> : <p role="status">{menu.items.length
      ? t('No matching services. Try a different name or department.', 'لا توجد نتائج مطابقة. جرّب اسمًا أو قسمًا آخر.')
      : t('There are no published services right now.', 'لا توجد خدمات منشورة حاليًا.')}</p>}
  </>;
}

export function GuestServices({ api, stay, locale, setHolding, recheck }: Props) {
  const { t, notices } = controls(locale);
  const [view, show] = useState<View>({ kind: 'closed' });
  const title = useRef<HTMLHeadingElement>(null);
  const browseButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const lifecycle = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const waiting = view.kind === 'checking' || view.kind === 'sending';
  useLayoutEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    return () => controller.abort();
  }, []);
  useLayoutEffect(() => {
    setHolding(waiting || view.kind === 'uncertain');
    if (!waiting && view.kind !== 'closed') title.current?.focus();
    if (view.kind === 'closed' && restoreFocus.current) {
      browseButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [view.kind, waiting, setHolding]);

  // Keep a single operation in flight. A stale page cannot update a newer stay.
  async function run(draft?: Draft, send = false, retry?: { offer: Offer; submit: Submit }) {
    const signal = lifecycle.current?.signal;
    if (!signal || signal.aborted || document.hidden || busy.current) return;
    if (draft && !validDetails(draft.offer, draft.quantity, draft.note)) return;
    busy.current = true;
    show({ kind: retry ? 'sending' : 'checking' });
    let attempt = retry;
    try {
      if (!attempt) {
        const page = catalogForStay(await api.catalog(signal), stay);
        if (signal.aborted) return;
        if (page.kind === 'stale' || page.kind === 'signed_out' || page.kind === 'not_configured') {
          recheck();
          return;
        }
        if (page.kind !== 'catalog') { show({ kind: 'error', notice: 'offline' }); return; }
        if (!draft) { show({ kind: 'list', menu: page }); return; }
        const check = reviewState(draft.offer, page.items);
        if (check !== 'ready') { show({ kind: 'list', menu: page, notice: check }); return; }
        if (!send) { show({ ...draft, kind: 'review' }); return; }
        // Confirmed only after a current offer, schedule and coverage check.
        const submit = prepareIntent(draft.offer, draft.quantity, draft.note, command => api.request(command, signal));
        attempt = { offer: draft.offer, submit };
        show({ kind: 'sending' });
      }
      const reply = await attempt.submit();
      if (signal.aborted) return;
      if (reply.kind === 'unknown') {
        show({ kind: 'uncertain', retry: attempt.submit, offer: attempt.offer });
      } else if (reply.kind === 'denied' && reply.reason === 'not_authorized') {
        recheck();
      } else if (reply.kind === 'created' || reply.kind === 'replayed') {
        show({ kind: 'receipt', offer: attempt.offer, receipt: reply.receipt, replay: reply.kind === 'replayed' });
      } else {
        const notice = reply.kind === 'review_required' ? 'changed' : reply.kind === 'conflict' ? 'conflict'
          : reply.kind === 'denied' && reply.reason === 'invalid' ? 'invalid' : 'unavailable';
        show({ kind: 'error', notice });
      }
    } catch {
      if (!signal.aborted) show(attempt ? { kind: 'uncertain', retry: attempt.submit, offer: attempt.offer }
        : { kind: 'error', notice: 'offline' });
    } finally { busy.current = false; }
  }

  const browse = () => void run();
  const edit = (offer: Offer) => show({ kind: 'edit', offer, quantity: 1, note: '' });
  const close = () => { restoreFocus.current = true; show({ kind: 'closed' }); };
  const help = <p className="jgs-help">{t('For help, call the hotel from your room on ', 'للمساعدة، اتصل بالفندق من هاتف الغرفة على ')}
    <bdi dir="ltr">{stay.profile.extension}</bdi>.</p>;
  return <div className="jgs" role="region" aria-labelledby="jgs-title" aria-busy={waiting}>
    <div className="jgs-heading">
      <h3 id="jgs-title" tabIndex={-1} ref={title}>
        <ConciergeBell size={22} aria-hidden/>{t('Hotel services', 'خدمات الفندق')}</h3>
      {view.kind === 'closed' ? <button ref={browseButton} className={primary} type="button" onClick={browse}>
        {t('Browse services', 'تصفّح الخدمات')}</button>
        : !waiting && view.kind !== 'uncertain' && <button type="button" className={secondary}
          onClick={close} aria-label={t('Close services', 'إغلاق الخدمات')}>
          <X size={17} aria-hidden/><span>{t('Close', 'إغلاق')}</span></button>}
    </div>
    {waiting && <p role="status">{view.kind === 'checking' ? t('Checking availability…', 'نتحقّق من التوفّر…')
      : t('Sending your request…', 'جارٍ إرسال طلبك…')}</p>}
    {(view.kind === 'error' || view.kind === 'list') && view.notice &&
      <p role="alert" className="jgs-warn">{notices[view.notice]}</p>}
    {view.kind === 'list' && <>
      <ServiceList menu={view.menu} choose={edit} refresh={browse} locale={locale}/>
      {help}
    </>}
    {view.kind === 'error' && <>
      {help}
      <button className={secondary} type="button" onClick={browse}>{t('Check services again', 'التحقّق من الخدمات مجدّدًا')}</button>
    </>}
    {(view.kind === 'edit' || view.kind === 'review') && <>
      <OfferDetails item={view.offer} locale={locale}/>
      {view.kind === 'edit' ? <>
        <label>{t('Quantity', 'الكمية')}
          <select value={view.quantity} onChange={e => show({ ...view, quantity: Number(e.target.value) })}>
            {Array.from({ length: view.offer.maxQuantity }, (_, n) => <option key={n} value={n + 1}>
              {(n + 1).toLocaleString(locale === 'ar' ? 'ar-JO' : 'en-GB')}</option>)}
          </select>
        </label>
        <label>{t('Note for the team', 'ملاحظة للفريق')}
          <textarea dir="auto" rows={3} value={view.note} autoComplete="off" aria-describedby="jgs-note-help"
            required={view.offer.noteRequired} onChange={e => show({ ...view, note: e.target.value })}/>
        </label>
        <p className="jgs-meta" id="jgs-note-help">
          {view.offer.noteRequired ? t('Required', 'مطلوبة') : t('Optional', 'اختيارية')} · <bdi dir="ltr">{view.note.length}/{view.offer.maxNoteUnits}</bdi>
          {view.note.length > view.offer.maxNoteUnits && t(' · Shorten your note.', ' · اختصر الملاحظة.')}
        </p>
      </> : <div className="jgs-summary">
        <p>{t('Room', 'الغرفة')}: <bdi dir="ltr">{stay.room}</bdi></p>
        <p>{t('Quantity', 'الكمية')}: {view.quantity.toLocaleString(locale === 'ar' ? 'ar-JO' : 'en-GB')}</p>
        {view.note.trim() && <p>{t('Note for the team', 'ملاحظة للفريق')}: <bdi>{view.note}</bdi></p>}
      </div>}
      <strong>{t('Total', 'الإجمالي')}: <bdi>{money(view.offer.unitPriceMinor * view.quantity, view.offer.currency, locale)}</bdi></strong>
      {!!view.offer.unitPriceMinor && <p className="jgs-meta">{t('No payment or room charge is made here.',
        'لن تُحصّل أيّ دفعة هنا ولن يُضاف المبلغ إلى حساب الغرفة.')}</p>}
      <div className="jgs-actions">
        {view.kind === 'edit' ? <>
          <button type="button" className={primary} disabled={!validDetails(view.offer, view.quantity, view.note)}
            onClick={() => void run(view)}>{t('Review request', 'مراجعة الطلب')}</button>
          <button type="button" className={secondary} onClick={browse}>{t('Back to services', 'العودة للخدمات')}</button>
        </> : <>
          <button type="button" className={primary} onClick={() => void run(view, true)}>
            {t('Confirm request', 'تأكيد الطلب')}</button>
          <button type="button" className={secondary} onClick={() => show({ ...view, kind: 'edit' })}>
            {t('Edit request', 'تعديل الطلب')}</button>
        </>}
      </div>
    </>}
    {view.kind === 'uncertain' && <>
      <p className="jgs-warn" role="alert">{t('We couldn’t confirm delivery of your request. It may have been received. Retry the same request, not a new one.',
        'لم نتأكّد من وصول طلبك. قد يكون قد وصل بالفعل. أعد إرسال الطلب نفسه ولا تُنشئ طلبًا جديدًا.')}</p>
      <button className={primary} type="button" onClick={() => void run(undefined, false, { offer: view.offer, submit: view.retry })}>
        {t('Retry same request', 'إعادة إرسال الطلب نفسه')}</button>
      {help}
    </>}
    {view.kind === 'receipt' && <div className="jgs-receipt" role="status">
      <h4><CheckCircle2 size={22} aria-hidden/>{view.replay ? t('Original receipt recovered', 'استعدنا إيصال طلبك الأصلي')
        : t('Request received', 'استلمنا طلبك')}</h4>
      <p><bdi>{view.offer.title[locale]}</bdi> × {view.receipt.quantity.toLocaleString(locale === 'ar' ? 'ar-JO' : 'en-GB')}
        {' · '}<bdi>{money(view.receipt.totalMinor, view.offer.currency, locale)}</bdi></p>
      <p>{t('Request reference', 'مرجع الطلب')}: <bdi data-request-reference dir="ltr">{view.receipt.reference}</bdi></p>
      <p>{t('This receipt confirms submission, not completion.', 'هذا الإيصال يؤكد تسجيل الطلب، وليس اكتمال تنفيذه.')}</p>
    </div>}
  </div>;
}
