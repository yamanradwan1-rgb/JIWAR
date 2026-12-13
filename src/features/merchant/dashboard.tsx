import { ArrowRight, Box, CheckCircle2, Clock3, Flower2, MapPin, PackageOpen, Truck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, Badge, StatusChip } from '@/components';
import { deliveredGMV, products, total } from '@/fixtures/merchant';
import { Availability, NavButton, OrderImage, Page, ProductImage, PropertyName, SampleDate, SectionTitle, TextLink, useMerchant } from './common';

export default function Dashboard() {
  const {tr,t,money,time,rows}=useMerchant();
  const count = (s:string)=>rows.filter(o=>o.status===s).length;
  const pending=rows.filter(o=>o.status==='pending').sort((a,b)=>a.requested.localeCompare(b.requested));
  const handoffs=rows.filter(o=>['accepted','preparing','out_for_delivery'].includes(o.status)).sort((a,b)=>(a.confirmed??a.requested).localeCompare(b.confirmed??b.requested));
  const metrics=[
    {label:tr('New orders','طلبات جديدة'), value:count('pending'),detail:tr('Awaiting a decision','بانتظار القرار'),icon:PackageOpen,accent:'pending'},
    {label:tr('Preparing','قيد التجهيز'),value:count('preparing'),icon:Box,accent:'neutral'},
    {label:tr('Out for delivery','في طريق التسليم'),value:count('out_for_delivery'),icon:Truck,accent:'neutral'},
    {label:tr('Delivered','تم التسليم'),value:count('delivered'),icon:CheckCircle2,accent:'neutral'},
    {label:tr('Delivered GMV','قيمة الهدايا المسلّمة'),value:money(deliveredGMV(rows)),detail:tr('Item value only','قيمة المنتجات فقط'),icon:Wallet,accent:'gmv'},
  ];
  return <Page className="m-dashboard" title={tr('Studio overview','نظرة عامة على المتجر')} subtitle={tr('Rose Atelier · Independent gift studio','روز أتيليه · متجر هدايا مستقل')} actions={<NavButton to="/merchant/orders" primary>{tr('Open order queue','فتح قائمة الطلبات')}<ArrowRight size={17} className="ji-directional"/></NavButton>}>
    <div className="m-dashboard-split m-priority-work">
      <Card className="m-worklist"><SectionTitle title={tr('Needs a decision','بانتظار القرار')} action={<TextLink to="/merchant/orders?status=pending">{tr('All new orders','كل الطلبات الجديدة')}</TextLink>}>{tr('Review availability and requested time before accepting.','راجع التوفر والموعد المطلوب قبل القبول.')}</SectionTitle>
        {pending.map(o=><Link className="m-pending-row" key={o.id} to={'/merchant/orders/'+o.id}><OrderImage order={o}/><div><span className="m-ref"><bdi>{o.id}</bdi></span><strong>{t(o.title)}</strong><small><PropertyName order={o}/></small></div><div className="m-row-end"><strong><bdi>{money(total(o))}</bdi></strong><small><Clock3 size={13}/>{tr('Requested','مطلوب')} <bdi>{time(o.requested)}</bdi></small><StatusChip status={o.status}/></div><ArrowRight className="ji-directional m-row-arrow" size={18}/></Link>)}
      </Card>
      <Card className="m-worklist"><SectionTitle title={tr('Next handoffs','عمليات التسليم القادمة')} action={<TextLink to="/merchant/delivery">{tr('Delivery settings','إعدادات التسليم')}</TextLink>}>{tr('Confirmed delivery times','مواعيد التسليم المؤكدة')}</SectionTitle>
        <div className="m-handoffs">{handoffs.map(o=><Link to={'/merchant/orders/'+o.id} key={o.id} className="m-handoff"><div className="m-time"><bdi>{time(o.confirmed)}</bdi></div><div><strong>{t(o.title)}</strong><small><PropertyName order={o}/></small></div><StatusChip status={o.status}/></Link>)}</div>
      </Card>
    </div>
    <div className="m-summary-line"><h2>{tr('Studio at a glance','ملخص عمل المتجر')}</h2><SampleDate/></div>
    <div className="m-metrics">{metrics.map(({label,value,detail,icon:Icon,accent})=><Card className={'m-metric m-metric-'+accent} key={label}><div className="m-metric-top"><span>{label}</span><Icon size={18} aria-hidden="true"/></div><strong><bdi>{value}</bdi></strong>{detail&&<small>{detail}</small>}</Card>)}</div>
    <div className="m-studio-banner">
      <div className="m-banner-copy"><span className="m-banner-mark"><Flower2 size={19}/>{tr('Rose Atelier','روز أتيليه')}</span><h2>{tr('Gifts for every occasion','هدايا لكل مناسبة')}</h2><TextLink to="/merchant/catalog">{tr('Explore your collection','استعرض مجموعتك')}</TextLink></div>
      <div className="m-banner-image"><ProductImage product={products[0]}/><div className="m-banner-image-label">{tr('Signature rose bouquet','باقة الورد المميزة')}<strong>{money(products[0].price)}</strong></div></div>
    </div>
    <div className="m-dashboard-split">
      <Card className="m-worklist"><SectionTitle title={tr('Collection highlights','مختارات من المجموعة')} action={<TextLink to="/merchant/catalog">{tr('Full catalog','الكتالوج الكامل')}</TextLink>}/>
        <div className="m-highlights">{[products[0],products[2],products[3]].map(p=><Link to={'/merchant/catalog/'+p.id} key={p.id}><ProductImage product={p}/><strong>{t(p.title)}</strong><span><bdi>{money(p.price)}</bdi></span><Availability available={p.available}/></Link>)}</div>
      </Card>
      <Card className="m-worklist m-responsibility"><SectionTitle title={tr('Delivery responsibility','مسؤولية التسليم')}/><div className="m-responsibility-icon"><MapPin size={25}/></div><Badge tone="success" dot>{tr('2 properties in coverage plan','عقاران ضمن خطة التغطية')}</Badge><h3>{tr('From studio to reception','من المتجر إلى الاستقبال')}</h3><p>{tr('Rose Atelier handles availability, preparation and delivery. The hotel is a handoff point; JIWAR provides the connection.','يتولى روز أتيليه التوفر والتجهيز والتسليم. الفندق نقطة تسليم، وجِوار يوفّر الربط.')}</p><TextLink to="/merchant/delivery">{tr('Review coverage and policies','راجع التغطية والسياسات')}</TextLink></Card>
    </div>
  </Page>;
}
