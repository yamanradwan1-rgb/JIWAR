import { Route, Routes } from 'react-router-dom';
import { LayoutDashboard, Tag, ScanLine, ReceiptText, ChartNoAxesCombined, Store, Users, Settings2 } from 'lucide-react';
import { AppShell } from '@/components';
import type { NavItem } from '@/components';
import { useUI } from '@/app/providers';
import { l } from '@/fixtures/restaurant';
import Overview from './overview';
import { Offers, OfferDetail, OfferEditor, PublishPreview } from './offers';
import Cashier from './cashier';
import { History, HistoryDetail } from './history';
import { Branches, BranchDetail, Team, RestaurantSettings } from './directory';
import { Missing } from './common';
import './restaurant.css';

const nav: readonly NavItem[] = [
 {to:'/restaurant',label:l('Overview','نظرة عامة'),icon:LayoutDashboard,end:true},
 {to:'/restaurant/cashier',label:l('Cashier station','الكاشير'),icon:ScanLine,group:l('Daily operations','العمليات اليومية')},
 {to:'/restaurant/redemptions',label:l('Redemption history','سجل استخدام القسائم'),icon:ReceiptText},
 {to:'/restaurant/offers',label:l('Offers','العروض'),icon:Tag,group:l('Management','الإدارة')},
 {to:'/restaurant/branches',label:l('Branches','الفروع'),icon:Store},
 {to:'/restaurant/team',label:l('Team','الفريق'),icon:Users},
 {to:'/restaurant/reports',label:l('Reports','التقارير'),icon:ChartNoAxesCombined},
 {to:'/restaurant/settings',label:l('Settings','الإعدادات'),icon:Settings2},
];
export default function Restaurant() {
 const {profileId}=useUI();
 return <AppShell persona="restaurant" nav={nav} className="rh-shell"><div className="rh-root" key={profileId}><Routes>
  <Route index element={<Overview/>}/>
  <Route path="offers" element={<Offers/>}/>
  <Route path="offers/new" element={<OfferEditor create/>}/>
  <Route path="offers/:offerId" element={<OfferDetail/>}/>
  <Route path="offers/:offerId/edit" element={<OfferEditor/>}/>
  <Route path="offers/:offerId/publish" element={<PublishPreview/>}/>
  <Route path="cashier" element={<Cashier/>}/>
  <Route path="redemptions" element={<History/>}/>
  <Route path="redemptions/:redemptionId" element={<HistoryDetail/>}/>
  <Route path="reports" element={<Overview report/>}/>
  <Route path="branches" element={<Branches/>}/>
  <Route path="branches/:branchId" element={<BranchDetail/>}/>
  <Route path="team" element={<Team/>}/>
  <Route path="settings" element={<RestaurantSettings/>}/>
  <Route path="*" element={<Missing to="/restaurant"/>}/>
 </Routes></div></AppShell>;
}
