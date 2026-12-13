import type { LocalizedText, ProfileId } from '@/types';
import type { DestinationKind, HotelDiningVenue, MenuItem, PromotionCampaign, PropertyCommerce, ServiceLocation, TimeWindow } from './types';

const l = (en: string, ar: string): LocalizedText => ({ en, ar });
const everyDay = [0, 1, 2, 3, 4, 5, 6];
const hours = (start: string, end: string): TimeWindow => ({ start, end, weekdays: [...everyDay] });
const guestPhoto = (name: string) => '/images/guest/' + name + '.webp';
const categories = [
  { id: 'drinks', name: l('Drinks', 'المشروبات') },
  { id: 'breakfast', name: l('Breakfast', 'الإفطار') },
  { id: 'mains', name: l('Main dishes', 'الأطباق الرئيسية') },
  { id: 'snacks', name: l('Light bites', 'وجبات خفيفة') },
];

function item(id: string, categoryId: string, name: LocalizedText, description: LocalizedText, priceMinor: number, image: string, destinations: DestinationKind[], dietary: LocalizedText, modifiers: MenuItem['modifiers'] = [], available = true): MenuItem {
  return { id, categoryId, name, description, priceMinor, image, destinations: [...destinations], dietary, modifiers, available };
}
function drinks(destinations: DestinationKind[]): MenuItem[] {
  return [
    item('iced-coffee', 'drinks', l('Iced coffee', 'قهوة مثلجة'), l('Espresso, milk and ice.', 'إسبريسو وحليب وثلج.'), 4500, guestPhoto('coffee'), destinations, l('Contains milk', 'يحتوي على الحليب'), [{ id: 'extra-shot', name: l('Extra espresso shot', 'جرعة إسبريسو إضافية'), priceMinor: 750 }]),
    item('mint-tea', 'drinks', l('Fresh mint tea', 'شاي بالنعناع الطازج'), l('Freshly brewed, served warm.', 'شاي محضّر طازجاً ويقدّم دافئاً.'), 3500, guestPhoto('coffee'), destinations, l('Plant-based', 'نباتي')),
    item('sparkling-water', 'drinks', l('Sparkling water', 'مياه فوارة'), l('Chilled bottled sparkling water.', 'مياه فوارة معبأة ومبردة.'), 2000, '/images/jiwar-fallback.svg', destinations, l('Plant-based', 'نباتي')),
  ];
}

function seedVenues(property: ProfileId): HotelDiningVenue[] {
  const resort = property === 'dead-sea';
  const destinations: DestinationKind[] = resort ? ['room', 'pool', 'beach'] : ['room'];
  const terraceDestinations: DestinationKind[] = resort ? ['room', 'beach'] : ['room'];
  const loungeDestinations: DestinationKind[] = resort ? ['room', 'pool'] : ['room'];
  const base = { department: 'food-beverage' as const, enabled: true, destinations, taxBps: 0, serviceBps: 0, settlement: 'hotel' as const, allowCancel: true, prepMinutes: 20, deliveryMinutes: 10 };
  const shoreItems = [
    ...drinks(destinations),
    item('breakfast-platter', 'breakfast', l('Breakfast platter', 'طبق الإفطار'), l('Eggs, fresh fruit, pastries and local sides.', 'بيض وفواكه طازجة ومعجنات وأطباق جانبية محلية.'), 12000, guestPhoto('breakfast'), ['room'], l('Contains eggs, milk and wheat', 'يحتوي على البيض والحليب والقمح')),
    item('grilled-chicken', 'mains', l('Grilled chicken plate', 'طبق دجاج مشوي'), l('Grilled chicken with seasonal sides.', 'دجاج مشوي مع أطباق جانبية موسمية.'), 14500, '/images/restaurant/grill.jpg', destinations, l('Ask the hotel about allergens', 'استفسر من الفندق عن مسببات الحساسية')),
    item('seasonal-mezze', 'snacks', l('Seasonal mezze', 'مقبلات موسمية'), l('Hummus, fresh vegetables and warm bread.', 'حمص وخضار طازجة وخبز دافئ.'), 8500, guestPhoto('mezze'), destinations, l('Contains sesame and wheat', 'يحتوي على السمسم والقمح')),
  ];
  const terraceItems = [
    ...drinks(terraceDestinations),
    item('terrace-mezze', 'snacks', l('Terrace mezze', 'مقبلات التراس'), l('A selection of Levantine small plates.', 'تشكيلة من المقبلات الشامية.'), 9500, guestPhoto('mezze'), terraceDestinations, l('Contains sesame and wheat', 'يحتوي على السمسم والقمح')),
    item('grilled-plate', 'mains', l('Mixed grill', 'مشاوي مشكلة'), l('A generous grilled selection.', 'تشكيلة من المشاوي.'), 18000, '/images/restaurant/grill.jpg', terraceDestinations, l('Ask the hotel about allergens', 'استفسر من الفندق عن مسببات الحساسية')),
  ];
  const loungeItems = [
    ...drinks(loungeDestinations),
    item('pastry-selection', 'snacks', l('Pastry selection', 'تشكيلة معجنات'), l('A small selection of freshly baked pastries.', 'تشكيلة صغيرة من المعجنات المخبوزة طازجاً.'), 5500, guestPhoto('coffee'), loungeDestinations, l('Contains wheat, milk and eggs', 'يحتوي على القمح والحليب والبيض')),
    item('fruit-plate', 'snacks', l('Seasonal fruit', 'فواكه موسمية'), l('A selection of seasonal fruit.', 'تشكيلة فواكه موسمية.'), 6500, guestPhoto('breakfast'), loungeDestinations, l('Plant-based', 'نباتي')),
    item('signature-dessert', 'snacks', l('Signature dessert', 'حلوى مميزة'), l('A sweet seasonal selection.', 'تشكيلة حلوى موسمية.'), 7000, guestPhoto('birthday-cake'), loungeDestinations, l('Contains milk, wheat and eggs', 'يحتوي على الحليب والقمح والبيض'), [], false),
  ];
  const menuCategories = (items: MenuItem[]) => categories.filter(c => items.some(i => i.categoryId === c.id));
  return [
    { ...base, id: 'seafront-table', name: resort ? l('Shoreline Dining', 'مائدة الشاطئ') : l('Noura Table', 'مائدة نورا'), description: l('A generous breakfast and an all-day table inspired by Jordanian hospitality.', 'إفطار متنوع ومائدة طوال اليوم مستوحاة من الضيافة الأردنية.'), cuisine: l('All-day dining', 'مطعم طوال اليوم'), image: guestPhoto('breakfast'), hours: hours('07:00', '22:00'), categories: menuCategories(shoreItems), items: shoreItems, settlement: 'room-account' },
    { ...base, id: 'salt-terrace', name: resort ? l('Salt Terrace', 'تراس الملح') : l('The Garden Table', 'مائدة الحديقة'), description: l('Seasonal Levantine plates, shared slowly.', 'أطباق شامية موسمية للمشاركة على مهل.'), cuisine: l('Levantine cuisine', 'المطبخ الشامي'), image: guestPhoto('mezze'), hours: hours('12:00', '22:00'), destinations: terraceDestinations, categories: menuCategories(terraceItems), items: terraceItems, prepMinutes: 25 },
    { ...base, id: 'still-lounge', name: resort ? l('The Still Lounge', 'صالة سكون') : l('Noura Lounge', 'صالة نورا'), description: l('Coffee, pastries and a peaceful pause.', 'قهوة ومعجنات ولحظة من الهدوء.'), cuisine: l('Coffee & pastries', 'قهوة ومعجنات'), image: guestPhoto('coffee'), hours: hours('09:00', '21:00'), destinations: loungeDestinations, categories: menuCategories(loungeItems), items: loungeItems, prepMinutes: 10, settlement: 'delivery' },
  ];
}

function seedLocations(property: ProfileId, venues: HotelDiningVenue[]): ServiceLocation[] {
  const poolVenueIds = venues.filter(v => v.destinations.includes('pool')).map(v => v.id);
  const beachVenueIds = venues.filter(v => v.destinations.includes('beach')).map(v => v.id);
  const room: ServiceLocation = { id: 'room', kind: 'room', name: l('Your room', 'غرفتك'), active: true, zones: [] };
  if (property === 'maison-noura') return [room];
  const makePoints = (prefix: string, kind: 'lounger' | 'table' | 'cabana', en: string, ar: string) => Array.from({ length: 4 }, (_, i) => ({ id: prefix + '-' + (i + 1), name: l(en + ' ' + (i + 1), ar + ' ' + (i + 1)), kind, active: true }));
  return [
    room,
    { id: 'main-pool', kind: 'pool', name: l('Pool', 'المسبح'), active: true, zones: [
      { id: 'pool-deck', name: l('Pool deck', 'تراس المسبح'), active: true, hours: hours('09:00', '19:00'), department: 'food-beverage', venueIds: poolVenueIds, points: makePoints('pool-lounger', 'lounger', 'Lounger', 'كرسي استرخاء') },
      { id: 'pool-cabanas', name: l('Pool cabanas', 'كابانات المسبح'), active: true, hours: hours('09:00', '19:00'), department: 'food-beverage', venueIds: poolVenueIds, points: makePoints('pool-cabana', 'cabana', 'Cabana', 'كابانا') },
    ] },
    { id: 'dead-sea-beach', kind: 'beach', name: l('Dead Sea beach', 'شاطئ البحر الميت'), active: true, zones: [
      { id: 'beach-deck', name: l('Beach deck', 'تراس الشاطئ'), active: true, hours: hours('09:00', '18:00'), department: 'food-beverage', venueIds: beachVenueIds, points: makePoints('beach-lounger', 'lounger', 'Lounger', 'كرسي استرخاء') },
      { id: 'beach-seating', name: l('Beach seating', 'جلسات الشاطئ'), active: true, hours: hours('09:00', '18:00'), department: 'food-beverage', venueIds: beachVenueIds, points: makePoints('beach-table', 'table', 'Table', 'طاولة') },
    ] },
  ];
}

function seedCampaigns(property: ProfileId, venues: HotelDiningVenue[]): PromotionCampaign[] {
  const destinations: DestinationKind[] = property === 'dead-sea' ? ['room', 'pool', 'beach'] : ['room'];
  const artwork = (stem: string, alt: LocalizedText) => ({ en: { src: '/images/promotions/' + stem + '-en.svg', alt: alt.en }, ar: { src: '/images/promotions/' + stem + '-ar.svg', alt: alt.ar } });
  return [
    { id: 'happy-hour', name: 'Happy Hour · 40%', title: l('Happy Hour', 'ساعة العروض'), description: l('Enjoy 40% off eligible drinks from 4 to 6 pm.', 'استمتع بخصم ٤٠٪ على المشروبات المشمولة من الرابعة حتى السادسة مساءً.'), terms: l('Daily 16:00–18:00 Amman time. Applies to eligible hotel drinks only, while available. Cannot be combined with another discount.', 'يومياً من ١٦:٠٠ إلى ١٨:٠٠ بتوقيت عمّان. يشمل مشروبات الفندق المؤهلة حسب التوفر، ولا يجمع مع خصم آخر.'), type: 'percentage', status: 'published', priority: 100, artwork: artwork('drinks', l('Happy Hour — 40% off eligible drinks, 16:00–18:00', 'ساعة العروض — خصم ٤٠٪ على المشروبات المشمولة، ١٦:٠٠–١٨:٠٠')), visibility: hours('12:00', '18:00'), availability: hours('16:00', '18:00'), eligibility: { stage: 'active' }, action: { kind: 'category', venueId: 'still-lounge', targetId: 'drinks' }, discount: { kind: 'percentage', amount: 40, venueIds: venues.map(v => v.id), categoryIds: ['drinks'], itemIds: [], destinations } },
    { id: 'breakfast-tomorrow', name: 'Breakfast tomorrow', title: l('Breakfast tomorrow', 'فطور صباح الغد'), description: l('Start tomorrow with a generous breakfast at your hotel, served 7–11 am.', 'ابدأ صباح الغد بإفطار متنوع في فندقك من السابعة حتى الحادية عشرة صباحاً.'), terms: l('Breakfast information for room-only stays. Breakfast is served 07:00–11:00. Ask reception about your stay’s meal plan.', 'معلومات الإفطار للإقامات دون إفطار. يقدم الإفطار من ٠٧:٠٠ إلى ١١:٠٠. استفسر من الاستقبال عن خطة وجبات إقامتك.'), type: 'breakfast', status: 'published', priority: 50, artwork: artwork('breakfast', l('Breakfast tomorrow, 07:00–11:00', 'فطور صباح الغد، ٠٧:٠٠–١١:٠٠')), visibility: hours('12:00', '00:00'), availability: hours('07:00', '11:00'), eligibility: { stage: 'before-morning', mealPlan: 'room-only' }, action: { kind: 'information' } },
  ];
}

export function createPropertySeed(property: ProfileId): PropertyCommerce {
  const venues = seedVenues(property);
  return { campaigns: seedCampaigns(property, venues), venues, locations: seedLocations(property, venues), carts: {}, orders: [], interactions: [], now: '2026-11-30T16:30:00+03:00', stayEpochs: { '412': 1, '410': 1, '305': 1 } };
}
