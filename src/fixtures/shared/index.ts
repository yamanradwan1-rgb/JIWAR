import { localized as l } from '@/i18n/shared';
import type { DepartmentId, LocalizedText, RequestStatus, VoucherStatus, MerchantOrderStatus, Tone } from '@/types';
export { profiles, profileList, getProfile } from '../profiles';

export const sampleRefs = Object.freeze({
  room: '412',
  request: 'JR-1042',
  voucher: 'JW-8K42M',
  order: 'JO-2031',
  towelsQuantity: 2,
  discountPercent: 15,
  giftPriceMinor: 24000,
  requestId: 'JR-1042',
  voucherReference: 'JW-8K42M',
  orderId: 'JO-2031',
});
export const departments = Object.freeze({
  housekeeping: l('Housekeeping', 'التدبير الفندقي'),
  'food-beverage': l('Food & beverage', 'الأطعمة والمشروبات'),
  maintenance: l('Maintenance', 'الصيانة'),
  reception: l('Reception', 'الاستقبال'),
} satisfies Record<DepartmentId, LocalizedText>);

export const statusLabels = Object.freeze({
  pending: l('Pending', 'قيد الانتظار'),
  accepted: l('Accepted', 'مقبول'),
  in_progress: l('In progress', 'قيد التنفيذ'),
  completed: l('Completed', 'مكتمل'),
  rejected: l('Rejected', 'مرفوض'),
  cancelled: l('Cancelled', 'ملغى'),
  issued: l('Issued', 'صادرة'),
  redeemed: l('Redeemed', 'مستخدمة'),
  expired: l('Expired', 'منتهية'),
  revoked: l('Revoked', 'ملغاة'),
  preparing: l('Preparing', 'قيد التجهيز'),
  out_for_delivery: l('Out for delivery', 'في طريق التسليم'),
  delivered: l('Delivered', 'تم التسليم'),
  delivery_failed: l('Delivery failed', 'تعذر التسليم'),
} satisfies Record<RequestStatus | VoucherStatus | MerchantOrderStatus, LocalizedText>);

export const statusTones = Object.freeze({
  pending: 'warning',
  accepted: 'info',
  in_progress: 'info',
  completed: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
  issued: 'info',
  redeemed: 'success',
  expired: 'warning',
  revoked: 'danger',
  preparing: 'info',
  out_for_delivery: 'info',
  delivered: 'success',
  delivery_failed: 'danger',
} satisfies Record<keyof typeof statusLabels, Tone>);

export const sampleService = Object.freeze({
  id: sampleRefs.request,
  room: sampleRefs.room,
  service: l('Extra towels', 'مناشف إضافية'),
  quantity: sampleRefs.towelsQuantity,
  departmentId: 'housekeeping' as const,
  status: 'pending' as const,
  priceMinor: 0,
});
export const sampleVoucher = Object.freeze({
  reference: sampleRefs.voucher,
  discountPercent: sampleRefs.discountPercent,
  status: 'issued' as const,
  offer: l('15% off your dining bill', 'خصم 15٪ على فاتورة الطعام'),
});
export const sampleGift = Object.freeze({
  id: sampleRefs.order,
  product: l('Signature rose bouquet', 'باقة الورد المميزة'),
  merchant: l('Rose Atelier', 'روز أتيليه'),
  priceMinor: sampleRefs.giftPriceMinor,
  quantity: 1,
  status: 'pending' as const,
});
