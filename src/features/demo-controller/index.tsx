import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, CircleHelp, ClipboardList, Compass, Gift, RotateCcw, SlidersHorizontal, Ticket, Clock3, Eye, MousePointerClick, ShoppingBag } from 'lucide-react';
import { useLocale, useUI } from '@/app/providers';
import { guestPresentationHref } from '@/app/guest-presentation';
import { usePresentation, type PresentationViewport } from '@/app/presentation';
import { BrandMark, Button, Card, Drawer, EntitySwitcher, LanguageSwitcher, LegalFooterLinks, PresentationNav, StatusChip, ThemeSwitcher } from '@/components';
import { sampleRefs } from '@/fixtures/shared';
import { copy, localized as l, personas, personaPaths, presentationRoutes, presentationLabels, presentationDestination } from '@/i18n/shared';
import { formatMoney } from '@/lib/format';
import type { Persona, ProfileId } from '@/types';
import { getStay, resetCommerce, setDemoTime, useCommerce } from '@/features/hotel-commerce/store';
import { getJourney, journeys, legacyJourneys, phase02Journeys } from './scenarios';
import type { Journey } from './scenarios';
import './demo-controller.css';

function DirectionArrow({ back = false }: { back?: boolean }) {
  const Icon = back ? ArrowLeft : ArrowRight;
  return <Icon size={18} aria-hidden="true" className="ji-directional" />;
}

function JourneySample({ journey }: { journey: Journey }) {
  const { locale, t } = useLocale();
  return <span>{t(journey.sample)}{journey.id === 'gift' && <> · <bdi>{formatMoney(sampleRefs.giftPriceMinor, locale)}</bdi></>}</span>;
}

type GuestDemoContext = { property: ProfileId; room: string; stay: string; view: string };
function useJourneyContext() {
  const location = useLocation();
  const { profile, profileId } = useUI();
  const params = new URLSearchParams(location.search);
  const inherited = (location.state as { demoGuestContext?: GuestDemoContext } | null)?.demoGuestContext;
  const previous = inherited?.property === profileId ? inherited : undefined;
  const onGuest = location.pathname.startsWith('/guest');
  const candidate = (onGuest ? params.get('room') : previous?.room) ?? profile.room;
  const room = profile.rooms.includes(candidate) ? candidate : profile.room;
  return { property: profileId, room, stay: (onGuest ? params.get('stay') : previous?.stay) ?? 'active', view: (onGuest ? params.get('view') : previous?.view) ?? (onGuest ? 'fullscreen' : 'device') } as GuestDemoContext;
}

function ClockControls({ journey }: { journey?: Journey }) {
  const { locale, t } = useLocale();
  const { profileId, setProfileId } = useUI();
  const data = useCommerce(profileId);
  const id = useId();
  const local = new Date(Date.parse(data.now) + 3 * 3600000).toISOString().slice(0, 16);
  const display = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-GB', { timeZone: 'Asia/Amman', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.now));
  const wrongProperty = journey?.requiresResort && profileId !== 'dead-sea';
  return <Card className="dc-panel-sample" style={{display:'grid',gap:10,minWidth:0}}>
    <strong style={{display:'flex',alignItems:'center',gap:7,fontSize:13}}><Clock3 size={17} aria-hidden="true"/>{t(l('Demo clock · Amman', 'ساعة المحاكاة · عمّان'))}</strong>
    <bdi data-testid="demo-clock-current" role="status">{display}</bdi>
    <form key={profileId + data.now} onSubmit={e => { e.preventDefault(); const value = new FormData(e.currentTarget).get('demoTime'); if (typeof value === 'string' && value) setDemoTime(profileId, value + '+03:00'); }} style={{display:'grid',gap:8}}>
      <label htmlFor={id} style={{fontSize:12}}>{t(l('Local date and time', 'التاريخ والوقت المحليان'))}</label>
      <input id={id} className="ji-input" type="datetime-local" name="demoTime" defaultValue={local} required data-testid="demo-clock-input" style={{minWidth:0,width:'100%'}}/>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}><Button size="sm" type="submit" data-testid="demo-clock-apply">{t(l('Set time', 'ضبط الوقت'))}</Button><Button size="sm" variant="secondary" type="button" onClick={() => setDemoTime(profileId, new Date(Date.parse(data.now) + 15 * 60000).toISOString())} data-testid="demo-clock-advance">{t(l('+15 min', '+١٥ دقيقة'))}</Button></div>
    </form>
    {wrongProperty && <><p>{t(l('Pool and beach journeys require the resort property.', 'تتطلب رحلات المسبح والشاطئ اختيار المنتجع.'))}</p><Button size="sm" variant="secondary" onClick={() => setProfileId('dead-sea')}>{t(l('Switch to the resort', 'انتقل إلى المنتجع'))}</Button></>}
    {journey?.clock && <Button size="sm" variant="secondary" onClick={() => { const target = wrongProperty ? 'dead-sea' : profileId; if (wrongProperty) setProfileId(target); setDemoTime(target, journey.clock!); }} data-testid="demo-scenario-clock">{t(l('Set scenario starting time', 'ضبط وقت بداية السيناريو'))}</Button>}
    <small style={{color:'var(--muted)',fontSize:11,lineHeight:1.6}}>{t(l('Time is controlled per property and does not advance automatically. Events at the same clock time have zero elapsed minutes; advance time between steps to demonstrate measured durations.', 'الوقت مستقل لكل فندق ولا يتقدم تلقائياً. الأحداث في الوقت نفسه تستغرق صفراً من الدقائق؛ قدّم الساعة بين الخطوات لعرض مدد التنفيذ.'))}</small>
  </Card>;
}

function JourneySteps({ journey, onNavigate, compact = false }: { journey: Journey; onNavigate?: () => void; compact?: boolean }) {
  const { t } = useLocale();
  const location = useLocation();
  const guest = useJourneyContext();
  const data = useCommerce(guest.property);
  const stay = getStay(guest.property, guest.room, guest.stay);
  return <ol className={'dc-steps' + (compact ? ' dc-steps--compact' : '')}>
    {journey.steps.map((step, index) => {
      const order = step.latestOrder ? data.orders.slice().reverse().find(item => item.stayId === stay.id && item.destination.kind === step.latestOrder) : undefined;
      const concrete = order ? (step.persona === 'guest' ? '/guest/dining-orders/' + encodeURIComponent(order.id) : '/hotel/requests?type=dining&order=' + encodeURIComponent(order.id)) : step.to;
      const target = step.persona === 'guest' ? guestPresentationHref(concrete) : concrete;
      const context = new URLSearchParams(location.search);
      const [pathname, query] = target.split('?');
      const search = new URLSearchParams(query);
      const current = location.pathname === pathname && [...search].every(([key, value]) => key === 'view' || context.get(key) === value);
      const state = { ...(current && location.state && typeof location.state === 'object' ? location.state : {}), demoJourney: journey.id, demoGuestContext: guest };
      if (step.persona === 'guest') {
        if (journey.phase02 || location.pathname.startsWith('/guest') || location.state?.demoGuestContext) {
          search.set('room', guest.room);
          search.set('stay', guest.stay);
        }
        if (journey.phase02 && guest.view !== 'device') search.delete('view');
        if (current) for (const [key, value] of context) if (key !== 'view' && !search.has(key)) search.set(key, value);
      }
      const href = pathname + (search.size ? '?' + search.toString() : '') + (current ? location.hash : '');
      return <li key={step.to + '-' + index}>
        <span className="dc-step-number" aria-hidden="true"><bdi>{String(index + 1).padStart(2, '0')}</bdi></span>
        <div className="dc-step-body">
          <span className="dc-step-persona">{t(personas[step.persona])}</span>
          <strong>{t(step.title)}</strong>
          {(!compact || journey.phase02) && <p>{t(step.description)}</p>}
          <Link onClick={onNavigate} to={href} state={state} className="dc-step-link" aria-current={current ? 'page' : undefined} aria-label={t(l('Open preview: ', 'افتح المعاينة: ')) + t(step.title)}>
            {current ? t(l('Current screen', 'الشاشة الحالية')) : t(l('Open screen', 'افتح الشاشة'))}<DirectionArrow />
          </Link>
        </div>
      </li>;
    })}
  </ol>;
}

const clientChapters = [
  { title: l('Arrive & settle in', 'الوصول والإقامة'), steps: [
    [l('Welcome to the resort', 'الترحيب في المنتجع'), '/guest'],
    [l('Room access & stay details', 'الدخول وتفاصيل الإقامة'), '/guest/activate'],
    [l('Guest home', 'واجهة النزيل'), '/guest/home'],
    [l('Explore hotel services', 'استكشف خدمات الفندق'), '/guest/services'],
    [l('Review a towel request', 'راجع طلب المناشف'), '/guest/services/extra-towels/review'],
    [l('Hotel service desk', 'مكتب خدمات الفندق'), '/hotel/requests'],
  ] },
  { title: l('Dine & discover', 'الطعام والاكتشاف'), steps: [
    [l('Hotel dining', 'مطاعم الفندق'), '/guest/dining'],
    [l('Nearby restaurant offer', 'عرض مطعم قريب'), '/guest/offers/courtyard-table'],
    [l('Dining voucher', 'قسيمة الطعام'), '/guest/vouchers/' + sampleRefs.voucher],
    [l('Cashier confirmation', 'تأكيد الكاشير'), '/restaurant/cashier'],
  ] },
  { title: l('Thoughtful moments', 'لحظات مميزة'), steps: [
    [l('A thoughtful gift', 'هدية مميزة'), '/guest/products/rose-bouquet'],
    [l('Merchant fulfillment', 'تنفيذ الطلب لدى المتجر'), '/merchant/orders/' + sampleRefs.order],
  ] },
] as const;

function ClientWalkthrough({ expanded }: {expanded: boolean}) {
  const {t}=useLocale();
  return <details className="dc-client-walkthrough" open={expanded}>
    <summary><span>{t(l('Resort presentation', 'عرض المنتجع'))}</span><small>{t(l('12 stops · from arrival to delivery', '١٢ محطة · من الوصول إلى التسليم'))}</small></summary>
    <div className="dc-client-chapters">{clientChapters.map((chapter,i)=><section key={chapter.title.en}><h3>{t(chapter.title)}</h3><ol start={i===0?1:i===1?7:11}>{chapter.steps.map(([label,to])=><li key={to}><Link to={to.startsWith('/guest')?guestPresentationHref(to):to}>{t(label)}<DirectionArrow /></Link></li>)}</ol></section>)}</div>
  </details>;
}

export function DemoGuide() {
  const { t } = useLocale();
  const { profile } = useUI();
  const [params, setParams] = useSearchParams();
  const selected = getJourney(params.get('journey'));
  const Icon = selected.icon;
  const location = useLocation();
  const selectJourney = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('journey', id);
    setParams(next, { replace: true, preventScrollReset: true, state: location.state });
  };
  return <div className="dc-guide">
    <a className="ji-skip" href="#dc-guide-main">{t(l('Skip to content', 'انتقل إلى المحتوى'))}</a>
    <header className="dc-guide-header"><div>
      <Link to="/" aria-label={t(l('JIWAR showcase home', 'واجهة جِوار الرئيسية'))}><BrandMark responsive /></Link>
      <PresentationNav />
      <div className="dc-guide-header-actions"><ThemeSwitcher /><LanguageSwitcher /><span data-demo-launcher-slot /></div>
    </div></header>
    <main id="dc-guide-main" className="dc-guide-container">
      <section className="dc-guide-intro" aria-labelledby="dc-guide-title">
        <div><span className="dc-guide-eyebrow"><Compass size={18} aria-hidden="true" />{t(l('Presentation guide', 'دليل العرض'))}</span><h1 id="dc-guide-title" className="ji-display">{t(l('Follow the guest’s journey.', 'تتبّع رحلة النزيل.'))}</h1>
          <p>{t(l('A resort stay from arrival to service, dining, gifts and the teams behind them.', 'إقامة في المنتجع، من الوصول إلى الخدمات والمطاعم والهدايا والفرق المسؤولة عنها.'))}</p></div>
        <div className="dc-guide-context"><span className="dc-guide-context-icon"><Building2 size={24} aria-hidden="true" /></span><div><strong>{t(profile.name)}</strong><p>{t(profile.location)}</p></div></div>
      </section>
      <ClientWalkthrough key={params.has('journey')?'specific':'all'} expanded={!params.has('journey')}/>
      <div className="dc-guide-grid">
        <nav className="dc-guide-selector" aria-label={t(l('Guided scenario selection', 'اختيار السيناريو الموجّه'))}>
          <h2>{t(l('Choose a journey', 'اختر المسار'))}</h2>
          {journeys.map((journey, index) => {
            const Glyph = journey.icon;
            return <Fragment key={journey.id}>{index === legacyJourneys.length && <h2>{t(l('Promotions & hotel dining', 'العروض ومطاعم الفندق'))}</h2>}<button type="button" aria-pressed={selected.id === journey.id} aria-controls="dc-guide-selection" onClick={() => selectJourney(journey.id)} className={'dc-guide-choice' + (selected.id === journey.id ? ' dc-guide-choice--active' : '')} data-testid={(journey.phase02 ? 'demo-commerce-journey-' : 'demo-journey-') + journey.id}>
              <span className="dc-guide-choice-icon"><Glyph size={20} aria-hidden="true" /></span><span><small>{String(index + 1).padStart(2, '0')} · {t(journey.category)}</small><strong>{t(journey.title)}</strong></span><DirectionArrow />
            </button></Fragment>;
          })}
        </nav>
        <section id="dc-guide-selection" className="dc-guide-selected" aria-labelledby="dc-selected-title" key={selected.id}>
          <header className="dc-selected-header">
            <div className="dc-selected-header-top"><span className="dc-selected-icon"><Icon size={28} aria-hidden="true" /></span></div>
            <span className="dc-selected-category">{t(selected.category)}</span>
            <h2 id="dc-selected-title" className="ji-display">{t(selected.title)}</h2>
            <p>{t(selected.description)}</p>
            <div className="dc-selected-sample"><span>{t(l('Illustrative example', 'مثال توضيحي'))}</span><strong><JourneySample journey={selected} /></strong>{selected.reference && <bdi className="ji-mono">{selected.reference}</bdi>}</div>
          </header>
          <div className="dc-selected-content">{selected.phase02 && <ClockControls journey={selected}/>}<div className="dc-selected-content-title" style={selected.phase02 ? {marginBlockStart:16} : undefined}><h3>{t(selected.phase02 ? l('Interactive steps', 'خطوات تفاعلية') : l('Screens to explore', 'شاشات للاستكشاف'))}</h3><span>{selected.steps.length} {t(l('steps', 'خطوات'))}</span></div><JourneySteps journey={selected} /></div>
        </section>
      </div>
      <section className="dc-guide-note"><CircleHelp size={22} aria-hidden="true" /><div><strong>{t(l('Keep the guide close', 'احتفظ بالدليل بجوارك'))}</strong><p>{t(l('Use the presentation tools to switch perspectives or return to the guide. Each step opens its corresponding screen. Hotel commerce changes persist across the interactive steps; the earlier partner examples remain independent.', 'استخدم أدوات العرض لتغيير التجربة أو العودة إلى الدليل. تفتح كل خطوة شاشتها الخاصة. تستمر تغييرات عروض وطلبات الفندق بين الخطوات التفاعلية؛ وتبقى أمثلة الشركاء السابقة مستقلة.'))}</p></div></section>
    </main>
    <footer className="dc-guide-footer"><Link to="/">{t(l('Back to showcase', 'العودة إلى العرض'))}</Link><LegalFooterLinks /><span>JIWAR</span></footer>
  </div>;
}

function SampleFeed() {
  const { t, locale } = useLocale();
  const { profileId } = useUI();
  const data = useCommerce(profileId);
  const diningLabels = { pending: l('Pending','قيد الانتظار'), accepted: l('Accepted','مقبول'), preparing: l('Preparing','قيد التحضير'), ready: l('Ready','جاهز'), 'on-way': l('On the way','في الطريق'), delivered: l('Delivered','تم التسليم'), rejected: l('Rejected','مرفوض'), cancelled: l('Cancelled','ملغى'), issue: l('Delivery issue','مشكلة في التسليم'), clarification: l('Clarification','بحاجة إلى توضيح') };
  const actualRows = [
    ...data.orders.flatMap(order => order.events.map((event,index) => ({ key: order.id + ':' + index, ref: order.id, at: event.at, title: l('Dining order · ' + order.venueName.en, 'طلب مطعم · ' + order.venueName.ar), label: diningLabels[event.status], Icon: ShoppingBag }))),
    ...data.interactions.map(event => ({ key: event.key + ':' + event.campaignId + ':' + event.stayId + ':' + event.kind, ref: event.campaignId, at: event.at, title: data.campaigns.find(campaign => campaign.id === event.campaignId)?.title ?? l(event.campaignId,event.campaignId), label: event.kind === 'impression' ? l('Impression','ظهور') : l('Click','نقرة'), Icon: event.kind === 'impression' ? Eye : MousePointerClick })),
  ].filter(row => Date.parse(row.at) <= Date.parse(data.now)).sort((a,b) => Date.parse(b.at) - Date.parse(a.at)).slice(0,20);
  const formatTime = (at: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-GB',{timeZone:'Asia/Amman',dateStyle:'short',timeStyle:'short'}).format(new Date(at));
  const rows = [
    { Icon: ClipboardList, label: l('Hotel request example', 'مثال طلب فندقي'), time: '13:52', ref: sampleRefs.request, status: 'pending' as const },
    { Icon: Ticket, label: l('Voucher issuance example', 'مثال إصدار قسيمة'), time: '12:45', ref: sampleRefs.voucher, status: 'issued' as const },
    { Icon: Gift, label: l('Gift order example', 'مثال طلب هدية'), time: '12:20', ref: sampleRefs.order, status: 'pending' as const },
  ];
  return <section className="dc-feed" aria-labelledby="dc-feed-title">
    <h3>{t(l('Hotel commerce activity', 'نشاط عروض وطلبات الفندق'))}</h3>
    <p>{t(l('Recorded actions for the selected property through its demo clock.', 'الإجراءات المسجلة للفندق المختار حتى وقت المحاكاة.'))}</p>
    {actualRows.length ? <ol>{actualRows.map(({key,ref,at,title,label,Icon}) => <li key={key}><span className="dc-feed-icon"><Icon size={18} aria-hidden="true"/></span><div><strong>{t(title)}</strong><small><bdi>{ref}</bdi> · <bdi>{formatTime(at)}</bdi></small></div><StatusChip>{t(label)}</StatusChip></li>)}</ol> : <p>{t(l('No commerce events recorded yet.', 'لم تُسجل أحداث لعروض وطلبات الفندق بعد.'))}</p>}
    <h3 id="dc-feed-title">{t(l('Sample event feed', 'أحداث نموذجية'))}</h3>
    <p>{t(l('Fixed examples from the independent service and partner journeys.', 'أمثلة ثابتة من رحلات الخدمات والشركاء المستقلة.'))}</p>
    <ol>{rows.map(({ Icon, label, time, ref, status }) => <li key={ref}>
      <span className="dc-feed-icon"><Icon size={18} aria-hidden="true" /></span><div><strong>{t(label)}</strong><small><bdi>{ref}</bdi> · <bdi>{time}</bdi></small></div><StatusChip status={status} />
    </li>)}</ol>
  </section>;
}

type PanelTab = 'context' | 'journeys' | 'feed';

export default function DemoController() {
  const { t } = useLocale();
  const { profile, setProfileId } = useUI();
  const guestContext = useJourneyContext();
  const {inspection,setInspection,viewport,setViewport}=usePresentation();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PanelTab>('context');
  const [journeyId, setJourneyId] = useState('towels');
  const lastJourney = useRef('towels');
  const [confirmReset, setConfirmReset] = useState(false);
  const [launcherSlot, setLauncherSlot] = useState<HTMLElement | null>(null);
  const journey = getJourney(journeyId);
  const root = location.pathname.split('/')[1];
  const persona = Object.prototype.hasOwnProperty.call(personaPaths, root) ? root as Persona : undefined;
  const isGuest = persona === 'guest';
  const guestParams = new URLSearchParams(location.search);
  const guestRoom = profile.rooms.includes(guestParams.get('room') || '') ? guestParams.get('room')! : profile.room;
  const guestStay = guestParams.get('stay');
  const guestStayLabel = guestStay === 'inactive' ? l('Inactive stay preview', 'معاينة إقامة غير نشطة') : guestStay === 'expired' ? l('Expired stay preview', 'معاينة إقامة منتهية') : guestStay === 'error' ? l('Access error preview', 'معاينة خطأ في الوصول') : l('Illustrative stay only', 'إقامة توضيحية فقط');
  const activeJourneyId = root === 'demo' || root === 'scenarios' ? guestParams.get('journey') : location.state?.demoJourney;
  const activeJourneyState = { ...(journeys.some(item => item.id === activeJourneyId) ? { demoJourney: activeJourneyId } : {}), demoGuestContext: guestContext };
  const hasGuestNav = isGuest && !['/guest', '/guest/', '/guest/activate'].includes(location.pathname);
  const roleLabel = persona ? t(presentationLabels[presentationDestination(location.pathname) ?? persona]) : root === 'demo' || root === 'scenarios' ? t(l('Guided demo', 'العرض الموجّه')) : t(copy.showcase);
  // Persona shells may offer an explicit header slot. The drawer stays global;
  // docking only its trigger keeps operation controls clear of an overlay.
  useEffect(() => {
    const syncSlot = () => setLauncherSlot(document.querySelector<HTMLElement>('[data-demo-launcher-slot]'));
    syncSlot();
    const observer = new MutationObserver(syncSlot);
    observer.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root]);
  useEffect(() => {
    const incoming = root === 'demo' || root === 'scenarios'
      ? new URLSearchParams(location.search).get('journey') ?? 'towels'
      : (location.state as { demoJourney?: unknown } | null)?.demoJourney;
    if (typeof incoming === 'string' && journeys.some(item => item.id === incoming)) lastJourney.current = incoming;
  }, [root, location.search, location.state]);
  function close() {
    setOpen(false);
    setConfirmReset(false);
  }
  function openController() {
    setJourneyId(lastJourney.current);
    setTab('context');
    setOpen(true);
  }
  function chooseJourney(id: string) {
    lastJourney.current = id;
    setJourneyId(id);
  }
  function resetPresentation() {
    resetCommerce();
    setProfileId('dead-sea');
    setInspection(false);
    setViewport('390');
    chooseJourney('towels');
    setTab('context');
    close();
    navigate('/', { replace: true });
  }
  function changeGuestContext(key:'room'|'stay',value:string){
    const next=new URLSearchParams(location.search);next.set(key,value);
    navigate({pathname:location.pathname,search:'?'+next.toString(),hash:location.hash},{replace:true,state:location.state});
  }
  const dock = launcherSlot?.isConnected ? launcherSlot : null;
  const trigger = <button type="button" className={'dc-launcher' + (hasGuestNav ? ' dc-launcher--guest' : '') + (persona ? ' dc-launcher--persona' : '') + (dock ? ' dc-launcher--docked' : '')} data-testid="demo-controller-trigger" aria-label={t(l('Open demo controller', 'افتح أدوات العرض'))} title={t(l('Demo tools', 'أدوات العرض'))} aria-haspopup="dialog" aria-expanded={open} onClick={openController}>
      <SlidersHorizontal size={19} aria-hidden="true" /><span>{t(l('Demo tools', 'أدوات العرض'))}</span>
    </button>;
  return <>
    {dock ? createPortal(trigger, dock) : trigger}
    <Drawer open={open} onClose={close} title={t(l('Presentation tools', 'أدوات العرض'))} className="dc-drawer">
      {open && <div className="dc-panel">
        <div className="dc-panel-tabs" role="group" aria-label={t(l('Demo controller section', 'قسم أدوات العرض'))}>
          {([
            ['context', l('Context', 'السياق')],
            ['journeys', l('Journeys', 'المسارات')],
            ['feed', l('Sample feed', 'أحداث نموذجية')],
          ] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setConfirmReset(false); }} data-testid={'demo-tab-' + id}>{t(label)}</button>)}
        </div>
        {tab === 'context' && <div className="dc-panel-context">
          <div className="dc-current-role"><span>{t(l('Viewing', 'تعرض الآن'))}</span><strong>{roleLabel}</strong></div>
          <section className="dc-inspection-settings" aria-label={t(l('Presentation mode', 'وضع العرض'))}>
            <button type="button" className="dc-inspection-toggle" aria-pressed={inspection} data-testid="presentation-inspection-toggle" onClick={()=>setInspection(!inspection)}>
              <span><strong>{t(l('Inspection mode', 'وضع الفحص'))}</strong><small>{t(inspection?l('Review controls visible', 'أدوات المراجعة ظاهرة'):l('Review controls hidden', 'أدوات المراجعة مخفية'))}</small></span><span className="dc-switch-track" aria-hidden="true"><i/></span>
            </button>
            {inspection&&<div className="dc-inspection-fields">
              <label className="dc-select-label"><span>{t(l('Phone viewport', 'حجم الهاتف'))}</span><select className="ji-input" data-testid="guest-device-size" value={viewport} onChange={e=>setViewport(e.target.value as PresentationViewport)}><option value="390">390 × 844</option><option value="360">360 × 800</option><option value="393">393 × 852</option></select></label>
              {isGuest&&<><label className="dc-select-label"><span>{t(l('Room', 'الغرفة'))}</span><select className="ji-input" data-testid="presentation-room" value={guestRoom} onChange={e=>changeGuestContext('room',e.target.value)}>{profile.rooms.map(room=><option key={room} value={room}>{room}</option>)}</select></label><label className="dc-select-label"><span>{t(l('Stay context', 'سياق الإقامة'))}</span><select className="ji-input" data-testid="presentation-stay" value={guestStay||'active'} onChange={e=>changeGuestContext('stay',e.target.value)}><option value="active">{t(l('Active', 'نشطة'))}</option><option value="inactive">{t(l('Inactive', 'غير نشطة'))}</option><option value="expired">{t(l('Expired', 'منتهية'))}</option><option value="error">{t(l('Access error', 'خطأ في الوصول'))}</option></select></label></>}
            <Link className="dc-review-link" to="/design-system" onClick={close}>{t(l('Design system & component review', 'نظام التصميم ومراجعة المكونات'))}<DirectionArrow /></Link></div>}
          </section>
          <section className="dc-panel-section" aria-labelledby="dc-context-title">
            <h3 id="dc-context-title">{t(l('Presentation context', 'سياق العرض'))}</h3>
            <div className="dc-panel-control"><span>{t(copy.profile)}</span><EntitySwitcher /></div>
            <div className="dc-panel-control"><span>{t(copy.language)}</span><LanguageSwitcher /></div>
            <div className="dc-panel-control"><span>{t(l('Appearance', 'المظهر'))}</span><ThemeSwitcher /></div>
            <dl className="dc-context-list">
              <div><dt>{t(l('Selected property', 'الفندق المختار'))}</dt><dd>{t(profile.name)}</dd></div>
              <div><dt>{t(l('Location', 'الموقع'))}</dt><dd>{t(profile.location)}</dd></div>
              {(isGuest || persona === 'hotel' || !persona) && <div><dt>{t(l('Sample room', 'غرفة نموذجية'))}</dt><dd><bdi>{isGuest ? guestRoom : sampleRefs.room}</bdi></dd></div>}
              {(isGuest || persona === 'hotel') && <div><dt>{t(l('Stay context', 'سياق الإقامة'))}</dt><dd>{t(isGuest ? guestStayLabel : l('Illustrative stay only', 'إقامة توضيحية فقط'))}</dd></div>}
              {persona === 'restaurant' && <div><dt>{t(l('Example eligible branch', 'فرع مؤهل نموذجي'))}</dt><dd>{t(profile.branches[0].name)}</dd></div>}
              {persona === 'merchant' && <div><dt>{t(l('Example delivery point', 'نقطة تسليم نموذجية'))}</dt><dd>{t(l('Hotel reception', 'استقبال الفندق'))}</dd></div>}
            </dl>
            <p className="dc-panel-hint">{t(l('Context is a presentation preference, not authentication or a live stay.', 'السياق تفضيل للعرض، وليس مصادقة أو إقامة فعلية.'))}</p>
          </section>
          <section className="dc-panel-section" aria-labelledby="dc-persona-title">
            <h3 id="dc-persona-title">{t(l('Switch experience', 'بدّل التجربة'))}</h3>
            <div className="dc-persona-links">
              {presentationRoutes.map(route => <Link key={route.id} to={route.to} state={route.id === 'guest' && isGuest ? location.state : activeJourneyState} onClick={close} aria-current={location.pathname !== '/' && presentationDestination(location.pathname) === route.id ? 'page' : undefined}>{t(presentationLabels[route.id])}<ArrowUpRight size={17} aria-hidden="true" className="dc-up-arrow" /></Link>)}
              <Link to="/" onClick={close} aria-current={!persona && root === '' ? 'page' : undefined}>{t(copy.showcase)}<ArrowUpRight size={17} aria-hidden="true" className="dc-up-arrow" /></Link>
            </div>
          </section>
          <ClockControls/>
        </div>}
        {tab === 'journeys' && <section className="dc-panel-section dc-panel-journeys" aria-labelledby="dc-panel-journeys-title">
          <h3 id="dc-panel-journeys-title">{t(l('Choose a guided journey', 'اختر مساراً موجّهاً'))}</h3>
          <label className="dc-select-label"><span>{t(l('Scenario', 'السيناريو'))}</span><select className="ji-input" value={journeyId} onChange={e => chooseJourney(e.target.value)} data-testid="demo-scenario-select"><optgroup label={t(l('Original journeys','المسارات الأصلية'))}>{legacyJourneys.map(item => <option key={item.id} value={item.id}>{t(item.title)}</option>)}</optgroup><optgroup label={t(l('Promotions & hotel dining','العروض ومطاعم الفندق'))}>{phase02Journeys.map(item => <option key={item.id} value={item.id}>{t(item.title)}</option>)}</optgroup></select></label>
          <div className="dc-panel-sample"><strong><JourneySample journey={journey} /></strong>{journey.reference && <bdi className="ji-mono">{journey.reference}</bdi>}<p>{t(journey.phase02 ? l('Complete each step and keep the same room and property. Orders and promotion changes carry across screens.', 'أكمل كل خطوة مع إبقاء الغرفة والفندق نفسيهما. تستمر الطلبات وتغييرات العروض بين الشاشات.') : l('Each step is an independent screen preview.', 'كل خطوة معاينة مستقلة لشاشة.'))}</p></div>
          {journey.phase02 && <ClockControls journey={journey}/>}
          <JourneySteps journey={journey} compact onNavigate={close} />
          <Link className="ji-button ji-button--secondary" to={'/demo?journey=' + journey.id} state={activeJourneyState} onClick={close}>{t(l('Open full guide', 'افتح الدليل الكامل'))}<DirectionArrow /></Link>
        </section>}
        {tab === 'feed' && <SampleFeed />}
        <div className="dc-panel-footer">
          <Link to={'/demo?journey=' + journey.id} state={activeJourneyState} onClick={close} className="ji-button ji-button--secondary"><Compass size={18} aria-hidden="true" />{t(l('Guided demo', 'العرض الموجّه'))}</Link>
          {!confirmReset && <Button variant="ghost" icon={RotateCcw} onClick={() => setConfirmReset(true)} data-testid="demo-reset-request">{t(l('Reset presentation', 'إعادة ضبط العرض'))}</Button>}
          {confirmReset && <section className="dc-reset-confirm" aria-labelledby="dc-reset-title">
            <h3 id="dc-reset-title">{t(l('Reset presentation?', 'إعادة ضبط العرض؟'))}</h3>
            <p>{t(l('Return to the showcase and default property, reset the selected journey, and restore both hotels’ original commerce data. This clears simulated dining orders, carts, campaign interactions and saved hotel commerce edits. Language is kept; independent sample journeys are unchanged.', 'العودة إلى الواجهة التعريفية والفندق الافتراضي وإعادة ضبط المسار واستعادة بيانات التجارة الأصلية للفندقين. يمسح ذلك طلبات المطاعم والسلال وتفاعلات الحملات والتعديلات المحفوظة في المحاكاة. تبقى اللغة وأمثلة الشركاء المستقلة كما هي.'))}</p>
            <div><Button variant="secondary" onClick={() => setConfirmReset(false)}>{t(l('Cancel', 'إلغاء'))}</Button><Button onClick={resetPresentation} data-testid="demo-reset-confirm">{t(l('Reset presentation', 'إعادة ضبط العرض'))}</Button></div>
          </section>}
        </div>
      </div>}
    </Drawer>
  </>;
}
