import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import type { EditorDirectoryV1, EditorEditionV1, MenuReadV1 } from '../../../packages/contracts/src/menu-access.ts';
import type { MenuPublishV1 } from '../../../packages/contracts/src/dining.ts';
import { type createOfficeApi } from './office-api.ts';
import {
  draftMenu, prepareMenu, type MenuDraft, type ItemDraft, type GroupDraft, type ChoiceDraft, type SectionDraft,
} from './menu-editor.ts';
import './menu-workspace.css';

type Props = {
  ar: boolean; api: NonNullable<ReturnType<typeof createOfficeApi>['dining']>;
  lock: (locked: boolean) => void; remember: (dirty: boolean) => void; recheck: () => void;
};
type Edition = EditorDirectoryV1 | EditorEditionV1;
type Notice = 'unchanged' | 'unavailable' | 'expired' | 'changed' | 'different' | 'conflict' | 'unknown'
  | 'denied' | 'signed_out' | 'step_up' | 'not_configured' | 'capacity' | 'invalid' | 'oversize' | 'missing';
type Status = ItemDraft['availability'];
type Locale = 'ar' | 'en';
const say = (ar: boolean) => (en: string, arabic: string) => ar ? arabic : en;
const action = 'ji-button ji-button--primary';
const secondary = 'ji-button ji-button--secondary';
const id = (prefix: string) => prefix + '-' + crypto.randomUUID();
const blank = () => ({ ar: '', en: '' });
const priceRow = () => ({ title: blank(), price: '', maxQuantity: 1, availability: 'listed' as const });
const newVenue = (currency: MenuDraft['currency']): MenuDraft => ({
  currency, venueId: id('r'), opens: '00:00', closes: '24:00', title: blank(), cuisine: blank(),
  description: blank(), categories: [], availability: 'hidden',
});
function stock(ar: boolean) {
  const t = say(ar);
  return {
    listed: t('Listed', 'ظاهر'), hidden: t('Hidden', 'مخفي'), paused: t('Paused', 'متوقف مؤقتًا'),
    out_of_stock: t('Out of stock', 'نفدت الكمية'),
  };
}
function describe(raw: MenuDraft, lang: Locale) {
  const ar = lang === 'ar', t = say(ar), statuses = stock(ar);
  const lines = new Map<string, string>();
  const text = (key: string, label: string, value: MenuDraft['title']) => {
    for (const l of ['ar', 'en'] as const) lines.set(key + '.' + l, label + ' · ' + value[l]);
  };
  text('restaurant', t('Restaurant', 'المطعم'), raw.title);
  text('cuisine', t('Cuisine', 'المطبخ'), raw.cuisine);
  text('description', t('Description', 'الوصف'), raw.description);
  lines.set('hours', raw.opens + ' – ' + raw.closes + ' · ' + raw.currency + ' · ' + statuses[raw.availability]);
  function sale(row: ItemDraft | ChoiceDraft, prefix: string, key: string) {
    const label = prefix + ' › ' + row.title[lang];
    text(key + '.title', prefix, row.title);
    lines.set(key, label + ' · ' + statuses[row.availability] + ' · ' + row.price + ' ' + raw.currency
      + ' · ' + t('Limit ', 'الحد ') + row.maxQuantity);
    return label;
  }
  for (const section of raw.categories) {
    text('category/' + section.categoryId, t('Category', 'القسم'), section.title);
    for (const row of section.items) {
      const key = section.categoryId + '/' + row.itemId;
      const name = sale(row, section.title[lang], key);
      text(key + '.description', name, row.description);
      text(key + '.dietary', name, row.dietary);
      for (const group of row.groups) {
        const k = key + '/' + group.groupId;
        text(k + '.title', name, group.title);
        const label = name + ' › ' + group.title[lang];
        lines.set(k, label + ' · ' + group.min + '–' + group.max + t(' per portion', ' لكل حصة'));
        group.choices.forEach(choice => sale(choice, label, k + '/' + choice.choiceId));
      }
    }
  }
  return lines;
}

function Changes({ draft, base, lang }: { draft: MenuDraft; base: MenuDraft | null; lang: Locale }) {
  const before = base && describe(base, lang);
  const after = describe(draft, lang);
  const rows = [...after].filter(([key, text]) => text !== before?.get(key));
  return <ol className="jme-diff">{rows.map(([key, text]) => <li key={key}>
    {before?.has(key) && <del><bdi>{before.get(key)}</bdi></del>}
    <strong><bdi>{text}</bdi></strong>
  </li>)}</ol>;
}

function replace<T>(rows: T[], index: number, changed: Partial<T>) {
  return rows.map((row, i) => index === i ? { ...row, ...changed } : row);
}
function numberOptions(start = 1) {
  return Array.from({ length: 21 - start }, (_, index) => <option key={index} value={index + start}>{index + start}</option>);
}
function LocalText({ heading, value, field, set, max = 80, ar }: {
  heading: string; value: MenuDraft['title']; field: string; set: (value: MenuDraft['title']) => void;
  max?: number; ar: boolean;
}) {
  const languages: Locale[] = ar ? ['ar', 'en'] : ['en', 'ar'];
  return <div className="jme-pair">{languages.map(language => {
    const common = {
      id: 'jme-' + field + '.' + language, dir: language === 'ar' ? 'rtl' : 'ltr', lang: language,
      value: value[language], 'aria-invalid': value[language].length > max,
      onChange: (e: { target: { value: string } }) => set({ ...value, [language]: e.target.value }),
    };
    return <label key={language}>
      <span>{heading} · <span lang={language}>{language === 'ar' ? 'بالعربية' : 'English'}</span></span>
      {max > 80 ? <textarea {...common} rows={2}/> : <input {...common}/>}
      {value[language].length > max && <span role="alert">{value[language].length} / {max}</span>}
    </label>;
  })}</div>;
}

function Prices({ row, path, change, currency, ar }: {
  row: ItemDraft | ChoiceDraft; path: string; currency: MenuDraft['currency']; ar: boolean;
  change: (next: Partial<ChoiceDraft> & Partial<ItemDraft>) => void;
}) {
  const t = say(ar), lang = ar ? 'ar' : 'en', statuses = stock(ar);
  const name = row.title[lang] || t('New entry', 'إضافة جديدة');
  const label = t('Price', 'السعر'), availability = t('Availability', 'التوفّر');
  return <div className="jme-rates">
    <label><span>{label} · {currency}</span>
      <input id={'jme-' + path + '.price'} dir="ltr" inputMode="decimal" aria-label={label + ': ' + name}
        value={row.price} onChange={e => change({ price: e.target.value })}/></label>
    <label>{t('Quantity limit', 'الحد الأقصى للكمية')}
      <select id={'jme-' + path + '.maxQuantity'} value={row.maxQuantity}
        onChange={e => change({ maxQuantity: Number(e.target.value) })}>{numberOptions()}</select></label>
    <label>{availability}
      <select id={'jme-' + path + '.availability'} aria-label={availability + ': ' + name} value={row.availability}
        onChange={e => change({ availability: e.target.value as Status })}>
        {Object.entries(statuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  </div>;
}

type FormProps = {
  draft: MenuDraft; lang: Locale; original: MenuDraft | null; field: string;
  set: (value: MenuDraft) => void; jump: (field: string) => void;
  selected?: string; choose: (id?: string) => void;
};
function Form({ draft, lang, original, field, set, jump, selected, choose }: FormProps) {
  const ar = lang === 'ar', t = say(ar), statuses = stock(ar);
  const [query, filter] = useState('');
  const patch = (changes: Partial<MenuDraft>) => set({ ...draft, ...changes });
  const sectionAt = (ci: number, changes: Partial<SectionDraft>) =>
    patch({ categories: replace(draft.categories, ci, changes) });
  const key = query.trim().toLocaleLowerCase().normalize('NFKC');
  const matches = (title: MenuDraft['title']) =>
    [title.ar, title.en].some(name => name.toLocaleLowerCase().normalize('NFKC').includes(key));
  const visible = (item: ItemDraft) => matches(item.title) || item.groups.some(group =>
    matches(group.title) || group.choices.some(choice => matches(choice.title)));
  const totalItems = draft.categories.reduce((n, c) => n + c.items.length, 0);
  const totalChoices = draft.categories.flatMap(c => c.items).flatMap(row => row.groups)
    .reduce((n, group) => n + group.choices.length, 0);
  const [displayVenue, expand] = useState(!original);
  const forceVenue = !!field && !field.startsWith('categories');
  const title = t('Name', 'الاسم');
  const plus = <Plus aria-hidden size={16}/>;
  return <>
    <button className={secondary} type="button" aria-expanded={displayVenue || forceVenue}
      onClick={() => expand(v => !v)}>{t('Restaurant details', 'بيانات المطعم')}</button>
    {(displayVenue || forceVenue) && <fieldset>
      <legend>{t('Restaurant details', 'بيانات المطعم')}</legend>
      <LocalText ar={ar} heading={title} field="title" value={draft.title} set={title => patch({ title })}/>
      <LocalText ar={ar} heading={t('Cuisine', 'المطبخ')} field="cuisine" value={draft.cuisine} set={cuisine => patch({ cuisine })}/>
      <LocalText ar={ar} heading={t('Description', 'الوصف')} max={360} field="description"
        value={draft.description} set={description => patch({ description })}/>
      <div className="jme-rates">
        <label>{t('Opens', 'الافتتاح')}<input id="jme-opens" value={draft.opens} dir="ltr"
          onChange={e => patch({ opens: e.target.value })}/></label>
        <label>{t('Closes', 'الإغلاق')}<input id="jme-closes" value={draft.closes} dir="ltr"
          onChange={e => patch({ closes: e.target.value })}/></label>
        <label>{t('Listing', 'عرض المطعم')}
          <select id="jme-availability" value={draft.availability}
            onChange={e => patch({ availability: e.target.value as MenuDraft['availability'] })}>
            {(['listed', 'paused', 'hidden'] as const).map(value => <option key={value} value={value}>{statuses[value]}</option>)}
          </select></label>
      </div>
      <p className="jme-note">{t('Hotel time. Use 24:00 for midnight closing. An earlier closing time means the next day.',
        'بتوقيت الفندق. أدخل 24:00 للإغلاق عند منتصف الليل. إذا سبق وقت الإغلاق وقت الافتتاح، فالإغلاق في اليوم التالي.')}</p>
    </fieldset>}
    <div className="jme-bar"><h3>{t('Categories and dishes', 'الأقسام والأصناف')}</h3>
      <span>{draft.categories.length}/16 · {totalItems}/128 · {totalChoices}/512</span></div>
    {totalItems > 0 && <label>{t('Find a dish or option', 'ابحث عن صنف أو إضافة')}
      <input type="search" value={query} onChange={e => filter(e.target.value)}/></label>}
    {key && !draft.categories.some(c => c.items.some(visible)) && <p role="status">{t('No match', 'لا توجد نتائج مطابقة')}</p>}
    {draft.categories.map((section, ci) => {
      const path = 'categories.' + ci;
      const originalCategory = original?.categories.find(c => c.categoryId === section.categoryId);
      const patchItem = (ii: number, changes: Partial<ItemDraft>) =>
        sectionAt(ci, { items: replace(section.items, ii, changes) });
      return <fieldset key={section.categoryId}>
        <legend>{section.title[lang] || t('New category', 'قسم جديد')}</legend>
        <LocalText ar={ar} heading={t('Category', 'القسم')} field={path + '.title'} value={section.title}
          set={title => sectionAt(ci, { title })}/>
        {section.items.map((row, ii) => {
          const at = path + '.items.' + ii;
          const update = (changes: Partial<ItemDraft>) => patchItem(ii, changes);
          const groupAt = (gi: number, changes: Partial<GroupDraft>) =>
            update({ groups: replace(row.groups, gi, changes) });
          const originalItem = originalCategory?.items.find(i => i.itemId === row.itemId);
          const opened = selected === row.itemId;
          if (key && !visible(row) && !opened) return null;
          const name = row.title[lang] || t('New dish', 'صنف جديد');
          return <div key={row.itemId} className="jme-item">
            <div className="jme-bar">
              <button type="button" className="jme-link" aria-expanded={opened}
                onClick={() => choose(opened ? undefined : row.itemId)}><bdi>{name}</bdi></button>
              <small>{statuses[row.availability]} · <bdi dir="ltr">{row.price} {draft.currency}</bdi></small>
            </div>
            {opened && <>
              <LocalText ar={ar} heading={t('Dish', 'الصنف')} field={at + '.title'} value={row.title}
                set={title => update({ title })}/>
              <LocalText ar={ar} heading={t('Description', 'الوصف')} max={360} field={at + '.description'}
                value={row.description} set={description => update({ description })}/>
              <LocalText ar={ar} heading={t('Dietary information', 'معلومات غذائية')} max={240} field={at + '.dietary'}
                value={row.dietary} set={dietary => update({ dietary })}/>
              <Prices row={row} path={at} currency={draft.currency} ar={ar} change={update}/>
              {row.groups.map((group, gi) => {
                const key = at + '.groups.' + gi;
                const old = originalItem?.groups.find(g => g.groupId === group.groupId);
                const edit = (next: Partial<GroupDraft>) => groupAt(gi, next);
                return <fieldset key={group.groupId}>
                  <legend>{group.title[lang] || t('New option group', 'مجموعة خيارات جديدة')}</legend>
                  <LocalText ar={ar} heading={t('Option group', 'مجموعة الخيارات')} field={key + '.title'}
                    value={group.title} set={title => edit({ title })}/>
                  <div className="jme-pair">
                    <label>{t('Minimum per portion', 'الحد الأدنى لكل حصة')}
                      <select id={'jme-' + key + '.min'} value={group.min}
                        onChange={e => edit({ min: Number(e.target.value) })}>{numberOptions(0)}</select></label>
                    <label>{t('Maximum per portion', 'الحد الأقصى لكل حصة')}
                      <select id={'jme-' + key + '.max'} value={group.max}
                        onChange={e => edit({ max: Number(e.target.value) })}>{numberOptions()}</select></label>
                  </div>
                  {group.choices.map((choice, oi) => {
                    const address = key + '.choices.' + oi;
                    const option = (next: Partial<ChoiceDraft>) => edit({ choices: replace(group.choices, oi, next) });
                    return <div key={choice.choiceId} className="jme-option">
                      <LocalText ar={ar} heading={t('Option', 'الخيار')} field={address + '.title'}
                        value={choice.title} set={title => option({ title })}/>
                      <Prices row={choice} path={address} currency={draft.currency} ar={ar} change={option}/>
                      {!old?.choices.some(c => c.choiceId === choice.choiceId) && <button type="button" className={secondary}
                        onClick={() => edit({ choices: group.choices.filter(c => c !== choice) })}>
                        {t('Remove new option', 'حذف الخيار الجديد')}</button>}
                    </div>;
                  })}
                  <div className="jme-actions">
                    <button type="button" className={secondary} disabled={group.choices.length >= 24 || totalChoices >= 512}
                      onClick={() => {
                        edit({ choices: [...group.choices, { ...priceRow(), choiceId: id('o') }] });
                        jump(key + '.choices.' + group.choices.length + '.title.' + lang);
                      }}>{plus}{t('Add option', 'إضافة خيار')}</button>
                    {!old && <button type="button" className={secondary}
                      onClick={() => update({ groups: row.groups.filter(g => g !== group) })}>
                      {t('Remove new group', 'حذف المجموعة الجديدة')}</button>}
                  </div>
                </fieldset>;
              })}
              <div className="jme-actions">
                <button type="button" className={secondary} disabled={row.groups.length >= 8 || totalChoices >= 512}
                  onClick={() => {
                    update({ groups: [...row.groups, { groupId: id('g'), title: blank(), min: 0, max: 1,
                      choices: [{ ...priceRow(), choiceId: id('o') }] }] });
                    jump(at + '.groups.' + row.groups.length + '.title.' + lang);
                  }}>{plus}{t('Add option group', 'إضافة مجموعة خيارات')}</button>
                {!originalItem && <button type="button" className={secondary} onClick={() => {
                  sectionAt(ci, { items: section.items.filter(i => i !== row) }); choose();
                }}>{t('Remove new dish', 'حذف الصنف الجديد')}</button>}
              </div>
            </>}
          </div>;
        })}
        <div className="jme-actions">
          <button className={secondary} type="button" disabled={totalItems >= 128} onClick={() => {
            const itemId = id('i');
            sectionAt(ci, { items: [...section.items, { ...priceRow(), itemId, groups: [], dietary: blank(), description: blank() }] });
            filter(''); choose(itemId); jump(path + '.items.' + section.items.length + '.title.' + lang);
          }}>{plus}{t('Add dish', 'إضافة صنف')}</button>
          {!originalCategory && <button type="button" className={secondary}
            onClick={() => patch({ categories: draft.categories.filter(c => c !== section) })}>
            {t('Remove new category', 'حذف القسم الجديد')}</button>}
        </div>
      </fieldset>;
    })}
    <button type="button" className={secondary} disabled={draft.categories.length >= 16} onClick={() => {
      patch({ categories: [...draft.categories, { categoryId: id('c'), title: blank(), items: [] }] });
      filter(''); jump('categories.' + draft.categories.length + '.title.' + lang);
    }}>{plus}{t('Add category', 'إضافة قسم')}</button>
  </>;
}

type Decision = {
  command: MenuPublishV1;
  kind: 'published' | 'unknown' | 'conflict' | 'match' | 'different' | 'unresolved';
};
type Activity = 'load' | 'renew' | 'publish' | 'reconcile';

function noticeText(kind: Notice, ar: boolean) {
  const t = say(ar);
  return {
    unchanged: t('No changes to publish. Prices match the current edition.', 'لا تغييرات للنشر. الأسعار مطابقة للنسخة الحالية.'),
    denied: t('You do not have access to hotel menus.', 'ليست لديك صلاحية إدارة قوائم المطاعم.'),
    step_up: t('Verify your staff session again before editing.', 'أعد التحقّق من جلسة الموظف قبل التعديل.'),
    signed_out: t('Your staff session ended.', 'انتهت جلسة الموظف.'),
    changed: t('Editing access changed. Reopen menus to continue.', 'تغيّرت صلاحية التحرير. افتح القوائم مجدّدًا.'),
    expired: t('Editing access expired. Reopen menus and check the current edition.',
      'انتهت مهلة التحرير. افتح القوائم مجدّدًا وتحقّق من النسخة الحالية.'),
    not_configured: t('Hotel information must be published first.', 'يجب نشر معلومات الفندق أولًا.'),
    oversize: t('Menu exceeds 128 KiB. Shorten descriptions or reduce the number of dishes.',
      'تجاوز حجم القائمة 128 كيلوبايت. اختصر الأوصاف أو قلّل عدد الأصناف.'),
    capacity: t('The hotel already has 24 restaurants, including hidden ones.',
      'لدى الفندق 24 مطعمًا، بما فيها المطاعم المخفية.'),
    invalid: t('Check both languages, prices, hours and option limits. Correct the indicated field.',
      'راجع اللغتين والأسعار والأوقات وحدود الخيارات. صحّح الحقل المحدّد.'),
    missing: t('The restaurant is not available.', 'هذا المطعم غير متاح.'),
    different: t('The restaurant changed. Open the current menu before making changes.',
      'تغيّرت بيانات المطعم. افتح القائمة الحالية قبل إجراء التعديلات.'),
    unavailable: t('We could not verify access. Reopen menus to check the current edition.',
      'تعذّر التحقّق من الصلاحية. افتح القوائم مجدّدًا لمراجعة النسخة الحالية.'),
    conflict: t('The menu was updated elsewhere.', 'عُدّلت القائمة من مكان آخر.'),
    unknown: t('We could not confirm publication. Check the current edition before making any further changes.',
      'لم نتأكد من نشر القائمة. تحقّق من النسخة الحالية قبل إجراء تغييرات أخرى.'),
  }[kind];
}

function reconcile(command: MenuPublishV1, reply: EditorEditionV1): Decision['kind'] {
  if (reply.revision <= command.expectedRevision) return 'unresolved';
  const draft = draftMenu(reply.menu);
  if (draft && reply.revision === command.expectedRevision + 1) {
    const current = prepareMenu(draft, command.expectedRevision, reply.currency);
    // Compare canonical commands, not DB object key order or selected display fields.
    if (current.kind === 'ready' && JSON.stringify(current.command) === JSON.stringify(command)) return 'match';
  }
  return 'different';
}

export function MenuWorkspace({ ar, api, lock, remember, recheck }: Props) {
  const lang = ar ? 'ar' : 'en', t = say(ar), statuses = stock(ar);
  const [source, setSource] = useState<Edition>();
  const [draft, setDraft] = useState<MenuDraft>();
  const [busy, setBusy] = useState<Activity>();
  const [notice, warn] = useState<Notice>();
  const [review, setReview] = useState(false);
  const [decision, decide] = useState<Decision>();
  const [near, setNear] = useState(false);
  const [selected, choose] = useState<string>();
  const [field, mark] = useState('');
  const [dirty, setDirty] = useState(false);
  const focus = useRef('');
  const pending = useRef<AbortController | undefined>(undefined);
  const budget = useRef<(() => number) | undefined>(undefined);
  const autoAfter = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const revision = source?.kind === 'edition' ? source.revision : 0;
  const original = source?.kind === 'edition' ? draftMenu(source.menu) : null;

  function jump(path: string) { focus.current = 'jme-' + path; }
  useLayoutEffect(() => {
    if (focus.current) {
      const target = document.getElementById(focus.current);
      focus.current = '';
      target?.focus();
    }
  });
  const cancel = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = []; budget.current = undefined;
    pending.current?.abort(); pending.current = undefined;
  }, []);
  const finish = useCallback(() => {
    pending.current = undefined; setBusy(undefined); lock(false);
  }, [lock]);
  const clearForm = useCallback(() => {
    setDraft(undefined); choose(undefined); mark(''); setReview(false);
    setDirty(false); remember(false); decide(undefined);
  }, [remember]);
  const seal = useCallback((reason: Notice) => {
    cancel(); finish(); clearForm(); setSource(undefined); setNear(false); warn(reason);
  }, [cancel, clearForm, finish]);

  const valid = useCallback(() => {
    if (!document.hidden && (budget.current?.() ?? 0) > 0) return true;
    seal('expired'); return false;
  }, [seal]);

  // A renewal is a new authenticated read, not a local clock extension. Both
  // the previous deadline and this request's elapsed time constrain its use.
  const load = useCallback(async (query: MenuReadV1, previous?: Edition, renew?: string, check?: Decision) => {
    if (pending.current || document.hidden || (previous && !valid())) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(check ? 'reconcile' : renew ? 'renew' : 'load');
    if (!renew) lock(true);
    const stamp = performance.now(), wall = Date.now();
    const next = await api.read(query, controller.signal);
    if (controller.signal.aborted || document.hidden || (previous && !valid())) return;
    if (next.kind !== 'venues' && next.kind !== 'edition') {
      if (check && next.kind === 'missing' && check.command.expectedRevision === 0) {
        seal('unknown'); return;
      }
      seal(next.kind); return;
    }
    if (previous && (previous.editorContext !== next.editorContext || previous.currency !== next.currency
      || previous.timeZone !== next.timeZone)) { seal('changed'); return; }
    if (renew && previous?.kind === 'edition'
      && (next.kind !== 'edition' || previous.revision !== next.revision || previous.menu.venueId !== next.menu.venueId)) {
      seal('different'); return;
    }
    if (renew && previous?.kind === 'venues' && (next.kind !== 'venues' || next.venues.length >= 24
      || next.venues.some(v => v.venueId === renew))) { seal('different'); return; }

    const remaining = () => next.expiresAt - next.serverNow - Math.max(performance.now() - stamp, Date.now() - wall);
    const rest = remaining();
    if (rest <= 0) { seal('expired'); return; }
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => seal('expired'), Math.ceil(rest))];
    budget.current = remaining;
    autoAfter.current = stamp + 12_000;
    setNear(rest <= 10_000);
    if (rest > 10_000) timers.current.push(setTimeout(() => setNear(true), rest - 10_000));
    finish();
    if (check && next.kind === 'edition') {
      clearForm(); setSource(next); decide({ command: check.command, kind: reconcile(check.command, next) });
      jump('status'); return;
    }
    setSource(next);
    if (renew) return; // Never overwrite in-progress fields or change focus on a background check.
    clearForm(); warn(undefined);
    if (next.kind === 'edition') {
      const editable = draftMenu(next.menu);
      if (!editable) { seal('unavailable'); return; }
      setDraft(editable);
    }
    jump('heading');
  }, [api, clearForm, finish, lock, seal, valid]);

  useLayoutEffect(() => {
    const lost = () => seal('unavailable');
    window.addEventListener('offline', lost);
    void load({ kind: 'list' });
    return () => { cancel(); window.removeEventListener('offline', lost); };
  }, [cancel, load, seal]);

  function set(value: MenuDraft) {
    if (!valid() || decision || pending.current && busy !== 'renew') return;
    setDraft(value); setDirty(true); remember(true); mark(''); warn(undefined);
    if (near && performance.now() >= autoAfter.current) checkAccess();
  }
  function startNew(table: EditorDirectoryV1) {
    if (!valid() || table.venues.length >= 24) return;
    set(newVenue(table.currency)); jump('title.' + lang);
  }
  function checkAccess() {
    if (!source || !draft || decision) return;
    void load(source.kind === 'edition' ? { kind: 'read', venueId: draft.venueId } : { kind: 'list' }, source, draft.venueId);
  }
  function revise() {
    if (!source || !draft || !valid()) return;
    const next = prepareMenu(draft, revision, source.currency);
    if (next.kind === 'invalid') {
      mark(next.field); warn('invalid');
      const parts = next.field.split('.');
      if (parts[2] === 'items') choose(draft.categories[Number(parts[1])]?.items[Number(parts[3])]?.itemId);
      jump(next.field); return;
    }
    if (next.kind === 'oversize') { warn('oversize'); jump('warning'); return; }
    if (original && original.currency === source.currency) {
      // Numeric inputs can use either script. Compare the canonical command
      // so a reverted edit or decimal spelling alone cannot create a new edition.
      const before = prepareMenu(original, revision, source.currency);
      if (before.kind === 'ready' && JSON.stringify(before.command) === JSON.stringify(next.command)) {
        setDirty(false); remember(false); warn('unchanged'); jump('warning'); return;
      }
    }
    warn(undefined); mark(''); setReview(true); jump('review');
  }
  function reprice() {
    if (!draft || !source) return;
    const next = structuredClone(draft);
    next.currency = source.currency;
    for (const category of next.categories) for (const item of category.items) {
      item.price = '';
      for (const group of item.groups) for (const choice of group.choices) choice.price = '';
    }
    set(next);
  }
  async function publish(command: MenuPublishV1) {
    if (!source || !review || decision || pending.current || !valid()) return;
    const request = new AbortController();
    pending.current = request; setBusy('publish'); lock(true);
    const result = await api.publish(command, source.editorContext, request.signal);
    if (request.signal.aborted || !valid()) return;
    finish();
    if (result.kind === 'invalid' || result.kind === 'oversize') { warn(result.kind); setReview(false); jump('warning'); return; }
    if (result.kind === 'published' || result.kind === 'unknown' || result.kind === 'unavailable' || result.kind === 'conflict') {
      clearForm();
      decide({ kind: result.kind === 'unavailable' ? 'unknown' : result.kind, command });
      jump('status'); return;
    }
    seal(result.kind === 'changed_context' ? 'changed' : result.kind);
  }

  function directory() {
    if (dirty && !window.confirm(t('Discard unsaved menu changes?', 'هل تريد تجاهل تعديلات القائمة؟'))) return;
    if (pending.current) return;
    clearForm(); setSource(undefined); warn(undefined);
    cancel(); void load({ kind: 'list' });
  }
  const checked = draft && source && review ? prepareMenu(draft, revision, source.currency) : null;
  const authenticated = notice === 'signed_out' || notice === 'step_up';
  return <section className="jme" aria-labelledby="jme-heading">
    <div className="jme-bar">
      <h2 id="jme-heading" tabIndex={-1}><BookOpen aria-hidden size={21}/>{t('Manage menus', 'إدارة قوائم الطعام')}</h2>
      {source && <small><bdi dir="ltr">{source.timeZone} · {source.currency}</bdi></small>}
    </div>
    {notice && <p id="jme-warning" tabIndex={-1} role="alert">{noticeText(notice, ar)}</p>}
    {busy && <p role="status">{busy === 'publish' ? t('Publishing…', 'جارٍ النشر…')
      : t('Checking access…', 'نتحقّق من الصلاحية…')}</p>}
    {!source && !busy && <button type="button" className={secondary} onClick={authenticated ? recheck : directory}>
      {authenticated ? t('Check session', 'التحقّق من الجلسة') : t('Open menus again', 'إعادة فتح القوائم')}</button>}
    {source && decision && <>
      <p role="status" id="jme-status" tabIndex={-1} className="jme-note">
        {decision.kind === 'published' ? t('Version ' + (decision.command.expectedRevision + 1) + ' published. Check the current menu.',
          'نُشرت النسخة ' + (decision.command.expectedRevision + 1) + '. تحقّق من القائمة الحالية.')
          : decision.kind === 'match' ? t('Current menu matches your changes. This does not identify who published it.',
            'القائمة الحالية مطابقة لتعديلاتك. هذا لا يحدّد من نشرها.')
          : decision.kind === 'unresolved' ? t('The current menu has not changed yet. The original update may still be pending.',
            'لم تتغيّر القائمة بعد. قد يكون التحديث السابق قيد المعالجة.')
          : noticeText(decision.kind, ar)}
      </p>
      {decision.kind !== 'match' && decision.kind !== 'different' && <button type="button" disabled={!!busy} className={action}
        onClick={() => void load({ kind: 'read', venueId: decision.command.menu.venueId }, source, undefined, decision)}>
        {t('Check current edition', 'التحقّق من النسخة الحالية')}</button>}
    </>}
    {source?.kind === 'venues' && !draft && !decision && <>
      <p>{t('Choose a restaurant to update its menu. Listing a restaurant does not guarantee service.',
        'اختر مطعمًا لتعديل قائمته. ظهور المطعم لا يعني أن الخدمة متاحة الآن.')}</p>
      <ul>{source.venues.map(row => <li key={row.venueId}>
        <div className="jme-bar">
          <button type="button" className="jme-link" disabled={!!busy}
            onClick={() => void load({ kind: 'read', venueId: row.venueId }, source)}><bdi>{row.title[lang]}</bdi></button>
          <span>{statuses[row.availability]} · {t('Version ', 'النسخة ')}{row.revision}</span>
        </div>
        <p><bdi>{row.cuisine[lang]}</bdi> · <bdi>{row.currency}</bdi></p>
        <p className="jme-note"><bdi>{row.description[lang]}</bdi></p>
      </li>)}</ul>
      {!source.venues.length && <p role="status">{t('No restaurants yet.', 'لم تُضَف مطاعم بعد.')}</p>}
      {source.venues.length < 24 ? <button type="button" disabled={!!busy} className={action} onClick={() => startNew(source)}>
        <Plus aria-hidden size={18}/>{t('Add restaurant', 'إضافة مطعم')}</button> : <p>{noticeText('capacity', ar)}</p>}
    </>}
    {draft && source && <>
      <div className="jme-intro">
        <h3><bdi>{draft.title[lang] || t('New restaurant', 'مطعم جديد')}</bdi> · {t('Version ', 'النسخة ')}{revision}</h3>
        <p>{t('Leaving the tab or losing access discards unsaved changes. Access is checked during editing.',
          'عند مغادرة التبويب أو انتهاء الصلاحية تُفقَد التعديلات غير المنشورة. نتحقّق من الصلاحية أثناء التحرير.')}</p>
      </div>
      {source.currency !== draft.currency ? <>
        <p role="alert">{t('The menu uses ', 'عملة القائمة ')}<bdi>{draft.currency}</bdi>.
          {' '}{t('Repricing clears every price, including hidden dishes and free options. Enter them again. No conversion is automatic.',
            'ستُمسح كل الأسعار، حتى أسعار الأصناف المخفية والإضافات المجانية. أدخلها مجدّدًا، فلا تحويل تلقائيًا للعملة.')}</p>
        <button type="button" disabled={!!busy} className={action} onClick={reprice}>
          {t('Reprice in ', 'إعادة التسعير بعملة ')}{source.currency}</button>
      </> : checked?.kind === 'ready' ? <>
        <h3 tabIndex={-1} id="jme-review">{t('Review changes', 'مراجعة التغييرات')}</h3>
        <p>{t('Whole menu', 'القائمة الكاملة')} · <bdi dir="ltr">{checked.bytes} / 131072 B</bdi></p>
        {checked.shortages.length > 0 && <p className="jme-note">{t('Required options are unavailable for these dishes: ',
          'الخيارات المطلوبة غير متاحة لهذه الأصناف: ')}
          {draft.categories.flatMap(c => c.items).filter(i => checked.shortages.includes(i.itemId)).map(row =>
            <bdi key={row.itemId}>{row.title[lang]} </bdi>)}</p>}
        <Changes draft={draftMenu(checked.command.menu) ?? draft} base={original} lang={lang}/>
        <div className="jme-actions">
          <button type="button" className={secondary} disabled={!!busy}
            onClick={() => { setReview(false); jump('heading'); }}>{t('Back to editing', 'العودة للتحرير')}</button>
          <button type="button" className={action} disabled={!!busy} onClick={() => void publish(checked.command)}>
            {t('Publish menu', 'نشر القائمة')}</button>
        </div>
      </> : <>
        <Form draft={draft} lang={lang} original={original} selected={selected} choose={choose} field={field} set={set} jump={jump}/>
      </>}
      <div className="jme-tools">
        {near && <p role="status">{t('Editing time is nearly up. Check access now.', 'أوشكت مهلة التحرير على الانتهاء. تحقّق من الصلاحية الآن.')}</p>}
        <button type="button" className={secondary} disabled={!!busy} onClick={checkAccess}>
          {t('Check editing access', 'تحقّق من صلاحية التحرير')}</button>
        {!checked && source.currency === draft.currency &&
          <button type="button" className={action} disabled={!!busy || !dirty} onClick={revise}>
            {t('Review changes', 'مراجعة التغييرات')}</button>}
      </div>
    </>}
    {source && (draft || decision) && <button className={secondary} disabled={!!busy}
      type="button" onClick={directory}>{t('All restaurants', 'كل المطاعم')}</button>}
  </section>;
}
