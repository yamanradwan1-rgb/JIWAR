import { localized as l } from '@/i18n/shared';
import { departments, sampleService, profiles } from '@/fixtures/shared';
import type { DepartmentId, LocalizedText, ProfileId, RequestStatus } from '@/types';

export const shiftTime = '2026-11-30T14:00:00+03:00';
export const dayStart = '2026-11-30T00:00:00+03:00';
export const departmentIds = Object.keys(departments) as DepartmentId[];
export const requestStatuses: readonly RequestStatus[] = ['pending', 'accepted', 'in_progress', 'completed', 'rejected', 'cancelled'];
export const openStatuses: readonly RequestStatus[] = ['pending', 'accepted', 'in_progress'];

export type Staff = Readonly<{ id: string; name: LocalizedText; role: LocalizedText; department: DepartmentId; duty: 'on' | 'off' }>;
export const staff: readonly Staff[] = Object.freeze([
  { id:'maya', name:l('Maya Haddad','مايا حداد'), role:l('Property manager','مديرة العقار'), department:'reception', duty:'on' },
  { id:'rana', name:l('Rana Salem','رنا سالم'), role:l('Housekeeping lead','مشرفة التدبير الفندقي'), department:'housekeeping', duty:'on' },
  { id:'sami', name:l('Sami Odeh','سامي عودة'), role:l('Room attendant','موظف خدمة الغرف'), department:'housekeeping', duty:'on' },
  { id:'leila', name:l('Leila Mansour','ليلى منصور'), role:l('Dining supervisor','مشرفة الطعام والمشروبات'), department:'food-beverage', duty:'on' },
  { id:'omar', name:l('Omar Zaid','عمر زيد'), role:l('Maintenance technician','فني الصيانة'), department:'maintenance', duty:'on' },
  { id:'nour', name:l('Nour Faris','نور فارس'), role:l('Front desk agent','موظفة الاستقبال'), department:'reception', duty:'off' },
]);
export const staffById = (id?: string) => staff.find(s => s.id === id);

export type HotelService = Readonly<{ id:string; name:LocalizedText; description:LocalizedText; category:LocalizedText; department:DepartmentId; priceMinor:number; available:boolean; hours:string }>;
export const services:readonly HotelService[] = Object.freeze([
  { id:'towels',name:sampleService.service,description:l('Fresh bath towels delivered to the room.','مناشف استحمام نظيفة تصل إلى الغرفة.'),category:l('Linens','المفروشات'),department:'housekeeping',priceMinor:0,available:true,hours:'08:00–22:00' },
  { id:'cleaning',name:l('Room refresh','تنظيف الغرفة'),description:l('Light cleaning and fresh amenities.','تنظيف خفيف وتجديد المستلزمات.'),category:l('Cleaning','التنظيف'),department:'housekeeping',priceMinor:0,available:true,hours:'08:00–18:00' },
  { id:'pillows',name:l('Extra pillows','وسائد إضافية'),description:l('A pair of pillows for extra comfort.','وسائد إضافية لمزيد من الراحة.'),category:l('Linens','المفروشات'),department:'housekeeping',priceMinor:0,available:true,hours:'08:00–22:00' },
  { id:'bath-kit',name:l('Bathroom amenities','مستلزمات الحمام'),description:l('A complimentary essentials kit.','مجموعة مستلزمات مجانية.'),category:l('Amenities','المستلزمات'),department:'housekeeping',priceMinor:0,available:true,hours:'08:00–22:00' },
  { id:'water',name:l('Mineral water','مياه معدنية'),description:l('Chilled bottled water.','مياه معبأة مبردة.'),category:l('Beverages','المشروبات'),department:'food-beverage',priceMinor:0,available:true,hours:'07:00–23:00' },
  { id:'tea',name:l('Mint tea','شاي بالنعناع'),description:l('Freshly brewed mint tea.','شاي نعناع طازج.'),category:l('Beverages','المشروبات'),department:'food-beverage',priceMinor:3500,available:true,hours:'07:00–23:00' },
  { id:'breakfast',name:l('Breakfast tray','صينية إفطار'),description:l('A seasonal breakfast selection.','تشكيلة إفطار موسمية.'),category:l('Dining','الطعام'),department:'food-beverage',priceMinor:12000,available:false,hours:'07:00–11:00' },
  { id:'ac',name:l('Air conditioning','تكييف الهواء'),description:l('Room temperature or cooling assistance.','مساعدة في ضبط حرارة الغرفة أو التبريد.'),category:l('Maintenance','الصيانة'),department:'maintenance',priceMinor:0,available:true,hours:'24h' },
  { id:'lighting',name:l('Lighting assistance','مساعدة في الإضاءة'),description:l('Help with room lighting or switches.','مساعدة في إضاءة الغرفة أو المفاتيح.'),category:l('Maintenance','الصيانة'),department:'maintenance',priceMinor:0,available:true,hours:'24h' },
  { id:'concierge',name:l('Concierge assistance','مساعدة الاستقبال'),description:l('A question or request for the front desk.','استفسار أو طلب لمكتب الاستقبال.'),category:l('Assistance','المساعدة'),department:'reception',priceMinor:0,available:true,hours:'24h' },
  { id:'luggage',name:l('Luggage assistance','مساعدة الأمتعة'),description:l('Help with your luggage at arrival or departure.','مساعدة في الأمتعة عند الوصول أو المغادرة.'),category:l('Assistance','المساعدة'),department:'reception',priceMinor:0,available:true,hours:'24h' },
]);
export const serviceById = (id:string) => services.find(s=>s.id===id)!;

export type RequestFixture = Readonly<{ id:string; property:ProfileId; room:string; serviceId:string; name:LocalizedText; department:DepartmentId; quantity:number; priceMinor:number; status:RequestStatus; priority:'normal'|'urgent'; createdAt:string; acceptedAt?:string; startedAt?:string; closedAt?:string; assignee?:string; note:LocalizedText; reason?:LocalizedText }>;
type RequestInput = Omit<RequestFixture,'name'|'department'|'priceMinor'>;
const at=(time:string, day=30)=>`2026-11-${day}T${time}:00+03:00`;
const request=(r:RequestInput):RequestFixture=>Object.freeze({...r,name:serviceById(r.serviceId).name,department:serviceById(r.serviceId).department,priceMinor:serviceById(r.serviceId).priceMinor});
const none=l('No additional note.','لا توجد ملاحظة إضافية.');
export const requests:readonly RequestFixture[]=Object.freeze([
  request({id:sampleService.id,property:'dead-sea',room:sampleService.room,serviceId:'towels',quantity:sampleService.quantity,status:'pending',priority:'normal',createdAt:at('13:52'),note:l('Two fresh bath towels, please.','منشفتا استحمام نظيفتان، لطفاً.')}),
  request({id:'JR-1041',property:'dead-sea',room:'410',serviceId:'ac',quantity:1,status:'pending',priority:'urgent',createdAt:at('13:31'),note:l('The room is warmer than expected.','درجة حرارة الغرفة أعلى من المتوقع.')}),
  request({id:'JR-1040',property:'dead-sea',room:'412',serviceId:'cleaning',quantity:1,status:'in_progress',priority:'normal',createdAt:at('13:18'),acceptedAt:at('13:22'),startedAt:at('13:35'),assignee:'sami',note:l('Please knock before entering.','يرجى الطرق قبل الدخول.')}),
  request({id:'JR-1039',property:'dead-sea',room:'410',serviceId:'tea',quantity:2,status:'accepted',priority:'normal',createdAt:at('13:12'),acceptedAt:at('13:15'),assignee:'leila',note:none}),
  request({id:'JR-1038',property:'dead-sea',room:'412',serviceId:'concierge',quantity:1,status:'accepted',priority:'normal',createdAt:at('12:48'),acceptedAt:at('12:54'),assignee:'maya',note:l('Ask about a late checkout.','استفسار عن المغادرة المتأخرة.')}),
  request({id:'JR-1037',property:'dead-sea',room:'410',serviceId:'water',quantity:2,status:'completed',priority:'normal',createdAt:at('11:34'),acceptedAt:at('11:37'),startedAt:at('11:42'),closedAt:at('11:49'),assignee:'leila',note:none}),
  request({id:'JR-1036',property:'dead-sea',room:'412',serviceId:'pillows',quantity:2,status:'completed',priority:'normal',createdAt:at('10:05'),acceptedAt:at('10:09'),closedAt:at('10:19'),assignee:'rana',note:none}),
  request({id:'JR-1035',property:'dead-sea',room:'410',serviceId:'breakfast',quantity:1,status:'rejected',priority:'normal',createdAt:at('11:45'),closedAt:at('11:47'),assignee:'leila',note:none,reason:l('Breakfast service has closed.','انتهى وقت تقديم الإفطار.')}),
  request({id:'JR-1034',property:'dead-sea',room:'412',serviceId:'luggage',quantity:1,status:'cancelled',priority:'normal',createdAt:at('09:25'),acceptedAt:at('09:28'),closedAt:at('09:32'),assignee:'maya',note:none,reason:l('Guest no longer needed assistance.','لم يعد النزيل بحاجة للمساعدة.')}),
  request({id:'JR-1033',property:'dead-sea',room:'305',serviceId:'bath-kit',quantity:1,status:'completed',priority:'normal',createdAt:at('16:20',29),acceptedAt:at('16:25',29),closedAt:at('16:38',29),assignee:'sami',note:none}),
  request({id:'JR-1032',property:'dead-sea',room:'305',serviceId:'lighting',quantity:1,status:'completed',priority:'normal',createdAt:at('10:10',28),acceptedAt:at('10:13',28),closedAt:at('10:40',28),assignee:'omar',note:none}),
  request({id:sampleService.id,property:'maison-noura',room:sampleService.room,serviceId:'towels',quantity:sampleService.quantity,status:'pending',priority:'normal',createdAt:at('13:52'),note:l('Two fresh bath towels, please.','منشفتا استحمام نظيفتان، لطفاً.')}),
  request({id:'JR-2021',property:'maison-noura',room:'410',serviceId:'tea',quantity:1,status:'in_progress',priority:'normal',createdAt:at('13:15'),acceptedAt:at('13:20'),startedAt:at('13:32'),assignee:'leila',note:none}),
  request({id:'JR-2020',property:'maison-noura',room:'412',serviceId:'water',quantity:1,status:'completed',priority:'normal',createdAt:at('11:05'),acceptedAt:at('11:08'),closedAt:at('11:15'),assignee:'leila',note:none}),
  request({id:'JR-2019',property:'maison-noura',room:'305',serviceId:'cleaning',quantity:1,status:'cancelled',priority:'normal',createdAt:at('09:05',29),closedAt:at('09:12',29),assignee:'rana',note:none,reason:l('Guest checked out.','غادر النزيل الفندق.')}),
  request({id:'JR-2018',property:'maison-noura',room:'410',serviceId:'ac',quantity:1,status:'accepted',priority:'urgent',createdAt:at('13:19'),acceptedAt:at('13:24'),assignee:'omar',note:none}),
  request({id:'JR-2017',property:'maison-noura',room:'412',serviceId:'breakfast',quantity:1,status:'rejected',priority:'normal',createdAt:at('11:42'),closedAt:at('11:45'),note:none,reason:l('Breakfast service has closed.','انتهى وقت تقديم الإفطار.')}),
]);
export const scopedRequests=(id:ProfileId)=>requests.filter(r=>r.property===id);
export function minutes(from:string,to:string=shiftTime){return Math.max(0,Math.round((Date.parse(to)-Date.parse(from))/60000))}
export function metrics(rows:readonly RequestFixture[]){
  const accepted=rows.filter(r=>r.acceptedAt);
  return {open:rows.filter(r=>openStatuses.includes(r.status)).length,pending:rows.filter(r=>r.status==='pending').length,completed:rows.filter(r=>r.status==='completed').length,firstResponse:accepted.length?Math.round(accepted.reduce((sum,r)=>sum+minutes(r.createdAt,r.acceptedAt),0)/accepted.length):null,completion:rows.length?Math.round(100*rows.filter(r=>r.status==='completed').length/rows.length):null, total:rows.length};
}
export const periods = {today: l('Today','اليوم'),week:l('Last 7 days','آخر 7 أيام'),month:l('Last 30 days','آخر 30 يوماً'),all:l('All sample records','جميع السجلات التجريبية')} as const;
export type Period=keyof typeof periods;
export function periodRows(rows:readonly RequestFixture[],period:Period) {
  if (period==='all') return rows;
  const cutoff=Date.parse(dayStart)-({today:0,week:6,month:29}[period])*86400000;
  return rows.filter(r=>Date.parse(r.createdAt)>=cutoff && Date.parse(r.createdAt)<=Date.parse(shiftTime));
}

export type RoomFixture=Readonly<{ number:string; floor:number; type:LocalizedText; state:'occupied'|'available'|'inactive'; version:number }>;
export const roomsFor=(id:ProfileId):readonly RoomFixture[]=>profiles[id].rooms.map((number,i)=>Object.freeze({number,floor:Number(number[0]),type:i===0?l('Deluxe king','ديلوكس كينغ'):i===1?l('Twin room','غرفة توأم'):l('Garden room','غرفة مطلة على الحديقة'),state:i<2?'occupied':id==='maison-noura'?'inactive':'available',version:i===0?3:1} as RoomFixture));
export type StayState='active'|'scheduled'|'ended'|'expired'|'revoked';
export const stayLabels={active:l('Active','نشطة'),scheduled:l('Scheduled','مجدولة'),ended:l('Ended','منتهية'),expired:l('Expired','منتهية الصلاحية'),revoked:l('Revoked','ملغاة')};
export const stays=Object.freeze([
  {id:'ST-0412',room:'412',status:'active' as StayState,start:'2026-11-29T15:00:00+03:00',end:'2026-12-02T12:00:00+03:00'},
  {id:'ST-0410',room:'410',status:'active' as StayState,start:'2026-11-30T12:00:00+03:00',end:'2026-12-03T12:00:00+03:00'},
  {id:'ST-0305',room:'305',status:'scheduled' as StayState,start:'2026-12-01T15:00:00+03:00',end:'2026-12-04T12:00:00+03:00'},
  {id:'ST-0304',room:'305',status:'ended' as StayState,start:'2026-11-27T15:00:00+03:00',end:'2026-11-30T12:00:00+03:00'},
  {id:'ST-0303',room:'412',status:'expired' as StayState,start:'2026-11-25T15:00:00+03:00',end:'2026-11-28T12:00:00+03:00'},
  {id:'ST-0302',room:'410',status:'revoked' as StayState,start:'2026-11-26T15:00:00+03:00',end:'2026-11-27T16:00:00+03:00'},
]);
export type StayFixture=(typeof stays)[number];
export const staysFor=(id:ProfileId):readonly StayFixture[]=>id==='maison-noura'?stays.filter(s=>s.status!=='scheduled'):stays;
export const partnersFor=(id:ProfileId)=>Object.freeze([
  {id:'courtyard',name:profiles[id].restaurant,kind:l('Restaurant','مطعم'),status:'active',coverage:profiles[id].branches.filter(b=>b.eligible).map(b=>b.name),detail:l('15% dining offer · eligible branches','عرض طعام 15٪ · فروع مؤهلة')},
  {id:'rose',name:profiles[id].merchant,kind:l('Merchant','متجر'),status:'active',coverage:[profiles[id].city],detail:l('Gift delivery to reception · 24 JOD sample bouquet','تسليم الهدايا للاستقبال · باقة تجريبية 24 د.أ')},
  {id:'olive',name:l('Olive & Stone','زيتون وحجر'),kind:l('Restaurant','مطعم'),status:'paused',coverage:[profiles[id].city],detail:l('Visibility paused in this sample.','الظهور متوقف في هذه العينة.')},
  {id:'amber',name:l('Amber Sweets','حلويات عنبر'),kind:l('Merchant','متجر'),status:'pending',coverage:[profiles[id].city],detail:l('Awaiting relationship review.','بانتظار مراجعة العلاقة.')},
]);
export const transitions:Readonly<Record<RequestStatus,readonly RequestStatus[]>>=Object.freeze({
  pending:['accepted','rejected','cancelled'],accepted:['in_progress','completed','cancelled'],in_progress:['completed','cancelled'],completed:[],rejected:[],cancelled:[]
});
export function historyFor(rows:readonly RequestFixture[]){
  return rows.flatMap(r=>[
    {id:r.id+'-created',request:r,at:r.createdAt,status:'pending' as RequestStatus,actor:l('Guest portal','بوابة النزيل')},
    ...(r.acceptedAt?[{id:r.id+'-accepted',request:r,at:r.acceptedAt,status:'accepted' as RequestStatus,actor:staffById(r.assignee)?.name??l('Service desk','مكتب الخدمة')}]:[]),
    ...(r.startedAt?[{id:r.id+'-started',request:r,at:r.startedAt,status:'in_progress' as RequestStatus,actor:staffById(r.assignee)?.name??l('Service desk','مكتب الخدمة')}]:[]),
    ...(r.closedAt?[{id:r.id+'-closed',request:r,at:r.closedAt,status:r.status,actor:staffById(r.assignee)?.name??l('Service desk','مكتب الخدمة')}]:[])
  ]).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
}
