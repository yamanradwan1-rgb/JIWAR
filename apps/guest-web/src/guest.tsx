import { GuestDining } from './guest-dining.tsx';
import { GuestActivity } from './guest-activity.tsx';
import { useCallback, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Clock3, DoorOpen, KeyRound, Phone, RefreshCw, ScanLine } from 'lucide-react';
import type { GuestHomeV1 } from '../../../packages/contracts/src/guest-home.ts';
import { SessionBoundary } from '../../../packages/ui/src/session-boundary.tsx';
import { landing, validCode, type GuestApi, type Landing } from './guest-api.ts';
import './guest.css';
import { GuestServices } from './guest-services.tsx';

type Translator = (en: string, ar: string) => string;
type Visit = { api: GuestApi; route: Landing; recheck: () => void; t: Translator };

function currentRoute() {
  // Treat even an empty query or fragment as a different entry, not a handover link.
  return landing(location.href.slice(location.origin.length));
}

const deviceLanguage = () => navigator.language.startsWith('ar') ? 'ar' : 'en';
const deviceTheme = () => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

export function GuestApp({ api }: { api: GuestApi }) {
  const [locale, setLocale] = useState<'en' | 'ar'>(deviceLanguage);
  const [theme, setTheme] = useState<'light' | 'dark'>(deviceTheme);
  const [route, setRoute] = useState(currentRoute);
  const [visit, setVisit] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Only a committed, signed-out entry after an active session starts fresh.
  // Refreshes and hidden pages also unmount Home, but are not account changes.
  const hadStay = useRef(false);
  const onStay = useCallback(() => {
    hadStay.current = true;
    setAttempted(false);
  }, []);
  const onEntry = useCallback(() => {
    if (!hadStay.current) return;
    hadStay.current = false;
    setLocale(deviceLanguage());
    setTheme(deviceTheme());
  }, []);
  const transport = useCallback<GuestApi['transport']>(action => {
    if (action === 'sign_out') setLeaving(true);
    return api.transport(action);
  }, [api]);
  const recheck = useCallback(() => setVisit(n => n + 1), []);
  const ar = locale === 'ar';
  const t: Translator = (en, arabic) => ar ? arabic : en;
  const key = route.kind === 'room' ? route.locator : route.kind;
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
    document.title = ar ? 'خدمات النزيل | جِوار' : 'Guest services | JIWAR';
  }, [ar, locale, theme]);
  useLayoutEffect(() => {
    const update = () => setRoute(currentRoute());
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, []);

  const detail = route.kind === 'room'
    ? t('Use the one-time code from reception on your own device.', 'استخدم رمز الدخول لمرة واحدة من الاستقبال على جهازك الشخصي.')
    : route.kind === 'general'
      ? t('Scan the room card, then use the code from reception.', 'امسح البطاقة في غرفتك، ثم استخدم الرمز من الاستقبال.')
      : t('This link is not valid. Scan the card in your room again.', 'هذا الرابط غير صالح. امسح بطاقة الغرفة مجدّدًا.');
  // A completed sign-out belongs to a sealed host. Only its acknowledged
  // signed-out slot offers a fresh check; never re-open a form on that old host.
  const nextStay = () => { setLeaving(false); setAttempted(false); recheck(); };
  return <SessionBoundary key={visit} audience="guest" transport={transport}
    locale={locale} theme={theme} onLocaleChange={setLocale} onThemeChange={setTheme}
    guestWelcome={leaving ? undefined : { title: t('Access your stay', 'الدخول إلى إقامتك'), detail }}
    signedOut={leaving
      ? <button className="ji-button ji-button--secondary ji-button--lg" type="button" onClick={nextStay}>
        {t('Open another stay', 'فتح إقامة أخرى')}</button>
      : <Access key={key} api={api} route={route} t={t} recheck={recheck}
        attempted={attempted} setAttempted={setAttempted} onEntry={onEntry}/>}>
    <Home key={key} api={api} route={route} t={t} recheck={recheck} locale={locale} onStay={onStay}/>
  </SessionBoundary>;
}

function Access({ api, route, t, attempted, setAttempted, recheck, onEntry }:
  Visit & { attempted: boolean; setAttempted: (value: boolean) => void; onEntry: () => void }) {
  useLayoutEffect(onEntry, [onEntry]);
  const [step, setStep] = useState<'entry' | 'review' | 'waiting'>('entry');
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const task = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    const field = input.current;
    return () => { if (field) field.value = ''; };
  }, [attempted]);
  useLayoutEffect(() => () => task.current?.abort(), []);
  useLayoutEffect(() => { if (step === 'review') confirm.current?.focus(); }, [step]);
  const check = <button className="ji-button ji-button--secondary" type="button" onClick={recheck}>
    <RefreshCw size={17} aria-hidden/>{t('Check session', 'التحقّق من الجلسة')}
  </button>;
  if (route.kind !== 'room') return <div className="jg-entry">
    <p className="jg-note"><ScanLine size={22} aria-hidden/>
      {t('No card? Ask reception for help.', 'إذا لم تجد البطاقة، اطلب المساعدة من الاستقبال.')}</p>
    {route.kind === 'general' && check}
  </div>;
  if (attempted && step !== 'waiting') return <div className="jg-entry">
    <p role="alert">{t('No active stay was confirmed. Check your session or contact reception before using a new code.',
      'لم نتأكّد من وجود جلسة نشطة. تحقّق من الجلسة أو راجع الاستقبال قبل استخدام رمز جديد.')}</p>
    {check}
    <button className="ji-button ji-button--ghost" type="button" onClick={() => setAttempted(false)}>
      {t('I have a new code', 'لديّ رمز جديد')}</button>
  </div>;

  function review(event: FormEvent) {
    event.preventDefault();
    if (task.current || step !== 'entry' || !input.current) return;
    if (!validCode(input.current.value)) {
      setInvalid(true);
      input.current.focus();
      return;
    }
    setStep('review');
  }

  async function activate() {
    if (task.current || document.hidden || step !== 'review' || !input.current) return;
    const value = input.current.value;
    input.current.value = '';
    if (!validCode(value)) { setInvalid(true); setStep('entry'); return; }
    const controller = new AbortController();
    task.current = controller;
    setStep('waiting');
    setAttempted(true);
    await api.attempt(route, value, controller.signal);
    if (!controller.signal.aborted && !document.hidden) recheck();
  }

  return <div className="jg-entry">
    <form hidden={step !== 'entry'} autoComplete="off" onSubmit={review} noValidate>
      <label htmlFor="guest-code">{t('One-time code', 'رمز الدخول لمرة واحدة')}</label>
      <input id="guest-code" dir="ltr" type="password" autoComplete="one-time-code" autoCapitalize="off"
        spellCheck={false} ref={input} required aria-invalid={invalid} aria-describedby="code-help"
        disabled={step !== 'entry'} onChange={() => setInvalid(false)}/>
      <p id="code-help" role={invalid ? 'alert' : undefined}>{invalid
        ? t('Check the full 43-character code, including any hyphens or underscores.',
          'تحقّق من الرمز كاملًا. يتكوّن من ٤٣ خانة، بما فيها أي شرطة أو شرطة سفلية.')
        : t('Use the full code, not your room number.', 'أدخل الرمز كاملًا، وليس رقم الغرفة.')}</p>
      <button type="submit" className="ji-button ji-button--primary ji-button--lg">
        <KeyRound size={18} aria-hidden/>{t('Continue', 'متابعة')}</button>
    </form>
    {step === 'review' && <>
      <p>{t('Use your code to open this stay on this device? It can only be used once.',
        'هل تريد فتح إقامتك على هذا الجهاز؟ لا يمكن استخدام الرمز إلا مرة واحدة.')}</p>
      <button ref={confirm} type="button" className="ji-button ji-button--primary ji-button--lg"
        onClick={() => void activate()}>{t('Confirm access', 'تأكيد الدخول')}</button>
      <button type="button" className="ji-button ji-button--secondary" onClick={() => {
        if (input.current) input.current.value = '';
        setStep('entry');
      }}>{t('Cancel', 'إلغاء')}</button>
    </>}
    {step === 'waiting' && <p role="status">{t('Checking your stay…', 'نتحقّق من إقامتك…')}</p>}
  </div>;
}

function Home({ api, route, t, recheck, locale, onStay }:
  Visit & { locale: 'en' | 'ar'; onStay: () => void }) {
  const [view, setView] = useState<GuestHomeV1>();
  const [holding, setHolding] = useState(false);
  useLayoutEffect(() => {
    onStay();
    const controller = new AbortController();
    const start = performance.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    void api.home(route, controller.signal).then(result => {
      if (controller.signal.aborted || document.hidden) return;
      if (result.kind === 'home') {
        const remaining = result.expiresAt - result.serverNow - (performance.now() - start);
        if (remaining <= 0) { setView({ version: 1, kind: 'unavailable' }); return; }
        timer = setTimeout(recheck, Math.min(remaining, 2_147_483_647));
      }
      setView(result);
    });
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, route, recheck, onStay]);
  if (!view) return <p role="status">{t('Checking your room…', 'نتحقّق من غرفتك…')}</p>;
  const refresh = <button disabled={holding} type="button" className="ji-button ji-button--secondary" onClick={recheck}>
    <RefreshCw aria-hidden size={16}/>{t('Refresh stay', 'تحديث الإقامة')}</button>;
  if (view.kind !== 'home') return <div className="jg-notice">
    <p role="alert">{{
      invalid: t('Scan a valid room card to continue.', 'امسح بطاقة غرفة صالحة للمتابعة.'),
      different_room: t('This card doesn’t match your stay. Scan the current card in your room. To switch stays, sign out first.',
        'هذه البطاقة لا تطابق إقامتك. امسح البطاقة الحالية في غرفتك. لتغيير الإقامة، سجّل الخروج أولًا.'),
      not_configured: t('Your hotel hasn’t published its information yet. Please ask reception.',
        'لم ينشر الفندق معلوماته بعد. يرجى مراجعة الاستقبال.'),
      unavailable: t('We couldn’t load your stay. Check your connection and try again.',
        'تعذّر تحميل إقامتك. تحقّق من اتصالك وحاول مجدّدًا.'),
      signed_out: t('This stay is no longer active. Refresh to check your session.', 'هذه الإقامة لم تعد نشطة. حدّث الصفحة للتحقّق من جلستك.'),
    }[view.kind]}</p>
    {refresh}
  </div>;
  const { profile, room, timeZone, serverNow, officeOpen } = view;
  const lang = locale === 'ar' ? 'ar-JO' : 'en-GB';
  const clock = new Intl.DateTimeFormat(lang, { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true });
  const asOf = new Intl.DateTimeFormat(lang, { timeZone, weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit', hour12: true }).format(serverNow);
  const allDay = profile.opens === 0 && profile.closes === 1440;
  return <article className="jg-stay" aria-labelledby="hotel-title">
    <header>
      <div>
        <h2 id="hotel-title"><bdi>{profile.title[locale]}</bdi></h2>
        <p>{t('Hotel time at last check', 'توقيت الفندق عند آخر تحقّق')}</p>
        <time dateTime={new Date(serverNow).toISOString()}>{asOf} · <bdi dir="ltr">{timeZone}</bdi></time>
      </div>
      <div className="jg-room"><span><DoorOpen aria-hidden size={19}/>{t('Room', 'الغرفة')}</span><bdi dir="ltr">{room}</bdi></div>
    </header>
    <GuestServices api={api.services} stay={view} locale={locale} setHolding={setHolding} recheck={recheck}/>
    {api.dining && <GuestDining api={api.dining} holding={holding} stay={view} locale={locale} recheck={recheck}/>}
    <GuestActivity read={api.activity} notices={api.notices} stay={view} locale={locale} recheck={recheck}/>
    <section aria-labelledby="contact-title">
      <h3 id="contact-title"><Phone aria-hidden size={20}/>{t('How to reach us', 'تواصل معنا')}</h3>
      <p><bdi>{profile.help[locale]}</bdi></p>
      <div className="jg-extension">{t('From your room phone, dial', 'من هاتف الغرفة، اطلب')}
        <bdi dir="ltr">{profile.extension}</bdi></div>
      <p className="jg-hours"><Clock3 aria-hidden size={19}/>
        <span>{t('Contact hours', 'ساعات التواصل')}: {allDay ? t('24 hours', 'على مدار الساعة') : <>
          <bdi>{clock.format(profile.opens * 60_000)}</bdi> – <bdi>{clock.format(profile.closes * 60_000)}</bdi>
          {profile.closes <= profile.opens && t(' next day', ' من اليوم التالي')}</>}
          <strong>{officeOpen ? t('Open at last check', 'متاح عند آخر تحقّق')
            : t('Closed at last check', 'مغلق عند آخر تحقّق')}</strong></span>
      </p>
    </section>
    <section aria-labelledby="policy-title">
      <h3 id="policy-title">{t('Good to know', 'معلومات تهمّك')}</h3>
      <p><bdi>{profile.policy[locale]}</bdi></p>
    </section>
    <footer>{refresh}</footer>
  </article>;
}
