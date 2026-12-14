import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { StayV1 } from '../../../packages/contracts/src/stays.ts';
import type { GuestAttemptResultV1 } from '../../../packages/contracts/src/guest-access.ts';
import { attemptReference, checkHandover, issueOnce, type DeskTransport } from './handover-api.ts';
import './handover.css';

type Refusal = 'denied' | 'signed_out' | 'step_up';
type Outcome = Exclude<GuestAttemptResultV1['kind'], Refusal> | 'conflict' | 'hidden' | 'elapsed';
type View =
  | { kind: 'entry' }
  | { kind: 'review' | 'working' | 'withdraw'; reference: string }
  | { kind: 'issued'; reference: string; expiresAt: number }
  | { kind: 'result'; reference: string; outcome: Outcome };
type Props = {
  ar: boolean;
  stay: StayV1;
  transport: DeskTransport;
  leave: () => void;
  refused: (kind: Refusal) => void;
};

const primary = 'ji-button ji-button--primary';
const secondary = 'ji-button ji-button--secondary';

export function Handover({ ar, stay, transport, leave, refused }: Props) {
  const t = (en: string, arabic: string) => ar ? arabic : en;
  const [view, show] = useState<View>({ kind: 'entry' });
  const [error, warn] = useState<'reference' | 'browser'>();
  const present = useRef(false);
  const pending = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const proof = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    present.current = true;
    return () => { present.current = false; };
  }, []);
  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLElement>('[data-step]')?.focus();
    if (view.kind !== 'issued') return;
    const target = proof.current;
    const expire = () => {
      if (target) target.textContent = '';
      show({ kind: 'result', reference: view.reference, outcome: 'elapsed' });
    };
    const timer = window.setTimeout(expire, Math.min(300_000, Math.max(0, view.expiresAt - Date.now())));
    return () => {
      window.clearTimeout(timer);
      if (target) target.textContent = '';
    };
  }, [view]);

  function prepare() {
    if (!crypto.randomUUID) return warn('browser');
    warn(undefined);
    show({ kind: 'review', reference: crypto.randomUUID() });
  }

  async function send(action: 'issue' | 'status' | 'withdraw', reference: string) {
    if (pending.current) return;
    pending.current = true;
    warn(undefined);
    show({ kind: 'working', reference });
    const key = { stayId: stay.stayId, attemptId: reference };
    try {
      const reply = action === 'issue'
        ? await issueOnce(transport.issue, { ...key, expectedRevision: stay.revision })
        : { kind: await checkHandover(transport, action, key) };
      if (!present.current || document.hidden) return;
      const { kind } = reply;
      if (kind === 'denied' || kind === 'signed_out' || kind === 'step_up') return refused(kind);
      if (kind !== 'issued') return show({ kind: 'result', reference, outcome: kind });
      if (reply.expiresAt <= Date.now()) return show({ kind: 'result', outcome: 'elapsed', reference });
      // Keep the code out of React state, history and browser storage. The text node
      // is cleared on exit, on expiry and when the surrounding staff session unmounts.
      flushSync(() => show({ kind, reference, expiresAt: reply.expiresAt }));
      if (present.current && proof.current) proof.current.textContent = reply.proof;
    } finally { pending.current = false; }
  }

  function recover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reference = attemptReference(String(new FormData(event.currentTarget).get('reference')));
    if (!reference) return warn('reference');
    void send('status', reference);
  }

  const messages: Record<Outcome, string> = {
    hidden: t('Code hidden. Check its status before any further action.', 'أُخفي الرمز. تحقّق من حالته قبل أي إجراء آخر.'),
    elapsed: t('The display time ended. Check the current status.', 'انتهى وقت عرض الرمز. تحقّق من حالته الآن.'),
    pending: t('Not used yet. If delivery failed, withdraw it before starting again.',
      'لم يُستخدم الرمز بعد. إذا لم يصل إلى النزيل، اسحب الوصول قبل البدء من جديد.'),
    used: t('Used. This does not confirm that access is still active.', 'استُخدم الرمز. هذا لا يؤكّد أن الوصول ما زال ساريًا.'),
    withdrawn: t('Access withdrawn for this handover.', 'تم سحب الوصول لهذا التسليم.'),
    invalidated: t('This handover is no longer valid.', 'لم يعد هذا التسليم صالحًا.'),
    conflict: t('The stay or reference changed. Check the status and refresh the room.',
      'تغيّرت الإقامة أو استُخدم المرجع. تحقّق من الحالة وحدّث الغرفة.'),
    unknown: t('No confirmation received. Keep the reference and check its status. Do not issue a second code.',
      'لم يصل تأكيد. احتفظ بالمرجع وتحقّق من الحالة. لا تطلب رمزًا ثانيًا.'),
    unavailable: t('Handover unavailable. Check with the hotel before trying anything else.',
      'خدمة التسليم غير متاحة. راجع المسؤول في الفندق قبل اتخاذ أي إجراء آخر.'),
    invalid: t('Check the reference and current stay.', 'تحقّق من المرجع والإقامة الحالية.'),
  };
  const check = t('Check status', 'التحقّق من الحالة');

  return <div className="jh jr-detail" ref={panel} aria-busy={view.kind === 'working'}>
    <h3 data-step tabIndex={-1}>{t('Guest access', 'وصول النزيل')}</h3>
    {view.kind === 'entry' && <>
      <p>{t('Use the hotel’s independent, in-person verification. A room number or sign is not enough.',
        'استخدم إجراء الفندق المستقل للتحقّق من النزيل حضوريًا. رقم الغرفة أو بطاقتها لا يكفي.')}</p>
      <button type="button" className={primary} onClick={prepare}>{t('Review handover', 'مراجعة التسليم')}</button>
      <form onSubmit={recover} autoComplete="off">
        <label className="ji-field">{t('Handover reference', 'مرجع التسليم')}
          <input name="reference" dir="ltr" type="text" required autoComplete="off" spellCheck={false}
            autoCapitalize="none" className="ji-input" aria-invalid={error === 'reference'}
            aria-describedby="jh-help" onChange={() => warn(undefined)}/>
        </label>
        <p className="jo-hint" id="jh-help">{t('To check a previous handover, enter its reference, not the guest’s code.',
          'للتحقّق من تسليم سابق، أدخل مرجعه وليس رمز النزيل.')}</p>
        <button className={secondary} type="submit">{check}</button>
      </form>
      {error && <p role="alert" className="ji-field-error">{error === 'reference'
        ? t('Enter the complete handover reference.', 'أدخل مرجع التسليم كاملًا.')
        : t('This browser cannot create a reference.', 'لا يستطيع هذا المتصفح إنشاء مرجع.')}</p>}
    </>}
    {view.kind !== 'entry' && <div className="jh-reference">
      <span>{t('Handover reference', 'مرجع التسليم')}</span>
      <code dir="ltr" data-desk-reference>{view.reference}</code>
    </div>}
    {view.kind === 'review' && <>
      <p>{t('Keep this reference in the hotel’s authorized record before requesting a code. It lets reception check a missing reply, but grants no access.',
        'احفظ المرجع في سجلّ الفندق المعتمد قبل طلب الرمز. يتيح التحقّق من رد مفقود ولا يمنح أي صلاحية.')}</p>
      <p>{t('Complete the independent in-person check for this reference first. The code will appear once only.',
        'أتمّ التحقّق الحضوري المستقل لهذا المرجع أولًا. سيُعرض الرمز مرة واحدة فقط.')}</p>
      <button type="button" className={primary} onClick={() => void send('issue', view.reference)}>
        {t('Request one-time code', 'طلب رمز لمرة واحدة')}
      </button>
    </>}
    {view.kind === 'working' && <p role="status">{t('Checking with the hotel…', 'جارٍ التحقّق مع الفندق…')}</p>}
    {view.kind === 'issued' && <>
      <p>{t('Show only to the verified guest. Do not record it, print it or put it in a link.',
        'اعرض الرمز للنزيل الذي تحقّقت من هويته فقط. لا تسجّله أو تطبعه أو تضعه في رابط.')}</p>
      <code className="jh-code" dir="ltr" ref={proof} data-desk-code translate="no"/>
      <p>{t('Valid until ', 'صالح حتى ')}<bdi dir="ltr">{new Date(view.expiresAt).toISOString().slice(11, 19)} UTC</bdi>.</p>
      <button type="button" className={primary}
        onClick={() => show({ kind: 'result', outcome: 'hidden', reference: view.reference })}>
        {t('Hide code', 'إخفاء الرمز')}
      </button>
    </>}
    {view.kind === 'result' && <>
      <p role={['invalid', 'unavailable', 'unknown', 'conflict'].includes(view.outcome) ? 'alert' : 'status'}>
        {messages[view.outcome]}
      </p>
      <div className="jo-actions">
        <button type="button" className={secondary} onClick={() => void send('status', view.reference)}>{check}</button>
        {(view.outcome === 'pending' || view.outcome === 'used') && <button type="button" className={secondary}
          onClick={() => show({ kind: 'withdraw', reference: view.reference })}>
          {t('Withdraw access', 'سحب الوصول')}
        </button>}
      </div>
    </>}
    {view.kind === 'withdraw' && <>
      <p>{t('This will cancel the unused code or end access for the device that used it. Other handovers are unchanged.',
        'سيُلغى الرمز غير المستخدم أو ينتهي وصول الجهاز الذي استخدمه، من دون التأثير في عمليات التسليم الأخرى.')}</p>
      <button type="button" className="ji-button ji-button--danger" onClick={() => void send('withdraw', view.reference)}>
        {t('Confirm withdrawal', 'تأكيد السحب')}
      </button>
    </>}
    {view.kind !== 'working' && <button type="button" className={secondary} onClick={leave}>
      {t('Back to room', 'العودة إلى الغرفة')}
    </button>}
  </div>;
}
