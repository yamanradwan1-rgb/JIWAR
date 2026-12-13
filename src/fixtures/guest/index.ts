import type { DepartmentId, LocalizedText, MerchantOrderStatus, RequestStatus, VoucherStatus } from '@/types';
import { localized as l } from '@/i18n/shared';
import { sampleRefs } from '@/fixtures/shared';
import { products as merchantProducts, merchantName } from '@/fixtures/merchant';

export const photo = (name: string) => name.startsWith('/images/') ? name : '/images/guest/' + name + '.webp';
export const categories = [
  { id: 'housekeeping', name: l('Housekeeping', 'التدبير الفندقي'), description: l('Linens, pillows and a refreshed room', 'المناشف والوسائد وترتيب الغرفة') },
  { id: 'food-beverage', name: l('Food & beverage', 'الأطعمة والمشروبات'), description: l('A bite or a drink, at your door', 'وجبة أو مشروب إلى باب غرفتك') },
  { id: 'bath', name: l('Bath amenities', 'مستلزمات الحمام'), description: l('The little essentials', 'مستلزمات راحتك اليومية') },
  { id: 'maintenance', name: l('Maintenance', 'الصيانة'), description: l('Let us make things right', 'نساعدك في معالجة الأعطال') },
  { id: 'reception', name: l('Reception', 'الاستقبال'), description: l('A helping hand during your stay', 'مساعدة خلال إقامتك') },
] as const;

export interface ServiceFixture {
  readonly id: string; readonly name: LocalizedText; readonly description: LocalizedText;
  readonly category: typeof categories[number]['id']; readonly department: DepartmentId;
  readonly price: number; readonly minutes: LocalizedText; readonly hours: string;
  readonly available: boolean; readonly image?: string; readonly reference: string;
}
const svc = (id: string, name: LocalizedText, description: LocalizedText, category: ServiceFixture['category'], department: DepartmentId, price: number, minutes: LocalizedText, hours: string, reference: string, image?: string, available = true): ServiceFixture => Object.freeze({id,name,description,category,department,price,minutes,hours,reference,image,available});
const quick = l('15–25 min', '١٥–٢٥ دقيقة');
export const services: readonly ServiceFixture[] = Object.freeze([
  svc('extra-towels', l('Extra towels','مناشف إضافية'), l('Fresh, soft bath towels brought to your room.','مناشف حمام نظيفة وناعمة تصل إلى غرفتك.'), 'housekeeping','housekeeping',0,quick,'08:00–22:00',sampleRefs.request,'towels'),
  svc('room-refresh', l('Room refresh','ترتيب الغرفة'),l('A light refresh of your room and linens.','ترتيب خفيف للغرفة وتغيير البياضات.'),'housekeeping','housekeeping',0,l('30–45 min','٣٠–٤٥ دقيقة'),'08:00–18:00','JR-1043'),
  svc('extra-pillow', l('Extra pillow','وسادة إضافية'),l('A little more comfort for a restful night.','مزيد من الراحة لنوم هادئ.'),'housekeeping','housekeeping',0,quick,'08:00–22:00','JR-1044'),
  svc('laundry',l('Laundry service','خدمة غسيل الملابس'),l('Example laundry service; collection is currently unavailable.','مثال لخدمة الغسيل؛ الاستلام غير متاح حالياً.'),'housekeeping','housekeeping',5000,l('Next day','اليوم التالي'),'08:00–16:00','JR-1045',undefined,false),
  svc('breakfast-tray',l('Breakfast tray','صينية إفطار'),l('Fresh pastries, fruit and a hot drink.','معجنات طازجة وفاكهة ومشروب ساخن.'),'food-beverage','food-beverage',12000,l('25–35 min','٢٥–٣٥ دقيقة'),'07:00–11:00','JR-1046','breakfast',false),
  svc('coffee',l('Coffee service','خدمة القهوة'),l('A freshly prepared hot coffee.','قهوة ساخنة محضّرة بعناية.'),'food-beverage','food-beverage',3000,quick,'07:00–22:00','JR-1047','coffee'),
  svc('water',l('Bottled water','مياه معبأة'),l('Complimentary still water.','مياه شرب مجانية.'),'food-beverage','food-beverage',0,quick,'07:00–23:00','JR-1048'),
  svc('amenity-kit',l('Bath amenity kit','طقم مستلزمات الحمام'),l('Everyday bath essentials for your stay.','مستلزمات الحمام الأساسية لإقامتك.'),'bath','housekeeping',0,quick,'08:00–22:00','JR-1049'),
  svc('slippers',l('Room slippers','نعال الغرفة'),l('A fresh pair of indoor slippers.','زوج نظيف من النعال للاستخدام داخل الغرفة.'),'bath','housekeeping',0,quick,'08:00–22:00','JR-1050'),
  svc('air-conditioning',l('Air conditioning','التكييف'),l('Request assistance with the room temperature.','طلب مساعدة لضبط درجة حرارة الغرفة.'),'maintenance','maintenance',0,l('20–40 min','٢٠–٤٠ دقيقة'),'24h','JR-1051'),
  svc('lighting',l('Lighting assistance','مساعدة في الإضاءة'),l('Help with a light or fixture in the room.','مساعدة في مصباح أو وحدة إضاءة داخل الغرفة.'),'maintenance','maintenance',0,l('20–40 min','٢٠–٤٠ دقيقة'),'24h','JR-1052'),
  svc('luggage',l('Luggage assistance','مساعدة بالأمتعة'),l('Assistance with your bags at the property.','مساعدة في حمل الأمتعة داخل الفندق.'),'reception','reception',0,quick,'24h','JR-1053'),
  svc('reception-help',l('General assistance','مساعدة عامة'),l('Ask the reception team for assistance.','اطلب المساعدة من فريق الاستقبال.'),'reception','reception',0,quick,'24h','JR-1054'),
]);
export const serviceById = (id?: string) => services.find(s => s.id === id);
export const serviceByRef = (id?: string) => services.find(s => s.reference === id || s.id === id);

export const venues = [
  {id:'seafront-table', name:l('Shoreline Dining','مائدة الشاطئ'), cityName:l('Noura Table','مائدة نورا'), description:l('A generous breakfast and an all-day table inspired by Jordanian hospitality.','إفطار متنوع ومائدة طوال اليوم مستوحاة من الضيافة الأردنية.'), image:'breakfast', hours:'07:00–22:00', location:l('Lobby level','طابق الاستقبال'), style:l('All-day dining','مطعم طوال اليوم'), service:'breakfast-tray'},
  {id:'salt-terrace',name:l('Salt Terrace','تراس الملح'),cityName:l('The Garden Table','مائدة الحديقة'),description:l('Seasonal Levantine plates, shared slowly.','أطباق شامية موسمية للمشاركة على مهل.'),image:'mezze',hours:'12:00–22:00',location:l('Terrace level','طابق التراس'),style:l('Levantine cuisine','المطبخ الشامي'),service:undefined},
  {id:'still-lounge',name:l('The Still Lounge','صالة سكون'),cityName:l('Noura Lounge','صالة نورا'),description:l('Coffee, pastries and a peaceful pause.','قهوة ومعجنات ولحظة من الهدوء.'),image:'coffee',hours:'09:00–21:00',location:l('Lobby','الردهة'),style:l('Coffee & pastries','قهوة ومعجنات'),service:'coffee'},
] as const;

// Public destination information only. These places are not part of the
// commercial fixture network and no availability, bookings or routing is implied.
export const regionalDestinations = [
  {id:'samara-mall', name:l('Samara Mall','سامارا مول'), description:l('Shopping in the Dead Sea hotel area.','التسوق في منطقة فنادق البحر الميت.')},
  {id:'baptism-site', name:l('The Baptism Site · Al-Maghtas','المغطس'), description:l('A UNESCO World Heritage site on the eastern bank of the Jordan River.','موقع مدرج على قائمة التراث العالمي لليونسكو على الضفة الشرقية لنهر الأردن.')},
  {id:'dead-sea-panorama', name:l('Dead Sea Panorama','بانوراما البحر الميت'), description:l('A viewpoint and museum exploring the landscape and ecology of the Dead Sea.','إطلالة ومتحف للتعرف على طبيعة البحر الميت وبيئته.')},
  {id:'main-hot-springs', name:l('Ma’in Hot Springs','حمامات ماعين'), description:l('Natural thermal springs and waterfalls in the valley.','ينابيع حرارية طبيعية وشلالات في الوادي.')},
  {id:'madaba', name:l('Madaba','مادبا'), description:l('A Jordanian heritage city known for its historic mosaics.','مدينة أردنية تراثية تشتهر بفسيفسائها التاريخية.')},
  {id:'mount-nebo', name:l('Mount Nebo','جبل نيبو'), description:l('A historic pilgrimage site overlooking the Jordan Valley.','موقع تاريخي للحج يطل على وادي الأردن.')},
] as const;
export interface OfferFixture { readonly id:string; readonly name:LocalizedText; readonly description:LocalizedText; readonly discount:number; readonly image:string; readonly imageAlt:LocalizedText; readonly reference:string; readonly available:boolean }
export const offers: readonly OfferFixture[] = Object.freeze([
  {id:'courtyard-table',name:l('The Courtyard Table','مائدة الفناء'),description:l('Seasonal Levantine plates and warm local hospitality.','أطباق شامية موسمية وضيافة محلية دافئة.'),discount:sampleRefs.discountPercent,image:'/images/restaurant/mezze.jpg',imageAlt:l('Illustrative spread of Levantine mezze','صورة توضيحية لمقبلات شامية'),reference:sampleRefs.voucher,available:true},
  {id:'salt-olive',name:l('Olive & Stone','زيتون وحجر'),description:l('Illustrative dining offer from a partner with a paused relationship.','عرض طعام توضيحي من شريك علاقته متوقفة مؤقتاً.'),discount:10,image:'coffee',imageAlt:l('Illustrative coffee and pastries on a wooden table','صورة توضيحية لقهوة ومعجنات على طاولة خشبية'),reference:'JW-SO10A',available:false},
  {id:'juniper-kitchen',name:l('Juniper Kitchen','مطبخ العرعر'),description:l('Illustrative offer from a restaurant outside the approved sample network.','عرض توضيحي من مطعم خارج شبكة الشركاء المعتمدين التجريبية.'),discount:12,image:'mezze',imageAlt:l('Illustrative falafel, hummus and vegetables','صورة توضيحية لفلافل وحمص وخضار'),reference:'JW-JK12B',available:false},
]);
export const offerById = (id?: string) => offers.find(s => s.id === id || ((id === 'courtyard' || id === 'courtyard-15') && s.id === 'courtyard-table'));
export const offerByRef = (id?: string) => offers.find(s => s.reference === id || s.id === id);

export const occasionCategories = [
  {id:'flowers',name:l('Flowers','الورد')}, {id:'gifts',name:l('Gifts','الهدايا')}, {id:'sweets',name:l('Chocolate & sweets','الشوكولاتة والحلويات')}, {id:'birthdays',name:l('Birthdays','أعياد الميلاد')}, {id:'celebrations',name:l('Special occasions','المناسبات الخاصة')},
] as const;
export interface ProductFixture {
  readonly id:string; readonly name:LocalizedText; readonly description:LocalizedText; readonly category:typeof occasionCategories[number]['id']; readonly merchant:LocalizedText; readonly price:number; readonly image:string; readonly imageAlt:LocalizedText; readonly available:boolean; readonly reference:string;
}
// Read-only projection of the approved Rose Atelier sample catalog; independent
// guest confirmation examples are still fixed fixtures, never created orders.
const productReferences: Readonly<Record<string,string>> = Object.freeze({
  'signature-roses':sampleRefs.order, 'ivory-roses':'JO-2032',
  'floral-box':'JO-2033', 'truffle-box':'JO-2034', 'macaron-box':'JO-2035',
  'keepsake-gift':'JO-2036', 'birthday-cake':'JO-2037', 'celebration-set':'JO-2038',
});
export const products: readonly ProductFixture[] = Object.freeze(merchantProducts.map(p=>Object.freeze({
  id:p.id==='signature-roses'?'rose-bouquet':p.id,
  name:p.title,description:p.description,category:p.category==='occasions'?'celebrations':p.category,
  merchant:merchantName,price:p.price,image:p.image,imageAlt:p.imageAlt,available:p.available,
  reference:productReferences[p.id],
})));
export const productById = (id?:string) => products.find(p=>p.id===id || ((id==='signature-rose-bouquet' || id==='signature-roses') && p.id==='rose-bouquet'));
export const productByRef = (id?:string) => products.find(p=>p.reference===id || p.id===id);

export const requestStates = ['pending','accepted','in_progress','completed','rejected','cancelled'] as const satisfies readonly RequestStatus[];
export const voucherStates = ['issued','redeemed','expired','revoked'] as const satisfies readonly VoucherStatus[];
export const orderStates = ['pending','accepted','preparing','out_for_delivery','delivered','rejected','cancelled','delivery_failed'] as const satisfies readonly MerchantOrderStatus[];
export const orderVariants = [
  {id:'classic', name:l('Classic presentation','تقديم كلاسيكي'),extra:0},
  {id:'signature',name:l('Signature wrapping','تغليف مميز'),extra:3000},
] as const;
export const deliverySlots = [
  {id:'afternoon',name:l('30 Nov, 16:30 (sample)','٣٠ نوفمبر، ١٦:٣٠ (مثال)')},
  {id:'evening',name:l('30 Nov, 18:30 (sample)','٣٠ نوفمبر، ١٨:٣٠ (مثال)')},
  {id:'tomorrow',name:l('1 Dec, 10:30 (sample)','١ ديسمبر، ١٠:٣٠ (مثال)')},
] as const;
