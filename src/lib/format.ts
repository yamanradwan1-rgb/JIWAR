import type { Locale } from '@/types';

export function formatMoney(minor: number, locale: Locale = 'en'): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-JO' : 'en-JO', {
    style: 'currency',
    currency: 'JOD',
    currencyDisplay: 'code',
    minimumFractionDigits: minor % 1000 === 0 ? 0 : 2,
    maximumFractionDigits: 3,
  }).format(minor / 1000);
}
export function formatNumber(value: number, locale: Locale = 'en'): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-JO' : 'en-JO').format(value);
}
export function formatDate(value: string | number | Date, locale: Locale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-JO', {
    timeZone: 'Asia/Amman',
    dateStyle: 'medium',
  }).format(new Date(value));
}
export const cx = (...values: Array<string | false | undefined | null>): string => values.filter(Boolean).join(' ');
