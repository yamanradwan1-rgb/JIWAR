import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { LockKeyhole, LogOut, Moon, RefreshCw, ShieldCheck, Sun } from 'lucide-react';
import type { SessionAudienceV1 } from '../../contracts/src/session.ts';
import { createSessionHost, type SessionPhase, type SessionTransport } from './session-host.ts';
import './session-boundary.css';

type Binding = { audience: SessionAudienceV1; transport: SessionTransport };
type Frame = Binding & { phase: SessionPhase; host: ReturnType<typeof createSessionHost> };

export type SessionBoundaryProps = Binding & {
  locale: 'ar' | 'en';
  theme: 'light' | 'dark';
  onLocaleChange: (locale: 'ar' | 'en') => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onClear?: () => void;
  signedOut?: ReactNode;
  guestWelcome?: Readonly<{ title: string; detail: string }>;
  stepUp?: ReactNode;
  children: ReactNode;
};

function useSessionFrame({ audience, transport, onClear }: SessionBoundaryProps) {
  const [frame, setFrame] = useState<Frame>();
  const clear = useRef(onClear);
  useLayoutEffect(() => { clear.current = onClear; }, [onClear]);

  useLayoutEffect(() => {
    const host = createSessionHost(audience, transport, phase => setFrame({ audience, transport, phase, host }));
    let away = false;
    function visibility() {
      // Remove private DOM synchronously before a page can be frozen for history navigation.
      if (away || document.hidden) flushSync(host.pause);
      else void host.resume();
    }
    function hide() { away = true; visibility(); }
    function show() { away = false; visibility(); }
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    document.addEventListener('visibilitychange', visibility);
    if (!document.hidden) void host.resume();
    return () => {
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      document.removeEventListener('visibilitychange', visibility);
      host.dispose();
    };
  }, [audience, transport]);

  // Never paint a previous account's content while rebinding the transport.
  const current = frame?.audience === audience && frame.transport === transport ? frame : undefined;
  const active = current?.phase === 'active';
  useLayoutEffect(() => {
    if (active) return () => clear.current?.();
  }, [active]);
  return current;
}

/**
 * Use one stable, server-bound transport per account. Remount on an actual account
 * change or completed sign-in, not on theme/locale changes or an uncertain sign-out.
 * The shell owns public sign-in/help slots and clears transient private state via onClear.
 */
export function SessionBoundary(props: SessionBoundaryProps) {
  const { audience, locale, theme, onLocaleChange, onThemeChange, children, stepUp, signedOut } = props;
  const frame = useSessionFrame(props);
  const kind = frame?.phase ?? 'checking';
  const ar = locale === 'ar';
  const dark = theme === 'dark';
  const staff = audience === 'staff';
  const titleId = useId();
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const title = {
    checking: t('Checking your session', 'نتحقّق من جلستك'),
    ending: t('Signing out', 'جارٍ تسجيل الخروج'),
    end_unconfirmed: t('Sign-out not confirmed', 'تعذّر تأكيد تسجيل الخروج'),
    signed_out: !staff && props.guestWelcome ? props.guestWelcome.title : t('You’re signed out', 'تم تسجيل الخروج'),
    unavailable: t('We couldn’t check your session', 'تعذّر التحقّق من جلستك'),
    step_up: t('Additional verification needed', 'نحتاج إلى تحقّق إضافي'),
    active: staff ? t('Staff workspace', 'مساحة الموظفين') : t('Your stay', 'إقامتك'),
  }[kind];
  const detail = {
    checking: t('Your details stay hidden while we check.', 'تبقى بياناتك مخفية أثناء التحقّق.'),
    ending: t('Your details are hidden. Waiting for confirmation.', 'أخفينا بياناتك وننتظر تأكيد الخروج.'),
    end_unconfirmed: t('Your details are hidden on this screen. Retry before leaving this device.',
      'أخفينا بياناتك على هذه الشاشة. حاول تسجيل الخروج مجدّدًا قبل أن تترك الجهاز.'),
    signed_out: !staff && props.guestWelcome ? props.guestWelcome.detail : t('You can close this tab.', 'يمكنك إغلاق هذه الصفحة الآن.'),
    unavailable: t('Your details are hidden. Check your connection and try again.',
      'بياناتك مخفية. تحقّق من اتصالك وحاول مجدّدًا.'),
    step_up: t('Complete verification with your hotel, then check again.',
      'أكمل التحقّق لدى الفندق، ثم تحقّق من الجلسة مجدّدًا.'),
    active: '',
  }[kind];
  const retry = kind === 'step_up' || kind === 'unavailable';
  const Icon = kind === 'signed_out' ? ShieldCheck : LockKeyhole;
  return <div className="jsb" lang={locale} dir={ar ? 'rtl' : 'ltr'} data-session={kind}>
    <header>
      <img dir="ltr" src={'/brand/compact-' + locale + '-' + (dark ? 'reversed' : 'primary') + '.svg'}
        alt={t('JIWAR', 'جِوار')} />
      <div className="ji-row">
        <button type="button" className="ji-button ji-button--secondary" lang={ar ? 'en' : 'ar'}
          onClick={() => onLocaleChange(ar ? 'en' : 'ar')}>{t('العربية', 'EN')}</button>
        <button type="button" className="ji-button ji-button--secondary ji-icon-button"
          onClick={() => onThemeChange(dark ? 'light' : 'dark')}
          aria-label={dark ? t('Light theme', 'المظهر الفاتح') : t('Dark theme', 'المظهر الداكن')}>
          {dark ? <Sun aria-hidden size={18}/> : <Moon aria-hidden size={18}/>}
        </button>
      </div>
    </header>
    <main aria-busy={kind === 'checking' || kind === 'ending'}>
      <section aria-labelledby={titleId}>
        <div className="jsb-kicker">
          <Icon size={17} aria-hidden/>{staff ? t('Hotel team', 'فريق الفندق') : t('Guest services', 'خدمات النزيل')}
        </div>
        <div className="jsb-message" role={kind === 'end_unconfirmed' ? 'alert' : 'status'} aria-atomic="true">
          <h1 id={titleId}>{title}</h1>
          {detail && <p>{detail}</p>}
        </div>
        {kind === 'signed_out' && signedOut}
        {kind === 'step_up' && stepUp}
        {retry && <button type="button" className="jsb-action ji-button ji-button--primary ji-button--lg"
          onClick={() => void frame?.host.inspect()}>
          <RefreshCw aria-hidden size={17}/>{t('Check again', 'التحقّق مجدّدًا')}
        </button>}
        {(kind === 'active' || kind === 'end_unconfirmed' || kind === 'step_up') &&
          <button type="button" className={'jsb-action ji-button ji-button--lg ' + (retry ? 'ji-button--secondary' : 'ji-button--primary')}
            onClick={() => flushSync(() => { void frame?.host.signOut(); })}>
            <LogOut aria-hidden size={18}/>
            {kind === 'end_unconfirmed' ? t('Retry sign-out', 'إعادة محاولة تسجيل الخروج') : t('Sign out', 'تسجيل الخروج')}
          </button>}
        {kind === 'active' && <div className="jsb-workspace">{children}</div>}
      </section>
    </main>
  </div>;
}
