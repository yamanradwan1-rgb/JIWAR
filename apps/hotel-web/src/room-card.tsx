import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import type { RoomCardViewV1 } from '../../../packages/contracts/src/room-card.ts';
import './room-card.css';

type Props = {
  ar: boolean;
  label: string;
  view: RoomCardViewV1;
  print: () => void;
  printing: boolean;
  setPrinting: (pending: boolean) => void;
};

function Artwork({ rows, label, ar }: { rows: readonly string[]; label: string; ar: boolean }) {
  const side = rows.length;
  const path = rows.map((line, y) => Array.from(line.matchAll(/1+/g),
    hit => 'M' + hit.index + ' ' + y + 'h' + hit[0].length + 'v1h-' + hit[0].length + 'z').join('')).join('');
  return <div className="jr-ticket">
    <p className="jr-room" dir="ltr"><span lang="en">Room</span> <bdi>{label}</bdi> <span lang="ar">الغرفة</span></p>
    <svg role="img" aria-label={(ar ? 'رمز الغرفة ' : 'Room code ') + label}
      viewBox={'0 0 ' + side + ' ' + side} shapeRendering="crispEdges">
      <rect width={side} height={side} fill="#fff"/>
      <path fill="#000" d={path}/>
    </svg>
    <p dir="rtl" lang="ar">يحدّد هذا الرمز الغرفة فقط. لتفعيل الوصول، راجع الاستقبال.</p>
    <p dir="ltr" lang="en">This code identifies the room only. Ask reception for access.</p>
  </div>;
}

/** Keep only the freshly verified room sign printable, never the staff workspace. */
export function RoomCard({ ar, label, view, print, printing, setPrinting }: Props) {
  useLayoutEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    window.addEventListener('pagehide', done);
    const timer = window.setTimeout(done, 30_000);
    return () => {
      window.removeEventListener('afterprint', done);
      window.removeEventListener('pagehide', done);
      window.clearTimeout(timer);
    };
  }, [printing, setPrinting]);

  if (view.kind !== 'card') return <p className="ji-field-error" role="alert" data-card tabIndex={-1}>
    {view.kind === 'unavailable'
      ? ar ? 'تعذّر التحقّق من البطاقة. أعد المعاينة.' : 'Could not verify the card. Preview it again.'
      : ar ? 'تغيّرت بيانات الغرفة. حدّث الغرفة قبل الطباعة.' : 'Room details changed. Refresh the room before printing.'}
  </p>;

  const art = <Artwork label={label} rows={view.rows} ar={ar}/>;
  return <div className="jr-link jr-card" data-card tabIndex={-1}>
    {art}
    <div className="jr-card-copy">
      <p>{ar ? 'رابط الغرفة فقط، وليس تصريح دخول. نتحقّق منه مجدّدًا قبل الطباعة.'
        : 'This is a room link, not a pass. We check it again before printing.'}</p>
      <code dir="ltr">{view.href}</code>
      <button className="ji-button ji-button--secondary" type="button" onClick={print} disabled={printing}>
        <Printer size={16} aria-hidden/>{ar ? 'طباعة بطاقة الغرفة' : 'Print room card'}
      </button>
    </div>
    {printing && createPortal(<div className="jr-print">{art}</div>, document.body)}
  </div>;
}
