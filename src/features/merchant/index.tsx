import { Routes, Route, Navigate } from 'react-router-dom';
import { LayoutDashboard, Flower2, ClipboardList, Truck, Users, ChartNoAxesCombined, Settings2 } from 'lucide-react';
import { AppShell } from '@/components';
import type { NavItem } from '@/components';
import { l } from '@/fixtures/merchant';
import Dashboard from './dashboard';
import { Catalog, ProductDetail, ProductEditor } from './catalog';
import { Orders, OrderDetail } from './orders';
import { Delivery, Reports, Settings, Team } from './management';
import { NotFound } from './common';
import './merchant.css';

const nav: readonly NavItem[] = [
  { to:'/merchant', label:l('Overview','نظرة عامة'), icon:LayoutDashboard, end:true },
  { to:'/merchant/orders', label:l('Order queue','قائمة الطلبات'), icon:ClipboardList },
  { to:'/merchant/catalog', label:l('Catalog','الكتالوج'), icon:Flower2 },
  { to:'/merchant/delivery', label:l('Coverage & delivery','التغطية والتسليم'), icon:Truck,group:l('Studio management','إدارة المتجر') },
  { to:'/merchant/team', label:l('Team','الفريق'), icon:Users,group:l('Studio management','إدارة المتجر') },
  { to:'/merchant/reports', label:l('Reports','التقارير'), icon:ChartNoAxesCombined,group:l('Studio management','إدارة المتجر') },
  { to:'/merchant/settings', label:l('Settings','الإعدادات'), icon:Settings2,group:l('Studio management','إدارة المتجر') },
];
export default function Merchant() {
  return <AppShell persona="merchant" nav={nav} className="m-studio">
    <Routes>
      <Route index element={<Dashboard/>}/>
      <Route path="catalog" element={<Catalog/>}/>
      <Route path="catalog/new" element={<ProductEditor/>}/>
      <Route path="catalog/:id" element={<ProductDetail/>}/>
      <Route path="catalog/:id/edit" element={<ProductEditor edit/>}/>
      <Route path="orders" element={<Orders/>}/>
      <Route path="orders/:id" element={<OrderDetail/>}/>
      <Route path="delivery" element={<Delivery/>}/>
      <Route path="coverage" element={<Navigate replace to="/merchant/delivery"/>}/>
      <Route path="team" element={<Team/>}/>
      <Route path="reports" element={<Reports/>}/>
      <Route path="settings" element={<Settings/>}/>
      <Route path="*" element={<NotFound to="/merchant"/>}/>
    </Routes>
  </AppShell>;
}
