import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BedDouble, Maximize2, Smartphone } from 'lucide-react';
import { GuestViewport } from '@/app/guest-presentation';
import { usePresentation } from '@/app/presentation';
import { useLocale } from '@/app/providers';
import { BrandMark, LanguageSwitcher, LegalFooterLinks, PresentationNav, ThemeSwitcher } from '@/components';
import { localized as l } from '@/i18n/shared';
import { useGuestContext, stayOptions } from '../guest/common';
import { journeys } from '../demo-controller/scenarios';
import './guest-device.css';

const presets = {
  '390': { width: 390, height: 844 },
  '360': { width: 360, height: 800 },
  '393': { width: 393, height: 852 },
} as const;

const contexts = {
  arrival: { title:l('Welcome to the resort.','أهلاً بك في المنتجع.'), detail:l('A natural arrival, with your room and stay details at hand.','وصول بسيط، وتفاصيل الغرفة والإقامة في متناولك.') },
  home: { title:l('Your stay, within reach.','إقامتك في متناولك.'), detail:l('The guest’s own mobile experience.','تجربة النزيل على هاتفه.') },
  services: { title:l('Hotel comforts.','راحة الفندق.'), detail:l('Discover services provided by the hotel.','استكشف الخدمات التي يقدمها الفندق.') },
  dining: { title:l('Dine & discover.','تجارب الطعام.'), detail:l('Resort dining and independent restaurants nearby.','مطاعم المنتجع ومطاعم مستقلة قريبة.') },
  gifts: { title:l('Thoughtful moments.','لحظات مميزة.'), detail:l('Gifts and occasions from independent merchants.','هدايا ومناسبات من متاجر مستقلة.') },
  activity: { title:l('At a glance.','إقامتك بنظرة واحدة.'), detail:l('Follow requests, vouchers and gifts in one place.','تابع الطلبات والقسائم والهدايا في مكان واحد.') },
  explore: { title:l('Explore your stay.','استكشف إقامتك.'), detail:l('Discover the services and experiences around you.','اكتشف الخدمات والتجارب من حولك.') },
  help: { title:l('Here for you.','هنا من أجلك.'), detail:l('Hotel information and assistance.','معلومات الفندق والمساعدة.') },
};

/** The hardware is presentation only; the supplied guest tree owns every screen. */
export default function GuestDeviceCanvas({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const location = useLocation();
  const { profile, room, stay } = useGuestContext();
  const {viewport:preset}=usePresentation();
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const resize = () => setHeight(window.innerHeight);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const { width, height: viewportHeight } = presets[preset];
  const hardwareWidth = width + 20;
  const hardwareHeight = viewportHeight + 20;
  // Keep the logical viewport intact. Only the outer hardware is scaled.
  const scale = Math.min(1, Math.max(.68, (height - 88) / hardwareHeight));
  const sizeStyle = {
    '--gd-screen-width': `${width}px`, '--gd-screen-height': `${viewportHeight}px`,
    '--gd-hardware-width': `${hardwareWidth}px`, '--gd-hardware-height': `${hardwareHeight}px`,
    '--gd-scale': scale,
    width: hardwareWidth * scale, height: hardwareHeight * scale,
  } as CSSProperties;
  const plain = new URLSearchParams(location.search);
  plain.delete('view');
  const standalone = { pathname: location.pathname, search: plain.toString() ? '?' + plain.toString() : '', hash: location.hash };
  const journeyId = location.state && typeof location.state === 'object' ? location.state.demoJourney : undefined;
  const journey = journeys.find(item => item.id === journeyId);
  const part=location.pathname.split('/')[2];
  const context= !part||part==='activate'?contexts.arrival:part==='home'?contexts.home:part==='services'?contexts.services:['dining','offers','vouchers'].includes(part)?contexts.dining:['occasions','products'].includes(part)?contexts.gifts:['requests','activity','orders'].includes(part)?contexts.activity:part==='explore'?contexts.explore:contexts.help;
  return <div className="gd-canvas" data-testid="guest-device-canvas">
    <a className="ji-skip" href="#guest-device-main">{t(l('Skip to content', 'انتقل إلى المحتوى'))}</a>
    <header className="gd-header"><div className="gd-header-inner">
      <Link to="/" className="gd-brand" aria-label={t(l('JIWAR showcase home', 'واجهة جِوار الرئيسية'))}><BrandMark responsive /></Link>
      <PresentationNav />
      <div className="gd-header-actions"><ThemeSwitcher /><LanguageSwitcher /><span data-demo-launcher-slot /></div>
    </div></header>
    <main id="guest-device-main" className="gd-main">
      <section className={'gd-intro' + (journey || stay !== 'active' ? ' gd-intro--contextual' : '')} aria-labelledby="gd-title">
        <p className="gd-eyebrow"><Smartphone size={16} aria-hidden="true" />{t(l('Guest experience', 'تجربة النزيل'))}</p>
        <h1 id="gd-title" className="ji-display">{t(context.title)}</h1>
        <p className="gd-lead">{t(context.detail)}</p>
        <div className="gd-context">
          <span className="gd-context-icon"><BedDouble size={22} aria-hidden="true" /></span>
          <div className="gd-context-property"><strong>{t(profile.name)}</strong><small>{t(profile.location)}</small></div>
          <div className="gd-context-room"><small>{t(l('Room', 'الغرفة'))}</small><strong><bdi>{room}</bdi></strong></div>
        </div>
        {stay !== 'active' && <p className="gd-context-status">{t(stayOptions.find(item => item.value === stay)?.label ?? l('Stay preview', 'معاينة الإقامة'))}</p>}
        {journey && <p className="gd-journey"><journey.icon size={16} aria-hidden="true" />{t(l('Guided journey:', 'المسار الموجّه:'))} <Link to={'/demo?journey=' + journey.id}>{t(journey.title)}</Link></p>}
        <div className="gd-controls">
          <Link data-testid="guest-device-standalone" className="ji-button ji-button--secondary ji-button--lg gd-standalone" to={standalone} replace state={location.state}><Maximize2 size={18} aria-hidden="true" />{t(l('Open full screen', 'فتح بملء الشاشة'))}</Link>
          <Link className="gd-guide-link" to={'/demo'+(journey?'?journey='+journey.id:'')}>{t(l('Guided journeys','المسارات الموجّهة'))}</Link>
        </div>
        <footer className="gd-footer"><LegalFooterLinks /></footer>
      </section>
      <div className="gd-stage">
        <div className="gd-device-sizer" style={sizeStyle}>
          <div className="gd-hardware"><div className="gd-screen"><GuestViewport width={width} height={viewportHeight}>{children}</GuestViewport></div></div>
        </div>
      </div>
    </main>
  </div>;
}
