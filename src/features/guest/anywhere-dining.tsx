import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, BedDouble, CheckCircle2, Clock3, MapPin, Minus, Plus, ShoppingBag, Trash2, Utensils, Waves, Umbrella, ChevronRight, ReceiptText } from 'lucide-react';
import { useLocale } from '@/app/providers';
import { Badge, Button, SearchField, Timeline } from '@/components';
import { formatDate, formatNumber } from '@/lib/format';
import {
  destinationLabel, getCart, getCommerce, getStay, guestCancelOrder, inWindow,
  makeId, offerAvailable, quoteCart, saveCart, submitOrder, useCommerce, venueOpen,
} from '@/features/hotel-commerce/store';
import { activeStay } from '@/features/hotel-commerce/selectors';
import type {
  CartLine, DeliveryDestination, DestinationKind, DiningCart, DiningOrder, DiningStatus,
  HotelDiningVenue, MenuItem, PricingSnapshot, PropertyCommerce, StayContext,
} from '@/features/hotel-commerce/types';
import {
  ActionLink, EmptyCatalog, GuestLink, Heading, HelpLink, Missing, Notice, Photo, Price, Quantity,
  SectionHead, StayWarning, SummaryRows, g, l, useGuestContext,
} from './common';
import './guest-anywhere-dining.css';

const route = (venueId: string, step = '') => g('dining/resort/' + encodeURIComponent(venueId) + (step ? '/' + step : ''));
const orderRoute = (id: string) => g('dining-orders/' + encodeURIComponent(id));
const kinds: DestinationKind[] = ['room', 'pool', 'beach'];
const maxQuantity = 20;
const maxNoteLength = 500;
const kindLabels = {
  room: l('My room', 'غرفتي'),
  pool: l('Poolside', 'بجانب المسبح'),
  beach: l('Beach', 'الشاطئ'),
};
const kindIcons = { room: BedDouble, pool: Waves, beach: Umbrella };
const settlementLabels = {
  hotel: l('Settled with the hotel', 'التسوية لدى الفندق'),
  delivery: l('Settled on delivery', 'التسوية عند التسليم'),
  'room-account': l('Room account, subject to hotel approval', 'حساب الغرفة، بعد موافقة الفندق'),
};
const statusLabels: Record<DiningStatus, ReturnType<typeof l>> = {
  pending: l('Order received', 'تم استلام الطلب'),
  accepted: l('Accepted', 'تم قبول الطلب'),
  preparing: l('Preparing', 'قيد التحضير'),
  ready: l('Ready', 'جاهز'),
  'on-way': l('On the way', 'في الطريق'),
  delivered: l('Delivered', 'تم التسليم'),
  rejected: l('Not accepted', 'لم يُقبل الطلب'),
  cancelled: l('Cancelled', 'ملغى'),
  issue: l('Delivery issue', 'مشكلة في التسليم'),
  clarification: l('Clarification needed', 'بحاجة إلى توضيح'),
};
const errors: Record<string, ReturnType<typeof l>> = {
  'stay-inactive': l('An active stay is required to place an order.', 'يلزم وجود إقامة نشطة لإرسال الطلب.'),
  'venue-unavailable': l('This kitchen is not accepting orders right now.', 'المطبخ لا يستقبل الطلبات حالياً.'),
  'cart-empty': l('Add something from the menu first.', 'أضف صنفاً من القائمة أولاً.'),
  'item-unavailable': l('An item in your cart is no longer available. Please remove it or choose another.', 'أحد الأصناف لم يعد متاحاً. احذفه أو اختر صنفاً آخر.'),
  'invalid-quantity': l('Check the quantities in your cart.', 'تحقق من الكميات في سلتك.'),
  'modifier-unavailable': l('A selected option is no longer available. Please remove the item and choose its options again.', 'أحد الخيارات لم يعد متاحاً. احذف الصنف واختر خياراته مجدداً.'),
  'destination-required': l('Choose where you would like your order delivered.', 'حدد المكان الذي تريد استلام طلبك فيه.'),
  'destination-unavailable': l('Delivery to this location is unavailable for the selected items or kitchen. Choose another destination or update your cart.', 'التوصيل إلى هذا المكان غير متاح للأصناف المختارة أو للمطبخ. اختر مكاناً آخر أو عدّل السلة.'),
  'room-mismatch': l('Use the room associated with your current stay.', 'استخدم الغرفة المرتبطة بإقامتك الحالية.'),
  'point-required': l('Select your table, lounger or delivery point.', 'حدد طاولتك أو كرسي الاسترخاء أو نقطة الاستلام.'),
  'point-unavailable': l('This delivery point is no longer available. Choose another.', 'نقطة الاستلام غير متاحة حالياً. اختر نقطة أخرى.'),
  'item-destination-unavailable': l('Some items cannot be delivered to this destination. Choose another destination or edit the cart.', 'لا يمكن توصيل بعض الأصناف إلى هذا المكان. اختر مكاناً آخر أو عدّل السلة.'),
  'note-too-long': l('Please shorten your note or delivery instructions.', 'يرجى اختصار ملاحظتك أو تعليمات التوصيل.'),
  'invalid-price': l('An item price is currently unavailable. Please contact the hotel.', 'سعر أحد الأصناف غير متاح حالياً. يرجى التواصل مع الفندق.'),
  'price-changed': l('Review the updated total before confirming.', 'راجع الإجمالي المحدّث قبل التأكيد.'),
  'cart-invalid': l('Your cart could not be confirmed. Return to your cart and check its contents.', 'تعذر تأكيد السلة. عد إلى السلة وتحقق من محتواها.'),
};
const totalQuantity = (cart: DiningCart) => cart.lines.reduce((sum, line) => sum + line.quantity, 0);
const toneFor = (status: DiningStatus) => status === 'delivered' ? 'success' as const : status === 'cancelled' || status === 'rejected' || status === 'issue' ? 'danger' as const : status === 'clarification' ? 'warning' as const : 'neutral' as const;

function useDiningContext() {
  const guest = useGuestContext();
  const data = useCommerce(guest.profileId);
  const stay = getStay(guest.profileId, guest.room, guest.stay);
  return { ...guest, data, stayContext: stay, isActive: activeStay(stay, data.now) };
}
function useVenueCart() {
  const context = useDiningContext();
  const { id } = useParams();
  const venue = context.data.venues.find(v => v.id === id);
  const cart = venue ? getCart(context.data, context.stayContext.id, venue.id) : undefined;
  function update(change: (cart: DiningCart) => DiningCart) {
    if (!venue) return;
    const latest = getCart(getCommerce(context.profileId), context.stayContext.id, venue.id);
    saveCart(context.profileId, context.stayContext.id, change(latest));
  }
  return { ...context, venue, cart, update };
}
function Status({ status }: { status: DiningStatus }) {
  const { t } = useLocale();
  return <Badge tone={toneFor(status)} dot>{t(statusLabels[status])}</Badge>;
}
function Errors({ codes }: { codes: string[] }) {
  const { t } = useLocale();
  if (!codes.length) return null;
  return <Notice tone="warning"><ul className="gad-errors">{[...new Set(codes)].map(code => <li key={code}>{t(errors[code] || l('Please check your order details and try again.', 'تحقق من تفاصيل الطلب وحاول مجدداً.'))}</li>)}</ul></Notice>;
}
function DestinationTags({ destinations }: { destinations: DestinationKind[] }) {
  const { t } = useLocale();
  return <div className="gad-destination-tags">{kinds.filter(kind => destinations.includes(kind)).map(kind => {
    const Icon = kindIcons[kind];
    return <span key={kind}><Icon size={16} aria-hidden="true"/>{t(kindLabels[kind])}</span>;
  })}</div>;
}
function CartLink({ venue, cart }: { venue: HotelDiningVenue; cart: DiningCart }) {
  const { t, locale } = useLocale();
  return <GuestLink className="gad-cart-link" to={route(venue.id, 'cart')}>
    <ShoppingBag size={21} aria-hidden="true"/>
    <span>{t(l('Your cart', 'سلتك'))}</span>
    <bdi>{formatNumber(totalQuantity(cart), locale)}</bdi>
    <ArrowRight size={17} className="ji-directional" aria-hidden="true"/>
  </GuestLink>;
}
function MenuCard({ item, disabled, offerPrice, onAdd }: { item: MenuItem; disabled: boolean; offerPrice?: number; onAdd: (item: MenuItem) => void }) {
  const { t } = useLocale();
  return <article className="gad-menu-card">
    <div className="gad-menu-image"><Photo name={item.image} alt={item.name}/>{!item.available && <Badge tone="warning">{t(l('Unavailable', 'غير متاح'))}</Badge>}</div>
    <div className="gad-menu-info">
      <h3>{t(item.name)}</h3>
      <p>{t(item.description)}</p>
      {t(item.dietary).trim() && <small>{t(item.dietary)}</small>}
      <DestinationTags destinations={item.destinations}/>
      <div className="gad-menu-bottom"><div className="gad-menu-price">{offerPrice !== undefined ? <><s><Price minor={item.priceMinor} free={false}/></s><Price minor={offerPrice} free={false}/><small>{t(l('With eligible offer', 'مع العرض المؤهل'))}</small></> : <Price minor={item.priceMinor} free={false}/>}</div><Button variant="secondary" disabled={disabled || !item.available} onClick={() => onAdd(item)} aria-label={t(l('Add', 'أضف')) + ' ' + t(item.name)}><Plus size={17} aria-hidden="true"/>{t(l('Add', 'أضف'))}</Button></div>
    </div>
  </article>;
}
function ItemEditor({ item, initial, onSave, onClose }: { item: MenuItem; initial?: CartLine; onSave: (quantity: number, modifiers: string[], note: string) => void; onClose: () => void }) {
  const { t } = useLocale();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const [modifiers, setModifiers] = useState(initial?.modifierIds.filter(id => item.modifiers.some(m => m.id === id)) ?? []);
  const [note, setNote] = useState(initial?.note ?? '');
  const subtotal = (item.priceMinor + item.modifiers.filter(m => modifiers.includes(m.id)).reduce((sum, m) => sum + m.priceMinor, 0)) * quantity;
  return <section className="g-panel g-form-panel gad-editor" aria-label={t(item.name)}>
    <div className="gad-editor-heading"><div><span className="g-kicker">{t(l('Make it yours', 'على ذوقك'))}</span><h2 ref={heading} tabIndex={-1}>{t(item.name)}</h2></div><Button variant="ghost" onClick={onClose}>{t(l('Close', 'إغلاق'))}</Button></div>
    {item.modifiers.length > 0 && <fieldset className="gad-fieldset"><legend>{t(l('Extras & options', 'الإضافات والخيارات'))}</legend>{item.modifiers.map(m => <label className="gad-check" key={m.id}><input type="checkbox" checked={modifiers.includes(m.id)} onChange={e => setModifiers(current => e.target.checked ? [...current, m.id] : current.filter(id => id !== m.id))}/><span>{t(m.name)}</span><Price minor={m.priceMinor} free={false}/></label>)}</fieldset>}
    <label className="gad-field"><span>{t(l('Kitchen note (optional)', 'ملاحظة للمطبخ (اختيارية)'))}</span><textarea maxLength={maxNoteLength} rows={2} placeholder={t(l('Anything we should know?', 'هل هناك ما ينبغي معرفته؟'))} value={note} onChange={e => setNote(e.target.value)}/></label>
    <Quantity value={quantity} onChange={setQuantity} max={maxQuantity}/>
    <small className="g-muted">{t(l('Item subtotal before eligible discounts and charges.', 'المجموع الفرعي للصنف قبل الخصومات والرسوم المطبقة.'))}</small>
    <Button size="lg" onClick={() => onSave(quantity, modifiers, note.trim())} disabled={!item.available}><ShoppingBag size={18} aria-hidden="true"/>{t(initial ? l('Update item', 'تحديث الصنف') : l('Add to cart', 'إضافة إلى السلة'))} · <Price minor={subtotal} free={false}/></Button>
  </section>;
}

export function GuestDiningMenu() {
  const { profileId, room, stay, params } = useGuestContext();
  const { id } = useParams();
  return <GuestDiningMenuPage key={[profileId, room, stay, id, params.get('campaign'), params.get('category'), params.get('items')].join('/')}/>;
}
function GuestDiningMenuPage() {
  const { t } = useLocale();
  const { venue, cart, data, stayContext, params, isActive, update, profileId } = useVenueCart();
  const requestedCategory = params.get('category') || '';
  const requestedItems = (params.get('items') || '').split(',').filter(Boolean);
  const campaignId = params.get('campaign');
  const campaign = data.campaigns.find(c => c.id === campaignId);
  const campaignValid = !!campaign && offerAvailable(campaign, stayContext, data.now);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{ itemId: string; scope: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [added, setAdded] = useState('');
  const scope = stayContext.id + '/' + venue?.id;
  if (!venue || !cart) return <Missing to={g('dining')}/>;
  const selectedCategory = category ?? (venue.categories.some(c => c.id === requestedCategory) ? requestedCategory : '');
  const open = venueOpen(venue, data.now);
  const curated = !showAll && requestedItems.length > 0;
  const shown = venue.items.filter(item => (!selectedCategory || item.categoryId === selectedCategory) && (!curated || requestedItems.includes(item.id)) && [item.name.en, item.name.ar, item.description.en, item.description.ar].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const editingItem = editor?.scope === scope ? venue.items.find(i => i.id === editor.itemId) : undefined;
  const saveItem = (quantity: number, modifierIds: string[], note: string) => {
    if (!editingItem || !isActive) return;
    const latestData = getCommerce(profileId);
    const latestVenue = latestData.venues.find(v => v.id === venue.id);
    const latestItem = latestVenue?.items.find(i => i.id === editingItem.id);
    if (!latestVenue || !latestItem?.available || !activeStay(stayContext, latestData.now) || !venueOpen(latestVenue, latestData.now)) return;
    const activeCampaign = latestData.campaigns.find(c => c.id === campaignId);
    update(current => {
      const line: CartLine = { id: makeId('line'), itemId: latestItem.id, quantity, modifierIds, note };
      return { ...current, lines: [...current.lines, line], campaignId: activeCampaign && offerAvailable(activeCampaign, stayContext, latestData.now) ? activeCampaign.id : current.campaignId };
    });
    setEditor(null);
    setAdded(t(editingItem.name));
  };
  return <div className="gad-page">
    <Heading title={venue.name} description={venue.description} back={route(venue.id)} tag={l('Order from your hotel', 'اطلب من فندقك')}/>
    <StayWarning/>
    <div className="gad-venue-strip"><Photo name={venue.image} alt={venue.name} eager/><div><Badge tone={open ? 'success' : 'warning'} dot>{t(open ? l('Kitchen open', 'المطبخ مفتوح') : l('Kitchen closed', 'المطبخ مغلق'))}</Badge><DestinationTags destinations={venue.destinations}/><span className="g-meta"><Clock3 size={16} aria-hidden="true"/>{t(l('Opening hours', 'ساعات العمل'))} <bdi>{venue.hours.start} – {venue.hours.end}</bdi></span></div><CartLink venue={venue} cart={cart}/></div>
    {!open && <Notice tone="warning">{t(errors['venue-unavailable'])}</Notice>}
    {campaign && <Notice tone={campaignValid ? 'success' : 'warning'}><strong>{t(campaign.title)}</strong><p>{t(campaignValid ? campaign.description : l('This offer is not currently available for your stay. You can still browse the full menu.', 'العرض غير متاح لإقامتك حالياً. يمكنك تصفح القائمة كاملة.'))}</p></Notice>}
    <div className="gad-menu-tools"><SearchField value={search} onChange={e => setSearch(e.target.value)} placeholder={t(l('Find a dish or drink', 'ابحث عن طبق أو مشروب'))}/><div className="g-filter-tabs" aria-label={t(l('Menu categories', 'أقسام القائمة'))}><button aria-pressed={!selectedCategory && !curated} onClick={() => { setCategory(''); setShowAll(true); }}>{t(l('All items', 'كل الأصناف'))}</button>{venue.categories.map(c => <button key={c.id} aria-pressed={selectedCategory === c.id} onClick={() => { setCategory(c.id); setShowAll(true); }}>{t(c.name)}</button>)}</div></div>
    {curated && <div className="gad-inline"><span>{t(l('Selected menu items', 'أصناف مختارة'))}</span><Button variant="ghost" onClick={() => { setCategory(''); setShowAll(true); }}>{t(l('Show full menu', 'عرض القائمة كاملة'))}</Button></div>}
    {added && <p className="gad-added" role="status"><CheckCircle2 size={18} aria-hidden="true"/>{added} · {t(l('Added to cart', 'تمت الإضافة إلى السلة'))}</p>}
    {shown.length ? <div className="gad-menu-grid">{shown.map(item => {
      const preview = quoteCart(data, stayContext, { id: 'menu-price', venueId: venue.id, lines: [{ id: 'menu-price', itemId: item.id, quantity: 1, modifierIds: [], note: '' }] }).pricing.lines[0];
      return <div className="gad-menu-group" key={item.id}><MenuCard item={item} disabled={!isActive || !open || cart.lines.length >= 100} offerPrice={preview && preview.discountMinor > 0 ? preview.totalMinor : undefined} onAdd={item => { setAdded(''); setEditor({ itemId: item.id, scope }); }}/>{editingItem?.id === item.id && <ItemEditor key={scope + item.id} item={item} onSave={saveItem} onClose={() => setEditor(null)}/>}</div>;
    })}</div> : <EmptyCatalog reset={() => { setSearch(''); setCategory(''); setShowAll(true); }}/>}
    <div className="gad-menu-end"><CartLink venue={venue} cart={cart}/></div>
    <HelpLink/>
  </div>;
}

function PriceSummary({ pricing }: { pricing: PricingSnapshot }) {
  const { t } = useLocale();
  return <div className="gad-pricing"><SummaryRows rows={[
    { label: l('Subtotal', 'المجموع الفرعي'), value: <Price minor={pricing.subtotalMinor} free={false}/> },
    ...(pricing.discountMinor > 0 ? [{ label: l('Offer savings', 'توفير العرض'), value: <>− <Price minor={pricing.discountMinor} free={false}/></> }] : []),
    { label: l('Tax', 'الضريبة'), value: <Price minor={pricing.taxMinor} free={false}/> },
    { label: l('Service', 'الخدمة'), value: <Price minor={pricing.serviceMinor} free={false}/> },
  ]}/><div className="g-total"><strong>{t(l('Total', 'الإجمالي'))}</strong><Price minor={pricing.totalMinor} free={false}/></div></div>;
}
function CartLineCard({ line, venue, pricing, onEdit, onRemove, onQuantity }: { line: CartLine; venue: HotelDiningVenue; pricing: PricingSnapshot; onEdit: () => void; onRemove: () => void; onQuantity: (q: number) => void }) {
  const { t } = useLocale();
  const item = venue.items.find(i => i.id === line.itemId);
  const priced = pricing.lines.find(i => i.id === line.id);
  return <article className="gad-cart-item">
    <div className="gad-cart-item-main">{item ? <Photo name={item.image} alt={item.name}/> : <span className="g-icon-tile"><Utensils size={24} aria-hidden="true"/></span>}<div><h3>{item ? t(item.name) : t(l('Unavailable item', 'صنف غير متاح'))}</h3>{!item?.available && <Badge tone="warning">{t(l('Unavailable', 'غير متاح'))}</Badge>}{priced?.modifierNames.length ? <p>{priced.modifierNames.map(t).join(' · ')}</p> : null}{line.note && <p>{t(l('Note', 'ملاحظة'))}: {line.note}</p>}</div><div className="gad-line-price">{priced ? <>{priced.discountMinor > 0 && <s><Price minor={priced.originalMinor} free={false}/></s>}<Price minor={priced.totalMinor} free={false}/></> : '—'}</div></div>
    <div className="gad-cart-item-controls"><div className="gad-small-quantity"><Button variant="secondary" aria-label={t(l('Decrease quantity', 'تقليل الكمية'))} disabled={line.quantity <= 1} onClick={() => onQuantity(line.quantity - 1)}><Minus size={18}/></Button><output aria-live="polite">{line.quantity}</output><Button variant="secondary" aria-label={t(l('Increase quantity', 'زيادة الكمية'))} disabled={line.quantity >= maxQuantity} onClick={() => onQuantity(line.quantity + 1)}><Plus size={18}/></Button></div><Button variant="ghost" disabled={!item?.available} onClick={onEdit}>{t(l('Edit', 'تعديل'))}</Button><Button variant="ghost" aria-label={t(l('Remove item', 'حذف الصنف'))} onClick={onRemove}><Trash2 size={18} aria-hidden="true"/></Button></div>
  </article>;
}
export function GuestDiningCart() {
  const { profileId, room, stay } = useGuestContext();
  const { id } = useParams();
  return <GuestDiningCartPage key={[profileId, room, stay, id].join('/')}/>;
}
function GuestDiningCartPage() {
  const { t } = useLocale();
  const { venue, cart, data, stayContext, update, isActive } = useVenueCart();
  const [editing, setEditing] = useState<{ lineId: string; scope: string } | null>(null);
  const scope = stayContext.id + '/' + venue?.id;
  if (!venue || !cart) return <Missing to={g('dining')}/>;
  const quote = quoteCart(data, stayContext, cart);
  const editingLine = editing?.scope === scope ? cart.lines.find(line => line.id === editing.lineId) : undefined;
  const editingItem = venue.items.find(item => item.id === editingLine?.itemId);
  const changeLine = (id: string, change: (line: CartLine) => CartLine) => update(current => ({ ...current, lines: current.lines.map(line => line.id === id ? change(line) : line) }));
  // The delivery selection can be corrected at checkout; item/venue/stay errors block it.
  const blocking = quote.errors.filter(code => !['destination-required', 'destination-unavailable', 'item-destination-unavailable', 'room-mismatch', 'point-required', 'point-unavailable'].includes(code));
  return <div className="gad-page">
    <Heading title={l('Your cart', 'سلتك')} description={venue.name} back={route(venue.id, 'menu')} tag={l('Review your selection', 'راجع اختياراتك')}/>
    <StayWarning/>
    {!cart.lines.length ? <article className="g-panel g-form-panel gad-empty"><ShoppingBag size={38} aria-hidden="true"/><h2>{t(l('Your cart is empty', 'سلتك فارغة'))}</h2><p>{t(l('Explore the menu and choose something you love.', 'استكشف القائمة واختر ما تحب.'))}</p><ActionLink to={route(venue.id, 'menu')}>{t(l('Browse menu', 'تصفح القائمة'))}</ActionLink></article> : <div className="gad-two-columns">
      <section className="gad-cart-items" aria-label={t(l('Selected items', 'الأصناف المختارة'))}>
        {cart.lines.map(line => <div className="gad-menu-group" key={line.id}><CartLineCard line={line} venue={venue} pricing={quote.pricing} onEdit={() => setEditing({ lineId: line.id, scope })} onRemove={() => update(current => ({ ...current, lines: current.lines.filter(i => i.id !== line.id) }))} onQuantity={quantity => changeLine(line.id, current => ({ ...current, quantity }))}/>{editingLine?.id === line.id && editingItem && <ItemEditor key={editingLine.id} item={editingItem} initial={editingLine} onClose={() => setEditing(null)} onSave={(quantity, modifierIds, note) => { changeLine(editingLine.id, line => ({ ...line, quantity, modifierIds, note })); setEditing(null); }}/>}</div>)}
        <ActionLink secondary to={route(venue.id, 'menu')}>{t(l('Add more items', 'أضف أصنافاً أخرى'))}</ActionLink>
      </section>
      <aside className="g-panel g-form-panel gad-summary"><h2>{t(l('Order summary', 'ملخص الطلب'))}</h2><PriceSummary pricing={quote.pricing}/><p>{t(l('Available offers and delivery conditions are checked again before confirmation.', 'تُراجع العروض المتاحة وشروط التوصيل مجدداً قبل التأكيد.'))}</p><Errors codes={blocking}/>{isActive && !blocking.length ? <ActionLink to={route(venue.id, 'checkout')}>{t(l('Choose delivery', 'اختر مكان التوصيل'))}</ActionLink> : <Button size="lg" disabled>{t(l('Choose delivery', 'اختر مكان التوصيل'))}</Button>}</aside>
    </div>}
    <HelpLink/>
  </div>;
}
function activeZones(data: PropertyCommerce, venue: HotelDiningVenue, location: PropertyCommerce['locations'][number]) {
  return location.zones.filter(zone => zone.active && inWindow(zone.hours, data.now) && (!zone.venueIds.length || zone.venueIds.includes(venue.id)) && (!zone.points.length || zone.points.some(point => point.active)));
}
function activeLocations(data: PropertyCommerce, venue: HotelDiningVenue, kind: DestinationKind) {
  return data.locations.filter(location => location.kind === kind && location.active && (kind === 'room' || activeZones(data, venue, location).length > 0));
}
function DestinationPicker({ data, venue, stay, cart, onChange }: { data: PropertyCommerce; venue: HotelDiningVenue; stay: StayContext; cart: DiningCart; onChange: (value: DeliveryDestination) => void }) {
  const { t } = useLocale();
  const destination = cart.destination;
  const permitted = (kind: DestinationKind) => venue.destinations.includes(kind) && cart.lines.every(line => venue.items.find(item => item.id === line.itemId)?.destinations.includes(kind));
  const kindAvailable = (kind: DestinationKind) => permitted(kind) && activeLocations(data, venue, kind).length > 0;
  const locations = destination && destination.kind !== 'room' ? activeLocations(data, venue, destination.kind) : [];
  const location = locations.find(item => item.id === destination?.locationId);
  const zones = location ? activeZones(data, venue, location) : [];
  const zone = zones.find(item => item.id === destination?.zoneId);
  const points = zone?.points.filter(point => point.active) ?? [];
  return <div className="gad-destination-picker">
    <fieldset className="gad-fieldset"><legend>{t(l('Where are you relaxing?', 'أين تسترخي الآن؟'))}</legend><div className="gad-location-options">{kinds.map(kind => {
      const Icon = kindIcons[kind];
      const available = kindAvailable(kind);
      return <label key={kind} className={'gad-location-option' + (destination?.kind === kind ? ' gad-location-selected' : '') + (!available ? ' gad-location-disabled' : '')}><input type="radio" name="gad-destination" checked={destination?.kind === kind} disabled={!available} onChange={() => onChange({ kind, room: kind === 'room' ? stay.room : undefined, instructions: '' })}/><Icon size={23} aria-hidden="true"/><span>{t(kindLabels[kind])}</span>{!available && <small>{t(l('Unavailable', 'غير متاح'))}</small>}</label>;
    })}</div></fieldset>
    {destination?.kind === 'room' && <div className="g-room-line"><BedDouble size={22} aria-hidden="true"/><div><strong>{t(l('Room', 'الغرفة'))} <bdi>{stay.room}</bdi></strong><span>{t(l('Your current stay', 'إقامتك الحالية'))}</span></div></div>}
    {destination && destination.kind !== 'room' && <>
      <label className="gad-field"><span>{t(l('Location', 'الموقع'))}</span><select aria-label={t(l('Location', 'الموقع'))} value={location?.id ?? ''} onChange={e => onChange({ ...destination, locationId: e.target.value || undefined, zoneId: undefined, pointId: undefined })}><option value="">{t(l('Select a location', 'اختر الموقع'))}</option>{locations.map(item => <option key={item.id} value={item.id}>{t(item.name)}</option>)}</select></label>
      <label className="gad-field"><span>{t(l('Area / zone', 'المنطقة'))}</span><select aria-label={t(l('Area / zone', 'المنطقة'))} disabled={!location} value={zone?.id ?? ''} onChange={e => onChange({ ...destination, zoneId: e.target.value || undefined, pointId: undefined })}><option value="">{t(l('Select an area', 'اختر المنطقة'))}</option>{zones.map(item => <option key={item.id} value={item.id}>{t(item.name)}</option>)}</select></label>
      {(!zone || zone.points.length > 0) && <label className="gad-field"><span>{t(l('Delivery point', 'نقطة الاستلام'))}</span><select aria-label={t(l('Delivery point', 'نقطة الاستلام'))} disabled={!zone} value={points.some(p => p.id === destination.pointId) ? destination.pointId : ''} onChange={e => onChange({ ...destination, pointId: e.target.value || undefined })}><option value="">{t(l('Select your table or lounger', 'اختر طاولتك أو كرسي الاسترخاء'))}</option>{points.map(point => <option key={point.id} value={point.id}>{t(point.name)}</option>)}</select></label>}
    </>}
    {destination && <label className="gad-field"><span>{t(l('Delivery instructions (optional)', 'تعليمات التوصيل (اختيارية)'))}</span><textarea rows={3} maxLength={maxNoteLength} value={destination.instructions} onChange={e => onChange({ ...destination, instructions: e.target.value })} placeholder={t(l('A nearby landmark or other helpful details', 'معلم قريب أو تفاصيل أخرى مفيدة'))}/></label>}
  </div>;
}
function OrderLines({ pricing }: { pricing: PricingSnapshot }) {
  const { t, locale } = useLocale();
  return <ul className="gad-order-lines">{pricing.lines.map(line => <li key={line.id}><div><strong><bdi>{formatNumber(line.quantity, locale)} ×</bdi> {t(line.name)}</strong>{line.modifierNames.length > 0 && <small>{line.modifierNames.map(t).join(' · ')}</small>}{line.note && <small>{t(l('Note', 'ملاحظة'))}: {line.note}</small>}{line.discountMinor > 0 && <small>{t(l('Offer applied', 'تم تطبيق العرض'))}</small>}</div><div className="gad-line-price">{line.discountMinor > 0 && <s><Price minor={line.originalMinor} free={false}/></s>}<Price minor={line.totalMinor} free={false}/></div></li>)}</ul>;
}
export function GuestDiningCheckout() {
  const { profileId, room, stay } = useGuestContext();
  const { id } = useParams();
  return <GuestDiningCheckoutPage key={[profileId, room, stay, id].join('/')}/>;
}
function GuestDiningCheckoutPage() {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const { venue, cart, data, stayContext, update, profileId, contextPath, isActive } = useVenueCart();
  const [reviewed, setReviewed] = useState<{ signature: string; scope: string } | null>(null);
  const [submitErrors, setSubmitErrors] = useState<string[]>([]);
  const [priceChanged, setPriceChanged] = useState(false);
  const submitting = useRef(false);
  if (!venue || !cart) return <Missing to={g('dining')}/>;
  const quote = quoteCart(data, stayContext, cart);
  const scope = stayContext.id + '/' + cart.id;
  const selectedZone = data.locations.find(location => location.id === cart.destination?.locationId)?.zones.find(zone => zone.id === cart.destination?.zoneId);
  const destinationComplete = !!cart.destination && (cart.destination.kind === 'room' ? cart.destination.room === stayContext.room : !!cart.destination.locationId && !!selectedZone && (!selectedZone.points.length || !!cart.destination.pointId));
  const blocking = [...quote.errors, ...(!cart.destination ? ['destination-required'] : !destinationComplete ? ['point-required'] : [])];
  const valid = isActive && cart.lines.length > 0 && destinationComplete && !blocking.length;
  const reviewCurrent = reviewed?.scope === scope && reviewed.signature === quote.pricing.signature;
  const requiresNewReview = reviewed?.scope === scope && !reviewCurrent;
  const eta = (venue.prepMinutes ?? 0) + (venue.deliveryMinutes ?? 0);
  function changeDestination(value: DeliveryDestination) {
    setReviewed(null);
    setSubmitErrors([]);
    setPriceChanged(false);
    update(current => ({ ...current, destination: value }));
  }
  function confirm() {
    if (!venue || !cart || !reviewed || !reviewCurrent || !valid || submitting.current) return;
    submitting.current = true;
    try {
      const result = submitOrder(profileId, stayContext, cart, reviewed.signature);
      if (result.ok) { navigate(contextPath(orderRoute(result.order.id))); return; }
      setSubmitErrors(result.errors);
      setPriceChanged(result.reason === 'price-changed');
      setReviewed(null);
    } finally {
      submitting.current = false;
    }
  }
  return <div className="gad-page">
    <Heading title={l('Delivery & confirmation', 'التوصيل والتأكيد')} description={venue.name} back={route(venue.id, 'cart')} tag={l('Dining, wherever you are', 'استمتع بطعامك أينما كنت')}/>
    <StayWarning/>
    {!cart.lines.length ? <article className="g-panel g-form-panel gad-empty"><h2>{t(l('Your cart is empty', 'سلتك فارغة'))}</h2><ActionLink to={route(venue.id, 'menu')}>{t(l('Browse menu', 'تصفح القائمة'))}</ActionLink></article> : <div className="gad-two-columns">
      <section className="g-panel g-form-panel"><DestinationPicker data={data} venue={venue} stay={stayContext} cart={cart} onChange={changeDestination}/>{eta > 0 && <div className="gad-eta"><Clock3 size={20} aria-hidden="true"/><div><strong>{formatNumber(eta, locale)} {t(l('min estimated', 'دقيقة تقريباً'))}</strong><p>{t(l('Preparation and delivery. The hotel confirms the timing.', 'التحضير والتوصيل. يؤكد الفندق الموعد.'))}</p></div></div>}</section>
      <aside className="g-panel g-form-panel gad-summary"><h2>{t(l('Review your order', 'راجع طلبك'))}</h2><OrderLines pricing={quote.pricing}/><PriceSummary pricing={quote.pricing}/>
        <SummaryRows rows={[{ label: l('Delivery', 'التوصيل'), value: cart.destination && destinationComplete ? t(destinationLabel(data, cart.destination)) : t(l('Not yet selected', 'لم يتم تحديده')) }, { label: l('Settlement', 'التسوية'), value: t(settlementLabels[venue.settlement]) }]}/>
        <Notice>{t(l('This is a sample hotel order. No real order or charge will be made.', 'هذا طلب فندقي تجريبي. لن يتم إرسال طلب فعلي أو خصم أي مبلغ.'))}</Notice>
        {(requiresNewReview || priceChanged) && <Notice tone="warning">{t(l('The order price or offer has changed. Please review the updated total before confirming.', 'تغيّر سعر الطلب أو العرض. راجع الإجمالي المحدّث قبل التأكيد.'))}</Notice>}
        <Errors codes={[...blocking.filter(code => code !== 'destination-required' && (cart.destination || code !== 'point-required')), ...submitErrors]}/>
        {reviewCurrent && valid ? <><div className="gad-reviewed" role="status"><CheckCircle2 size={18}/>{t(l('Total reviewed', 'تمت مراجعة الإجمالي'))}</div><Button size="lg" onClick={confirm}>{t(l('Confirm sample order', 'تأكيد الطلب التجريبي'))}</Button><Button variant="secondary" onClick={() => setReviewed(null)}>{t(l('Review again', 'المراجعة مجدداً'))}</Button></> : <Button size="lg" disabled={!valid} onClick={() => { setReviewed({ signature: quote.pricing.signature, scope }); setPriceChanged(false); setSubmitErrors([]); }}>{t(l('Review total & continue', 'راجع الإجمالي وتابع'))}</Button>}
        <ActionLink secondary to={route(venue.id, 'cart')}>{t(l('Edit cart', 'تعديل السلة'))}</ActionLink>
      </aside>
    </div>}
    <HelpLink/>
  </div>;
}
function formatEvent(iso: string, locale: 'en' | 'ar') {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO' : 'en-JO', { timeZone: 'Asia/Amman', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}
function TrackingProgress({ order }: { order: DiningOrder }) {
  const { t } = useLocale();
  const phases: DiningStatus[] = ['pending', 'accepted', 'preparing', 'ready', 'on-way', 'delivered'];
  const currentIndex = phases.indexOf(order.status);
  return <ol className="gad-progress" aria-label={t(l('Order progress', 'تقدم الطلب'))}>{phases.map((status, i) => {
    const reached = order.events.some(e => e.status === status) || (currentIndex >= i);
    const current = order.status === status;
    return <li key={status} className={reached ? 'gad-progress-reached' : ''} aria-current={current ? 'step' : undefined}><span>{reached ? <CheckCircle2 size={18} aria-hidden="true"/> : <span/>}</span><small>{t(statusLabels[status])}</small></li>;
  })}</ol>;
}
export function GuestDiningOrder() {
  const { t, locale } = useLocale();
  const { data, stayContext, profileId, isActive } = useDiningContext();
  const { id } = useParams();
  const order = data.orders.find(item => item.id === id && item.stayId === stayContext.id);
  const [cancelConfirm, setCancelConfirm] = useState('');
  const [cancelError, setCancelError] = useState(false);
  if (!order || !isActive) return <Missing to={g('activity')}/>;
  const canCancel = order.allowCancel && ['pending', 'accepted'].includes(order.status);
  return <div className="gad-page">
    <Heading title={l('Your dining order', 'طلب الطعام الخاص بك')} description={order.venueName} back={g('activity')} tag={l('Order tracking', 'متابعة الطلب')}/>
    <div className="gad-tracking-hero"><span className="gad-track-icon"><ReceiptText size={29} aria-hidden="true"/></span><div><span className="g-kicker">{t(l('Order reference', 'مرجع الطلب'))}</span><h2><bdi>{order.id}</bdi></h2><p>{t(statusLabels[order.status])}</p></div><Status status={order.status}/></div>
    <TrackingProgress order={order}/>
    <div className="gad-two-columns"><section className="g-panel g-form-panel"><h2>{t(l('Delivery details', 'تفاصيل التوصيل'))}</h2><div className="g-room-line"><MapPin size={23} aria-hidden="true"/><div><strong>{t(order.destinationLabel)}</strong>{order.destination.instructions && <span>{order.destination.instructions}</span>}</div></div><h2>{t(l('Order updates', 'تحديثات الطلب'))}</h2><Timeline items={order.events.map((event, i) => ({ id: String(i), title: t(statusLabels[event.status]), detail: event.note || undefined, time: formatEvent(event.at, locale), tone: toneFor(event.status), current: i === order.events.length - 1 }))}/>{canCancel && (cancelConfirm === order.id ? <div className="gad-cancel"><Notice tone="warning">{t(l('Cancel this order? Your hotel will see the cancellation.', 'هل تريد إلغاء الطلب؟ سيظهر الإلغاء لدى الفندق.'))}</Notice><div className="g-actions"><Button variant="danger" onClick={() => { const ok = guestCancelOrder(profileId, stayContext.id, order.id); setCancelError(!ok); setCancelConfirm(''); }}>{t(l('Yes, cancel order', 'نعم، إلغاء الطلب'))}</Button><Button variant="secondary" onClick={() => setCancelConfirm('')}>{t(l('Keep order', 'الاحتفاظ بالطلب'))}</Button></div></div> : <Button variant="secondary" onClick={() => { setCancelError(false); setCancelConfirm(order.id); }}>{t(l('Cancel order', 'إلغاء الطلب'))}</Button>)}{cancelError && <Notice tone="warning">{t(l('The order can no longer be cancelled. Contact the hotel for assistance.', 'لم يعد بالإمكان إلغاء الطلب. تواصل مع الفندق للمساعدة.'))}</Notice>}</section>
    <aside className="g-panel g-form-panel gad-summary"><h2>{t(l('Order details', 'تفاصيل الطلب'))}</h2><OrderLines pricing={order.pricing}/><PriceSummary pricing={order.pricing}/><SummaryRows rows={[{ label: l('Settlement', 'التسوية'), value: t(settlementLabels[order.settlement]) }, { label: l('Placed on', 'تاريخ الطلب'), value: formatDate(order.createdAt, locale) }]}/><ActionLink secondary to={route(order.venueId, 'menu')}>{t(l('Browse menu', 'تصفح القائمة'))}</ActionLink></aside></div>
    <HelpLink/>
  </div>;
}

export function GuestDiningActivity({ filter = 'all', status = 'all', search = '', orders }: { filter?: string; status?: string; search?: string; orders?: DiningOrder[] }) {
  const { t, locale } = useLocale();
  const { data, stayContext, isActive } = useDiningContext();
  if (!isActive || !['all', 'dining', 'dining-orders', ''].includes(filter)) return null;
  const matching = (orders ?? data.orders.filter(order => (status === 'all' || status === '' || order.status === status || (status === 'completed' && order.status === 'delivered') || (status === 'in_progress' && ['preparing', 'ready', 'on-way', 'issue', 'clarification'].includes(order.status))) && [order.id, order.venueName.en, order.venueName.ar, order.destinationLabel.en, order.destinationLabel.ar, ...order.pricing.lines.flatMap(line => [line.name.en, line.name.ar])].some(value => value.toLowerCase().includes(search.trim().toLowerCase())))).filter(order => order.stayId === stayContext.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!matching.length) return null;
  return <section className="g-section gad-activity" aria-label={t(l('Dining orders', 'طلبات الطعام'))}><SectionHead title={l('Dining orders', 'طلبات الطعام')}/><div className="g-activity-list">{matching.map(order => <GuestLink key={order.id} to={orderRoute(order.id)} className="g-activity-row"><span className="g-icon-tile"><Utensils size={21} aria-hidden="true"/></span><div><h2>{t(order.venueName)}</h2><p>{t(order.destinationLabel)} · <bdi>{order.id}</bdi></p><span className="g-muted">{formatDate(order.createdAt, locale)}</span></div><div className="gad-activity-end"><Status status={order.status}/><Price minor={order.pricing.totalMinor} free={false}/></div><ChevronRight className="ji-directional" size={18} aria-hidden="true"/></GuestLink>)}</div></section>;
}

