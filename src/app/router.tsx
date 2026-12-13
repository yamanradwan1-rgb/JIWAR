import { lazy, Suspense } from 'react';
import type { ComponentType } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { useLocale } from '@/app/providers';
import { BrandMark, LanguageSwitcher, ThemeSwitcher, PersonaSwitcher, EntitySwitcher, EmptyState } from '@/components';
import { copy, personas } from '@/i18n/shared';
import type { Persona } from '@/types';
import { DesignSystemPage } from './design-system';
import { GuestPresentationBoundary } from './guest-presentation';
import { PresentationProvider } from './presentation';

const modules = import.meta.glob<{ default: ComponentType; DemoGuide?: ComponentType }>('../features/*/index.tsx');
type Feature = Persona | 'showcase' | 'demo-controller';
function loadFeature(key: Feature) {
  const loader = modules['../features/' + key + '/index.tsx'];
  return loader ? lazy(loader) : () => <PendingFeature feature={key} />;
}
const features = {
  showcase: loadFeature('showcase'), guest: loadFeature('guest'), hotel: loadFeature('hotel'),
  restaurant: loadFeature('restaurant'), merchant: loadFeature('merchant'),
};
const GuestDeviceCanvas = lazy(() => import('../features/guest-device'));
const LegalPage = lazy(() => import('../features/legal'));
const demoLoader = modules['../features/demo-controller/index.tsx'];
const GlobalDemo = demoLoader ? lazy(demoLoader) : null;
const DemoGuide = demoLoader ? lazy(async () => {
  const module = await demoLoader();
  return { default: module.DemoGuide ?? (() => <PendingFeature feature="demo-controller" />) };
}) : () => <PendingFeature feature="demo-controller" />;

function PendingFeature({ feature }: { feature: Feature }) {
  const { t, locale } = useLocale();
  const title = feature === 'showcase' ? t(copy.showcase) : feature === 'demo-controller' ? t(copy.demo) : t(personas[feature]);
  return <main className="ji-pending">
    <div className="ji-pending-top"><Link to="/"><BrandMark /></Link><div className="ji-pending-controls"><EntitySwitcher /><PersonaSwitcher /><ThemeSwitcher /><LanguageSwitcher /></div></div>
    <EmptyState icon={LayoutGrid} title={title} description={t(copy.pending)} action={<Link className="ji-button ji-button--primary ji-button--md" to="/design-system">{t(copy.designSystem)}</Link>} />
    <p className="ji-muted">{locale === 'ar' ? 'مسار معاينة قيد التطوير' : 'Preview route awaiting feature implementation'}</p>
  </main>;
}
function Loading() {
  const { t } = useLocale();
  return <main className="ji-loading" role="status"><BrandMark compact /><div className="ji-spinner" aria-hidden="true" />{t(copy.loading)}</main>;
}
function NotFound() {
  const { locale } = useLocale();
  return <main className="ji-pending"><Link to="/"><BrandMark /></Link><EmptyState title={locale === 'ar' ? 'الصفحة غير موجودة' : 'Page not found'} description={locale === 'ar' ? 'هذه الصفحة غير متاحة.' : 'This page is unavailable.'} action={<Link to="/" className="ji-button ji-button--primary ji-button--md"><ArrowLeft className="ji-directional" size={18}/>{locale === 'ar' ? 'العودة للرئيسية' : 'Back to showcase'}</Link>} /><LanguageSwitcher /></main>;
}

export function AppRouter() {
  const Showcase = features.showcase, Guest = features.guest, Hotel = features.hotel, Restaurant = features.restaurant, Merchant = features.merchant;
  return <PresentationProvider><Suspense fallback={<Loading />}><Routes>
    <Route path="/" element={<Showcase />} />
    <Route path="/design-system" element={<DesignSystemPage />} />
    <Route path="/legal" element={<LegalPage />} />
    <Route path="/asset-credits" element={<LegalPage />} />
    <Route path="/guest/*" element={<GuestPresentationBoundary Canvas={GuestDeviceCanvas}><Guest /></GuestPresentationBoundary>} />
    <Route path="/hotel/*" element={<Hotel />} />
    <Route path="/restaurant/*" element={<Restaurant />} />
    <Route path="/merchant/*" element={<Merchant />} />
    <Route path="/demo/*" element={<DemoGuide />} />
    <Route path="/scenarios/*" element={<DemoGuide />} />
    <Route path="*" element={<NotFound />} />
  </Routes></Suspense>{GlobalDemo && <Suspense fallback={null}><GlobalDemo /></Suspense>}</PresentationProvider>;
}
