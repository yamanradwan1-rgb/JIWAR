import type { LocalizedText, MerchantOrderStatus, ProfileId } from '@/types';
import { getProfile, sampleRefs } from '@/fixtures/shared';

export const l = (en: string, ar: string): LocalizedText => ({ en, ar });
export const merchantName = l('Rose Atelier', 'روز أتيليه');
export const demoDate = l('30 November 2026', '30 نوفمبر 2026');
export const categories = {
  flowers: l('Flowers', 'الورد'),
  gifts: l('Gifts', 'الهدايا'),
  sweets: l('Chocolate & sweets', 'الشوكولاتة والحلويات'),
  birthdays: l('Birthdays', 'أعياد الميلاد'),
  occasions: l('Special occasions', 'المناسبات الخاصة'),
} as const;
export type Category = keyof typeof categories;
export type Product = Readonly<{
  id: string; title: LocalizedText; description: LocalizedText; category: Category;
  price: number; available: boolean; size: LocalizedText; color: LocalizedText; custom: boolean;
  image: string; imageAlt: LocalizedText;
}>;
// Contextual stock photography; never evidence of a specific merchant SKU or stock.
const productMedia: Readonly<Record<string, {image:string; imageAlt:LocalizedText}>> = {
  'signature-roses': {image:'/images/guest/rose-bouquet.webp', imageAlt:l('Illustrative pink roses in pink wrapping','صورة توضيحية لورد وردي بتغليف وردي')},
  'ivory-roses': {image:'/images/merchant/ivory-roses.jpg', imageAlt:l('Illustrative cream roses and foliage in wrapping','صورة توضيحية لورد كريمي وأوراق خضراء بتغليف')},
  'floral-box': {image:'/images/guest/soft-bouquet.webp', imageAlt:l('Illustrative blush roses and white flowers; box not pictured','صورة توضيحية لورد وردي فاتح وزهور بيضاء؛ الصندوق غير ظاهر')},
  'truffle-box': {image:'/images/merchant/truffle-box-context.jpg', imageAlt:l('Illustrative assorted chocolate truffles in a gold tray','صورة توضيحية لحبات شوكولاتة متنوعة في علبة ذهبية')},
  'macaron-box': {image:'/images/merchant/macaron-box.jpg', imageAlt:l('Illustrative colorful macarons in a gift tin','صورة توضيحية لماكرون متعدد الألوان في علبة هدايا')},
  'keepsake-gift': {image:'/images/guest/gift-box.webp', imageAlt:l('Illustrative sand-colored gift wrapping, gold ribbon and blank note','صورة توضيحية لتغليف هدية رملي وشريط ذهبي وبطاقة فارغة')},
  'birthday-cake': {image:'/images/merchant/birthday-cake.jpg', imageAlt:l('Illustrative small white cake with lit candles','صورة توضيحية لكعكة بيضاء صغيرة وشموع مضاءة')},
  'celebration-set': {image:'/images/merchant/celebration-set.jpg', imageAlt:l('Illustrative pink flowers and a small round cake in a white box','صورة توضيحية لزهور وردية وكعكة مستديرة صغيرة في علبة بيضاء')},
};
function product(id: string, title: LocalizedText, description: LocalizedText, category: Category, price: number, available: boolean, size: LocalizedText, color: LocalizedText, custom = true): Product {
  return Object.freeze({ id, title, description, category, price, available, size, color, custom, ...productMedia[id] });
}
export const products: readonly Product[] = Object.freeze([
  product('signature-roses', l('Signature rose bouquet', 'باقة الورد المميزة'), l('A hand-tied arrangement of delicate pink roses in elegant wrapping.', 'باقة ورد وردي رقيق منسقة يدوياً بتغليف أنيق.'), 'flowers', sampleRefs.giftPriceMinor, true, l('Classic / Grand', 'كلاسيكية / كبيرة'), l('Pink / ivory', 'وردي / عاجي')),
  product('ivory-roses', l('Ivory garden bouquet', 'باقة الحديقة العاجية'), l('Soft ivory roses and seasonal foliage for a quiet, elegant gesture.', 'ورود عاجية ناعمة مع أوراق موسمية لإهداء راقٍ.'), 'flowers', 28000, true, l('Classic', 'كلاسيكية'), l('Ivory', 'عاجي')),
  product('floral-box', l('Blush floral box', 'صندوق الورد الوردي'), l('A carefully arranged floral gift box with delicate seasonal blooms.', 'صندوق ورد منسق بعناية بزهور موسمية رقيقة.'), 'flowers', 32000, true, l('Medium', 'متوسط'), l('Blush / ivory', 'وردي / عاجي')),
  product('truffle-box', l('Artisan chocolate truffles', 'علبة الشوكولاتة الفاخرة'), l('A selection of handcrafted chocolate truffles, elegantly packed for gifting.', 'تشكيلة شوكولاتة محضرة بعناية في علبة هدايا أنيقة.'), 'sweets', 18000, true, l('12 pieces / 24 pieces', '12 قطعة / 24 قطعة'), l('Assorted', 'متنوع')),
  product('macaron-box', l('Pastel macaron selection', 'تشكيلة الماكرون'), l('Delicate macarons in a selection of seasonal flavors. Currently unavailable.', 'تشكيلة ماكرون بنكهات موسمية متنوعة. غير متوفرة حاليًا.'), 'sweets', 14000, false, l('12 pieces', '12 قطعة'), l('Assorted', 'متنوع'), false),
  product('keepsake-gift', l('Keepsake gift box', 'صندوق هدية تذكارية'), l('A thoughtfully wrapped keepsake with a ribbon and space for a personal note.', 'هدية تذكارية بتغليف أنيق وشريط مع إمكانية إضافة رسالة.'), 'gifts', 26000, true, l('One size', 'مقاس واحد'), l('Sand / gold', 'رملي / ذهبي')),
  product('birthday-cake', l('Celebration cake', 'كعكة الاحتفال'), l('A small celebration cake prepared for an intimate occasion.', 'كعكة احتفال صغيرة لمناسبة خاصة.'), 'birthdays', 22000, true, l('6 servings', '6 حصص'), l('Vanilla', 'فانيلا')),
  product('celebration-set', l('Flowers & cake set', 'طقم الورد والكعكة'), l('A coordinated bouquet and cake for a memorable surprise.', 'باقة ورد وكعكة بتنسيق متكامل لمفاجأة لا تُنسى.'), 'occasions', 42000, true, l('Classic set', 'طقم كلاسيكي'), l('Seasonal', 'موسمي')),
]);
export const orderStatuses: readonly MerchantOrderStatus[] = ['pending','accepted','preparing','out_for_delivery','delivered','rejected','cancelled','delivery_failed'];
export const productById = (id?: string) => products.find(p => p.id === id || (p.id === 'signature-roses' && (id === 'rose-bouquet' || id === 'signature-rose-bouquet')));
export type Order = Readonly<{
  id: string; propertyId: ProfileId; status: MerchantOrderStatus; productId: string;
  title: LocalizedText; variant: LocalizedText; unitPrice: number; quantity: number;
  requested: string; confirmed?: string; created: string; milestones: readonly { status: MerchantOrderStatus; time: string }[];
  message?: LocalizedText; reason?: LocalizedText; room?: string;
}>;
const time = (t: string) => '2026-11-30T' + t + ':00+03:00';
function order(id: string, productId: string, propertyId: ProfileId, status: MerchantOrderStatus, requested: string, created: string, history: readonly [MerchantOrderStatus,string][], extra: Partial<Order> = {}): Order {
  const p = products.find(x => x.id === productId)!;
  return Object.freeze({
    id, productId, propertyId, status, title: p.title, variant: p.size, unitPrice: p.price, quantity: 1,
    requested: time(requested), created: time(created),
    milestones: Object.freeze([{status: 'pending' as const, time: time(created)}, ...history.map(([s,t]) => ({status:s,time:time(t)}))]),
    ...extra,
  });
}
export const orders: readonly Order[] = Object.freeze([
  order(sampleRefs.order,'signature-roses','dead-sea','pending','16:30','12:20',[], { room: sampleRefs.room, variant:l('Classic · pink roses','كلاسيكية · ورد وردي'), message:l('Happy anniversary. With love.','ذكرى سنوية سعيدة، مع كل الحب.') }),
  order('JO-2030','birthday-cake','dead-sea','pending','18:00','12:05',[], {message:l('Happy birthday!','عيد ميلاد سعيد!')}),
  order('JO-2029','ivory-roses','dead-sea','accepted','15:00','11:30',[['accepted','11:42']],{confirmed:time('15:00')}),
  order('JO-2028','keepsake-gift','dead-sea','preparing','14:45','10:45',[['accepted','10:52'],['preparing','12:10']],{confirmed:time('14:45')}),
  order('JO-2027','floral-box','maison-noura','preparing','17:00','10:30',[['accepted','10:36'],['preparing','12:00']],{confirmed:time('17:00')}),
  order('JO-2026','truffle-box','dead-sea','out_for_delivery','14:00','10:00',[['accepted','10:09'],['preparing','11:20'],['out_for_delivery','12:40']],{confirmed:time('14:00')}),
  order('JO-2025','signature-roses','dead-sea','delivered','12:00','09:00',[['accepted','09:08'],['preparing','10:10'],['out_for_delivery','11:20'],['delivered','11:55']],{confirmed:time('12:00')}),
  order('JO-2024','truffle-box','maison-noura','delivered','11:00','08:30',[['accepted','08:40'],['preparing','09:15'],['out_for_delivery','10:15'],['delivered','11:00']],{confirmed:time('11:00'),quantity:2}),
  order('JO-2023','macaron-box','dead-sea','rejected','14:00','10:12',[['rejected','10:25']],{reason:l('The selected product is unavailable.','المنتج المختار غير متوفر.')}),
  order('JO-2022','keepsake-gift','maison-noura','cancelled','13:00','09:20',[['cancelled','09:35']],{reason:l('Cancelled before preparation.','أُلغي قبل بدء التجهيز.')}),
  order('JO-2021','celebration-set','dead-sea','delivery_failed','10:00','08:00',[['accepted','08:08'],['preparing','08:30'],['out_for_delivery','09:25'],['delivery_failed','10:10']],{confirmed:time('10:00'),reason:l('An authorized reception handoff was unavailable.','لم تتوفر نقطة تسليم مصرح بها لدى الاستقبال.')}),
]);
/** Alternate showcase context for the shared sample anchor. Static projection only. */
export function ordersForContext(profileId: ProfileId): readonly Order[] {
  return orders.map(o => o.id === sampleRefs.order ? { ...o, propertyId: profileId } : o);
}
export const total = (o: Order) => o.unitPrice * o.quantity;
export const deliveredGMV = (rows: readonly Order[]) => rows.filter(o => o.status === 'delivered').reduce((n,o) => n + total(o),0);
export const openStatuses: readonly MerchantOrderStatus[] = ['pending','accepted','preparing','out_for_delivery'];
export const coverage = [
  { id: 'dead-sea', name:getProfile('dead-sea').name, location:getProfile('dead-sea').location, fee:0, min:18000, prep:60, active:true },
  { id: 'maison-noura', name:getProfile('maison-noura').name, location:getProfile('maison-noura').location, fee:3000, min:18000, prep:90, active:true },
  { id: 'madaba', name:l('Wider Madaba area','محيط مادبا'), location:l('Madaba · outside designated hotel handoff','مادبا · خارج نقطة التسليم الفندقية المحددة'), fee:5000, min:25000, prep:120, active:false },
] as const;
export const team = [
  { id:'m1', initials:'RA', name:l('Rana A.','رنا أ.'), role:l('Studio manager','مديرة المتجر'), responsibility:l('Catalog, delivery policy and order reviews','الكتالوج وسياسة التسليم ومراجعة الطلبات'), active:true },
  { id:'m2', initials:'LA', name:l('Lina A.','لينا أ.'), role:l('Florist','منسقة الورد'), responsibility:l('Flower arrangements and gift preparation','تنسيق الورد وتجهيز الهدايا'), active:true },
  { id:'m3', initials:'OA', name:l('Omar A.','عمر أ.'), role:l('Fulfillment coordinator','منسق التنفيذ'), responsibility:l('Delivery handoff coordination','تنسيق نقاط التسليم'), active:true },
  { id:'m4', initials:'SA', name:l('Salma A.','سلمى أ.'), role:l('Catalog assistant','مساعدة الكتالوج'), responsibility:l('Product media and descriptions','صور المنتجات وأوصافها'), active:false },
] as const;
