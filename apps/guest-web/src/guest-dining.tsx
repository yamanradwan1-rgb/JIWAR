import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Clock3, Utensils } from 'lucide-react';
import type { GuestMenuV1 } from '../../../packages/contracts/src/dining.ts';
import type { GuestDirectoryV1, MenuReadV1 } from '../../../packages/contracts/src/menu-access.ts';
import { menuTooLarge } from '../../../packages/api-client/src/menu-access.ts';
import { prepareChoice, readChoice, type PickedOption } from './menu-choice.ts';
import type { GuestApi } from './guest-api.ts';
import { money, type Stay } from './service-api.ts';
import './guest-dining.css';

type Props = { api: NonNullable<GuestApi['dining']>; stay: Stay; holding: boolean; locale: 'en' | 'ar'; recheck: () => void };
type Dish = GuestMenuV1['menu']['categories'][number]['items'][number];
type Page = GuestMenuV1 | GuestDirectoryV1 | {
  kind: 'idle' | 'loading' | 'expired' | 'missing' | 'not_configured' | 'unavailable' | 'changed' | 'hotel_changed' | 'not_checked';
};
type Check = 'idle' | 'checking' | 'available' | 'oversize';
const action = 'ji-button ji-button--primary';
const secondary = 'ji-button ji-button--secondary';
const hhmm = (m: number) => [Math.floor(m / 60), m % 60].map(v => String(v).padStart(2, '0')).join(':');

function Hours({ row, ar }: { row: GuestDirectoryV1['venues'][number]; ar: boolean }) {
  const { opens, closes, status } = row;
  const state = {
    open: ar ? 'مفتوح الآن' : 'Open now', closed: ar ? 'مغلق الآن' : 'Closed now',
    paused: ar ? 'الخدمة متوقفة مؤقتًا' : 'Temporarily paused',
    no_coverage: ar ? 'الخدمة غير متاحة الآن' : 'No service team available',
  };
  return <div className="jd-hours">
    <strong data-status={status}>{state[status]}</strong>
    <span><Clock3 size={15} aria-hidden/>
      {opens === 0 && closes === 1440 ? (ar ? 'طوال اليوم' : 'All day')
        : <><bdi dir="ltr">{hhmm(opens)} – {hhmm(closes)}</bdi>
          {opens > closes && (ar ? ' (لليوم التالي)' : ' (next day)')}</>}
    </span>
  </div>;
}

function DishChoice({ dish, view, locale, check, choose, state, picks, portions, update }:
  Pick<Props, 'locale'> & {
    view: GuestMenuV1; dish: Dish; picks: readonly PickedOption[]; portions: number;
    update: (quantity: number, options: readonly PickedOption[]) => void;
    state: Check; check: () => void; choose: () => void;
  }) {
  const t = (en: string, ar: string) => locale === 'ar' ? ar : en;
  const price = (minor: number) => money(minor, view.menu.currency, locale);
  const result = prepareChoice(view, dish.itemId, portions, picks);
  const busy = state === 'checking';
  const quantity = (max: number, zero = false) =>
    Array.from({ length: max + Number(zero) }, (_, i) => i + (zero ? 0 : 1))
      .map(n => <option value={n} key={n}>{n.toLocaleString(locale === 'ar' ? 'ar-JO' : 'en-GB')}</option>);
  return <div className="jd-detail">
    <button type="button" className={secondary} onClick={choose}>{t('Back to dishes', 'العودة إلى الأصناف')}</button>
    <h5><bdi>{dish.title[locale]}</bdi></h5>
    <p><bdi>{dish.description[locale]}</bdi></p>
    <p className="jd-meta">{t('Dietary information: ', 'معلومات غذائية: ')}<bdi>{dish.dietary[locale]}</bdi></p>
    <label className="jd-row"><span>{t('Portions', 'عدد الحصص')} · <bdi>{price(dish.unitPriceMinor)}</bdi>
      {' '}{t('each', 'للحصة')}</span>
      <select aria-label={t('Portions', 'عدد الحصص')} value={portions} disabled={busy}
        onChange={e => update(Number(e.target.value), picks)}>{quantity(dish.maxQuantity)}</select>
    </label>
    {dish.groups.map(group => {
      const selected = picks.filter(p => p.groupId === group.groupId);
      const count = selected.reduce((sum, p) => sum + p.quantity, 0);
      return <fieldset key={group.groupId} disabled={busy}>
        <legend><bdi>{group.title[locale]}</bdi></legend>
        <p className="jd-meta">{t('Per portion: ', 'لكل حصة: ')}
          {group.min === group.max ? group.min : <bdi dir="ltr">{group.min}–{group.max}</bdi>}
          {' · '}{t('Selected: ', 'المختار: ')}{count}</p>
        {group.choices.map(choice => {
          const n = selected.find(p => p.choiceId === choice.choiceId)?.quantity ?? 0;
          const max = Math.min(group.max - count + n, choice.maxQuantity);
          return <label className="jd-row" key={choice.choiceId}>
            <span><bdi>{choice.title[locale]}</bdi>
              <small>{choice.unitPriceMinor ? '+' : ''}<bdi>{price(choice.unitPriceMinor)}</bdi></small></span>
            {choice.status !== 'available'
              ? <small>{choice.status === 'paused' ? t('Paused', 'متوقف مؤقتًا') : t('Out of stock', 'نفدت الكمية')}</small>
              : <select aria-label={choice.title[locale]} value={n} disabled={max === 0} onChange={e => {
                const amount = Number(e.target.value);
                const others = picks.filter(p => p.groupId !== group.groupId || p.choiceId !== choice.choiceId);
                if (amount) others.push({ groupId: group.groupId, choiceId: choice.choiceId, quantity: amount });
                update(portions, others);
              }}>{quantity(max, true)}</select>}
          </label>;
        })}
      </fieldset>;
    })}
    <div className="jd-estimate">
      {result.kind === 'ready'
        ? <p>{t('Estimated total', 'المجموع التقديري')} · <bdi>{portions} × {price(result.portionMinor)}</bdi>
          {' = '}<strong><bdi>{price(result.totalMinor)}</bdi></strong></p>
        : <p>{t('Complete the required choices for each portion.', 'أكمل الخيارات المطلوبة لكل حصة.')}</p>}
      <p>{t('Check availability only. This does not place an order.', 'للتحقّق من التوفّر فقط. لن يُرسَل طلب.')}</p>
      <button type="button" className={action} disabled={busy || result.kind !== 'ready'} onClick={check}>
        {t('Check selection', 'تحقّق من الاختيارات')}</button>
      {state === 'checking' && <p role="status">{t('Checking…', 'نتحقّق الآن…')}</p>}
      {state === 'available' && <p role="status">{t('Available now. Nothing has been ordered.', 'الاختيارات متاحة الآن. لم يُرسَل أي طلب.')}</p>}
      {state === 'oversize' && <p role="alert">{t('Choose fewer options.', 'قلّل عدد الخيارات.')}</p>}
    </div>
  </div>;
}

export function GuestDining({ api, stay, locale, recheck, holding }: Props) {
  const ar = locale === 'ar';
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const [page, show] = useState<Page>({ kind: 'idle' });
  const [dish, select] = useState<Dish>();
  const [picks, setPicks] = useState<readonly PickedOption[]>([]);
  const [portions, setPortions] = useState(1);
  const [state, status] = useState<Check>('idle');
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  const previous = useRef<string | undefined>(undefined);
  const current = useRef<AbortController | undefined>(undefined);
  const lease = useRef<(() => number) | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function update(amount: number, options: readonly PickedOption[]) {
    setPicks(options); setPortions(amount); status('idle');
  }
  const leave = useCallback((next: Page) => {
    clearTimeout(timer.current);
    current.current?.abort();
    lease.current = undefined;
    select(undefined); setPicks([]); setPortions(1); status('idle'); show(next);
  }, []);
  function valid() {
    if (!document.hidden && (lease.current?.() ?? 0) > 0) return true;
    leave({ kind: 'expired' });
    return false;
  }
  useLayoutEffect(() => {
    const hide = () => { if (lease.current || current.current && !current.current.signal.aborted) leave({ kind: 'expired' }); };
    window.addEventListener('offline', hide);
    return () => { clearTimeout(timer.current); current.current?.abort(); window.removeEventListener('offline', hide); };
  }, [leave]);
  useLayoutEffect(() => {
    if (returning.current && page.kind === 'idle') { returning.current = false; trigger.current?.focus(); }
    if (page.kind === 'idle' || page.kind === 'loading') return;
    if (previous.current && page.kind === 'menu' && !dish) {
      const back = document.getElementById('jd-' + previous.current);
      previous.current = undefined;
      if (back) { back.focus(); return; }
    }
    if (document.activeElement === document.body || heading.current?.parentElement?.contains(document.activeElement)) {
      heading.current?.focus();
    }
  }, [page, dish]);

  async function load(query: MenuReadV1) {
    leave({ kind: 'loading' }); previous.current = undefined;
    const request = new AbortController();
    current.current = request;
    const start = performance.now(), wall = Date.now();
    const result = await api.read(query, request.signal);
    if (request.signal.aborted || document.hidden) return;
    if (result.kind === 'signed_out') { leave({ kind: 'expired' }); recheck(); return; }
    if (result.kind !== 'venues' && result.kind !== 'menu') {
      leave({ kind: result.kind === 'not_offered' ? 'missing' : result.kind === 'not_configured' ? 'not_configured' : 'unavailable' });
      return;
    }
    const currency = result.kind === 'venues' ? result.currency : result.menu.currency;
    if (result.timeZone !== stay.timeZone || currency !== stay.profile.currency) { leave({ kind: 'hotel_changed' }); return; }
    const duration = result.expiresAt - result.serverNow;
    lease.current = () => duration - Math.max(performance.now() - start, Date.now() - wall);
    if (!valid()) return;
    timer.current = setTimeout(() => leave({ kind: 'expired' }), Math.ceil(lease.current()));
    show(result);
  }
  function choose(row?: Dish) {
    if (!valid()) return;
    previous.current = dish?.itemId;
    current.current?.abort();
    select(row); update(1, []);
  }
  async function check() {
    if (page.kind !== 'menu' || !dish || state === 'checking' || !valid()) return;
    const result = prepareChoice(page, dish.itemId, portions, picks);
    if (result.kind !== 'ready') return;
    current.current?.abort();
    const request = new AbortController();
    current.current = request;
    status('checking');
    const raw = await api.select(result.command, request.signal);
    if (request.signal.aborted || !valid()) return;
    if (raw === menuTooLarge) { status('oversize'); return; }
    const reply = readChoice(raw, result.command);
    if (reply.kind === 'signed_out') { leave({ kind: 'expired' }); recheck(); }
    else if (reply.kind === 'review_required') leave({ kind: 'changed' });
    else if (reply.kind === 'available') status('available');
    else leave({ kind: 'not_checked' });
  }

  const top = page.kind === 'venues' || page.kind === 'menu';
  return <section className="jd" aria-labelledby="jd-heading">
    <h3 tabIndex={-1} id="jd-heading" ref={heading}><Utensils size={19} aria-hidden/>{t('Hotel dining', 'مطاعم الفندق')}</h3>
    {top && <p className="jd-meta">{t('Hotel time at check', 'توقيت الفندق عند التحقّق')} · <time dateTime={new Date(page.serverNow).toISOString()}>
      {new Intl.DateTimeFormat(ar ? 'ar-JO' : 'en-GB', { timeZone: page.timeZone, hour: 'numeric', minute: '2-digit' }).format(page.serverNow)}
      </time> · <bdi dir="ltr">{page.timeZone}</bdi></p>}
    {page.kind === 'idle' && <p>{t('See menus, prices and options at the hotel.', 'تصفّح القوائم والأسعار وخيارات الأطباق في الفندق.')}</p>}
    {page.kind === 'loading' && <p role="status">{t('Loading…', 'جارٍ التحميل…')}</p>}
    {page.kind === 'venues' && (page.venues.length ? <ul className="jd-grid">
      {page.venues.map(row => <li key={row.venueId}>
        <small><bdi>{row.cuisine[locale]}</bdi></small>
        <h4><button type="button" className="jd-link" onClick={() => void load({ kind: 'read', venueId: row.venueId })}>
          <bdi>{row.title[locale]}</bdi><ChevronRight aria-hidden size={18}/></button></h4>
        <p><bdi>{row.description[locale]}</bdi></p>
        <Hours row={row} ar={ar}/>
      </li>)}</ul> : <p role="status">{t('No restaurants are listed right now.', 'لا توجد مطاعم معروضة حاليًا.')}</p>)}
    {page.kind === 'menu' && <>
      <div className="jd-summary">
        <h4><bdi>{page.menu.title[locale]}</bdi></h4>
        <p><bdi>{page.menu.cuisine[locale]}</bdi> · <bdi>{page.menu.description[locale]}</bdi></p>
        <Hours ar={ar} row={page.menu}/>
      </div>
      {dish ? <DishChoice dish={dish} view={page} locale={locale} check={() => void check()} choose={() => choose()}
        state={state} picks={picks} portions={portions} update={update}/>
        : page.menu.categories.length === 0 ? <p role="status">{t('No dishes are listed right now.', 'لا توجد أصناف معروضة حاليًا.')}</p>
          : page.menu.categories.map(category => <div key={category.categoryId} className="jd-section">
            <h5><bdi>{category.title[locale]}</bdi></h5>
            <ul className="jd-grid">{category.items.map(row => {
              const selectable = page.menu.status === 'open' && row.status === 'available';
              return <li key={row.itemId}>
                <h6>{selectable ? <button type="button" className="jd-link" id={'jd-' + row.itemId} onClick={() => choose(row)}>
                  <bdi>{row.title[locale]}</bdi><ChevronRight aria-hidden size={18}/></button> : <bdi>{row.title[locale]}</bdi>}</h6>
                <strong><bdi>{money(row.unitPriceMinor, page.menu.currency, locale)}</bdi></strong>
                <p><bdi>{row.description[locale]}</bdi></p>
                <p className="jd-meta"><bdi>{row.dietary[locale]}</bdi></p>
                {row.status !== 'available' && <p>{{
                  out_of_stock: t('Out of stock', 'نفدت الكمية'), paused: t('Paused', 'متوقف مؤقتًا'),
                  option_unavailable: t('A required choice is unavailable.', 'أحد الخيارات المطلوبة غير متاح.'),
                }[row.status]}</p>}
              </li>;
            })}</ul>
          </div>)}
    </>}
    {!top && page.kind !== 'idle' && page.kind !== 'loading' && <p role="alert">{{
      not_checked: t('We couldn’t verify your choices. Reopen the menu to see what’s available.',
        'تعذّر التحقّق من اختياراتك. افتح القائمة مجدّدًا لمعرفة المتاح.'),
      missing: t('This restaurant is no longer listed.', 'لم يعد هذا المطعم معروضًا.'),
      not_configured: t('Dining is not set up yet.', 'لم تُجهّز قوائم المطاعم بعد.'),
      expired: t('Reopen dining to see current choices.', 'أعد فتح المطاعم لرؤية الخيارات المتاحة الآن.'),
      unavailable: t('We couldn’t load dining. Check your connection.', 'تعذّر تحميل المطاعم. تحقّق من اتصالك.'),
      hotel_changed: holding
        ? t('Hotel details changed. Check your pending service request before refreshing.',
          'تغيّرت معلومات الفندق. تحقّق من طلب الخدمة المعلّق قبل التحديث.')
        : t('Hotel details changed. Refresh them before opening another menu.',
          'تغيّرت معلومات الفندق. حدّثها قبل فتح قائمة أخرى.'),
      changed: t('The menu changed. Check the latest options.', 'تغيّرت القائمة. راجع الخيارات المتاحة الآن.'),
    }[page.kind]}</p>}
    {page.kind !== 'loading' && <div className="jd-actions">
      {page.kind === 'hotel_changed'
        ? <button type="button" className={action} disabled={holding} onClick={() => { if (!holding) recheck(); }}>
          {t('Refresh hotel details', 'تحديث معلومات الفندق')}</button>
        : <button type="button" ref={trigger} className={page.kind === 'idle' ? action : secondary}
          onClick={() => void load({ kind: 'list' })}>
          {page.kind === 'menu' ? t('All restaurants', 'كل المطاعم')
            : page.kind === 'venues' ? t('Refresh restaurants', 'تحديث المطاعم') : t('Browse restaurants', 'تصفّح المطاعم')}</button>}
      {top && <button type="button" className={secondary} onClick={() => { returning.current = true; leave({ kind: 'idle' }); }}>{t('Close dining', 'إغلاق المطاعم')}</button>}
    </div>}
  </section>;
}
