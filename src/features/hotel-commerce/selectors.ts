import type { LocalizedText } from '@/types';
import type { DeliveryDestination, HotelDiningVenue, PromotionCampaign, PropertyCommerce, StayContext, TimeWindow } from './types';

const dayMs = 86400000;
const ammanFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const localPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/;

export function timestamp(iso: string): number {
  return Date.parse(localPattern.test(iso) ? iso + '+03:00' : iso);
}

function ammanParts(iso: string) {
  const ms = timestamp(iso);
  if (!Number.isFinite(ms)) return null;
  const parts = Object.fromEntries(ammanFormatter.formatToParts(ms).map(p => [p.type, p.value]));
  const date = parts.year + '-' + parts.month + '-' + parts.day;
  const day = Date.parse(date + 'T00:00:00Z');
  return { day, date, minute: Number(parts.hour) * 60 + Number(parts.minute) };
}

function minuteOf(time: string): number {
  if (time === '24:00') return 1440;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}
function dayString(day: number) { return new Date(day).toISOString().slice(0, 10); }

function withinDateRange(window: TimeWindow, anchor: string, now: string) {
  const ms = timestamp(now);
  if (window.from && (dayPattern.test(window.from) ? anchor < window.from : !(ms >= timestamp(window.from)))) return false;
  if (window.until && (dayPattern.test(window.until) ? anchor > window.until : !(ms < timestamp(window.until)))) return false;
  return true;
}

export function inWindow(window: TimeWindow, now: string): boolean {
  const p = ammanParts(now);
  let start = minuteOf(window.start), end = minuteOf(window.end);
  if (!p || !Number.isFinite(start) || !Number.isFinite(end) || start === 1440) return false;
  if (start === end) { start = 0; end = 1440; }
  let anchor = p.day;
  if (end > start) {
    if (p.minute < start || p.minute >= end) return false;
  } else if (p.minute < end) {
    anchor -= dayMs;
  } else if (p.minute < start) return false;
  return window.weekdays.includes(new Date(anchor).getUTCDay()) && withinDateRange(window, dayString(anchor), now);
}

// For recurring campaigns, distinguish a pause between occurrences from final expiry.
function hasFutureWindow(window: TimeWindow, now: string): boolean {
  const p = ammanParts(now);
  let start = minuteOf(window.start), end = minuteOf(window.end);
  const current = timestamp(now);
  if (!p || !Number.isFinite(start) || !Number.isFinite(end) || start === 1440 || !window.weekdays.length) return false;
  if (start === end) { start = 0; end = 1440; }
  const startDate = window.from ? (dayPattern.test(window.from) ? window.from : ammanParts(window.from)?.date) : undefined;
  const first = Math.max(p.day - dayMs, startDate ? Date.parse(startDate + 'T00:00:00Z') : -Infinity);
  if (!Number.isFinite(first)) return false;
  for (let d = first; d < first + 9 * dayMs; d += dayMs) {
    if (!window.weekdays.includes(new Date(d).getUTCDay())) continue;
    const anchor = dayString(d);
    const midnight = timestamp(anchor + 'T00:00:00+03:00');
    let begins = midnight + start * 60000;
    let ends = midnight + (end > start ? end : end + 1440) * 60000;
    if (window.from && !dayPattern.test(window.from)) begins = Math.max(begins, timestamp(window.from));
    if (window.until && !dayPattern.test(window.until)) ends = Math.min(ends, timestamp(window.until));
    if (begins < ends && ends > current && withinDateRange(window, anchor, new Date(begins).toISOString())) return true;
  }
  return false;
}

export function activeStay(stay: StayContext, now: string): boolean {
  const at = timestamp(now);
  return stay.status === 'active' && !!stay.room && at >= timestamp(stay.checkIn) && at < timestamp(stay.checkOut);
}

function stayEligible(campaign: PromotionCampaign, stay: StayContext, now: string, forOffer = false): boolean {
  if (!activeStay(stay, now)) return false;
  if (campaign.eligibility.mealPlan && campaign.eligibility.mealPlan !== stay.mealPlan) return false;
  const date = ammanParts(now);
  const arrival = ammanParts(stay.checkIn);
  if (!date || !arrival) return false;
  switch (campaign.eligibility.stage) {
    case 'first-day': return date.date === arrival.date;
    case 'before-checkout': {
      const hours = campaign.eligibility.hoursBeforeCheckout ?? 24;
      return Number.isFinite(hours) && hours >= 0 && timestamp(stay.checkOut) - timestamp(now) <= hours * 3600000;
    }
    case 'before-morning': {
      const morningDay = forOffer && date.minute < 660 ? date.day : date.day + dayMs;
      const breakfastStart = timestamp(dayString(morningDay) + 'T07:00:00+03:00');
      return breakfastStart < timestamp(stay.checkOut) && timestamp(stay.checkIn) < breakfastStart + 4 * 3600000;
    }
    case 'active': return true;
    default: return false;
  }
}

export function campaignState(campaign: PromotionCampaign, stay: StayContext, now: string): 'draft' | 'scheduled' | 'active' | 'paused' | 'expired' | 'archived' | 'ineligible' {
  if (campaign.status !== 'published') return campaign.status;
  if (!stayEligible(campaign, stay, now)) return 'ineligible';
  if (inWindow(campaign.visibility, now)) return 'active';
  return hasFutureWindow(campaign.visibility, now) ? 'scheduled' : 'expired';
}

export function offerAvailable(campaign: PromotionCampaign, stay: StayContext, now: string): boolean {
  return campaign.status === 'published' && stayEligible(campaign, stay, now, true) && inWindow(campaign.availability, now);
}

export function eligibleCampaigns(data: PropertyCommerce, stay: StayContext): PromotionCampaign[] {
  return data.campaigns.filter(campaign => campaignState(campaign, stay, data.now) === 'active' && Object.values(campaign.artwork).some(art => art?.src.trim() && art.alt.trim())).sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id, 'en'));
}

export function venueOpen(venue: HotelDiningVenue, now: string): boolean {
  return venue.enabled && inWindow(venue.hours, now);
}

export function destinationLabel(data: PropertyCommerce, destination: DeliveryDestination): LocalizedText {
  if (destination.kind === 'room') return { en: 'Room ' + (destination.room ?? ''), ar: 'الغرفة ' + (destination.room ?? '') };
  const location = data.locations.find(l => l.id === destination.locationId && l.kind === destination.kind);
  const zone = location?.zones.find(z => z.id === destination.zoneId);
  const point = zone?.points.find(p => p.id === destination.pointId);
  const fallback = destination.kind === 'pool' ? { en: 'Pool', ar: 'المسبح' } : { en: 'Beach', ar: 'الشاطئ' };
  const names = [location?.name ?? fallback, zone?.name, point?.name].filter((v): v is LocalizedText => !!v);
  return { en: names.map(n => n.en).join(' · '), ar: names.map(n => n.ar).join(' · ') };
}
