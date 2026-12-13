import generated from './hotel-photos.generated.json';

export type HotelPhotoSlot =
  | 'hero'
  | 'arrival'
  | 'guest-home'
  | 'accommodation'
  | 'dining-bacchus'
  | 'dining-spectrum'
  | 'beach-bar'
  | 'spa'
  | 'beach'
  | 'pool'
  | 'family'
  | 'events'
  | 'hotel-services';

export type ApprovedHotelPhoto = {
  src: string;
  srcSet: string;
  alt: { en: string; ar: string };
  position: string;
  positionMobile: string;
  width: number;
  height: number;
  credit?: string;
};

type GeneratedPhoto = {
  alt: ApprovedHotelPhoto['alt'];
  position: string;
  positionMobile: string;
  credit?: string;
  variants: { src: string; width: number; height: number; sha256: string; bytes: number }[];
  audit: {
    sourceSha256: string;
    approval: { status: string; approvedBy: string; reference: string; approvedAt: string; scope: string };
  };
};

const manifest: Readonly<Partial<Record<HotelPhotoSlot, GeneratedPhoto>>> = generated;
const sha256 = /^[a-f0-9]{64}$/;

/** Null is intentional until the owner imports an explicitly approved local photo for this slot. */
export function getApprovedHotelPhoto(slot: HotelPhotoSlot): ApprovedHotelPhoto | null {
  const record = manifest[slot];
  if (!record || record.audit?.approval?.status !== 'approved' ||
      !['jiwar-private-presentation', 'jiwar-public-web'].includes(record.audit.approval.scope) ||
      !record.audit.approval.reference || !record.audit.approval.approvedBy ||
      !record.audit.approval.approvedAt || !sha256.test(record.audit.sourceSha256)) {
    return null;
  }
  const variants = record.variants;
  if (!Array.isArray(variants) || variants.length !== 3 ||
      !variants.every((v, index) =>
        v.width === [640, 1280, 1920][index] &&
        Number.isInteger(v.height) && v.height > 0 &&
        Number.isInteger(v.bytes) && v.bytes > 0 &&
        sha256.test(v.sha256) &&
        v.src === `/images/hilton-approved/${slot}-${v.width}-${v.sha256}.webp`
      )) {
    return null;
  }
  return {
    src: variants[1].src,
    srcSet: variants.map(v => `${v.src} ${v.width}w`).join(', '),
    alt: record.alt,
    position: record.position,
    positionMobile: record.positionMobile,
    width: variants[2].width,
    height: variants[2].height,
    ...(record.credit ? { credit: record.credit } : {}),
  };
}
