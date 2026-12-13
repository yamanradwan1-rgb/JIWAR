import { useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { BedDouble, Compass, Headphones, Home as HomeIcon, ListChecks, MapPin } from 'lucide-react';
import { BrandMark, LanguageSwitcher, ThemeSwitcher } from '@/components';
import { useLocale } from '@/app/providers';
import { useGuestPresentation } from '@/app/guest-presentation';
import { GuestLink, Missing, g, l, useGuestContext } from './common';
import { Activity, Entry, Explore, GuestFooter, Help, Home, HotelInfo, Policies } from './general';
import { ServiceCatalog, ServiceDetail, ServiceReview, ServiceConfirmation, ServiceTracking } from './services';
import { Dining, VenueDetail, RestaurantDetail, OfferDetail, Voucher } from './dining';
import { GuestPromotionDetail } from './promotions';
import { GuestDiningMenu, GuestDiningCart, GuestDiningCheckout, GuestDiningOrder } from './anywhere-dining';
import { Occasions, ProductDetail, GiftReview, GiftConfirmation, GiftTracking } from './occasions';
import './guest.css';

const links=[
  {to:g('home'),name:l('Home','الرئيسية'),icon:HomeIcon,match:['home','promotions']},
  {to:g('explore'),name:l('Explore','استكشف'),icon:Compass,match:['explore','services','dining','offers','occasions','products']},
  {to:g('activity'),name:l('My activity','نشاطي'),icon:ListChecks,match:['activity','requests','orders','vouchers','dining-orders']},
  {to:g('help'),name:l('Help','مساعدة'),icon:Headphones,match:['help','info','policies']},
];
function GuestNav({mobile=false}:{mobile?:boolean}) {
  const {t}=useLocale();const segment=useLocation().pathname.split('/')[2];
  return <nav className={mobile?'g-mobile-nav':'g-desktop-nav'} aria-label={t(l('Guest navigation','تنقل النزيل'))}>{links.map(item=>{const active=item.match.includes(segment);const Icon=item.icon;return <GuestLink key={item.to} to={item.to} className={active?'g-nav-active':''} aria-current={active?'page':undefined}><Icon size={22} strokeWidth={1.7} aria-hidden="true"/><span>{t(item.name)}</span></GuestLink>})}</nav>;
}
export default function Guest() {
  const {t}=useLocale(); const {profile,room}=useGuestContext();
  const {framed}=useGuestPresentation();
  const mainRef=useRef<HTMLElement>(null);
  const {pathname}=useLocation();const entry=pathname.replace(/\/$/,'')===g()||pathname===g('activate');
  useEffect(()=>{mainRef.current?.ownerDocument.defaultView?.scrollTo({top:0,behavior:'instant'});},[pathname,framed]);
  return <div className={'g-guest'+(framed?' g-guest--framed':'')}>
    <a className="ji-skip" href="#guest-main" onClick={event=>{
      if(!framed)return;
      event.preventDefault();
      const main=mainRef.current;
      const view=main?.ownerDocument.defaultView;
      if(main&&view){main.focus({preventScroll:true});view.scrollTo({top:main.getBoundingClientRect().top+view.scrollY,behavior:'instant'});}
    }}>{t(l('Skip to content','انتقل إلى المحتوى'))}</a>
    <header className="g-header"><div className="g-header-inner">
      <GuestLink to={entry?g():g('home')} className="g-hotel-brand"><div className="g-property-mark" aria-hidden="true"><BrandMark compact variant="reversed"/></div><span><strong>{t(profile.shortName)}</strong><small><MapPin size={12} aria-hidden="true"/>{t(profile.city)}</small></span></GuestLink>
      {!entry&&<GuestNav/>}
      <div className="g-header-actions"><GuestLink className="g-header-room" to={g('activate')} aria-label={t(l('Room','غرفة'))+' '+room+' · '+t(l('Details','التفاصيل'))}><BedDouble size={18}/><span>{t(l('Room','غرفة'))} <bdi>{room}</bdi></span></GuestLink>{!framed&&<><ThemeSwitcher/><LanguageSwitcher/><span data-demo-launcher-slot /></>}</div>
    </div></header>
    <main ref={mainRef} tabIndex={-1} id="guest-main" className={'g-main'+(entry?' g-main--entry':'')}>
      <Routes>
        <Route index element={<Entry/>}/>
        <Route path="activate" element={<Entry activate/>}/>
        <Route path="home" element={<Home/>}/>
        <Route path="promotions/:id" element={<GuestPromotionDetail/>}/>
        <Route path="explore" element={<Explore/>}/>
        <Route path="services" element={<ServiceCatalog/>}/>
        <Route path="services/category/:category" element={<ServiceCatalog/>}/>
        <Route path="services/:id" element={<ServiceDetail/>}/>
        <Route path="services/:id/review" element={<ServiceReview/>}/>
        <Route path="services/:id/confirmation" element={<ServiceConfirmation/>}/>
        <Route path="requests/:id" element={<ServiceTracking/>}/>
        <Route path="dining" element={<Dining/>}/>
        <Route path="dining/resort/:id" element={<VenueDetail/>}/>
        <Route path="dining/resort/:id/menu" element={<GuestDiningMenu/>}/>
        <Route path="dining/resort/:id/cart" element={<GuestDiningCart/>}/>
        <Route path="dining/resort/:id/checkout" element={<GuestDiningCheckout/>}/>
        <Route path="dining-orders/:id" element={<GuestDiningOrder/>}/>
        <Route path="dining/:id" element={<RestaurantDetail/>}/>
        <Route path="offers/:id" element={<OfferDetail/>}/>
        <Route path="vouchers/:id" element={<Voucher/>}/>
        <Route path="occasions" element={<Occasions/>}/>
        <Route path="products/:id" element={<ProductDetail/>}/>
        <Route path="products/:id/checkout" element={<GiftReview/>}/>
        <Route path="products/:id/review" element={<GiftReview/>}/>
        <Route path="products/:id/confirmation" element={<GiftConfirmation/>}/>
        <Route path="activity" element={<Activity/>}/>
        <Route path="orders" element={<Activity/>}/>
        <Route path="orders/:id" element={<GiftTracking/>}/>
        <Route path="help" element={<Help/>}/>
        <Route path="info" element={<HotelInfo/>}/>
        <Route path="policies" element={<Policies/>}/>
        <Route path="*" element={<Missing/>}/>
      </Routes>
      <GuestFooter/>
    </main>
    {!entry&&<GuestNav mobile/>}
  </div>;
}
