import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { RoomCardViewV1 } from '../../../packages/contracts/src/room-card.ts';
import { Handover } from './handover.tsx';
import type { DeskTransport } from './handover-api.ts';
import { RoomCard } from './room-card.tsx';
import { readRoomCard, type RoomCodeTransport } from './room-code.ts';
import { ArrowRightLeft, CalendarDays, DoorOpen, Link2, QrCode, RefreshCw, Search } from 'lucide-react';
import type {
  ReceptionChangeV1, ReceptionViewV1, RoomV1,
} from '../../../packages/contracts/src/stays.ts';
import { allowedChanges, parseUtcMinute, readReception, roomLabel, type ReceptionTransport } from './reception-api.ts';
import './reception.css';

type Props = {
  ar: boolean; send: ReceptionTransport; roomCode: RoomCodeTransport; handover: DeskTransport;
  recheck: () => void; lockNavigation: (value: boolean) => void;
};
type Translate = (en: string, arabic: string) => string;
type Snapshot = { label: string; room: RoomV1 | null; now: number };
type Change = { source: Snapshot; command: ReceptionChangeV1; destination?: Snapshot };
type Failure = 'conflict' | 'unknown' | 'unavailable' | 'invalid';
type Receipt = 'changed' | 'replayed';
type Screen =
  | { kind: 'lookup' }
  | { kind: 'room'; current: Snapshot; other?: Snapshot; receipt?: Receipt }
  | { kind: 'confirm'; change: Change; retry: boolean }
  | { kind: 'reconcile'; change: Change; outcome: Failure | Receipt; current?: Snapshot; other?: Snapshot }
  | { kind: 'desk_denied' | 'denied' | 'signed_out' | 'step_up' };
type Message = 'label' | 'missing' | 'occupied' | 'unavailable' | 'same' | 'time' | 'changed' | 'browser';
type Operation = 'arrive' | 'extend' | 'transfer';

const primary = 'ji-button ji-button--primary';
const secondary = 'ji-button ji-button--secondary';

function words(t: Translate) {
  return {
    register: t('Register room', 'إضافة الغرفة'),
    arrive: t('Start a stay', 'تسجيل إقامة'),
    check_in: t('Check in', 'تأكيد الوصول'),
    extend: t('Extend stay', 'تمديد الإقامة'),
    transfer: t('Move stay', 'نقل الإقامة'),
    close: t('End stay', 'إنهاء الإقامة'),
    rotate: t('Replace room link', 'استبدال رابط الغرفة'),
  };
}

function state({ room, now }: Snapshot, t: Translate) {
  if (!room) return t('Room not registered', 'الغرفة غير مُسجّلة');
  if (!room.stay) return t('No open stay', 'لا توجد إقامة مفتوحة');
  const { state, endsAt, startsAt } = room.stay;
  if (state === 'closed') return t('Closed · refresh room', 'منتهية، حدّث الغرفة');
  if (now >= endsAt) return t('Time elapsed · close before reuse', 'انتهت المدة. أنهِ الإقامة قبل إعادة استخدام الغرفة');
  if (state === 'scheduled') return now >= startsAt ? t('Ready for check-in', 'بانتظار تأكيد الوصول') : t('Scheduled', 'مجدولة');
  return now < startsAt ? t('Not started', 'لم تبدأ بعد') : t('Active stay', 'إقامة نشطة');
}

function Timestamp({ value, ar }: { value: number; ar: boolean }) {
  return <time dateTime={new Date(value).toISOString()}>
    {new Intl.DateTimeFormat(ar ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short',
      year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(value)} <bdi>UTC</bdi>
  </time>;
}

function Summary({ data, t, ar }: { data: Snapshot; t: Translate; ar: boolean }) {
  const { label, room, now } = data;
  return <div className="jr-summary">
    <div className="jo-head">
      <h3>{t('Room ', 'الغرفة ')}<bdi dir="ltr">{label}</bdi></h3>
      <strong>{state(data, t)}</strong>
    </div>
    {room?.stay && <dl className="jo-pairs">
      <div><dt>{t('Arrival', 'الوصول')}</dt><dd><Timestamp value={room.stay.startsAt} ar={ar}/></dd></div>
      <div><dt>{t('Departure', 'المغادرة')}</dt><dd><Timestamp value={room.stay.endsAt} ar={ar}/></dd></div>
    </dl>}
    {room && <p className="jo-hint">{t('Checked at ', 'آخر تحقّق: ')}<Timestamp value={now} ar={ar}/></p>}
  </div>;
}

function RoomField({ name, title }: { name: string; title: string }) {
  return <label className="ji-field">{title}
    <input className="ji-input" dir="ltr" name={name} autoComplete="off" autoCapitalize="characters"
      spellCheck={false} required placeholder="A-017"/>
  </label>;
}

function DateField({ name, title }: { name: string; title: string }) {
  return <label className="ji-field">{title}
    <input className="ji-input" dir="ltr" lang="en-GB" name={name} type="datetime-local" required autoComplete="off"/>
  </label>;
}

function Details({ change, ar, t }: { change: Change; ar: boolean; t: Translate }) {
  const { source, command, destination } = change;
  return <div className="jr-detail">
    <h3>{words(t)[command.kind]}</h3>
    <p>{t('Room ', 'الغرفة ')}<bdi dir="ltr">{source.label}</bdi>
      {destination && <> {t('to room ', 'إلى الغرفة ')}<bdi dir="ltr">{destination.label}</bdi></>}
    </p>
    {command.kind === 'arrive' && <p>{t('Arrival: ', 'الوصول: ')}
      {command.startsAt === null ? t('Now, on confirmation', 'الآن، عند التأكيد') : <Timestamp value={command.startsAt} ar={ar}/>}
    </p>}
    {'endsAt' in command && <p>{t('Departure: ', 'المغادرة: ')}<Timestamp value={command.endsAt} ar={ar}/></p>}
    {command.kind === 'rotate' && <p>{t('The previous room link will stop working.', 'سيتوقف رابط الغرفة السابق عن العمل.')}</p>}
    {command.kind === 'close' && <p>{t('This ends the stay and its guest access.', 'ستنتهي الإقامة ويتوقف وصول النزيل.')}</p>}
    {command.kind === 'transfer' && <p>{t('Confirm the new room with the guest before moving their stay.',
      'تأكّد من الغرفة الجديدة مع النزيل قبل نقل إقامته.')}</p>}
  </div>;
}

function unchanged(change: Change, current: Snapshot, other?: Snapshot) {
  const { command } = change;
  if (command.kind === 'register') return current.room === null;
  const room = current.room;
  if (!room || room.roomId !== command.roomId || room.revision !== command.expectedRevision
    || !allowedChanges(room, current.now).includes(command.kind)) return false;
  if ('stayId' in command && (room.stay?.stayId !== command.stayId || room.stay.revision !== command.expectedStayRevision)) return false;
  if ('endsAt' in command && command.endsAt <= current.now) return false;
  if (command.kind === 'arrive' && command.startsAt !== null && command.startsAt <= current.now) return false;
  return command.kind !== 'transfer' || (other?.room?.roomId === command.destinationId
    && other.room.revision === command.destinationRevision && other.room.stay === null);
}

/** Server-scoped desk. Keep displayed rooms and any retryable operation only inside the current session. */
export function Reception({ ar, send, roomCode, handover, recheck, lockNavigation }: Props) {
  const [screen, show] = useState<Screen>({ kind: 'lookup' });
  const [operation, select] = useState<Operation>();
  const [error, warn] = useState<Message>();
  const [preview, showLink] = useState(false);
  const [card, showCard] = useState<RoomCardViewV1>();
  const [printing, setPrinting] = useState(false);
  const [access, setAccess] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [busy, setBusy] = useState(false);
  const present = useRef(true);
  const pending = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const t: Translate = (en, arabic) => ar ? arabic : en;
  const title = words(t);
  const data = screen.kind === 'room' ? screen.current : undefined;
  const room = data?.room;
  const locked = busy || access || screen.kind === 'confirm' || screen.kind === 'reconcile' || !!operation;
  useLayoutEffect(() => {
    present.current = true;
    return () => { present.current = false; };
  }, []);
  useLayoutEffect(() => {
    lockNavigation(locked);
    return () => lockNavigation(false);
  }, [lockNavigation, locked]);
  useLayoutEffect(() => {
    if (busy || access) return;
    const selector = card ? '[data-card]' : operation ? 'form input' : screen.kind === 'lookup' ? '[name=room]' : '[data-focus]';
    panel.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [screen, operation, busy, card, access]);
  useLayoutEffect(() => {
    if (!busy && error) panel.current?.querySelector<HTMLElement>('[role=alert]')?.focus();
  }, [busy, error]);

  function reset() {
    warn(undefined); select(undefined); setAccess(false); setSchedule(false); showLink(false); showCard(undefined); setPrinting(false);
  }
  function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); warn(undefined);
    void action().finally(() => {
      pending.current = false;
      if (present.current) setBusy(false);
    });
  }
  function lost(answer: ReceptionViewV1) {
    if (!present.current) return true;
    const { kind } = answer;
    if (kind !== 'denied' && kind !== 'signed_out' && kind !== 'step_up') return false;
    reset(); show({ kind });
    return true;
  }
  function checkCard(current: RoomV1, print: boolean) {
    run(async () => {
      showLink(false); showCard(undefined); setPrinting(false);
      const result = await readRoomCard(roomCode, current, window.location.origin);
      if (!present.current) return;
      const { kind } = result;
      if (kind === 'signed_out' || kind === 'step_up' || kind === 'denied') {
        lost({ kind });
        return;
      }
      if (!print || kind !== 'card') return showCard(result);
      // A fresh server check, not a previous preview or a browser flag, precedes every dialog.
      flushSync(() => { showCard(result); setPrinting(true); });
      try { window.print(); }
      catch { setPrinting(false); showCard({ kind: 'unavailable' }); }
    });
  }
  async function read(label: string): Promise<Snapshot | null> {
    const answer = await readReception(send, { kind: 'read', label });
    if (lost(answer)) return null;
    if (answer.kind === 'room') return { label, room: answer.room, now: answer.now };
    if (answer.kind === 'missing') return { label, room: null, now: 0 };
    warn(answer.kind === 'invalid' ? 'label' : 'unavailable');
    return null;
  }
  function lookup(label: string) {
    const normalized = roomLabel(label);
    if (!normalized) return warn('label');
    run(async () => {
      reset(); show({ kind: 'lookup' });
      const current = await read(normalized);
      if (current) show({ kind: 'room', current });
    });
  }
  // After an uncertain or contested write, staff must reconcile both room labels explicitly.
  async function reload(change: Change, outcome: Failure | Receipt) {
    if (outcome === 'unknown') show({ kind: 'reconcile', change, outcome });
    const current = await read(change.source.label);
    if (!current) return;
    const other = change.destination ? await read(change.destination.label) : undefined;
    if (other === null) return;
    if (outcome === 'unknown') return show({ kind: 'reconcile', change, outcome, current, other });
    const saved = outcome === 'changed' || outcome === 'replayed';
    if (saved && other) show({ kind: 'room', current: other, other: current, receipt: outcome });
    else show({ kind: 'room', current, other, receipt: saved ? outcome : undefined });
  }
  async function save(change: Change) {
    const reply = await readReception(send, change.command);
    if (lost(reply)) return;
    const { kind } = reply;
    const outcome = kind === 'changed' || kind === 'replayed' || kind === 'unavailable'
      || kind === 'conflict' || kind === 'invalid' ? kind : 'unknown';
    reset(); show({ kind: 'reconcile', change, outcome });
    if (outcome === 'changed' || outcome === 'replayed') await reload(change, outcome);
  }

  function review(kind: ReceptionChangeV1['kind'], form?: FormData, destination?: Snapshot) {
    if (!data || !crypto.randomUUID) return warn('browser');
    const operationId = crypto.randomUUID();
    function ready(command: ReceptionChangeV1) {
      reset(); show({ kind: 'confirm', change: { source: data!, command, destination }, retry: false });
    }
    if (kind === 'register' && !room) return ready({ kind, operationId, label: data.label });
    if (!room || !allowedChanges(room, data.now).includes(kind)) return warn('changed');
    const base = { operationId, roomId: room.roomId, expectedRevision: room.revision };
    if (kind === 'rotate') return ready({ ...base, kind });
    if (kind === 'arrive' || kind === 'extend') {
      const endsAt = parseUtcMinute(String(form?.get('end')));
      if (endsAt === null || endsAt <= data.now) return warn('time');
      if (kind === 'arrive') {
        const startsAt = schedule ? parseUtcMinute(String(form?.get('start'))) : null;
        if (schedule && (startsAt === null || startsAt <= data.now || startsAt >= endsAt)) return warn('time');
        return ready({ ...base, kind, startsAt, endsAt });
      }
      if (!room.stay || endsAt <= room.stay.endsAt) return warn('time');
      return ready({ ...base, kind, stayId: room.stay.stayId, expectedStayRevision: room.stay.revision, endsAt });
    }
    if (!room.stay) return warn('changed');
    const stay = { ...base, stayId: room.stay.stayId, expectedStayRevision: room.stay.revision };
    if (kind === 'check_in' || kind === 'close') return ready({ ...stay, kind });
    if (kind === 'transfer' && destination?.room && !destination.room.stay) {
      return ready({ ...stay, kind, destinationId: destination.room.roomId, destinationRevision: destination.room.revision });
    }
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operation || !room || pending.current) return;
    const fields = new FormData(event.currentTarget);
    if (operation !== 'transfer') return review(operation, fields);
    const label = roomLabel(String(fields.get('destination')));
    if (!label) return warn('label');
    if (label === room.label) return warn('same');
    run(async () => {
      const next = await read(label);
      if (!next) return;
      if (!next.room) return warn('missing');
      if (next.room.roomId === room.roomId) return warn('same');
      if (next.room.stay) return warn('occupied');
      review('transfer', fields, next);
    });
  }
  const messages = {
    label: t('Use 1–16 letters A–Z or digits. Hyphens may go between them.', 'استخدم من ١ إلى ١٦ حرفًا إنجليزيًا أو رقمًا. تُسمح الشرطة في الوسط.'),
    unavailable: t('Could not check the room. Try again.', 'تعذّر التحقّق من الغرفة. حاول مجدّدًا.'),
    missing: t('The destination is not registered.', 'الغرفة الجديدة غير مُسجّلة.'),
    occupied: t('Choose a room with no open stay.', 'اختر غرفة لا توجد فيها إقامة مفتوحة.'),
    same: t('Choose a different room.', 'اختر غرفة أخرى.'),
    time: t('Use UTC. Arrival must be in the future. Departure must follow arrival and extend any existing end time.',
      'استخدم التوقيت العالمي UTC. حدّد وصولًا لاحقًا ومغادرة بعده. للتمديد، اختر موعدًا بعد نهاية الإقامة الحالية.'),
    changed: t('Refresh this room to check the current stay.', 'حدّث بيانات الغرفة للتحقّق من الإقامة الحالية.'),
    browser: t('This browser cannot confirm changes.', 'لا يدعم هذا المتصفح تأكيد التغييرات.'),
  };
  const outcomes = {
    changed: t('Change saved.', 'حُفظ التغيير.'),
    replayed: t('Already saved. The change was not repeated.', 'سبق حفظ التغيير ولم يُنفّذ مجدّدًا.'),
    unknown: t('No confirmation received. Check the current state before deciding what to do.',
      'لم يصل التأكيد. تحقّق من الوضع الحالي قبل اتخاذ أي إجراء.'),
    conflict: t('The room changed. Check the current state before editing.', 'تغيّرت بيانات الغرفة. تحقّق من الوضع الحالي قبل التعديل.'),
    invalid: t('Change rejected. Check the room and times again.', 'رُفض التغيير. تحقّق من بيانات الغرفة والمواعيد.'),
    unavailable: t('The change was not saved. Check the room before trying again.', 'لم يُحفظ التغيير. تحقّق من الغرفة قبل المحاولة مجدّدًا.'),
  };
  return <section ref={panel} className="jo jr" aria-labelledby="jr-title" aria-busy={busy}>
    <h2 id="jr-title">{t('Rooms and stays', 'الغرف والإقامات')}</h2>
    {busy && <p role="status">{t('Checking with the hotel…', 'جارٍ التحقّق مع الفندق…')}</p>}
    {error && <p role="alert" className="ji-field-error" tabIndex={-1}>{messages[error]}</p>}
    {screen.kind === 'lookup' && <form onSubmit={event => {
      event.preventDefault(); lookup(String(new FormData(event.currentTarget).get('room')));
    }}>
      <fieldset disabled={busy}>
        <legend><Search size={17} aria-hidden/>{t('Find a room', 'البحث عن غرفة')}</legend>
        <p>{t('Enter the room number or label used at your hotel.', 'أدخل رقم الغرفة أو رمزها المعتمد في الفندق.')}</p>
        <div className="jo-actions">
          <RoomField title={t('Room label', 'رمز الغرفة')} name="room"/>
          <button className={primary} type="submit">{t('Find room', 'بحث عن الغرفة')}</button>
        </div>
      </fieldset>
    </form>}
    {screen.kind === 'room' && data && <>
      {screen.receipt && <p role="status" className="jr-receipt">{outcomes[screen.receipt]}</p>}
      <div className="jr-focus" data-focus tabIndex={-1}><Summary data={data} ar={ar} t={t}/></div>
      {screen.other && <Summary data={screen.other} ar={ar} t={t}/>}
      {access && room?.stay && <Handover ar={ar} stay={room.stay} transport={handover}
        leave={() => lookup(data.label)} refused={kind => {
          reset();
          show({ kind: kind === 'denied' ? 'desk_denied' : kind });
        }}/>}
      {!operation && !access && <div className="jr-options" role="group" aria-labelledby="jr-actions">
        <h4 id="jr-actions">{t('Actions for room ', 'إجراءات الغرفة ')}<bdi dir="ltr">{data.label}</bdi></h4>
        <div className="jo-actions jr-buttons">
          {(!room ? ['register' as const] : allowedChanges(room, data.now)).map((kind, i) =>
            <button key={kind} type="button" disabled={busy} className={i === 0 && kind !== 'close' ? primary : secondary}
              onClick={() => {
                reset();
                if (kind === 'arrive' || kind === 'extend' || kind === 'transfer') select(kind);
                else review(kind);
              }}>{title[kind]}</button>)}
          {room?.stay?.state === 'active' && data.now >= room.stay.startsAt && data.now < room.stay.endsAt &&
            <button type="button" className={secondary} disabled={busy} onClick={() => { reset(); setAccess(true); }}>
              {t('Guest access', 'وصول النزيل')}
            </button>}
        </div>
        <div className="jo-actions jr-tools">
          {room && <button type="button" className={secondary} aria-expanded={preview} disabled={busy}
            onClick={() => { showCard(undefined); setPrinting(false); showLink(!preview); }}>
            <Link2 size={16} aria-hidden/>{t('Preview room link', 'معاينة رابط الغرفة')}
          </button>}
          {room && <button type="button" className={secondary} aria-expanded={card?.kind === 'card'} disabled={busy}
            onClick={() => card?.kind === 'card' ? reset() : checkCard(room, false)}>
            <QrCode size={16} aria-hidden/>{card?.kind === 'card'
              ? t('Close room card', 'إغلاق بطاقة الغرفة') : t('Preview room card', 'معاينة بطاقة الغرفة')}
          </button>}
          <button type="button" className={secondary} disabled={busy} onClick={() => lookup(data.label)}>
            <RefreshCw size={16} aria-hidden/>{t('Refresh room', 'تحديث الغرفة')}
          </button>
          <button type="button" className={secondary} disabled={busy} onClick={() => { reset(); show({ kind: 'lookup' }); }}>
            <DoorOpen size={16} aria-hidden/>{t('Find another room', 'البحث عن غرفة أخرى')}
          </button>
        </div>
        {room && card && <RoomCard ar={ar} label={room.label} view={card} print={() => checkCard(room, true)}
          printing={printing} setPrinting={setPrinting}/>}
        {preview && room && <div className="jr-link">
          <p>{t('This path identifies the room only. It does not activate guest access.',
            'هذا المسار يحدّد الغرفة فقط ولا يفعّل وصول النزيل.')}</p>
          <code dir="ltr">{'/guest/room/' + room.locator}</code>
        </div>}
      </div>}
      {operation && <form onSubmit={prepare}>
        <fieldset disabled={busy} onChange={() => warn(undefined)}>
          <legend>{operation === 'transfer' ? <ArrowRightLeft size={17} aria-hidden/> : <CalendarDays size={17} aria-hidden/>}{title[operation]}</legend>
          {operation === 'transfer' ? <RoomField name="destination" title={t('Destination room', 'الغرفة الجديدة')}/> : <>
            <p>{t('Enter times in UTC, not device time.', 'أدخل الأوقات بالتوقيت العالمي UTC، لا بتوقيت الجهاز.')}</p>
            {operation === 'arrive' && <label className="jr-toggle">
              <input type="checkbox" checked={schedule} onChange={e => setSchedule(e.target.checked)}/>
              {t('Schedule arrival', 'تحديد وصول لاحق')}
            </label>}
            <div className="jo-pairs">
              {operation === 'arrive' && schedule && <DateField name="start" title={t('Arrival (UTC)', 'الوصول (UTC)')}/>}
              <DateField name="end" title={operation === 'arrive' ? t('Departure (UTC)', 'المغادرة (UTC)')
                : t('New departure (UTC)', 'المغادرة الجديدة (UTC)')}/>
            </div>
          </>}
        </fieldset>
        <div className="jo-actions">
          <button className={primary} type="submit" disabled={busy}>{operation === 'transfer' ? t('Check destination', 'التحقّق من الغرفة الجديدة')
            : operation === 'arrive' ? t('Review stay', 'مراجعة الإقامة') : t('Review extension', 'مراجعة التمديد')}</button>
          <button className={secondary} type="button" disabled={busy} onClick={reset}>{t('Cancel', 'إلغاء')}</button>
        </div>
      </form>}
    </>}
    {screen.kind === 'confirm' && <div className="jr-review">
      <Details change={screen.change} ar={ar} t={t}/>
      <div className="jo-actions">
        <button className={secondary} disabled={busy} type="button" data-focus onClick={() => show(screen.retry
          ? { kind: 'reconcile', outcome: 'unknown', change: screen.change }
          : { kind: 'room', current: screen.change.source })}>{t('Cancel', 'إلغاء')}</button>
        <button type="button" className={screen.change.command.kind === 'close' ? 'ji-button ji-button--danger' : primary}
          disabled={busy} onClick={() => run(() => save(screen.change))}>{t('Confirm change', 'تأكيد التغيير')}</button>
      </div>
    </div>}
    {screen.kind === 'reconcile' && !busy && <>
      <p role="status" className="jo-notice" data-focus tabIndex={-1}>{outcomes[screen.outcome]}</p>
      <Details change={screen.change} ar={ar} t={t}/>
      {screen.current && <Summary data={screen.current} ar={ar} t={t}/>}
      {screen.other && <Summary data={screen.other} ar={ar} t={t}/>}
      <div className="jo-actions">
        <button type="button" className={primary} onClick={() => run(() => reload(screen.change, screen.outcome))}>
          {t('Check current state', 'التحقّق من الوضع الحالي')}
        </button>
        {screen.current && <>
          {unchanged(screen.change, screen.current, screen.other) &&
            <button type="button" className={secondary} onClick={() => show({ kind: 'confirm', change: screen.change, retry: true })}>
              {t('Retry same change', 'إعادة محاولة التغيير نفسه')}
            </button>}
          <button type="button" className={secondary} onClick={() => {
            if (screen.current) show({ kind: 'room', current: screen.current, other: screen.other });
          }}>{t('Use current state', 'اعتماد الوضع الحالي')}</button>
        </>}
      </div>
    </>}
    {(screen.kind === 'desk_denied' || screen.kind === 'denied' || screen.kind === 'signed_out' || screen.kind === 'step_up') && <div className="jo-notice">
      <p role="alert" data-focus tabIndex={-1}>{screen.kind === 'desk_denied'
        ? t('Handover not authorized. Recheck your staff session, the reference and in-person verification.',
          'تعذّر اعتماد التسليم. راجع جلسة الموظف والمرجع وإجراء التحقّق الحضوري.')
        : screen.kind === 'denied'
        ? t('You do not have permission to manage stays.', 'ليست لديك صلاحية إدارة الإقامات.')
        : t('Check your staff session before continuing.', 'تحقّق من جلسة الموظف قبل المتابعة.')}</p>
      <button className={primary} type="button" onClick={recheck}>{t('Check session', 'التحقّق من الجلسة')}</button>
    </div>}
  </section>;
}
