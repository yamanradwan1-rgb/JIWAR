import type { LocalizedText, Tone } from '@/types';
import { sampleRefs } from '@/fixtures/shared';

export const l = (en: string, ar: string): LocalizedText => ({ en, ar });
export type OfferStatus = 'published' | 'paused' | 'draft';
export interface OfferFixture {
  id: string; title: LocalizedText; description: LocalizedText; terms: LocalizedText;
  percent: number; status: OfferStatus; image: string; imageAlt: LocalizedText;
  start: string; end: string; branchIndexes: readonly number[];
}
export const offers: readonly OfferFixture[] = [
  { id: 'courtyard-15', title: l('A taste of the Levant', 'نكهة من بلاد الشام'),
    description: l('A warm welcome for hotel guests, with seasonal Levantine dishes and a little something extra.', 'ترحيب دافئ بنزلاء الفنادق مع أطباق شامية موسمية وتجربة ضيافة مميزة.'),
    terms: l('Dine-in only. One voucher per visit. Present the voucher before settling the bill. Cannot be combined with another offer.', 'داخل المطعم فقط. قسيمة واحدة لكل زيارة. تُعرض القسيمة قبل تسديد الفاتورة. لا تُجمع مع عرض آخر.'),
    percent: sampleRefs.discountPercent, status: 'published', image: '/images/restaurant/mezze.jpg',
    imageAlt: l('Illustrative spread of Levantine mezze', 'صورة توضيحية لمقبلات شامية'), start: '2026-11-01', end: '2026-12-31', branchIndexes: [0,1] },
  { id: 'courtyard-evenings', title: l('Courtyard evenings', 'أمسيات الفناء'),
    description: l('An intimate evening menu to share at the table.', 'قائمة مسائية حميمة لتشاركها حول المائدة.'),
    terms: l('Evening menu only, subject to restaurant availability. No combination with other offers.', 'القائمة المسائية فقط، حسب توفر المطعم. لا تُجمع مع عروض أخرى.'),
    percent: 10, status: 'paused', image: '/images/restaurant/candlelight.jpg',
    imageAlt: l('Illustrative candlelit dining table', 'صورة توضيحية لطاولة عشاء على ضوء الشموع'), start: '2026-11-01', end: '2026-12-15', branchIndexes: [2] },
  { id: 'weekend-table', title: l('The weekend table', 'مائدة عطلة الأسبوع'),
    description: l('A generous weekend spread inspired by regional grills.', 'مائدة سخية في عطلة الأسبوع مستوحاة من المشاوي المحلية.'),
    terms: l('Weekend lunch menu. Pay the restaurant directly.', 'قائمة غداء عطلة الأسبوع. يتم الدفع للمطعم مباشرة.'),
    percent: 20, status: 'draft', image: '/images/restaurant/grill.jpg',
    imageAlt: l('Illustrative grilled dish on a dining table', 'صورة توضيحية لطبق مشاوي على مائدة'), start: '2026-12-01', end: '2026-12-31', branchIndexes: [0,2] },
];
export const offerStatuses: Record<OfferStatus, { label: LocalizedText; tone: Tone }> = {
  published: { label: l('Published', 'منشور'), tone: 'success' },
  paused: { label: l('Paused', 'متوقف'), tone: 'warning' },
  draft: { label: l('Draft', 'مسودة'), tone: 'neutral' },
};
export const cashierStates = ['idle','validating','valid','already-redeemed','expired','revoked','ineligible-branch','not-found','receipt'] as const;
export type CashierState = typeof cashierStates[number];
export const cashierStateLabels: Record<CashierState, LocalizedText> = {
  idle: l('Enter reference', 'إدخال المرجع'), validating: l('Validating', 'جارٍ التحقق'), valid: l('Valid voucher', 'قسيمة صالحة'),
  'already-redeemed': l('Already redeemed', 'مستخدمة مسبقاً'), expired: l('Expired', 'منتهية الصلاحية'),
  revoked: l('Revoked', 'ملغاة'), 'ineligible-branch': l('Ineligible branch', 'فرع غير مؤهل'), 'not-found': l('Not found', 'غير موجودة'),
  receipt: l('Redemption confirmed', 'تأكيد الاستعمال'),
};
export const cashierFailure: Partial<Record<CashierState, { tone: Tone; detail: LocalizedText; guidance: LocalizedText }>> = {
  'already-redeemed': { tone: 'warning', detail: l('This example voucher was already used on 26 November, at 19:24.', 'تُظهر المعاينة أن هذه القسيمة استُخدمت في 26 نوفمبر، الساعة 19:24.'), guidance: l('Review the example receipt; do not apply a second discount.', 'راجع الإيصال النموذجي ولا تطبق خصماً ثانياً.') },
  expired: { tone: 'warning', detail: l('This example voucher expired on 23 November 2026.', 'انتهت صلاحية هذه القسيمة النموذجية في 23 نوفمبر 2026.'), guidance: l('Ask the guest to check the expiry date in their voucher view.', 'اطلب من النزيل مراجعة تاريخ الصلاحية في صفحة القسيمة.') },
  revoked: { tone: 'danger', detail: l('The issuing partner revoked this sample voucher.', 'ألغى الشريك المُصدر هذه القسيمة النموذجية.'), guidance: l('Use a different voucher or refer the guest to the partner support desk.', 'استخدم قسيمة أخرى أو وجّه النزيل إلى دعم الشريك.') },
  'ineligible-branch': { tone: 'danger', detail: l('This example shows a branch outside the offer terms.', 'تعرض المعاينة فرعاً خارج شروط العرض.'), guidance: l('The example offer lists these participating branches:', 'يضم العرض النموذجي الفروع المشاركة التالية:') },
  'not-found': { tone: 'danger', detail: l('No voucher matches the example reference in this preview.', 'لا توجد قسيمة تطابق المرجع النموذجي في هذه المعاينة.'), guidance: l('Check the characters or paste the reference again.', 'تحقق من الأحرف أو الصق المرجع مجدداً.') },
};
export const days = ['24','25','26','27','28','29','30'];
// Historical sample only; each day's three branch rows are static, and the third represents a historical secondary offer.
const daily = [
  [[7,4],[4,2],[1,1]], [[10,6],[6,4],[2,1]], [[9,6],[5,3],[2,1]],
  [[11,7],[8,5],[2,1]], [[11,7],[7,4],[2,1]], [[14,10],[9,6],[3,1]], [[14,10],[9,5],[4,3]],
] as const;
export const analytics = days.flatMap((day, i) => daily[i].map(([issued, redeemed], branchIndex) => ({
  day, branchIndex, offerId: branchIndex === 2 ? 'courtyard-evenings' : 'courtyard-15', issued, redeemed,
})));
export const sumAnalytics = (rows: typeof analytics) => rows.reduce((acc, row) => ({ issued: acc.issued + row.issued, redeemed: acc.redeemed + row.redeemed }), { issued: 0, redeemed: 0 });
export interface ReceiptFixture { id: string; reference: string; offerId: string; branchIndex: number; date: string; time: string; staff: LocalizedText; }
export const exampleReceipt: ReceiptFixture = { id: 'RD-2090', reference: sampleRefs.voucher, offerId: 'courtyard-15', branchIndex: 0, date: '2026-11-26', time: '19:24', staff: l('Cashier 01', 'أمين الصندوق 01') };
export const receipts: readonly ReceiptFixture[] = [
  { id: 'RD-2086', reference: 'JW-5P72N', offerId: 'courtyard-15', branchIndex: 1, date: '2026-11-30', time: '18:42', staff: l('Cashier 02', 'أمين الصندوق 02') },
  { id: 'RD-2085', reference: 'JW-3C91L', offerId: 'courtyard-15', branchIndex: 0, date: '2026-11-29', time: '20:15', staff: l('Cashier 01', 'أمين الصندوق 01') },
  { id: 'RD-2084', reference: 'JW-2F68R', offerId: 'courtyard-evenings', branchIndex: 2, date: '2026-11-28', time: '19:06', staff: l('Cashier 03', 'أمين الصندوق 03') },
  { id: 'RD-2083', reference: 'JW-7T51B', offerId: 'courtyard-15', branchIndex: 1, date: '2026-11-27', time: '14:37', staff: l('Cashier 02', 'أمين الصندوق 02') },
  { id: 'RD-2081', reference: 'JW-6A82Q', offerId: 'courtyard-15', branchIndex: 0, date: '2026-11-26', time: '19:24', staff: l('Cashier 01', 'أمين الصندوق 01') },
  { id: 'RD-2079', reference: 'JW-4M26Q', offerId: 'courtyard-15', branchIndex: 1, date: '2026-11-24', time: '13:20', staff: l('Cashier 02', 'أمين الصندوق 02') },
];
export const team = [
  { id: 'manager-01', name: l('Restaurant manager', 'مدير المطعم'), role: l('Manager', 'مدير'), branchIndex: -1, status: l('Active', 'نشط') },
  { id: 'manager-02', name: l('Branch lead 01', 'مسؤول الفرع 01'), role: l('Branch manager', 'مدير فرع'), branchIndex: 0, status: l('Active', 'نشط') },
  ...[0,1,2].map((branchIndex) => ({ id: 'cashier-0'+(branchIndex+1), name: l('Cashier 0'+(branchIndex+1), 'أمين الصندوق 0'+(branchIndex+1)), role: l('Cashier', 'أمين صندوق'), branchIndex, status: l('Active', 'نشط') })),
];
