import { useState } from 'react';
import { BarChart3, Clock3, Eye, MousePointerClick, ShoppingBag, CheckCircle2, Receipt, Tag, Utensils } from 'lucide-react';
import { Card, StatCard } from '@/components';
import { useCommerce } from '@/features/hotel-commerce/store';
import type { DiningOrder, DiningStatus, PropertyCommerce, DestinationKind } from '@/features/hotel-commerce/types';
import { formatMoney } from '@/lib/format';
import { HotelLink, HotelSection, HotelSelect, useHotel } from './common';
import './commerce-analytics.css';

type Period = 'today' | 'week' | 'all';
const destinations = ['room', 'pool', 'beach'] as const;
const statuses: readonly DiningStatus[] = ['pending', 'accepted', 'preparing', 'ready', 'on-way', 'delivered', 'rejected', 'cancelled', 'issue', 'clarification'];
const labels = {
  pending: ['Pending', 'قيد الانتظار'], accepted: ['Accepted', 'مقبول'], preparing: ['Preparing', 'قيد التحضير'], ready: ['Ready', 'جاهز'], 'on-way': ['On the way', 'في الطريق'], delivered: ['Delivered', 'تم التسليم'], rejected: ['Rejected', 'مرفوض'], cancelled: ['Cancelled', 'ملغى'], issue: ['Delivery issue', 'مشكلة في التسليم'], clarification: ['Clarification', 'بحاجة إلى توضيح'],
} as const;
const destinationLabels = { room: ['Room', 'الغرفة'], pool: ['Pool', 'المسبح'], beach: ['Beach', 'الشاطئ'] } as const;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const percent = (numerator: number, denominator: number) => denominator ? numerator / denominator * 100 : null;
const average = (values: number[]) => values.length ? sum(values) / values.length : null;
const pair = (campaign: string, stay: string) => JSON.stringify([campaign, stay]);
const campaignsForOrder = (order: DiningOrder) => new Set([order.campaignId, ...order.pricing.lines.map(line => line.campaignId)].filter((id): id is string => !!id));

function periodStart(now: string, period: Period) {
  if (period === 'all') return -Infinity;
  const date = new Date(Date.parse(now) + 3 * 3600000).toISOString().slice(0, 10);
  return Date.parse(date + 'T00:00:00+03:00') - (period === 'week' ? 6 : 0) * 86_400_000;
}

/** Creation-time cohort; all recorded statuses and values evaluated through the controlled clock. */
export function commerceMetrics(data: PropertyCommerce, period: Period) {
  const end = Date.parse(data.now), start = periodStart(data.now, period);
  const inside = (at: string) => Date.parse(at) >= start && Date.parse(at) <= end;
  const orders = data.orders.filter(order => inside(order.createdAt)).map(order => {
    const events = order.events.filter(event => Date.parse(event.at) <= end);
    return { ...order, events, status: events[events.length - 1]?.status ?? 'pending' } as DiningOrder;
  });
  const delivered = orders.filter(order => order.status === 'delivered');
  const validOrders = orders.filter(order => order.status !== 'cancelled' && order.status !== 'rejected');
  const interactions = data.interactions.filter(event => inside(event.at));
  const impressions = interactions.filter(event => event.kind === 'impression');
  const clicks = interactions.filter(event => event.kind === 'click');
  const exposed = new Set(impressions.map(event => pair(event.campaignId, event.stayId)));
  const clicked = new Set(clicks.map(event => pair(event.campaignId, event.stayId)).filter(key => exposed.has(key)));
  const converted = new Set(validOrders.flatMap(order => [...campaignsForOrder(order)].map(id => pair(id, order.stayId))).filter(key => exposed.has(key)));
  function minutes(order: DiningOrder, status: DiningStatus) {
    const event = order.events.find(item => item.status === status);
    const elapsed = event ? (Date.parse(event.at) - Date.parse(order.createdAt)) / 60_000 : NaN;
    return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null;
  }
  const acceptanceTimes = orders.map(order => minutes(order, 'accepted')).filter((n): n is number => n !== null);
  const deliveryTimes = delivered.map(order => minutes(order, 'delivered')).filter((n): n is number => n !== null);
  const campaignRows = data.campaigns.map(campaign => {
    const seen = new Set(impressions.filter(event => event.campaignId === campaign.id).map(event => event.stayId));
    const touched = new Set(clicks.filter(event => event.campaignId === campaign.id && seen.has(event.stayId)).map(event => event.stayId));
    const attributed = validOrders.filter(order => campaignsForOrder(order).has(campaign.id));
    const deliveredAttributed = attributed.filter(order => order.status === 'delivered');
    const convertedStays = new Set(attributed.filter(order => seen.has(order.stayId)).map(order => order.stayId));
    return { campaign, impressions: impressions.filter(event => event.campaignId === campaign.id).length, clicks: clicks.filter(event => event.campaignId === campaign.id).length, reach: seen.size, ctr: percent(touched.size, seen.size), conversion: percent(convertedStays.size, seen.size), orders: attributed.length, deliveredValue: sum(deliveredAttributed.map(order => order.pricing.totalMinor)), discount: sum(deliveredAttributed.flatMap(order => order.pricing.lines.filter(line => line.campaignId === campaign.id).map(line => line.discountMinor))) };
  });
  const byDestination = destinations.map(kind => ({ kind, orders: orders.filter(order => order.destination.kind === kind).length, delivered: delivered.filter(order => order.destination.kind === kind).length, value: sum(delivered.filter(order => order.destination.kind === kind).map(order => order.pricing.totalMinor)) }));
  const byStatus = statuses.map(status => ({ status, count: orders.filter(order => order.status === status).length }));
  const byVenue = data.venues.map(venue => ({ venue, orders: orders.filter(order => order.venueId === venue.id).length, delivered: delivered.filter(order => order.venueId === venue.id).length, value: sum(delivered.filter(order => order.venueId === venue.id).map(order => order.pricing.totalMinor)) }));
  return { orders, delivered, validOrders, impressions: impressions.length, clicks: clicks.length, reach: exposed.size, ctr: percent(clicked.size, exposed.size), conversion: percent(converted.size, exposed.size), deliveredValue: sum(delivered.map(order => order.pricing.totalMinor)), discount: sum(delivered.map(order => order.pricing.discountMinor)), averageOrderValue: average(delivered.map(order => order.pricing.totalMinor)), completion: percent(delivered.length, orders.length), averageAcceptance: average(acceptanceTimes), acceptanceCount: acceptanceTimes.length, averageDelivery: average(deliveryTimes), deliveryCount: deliveryTimes.length, campaignRows, byDestination, byStatus, byVenue };
}

export function CommerceAnalytics() {
  const { tr, t, profileId, locale, number, date, time } = useHotel();
  const data = useCommerce(profileId);
  const [period, setPeriod] = useState<Period>('all');
  const m = commerceMetrics(data, period);
  const money = (value: number) => formatMoney(Math.round(value), locale);
  const rate = (value: number | null) => value === null ? '—' : new Intl.NumberFormat(locale === 'ar' ? 'ar-JO' : 'en', { style: 'percent', maximumFractionDigits: 1 }).format(value / 100);
  const minutes = (value: number | null) => value === null ? '—' : tr(number(Math.round(value)) + ' min', number(Math.round(value)) + ' د');
  const destination = (kind: DestinationKind) => tr(destinationLabels[kind][0], destinationLabels[kind][1]);
  const tableHead = (items: string[]) => <thead><tr>{items.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>;
  const empty = tr('No activity in this period. Complete a guest journey to see the results here.', 'لا يوجد نشاط في هذه الفترة. أكمل رحلة نزيل لعرض النتائج هنا.');
  return <section className="commerce-analytics" aria-labelledby="commerce-analytics-title" data-testid="commerce-analytics">
    <Card className="commerce-analytics-heading"><div><span className="commerce-analytics-kicker"><BarChart3 size={17} aria-hidden="true"/>{tr('In-house commerce', 'تجارة الفندق')}</span><h2 id="commerce-analytics-title">{tr('Promotions & dining performance', 'أداء العروض والمطاعم')}</h2><p>{tr('Activity for this property through the simulated hotel clock.', 'نشاط هذا الفندق حتى الوقت المحدد في ساعة المحاكاة.')}</p></div><div className="commerce-analytics-period"><small><Clock3 size={15} aria-hidden="true"/><bdi>{date(data.now)} · {time(data.now)}</bdi></small><HotelSelect label={tr('Commerce period', 'فترة تجارة الفندق')} value={period} onChange={value => setPeriod(value as Period)} options={[{value:'today',label:tr('Today','اليوم')},{value:'week',label:tr('Last 7 calendar days','آخر ٧ أيام تقويمية')},{value:'all',label:tr('All recorded activity','كل النشاط المسجل')}]}/></div></Card>
    <div className="hotel-stat-grid commerce-analytics-stats">
      <StatCard icon={Eye} label={tr('Impressions', 'مرات الظهور')} value={number(m.impressions)} detail={tr(number(m.reach) + ' unique campaign/stay pairs', number(m.reach) + ' أزواج عرض وإقامة فريدة')}/>
      <StatCard icon={MousePointerClick} label={tr('Clicks / unique CTR', 'النقرات / نسبة النقر الفريدة')} value={number(m.clicks)} detail={rate(m.ctr) + ' · ' + tr('exposed pairs clicked', 'أزواج الظهور التي نقرت')}/>
      <StatCard icon={Tag} label={tr('Offer conversion', 'تحويل العروض')} value={rate(m.conversion)} detail={tr('Exposed pairs with an attributed order', 'أزواج الظهور ذات طلب مرتبط بالعرض')}/>
      <StatCard icon={ShoppingBag} label={tr('Dining orders', 'طلبات المطاعم')} value={number(m.orders.length)} detail={tr(number(m.validOrders.length) + ' not rejected or cancelled', number(m.validOrders.length) + ' غير مرفوضة أو ملغاة')}/>
      <StatCard icon={CheckCircle2} label={tr('Delivery rate', 'نسبة التسليم')} value={rate(m.completion)} detail={tr(number(m.delivered.length) + ' delivered / all orders', number(m.delivered.length) + ' مسلمة / كل الطلبات')}/>
      <StatCard icon={Receipt} label={tr('Delivered order value', 'قيمة الطلبات المسلمة')} value={money(m.deliveredValue)} detail={tr('Includes tax and service; not payment', 'شاملة الضريبة والخدمة؛ ليست دفعات')}/>
      <StatCard icon={Tag} label={tr('Delivered discounts', 'خصومات الطلبات المسلمة')} value={money(m.discount)} detail={tr('Saved from confirmed line prices', 'من الأسعار المؤكدة لعناصر الطلب')}/>
      <StatCard icon={Utensils} label={tr('Average delivered order', 'متوسط الطلب المسلّم')} value={m.averageOrderValue === null ? '—' : money(m.averageOrderValue)} detail={tr('Delivered value / delivered orders', 'القيمة المسلمة / عدد الطلبات المسلمة')}/>
    </div>
    <div className="commerce-analytics-grid">
      <HotelSection title={tr('Delivery destinations', 'وجهات التسليم')} subtitle={tr('Share of all created dining orders', 'حصة الوجهة من جميع الطلبات المنشأة')}>
        {m.byDestination.map(row => <div className="commerce-analytics-destination" key={row.kind}><div><strong>{destination(row.kind)}</strong><bdi>{number(row.orders)} · {rate(percent(row.orders, m.orders.length))}</bdi></div><div className="commerce-analytics-track" aria-hidden="true"><span style={{width: (percent(row.orders, m.orders.length) ?? 0) + '%'}}/></div><small>{tr(number(row.delivered) + ' delivered · ', number(row.delivered) + ' مسلمة · ')}<bdi>{money(row.value)}</bdi></small></div>)}
      </HotelSection>
      <HotelSection title={tr('Fulfillment', 'تنفيذ الطلبات')} subtitle={tr('Time from order creation to the recorded milestone', 'الوقت من إنشاء الطلب حتى المرحلة المسجلة')}>
        <dl className="commerce-analytics-timing"><div><dt>{tr('Average acceptance', 'متوسط وقت القبول')}</dt><dd><bdi>{minutes(m.averageAcceptance)}</bdi><small>{tr(number(m.acceptanceCount) + ' recorded acceptances', number(m.acceptanceCount) + ' عمليات قبول مسجلة')}</small></dd></div><div><dt>{tr('Average delivery', 'متوسط وقت التسليم')}</dt><dd><bdi>{minutes(m.averageDelivery)}</bdi><small>{tr(number(m.deliveryCount) + ' recorded deliveries', number(m.deliveryCount) + ' عمليات تسليم مسجلة')}</small></dd></div></dl>
        <div className="commerce-analytics-statuses">{m.byStatus.filter(row => row.count > 0).map(row => <div key={row.status}><span>{tr(labels[row.status][0], labels[row.status][1])}</span><strong>{number(row.count)}</strong></div>)}{m.orders.length === 0 && <p>{empty}</p>}</div>
      </HotelSection>
    </div>
    <HotelSection title={tr('Campaign results', 'نتائج الحملات')} subtitle={tr('Measured from recorded impressions, clicks and linked order snapshots.', 'تُقاس من مرات الظهور والنقرات المسجلة ونسخ الطلبات المرتبطة.')} action={<HotelLink to="/hotel/promotions">{tr('Manage promotions','إدارة العروض')}</HotelLink>}>
      <div className="ji-table-wrap commerce-analytics-table" tabIndex={0} role="region" aria-label={tr('Campaign results table', 'جدول نتائج الحملات')}><table className="ji-table">{tableHead([tr('Campaign','الحملة'),tr('Impressions','الظهور'),tr('Clicks','النقرات'),tr('Unique CTR','نسبة النقر'),tr('Conversion','التحويل'),tr('Orders','الطلبات'),tr('Delivered value','القيمة المسلمة'),tr('Discount','الخصم')])}<tbody>{m.campaignRows.map(row => <tr key={row.campaign.id}><th scope="row">{t(row.campaign.title)}</th><td>{number(row.impressions)}</td><td>{number(row.clicks)}</td><td><bdi>{rate(row.ctr)}</bdi></td><td><bdi>{rate(row.conversion)}</bdi></td><td>{number(row.orders)}</td><td><bdi>{money(row.deliveredValue)}</bdi></td><td><bdi>{money(row.discount)}</bdi></td></tr>)}</tbody></table>{m.campaignRows.length===0 && <p className="commerce-analytics-empty">{empty}</p>}</div>
    </HotelSection>
    <HotelSection title={tr('Venue performance', 'أداء المطاعم')} action={<HotelLink to="/hotel/requests?type=dining">{tr('Dining requests','طلبات المطاعم')}</HotelLink>}><div className="ji-table-wrap commerce-analytics-table" role="region" aria-label={tr('Venue performance table','جدول أداء المطاعم')} tabIndex={0}><table className="ji-table">{tableHead([tr('Venue','المطعم'),tr('Orders','الطلبات'),tr('Delivered','المسلمة'),tr('Delivered value','القيمة المسلمة')])}<tbody>{m.byVenue.map(row => <tr key={row.venue.id}><th scope="row">{t(row.venue.name)}</th><td>{number(row.orders)}</td><td>{number(row.delivered)}</td><td><bdi>{money(row.value)}</bdi></td></tr>)}</tbody></table></div></HotelSection>
    <Card className="hotel-methodology"><BarChart3 size={21} aria-hidden="true"/><div><strong>{tr('How these figures are calculated', 'طريقة احتساب المؤشرات')}</strong><p>{tr('Orders are grouped by creation date. Status and events are counted through the selected clock. Unique click and conversion rates divide exposed campaign/stay pairs that clicked or created a non-cancelled, non-rejected attributed order by all exposed pairs in the period. Campaign value may overlap when an order references several campaigns; discounts use the matching lines only. Delivered value is an order total, not collected revenue. An em dash means no denominator or recorded milestone.', 'تُجمّع الطلبات حسب تاريخ إنشائها وتُحتسب الحالات والأحداث حتى وقت المحاكاة. تُقسم أزواج الحملة والإقامة التي ظهرت ونقرت أو أنشأت طلباً مرتبطاً غير ملغى أو مرفوض على كل أزواج الظهور في الفترة. قد تتداخل قيم الحملات عند ارتباط الطلب بعدة حملات؛ وتُحسب الخصومات من العناصر المرتبطة فقط. القيمة المسلمة هي إجمالي الطلب وليست إيراداً محصّلاً. تشير الشرطة إلى عدم وجود مقام أو مرحلة مسجلة.')}</p></div></Card>
  </section>;
}
