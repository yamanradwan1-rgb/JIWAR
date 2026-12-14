import { useServiceRefresh } from '../../../packages/ui/src/service-refresh.ts';
import { useLayoutEffect, useRef, useState } from 'react';
import { Check, ClipboardList, RefreshCw, Search } from 'lucide-react';
import type { AssigneeQueryV1, QueueQueryV1, QueueItemV1, StaffTaskV1 } from '../../../packages/contracts/src/service-activity.ts';
import type { ServiceRequestStatusV1 as Status } from '../../../packages/contracts/src/service-request.ts';
import type { createOfficeApi } from './office-api.ts';
import {
  acknowledge, availableActions, prepareChange, readCandidates, readHistory, readQueue, requestReference,
  type Action, type Decision, type HistoryAnchor, type HistoryView, type Queue, type Roster, type Task,
} from './queue-api.ts';
import './service-queue.css';

type Props = {
  ar: boolean; work: ReturnType<typeof createOfficeApi>['work']; recheck: () => void;
  lockNavigation: (value: boolean) => void;
};
type Review = { kind: 'review'; row: Task; action: Action; allowed: Queue['operations']; roster?: Roster; scan?: AssigneeQueryV1 };
type Held = { command: StaffTaskV1; previous: Status };
type Notice = 'changed' | 'replayed' | 'stale' | 'conflict' | 'invalid_transition' | 'review_required' | 'check';
type Screen =
  | { kind: 'checking' | 'sending' | 'denied' | 'invalid' | 'unavailable' | 'signed_out' | 'step_up' }
  | { kind: 'list'; page: Queue; query: QueueQueryV1; notice?: Notice }
  | (HistoryView & { until: number; epoch: number })
  | Review | ({ kind: 'unknown' } & Held);
const button = 'ji-button ji-button--secondary';
const apply = 'ji-button ji-button--primary';

function labels(ar: boolean) {
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const states = {
    new: t('Received', 'استُلم الطلب'), accepted: t('Accepted', 'قُبل الطلب'),
    in_progress: t('In progress', 'قيد التنفيذ'), completed: t('Completed', 'اكتمل التنفيذ'),
  };
  const actions = {
    assign: t('Assign', 'إسناد'), accept: t('Accept request', 'قبول الطلب'),
    start: t('Start work', 'بدء التنفيذ'), complete: t('Complete request', 'إنهاء الطلب'),
  };
  const confirmation = {
    assign: t('Confirm assignment', 'تأكيد الإسناد'), accept: t('Confirm acceptance', 'تأكيد القبول'),
    start: t('Confirm start', 'تأكيد البدء'), complete: t('Confirm completion', 'تأكيد الإنهاء'),
  };
  const reasons = {
    coverage: t('Shift coverage', 'تغطية المناوبة'), rotation: t('Rotation', 'التناوب'),
    leave: t('Leave', 'إجازة'), correction: t('Correction', 'تصحيح'),
  };
  const messages: Record<Notice, string> = {
    changed: t('Action recorded. Current request below.', 'سُجّل الإجراء. راجع الحالة الحالية أدناه.'),
    replayed: t('Original action confirmed, not repeated.', 'تأكّد الإجراء الأصلي دون تكراره.'),
    stale: t('Another update arrived first. Review the latest version.', 'سبقك تعديل آخر. راجع النسخة الأحدث.'),
    conflict: t('Action conflict. Check the current assignment.', 'تعارض في الإجراء. راجع الإسناد الحالي.'),
    invalid_transition: t('Action not permitted at this stage.', 'الإجراء غير متاح في هذه المرحلة.'),
    review_required: t('Ask your supervisor to review this request.', 'اطلب مراجعة هذا الطلب من المشرف.'),
    check: t('Current record only. This does not confirm who made a change.', 'هذا هو السجلّ الحالي فقط. لا يثبت هوية من أجرى التغيير.'),
  };
  const date = new Intl.DateTimeFormat(ar ? 'ar-JO' : 'en-GB', {
    timeZone: 'UTC', hour12: false, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  return { t, states, actions, confirmation, reasons, messages, date };
}

function short(id: string) { return id.slice(0, 6) + '…' + id.slice(-6); }

function Summary({ item, ar, nameId }: { item: QueueItemV1; ar: boolean; nameId?: string }) {
  const { t, states, date } = labels(ar);
  const lang = ar ? 'ar-JO' : 'en-GB';
  const task = item.kind === 'task' ? item : null;
  return <>
    <div className="jq-line">
      <h3 id={nameId}>{task ? <>
        <bdi>{task.title[ar ? 'ar' : 'en']}</bdi> × {task.quantity.toLocaleString(lang)}
        {' · '}{t('Room', 'الغرفة')} <bdi dir="ltr">{task.room}</bdi>
      </> : t('Supervisor review required', 'مراجعة المشرف مطلوبة')}</h3>
      <strong data-queue-status aria-live="polite">{states[item.status]}</strong>
    </div>
    <p className="jq-meta">{t('Request reference', 'مرجع الطلب')}: <bdi dir="ltr" data-queue-reference>{item.reference}</bdi></p>
    <p className="jq-meta">{t('Version', 'النسخة')} {item.version.toLocaleString(lang)} · {date.format(item.createdAt)} <bdi dir="ltr">UTC</bdi></p>
    {task && <>
      {task.note && <p className="jq-note"><bdi dir="auto">{task.note}</bdi></p>}
      <p>{!task.assignedTo ? t('Unassigned', 'لم يُسند بعد') : <>
        {task.assignedToMe ? t('Assigned to you', 'مُسند إليك') :
          <>{t('Assigned to staff reference', 'مُسند إلى مرجع الموظف')} <bdi dir="ltr">{short(task.assignedTo)}</bdi></>}
        {!task.assignmentCurrent && task.status !== 'completed' && t(' · Review assignment', ' · راجع الإسناد')}
      </>}</p>
    </>}
  </>;
}

function Confirm({ review, ar, send, cancel, more }: {
  review: Review; ar: boolean; send: (input: Decision) => void; cancel: () => void;
  more: (after?: string) => void;
}) {
  const { t, actions, confirmation, reasons } = labels(ar);
  const { row, action, roster } = review;
  const [id, select] = useState('');
  const [reason, setReason] = useState<Decision['reason']>();
  const [delivered, mark] = useState(false);
  const candidates = roster?.items.filter(candidate => candidate.targetId !== row.assignedTo) ?? [];
  const target = candidates.find(candidate => candidate.targetId === id);
  const ready = action === 'complete' ? delivered
    : action !== 'assign' || (!!target && (!row.assignedTo || !!reason));
  return <div className="jq-review">
    <h2>{actions[action]}</h2>
    <Summary ar={ar} item={row}/>
    {action === 'assign' && roster && <>
      <p>{t('Match the staff reference with your duty roster. Assignment does not accept a request.',
        'طابِق مرجع الموظّف مع جدول المناوبة. إسناد الطلب لا يعني قبوله.')}</p>
      {candidates.length ? <label>{t('Staff reference', 'مرجع الموظف')}
        <select value={id} onChange={e => select(e.target.value)}>
          <option value="">{t('Choose a reference', 'اختر مرجعًا')}</option>
          {candidates.map(({ targetId }) => <option key={targetId} dir="ltr" value={targetId}>
            {candidates.some(c => c.targetId !== targetId && short(c.targetId) === short(targetId))
              ? targetId : short(targetId)}
          </option>)}
        </select></label> : <p role="status">{t('No eligible replacement on this page.', 'لا يوجد موظف مؤهّل في هذه الصفحة.')}</p>}
      <div className="jq-actions">
        <button className={button} type="button" onClick={() => more()}>{t('Refresh choices', 'تحديث الخيارات')}</button>
        {roster.more && <button className={button} type="button" onClick={() => more(roster.items.at(-1)?.targetId)}>
          {t('Next choices', 'خيارات أخرى')}</button>}
      </div>
      {row.assignedTo && <label>{t('Reason for reassignment', 'سبب إعادة الإسناد')}
        <select value={reason ?? ''} onChange={e => setReason((Object.keys(reasons) as (keyof typeof reasons)[])
          .find(key => key === e.target.value))}>
          <option value="">{t('Choose a reason', 'اختر السبب')}</option>
          {Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
    </>}
    {action === 'complete' && <label className="jq-check">
      <input type="checkbox" checked={delivered} onChange={e => mark(e.target.checked)}/>
      {t('I confirmed delivery', 'تأكّدت من التسليم')}</label>}
    <div className="jq-actions">
      <button type="button" className={apply} disabled={!ready} onClick={() => send({ target, reason, delivered })}>
        <Check aria-hidden size={16}/>{confirmation[action]}</button>
      <button type="button" className={button} onClick={cancel}>{t('Cancel', 'إلغاء')}</button>
    </div>
  </div>;
}

function History({ ar, view, reload, back }: {
  ar: boolean; view: HistoryView; reload: () => void; back: () => void;
}) {
  const { t, states, date } = labels(ar);
  const lang = ar ? 'ar-JO' : 'en-GB';
  const clock = new Intl.DateTimeFormat(lang, { timeZone: 'UTC', hour12: false,
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const actions = {
    submitted: t('Request submitted', 'إرسال الطلب'), assign: t('Assigned', 'إسناد الطلب'),
    accept: t('Request accepted', 'قبول الطلب'), start: t('Work started', 'بدء التنفيذ'),
    complete: t('Delivery confirmed', 'تأكيد التسليم'),
  };
  const departments = {
    housekeeping: t('Housekeeping', 'التدبير الفندقي'), reception: t('Reception', 'الاستقبال'),
    maintenance: t('Maintenance', 'الصيانة'), 'food-beverage': t('Food and beverage', 'الأغذية والمشروبات'),
  };
  return <>
    <p className="jq-meta">{t('Request reference', 'مرجع الطلب')}: <bdi dir="ltr">{view.reference}</bdi></p>
    <div className="jq-line">
      <p className="jq-meta">{t('Last checked', 'آخر تحقّق')}: {date.format(view.asOf)} <bdi dir="ltr">UTC</bdi></p>
      <div className="jq-actions">
        <button type="button" className={button} onClick={reload}>
          <RefreshCw size={16} aria-hidden/>{t('Refresh history', 'تحديث السجل')}</button>
        <button type="button" className={button} onClick={back}>{t('Back to request', 'العودة إلى الطلب')}</button>
      </div>
    </div>
    <p role="status">{t('Current status', 'الحالة الحالية')}: {states[view.status]} · {t('Version', 'النسخة')} {view.version.toLocaleString(lang)}</p>
    {view.history.earlier && <p className="jq-feed">{t('Showing the latest 64 steps only. Earlier steps are not shown.',
      'نعرض آخر ٦٤ إجراءً فقط. لا تظهر الإجراءات الأقدم هنا.')}</p>}
    <ol data-staff-history className="jq-history" aria-label={t('Request steps', 'خطوات الطلب')}>
      {view.history.steps.map(entry => <li key={entry.version} aria-current={entry.version === view.version ? 'step' : undefined}>
        <div className="jq-line">
          <h3>{actions[entry.action]}</h3>
          <strong>{states[entry.status]}</strong>
        </div>
        <p>{entry.actor === 'staff' ? t('Staff', 'الموظف') : t('Guest', 'النزيل')} · {departments[entry.department]}</p>
        <p className="jq-meta">
          <span>{t('Version', 'النسخة')} {entry.version.toLocaleString(lang)}</span>
          <span><time dateTime={new Date(entry.at).toISOString()}>{clock.format(entry.at)}</time> <bdi dir="ltr">UTC</bdi></span>
        </p>
      </li>)}
    </ol>
  </>;
}

function List({ ar, screen, load, review, history }: {
  ar: boolean; screen: Extract<Screen, { kind: 'list' }>;
  history: (anchor: HistoryAnchor) => void;
  load: (query: QueueQueryV1) => void; review: (next: Review) => void;
}) {
  const { page, query, notice } = screen;
  const { t, states, actions, messages, date } = labels(ar);
  const [reference, setReference] = useState(query.reference ?? '');
  const [invalid, markInvalid] = useState(false);
  const [filter, setFilter] = useState<Status | undefined>(query.status);
  const last = page.items.at(-1);
  return <>
    {notice && <p role="status" className="jq-feed">{messages[notice]}</p>}
    <div className="jq-line">
      <p className="jq-meta">{t('Last checked', 'آخر تحقّق')}: {date.format(page.asOf)} <bdi dir="ltr">UTC</bdi></p>
      <button type="button" className={button} onClick={() => load({})}>
        <RefreshCw size={16} aria-hidden/>{t('Refresh queue', 'تحديث قائمة الطلبات')}</button>
    </div>
    <div className="jq-filters">
      <form onSubmit={e => {
        e.preventDefault();
        const id = requestReference(reference);
        if (id) load({ reference: id });
        else markInvalid(true);
      }}>
        <label>{t('Request reference', 'مرجع الطلب')}
          <input dir="ltr" value={reference} autoComplete="off" spellCheck={false} aria-invalid={invalid}
            onChange={e => { setReference(e.target.value); markInvalid(false); }}/>
        </label>
        <button className={button} type="submit"><Search aria-hidden size={16}/>{t('Find request', 'البحث عن الطلب')}</button>
      </form>
      <form onSubmit={e => { e.preventDefault(); load(filter ? { status: filter } : {}); }}>
        <label>{t('Status', 'الحالة')}
          <select value={filter ?? ''} onChange={e => setFilter((Object.keys(states) as Status[])
            .find(key => key === e.target.value))}>
            <option value="">{t('All active', 'كل الطلبات النشطة')}</option>
            {Object.entries(states).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <button className={button} type="submit">{t('Show requests', 'عرض الطلبات')}</button>
      </form>
    </div>
    {invalid && <p role="alert">{t('Enter the full request reference.', 'أدخل مرجع الطلب كاملًا.')}</p>}
    {page.items.length === 0
      ? <p role="status">{t('No matching requests for your current duties.', 'لا توجد طلبات مطابقة ضمن مهامك الحالية.')}</p>
      : <ul>{page.items.map((item, index) => <li key={item.reference} data-queue-item>
        <Summary item={item} ar={ar} nameId={`jq-entry-${index}`}/>
        {item.kind === 'task' && <div className="jq-actions">
          {availableActions(item, page.operations).map(action => <button key={action} className={apply}
            type="button" onClick={() => review({ kind: 'review', action, row: item, allowed: page.operations })}>
            {actions[action]}</button>)}
          <button type="button" className={button} aria-describedby={`jq-entry-${index}`} onClick={() => history({
            reference: item.reference, createdAt: item.createdAt, version: item.version, status: item.status, asOf: page.asOf,
          })}>{t('View history', 'عرض السجل')}</button>
        </div>}
      </li>)}</ul>}
    {last && page.more && <button type="button" className={button} onClick={() => load({
      ...query, before: { reference: last.reference, createdAt: last.createdAt },
    })}>{t('Older requests', 'طلبات أقدم')}</button>}
  </>;
}

function readFailure(kind: string) {
  if (kind === 'signed_out' || kind === 'step_up') return 'signed_out';
  return kind === 'denied' ? 'denied' : 'unavailable';
}

export function ServiceQueue({ work, ar, lockNavigation, recheck }: Props) {
  const { t } = labels(ar);
  const [view, show] = useState<Screen>({ kind: 'checking' });
  const active = useRef(false);
  const pending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const scope = view.kind === 'list' ? view.query : view.kind === 'review' ? view.row
    : view.kind === 'history' ? view.reference : null;
  const { masked, paused } = useServiceRefresh(work.notices, scope, heading, async (signal, reset) => {
    if (view.kind === 'history') {
      if (reset) {
        const page = readQueue(await work.queue({}, signal), {});
        if (page.kind === 'queue') return () => show({ kind: 'list', page, query: {}, notice: 'check' });
        return readFailure(page.kind);
      }
      const next = await timeline(view, signal);
      if (next.kind !== 'history') return readFailure(next.kind);
      return () => show(next);
    }
    if (view.kind !== 'list' && view.kind !== 'review') return 'unavailable';
    const query = reset ? {} : view.kind === 'list' ? view.query : { reference: view.row.reference };
    const page = readQueue(await work.queue(query, signal), query);
    if (page.kind !== 'queue') return readFailure(page.kind);
    if (reset) return () => show({ kind: 'list', page, query, notice: 'check' });
    if (view.kind === 'list') {
      if (page.asOf < view.page.asOf || page.items.some(item => {
        const old = view.page.items.find(row => row.reference === item.reference);
        return old && (item.version < old.version || (item.version === old.version && item.status !== old.status));
      })) return 'unavailable';
      return () => show({ ...view, page });
    }
    const row = page.items[0];
    if (!row || row.kind !== 'task' || row.version !== view.row.version
      || !availableActions(row, page.operations).includes(view.action)) {
      return () => show({ kind: 'list', page, query, notice: 'stale' });
    }
    if (view.roster) {
      const candidates = readCandidates(await work.assignees(view.scan ?? {}, signal), view.scan ?? {});
      if (candidates.kind !== 'assignees') return candidates.kind === 'denied' ? 'denied' : 'unavailable';
      const previous = view.roster.items;
      if (previous.length !== candidates.items.length || candidates.items.some((candidate, i) =>
        candidate.targetId !== previous[i].targetId || candidate.targetRevision !== previous[i].targetRevision)) {
        return () => show({ kind: 'list', page, query, notice: 'stale' });
      }
    }
    return () => { /* Existing confirmation concerns this exact current record. */ };
  }, why => {
    if (why === 'signed_out') recheck();
    else show({ kind: why });
  });
  // The network hint may be false on a working hotel LAN. Only a fresh,
  // authorized read can open history. An offline event closes it and also
  // invalidates responses that were in flight, even after reconnection.
  const lossEpoch = useRef(0);
  useLayoutEffect(() => {
    if (work.notices) return;
    const lost = () => {
      lossEpoch.current++;
      show(screen => screen.kind === 'history' ? { kind: 'unavailable' } : screen);
    };
    window.addEventListener('offline', lost);
    return () => window.removeEventListener('offline', lost);
  }, [work.notices]);
  useLayoutEffect(() => {
    if (work.notices || view.kind !== 'history') return;
    const discard = () => show({ kind: 'unavailable' });
    const left = view.until - performance.now();
    if (left <= 0 || view.epoch !== lossEpoch.current) { discard(); return; }
    const timer = window.setTimeout(discard, left);
    return () => clearTimeout(timer);
  }, [work.notices, view]);
  const locked = view.kind === 'sending' || view.kind === 'unknown';
  useLayoutEffect(() => {
    active.current = true;
    let current = true;
    void work.queue({}).then(raw => {
      if (!current) return;
      const page = readQueue(raw, {});
      show(page.kind === 'queue' ? { kind: 'list', page, query: {} } : page);
    });
    return () => { current = false; active.current = false; };
  }, [work]);
  useLayoutEffect(() => {
    lockNavigation(locked);
    if (view.kind !== 'checking' && view.kind !== 'sending') heading.current?.focus();
  }, [locked, lockNavigation, view.kind]);

  async function perform(job: () => Promise<Screen>, held?: Held) {
    if (!active.current || pending.current || document.hidden) return;
    pending.current = true;
    show({ kind: held ? 'sending' : 'checking' });
    try {
      const next = await job();
      if (active.current) show(next);
    } catch {
      if (active.current) show(held ? { kind: 'unknown', ...held } : { kind: 'unavailable' });
    } finally { pending.current = false; }
  }

  async function queue(query: QueueQueryV1, notice?: Notice, minimumVersion?: number): Promise<Screen> {
    const page = readQueue(await work.queue(query), query);
    if (page.kind !== 'queue') return page;
    if (minimumVersion && (!page.items[0] || page.items[0].version < minimumVersion)) return { kind: 'unavailable' };
    return { kind: 'list', page, query, notice };
  }
  async function timeline(anchor: HistoryAnchor, signal?: AbortSignal) {
    const epoch = lossEpoch.current;
    const until = performance.now() + 30_000;
    const data = await work.queue({ reference: anchor.reference, includeHistory: true }, signal);
    const result = readHistory(data, anchor);
    if (result.kind !== 'history') return result;
    if (!work.notices && epoch !== lossEpoch.current) return { kind: 'unavailable' } as const;
    return { ...result, until, epoch };
  }
  const openHistory = (anchor: HistoryAnchor) => void perform(() => timeline(anchor));
  const load = (query: QueueQueryV1) => void perform(() => queue(query));
  function review(next: Review, afterId?: string) {
    if (next.action !== 'assign') { show(next); return; }
    const query = afterId ? { afterId } : {};
    void perform(async () => {
      const roster = readCandidates(await work.assignees(query), query);
      return roster.kind === 'assignees' ? { ...next, roster, scan: query } : roster;
    });
  }

  function submit(held: Held) {
    const { command, previous } = held;
    void perform(async () => {
      const result = acknowledge(await work.task(command), command, previous);
      if (!active.current) return { kind: 'unavailable' };
      if (result.kind === 'unknown') return { kind: 'unknown', ...held };
      // A replay confirms that command only. Reconcile against a fresh scoped
      // projection rather than painting an old receipt as today's queue.
      const query = { reference: command.reference };
      if (result.kind === 'changed' || result.kind === 'replayed' || result.kind === 'stale') {
        return queue(query, result.kind, result.version);
      }
      if (result.kind === 'invalid_transition' || result.kind === 'conflict' || result.kind === 'review_required') {
        return queue(query, result.kind);
      }
      return { kind: result.kind };
    }, held);
  }

  const denied = view.kind === 'denied';
  const expired = view.kind === 'signed_out' || view.kind === 'step_up';
  if (masked) return <p role="status">{t('Checking assignments…', 'نتحقّق من المهام…')}</p>;
  return <div className="jq" role="region" aria-labelledby="jq-title" aria-busy={view.kind === 'checking' || view.kind === 'sending'}>
    <h2 tabIndex={-1} ref={heading} id="jq-title"><ClipboardList size={22} aria-hidden/>
      {view.kind === 'history' ? t('Request history', 'سجل الطلب') : t('Service queue', 'طلبات الخدمات')}</h2>
    {paused && <>
      <p role="status">{t('Live updates paused. Refresh to check the latest status.',
        'التحديث المباشر متوقّف مؤقتًا. حدّث الحالة يدويًا.')}</p>
      {view.kind === 'review' && <button type="button" className={button} onClick={() => load({ reference: view.row.reference })}>
        {t('Refresh request', 'تحديث الطلب')}</button>}
    </>}
    {view.kind === 'checking' && <p role="status">{t('Checking assignments…', 'نتحقّق من المهام…')}</p>}
    {view.kind === 'sending' && <p role="status">{t('Recording your action…', 'نسجّل الإجراء…')}</p>}
    {view.kind === 'list' && <List ar={ar} screen={view} load={load} review={review} history={openHistory}/>}
    {view.kind === 'history' && <History ar={ar} view={view} reload={() => openHistory(view)}
      back={() => load({ reference: view.reference })}/>}
    {view.kind === 'review' && <Confirm ar={ar} review={view} more={after => review(view, after)}
      cancel={() => load({ reference: view.row.reference })} send={decision => {
        const command = prepareChange(view.row, view.allowed, view.action, decision);
        if (command) submit({ command, previous: view.row.status });
        else show({ kind: 'invalid' });
      }}/>}
    {view.kind === 'unknown' && <>
      <p role="alert">{t('No confirmation. Check the request or retry this exact action. Do not repeat the physical delivery.',
        'لم يصل التأكيد. تحقّق من الطلب أو أعد إرسال الإجراء نفسه. لا تكرّر التسليم الفعلي.')}</p>
      <div className="jq-actions">
        <button type="button" className={apply} onClick={() => submit(view)}>
          {t('Retry same action', 'إعادة إرسال الإجراء نفسه')}</button>
        <button type="button" className={button} onClick={() => void perform(() => queue({ reference: view.command.reference }, 'check'))}>
          {t('Check request', 'التحقّق من الطلب')}</button>
      </div>
    </>}
    {(denied || expired || view.kind === 'invalid' || view.kind === 'unavailable') && <>
      <p role="alert">{denied ? t('This action or queue is outside your current duties.', 'هذا الإجراء أو قائمة الطلبات خارج مهامك الحالية.')
        : expired ? t('Verify your staff session.', 'تحقّق من جلسة الموظّف.')
          : t('Could not verify this request. Refresh the queue before acting.', 'تعذّر التحقّق من الطلب. حدّث القائمة قبل اتخاذ إجراء.')}</p>
      <button type="button" className={button} onClick={expired ? recheck : () => load({})}>
        {expired ? t('Check session', 'التحقّق من الجلسة') : t('Refresh queue', 'تحديث قائمة الطلبات')}</button>
    </>}
  </div>;
}
