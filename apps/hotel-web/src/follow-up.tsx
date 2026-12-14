import { useLayoutEffect, useRef, useState } from 'react';
import { Bell, RefreshCw } from 'lucide-react';
import type { FollowUpQueryV1, FollowUpResultV1 } from '../../../packages/contracts/src/follow-up.ts';
import { readFollowUp } from './follow-up-api.ts';
import './follow-up.css';

type Attempt = Exclude<FollowUpQueryV1, { kind: 'list' }>;
type Page = Extract<FollowUpResultV1, { kind: 'alerts' }>;
type Outcome = Exclude<FollowUpResultV1['kind'], 'unknown' | 'alerts'>;
type Lease = { until: number; epoch: number };
type View =
  | { kind: 'checking'; query: FollowUpQueryV1; lease?: Lease }
  | (Page & { lease: Lease })
  | { kind: 'unknown'; check: Attempt }
  | { kind: Outcome };
type Props = {
  ar: boolean;
  send: (query: FollowUpQueryV1, signal: AbortSignal) => Promise<unknown>;
  recheck: () => void;
  lockNavigation: (locked: boolean) => void;
};

const list = { kind: 'checking', query: { kind: 'list' } } as const;
const secondary = 'ji-button ji-button--secondary';

function uncertain(query: FollowUpQueryV1): View {
  return query.kind === 'list' ? { kind: 'unavailable' } : {
    kind: 'unknown', check: { kind: 'receipt', alertId: query.alertId, operationId: query.operationId },
  };
}

// The panel is mounted inside the existing staff session. It has no queue
// cursor, derives no permission from that session and never sends a task.
export function FollowUp({ ar, send, recheck, lockNavigation }: Props) {
  const [view, show] = useState<View>(list);
  const losses = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = view.kind === 'checking';
  const writing = busy && view.query.kind !== 'list';
  useLayoutEffect(() => { lockNavigation(writing); }, [writing, lockNavigation]);
  useLayoutEffect(() => { if (busy) heading.current?.focus(); }, [busy]);

  useLayoutEffect(() => {
    if (view.kind !== 'checking' && view.kind !== 'alerts') return;
    const epoch = losses.current;
    const controller = new AbortController();
    const { signal } = controller;
    const settle = (next: View) => {
      if (signal.aborted || document.hidden) return;
      show(current => current === view ? next : current);
    };
    const lost = () => {
      // An offline event may arrive after parsing but before paint, or
      // between an intentional click and dispatch. Seal both boundaries.
      losses.current++;
      controller.abort();
      show(current => current.kind === 'alerts' ? { kind: 'unavailable' }
        : current === view && view.kind === 'checking' ? uncertain(view.query) : current);
    };
    window.addEventListener('offline', lost, { signal });
    const start = performance.now();
    let timer: number | undefined;
    if (view.kind === 'alerts') {
      const left = view.lease.until - start;
      if (left <= 0 || epoch !== view.lease.epoch) lost();
      else timer = window.setTimeout(lost, left);
    } else {
      const { query } = view;
      if (view.lease && (start >= view.lease.until || epoch !== view.lease.epoch)) {
        settle({ kind: 'stale' });
      } else {
        void send(query, signal).then(raw => {
          const reply = readFollowUp(raw, query);
          if (reply.kind === 'alerts') {
            const until = start + (reply.validUntil - reply.asOf);
            settle(performance.now() < until ? { ...reply, lease: { until, epoch } } : { kind: 'stale' });
          } else if (reply.kind === 'unknown') settle(uncertain(query));
          else settle({ kind: reply.kind });
        }).catch(() => settle(uncertain(query)));
      }
    }
    return () => { clearTimeout(timer); controller.abort(); };
  }, [send, view]);

  const t = (en: string, arabic: string) => ar ? arabic : en;
  const date = new Intl.DateTimeFormat(ar ? 'ar-JO' : 'en-GB', {
    timeZone: 'UTC', hour12: false, year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const stamp = (ms: number) => <><time dateTime={new Date(ms).toISOString()}>{date.format(ms)}</time> <bdi dir="ltr">UTC</bdi></>;
  const departments = {
    housekeeping: t('Housekeeping', 'التدبير الفندقي'), reception: t('Reception', 'الاستقبال'),
    maintenance: t('Maintenance', 'الصيانة'), 'food-beverage': t('Food and beverage', 'الأغذية والمشروبات'),
  };
  const reasons = {
    acceptance_due: t('Acceptance overdue', 'تأخّر قبول الطلب'),
    follow_up_due: t('Follow-up overdue', 'تأخّرت متابعة الطلب'),
    intervention: t('Intervention due', 'حان وقت التدخّل'),
  };
  const auth = view.kind === 'signed_out' || view.kind === 'step_up';
  const refresh = <button type="button" className={secondary} onClick={() => show(list)}>
    <RefreshCw aria-hidden size={16}/>{t('Refresh alerts', 'تحديث التنبيهات')}</button>;
  function acknowledge(alertId: string) {
    if (view.kind !== 'alerts' || document.hidden) return;
    if (performance.now() >= view.lease.until || losses.current !== view.lease.epoch || !crypto.randomUUID) { show({ kind: 'stale' }); return; }
    const query = { kind: 'acknowledge', alertId, operationId: crypto.randomUUID() } as const;
    show(current => current === view ? { kind: 'checking', query, lease: view.lease } : current);
  }

  return <section className="jfu" aria-labelledby="jfu-title" aria-busy={busy}>
    <div className="jfu-head">
      <div>
        <p className="jfu-meta">{t('Test configuration · Manual updates', 'إعداد تجريبي · تحديث يدوي')}</p>
        <h2 id="jfu-title" tabIndex={-1} ref={heading}><Bell size={20} aria-hidden/>
          {t('Service follow-up', 'متابعة الخدمات')}</h2>
      </div>
      {view.kind === 'alerts' && refresh}
    </div>
    {busy && <p role="status">{view.query.kind === 'acknowledge'
      ? t('Recording acknowledgment…', 'نسجّل الاطّلاع…')
      : view.query.kind === 'receipt' ? t('Checking acknowledgment…', 'نتحقّق من تسجيل الاطّلاع…')
        : t('Checking alerts…', 'نتحقّق من التنبيهات…')}</p>}
    {view.kind === 'alerts' && <>
      <p className="jfu-meta">{t('Last checked', 'آخر تحقّق')}: {stamp(view.asOf)}</p>
      {!view.items.length ? <p role="status">{t('No alerts need review.', 'لا توجد تنبيهات بانتظار المراجعة.')}</p> : <>
        <p className="jfu-guide" id="jfu-effect">{t('Acknowledging only records that you saw the alert. It does not complete the request.',
          'تأكيد الاطّلاع يُسجّل أنك شاهدت التنبيه فقط، ولا يُنهي الطلب.')}</p>
        {view.more && <p role="status">{t('Showing the earliest 20 alerts. More are waiting for review.',
          'نعرض أقدم ٢٠ تنبيهًا. ما زالت هناك تنبيهات أخرى بانتظار المراجعة.')}</p>}
        <ol aria-label={t('Outstanding alerts', 'التنبيهات المعلّقة')}>
          {view.items.map((row, i) => <li key={row.alertId}>
            <div id={'jfu-row-' + i}>
              <p className="jfu-meta">{departments[row.department]}</p>
              <h3>{reasons[row.reason]}</h3>
              <p>{t('Due', 'الموعد')}: {stamp(row.dueAt)}</p>
              <p className="jfu-meta">{t('Request reference', 'مرجع الطلب')}: <bdi dir="ltr">{row.reference}</bdi></p>
            </div>
            <button type="button" className={secondary} aria-describedby={'jfu-row-' + i + ' jfu-effect'}
              onClick={() => acknowledge(row.alertId)}>{t('Acknowledge alert', 'تأكيد الاطّلاع')}</button>
          </li>)}
        </ol>
      </>}
    </>}
    {view.kind === 'unknown' && <>
      <p role="alert">{t('Acknowledgment not confirmed. Check it before leaving this page.',
        'لم نتأكّد من تسجيل الاطّلاع. تحقّق منه قبل مغادرة الصفحة.')}</p>
      <button type="button" className={secondary} onClick={() => show({ kind: 'checking', query: view.check })}>
        {t('Check acknowledgment', 'التحقّق من تسجيل الاطّلاع')}</button>
    </>}
    {!busy && view.kind !== 'alerts' && view.kind !== 'unknown' && <>
      {view.kind === 'acknowledged' ? <p role="status">{t('Acknowledgment recorded. The request itself has not changed.',
        'سُجّل اطّلاعك على التنبيه. لم يتغيّر الطلب نفسه.')}</p>
        : view.kind === 'disabled' ? <p role="status">{t('Service alerts are off.', 'تنبيهات الخدمة غير مفعّلة.')}</p>
          : <p role="alert">{auth ? t('Verify your staff session.', 'تحقّق من جلسة الموظّف.')
            : view.kind === 'denied' ? t('You don’t have access to these alerts.', 'ليست لديك صلاحية لعرض هذه التنبيهات.')
              : view.kind === 'not_recorded' ? t('No acknowledgment found. Refresh alerts before acting.',
                'لم نجد تأكيدًا للاطّلاع. حدّث التنبيهات قبل المتابعة.')
                : view.kind === 'stale' ? t('This view has expired. Refresh alerts.', 'انتهت صلاحية العرض. حدّث التنبيهات.')
                  : t('Could not check alerts. Refresh to try again.', 'تعذّر التحقّق من التنبيهات. حدّث القائمة للمحاولة مجدّدًا.')}</p>}
      {auth ? <button type="button" className={secondary} onClick={recheck}>{t('Check session', 'التحقّق من الجلسة')}</button> : refresh}
    </>}
  </section>;
}
