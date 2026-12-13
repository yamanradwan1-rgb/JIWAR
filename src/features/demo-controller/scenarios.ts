import { BedDouble, ConciergeBell, Gift, Network, Ticket, TriangleAlert, Coffee, Sunrise, Clock3, Waves, Umbrella, ChartNoAxesCombined } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { localized as l } from '@/i18n/shared';
import { sampleRefs } from '@/fixtures/shared';
import type { LocalizedText, Persona } from '@/types';
import type { DestinationKind } from '@/features/hotel-commerce/types';

export interface JourneyStep {
  persona: Persona;
  title: LocalizedText;
  description: LocalizedText;
  to: string;
  /** Resolved against the selected stay and existing dining order snapshots. */
  latestOrder?: DestinationKind;
}
export interface Journey {
  id: string;
  icon: LucideIcon;
  title: LocalizedText;
  category: LocalizedText;
  description: LocalizedText;
  sample: LocalizedText;
  reference?: string;
  steps: readonly JourneyStep[];
  phase02?: boolean;
  clock?: string;
  requiresResort?: boolean;
}

export const legacyJourneys: readonly Journey[] = [
  {
    id: 'towels', icon: ConciergeBell,
    title: l('A little comfort', 'لمسة راحة'),
    category: l('Hotel services', 'خدمات الفندق'),
    description: l('Follow a simple guest request from the room to the housekeeping desk, then see how it would be tracked.', 'تتبّع مثالاً لطلب من الغرفة إلى قسم التدبير الفندقي، ثم اطّلع على واجهة متابعة الطلب.'),
    sample: l('Extra towels ×2 · Room ' + sampleRefs.room, 'مناشف إضافية ×٢ · غرفة ' + sampleRefs.room),
    reference: sampleRefs.request,
    steps: [
      { persona: 'guest', title: l('Choose a sample stay', 'اختر إقامة نموذجية'), description: l('Inspect the stay selection and room context.', 'اطّلع على اختيار الإقامة وسياق الغرفة.'), to: '/guest/activate' },
      { persona: 'guest', title: l('Review extra towels', 'راجع المناشف الإضافية'), description: l('Inspect the sample service, quantity, notes and request review.', 'اطّلع على الخدمة النموذجية والكمية والملاحظات ومعاينة الطلب.'), to: '/guest/services/extra-towels' },
      { persona: 'hotel', title: l('Visit the request desk', 'انتقل إلى مكتب الطلبات'), description: l('Inspect the example request, its department and independent fulfillment previews.', 'اطّلع على الطلب النموذجي والقسم المسؤول وحالات التنفيذ التوضيحية.'), to: '/hotel/requests' },
      { persona: 'guest', title: l('Review guest request tracking', 'راجع متابعة طلب النزيل'), description: l('Explore the sample request tracking states.', 'استكشف حالات متابعة الطلب النموذجية.'), to: '/guest/requests/' + sampleRefs.request },
    ],
  },
  {
    id: 'dining', icon: Ticket,
    title: l('A seat nearby', 'مائدة قريبة'),
    category: l('Dining offers', 'عروض المطاعم'),
    description: l('Explore an independent restaurant offer and the cashier’s separate validation and redemption previews.', 'استكشف عرض مطعم مستقل ومعاينتي التحقق والاستعمال المنفصلتين لدى الكاشير.'),
    sample: l('The Courtyard Table · ' + sampleRefs.discountPercent + '% off', 'مائدة الفناء · خصم ١٥٪'),
    reference: sampleRefs.voucher,
    steps: [
      { persona: 'guest', title: l('Inspect the dining offer', 'اطّلع على عرض المطعم'), description: l('Review the eligible partner, offer terms and sample voucher.', 'راجع الشريك المؤهل وشروط العرض والقسيمة النموذجية.'), to: '/guest/offers/courtyard-table' },
      { persona: 'restaurant', title: l('Open cashier preview', 'افتح معاينة الكاشير'), description: l('Compare validation with the separate redemption confirmation. The sample does not change.', 'قارن التحقق بمعاينة تأكيد الاستعمال المنفصلة. لا تتغير القسيمة النموذجية.'), to: '/restaurant/cashier' },
      { persona: 'guest', title: l('Inspect the example voucher', 'اطّلع على القسيمة النموذجية'), description: l('Explore independent voucher status previews.', 'استكشف معاينات حالات القسائم المستقلة.'), to: '/guest/vouchers/' + sampleRefs.voucher },
    ],
  },
  {
    id: 'gift', icon: Gift,
    title: l('A thoughtful surprise', 'مفاجأة مميزة'),
    category: l('Gifts & occasions', 'الهدايا والمناسبات'),
    description: l('Discover a gift and see the merchant’s own fulfillment experience, separate from hotel service operations.', 'اكتشف هدية واطّلع على تجربة تنفيذ الطلب لدى المتجر المستقل، بعيداً عن عمليات خدمات الفندق.'),
    sample: l('Rose Atelier · Signature rose bouquet', 'روز أتيليه · باقة الورد المميزة'),
    reference: sampleRefs.order,
    steps: [
      { persona: 'guest', title: l('Explore the signature bouquet', 'استكشف باقة الورد المميزة'), description: l('Review gift options and requested delivery.', 'راجع خيارات الهدية ووقت التسليم المطلوب.'), to: '/guest/products/rose-bouquet' },
      { persona: 'merchant', title: l('Open the merchant order example', 'افتح مثال طلب المتجر'), description: l('Review sample acceptance, preparation, dispatch and delivery states.', 'راجع حالات القبول والتجهيز والإرسال والتسليم النموذجية.'), to: '/merchant/orders/' + sampleRefs.order },
      { persona: 'guest', title: l('Review gift tracking', 'راجع متابعة الهدية'), description: l('Compare requested and confirmed times in the independent gift previews.', 'قارن الوقت المطلوب والمؤكد في معاينات متابعة الهدية.'), to: '/guest/orders/' + sampleRefs.order },
    ],
  },
  {
    id: 'network', icon: Network,
    title: l('A trusted neighborhood', 'شبكة موثوقة'),
    category: l('Partner network', 'شبكة الشركاء'),
    description: l('See how hotel approval shapes which independent partners are presented to guests.', 'اطّلع على دور موافقة الفندق في تحديد الشركاء المستقلين المعروضين للنزلاء.'),
    sample: l('Active, pending and paused relationships', 'علاقات نشطة وقيد المراجعة ومتوقفة'),
    steps: [
      { persona: 'hotel', title: l('Review hotel partner visibility', 'راجع ظهور شركاء الفندق'), description: l('Inspect property-specific partner terms and visibility previews.', 'اطّلع على شروط الشركاء الخاصة بالفندق ومعاينات الظهور.'), to: '/hotel/partners' },
      { persona: 'guest', title: l('View dining discovery', 'اعرض اكتشاف المطاعم'), description: l('See the distinction between in-house dining and independent offers.', 'تعرّف على الفرق بين مطاعم الفندق والعروض المستقلة.'), to: '/guest/dining' },
    ],
  },
  {
    id: 'stay', icon: BedDouble,
    title: l('The room context', 'سياق الإقامة'),
    category: l('Rooms & stays', 'الغرف والإقامات'),
    description: l('Inspect property, room and stay context, including expired or inactive stay previews.', 'اطّلع على سياق الفندق والغرفة والإقامة، بما في ذلك معاينات الإقامة المنتهية أو غير النشطة.'),
    sample: l('Sample room ' + sampleRefs.room, 'غرفة نموذجية ' + sampleRefs.room),
    steps: [
      { persona: 'hotel', title: l('Open room directory', 'افتح دليل الغرف'), description: l('Inspect room context without any operational credential.', 'اطّلع على سياق الغرفة دون أي بيانات اعتماد تشغيلية.'), to: '/hotel/rooms' },
      { persona: 'hotel', title: l('Review stay examples', 'راجع أمثلة الإقامات'), description: l('Compare active and ended stay presentations.', 'قارن واجهات الإقامات النشطة والمنتهية.'), to: '/hotel/stays' },
      { persona: 'guest', title: l('Open stay selection', 'افتح اختيار الإقامة'), description: l('Inspect inactive and expired UI states. No stay is activated.', 'اطّلع على حالات الإقامة غير النشطة والمنتهية. لا تُفعّل أي إقامة.'), to: '/guest/activate' },
    ],
  },
  {
    id: 'exceptions', icon: TriangleAlert,
    title: l('When plans change', 'عندما تتغير الخطط'),
    category: l('Exception states', 'الحالات الاستثنائية'),
    description: l('Review how each role communicates unavailable services, voucher exceptions and merchant delivery issues.', 'راجع كيف توضّح كل تجربة الخدمات غير المتاحة وحالات القسائم الاستثنائية ومشكلات التسليم.'),
    sample: l('Unavailable · Expired · Rejected', 'غير متاح · منتهية · مرفوض'),
    steps: [
      { persona: 'restaurant', title: l('Compare cashier outcomes', 'قارن نتائج الكاشير'), description: l('Review expired, already used, missing and ineligible branch examples.', 'راجع أمثلة القسيمة المنتهية والمستخدمة وغير الموجودة والفرع غير المؤهل.'), to: '/restaurant/cashier' },
      { persona: 'guest', title: l('Review unavailable services', 'راجع الخدمات غير المتاحة'), description: l('Inspect how the guest sees unavailable and invalid request previews.', 'اطّلع على معاينات الخدمات غير المتاحة والطلبات غير الصالحة.'), to: '/guest/services' },
      { persona: 'merchant', title: l('Inspect fulfillment exceptions', 'اطّلع على حالات تعذر التنفيذ'), description: l('Explore rejected, cancelled and delivery failure examples.', 'استكشف أمثلة الرفض والإلغاء وتعذر التسليم.'), to: '/merchant/orders' },
    ],
  },
];

const phaseClock = '2026-11-30T16:30:00+03:00';
const commerceCategory = l('Hotel commerce', 'عروض وطلبات الفندق');
function step(persona: Persona, title: LocalizedText, description: LocalizedText, to: string, latestOrder?: DestinationKind): JourneyStep {
  return { persona, title, description, to, latestOrder };
}
const home = step('guest', l('Guest home', 'واجهة النزيل'), l('Inspect the square artwork above the guest services; only eligible visible campaigns appear.', 'اطّلع على صورة العرض المربعة أعلى خدمات النزيل؛ لا تظهر إلا الحملات المؤهلة والمرئية.'), '/guest/home');
const promotions = step('hotel', l('Manage hotel promotions', 'إدارة عروض الفندق'), l('Review artwork, audience, visibility, availability and publication. Save the intended changes.', 'راجع الصورة والجمهور وفترات الظهور والتوفر والنشر، واحفظ التغييرات المطلوبة.'), '/hotel/promotions');
const analytics = step('hotel', l('Review commerce analytics', 'راجع تحليلات تجارة الفندق'), l('Verify recorded activity and order values for this property and period.', 'تحقق من النشاط المسجل وقيم الطلبات للفندق والفترة المحددة.'), '/hotel/analytics');
function diningJourney(kind: DestinationKind, title: LocalizedText, icon: LucideIcon, letter: string, description: LocalizedText, destination: LocalizedText): Journey {
  const venue = kind === 'pool' ? 'still-lounge' : kind === 'beach' ? 'salt-terrace' : 'seafront-table';
  return {
    id: 'phase02-' + kind, icon, title: l(letter + ' · ' + title.en, letter + ' · ' + title.ar), category: commerceCategory, description,
    sample: destination, phase02: true, clock: phaseClock, requiresResort: kind !== 'room',
    steps: [
      step('guest', l('Choose a meal or drink', 'اختر وجبة أو مشروباً'), l('Add available items suitable for the selected destination; review options and quantities.', 'أضف عناصر متاحة وملائمة لوجهة التسليم المطلوبة، وراجع الخيارات والكميات.'), '/guest/dining/resort/' + venue + '/menu'),
      step('guest', l('Review your basket', 'راجع السلة'), l('Review item prices, quantities and any eligible discount before checkout.', 'راجع أسعار العناصر والكميات وأي خصم مؤهل قبل إتمام الطلب.'), '/guest/dining/resort/' + venue + '/cart'),
      step('guest', l('Choose the delivery destination', 'اختر وجهة التسليم'), l('Select ' + destination.en + ', provide the necessary delivery details, review the total and confirm the simulated order.', 'اختر ' + destination.ar + ' وأدخل تفاصيل التسليم اللازمة وراجع الإجمالي وأكّد الطلب المحاكى.'), '/guest/dining/resort/' + venue + '/checkout'),
      step('hotel', l('Fulfill the dining request', 'نفّذ طلب المطعم'), l('Open the submitted request, accept it, prepare it, mark it ready and dispatch it to the chosen destination. Advance the demo clock between milestones if desired, then mark it delivered.', 'افتح الطلب المرسل واقبله وحضّره وحدد جاهزيته وأرسله إلى الوجهة المختارة. يمكنك تقديم ساعة المحاكاة بين المراحل ثم تأكيد التسليم.'), '/hotel/requests?type=dining', kind),
      step('guest', l('Track the same dining order', 'تابع طلب المطعم نفسه'), l('Review the saved destination, total and fulfillment timeline after submitting the order.', 'راجع الوجهة المحفوظة والإجمالي والتسلسل الزمني للتنفيذ بعد إرسال الطلب.'), '/guest/orders', kind),
      analytics,
    ],
  };
}
export const phase02Journeys: readonly Journey[] = [
  {
    id: 'phase02-happy-hour', icon: Coffee, title: l('A · Happy Hour', 'A · ساعة العروض'), category: commerceCategory,
    description: l('Publish the hotel’s 40% drinks campaign and follow it from the guest home to discounted dining.', 'انشر حملة خصم ٤٠٪ على مشروبات الفندق وتتبّعها من واجهة النزيل إلى طلب المطعم بالخصم.'),
    sample: l('40% off eligible drinks · 16:00–18:00', 'خصم ٤٠٪ على المشروبات المشمولة · ١٦:٠٠–١٨:٠٠'), phase02: true, clock: phaseClock,
    steps: [promotions, home, step('guest', l('Read the active offer', 'اقرأ العرض النشط'), l('Open the campaign, check the terms and follow its menu action.', 'افتح الحملة وراجع الشروط واتبع رابط قائمة الطعام.'), '/guest/promotions/happy-hour'), step('guest', l('Order eligible drinks', 'اطلب المشروبات المشمولة'), l('Add a drink, inspect the 40% discount, select a destination and confirm.', 'أضف مشروباً وتحقق من خصم ٤٠٪ وحدد الوجهة ثم أكّد الطلب.'), '/guest/dining/resort/still-lounge/menu?campaign=happy-hour&category=drinks'), step('hotel', l('Review the dining queue', 'راجع طابور المطاعم'), l('Inspect the order and its saved pricing.', 'اطّلع على الطلب والأسعار المحفوظة فيه.'), '/hotel/requests?type=dining'), analytics],
  },
  {
    id: 'phase02-no-offer', icon: Clock3, title: l('B · No promotion', 'B · لا عروض ظاهرة'), category: commerceCategory,
    description: l('Check that the guest home removes the artwork section when no campaign is eligible or visible.', 'تحقق من اختفاء قسم صور العروض من واجهة النزيل عندما لا توجد حملة مؤهلة أو مرئية.'),
    sample: l('Before campaign window · 10:30', 'قبل فترة ظهور الحملة · ١٠:٣٠'), phase02: true, clock: '2026-11-30T10:30:00+03:00',
    steps: [home, promotions, step('guest', l('Compare a published campaign', 'قارن حملة منشورة'), l('Use the controlled clock to set 16:30 and return here. Pause all campaigns in the hotel view and return again to see the section disappear.', 'اضبط ساعة المحاكاة على ١٦:٣٠ وعد إلى هنا، ثم أوقف جميع الحملات من واجهة الفندق وعد مجدداً لتلاحظ اختفاء القسم.'), '/guest/home')],
  },
  diningJourney('pool', l('Poolside dining', 'الطعام بجانب المسبح'), Waves, 'C', l('Order a drink or meal for delivery to a precise poolside point.', 'اطلب مشروباً أو وجبة للتسليم إلى نقطة محددة بجانب المسبح.'), l('Pool deck · Lounger 1', 'تراس المسبح · كرسي استرخاء ١')),
  diningJourney('beach', l('Beach dining', 'الطعام على الشاطئ'), Umbrella, 'D', l('Order from the hotel menu and deliver to an active beach zone and point.', 'اطلب من قائمة مطعم الفندق وسلّم الطلب إلى منطقة ونقطة شاطئية نشطة.'), l('Beach deck · Lounger 1', 'تراس الشاطئ · كرسي استرخاء ١')),
  diningJourney('room', l('In-room dining', 'الطعام في الغرفة'), BedDouble, 'E', l('Place an in-house meal order and deliver it to the selected guest room.', 'اطلب وجبة من مطعم الفندق وسلّمها إلى غرفة النزيل المختارة.'), l('Your room', 'غرفتك')),
  {
    id: 'phase02-exceptions', icon: TriangleAlert, title: l('F · Offer expiry', 'F · انتهاء العرض'), category: commerceCategory,
    description: l('Let the Happy Hour discount expire while a guest is reviewing checkout, then inspect the updated price and confirm only after reviewing it.', 'دع خصم ساعة العروض ينتهي أثناء مراجعة النزيل لإتمام الطلب، ثم افحص السعر المحدث ولا تؤكد إلا بعد مراجعته.'),
    sample: l('Happy Hour ends at 18:00', 'ينتهي عرض ساعة العروض في ١٨:٠٠'), phase02: true, clock: phaseClock,
    steps: [step('guest', l('Add an eligible drink', 'أضف مشروباً مؤهلاً'), l('Add a drink during the active 40% discount window.', 'أضف مشروباً أثناء فترة الخصم النشط البالغ ٤٠٪.'), '/guest/dining/resort/still-lounge/menu?campaign=happy-hour&category=drinks'), step('guest', l('Review a discounted basket', 'راجع سلة مخفضة'), l('Check the discount and proceed to checkout.', 'تحقق من الخصم وانتقل إلى إتمام الطلب.'), '/guest/dining/resort/still-lounge/cart'), step('guest', l('Expire the offer during checkout', 'أنه العرض أثناء إتمام الطلب'), l('Choose a room delivery destination, review the discounted total, then open demo tools and set 18:01. Inspect the repricing and review the new total before confirmation.', 'اختر التسليم للغرفة وراجع الإجمالي المخفض، ثم افتح أدوات العرض واضبط الساعة على ١٨:٠١. افحص إعادة التسعير وراجع الإجمالي الجديد قبل التأكيد.'), '/guest/dining/resort/still-lounge/checkout'), home, analytics],
  },
  {
    id: 'phase02-breakfast', icon: Sunrise, title: l('G · Stay-based breakfast', 'G · فطور صباح الغد حسب الإقامة'), category: commerceCategory,
    description: l('Show a timely breakfast message for eligible room-only stays and compare meal-plan eligibility.', 'اعرض رسالة الإفطار في الوقت المناسب للإقامات المؤهلة دون إفطار وقارن أهلية خطط الوجبات.'),
    sample: l('Tomorrow 07:00–11:00 · room 412, room-only', 'غداً ٠٧:٠٠–١١:٠٠ · الغرفة ٤١٢ دون إفطار'), phase02: true, clock: phaseClock,
    steps: [promotions, step('guest', l('Choose room 412', 'اختر الغرفة ٤١٢'), l('In demo tools, enable inspection and choose room 412 with an active stay. Confirm that the breakfast artwork appears.', 'فعّل الفحص من أدوات العرض واختر الغرفة ٤١٢ بإقامة نشطة. تحقق من ظهور صورة عرض الإفطار.'), '/guest/home'), step('guest', l('Review breakfast information', 'راجع معلومات الإفطار'), l('Open the artwork and read tomorrow’s breakfast details. An informational campaign does not imply a discount or purchase.', 'افتح الصورة واقرأ تفاصيل إفطار الغد. الحملة المعلوماتية لا تعني وجود خصم أو شراء.'), '/guest/promotions/breakfast-tomorrow'), step('guest', l('Compare room 410', 'قارن الغرفة ٤١٠'), l('Choose room 410, which includes breakfast, or an inactive stay in inspection controls. Confirm that the breakfast promotion is no longer shown.', 'اختر الغرفة ٤١٠ التي تشمل الإفطار أو إقامة غير نشطة من أدوات الفحص. تحقق من عدم ظهور عرض الإفطار.'), '/guest/home')],
  },
  {
    id: 'phase02-management', icon: ChartNoAxesCombined, title: l('H · Management changes', 'H · تعديلات إدارة الفندق'), category: commerceCategory,
    description: l('Change hotel campaign publication, menus and delivery points. Verify that guest availability reflects saved changes while past order snapshots and other properties stay independent.', 'عدّل نشر حملات الفندق وقوائم الطعام ونقاط التسليم. تحقق من انعكاس التغييرات المحفوظة على توفر الخيارات للنزيل مع الحفاظ على نسخ الطلبات السابقة واستقلال الفنادق الأخرى.'),
    sample: l('Pause a campaign · disable an item · close a service point', 'إيقاف حملة · تعطيل عنصر · إغلاق نقطة خدمة'), phase02: true, clock: phaseClock,
    steps: [promotions, step('guest', l('Check the saved campaign change', 'تحقق من تغيير الحملة المحفوظ'), l('Pause or republish the campaign in management, then verify its visibility on the guest home.', 'أوقف الحملة أو أعد نشرها في الإدارة ثم تحقق من ظهورها في واجهة النزيل.'), '/guest/home'), step('hotel', l('Change menu availability', 'غيّر توفر قائمة الطعام'), l('Mark an item unavailable and save. Change its price only after reviewing existing orders.', 'حدد عنصراً غير متاح واحفظ. غيّر سعره بعد مراجعة الطلبات الموجودة.'), '/hotel/dining'), step('hotel', l('Change delivery location rules', 'غيّر قواعد مواقع التسليم'), l('Review zone hours and point availability. Disable a point to demonstrate validation.', 'تحقق من ساعات المناطق وتوفر النقاط. عطّل نقطة لإظهار التحقق.'), '/hotel/locations'), step('guest', l('Check the guest menu and checkout', 'تحقق من قائمة النزيل وإتمام الطلب'), l('Verify unavailable items and destinations cannot be submitted; review a revised price before confirmation.', 'تحقق من منع إرسال العناصر والوجهات غير المتاحة وراجع السعر المعدل قبل التأكيد.'), '/guest/dining/resort/still-lounge/menu'), step('hotel', l('Review recorded dining requests', 'راجع طلبات المطاعم المسجلة'), l('Verify prior order snapshots are unchanged and switch properties to compare isolated records.', 'تحقق من بقاء نسخ الطلبات السابقة دون تغيير وبدّل الفندق لمقارنة السجلات المعزولة.'), '/hotel/requests?type=dining'), analytics, step('guest', l('Check independent restaurant offers', 'تحقق من عروض المطاعم المستقلة'), l('Confirm the partner voucher flow remains independent; reset from demo tools when ready.', 'تحقق من استقلال مسار قسائم الشريك، وأعد الضبط من أدوات العرض عند الاستعداد.'), '/guest/offers/courtyard-table')],
  },
];
export const journeys = [...legacyJourneys, ...phase02Journeys];

export function getJourney(id: string | null | undefined): Journey {
  return journeys.find(journey => journey.id === id) ?? journeys[0];
}
