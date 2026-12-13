import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, Clock3, Tag } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useLocale } from '@/app/providers';
import { Badge } from '@/components';
import { serviceById } from '@/fixtures/guest';
import { campaignState, eligibleCampaigns, getStay, offerAvailable, recordInteraction, useCommerce } from '@/features/hotel-commerce/store';
import type { Artwork, PromotionCampaign, PropertyCommerce, StayContext, TimeWindow } from '@/features/hotel-commerce/types';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import type { Locale, LocalizedText, ProfileId } from '@/types';
import { ActionLink, Back, GuestLink, Missing, Notice, Price, g, l, useGuestContext } from './common';
import './guest-promotions.css';

function promotionPath(id: string) { return g('promotions/' + encodeURIComponent(id)); }

function selectedArtwork(campaign: PromotionCampaign, locale: Locale, failed: ReadonlySet<string>): Artwork | undefined {
  const preferred = campaign.artwork[locale];
  if (preferred?.src.trim() && !failed.has(preferred.src)) return { ...preferred, alt: preferred.alt.trim() || campaign.title[locale] };
  const alternate = campaign.artwork[locale === 'en' ? 'ar' : 'en'];
  if (alternate?.src.trim() && !failed.has(alternate.src)) return { src: alternate.src, alt: campaign.title[locale] };
}

function discountLabel(campaign: PromotionCampaign, locale: Locale): string | undefined {
  const discount = campaign.discount;
  if (!discount) return;
  const amount = discount.kind === 'percentage'
    ? new Intl.NumberFormat(locale === 'ar' ? 'ar-JO' : 'en-JO', { style: 'percent', maximumFractionDigits: 2 }).format(discount.amount / 100)
    : formatMoney(discount.amount, locale);
  return locale === 'ar' ? `خصم ${amount}` : `${amount} off`;
}

function windowDates(window: TimeWindow, locale: Locale): string | undefined {
  const date = (value?: string) => value && Number.isFinite(Date.parse(value)) ? formatDate(value, locale) : undefined;
  const from = date(window.from), until = date(window.until);
  if (from && until) return from === until ? from : `${from} – ${until}`;
  if (from) return locale === 'ar' ? `من ${from}` : `From ${from}`;
  if (until) return locale === 'ar' ? `حتى ${until}` : `Until ${until}`;
}

function windowDays(window: TimeWindow, locale: Locale): string | undefined {
  if (window.weekdays.length === 7) return locale === 'ar' ? 'يومياً' : 'Daily';
  if (!window.weekdays.length) return;
  const formatter = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-JO', { weekday: 'short', timeZone: 'UTC' });
  return [...new Set(window.weekdays)].sort((a, b) => a - b).map(day => formatter.format(new Date(Date.UTC(2026, 0, 4 + day)))).join(locale === 'ar' ? '، ' : ', ');
}

function OfferHours({ window }: { window: TimeWindow }) {
  const { t, locale } = useLocale();
  const dates = windowDates(window, locale), days = windowDays(window, locale);
  return <div className="g-promotion-hours"><Clock3 size={18} aria-hidden="true"/><div><span>{t(l('Offer hours (Jordan time)', 'ساعات العرض (بتوقيت الأردن)'))}</span><strong><bdi dir="ltr">{window.start} – {window.end}</bdi></strong>{(dates || days) && <small>{[dates, days].filter(Boolean).join(' · ')}</small>}</div></div>;
}

function impressionKey(stayId: string, campaignId: string) { return `home:${stayId}:${campaignId}`; }

function usePromotionImpression(property: ProfileId, stayId: string, campaignId: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const report = () => recordInteraction(property, stayId, campaignId, 'impression', impressionKey(stayId, campaignId));
    const view = element.ownerDocument.defaultView;
    if (!view?.IntersectionObserver) { report(); return; }
    const observer = new view.IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { report(); observer.disconnect(); }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [property, stayId, campaignId]);
  return ref;
}

function PromotionLink({ campaign, artwork, stay, now, primary, onArtworkError }: {
  campaign: PromotionCampaign; artwork: Artwork; stay: StayContext; now: string; primary: boolean; onArtworkError: (src: string) => void;
}) {
  const { t, locale } = useLocale();
  const ref = usePromotionImpression(stay.property, stay.id, campaign.id);
  const available = offerAvailable(campaign, stay, now);
  const discount = discountLabel(campaign, locale);
  const onClick = () => {
    recordInteraction(stay.property, stay.id, campaign.id, 'impression', impressionKey(stay.id, campaign.id));
    recordInteraction(stay.property, stay.id, campaign.id, 'click');
  };
  if (!primary) return <div ref={ref}><GuestLink to={promotionPath(campaign.id)} className="g-promotion-secondary-link" onClick={onClick}><span>{t(campaign.title)}</span>{discount && <small>{discount}</small>}<ArrowRight size={16} className="ji-directional" aria-hidden="true"/></GuestLink></div>;
  return <div ref={ref}><GuestLink to={promotionPath(campaign.id)} className="g-promotion-card" onClick={onClick} data-testid="guest-promotion-primary">
    <img className="g-promotion-art" src={artwork.src} alt={artwork.alt} width={640} height={640} loading="eager" decoding="async" onError={() => onArtworkError(artwork.src)}/>
    <div className="g-promotion-copy">
      <span className="g-promotion-label"><Tag size={16} aria-hidden="true"/>{t(l('From your hotel', 'من فندقك'))}</span>
      {discount && <strong className="g-promotion-discount">{discount}</strong>}
      <h2>{t(campaign.title)}</h2>
      <p>{t(campaign.description)}</p>
      <OfferHours window={campaign.availability}/>
      {!available && <span className="g-promotion-window-note">{t(l('Available during the offer hours', 'متاح خلال ساعات العرض'))}</span>}
      <span className="g-promotion-action">{t(l('View offer details', 'تفاصيل العرض'))}<ArrowRight size={18} className="ji-directional" aria-hidden="true"/></span>
    </div>
  </GuestLink></div>;
}

/** A missing eligible visual campaign is represented by no DOM or reserved space. */
export function GuestPromotionPlacement() {
  const { t, locale } = useLocale();
  const { profileId, room, stay } = useGuestContext();
  const data = useCommerce(profileId);
  const context = getStay(profileId, room, stay);
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const onArtworkError = (src: string) => setFailed(previous => previous.has(src) ? previous : new Set([...previous, src]));
  const entries = eligibleCampaigns(data, context).flatMap(campaign => {
    const artwork = selectedArtwork(campaign, locale, failed);
    return artwork ? [{ campaign, artwork }] : [];
  });
  if (!entries.length) return null;
  const [primary, ...secondary] = entries;
  return <section className="g-promotion-placement" aria-label={t(l('Hotel offers', 'عروض الفندق'))} data-testid="guest-promotion-placement">
    <PromotionLink key={primary.campaign.id} {...primary} stay={context} now={data.now} primary onArtworkError={onArtworkError}/>
    {secondary.length > 0 && <div className="g-promotion-secondary"><h3>{t(l('More hotel offers', 'عروض أخرى من الفندق'))}</h3><div>{secondary.map(entry => <PromotionLink key={entry.campaign.id} {...entry} stay={context} now={data.now} primary={false} onArtworkError={onArtworkError}/>)}</div></div>}
  </section>;
}

type CampaignDestination = { to: string; label: LocalizedText };

function campaignDestination(campaign: PromotionCampaign, data: PropertyCommerce): CampaignDestination | undefined {
  const action = campaign.action;
  if (action.kind === 'details' || action.kind === 'information') return;
  if (action.kind === 'service' || action.kind === 'stay-service') {
    const service = serviceById(action.targetId);
    if (action.targetId && !service?.available) return;
    return { to: service ? g('services/' + encodeURIComponent(service.id)) : g('services'), label: l('Explore hotel services', 'استكشف خدمات الفندق') };
  }
  const venueId = action.venueId || ((action.kind === 'venue' || action.kind === 'menu') ? action.targetId : undefined);
  const venue = data.venues.find(candidate => candidate.id === venueId && candidate.enabled);
  if (!venue) return;
  const params = new URLSearchParams({ campaign: campaign.id });
  if (action.kind === 'category') {
    if (!venue.categories.some(category => category.id === action.targetId)) return;
    params.set('category', action.targetId!);
  }
  if (action.kind === 'items') {
    const ids = (action.itemIds || []).filter(id => venue.items.some(item => item.id === id && item.available));
    if (!ids.length) return;
    params.set('items', [...new Set(ids)].join(','));
  }
  const base = g('dining/resort/' + encodeURIComponent(venue.id));
  // The curated menu is the ordering entry; the campaign parameter survives the guest context link.
  return { to: `${base}/menu?${params}`, label: l('Explore eligible menu', 'استكشف القائمة المشمولة') };
}

function DiscountDetails({ campaign, data }: { campaign: PromotionCampaign; data: PropertyCommerce }) {
  const { t, locale } = useLocale();
  const discount = campaign.discount;
  if (!discount) return null;
  const destinations = { room: l('Room', 'الغرفة'), pool: l('Pool', 'المسبح'), beach: l('Beach', 'الشاطئ') };
  const venues = data.venues.filter(venue => !discount.venueIds.length || discount.venueIds.includes(venue.id));
  const scopeItems = venues.flatMap(venue => venue.items.filter(item => item.available && (!discount.categoryIds.length || discount.categoryIds.includes(item.categoryId)) && (!discount.itemIds.length || discount.itemIds.includes(item.id))).map(item => ({ venue, item })));
  const join = (values: string[]) => values.join(locale === 'ar' ? '، ' : ', ');
  return <section className="g-promotion-detail-section">
    <h2>{t(l('Offer details', 'تفاصيل الخصم'))}</h2>
    <dl className="g-promotion-facts">
      {discount.venueIds.length > 0 && <div><dt>{t(l('Participating venues', 'المطاعم المشاركة'))}</dt><dd>{join(venues.map(venue => t(venue.name))) || t(l('Unavailable', 'غير متاح'))}</dd></div>}
      {discount.destinations.length > 0 && <div><dt>{t(l('Eligible delivery locations', 'مواقع التوصيل المشمولة'))}</dt><dd>{join(discount.destinations.map(kind => t(destinations[kind])))}</dd></div>}
      {discount.maxQuantity !== undefined && <div><dt>{t(l('Maximum eligible quantity', 'الحد الأقصى للكمية المشمولة'))}</dt><dd>{formatNumber(discount.maxQuantity, locale)}</dd></div>}
    </dl>
    {scopeItems.length > 0 && <div className="g-promotion-prices"><h3>{t(l('Selected eligible items', 'أصناف مختارة مشمولة'))}</h3><p>{t(l('Menu prices before discount; your cart confirms the applicable offer.', 'أسعار القائمة قبل الخصم؛ تؤكد السلة العرض المنطبق.'))}</p><ul>{scopeItems.slice(0, 4).map(({venue, item}) => <li key={venue.id + ':' + item.id}><span>{t(item.name)}</span><Price minor={item.priceMinor} free={false}/></li>)}</ul></div>}
  </section>;
}

export function GuestPromotionDetail() {
  const { t, locale } = useLocale();
  const { id } = useParams();
  const { profileId, room, stay } = useGuestContext();
  const data = useCommerce(profileId);
  const context = getStay(profileId, room, stay);
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const campaign = data.campaigns.find(candidate => candidate.id === id);
  if (!campaign || (campaignState(campaign, context, data.now) !== 'active' && !offerAvailable(campaign, context, data.now))) return <Missing to={g('home')}/>;
  const artwork = selectedArtwork(campaign, locale, failed);
  const available = offerAvailable(campaign, context, data.now);
  const discount = discountLabel(campaign, locale);
  const destination = campaignDestination(campaign, data);
  const needsTarget = campaign.action.kind !== 'details' && campaign.action.kind !== 'information';
  return <div className="g-promotion-detail" data-testid="guest-promotion-detail">
    <Back to={g('home')} label={l('Back to your stay', 'العودة إلى إقامتك')}/>
    <article className="g-promotion-detail-layout">
      {artwork && <img className="g-promotion-art" src={artwork.src} alt={artwork.alt} width={640} height={640} loading="eager" decoding="async" onError={() => setFailed(previous => new Set([...previous, artwork.src]))}/>}
      <div className="g-promotion-detail-copy">
        <header><span className="g-promotion-label"><Tag size={16} aria-hidden="true"/>{t(l('Hotel offer', 'عرض من الفندق'))}</span>{discount && <strong className="g-promotion-discount">{discount}</strong>}<h1 className="ji-display">{t(campaign.title)}</h1><p>{t(campaign.description)}</p></header>
        <div className="g-promotion-timing"><Badge tone={available ? 'success' : 'warning'} dot>{t(available ? l('Available now', 'متاح الآن') : l('Outside offer hours', 'خارج ساعات العرض'))}</Badge><OfferHours window={campaign.availability}/></div>
        {!available && <Notice tone="warning">{t(l('You can read the details now. The offer can be used only during its stated availability.', 'يمكنك قراءة التفاصيل الآن. يُستخدم العرض خلال فترة الإتاحة المحددة فقط.'))}</Notice>}
        <DiscountDetails campaign={campaign} data={data}/>
        <section className="g-promotion-detail-section"><h2><CalendarDays size={18} aria-hidden="true"/>{t(l('Terms and conditions', 'الشروط والأحكام'))}</h2><p className="g-promotion-terms">{t(campaign.terms)}</p></section>
        {available && destination ? <ActionLink to={destination.to}>{t(destination.label)}</ActionLink> : available && needsTarget ? <Notice tone="warning">{t(l('The selected service or menu is currently unavailable.', 'الخدمة أو القائمة المحددة غير متاحة حالياً.'))}</Notice> : null}
        <GuestLink to={g('dining')} className="g-text-link">{t(l('See hotel dining', 'عرض مطاعم الفندق'))}<ArrowRight size={16} className="ji-directional" aria-hidden="true"/></GuestLink>
      </div>
    </article>
  </div>;
}
