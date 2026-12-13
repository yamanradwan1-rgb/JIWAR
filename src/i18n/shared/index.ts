import type { LocalizedText, Persona } from '@/types';

export const localized = (en: string, ar: string): LocalizedText => Object.freeze({ en, ar });
export const personas = Object.freeze({
  guest: localized('Guest Experience', 'تجربة النزيل'),
  hotel: localized('Hotel Operations', 'عمليات الفندق'),
  restaurant: localized('Restaurant Hub', 'مركز المطعم'),
  merchant: localized('Merchant Studio', 'استوديو المتجر'),
} satisfies Record<Persona, LocalizedText>);

export const personaPaths = Object.freeze({
  guest: '/guest',
  hotel: '/hotel',
  restaurant: '/restaurant',
  merchant: '/merchant',
} satisfies Record<Persona, string>);

export const presentationLabels = Object.freeze({
  arrival: localized('Arrival', 'الوصول'),
  guest: localized('Guest', 'النزيل'),
  hotel: localized('Hotel', 'الفندق'),
  restaurant: localized('Restaurant', 'المطعم'),
  cashier: localized('Cashier', 'الكاشير'),
  merchant: localized('Merchant', 'المتجر'),
});

export const presentationRoutes = [
  { id: 'arrival', to: '/guest?view=device' },
  { id: 'guest', to: '/guest/home?view=device' },
  { id: 'hotel', to: '/hotel' },
  { id: 'restaurant', to: '/restaurant' },
  { id: 'cashier', to: '/restaurant/cashier' },
  { id: 'merchant', to: '/merchant' },
] as const;

export type PresentationDestination = typeof presentationRoutes[number]['id'];
export function presentationDestination(pathname: string): PresentationDestination | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/guest' || path === '/guest/activate') return 'arrival';
  if (path.startsWith('/guest/')) return 'guest';
  if (path === '/restaurant/cashier' || path.startsWith('/restaurant/cashier/')) return 'cashier';
  for (const route of presentationRoutes) {
    if (route.id === 'arrival' || route.id === 'guest' || route.id === 'cashier') continue;
    if (path === route.to || path.startsWith(route.to + '/')) return route.id;
  }
}

export const copy = Object.freeze({
  showcase: localized('Showcase', 'الواجهة التعريفية'),
  demo: localized('Demo controller', 'أدوات العرض'),
  profile: localized('Property profile', 'ملف الفندق'),
  language: localized('Language', 'اللغة'),
  experience: localized('Experience', 'التجربة'),
  close: localized('Close', 'إغلاق'),
  menu: localized('Open navigation', 'فتح القائمة'),
  preview: localized('Simulation details', 'تفاصيل المحاكاة'),
  previewDetail: localized('No request is sent to a live system.', 'لا يُرسل أي طلب إلى نظام فعلي.'),
  designSystem: localized('Design system', 'نظام التصميم'),
  pending: localized('Preparing your experience.', 'جارٍ تهيئة تجربتك.'),
  loading: localized('Loading experience…', 'جارٍ تحميل التجربة…'),
  presentationNavigation: localized('Experience navigation', 'التنقل بين التجارب'),
});
