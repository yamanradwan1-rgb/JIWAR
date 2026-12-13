import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useLocale } from '@/app/providers';
import { getApprovedHotelPhoto, type HotelPhotoSlot } from '@/lib/hotel-photos';
import { cx } from '@/lib/format';

type RegionalPhoto = {
  src: string;
  alt: { en: string; ar: string };
  position?: string;
  positionMobile?: string;
  width?: number;
  height?: number;
};

/** Approved property imagery only; the regional fallback is never relabelled as the hotel. */
export function PropertyPhoto({slot, enabled=true, fallback, className, eager=false, sizes='(max-width: 760px) 100vw, 60vw'}: {
  slot: HotelPhotoSlot;
  enabled?: boolean;
  fallback?: RegionalPhoto;
  className?: string;
  eager?: boolean;
  sizes?: string;
}) {
  const {t}=useLocale();
  const approved=enabled ? getApprovedHotelPhoto(slot) : null;
  const [failed,setFailed]=useState<string[]>([]);
  const selected=approved&&!failed.includes(approved.src)?approved:fallback&&!failed.includes(fallback.src)?fallback:null;
  if(!selected)return null;
  const isApproved=selected===approved;
  const style={
    '--property-photo-pos':selected.position??'50% 50%',
    '--property-photo-mobile-pos':selected.positionMobile??selected.position??'50% 50%',
  } as CSSProperties;
  return <img key={selected.src} className={cx('ji-image','ji-property-photo',className)} src={selected.src} srcSet={isApproved?approved?.srcSet:undefined} sizes={isApproved?sizes:undefined}
    width={selected.width} height={selected.height} alt={t(selected.alt)} loading={eager?'eager':'lazy'} fetchPriority={eager?'high':undefined} decoding="async" style={style}
    data-hotel-photo-slot={slot} data-asset-kind={isApproved?'approved-property':'regional-context'} onError={()=>setFailed(previous=>[...previous,selected.src])}/>;
}
