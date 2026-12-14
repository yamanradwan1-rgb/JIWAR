import { MenuWorkspace } from './menu-workspace.tsx';
import { FollowUp } from './follow-up.tsx';
import { ServiceQueue } from './service-queue.tsx';
import { useLayoutEffect, useState } from 'react';
import type { PropertyViewV1 } from '../../../packages/contracts/src/property.ts';
import { SessionBoundary } from '../../../packages/ui/src/session-boundary.tsx';
import type { createOfficeApi } from './office-api.ts';
import { PropertyEditor } from './property-editor.tsx';
import './office.css';
import { Reception } from './reception.tsx';

type Api = ReturnType<typeof createOfficeApi>;

export function HotelOffice({ transport, request, reception, roomCode, handover, work, followUp, dining }: Api) {
  const [locale, setLocale] = useState<'en' | 'ar'>(() => navigator.language.startsWith('ar') ? 'ar' : 'en');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const [visit, setVisit] = useState(0);
  const ar = locale === 'ar';
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
  }, [ar, locale, theme]);

  return <SessionBoundary key={visit} audience="staff" transport={transport} locale={locale} theme={theme}
    onLocaleChange={setLocale} onThemeChange={setTheme}
    signedOut={<p>{ar ? 'للدخول مجدّدًا، استخدم وسيلة الدخول المعتمدة في فندقك.'
      : 'Use your hotel’s approved sign-in method to return.'}</p>}>
    <Workspace request={request} reception={reception} roomCode={roomCode} handover={handover} work={work} followUp={followUp} dining={dining}
      ar={ar} recheck={() => setVisit(v => v + 1)}/>
  </SessionBoundary>;
}

function Workspace({ request, reception, roomCode, handover, work, followUp, dining, ar, recheck }:
  Pick<Api, 'request' | 'reception' | 'roomCode' | 'handover' | 'work' | 'followUp' | 'dining'> & {
  ar: boolean; recheck: () => void;
}) {
  type Tab = 'settings' | 'desk' | 'queue' | 'followUp' | 'dining';
  const tabs: Tab[] = ['settings', 'desk', 'queue'];
  if (followUp) tabs.push('followUp');
  if (dining) tabs.push('dining');
  const [tab, open] = useState<Tab>('settings');
  const [locked, lock] = useState(false);
  const [draft, remember] = useState(false);
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const labels = {
    dining: t('Manage menus', 'إدارة قوائم الطعام'),
    settings: t('Hotel settings', 'إعدادات الفندق'), desk: t('Reception', 'الاستقبال'),
    queue: t('Service queue', 'طلبات الخدمات'), followUp: t('Service follow-up', 'متابعة الخدمات'),
  };
  const heading = labels[tab];
  function select(value: Tab) {
    if (value === tab || locked) return;
    if (draft && !window.confirm(tab === 'dining' ? t('Discard unsaved menu changes?', 'هل تريد تجاهل تعديلات القائمة؟')
      : t('Discard unsaved hotel settings?', 'هل تريد تجاهل التغييرات غير المحفوظة لإعدادات الفندق؟'))) return;
    remember(false);
    open(value);
  }
  useLayoutEffect(() => {
    document.title = heading + (ar ? ' | جِوار' : ' | JIWAR');
    return () => { document.title = ar ? 'مساحة الموظفين | جِوار' : 'Staff workspace | JIWAR'; };
  }, [heading, ar]);
  return <>
    <nav className="jr-tabs" aria-label={t('Hotel workspace', 'أدوات الفندق')}>
      {tabs.map(key => <button type="button" key={key}
        className={'ji-tab' + (tab === key ? ' ji-tab--active' : '')}
        aria-pressed={tab === key} disabled={locked && tab !== key} onClick={() => select(key)}>{labels[key]}</button>)}
    </nav>
    {tab === 'dining' && dining
      ? <MenuWorkspace ar={ar} api={dining} recheck={recheck} lock={lock} remember={remember}/>
      : tab === 'followUp' && followUp ? <FollowUp ar={ar} send={followUp} recheck={recheck} lockNavigation={lock}/>
      : tab === 'queue' ? <ServiceQueue ar={ar} work={work} recheck={recheck} lockNavigation={lock}/>
      : tab === 'desk' ? <Reception ar={ar} send={reception} roomCode={roomCode} handover={handover} recheck={recheck} lockNavigation={lock}/>
        : <div onChangeCapture={() => remember(true)}>
        <Settings request={request} ar={ar} recheck={recheck} onReload={() => remember(false)}/>
      </div>}
  </>;
}

// All property state lives below the boundary. Remounting always starts with a fresh, scoped read.
function Settings({ request, ar, recheck, onReload }: Pick<Api, 'request'> & { ar: boolean; recheck: () => void; onReload: () => void }) {
  const [version, setVersion] = useState(0);
  const [view, setView] = useState<PropertyViewV1>();
  const [ack, setAck] = useState<number>();
  const t = (en: string, arabic: string) => ar ? arabic : en;
  useLayoutEffect(() => {
    let current = true;
    void request({ kind: 'read' }).then(result => {
      if (!current) return;
      if (result.kind !== 'unavailable') setAck(undefined);
      setView(result);
    });
    return () => { current = false; };
  }, [request, version]);

  function reload(savedRevision?: number) {
    onReload();
    if (savedRevision !== undefined) setAck(savedRevision);
    setView(undefined);
    setVersion(n => n + 1);
  }

  if (!view) return <p role="status">{t('Loading hotel settings…', 'جارٍ تحميل إعدادات الفندق…')}</p>;
  if (view.kind === 'configured' || view.kind === 'empty') {
    const saved = view.kind === 'configured' ? view : null;
    return <PropertyEditor ar={ar} request={request} reload={reload} onLostAccess={setView}
      revision={saved?.revision ?? 0} effective={saved?.effectiveRevision ?? null} profile={saved?.profile}/>;
  }
  const auth = view.kind === 'signed_out' || view.kind === 'step_up' || view.kind === 'denied';
  const message = view.kind === 'denied'
    ? t('You do not have permission to edit this hotel.', 'ليست لديك صلاحية تعديل إعدادات هذا الفندق.')
    : auth ? t('Check your staff session before continuing.', 'تحقّق من جلسة الموظف قبل المتابعة.')
      : t('Could not load hotel settings. Check your connection and try again.', 'تعذّر تحميل الإعدادات. تحقّق من اتصالك وحاول مجدّدًا.');
  return <div className="jo-notice">
    <p role="alert">{!auth && ack !== undefined && t('Version ' + ack + ' was saved. ',
      'حُفظت النسخة ' + ack.toLocaleString('ar-EG', { useGrouping: false }) + '. ')}{message}</p>
    <button className="ji-button ji-button--primary" type="button" onClick={auth ? recheck : () => reload()}>
      {auth ? t('Check session', 'التحقّق من الجلسة') : t('Reload settings', 'إعادة تحميل الإعدادات')}
    </button>
  </div>;
}
