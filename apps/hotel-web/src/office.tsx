import { useLayoutEffect, useState } from 'react';
import type { PropertyViewV1 } from '../../../packages/contracts/src/property.ts';
import { SessionBoundary } from '../../../packages/ui/src/session-boundary.tsx';
import type { createOfficeApi } from './office-api.ts';
import { PropertyEditor } from './property-editor.tsx';
import './office.css';

type Api = ReturnType<typeof createOfficeApi>;

export function HotelOffice({ transport, request }: Api) {
  const [locale, setLocale] = useState<'en' | 'ar'>(() => navigator.language.startsWith('ar') ? 'ar' : 'en');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const [visit, setVisit] = useState(0);
  const ar = locale === 'ar';
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
    document.title = ar ? 'إعدادات الفندق | جِوار' : 'Hotel settings | JIWAR';
  }, [ar, locale, theme]);

  return <SessionBoundary key={visit} audience="staff" transport={transport} locale={locale} theme={theme}
    onLocaleChange={setLocale} onThemeChange={setTheme}
    signedOut={<p>{ar ? 'للدخول مجدّدًا، استخدم وسيلة الدخول المعتمدة في فندقك.'
      : 'Use your hotel’s approved sign-in method to return.'}</p>}>
    <Settings request={request} ar={ar} recheck={() => setVisit(v => v + 1)}/>
  </SessionBoundary>;
}

// All property state lives below the boundary. Remounting always starts with a fresh, scoped read.
function Settings({ request, ar, recheck }: Pick<Api, 'request'> & { ar: boolean; recheck: () => void }) {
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
