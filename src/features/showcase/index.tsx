import { useSearchParams, Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight, BedDouble, Building2, ConciergeBell, Gift, Ticket, Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLocale, useUI } from '@/app/providers';
import { guestPresentationHref } from '@/app/guest-presentation';
import { Badge, BrandMark, LanguageSwitcher, LegalFooterLinks, PresentationNav, StatusChip, ThemeSwitcher } from '@/components';
import { sampleRefs, sampleService, sampleGift, sampleVoucher } from '@/fixtures/shared';
import { localized as l, presentationLabels, presentationRoutes, type PresentationDestination } from '@/i18n/shared';
import { formatMoney, formatNumber } from '@/lib/format';
import type { LocalizedText } from '@/types';
import { journeys } from '../demo-controller/scenarios';
import './showcase.css';

type Experience = { id: PresentationDestination; icon: LucideIcon; description: LocalizedText; heading: LocalizedText; detail: LocalizedText };
const experiences: readonly Experience[] = [
  { id: 'arrival', icon: Building2, description: l('A welcoming first moment.', 'لحظة ترحيب أولى.'), heading: l('Begin your stay with ease.', 'ابدأ إقامتك بكل سهولة.'), detail: l('Welcome, room access and stay details in one experience.', 'الترحيب والدخول وتفاصيل الإقامة في تجربة واحدة.') },
  { id: 'guest', icon: BedDouble, description: l('The stay, made personal.', 'إقامة بطابع شخصي.'), heading: l('Everything within reach.', 'كل ما تحتاجه بجوارك.'), detail: l('Hotel services, local dining and gifts together in a hotel-branded concierge.', 'خدمات الفندق والمطاعم القريبة والهدايا في بوابة تحمل هوية الفندق.') },
  { id: 'hotel', icon: Building2, description: l('The details behind a great stay.', 'التفاصيل وراء إقامة مميزة.'), heading: l('A calmer service desk.', 'مكتب خدمات أكثر تنظيماً.'), detail: l('Give hotel teams their own request queues, department views and guest context.', 'طوابير طلبات خاصة بفرق الفندق وواجهات للأقسام وسياق النزيل.') },
  { id: 'restaurant', icon: Utensils, description: l('A new seat at the table.', 'مقاعد جديدة على المائدة.'), heading: l('Local dining, independently run.', 'مطاعم قريبة بإدارة مستقلة.'), detail: l('Explore offer management, branch eligibility and separate cashier verification and redemption.', 'استكشف إدارة العروض وأهلية الفروع والتحقق والاستعمال المنفصلين.') },
  { id: 'cashier', icon: Ticket, description: l('A clear voucher check.', 'تحقق واضح من القسيمة.'), heading: l('Confidence at the counter.', 'ثقة عند الكاشير.'), detail: l('Check eligibility and review the separate redemption outcome.', 'تحقق من الأهلية وراجع نتيجة استخدام القسيمة المنفصلة.') },
  { id: 'merchant', icon: Gift, description: l('Thoughtful moments, delivered.', 'لحظات مميزة حتى التسليم.'), heading: l('A studio for every occasion.', 'استوديو لكل مناسبة.'), detail: l('An independent merchant catalog and fulfillment queue for gifts and celebrations.', 'كتالوج مستقل للمتجر وطابور تنفيذ للهدايا والمناسبات.') },
];

const Arrow = () => <ArrowRight size={18} aria-hidden="true" className="ji-directional" />;

function ExampleInterface({ id }: { id: PresentationDestination }) {
  const { locale, t } = useLocale();
  const { profile, profileId } = useUI();
  if (id === 'arrival') return <div className="sc-example-ops">
    <div className="sc-example-head"><span>{t(profile.shortName)}</span><Badge>{t(l('Arrival', 'الوصول'))}</Badge></div>
    <div className="sc-example-queue"><div className="sc-example-ticket"><span className="sc-example-icon"><BedDouble size={25} aria-hidden="true" /></span><div><small>{t(l('Room', 'غرفة'))} <bdi>{profile.room}</bdi></small><strong>{t(l('Welcome to the resort', 'أهلاً بك في المنتجع'))}</strong><span>{t(profile.location)}</span></div></div></div>
  </div>;
  if (id === 'guest') return <div className="sc-example-guest">
    <div className="sc-mini-image">
      {profileId === 'dead-sea' && <figure className="sc-mini-photo">
        <img src="/images/hilton-preview/sunset-mobile.webp" srcSet="/images/hilton-preview/sunset-mobile.webp 900w, /images/hilton-preview/sunset.webp 2400w" sizes="(max-width: 819px) 90vw, 40vw" width={900} height={599} loading="lazy" decoding="async" alt={t(l('Sunset over the Dead Sea from the Hilton resort terrace', 'غروب الشمس فوق البحر الميت من تراس منتجع هيلتون'))} data-asset-kind="hilton-property-reference" />
        <figcaption>{t(l('Sunset Terrace · Hilton official gallery', 'تراس الغروب · معرض هيلتون الرسمي'))}</figcaption>
      </figure>}
      <div className="sc-mini-image-copy"><span>{t(profile.shortName)}</span><strong>{t(l('Your stay, your way.', 'إقامتك كما تحب.'))}</strong></div>
    </div>
    <div className="sc-example-guest-grid">
      {[
        { Icon: ConciergeBell, name: l('Hotel services', 'خدمات الفندق'), to: '/guest/services' },
        { Icon: Utensils, name: l('Dining & offers', 'المطاعم والعروض'), to: '/guest/dining' },
        { Icon: Gift, name: l('Gifts & occasions', 'الهدايا والمناسبات'), to: '/guest/occasions' },
      ].map(({ Icon, name, to }) => <Link key={to} to={guestPresentationHref(to)}><Icon size={22} aria-hidden="true" /><strong>{t(name)}</strong></Link>)}
    </div>
  </div>;
  if (id === 'hotel') return <div className="sc-example-ops">
    <div className="sc-example-head"><span>{t(l('Request desk', 'مكتب الطلبات'))}</span><Badge tone="neutral">{t(l('Housekeeping', 'التدبير الفندقي'))}</Badge></div>
    <div className="sc-example-queue">
      <div className="sc-example-ticket"><span className="sc-example-icon"><ConciergeBell size={25} aria-hidden="true" /></span><div><small><bdi>{sampleRefs.request}</bdi> · {t(l('Room', 'غرفة'))} <bdi>{sampleRefs.room}</bdi></small><strong>{t(sampleService.service)} ×{formatNumber(sampleRefs.towelsQuantity, locale)}</strong><span>{t(l('Housekeeping', 'التدبير الفندقي'))}</span></div><StatusChip status="pending" /></div>
      <div className="sc-example-progress"><span className="sc-example-progress-current">{t(l('Pending', 'قيد الانتظار'))}</span><span>{t(l('Accepted', 'مقبول'))}</span><span>{t(l('Completed', 'مكتمل'))}</span></div>
    </div>
  </div>;
  if (id === 'restaurant' || id === 'cashier') return <div className="sc-example-voucher">
    <div><span>{t(profile.restaurant)}</span><strong><bdi>{sampleRefs.discountPercent}%</bdi></strong><span>{t(sampleVoucher.offer)}</span></div>
    <div className="sc-example-voucher-code"><div><small>{t(l('Voucher reference', 'مرجع القسيمة'))}</small><strong className="ji-mono"><bdi>{sampleRefs.voucher}</bdi></strong></div><StatusChip status="issued" /></div>
    <p>{t(l('Validation and redemption are separate steps.', 'التحقق والاستعمال خطوتان منفصلتان.'))}</p>
  </div>;
  if (id === 'merchant') return <div className="sc-example-ops">
    <div className="sc-example-head"><span>{t(profile.merchant)}</span><Badge>{t(l('Gift order', 'طلب هدية'))}</Badge></div>
    <div className="sc-example-queue">
      <div className="sc-example-ticket"><span className="sc-example-icon sc-example-icon--gift"><Gift size={25} aria-hidden="true" /></span><div><small><bdi>{sampleRefs.order}</bdi></small><strong>{t(sampleGift.product)}</strong><span>{t(l('Reception delivery', 'التسليم في الاستقبال'))}</span></div><strong className="sc-example-price"><bdi>{formatMoney(sampleRefs.giftPriceMinor, locale)}</bdi></strong></div>
      <div className="sc-example-progress"><span className="sc-example-progress-current">{t(l('Pending', 'قيد الانتظار'))}</span><span>{t(l('Preparing', 'قيد التجهيز'))}</span><span>{t(l('Delivered', 'تم التسليم'))}</span></div>
    </div>
  </div>;
  return null;
}

export default function Showcase() {
  const { t, locale } = useLocale();
  const [params, setParams] = useSearchParams();
  const selected = experiences.find(item => item.id === params.get('experience')) ?? experiences.find(item => item.id === 'guest')!;
  function selectExperience(id: PresentationDestination) {
    const next = new URLSearchParams(params);
    if (id === 'guest') next.delete('experience');
    else next.set('experience', id);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  return <div className="sc-page">
    <a className="ji-skip" href="#showcase-main">{t(l('Skip to content', 'انتقل إلى المحتوى'))}</a>
    <header className="sc-presentation-header"><div className="sc-header-inner">
      <Link to="/" aria-label="JIWAR"><BrandMark responsive /></Link>
      <PresentationNav />
      <div className="sc-header-tools"><ThemeSwitcher /><LanguageSwitcher /><span data-demo-launcher-slot /></div>
    </div></header>
    <main id="showcase-main">
      <div className="sc-opening">
      <section className="sc-arrival" aria-labelledby="showcase-title">
        <figure className="sc-arrival-visual">
          <img className="sc-hero-photo" src="/images/hilton-preview/pool.webp" srcSet="/images/hilton-preview/pool-mobile.webp 900w, /images/hilton-preview/pool.webp 2400w" sizes="100vw" width={2400} height={1597} alt={t(l('Hilton Dead Sea Resort & Spa hotel buildings, infinity pool, palms and Dead Sea horizon', 'مباني منتجع وسبا هيلتون البحر الميت والمسبح اللامتناهي والنخيل وأفق البحر الميت'))} loading="eager" fetchPriority="high" decoding="async" data-hotel-photo-slot="hero" data-asset-kind="hilton-property-reference" />
          <figcaption className="sc-property-credit"><span>{t(l('Hilton Dead Sea Resort & Spa', 'منتجع وسبا هيلتون البحر الميت'))}</span><a href="https://www.hilton.com/en/hotels/ammdshi-hilton-dead-sea-resort-and-spa/gallery/" target="_blank" rel="noreferrer">{t(l('Official gallery', 'المعرض الرسمي'))}<ArrowUpRight size={13} aria-hidden="true" /></a></figcaption>
        </figure>
        <div className="sc-arrival-copy sc-container">
          <div className="sc-arrival-identity">
            <span className="sc-hero-identity"><BrandMark variant="reversed" lockup="horizontal" /></span>
            <p className="sc-arrival-prospect">{t(l('Dead Sea · Sweimeh · Jordan', 'البحر الميت · السويمة · الأردن'))}</p>
            <h1 id="showcase-title" className="ji-display">{t(l('Hospitality, within reach.', 'الضيافة في متناول يدك'))}</h1>
          </div>
          <div className="sc-arrival-action">
            <p className="sc-arrival-lead">{t(l('Hotel services, dining and memorable moments — together in one seamless stay.', 'خدمات الفندق وتجارب الطعام واللحظات المميزة، في تجربة إقامة واحدة.'))}</p>
            <Link to={guestPresentationHref('/guest')} className="ji-button ji-button--primary ji-button--lg sc-arrival-cta" data-testid="showcase-enter-guest">{t(l('Begin your stay', 'ابدأ إقامتك'))}<Arrow /></Link>
          </div>
        </div>
      </section>
      <nav className="sc-secondary-nav sc-container" aria-label={t(l('Explore JIWAR', 'استكشف جِوار'))}><a href="#experiences">{t(l('Explore experiences', 'استكشف التجارب'))}<ArrowDown size={16} aria-hidden="true" /></a><a href="#network">{t(l('How it connects', 'كيف تتصل الأطراف'))}</a><Link to="/demo">{t(l('Guided journeys', 'المسارات الموجّهة'))}<Arrow /></Link></nav>
      </div>
      <section id="experiences" className="sc-experiences" aria-labelledby="experience-title">
        <div className="sc-container">
          <div className="sc-section-header">
            <div><p className="sc-section-label">{t(l('Explore the product', 'استكشف المنتج'))}</p><h2 className="ji-display" id="experience-title">{t(l('Six experiences, one stay.', 'ست تجارب لإقامة واحدة.'))}</h2></div>
            <p>{t(l('Step into the experience that matters to you. Each role has its own purpose, workspace and responsibilities.', 'ادخل إلى التجربة التي تهمك. لكل طرف هدفه وواجهة عمله ومسؤولياته الخاصة.'))}</p>
          </div>
          <div className="sc-experience-grid">
            <div className="sc-experience-list" role="group" aria-label={t(l('Choose an experience', 'اختر التجربة'))}>
              {experiences.map((exp) => {
                const Icon = exp.icon;
                const active = exp.id === selected.id;
                return <div className={'sc-role-row' + (active ? ' sc-role-row--active' : '')} key={exp.id}>
                  <button type="button" aria-pressed={active} aria-controls="sc-product-preview" onClick={() => selectExperience(exp.id)} data-testid={'showcase-preview-' + exp.id}>
                    <span className="sc-role-icon"><Icon size={22} aria-hidden="true" /></span><span><strong>{t(presentationLabels[exp.id])}</strong><small>{t(exp.description)}</small></span>
                  </button>
                  <Link to={presentationRoutes.find(route => route.id === exp.id)!.to} className="sc-role-link" aria-label={t(l('Open ', 'افتح ')) + t(presentationLabels[exp.id])} data-testid={exp.id === 'guest' ? 'showcase-secondary-guest' : 'showcase-enter-' + exp.id}><ArrowUpRight size={20} aria-hidden="true" className="sc-up-arrow" /></Link>
                </div>;
              })}
            </div>
            <div className="sc-experience-preview" id="sc-product-preview" aria-label={t(presentationLabels[selected.id])}>
              <div key={selected.id} className="sc-experience-preview-inner">
                <div className="sc-preview-meta"><BrandMark compact /><span>{t(presentationLabels[selected.id])}</span></div>
                <div className="sc-preview-copy"><h3 className="ji-display">{t(selected.heading)}</h3><p>{t(selected.detail)}</p></div>
                <ExampleInterface id={selected.id} />
                <Link to={presentationRoutes.find(route => route.id === selected.id)!.to} className="sc-preview-link">{t(selected.id === 'guest' ? l('Explore guest experience', 'استكشف تجربة النزيل') : l('Enter experience', 'ادخل إلى التجربة'))}<Arrow /></Link>
                {selected.id === 'guest' && <Link to="/guest/home" className="sc-native-link">{t(l('Open full screen instead', 'فتح بملء الشاشة بدلاً من ذلك'))}</Link>}
              </div>
            </div>
          </div>
        </div>
      </section>
      <section id="network" className="sc-network" aria-labelledby="network-title">
        <div className="sc-container sc-network-grid">
          <div className="sc-network-copy">
            <p className="sc-section-label">{t(l('Connected by JIWAR', 'جِوار يربط التجارب'))}</p>
            <h2 className="ji-display" id="network-title">{t(l('One guest experience. Three independent responsibilities.', 'تجربة نزيل واحدة، وثلاث مسؤوليات مستقلة.'))}</h2>
            <p>{t(l('The hotel handles its services, the restaurant handles its offers, and the merchant handles its gifts. JIWAR brings these experiences together.', 'الفندق ينفّذ خدماته، والمطعم يدير عروضه، والمتجر ينفّذ طلبات هداياه. يجمع جِوار هذه التجارب في مكان واحد.'))}</p>
            <Link to="/hotel/partners" className="sc-light-link">{t(l('Explore hotel partners', 'استكشف شركاء الفندق'))}<Arrow /></Link>
          </div>
          <div className="sc-diagram" aria-label={t(l('Guest connected to three independent providers through JIWAR', 'النزيل متصل بثلاث جهات مستقلة عبر جِوار'))}>
            <div className="sc-diagram-guest"><BedDouble size={22} aria-hidden="true" /><div><strong>{t(l('Hotel guest', 'نزيل الفندق'))}</strong><small>{t(l('One room-linked experience', 'تجربة مرتبطة بالغرفة'))}</small></div></div>
            <div className="sc-connector" aria-hidden="true" />
            <div className="sc-diagram-hub"><BrandMark compact variant="mono-slate" /><div><strong>JIWAR</strong><small>{t(l('Connected experiences', 'تجارب مترابطة'))}</small></div></div>
            <div className="sc-connector sc-connector--branch" aria-hidden="true" />
            <div className="sc-diagram-destinations">
              {[
                { Icon: Building2, title: l('Hotel', 'الفندق'), sub: l('Owns hotel services', 'مسؤول عن خدمات الفندق') },
                { Icon: Utensils, title: l('Restaurant', 'المطعم'), sub: l('Owns dining offers', 'مسؤول عن عروض المطاعم') },
                { Icon: Gift, title: l('Merchant', 'المتجر'), sub: l('Owns gift fulfillment', 'مسؤول عن تنفيذ الهدايا') },
              ].map(({ Icon, title, sub }) => <div key={title.en}><Icon size={25} aria-hidden="true" /><strong>{t(title)}</strong><small>{t(sub)}</small></div>)}
            </div>

          </div>
        </div>
      </section>
      <section className="sc-journeys sc-container" aria-labelledby="journey-title">
        <div className="sc-section-header"><div><p className="sc-section-label">{t(l('See it in context', 'شاهد التجربة في سياقها'))}</p><h2 className="ji-display" id="journey-title">{t(l('Three moments in a stay.', 'ثلاث لحظات من الإقامة.'))}</h2></div><p>{t(l('Follow the experience from room comforts to dining and thoughtful surprises.', 'تتبّع التجربة من راحة الغرفة إلى الطعام والمفاجآت المميزة.'))}</p></div>
        <div className="sc-journey-grid">
          {journeys.slice(0, 3).map(journey => <Link className="sc-journey-card" key={journey.id} to={'/demo?journey=' + journey.id}><span className="sc-journey-icon"><journey.icon size={24} aria-hidden="true" /></span><span className="sc-journey-category">{t(journey.category)}</span><h3 className="ji-display">{t(journey.title)}</h3><p>{t(journey.sample)}{journey.id === 'gift' && <> · <bdi>{formatMoney(sampleRefs.giftPriceMinor, locale)}</bdi></>}</p><span className="sc-journey-action">{t(l('View journey', 'شاهد المسار'))}<Arrow /></span></Link>)}
        </div>
        <Link to="/demo" className="sc-all-journeys">{t(l('View all six guided scenarios', 'شاهد السيناريوهات الستة الموجّهة'))}<Arrow /></Link>
      </section>
    </main>
    <footer className="sc-footer"><div className="sc-container sc-footer-inner"><div><Link to="/"><BrandMark /></Link><p>{t(l('Hospitality, within reach.', 'الضيافة في متناول يدك'))}</p></div><div className="sc-footer-actions"><Link to="/demo" className="sc-footer-link">{t(l('Guided journeys', 'المسارات الموجّهة'))}<Arrow /></Link><LegalFooterLinks /></div></div></footer>
  </div>;
}
