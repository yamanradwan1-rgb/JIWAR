import { Routes, Route, useLocation } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, BedDouble, CalendarClock, QrCode, Layers3, BookOpen, Handshake, UsersRound, Building2, Bell, History, ChartNoAxesCombined, Palette, Settings, Megaphone, Utensils, MapPin } from 'lucide-react';
import { AppShell } from '@/components';
import type { NavItem } from '@/components';
import { useUI } from '@/app/providers';
import { l, EmptyLink, useHotel } from './common';
import { Dashboard, Requests, Analytics } from './requests';
import { Rooms, RoomDetails, Stays, QRPage, Properties } from './rooms';
import { Departments, Services, Partners, Team, Notifications, Activity } from './management';
import { Branding, Settings as HotelSettings } from './settings';
import { PromotionsManagement } from './promotions';
import { DiningManagement, LocationsManagement } from './commerce-management';
import './hotel.css';

const operations=l('Operations','العمليات'), management=l('Management','الإدارة'), insights=l('Insights','المتابعة'), property=l('Property','الفندق');
const nav:readonly NavItem[]=[
 {to:'/hotel',label:l('Overview','نظرة عامة'),icon:LayoutDashboard,end:true,group:operations},
 {to:'/hotel/requests',label:l('Service requests','طلبات الخدمات'),icon:ClipboardList,group:operations},
 {to:'/hotel/rooms',label:l('Rooms','الغرف'),icon:BedDouble,group:operations},
 {to:'/hotel/stays',label:l('Guest stays','إقامات النزلاء'),icon:CalendarClock,group:operations},
 {to:'/hotel/qr',label:l('Room access & QR','بطاقات الغرف ورموز QR'),icon:QrCode,group:operations},
 {to:'/hotel/departments',label:l('Departments','الأقسام'),icon:Layers3,group:management},
 {to:'/hotel/services',label:l('Service catalog','دليل الخدمات'),icon:BookOpen,group:management},
 {to:'/hotel/promotions',label:l('Promotions & campaigns','العروض والإعلانات'),icon:Megaphone,group:management},
 {to:'/hotel/dining',label:l('Hotel dining','مطاعم الفندق'),icon:Utensils,group:management},
 {to:'/hotel/locations',label:l('Service locations','مواقع تقديم الخدمة'),icon:MapPin,group:management},
 {to:'/hotel/partners',label:l('Local partners','الشركاء المحليون'),icon:Handshake,group:management},
 {to:'/hotel/team',label:l('Team','الفريق'),icon:UsersRound,group:management},
 {to:'/hotel/notifications',label:l('Notifications','الإشعارات'),icon:Bell,group:insights},
 {to:'/hotel/activity',label:l('Activity log','سجل النشاط'),icon:History,group:insights},
 {to:'/hotel/analytics',label:l('Analytics','التحليلات'),icon:ChartNoAxesCombined,group:insights},
 {to:'/hotel/properties',label:l('Hotels','الفنادق'),icon:Building2,group:property},
 {to:'/hotel/branding',label:l('Branding','الهوية البصرية'),icon:Palette,group:property},
 {to:'/hotel/settings',label:l('Settings','الإعدادات'),icon:Settings,group:property},
];
function HotelNotFound(){const {tr}=useHotel();return <EmptyLink to="/hotel" title={tr('Hotel page not found','صفحة الفندق غير موجودة')} description={tr('Return to the hotel operations overview.','ارجع إلى نظرة عامة على عمليات الفندق.')}/>}
export default function Hotel(){
 const {profileId}=useUI();
 const location=useLocation();
 return <AppShell persona="hotel" nav={nav} className="hotel-shell">
   <div className="hotel-content" key={profileId}>
    <Routes>
     <Route index element={<Dashboard/>}/>
     <Route path="requests" element={<Requests/>}/>
     <Route path="requests/:requestId" element={<Requests/>}/>
     <Route path="rooms" element={<Rooms/>}/>
     <Route path="rooms/:roomNumber" element={<RoomDetails/>}/>
     <Route path="stays" element={<Stays key={location.search}/>}/>
     <Route path="qr" element={<QRPage key={location.search}/>}/>
     <Route path="departments" element={<Departments/>}/>
     <Route path="services" element={<Services/>}/>
     <Route path="promotions" element={<PromotionsManagement/>}/>
     <Route path="dining" element={<DiningManagement/>}/>
     <Route path="locations" element={<LocationsManagement/>}/>
     <Route path="partners" element={<Partners/>}/>
     <Route path="team" element={<Team/>}/>
     <Route path="properties" element={<Properties/>}/>
     <Route path="notifications" element={<Notifications/>}/>
     <Route path="activity" element={<Activity/>}/>
     <Route path="analytics" element={<Analytics/>}/>
     <Route path="branding" element={<Branding/>}/>
     <Route path="settings" element={<HotelSettings/>}/>
     <Route path="*" element={<HotelNotFound/>}/>
    </Routes>
   </div>
 </AppShell>;
}
