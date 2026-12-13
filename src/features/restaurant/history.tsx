import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ReceiptText } from 'lucide-react';
import { Badge, Card, DataTable, EmptyState, SearchField } from '@/components';
import { formatDate, formatNumber } from '@/lib/format';
import { offers, receipts } from '@/fixtures/restaurant';
import type { ReceiptFixture } from '@/fixtures/restaurant';
import { Missing, Receipt, SampleNotice, ScreenHeader, Select, useRestaurant } from './common';

export function ReceiptTable({rows}: {rows:readonly ReceiptFixture[]}) {
 const {tr,t,profile,locale}=useRestaurant();
 return <DataTable label={tr('Redemption history','سجل استخدام القسائم')} rows={rows} rowKey={r=>r.id} empty={<EmptyState icon={ReceiptText} title={tr('No matching receipts','لا توجد إيصالات مطابقة')} description={tr('Try changing your filters.','جرّب تغيير عوامل التصفية.')}/>} columns={[
  {key:'ref',header:tr('Voucher reference','مرجع القسيمة'),cell:r=><div className="rh-table-main"><Link className="rh-ref rh-ref-link" to={'/restaurant/redemptions/'+r.id}><bdi>{r.reference}</bdi></Link><small><bdi>{r.id}</bdi></small></div>},
  {key:'offer',header:tr('Offer','العرض'),cell:r=>t((offers.find(o=>o.id===r.offerId)??offers[0]).title)},
  {key:'branch',header:tr('Branch','الفرع'),cell:r=>t(profile.branches[r.branchIndex].name)},
  {key:'date',header:tr('Date & time','التاريخ والوقت'),cell:r=><div className="rh-table-main">{formatDate(r.date,locale)}<small><bdi>{r.time}</bdi></small></div>},
  {key:'status',header:tr('Status','الحالة'),cell:()=> <Badge tone="success" dot>{tr('Redeemed','مستخدمة')}</Badge>},
 ]}/>;
}
export function History() {
 const {tr,t,profile,locale}=useRestaurant();const [q,setQ]=useState(''),[branch,setBranch]=useState('all'),[offer,setOffer]=useState('all'),[date,setDate]=useState('');
 const rows=receipts.filter(r=>(branch==='all'||String(r.branchIndex)===branch)&&(offer==='all'||r.offerId===offer)&&(!date||r.date===date)&&(!q||[r.id,r.reference,t((offers.find(o=>o.id===r.offerId)??offers[0]).title),t(profile.branches[r.branchIndex].name)].some(v=>v.toLowerCase().includes(q.toLowerCase().trim()))));
 return <div className="rh-stack"><ScreenHeader title={tr('Redemption history','سجل استخدام القسائم')} subtitle={tr('Review and print sample redemption records.','راجع سجلات استخدام القسائم التجريبية واطبعها.')}/><SampleNotice>{tr('Historical sample. Cashier actions do not add records.','بيانات تاريخية توضيحية. لا تضيف إجراءات الكاشير سجلات.')}</SampleNotice><Card className="rh-stack"><div className="rh-filters"><SearchField placeholder={tr('Search voucher or receipt','ابحث عن قسيمة أو إيصال')} value={q} onChange={e=>setQ(e.target.value)}/><Select label={tr('Branch','الفرع')} value={branch} onChange={e=>setBranch(e.target.value)}><option value="all">{tr('All branches','كل الفروع')}</option>{profile.branches.map((b,i)=><option value={i} key={b.id}>{t(b.name)}</option>)}</Select><Select label={tr('Offer','العرض')} value={offer} onChange={e=>setOffer(e.target.value)}><option value="all">{tr('All offers','كل العروض')}</option>{offers.map(o=><option key={o.id} value={o.id}>{t(o.title)}</option>)}</Select><label className="rh-select"><span>{tr('Date','التاريخ')}</span><input className="ji-input" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div><p className="rh-muted">{formatNumber(rows.length,locale)} {tr('sample records','سجلات تجريبية')}</p><ReceiptTable rows={rows}/></Card></div>;
}
export function HistoryDetail() {
 const {tr}=useRestaurant();const {redemptionId}=useParams();const row=receipts.find(r=>r.id===redemptionId);
 if(!row)return <Missing to="/restaurant/redemptions"/>;
 return <div className="rh-stack"><ScreenHeader back={{to:'/restaurant/redemptions',label:tr('Redemption history','سجل استخدام القسائم')}} title={tr('Receipt detail','تفاصيل الإيصال')} subtitle={tr('Historical sample · No payment or live redemption','مثال تاريخي · لا دفع أو استخدام فعلي')}/><Receipt receipt={row}/></div>;
}
