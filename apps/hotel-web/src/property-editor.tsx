import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Clock3, Languages, RefreshCw, Save } from 'lucide-react';
import type { PropertyChangeV1, PropertyProfileV1, PropertyViewV1 } from '../../../packages/contracts/src/property.ts';
import { minutes, normalizeDigits, officeTime, validLabel, type createOfficeApi } from './office-api.ts';

type Props = {
  ar: boolean;
  request: ReturnType<typeof createOfficeApi>['request'];
  reload: (savedRevision?: number) => void;
  onLostAccess: (state: PropertyViewV1) => void;
  revision: number;
  effective: number | null;
  profile: PropertyProfileV1 | undefined;
};

function initial(profile: PropertyProfileV1 | undefined) {
  if (profile) return { ...profile, opens: officeTime(profile.opens), closes: officeTime(profile.closes) };
  const blank: PropertyProfileV1 = {
    title: { en: '', ar: '' }, help: { en: '', ar: '' }, policy: { en: '', ar: '' },
    defaultLocale: 'ar', currency: 'JOD', color: '#102A36', extension: '', opens: 0, closes: 1440,
  };
  return { ...blank, opens: '', closes: '' };
}

export function PropertyEditor({ ar, request, reload, onLostAccess, revision, effective, profile }: Props) {
  const [draft, setDraft] = useState(() => initial(profile));
  const [attempt, setAttempt] = useState(0);
  const [restore, setRestore] = useState('');
  const [review, setReview] = useState<'idle' | 'error' | 'confirm'>('idle');
  const [notice, setNotice] = useState<'editing' | 'saving' | 'invalid' | 'conflict' | 'unknown'>('editing');
  const [conflictVersion, setConflictVersion] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const reconcile = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const current = useRef(true);
  const writing = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial(profile));
  const locked = notice === 'unknown' || notice === 'conflict';
  const busy = notice === 'saving';
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const n = (value: number) => value.toLocaleString(ar ? 'ar-EG' : 'en', { useGrouping: false });
  const opens = minutes(draft.opens);
  const closes = minutes(draft.closes);
  const validOpen = opens !== null && opens < 1440;
  const validClose = closes !== null && closes > 0 && closes !== opens;
  const fromRevision = Number(restore);
  const fields = [
    ['title', t('Hotel name', 'اسم الفندق'), 80],
    ['help', t('Help contact', 'جهة التواصل'), 100],
    ['policy', t('Guest policy', 'سياسة الفندق'), 600],
  ] as const;
  const languages = ['en', 'ar'] as const;
  const valid = validOpen && validClose && /^\d{1,8}$/.test(draft.extension) &&
    fields.every(([key, , max]) => languages.every(lang => validLabel(draft[key][lang], max)));

  useLayoutEffect(() => {
    current.current = true;
    return () => { current.current = false; };
  }, []);
  useLayoutEffect(() => {
    if (attempt) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempt]);
  useLayoutEffect(() => {
    if (locked) reconcile.current?.focus();
    if (review === 'confirm') cancel.current?.focus();
  }, [locked, review]);

  async function save(command: PropertyChangeV1) {
    if (writing.current || locked) return;
    writing.current = true;
    setNotice('saving');
    const answer = await request(command);
    if (!current.current) return;
    writing.current = false;
    setReview('idle');
    if (answer.kind === 'published') return reload(answer.revision);
    if (answer.kind === 'conflict') setConflictVersion(answer.revision);
    if (answer.kind === 'denied' || answer.kind === 'step_up' || answer.kind === 'signed_out') return onLostAccess(answer);
    setNotice(answer.kind === 'conflict' || answer.kind === 'invalid' ? answer.kind : 'unknown');
  }

  function publish(event: FormEvent) {
    event.preventDefault();
    if (review === 'confirm' || busy || locked || (profile && !dirty)) return;
    if (!valid || opens === null || closes === null) return setAttempt(x => x + 1);
    void save({ kind: 'publish', expectedRevision: revision, profile: { ...draft, opens, closes } });
  }

  const waiting = busy || review === 'confirm';
  const readOnly = waiting || locked;
  return <section className="jo" aria-busy={busy} aria-labelledby="jo-title">
    <div className="jo-head">
      <div>
        <h2 id="jo-title">{t('Hotel settings', 'إعدادات الفندق')}</h2>
        <div className="jo-state" role="status">
          {locked ? <span>{revision ? t('Local copy based on version ', 'نسخة محلية مبنية على الإصدار ') + n(revision)
            : t('Local draft', 'مسودة محلية')}</span> : <>
            <span>{revision ? t('Saved version ', 'النسخة المحفوظة ') + n(revision) : t('No saved settings yet', 'لم تُحفظ إعدادات بعد')}</span>
            {effective !== null && <span>{t('Applied version ', 'النسخة المطبّقة ') + n(effective)}</span>}
            {revision > 0 && effective !== revision && <strong>{t('Pending update', 'بانتظار تطبيق التحديث')}</strong>}
          </>}
        </div>
      </div>
      {!locked && <button type="button" className="ji-button ji-button--secondary" onClick={() => reload()}
        disabled={readOnly || dirty}><RefreshCw size={16} aria-hidden/>{t('Reload settings', 'إعادة تحميل الإعدادات')}</button>}
    </div>
    {locked && <div className="jo-notice" role="alert" tabIndex={-1} ref={reconcile}>
      <p>{notice === 'unknown'
        ? t('We could not confirm this change. Reload before editing again. This replaces the local copy.',
          'تعذّر تأكيد التغيير. أعد التحميل قبل المتابعة لاستبدال النسخة المحلية بالمحفوظة.')
        : t('Another staff member made changes. Version ' + n(conflictVersion) + ' is now saved. Copy any edits you want to keep before reloading.',
          'حفظ موظف آخر النسخة ' + n(conflictVersion) + '. انسخ التعديلات التي تريد الاحتفاظ بها قبل إعادة التحميل.')}</p>
      <button type="button" className="ji-button ji-button--primary" onClick={() => reload()}>{notice === 'unknown'
        ? t('Reload to check', 'إعادة التحميل للتحقّق') : t('Discard edits and reload', 'تجاهل التعديلات وإعادة التحميل')}</button>
    </div>}
    <form ref={form} onSubmit={publish} autoComplete="off" noValidate>
      <div className="jo-columns">
        <fieldset disabled={waiting}>
          <legend><Languages size={18} aria-hidden/>{t('Guest-facing details', 'معلومات تظهر للنزلاء')}</legend>
          <p>{t('Write each message as a single paragraph in both languages.', 'اكتب كلّ نص في فقرة واحدة باللغتين.')}</p>
          <div className="jo-pairs">
            {fields.map(([key, label, max]) => languages.map(lang => {
              const id = key + '.' + lang;
              const value = draft[key][lang];
              const bad = !!attempt && !validLabel(value, max);
              const props = {
                id, name: id, value, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', required: true, readOnly: locked,
                'aria-invalid': bad, 'aria-describedby': bad ? id + '-error' : undefined,
                onChange: (event: { target: { value: string } }) =>
                  setDraft({ ...draft, [key]: { ...draft[key], [lang]: event.target.value } }),
              };
              return <div className="ji-field" key={id}>
                <label htmlFor={id}>{label} · {lang === 'en' ? t('English', 'الإنجليزية') : t('Arabic', 'العربية')}</label>
                {key === 'policy' ? <textarea rows={4} {...props}/> : <input {...props}/>}
                {bad && <span id={id + '-error'} className="ji-field-error">{t(
                  'Required. One paragraph, up to ' + n(max) + ' characters, without < or >.',
                  'مطلوب. فقرة واحدة لا تتجاوز ' + n(max) + ' حرفًا، دون العلامتين < أو >.')}</span>}
              </div>;
            }))}
          </div>
        </fieldset>
        <fieldset disabled={waiting}>
          <legend><Clock3 size={18} aria-hidden/>{t('Hotel preferences', 'تفضيلات الفندق')}</legend>
          <div className="jo-pairs">
            <label className="ji-field">{t('Guest language', 'لغة النزيل الافتراضية')}
              <select disabled={locked} name="defaultLocale" value={draft.defaultLocale} onChange={e =>
                setDraft({ ...draft, defaultLocale: e.target.value === 'ar' ? 'ar' : 'en' })}>
                <option value="ar">العربية</option><option value="en">English</option>
              </select>
            </label>
            <label className="ji-field">{t('Currency', 'العملة')}
              <select disabled={locked} name="currency" dir="ltr" value={draft.currency} onChange={e =>
                setDraft({ ...draft, currency: e.target.value as PropertyProfileV1['currency'] })}>
                {['JOD', 'USD', 'AED'].map(code => <option key={code}>{code}</option>)}
              </select>
            </label>
            <label className="ji-field">{t('Brand colour', 'لون الهوية')}
              <input disabled={locked} name="color" type="color" value={draft.color} onChange={e => setDraft({ ...draft, color: e.target.value })}/>
              <span className="ji-field-hint" dir="ltr">{draft.color.toUpperCase()}</span>
            </label>
            <label className="ji-field">{t('Extension', 'الرقم الداخلي')}
              <input dir="ltr" name="extension" inputMode="numeric" readOnly={locked} value={draft.extension} required
                onChange={e => setDraft({ ...draft, extension: normalizeDigits(e.target.value) })}
                aria-invalid={!!attempt && !/^\d{1,8}$/.test(draft.extension)} aria-describedby="jo-ext"/>
              <span id="jo-ext" className="ji-field-hint">{t('1–8 digits', 'من ١ إلى ٨ أرقام')}</span>
            </label>
            {(['opens', 'closes'] as const).map(key => <label className="ji-field" key={key}>
              {key === 'opens' ? t('Opens', 'وقت الفتح') : t('Closes', 'وقت الإغلاق')}
              <input dir="ltr" name={key} readOnly={locked} value={draft[key]} placeholder={key === 'opens' ? '08:00' : '22:00'} required
                onChange={e => setDraft({ ...draft, [key]: normalizeDigits(e.target.value) })}
                aria-invalid={!!attempt && !(key === 'opens' ? validOpen : validClose)} aria-describedby="jo-hours"/>
            </label>)}
          </div>
          <p id="jo-hours">{t('Use hotel time (HH:MM). To close at midnight, enter 24:00. Opening and closing must differ.',
            'استخدم توقيت الفندق بصيغة ٢٤ ساعة. للإغلاق عند منتصف الليل اكتب 24:00. يجب أن يختلف وقتا الفتح والإغلاق.')}</p>
        </fieldset>
      </div>
      {notice === 'invalid' && <p role="alert" className="ji-field-error">
        {t('These changes were not accepted. Review your settings.', 'لم تُقبل التعديلات. راجع الإعدادات.')}</p>}
      {attempt > 0 && !valid && <p role="alert" className="ji-field-error">
        {t('Check the highlighted fields before publishing.', 'راجع الحقول المحدّدة قبل النشر.')}</p>}
      {dirty && !locked && !busy && <p className="jo-hint">
        {t('Unsaved changes are cleared when you leave or hide this tab.',
          'تُحذف التعديلات غير المحفوظة عند مغادرة هذه الصفحة أو إخفائها.')}</p>}
      <div className="jo-actions">
        <button type="submit" className="ji-button ji-button--primary" disabled={readOnly || (!!profile && !dirty)}>
          <Save size={17} aria-hidden/>{busy ? t('Saving…', 'جارٍ الحفظ…') : t('Publish settings', 'نشر الإعدادات')}
        </button>
        {dirty && !locked && <button type="button" className="ji-button ji-button--secondary" disabled={busy}
          onClick={() => { setDraft(initial(profile)); setAttempt(0); setNotice('editing'); }}>
          {t('Discard edits', 'تجاهل التعديلات')}
        </button>}
      </div>
    </form>
    {revision > 1 && !locked && !dirty && <section className="jo-history">
      <h3>{t('Restore a saved version', 'استعادة نسخة محفوظة')}</h3>
      {review === 'confirm' ? <>
        <p role="status">{t('Republish version ' + n(fromRevision) + ' as version ' + n(revision + 1) + '? Earlier versions stay in history.',
          'هل تريد إعادة نشر النسخة ' + n(fromRevision) + ' كنسخة جديدة برقم ' + n(revision + 1) + '؟ تبقى النسخ السابقة في السجل.')}</p>
        <div className="jo-actions">
          <button type="button" className="ji-button ji-button--primary" disabled={busy}
            onClick={() => void save({ kind: 'restore', expectedRevision: revision, fromRevision })}>
            {t('Confirm restore', 'تأكيد الاستعادة')}</button>
          <button ref={cancel} type="button" className="ji-button ji-button--secondary" disabled={busy}
            onClick={() => setReview('idle')}>{t('Cancel', 'إلغاء')}</button>
        </div>
      </> : <div className="jo-actions">
        <label className="ji-field">{t('Version number', 'رقم النسخة')} ({n(1)}{revision > 2 && '–' + n(revision - 1)})
          <input name="restore" dir="ltr" inputMode="numeric" value={restore} aria-invalid={review === 'error'}
            onChange={e => { setRestore(normalizeDigits(e.target.value)); setReview('idle'); }}/>
        </label>
        <button type="button" className="ji-button ji-button--secondary"
          onClick={() => setReview(/^\d+$/.test(restore) && fromRevision >= 1 && fromRevision < revision ? 'confirm' : 'error')}>
          {t('Review restore', 'مراجعة الاستعادة')}</button>
        {review === 'error' && <span className="ji-field-error" role="alert">{t('Enter an earlier version number.', 'أدخل رقم نسخة سابقة.')}</span>}
      </div>}
    </section>}
  </section>;
}
