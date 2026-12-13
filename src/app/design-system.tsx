import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BedDouble, Building2, CheckCircle2, ClipboardList, Gift, Grid2X2, HandPlatter, LayoutDashboard, Ticket, Timer, Users, Utensils } from 'lucide-react';
import { AppShell, Avatar, Badge, BrandMark, Breadcrumbs, Button, Card, ChartPanel, DataTable, Dialog, Drawer, EmptyState, ErrorState, FormField, Input, Menu, PageHeader, Pagination, PreviewNotice, QRPreview, SearchField, Select, Skeleton, StatCard, StatusChip, Tabs, Textarea, Timeline, Toast } from '@/components';
import type { NavItem } from '@/components';
import { useLocale, useUI } from '@/app/providers';
import { localized as l } from '@/i18n/shared';
import { sampleGift, sampleRefs, sampleService, sampleVoucher } from '@/fixtures/shared';
import { formatMoney } from '@/lib/format';
import './design-system.css';

const nav: NavItem[] = [
  { to: '/design-system', label: l('Foundation overview', 'نظرة عامة'), icon: LayoutDashboard, end: true },
  { to: '/hotel/requests', label: l('Service requests', 'طلبات الخدمات'), icon: ClipboardList },
  { to: '/hotel/rooms', label: l('Rooms & stays', 'الغرف والإقامات'), icon: BedDouble },
  { to: '/hotel/partners', label: l('Partner network', 'شبكة الشركاء'), icon: Building2 },
  { to: '/hotel/team', label: l('Team', 'الفريق'), icon: Users },
];

const sampleRows = [
  { ref: sampleRefs.request, title: sampleService.service, room: sampleRefs.room, status: sampleService.status, type: l('Hotel request', 'طلب فندقي') },
  { ref: sampleRefs.voucher, title: sampleVoucher.offer, room: '—', status: sampleVoucher.status, type: l('Dining voucher', 'قسيمة مطعم') },
  { ref: sampleRefs.order, title: sampleGift.product, room: sampleRefs.room, status: sampleGift.status, type: l('Gift order', 'طلب هدية') },
];
const colors = [
  { name: l('Near Black', 'أسود فاحم'), variable: '--color-near-black', hex: '#161616', role: l('Primary ink and action', 'النص والإجراء الأساسيان') },
  { name: l('Sand', 'رملي'), variable: '--color-sand', hex: '#D3C3B9', role: l('Light identity and inverse text', 'الهوية الفاتحة والنص المعكوس') },
  { name: l('Slate', 'أردوازي'), variable: '--color-slate', hex: '#3D4D55', role: l('Secondary ink and surfaces', 'النص والأسطح الثانوية') },
  { name: l('Greige', 'رمادي دافئ'), variable: '--color-greige', hex: '#A79E9C', role: l('Quiet borders and dividers', 'الحدود والفواصل الهادئة') },
  { name: l('Bronze', 'برونزي'), variable: '--color-bronze', hex: '#B58863', role: l('Small deliberate accents', 'لمسات صغيرة ومدروسة') },
  { name: l('Navy', 'كحلي'), variable: '--color-navy', hex: '#102A36', role: l('Focus and information', 'التركيز والمعلومات') },
];
const typeSamples = [
  { id: 'heading', label: l('Heading · 600', 'العناوين · 600'), weight: 600, sample: l('A stay with thoughtful details.', 'إقامة بتفاصيل مدروسة.') },
  { id: 'interface', label: l('Interface · 500', 'الواجهة · 500'), weight: 500, sample: l('Room access and service requests', 'دخول الغرفة وطلبات الخدمات') },
  { id: 'body', label: l('Body · 400', 'المتن · 400'), weight: 400, sample: l('Clear information for every part of the stay.', 'معلومات واضحة لكل تفاصيل الإقامة.') },
  { id: 'caption', label: l('Caption · 300', 'التعليق · 300'), weight: 300, sample: l('Hotel services and dining', 'خدمات الفندق والمطاعم') },
];
export function DesignSystemPage() {
  const { t, locale } = useLocale();
  const { profile } = useUI();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [utilityPage, setUtilityPage] = useState(1);
  const [showToast, setShowToast] = useState(false);
  const rows = sampleRows.filter(row => (filter === 'all' || row.status === filter) && (row.ref + ' ' + t(row.title)).toLowerCase().includes(query.toLowerCase()));
  const text = (en: string, ar: string) => locale === 'en' ? en : ar;
  return <AppShell persona="hotel" nav={nav} className="ds-shell">
    <PageHeader title={text('A considered foundation', 'أساس صُمّم بعناية')} eyebrow={text('JIWAR · Design system / 01', 'جِوار · نظام التصميم / 01')} subtitle={text('Internal review of the common language behind every guest and operator experience.', 'مراجعة داخلية للغة المشتركة وراء تجربة النزيل وفرق التشغيل.')} actions={<><Button variant="secondary" onClick={() => setDrawer(true)}>{text('Inspect details', 'معاينة التفاصيل')}</Button><Button icon={Grid2X2} onClick={() => setDialog(true)}>{text('Preview dialog', 'معاينة نافذة')}</Button></>} />
    <div className="ds-grid">
      <section className="ds-guest" aria-label={text('Guest composition', 'تكوين واجهة النزيل')}>
        <div className="ds-guest-top"><BrandMark lockup="horizontal" responsive /><Badge>{text('Guest concept', 'تصور النزيل')}</Badge></div>
        <div className="ds-hero">
          <div className="ds-hero-art" aria-hidden="true" />
          <div className="ds-hero-copy"><p>{t(profile.location)} <span>·</span> {text('Room', 'غرفة')} <bdi>{profile.room}</bdi></p>
            <h2 className="ji-display">{text('Make the stay yours.', 'اجعل إقامتك كما تحب.')}</h2>
            <p>{text('Everything you need, a little closer.', 'كل ما تحتاجه، أقرب إليك.')}</p>
          </div>
        </div>
        <div className="ds-guest-services">
          {([{ Icon: HandPlatter, label: l('Hotel services', 'خدمات الفندق'), to: '/guest/services' }, { Icon: Utensils, label: l('Dining', 'المطاعم'), to: '/guest/dining' }, { Icon: Gift, label: l('Occasions', 'المناسبات'), to: '/guest/occasions' }]).map(({Icon, label, to}) => <Link key={to} to={to} className="ds-guest-tile"><Icon size={22} aria-hidden="true"/><span>{t(label)}</span></Link>)}
        </div>
        <div className="ds-guest-footer"><span>{text('Guest experience · UI composition', 'تجربة النزيل · تكوين الواجهة')}</span><ArrowRight className="ji-directional" size={17} aria-hidden="true" /></div>
      </section>
      <Card className="ds-foundation">
        <div className="ji-eyebrow">{text('Visual language', 'اللغة البصرية')}</div>
        <h2 className="ds-display ji-display">{text('Quiet confidence.', 'أناقة هادئة.')}</h2>
        <p className="ji-muted">{text('The warmth of a private resort, with the clarity of a well-run front desk.', 'دفء المنتجع ووضوح العمل المنظم في الاستقبال.')}</p>
        <div className="ds-colors">{colors.map(color => <div key={color.variable}><span className="ds-swatch" style={{background: 'var(' + color.variable + ')'}}/><strong>{t(color.name)}</strong><bdi className="ji-mono">{color.hex}</bdi><small>{t(color.role)}</small></div>)}</div>
        <div className="ds-theme-samples" aria-label={text('Theme canvases', 'خلفيات الثيمات')}>
          <div className="ds-theme-sample"><span className="ds-swatch" style={{ background: '#F5F4F0' }}/><strong>{text('Light · Warm Sand', 'فاتح · رملي دافئ')}</strong><span>#F5F4F0</span></div>
          <div className="ds-theme-sample"><span className="ds-swatch" style={{ background: '#101B25' }}/><strong>{text('Dark · Deep Navy', 'داكن · كحلي عميق')}</strong><span>#101B25</span></div>
        </div>
        <div className="ds-type">
          <div><span className="ds-type-label">{text('Alexandria · Display / 600', 'الإسكندرية · عناوين / 600')}</span><span className="ji-display ds-type-display">{text('Welcome to the coast.', 'أهلاً بك على الساحل.')}</span></div>
          <div className="ds-type-samples">{typeSamples.map(sample => <div className="ds-type-sample" key={sample.id}><span className="ds-type-label">{t(sample.label)}</span><p style={{fontWeight:sample.weight}}>{t(sample.sample)}</p></div>)}</div>
        </div>
      </Card>
      <section className="ds-ops ji-section">
        <div className="ds-section-heading"><div><div className="ji-eyebrow">{text('Operations composition', 'تكوين واجهة التشغيل')}</div><h2>{text('At a glance', 'نظرة سريعة')}</h2></div><Badge>{text('Example records', 'سجلات نموذجية')}</Badge></div>
        <div className="ds-stats">
          <StatCard label={text('Service request', 'طلب الخدمة')} value="01" detail={text('Extra towels ×2', 'مناشف إضافية ×2')} icon={ClipboardList} />
          <StatCard label={text('Dining offer', 'عرض المطعم')} value="15%" detail={text('Sample voucher', 'قسيمة نموذجية')} icon={Ticket} />
          <StatCard label={text('Gift value', 'قيمة الهدية')} value={formatMoney(sampleGift.priceMinor, locale)} detail={text('Rose Atelier', 'روز أتيليه')} icon={Gift} />
        </div>
        <Card className="ds-activity"><div className="ds-section-heading"><h3>{text('Illustrative activity', 'نشاط توضيحي')}</h3><Button size="sm" variant="ghost" onClick={() => setDrawer(true)}>{text('View details', 'عرض التفاصيل')}<ArrowRight className="ji-directional" size={16}/></Button></div>
          <div className="ds-filters"><Tabs items={[{value:'all',label:text('All','الكل')},{value:'pending',label:text('Pending','قيد الانتظار')},{value:'issued',label:text('Issued','صادرة')},{value:'preparing',label:text('Preparing','قيد التجهيز')}]} value={filter} onChange={setFilter}/><SearchField value={query} onChange={e => setQuery(e.target.value)} placeholder={text('Search records','بحث في السجلات')}/></div>
          <DataTable label={text('Sample operations','عمليات نموذجية')} rows={rows} rowKey={r=>r.ref} columns={[
            {key:'ref',header:text('Reference','المرجع'),cell:r=><bdi className="ji-mono">{r.ref}</bdi>},
            {key:'title',header:text('Activity','النشاط'),cell:r=><div><strong>{t(r.title)}</strong><div className="ji-muted">{t(r.type)}</div></div>},
            {key:'room',header:text('Room','غرفة'),cell:r=><bdi>{r.room}</bdi>},
            {key:'status',header:text('Status','الحالة'),cell:r=><StatusChip status={r.status}/>},
          ]} empty={<EmptyState title={text('No matching records','لا توجد سجلات مطابقة')} description={text('Try a different search or filter.','جرّب بحثاً أو تصفية مختلفة.')}/>} />
        </Card>
      </section>
      <Card className="ds-states ji-section"><div className="ji-eyebrow">{text('Shared states','الحالات المشتركة')}</div><h2>{text('Clear at every step','وضوح في كل خطوة')}</h2>
        <div className="ji-row"><StatusChip status="pending"/><StatusChip status="in_progress"/><StatusChip status="completed"/><StatusChip status="rejected"/><StatusChip status="expired"/></div>
        <div className="ds-divider"/>
        <Timeline items={[{id:'1',title:text('Request example','مثال طلب'),detail:text('Room 412 · Housekeeping','غرفة 412 · التدبير الفندقي'),tone:'success',time:'10:24'},{id:'2',title:text('Awaiting response','بانتظار الرد'),detail:text('Illustrative status','حالة توضيحية'),tone:'warning',current:true,time:'10:25'}]}/>
        <FormField label={text('Example input','حقل نموذجي')} htmlFor="ds-example" hint={text('Local input preview only.','معاينة حقل محلية فقط.')}><input id="ds-example" placeholder={text('Add a note','أضف ملاحظة')}/></FormField>
        <div className="ji-row"><Button variant="secondary" onClick={() => setDialog(true)}>{text('Secondary','ثانوي')}</Button><Button disabled>{text('Disabled','غير متاح')}</Button></div>
        <PreviewNotice />
      </Card>
      <details className="ds-utilities" data-testid="foundation-utilities">
        <summary>{text('Utility components · inspect more states', 'مكونات إضافية · معاينة المزيد من الحالات')}</summary>
        <div className="ds-utility-grid">
          <ChartPanel title={text('Example activity mix','مزيج نشاط نموذجي')} subtitle={text('Three records shown above','السجلات الثلاثة أعلاه')} data={sampleRows.map(r=>({id:r.ref,label:t(r.type),value:1}))}/>
          <Card className="ji-stack"><div className="ji-row"><Avatar initials={text('AM','أم')}/><strong>{text('Demo team member','عضو فريق تجريبي')}</strong></div><Breadcrumbs items={[{label:text('Showcase','الواجهة التعريفية'),to:'/'},{label:text('Design system','نظام التصميم')}]}/><Menu label={text('Preview options','خيارات المعاينة')}><Button variant="ghost" onClick={()=>setDrawer(true)}>{text('Open details','فتح التفاصيل')}</Button><Button variant="ghost" onClick={()=>setShowToast(true)}>{text('Show preview notice','عرض إشعار المعاينة')}</Button></Menu>{showToast&&<Toast title={text('Preview notice','إشعار المعاينة')} description={text('Only the local UI was updated.','تم تحديث واجهة العرض المحلية فقط.')} onDismiss={()=>setShowToast(false)}/>}<Pagination page={utilityPage} pageCount={3} onChange={setUtilityPage}/></Card>
          <Card className="ji-stack"><FormField label={text('Reference','المرجع')} htmlFor="utility-ref"><Input id="utility-ref" placeholder={sampleRefs.request}/></FormField><FormField label={text('Selection','اختيار')} htmlFor="utility-select"><Select id="utility-select"><option>{text('Example option','خيار نموذجي')}</option><option>{text('Alternative','بديل')}</option></Select></FormField><FormField label={text('Notes','ملاحظات')} htmlFor="utility-note"><Textarea id="utility-note" placeholder={text('Optional note','ملاحظة اختيارية')}/></FormField></Card>
          <Card className="ji-stack"><QRPreview/><ErrorState title={text('Example error state','حالة خطأ نموذجية')} description={text('No live system is connected.','لا يوجد نظام فعلي متصل.')}/><p className="ji-muted">{text('Loading placeholder illustration','رسم توضيحي لحالة التحميل')}</p><Skeleton style={{width:'80%'}}/><Skeleton style={{width:'50%'}}/></Card>
        </div>
      </details>
    </div>
    {dialog && <Dialog open onClose={() => setDialog(false)} title={text('Review your selection','راجع اختيارك')} description={text('A native modal with keyboard support.','نافذة تدعم لوحة المفاتيح.')} footer={<><Button variant="secondary" onClick={() => { setDialog(false); setDrawer(true); }}>{text('Inspect details instead','معاينة التفاصيل بدلاً من ذلك')}</Button><Button onClick={() => setDialog(false)} icon={CheckCircle2}>{text('Close preview','إغلاق المعاينة')}</Button></>}><PreviewNotice/><p className="ds-dialog-note">{text('This interaction shows the presentation layer only. No service request is created.', 'يعرض هذا التفاعل واجهة العرض فقط. لا يُنشئ طلب خدمة.')}</p></Dialog>}
    <Drawer open={drawer} onClose={() => setDrawer(false)} title={text('Request detail preview','معاينة تفاصيل الطلب')} description={<bdi>{sampleRefs.request}</bdi>}>
      <div className="ji-stack"><Card><div className="ji-row"><Timer size={20}/><StatusChip status="pending"/></div><h2>{t(sampleService.service)} ×2</h2><p className="ji-muted">{t(profile.shortName)} · {text('Room','غرفة')} <bdi>{profile.room}</bdi></p></Card><PreviewNotice/></div>
    </Drawer>
  </AppShell>;
}
