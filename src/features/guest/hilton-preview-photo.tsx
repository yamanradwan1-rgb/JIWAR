import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useLocale } from '@/app/providers';
import type { LocalizedText } from '@/types';
import type { HotelPhotoSlot } from '@/lib/hotel-photos';

export type HiltonPreviewImage={file:string;mobileFile?:string;mobileWidth?:number;alt:LocalizedText;position?:string;positionMobile?:string;width?:number;height?:number};

const localPhoto=(file:string,en:string,ar:string,position='50% 50%',positionMobile=position,width=1600,height=1065):HiltonPreviewImage=>({file:file+'.webp',alt:{en,ar},position,positionMobile,width,height});
const widePhoto=(file:string,en:string,ar:string,position:string,positionMobile=position):HiltonPreviewImage=>({...localPhoto(file,en,ar,position,positionMobile,2400,1597),mobileFile:file+'-mobile.webp',mobileWidth:900});

// Confirmed local gallery derivatives, inspected against the property's contact sheet.
export const hiltonPreviewImages = {
  arrival:widePhoto('arrival','Hilton Dead Sea Resort & Spa exterior and illuminated entrance at dusk','واجهة منتجع هيلتون البحر الميت ومدخله المضاء عند الغروب','50% 48%','50% 49%'),
  oasis:widePhoto('hero','Pool Oasis at Hilton Dead Sea Resort & Spa, overlooking the Dead Sea','مسبح أواسيس في منتجع هيلتون البحر الميت المطل على البحر الميت','50% 75%','50% 76%'),
  pool:widePhoto('pool','Infinity pool at Hilton Dead Sea Resort & Spa overlooking the Dead Sea','المسبح اللامتناهي في منتجع هيلتون البحر الميت المطل على البحر الميت','50% 71%','50% 72%'),
  room:localPhoto('room','King guest room at Hilton Dead Sea Resort & Spa','غرفة بسرير كبير في منتجع هيلتون البحر الميت','50% 60%'),
  doubleRoom:localPhoto('double-room','Two-bed guest room with a terrace view at Hilton Dead Sea Resort & Spa','غرفة بسريرين وإطلالة على التراس في منتجع هيلتون البحر الميت','50% 60%'),
  suite:localPhoto('suite','Suite living and dining area with balcony at Hilton Dead Sea Resort & Spa','صالة جلوس وطعام في جناح مع شرفة في منتجع هيلتون البحر الميت','50% 55%'),
  bacchus:localPhoto('bacchus','Bacchus restaurant interior at Hilton Dead Sea Resort & Spa','مطعم باخوس من الداخل في منتجع هيلتون البحر الميت','50% 58%'),
  spectrum:localPhoto('spectrum','Spectrum dining terrace overlooking the Dead Sea at Hilton','تراس مطعم سبيكتروم المطل على البحر الميت في هيلتون','50% 75%'),
  beachBar:localPhoto('beach-bar','Beach Bar exterior and outdoor seating at Hilton Dead Sea Resort & Spa','واجهة بار الشاطئ وجلساته الخارجية في منتجع هيلتون البحر الميت','50% 50%'),
  family:localPhoto('family','Shaded children’s splash pool at Hilton Dead Sea Resort & Spa','مسبح ألعاب مائية للأطفال تحت مظلة في منتجع هيلتون البحر الميت','50% 60%'),
  terrace:localPhoto('terrace','Outdoor terrace seating at Hilton Dead Sea Resort & Spa','جلسات التراس الخارجي في منتجع هيلتون البحر الميت','50% 58%','50% 58%',1600,1067),
  events:localPhoto('events','Meeting room at Hilton Dead Sea Resort & Spa','قاعة اجتماعات في منتجع هيلتون البحر الميت','50% 58%','50% 58%',1600,1067),
  lobby:localPhoto('lobby','Lobby at Hilton Dead Sea Resort & Spa overlooking the sea','ردهة منتجع هيلتون البحر الميت المطلة على البحر','50% 58%'),
  sunset:widePhoto('sunset','Hilton Dead Sea Resort & Spa outdoor terrace at sunset','التراس الخارجي في منتجع هيلتون البحر الميت عند الغروب','50% 58%'),
  poolBar:localPhoto('pool-bar','Poolside bar at Hilton Dead Sea Resort & Spa','بار بجوار المسبح في منتجع هيلتون البحر الميت','50% 58%'),
  aerial:{...localPhoto('aerial','Aerial view of Hilton Dead Sea Resort & Spa, its beach and the Dead Sea','إطلالة جوية على منتجع هيلتون البحر الميت وشاطئه والبحر الميت','50% 70%','50% 70%',2400,1468),mobileFile:'aerial-mobile.webp',mobileWidth:900},
} as const;

/** Local property-reference media only. Never use this for fictional venue or SKU photographs. */
export function HiltonPreviewPhoto({photo,slot,className,eager=false,fallback=null,sizes='(max-width: 819px) 100vw, 45vw'}:{photo:HiltonPreviewImage;slot?:HotelPhotoSlot;className?:string;eager?:boolean;fallback?:ReactNode;sizes?:string}) {
  const {t}=useLocale();
  const [failed,setFailed]=useState<string[]>([]);
  if(failed.includes(photo.file))return fallback;
  const style={'--property-photo-pos':photo.position??'50% 50%','--property-photo-mobile-pos':photo.positionMobile??photo.position??'50% 50%'} as CSSProperties;
  const src='/images/hilton-preview/'+photo.file;
  const srcSet=photo.mobileFile&&photo.mobileWidth&&photo.width?`/images/hilton-preview/${photo.mobileFile} ${photo.mobileWidth}w, ${src} ${photo.width}w`:undefined;
  return <img key={photo.file} src={src} srcSet={srcSet} sizes={srcSet?sizes:undefined} alt={t(photo.alt)} width={photo.width} height={photo.height} className={'ji-property-photo '+(className??'')} data-hotel-photo-slot={slot} data-asset-kind="hilton-property-reference" loading={eager?'eager':'lazy'} fetchPriority={eager?'high':undefined} decoding="async" style={style} onError={()=>setFailed(previous=>[...previous,photo.file])}/>;
}
