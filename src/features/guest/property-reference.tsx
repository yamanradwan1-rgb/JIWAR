import { BedDouble, CalendarDays, ConciergeBell, GlassWater, Sparkles, Umbrella, Users, Utensils, Waves } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLocale } from '@/app/providers';
import { PropertyPhoto } from '@/components/property-photo';
import { HiltonPreviewPhoto, hiltonPreviewImages } from './hilton-preview-photo';
import type { HiltonPreviewImage } from './hilton-preview-photo';
import type { HotelPhotoSlot } from '@/lib/hotel-photos';
import type { LocalizedText } from '@/types';
import { l, SectionHead } from './common';

type ReferenceFacility = {slot:HotelPhotoSlot; title:LocalizedText; description:LocalizedText; icon:LucideIcon};

// Public property, dining, hotel-information and gallery pages, reviewed 2026-12-04:
// https://www.hilton.com/en/hotels/ammdshi-hilton-dead-sea-resort-and-spa/
// These are read-only reference facts, never operational fixtures or offers.
const facilities:readonly ReferenceFacility[] = [
  {slot:'accommodation',title:l('Guest rooms & suites','غرف النزلاء والأجنحة'),description:l('Guest rooms and suites are listed by the resort.','يضم المنتجع غرفاً للنزلاء وأجنحة.'),icon:BedDouble},
  {slot:'dining-bacchus',title:l('Bacchus','باخوس'),description:l('Italian dining beside the pool.','مطعم إيطالي بجوار المسبح.'),icon:Utensils},
  {slot:'dining-spectrum',title:l('Spectrum','سبيكتروم'),description:l('Jordanian and international dining with a terrace.','مأكولات أردنية وعالمية مع تراس.'),icon:Utensils},
  {slot:'beach-bar',title:l('Beach Bar','بار الشاطئ'),description:l('A beachfront venue featured in the property gallery.','مرفق على الشاطئ يظهر في معرض صور الفندق.'),icon:GlassWater},
  {slot:'spa',title:l('Spa & wellness','السبا والعافية'),description:l('Massage treatments are listed by the resort.','يذكر المنتجع جلسات التدليك ضمن خدماته.'),icon:Sparkles},
  {slot:'beach',title:l('Dead Sea beachfront','شاطئ البحر الميت'),description:l('Direct access to the Dead Sea shore. Aerial photo: World Luxury Hotel Awards listing.','وصول مباشر إلى شاطئ البحر الميت. الصورة الجوية من صفحة الفندق لدى جوائز الفنادق الفاخرة العالمية.'),icon:Umbrella},
  {slot:'pool',title:l('Pools','المسابح'),description:l('Infinity pools, a family pool and a children’s pool.','مسابح إنفينيتي ومسبح عائلي ومسبح للأطفال.'),icon:Waves},
  {slot:'family',title:l('Family experience','تجربة العائلات'),description:l('Family amenities include a playground, connecting rooms and children’s facilities.','تشمل مرافق العائلات ملعباً وغرفاً متصلة ومرافق للأطفال.'),icon:Users},
  {slot:'events',title:l('Meetings & events','الاجتماعات والفعاليات'),description:l('Meeting facilities near the King Hussein Bin Talal Convention Centre.','مرافق للاجتماعات بالقرب من مركز الملك الحسين بن طلال للمؤتمرات.'),icon:CalendarDays},
  {slot:'hotel-services',title:l('Hotel services','خدمات الفندق'),description:l('The resort lists concierge, room service and a fitness centre.','يذكر المنتجع خدمات الكونسيرج وخدمة الغرف ومركز اللياقة البدنية.'),icon:ConciergeBell},
];

const previewBySlot:Partial<Record<HotelPhotoSlot,HiltonPreviewImage>>={
  accommodation:hiltonPreviewImages.room,
  'dining-bacchus':hiltonPreviewImages.bacchus,
  'dining-spectrum':hiltonPreviewImages.spectrum,
  'beach-bar':hiltonPreviewImages.beachBar,
  beach:hiltonPreviewImages.aerial,
  pool:hiltonPreviewImages.oasis,
  family:hiltonPreviewImages.family,
  events:hiltonPreviewImages.events,
  'hotel-services':hiltonPreviewImages.lobby,
};

type ReferenceGroup='all'|'dining'|'services';
const referenceSlots:Record<Exclude<ReferenceGroup,'all'>,readonly HotelPhotoSlot[]> = {
  dining:['dining-bacchus','dining-spectrum','beach-bar'],
  services:['accommodation','hotel-services','spa'],
};

export function PropertyReference({enabled,group='all'}:{enabled:boolean;group?:ReferenceGroup}) {
  const {t}=useLocale();
  if(!enabled)return null;
  const visible=group==='all'?facilities:facilities.filter(f=>referenceSlots[group].includes(f.slot));
  return <section className="g-section g-property-reference" aria-label={t(l('Hilton property reference','دليل مرجعي لفندق هيلتون'))}>
    <SectionHead title={l('Hilton Dead Sea Resort & Spa','هيلتون البحر الميت ريزورت آند سبا')} description={l('Independent reference guide · Sweimeh, Jordan','دليل مرجعي مستقل · السويمة، الأردن')}/>
    <p className="g-region-note">{t(l('Actual property information and reference photographs from public property materials, separate from the fictional JIWAR stay. Read-only; no bookings, service requests or Hilton affiliation.','معلومات وصور مرجعية للفندق الفعلي من مواده العامة، مستقلة عن إقامة جِوار الافتراضية. للاطلاع فقط؛ لا حجوزات أو طلبات خدمات أو ارتباط بهيلتون.'))}</p>
    <div className="g-property-reference-grid">{visible.map(({slot,title,description,icon:Icon})=><article key={slot} className="g-property-reference-card">
      {slot==='accommodation'?<div className="g-property-reference-pair"><HiltonPreviewPhoto slot={slot} photo={hiltonPreviewImages.room} className="g-property-reference-photo"/><HiltonPreviewPhoto photo={hiltonPreviewImages.suite} className="g-property-reference-photo"/></div>:previewBySlot[slot]?<HiltonPreviewPhoto slot={slot} photo={previewBySlot[slot]!} className="g-property-reference-photo" sizes="(max-width: 819px) 100vw, 25vw"/>:<PropertyPhoto slot={slot} className="g-property-reference-photo" sizes="(max-width: 819px) 100vw, 25vw"/>}
      <div className="g-property-reference-copy"><span className="g-icon-tile"><Icon size={21} aria-hidden="true"/></span><div><h3>{t(title)}</h3><p>{t(description)}</p></div></div>
    </article>)}</div>
  </section>;
}
