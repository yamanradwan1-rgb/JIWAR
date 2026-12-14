import { useLayoutEffect, useState } from 'react';
import type { PropertyViewV1 } from '../../../packages/contracts/src/property.ts';
import { SessionBoundary } from '../../../packages/ui/src/session-boundary.tsx';
import type { createOfficeApi } from './office-api.ts';
import { PropertyEditor } from './property-editor.tsx';
import './office.css';
import { Reception } from './reception.tsx';

type Api = ReturnType<typeof createOfficeApi>;

export function HotelOffice({ transport, request, reception, roomCode, handover }: Api) {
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
    <Workspace request={request} reception={reception} roomCode={roomCode} handover={handover} ar={ar} recheck={() => setVisit(v => v + 1)}/>
  </SessionBoundary>;
}

function Workspace({ request, reception, roomCode, handover, ar, recheck }:
  Pick<Api, 'request' | 'reception' | 'roomCode' | 'handover'> & {
  ar: boolean; recheck: () => void;
}) {
  const [desk, open] = useState(false);
  const [locked, lock] = useState(false);
  const [draft, remember] = useState(false);
  const t = (en: string, arabic: string) => ar ? arabic : en;
  function select(value: boolean) {
    if (value === desk || locked) return;
    if (draft && !window.confirm(t('Discard unsaved settings and open reception?',
      'هل تريد تجاهل التغييرات غير المحفوظة وفتح الاستقبال؟'))) return;
    remember(false);
    open(value);
  }
  useLayoutEffect(() => {
    document.title = desk ? (ar ? 'الاستقبال | جِوار' : 'Reception | JIWAR')
      : (ar ? 'إعدادات الفندق | جِوار' : 'Hotel settings | JIWAR');
    return () => { document.title = ar ? 'مساحة الموظفين | جِوار' : 'Staff workspace | JIWAR'; };
  }, [desk, ar]);
  return <>
    <nav className="jr-tabs" aria-label={t('Hotel workspace', 'أدوات الفندق')}>
      <button type="button" className={'ji-tab' + (desk ? '' : ' ji-tab--active')}
        aria-pressed={!desk} disabled={locked} onClick={() => select(false)}>{t('Hotel settings', 'إعدادات الفندق')}</button>
      <button type="button" className={'ji-tab' + (desk ? ' ji-tab--active' : '')}
        aria-pressed={desk} onClick={() => select(true)}>{t('Reception', 'الاستقبال')}</button>
    </nav>
    {desk ? <Reception ar={ar} send={reception} roomCode={roomCode} handover={handover} recheck={recheck} lockNavigation={lock}/>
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
