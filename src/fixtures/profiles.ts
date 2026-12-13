import type { Profile, ProfileId } from '@/types';
import { localized as l } from '@/i18n/shared';

const deadSea = {
  id: 'dead-sea',
  name: l('Serein Dead Sea Resort', 'منتجع سيرين البحر الميت'),
  shortName: l('Serein Dead Sea', 'سيرين البحر الميت'),
  city: l('Sweimeh', 'السويمة'),
  location: l('Dead Sea Road · Sweimeh, Jordan', 'طريق البحر الميت · السويمة، الأردن'),
  tagline: l('A quieter kind of escape.', 'ملاذ للراحة والسكينة.'),
  room: '412',
  rooms: ['412', '410', '305'],
  restaurant: l('The Courtyard Table', 'مائدة الفناء'),
  merchant: l('Rose Atelier', 'روز أتيليه'),
  branches: [
    { id: 'courtyard-sweimeh', name: l('Sweimeh Terrace', 'تراس السويمة'), location: l('Sweimeh', 'السويمة'), eligible: true },
    { id: 'courtyard-dead-sea', name: l('Lakeside Table', 'مائدة البحيرة'), location: l('Dead Sea hotel area', 'منطقة فنادق البحر الميت'), eligible: true },
    { id: 'courtyard-madaba', name: l('Madaba Garden', 'حديقة مادبا'), location: l('Madaba', 'مادبا'), eligible: false },
  ],
  amenities: [
    l('Room service', 'خدمة الغرف'),
    l('Pool & lakeside', 'المسبح وضفاف البحر الميت'),
    l('Spa & wellness', 'السبا والعافية'),
    l('Concierge', 'خدمة الاستقبال'),
  ],
} satisfies Profile;
const maisonNoura = {
  id: 'maison-noura',
  name: l('Maison Noura', 'ميزون نورا'),
  shortName: l('Maison Noura', 'ميزون نورا'),
  city: l('Madaba', 'مادبا'),
  location: l('Madaba, Jordan', 'مادبا، الأردن'),
  tagline: l('A quiet retreat amid Jordan’s heritage.', 'ملاذ هادئ في قلب التراث الأردني.'),
  room: '412',
  rooms: ['412', '410', '305'],
  restaurant: l('The Courtyard Table', 'مائدة الفناء'),
  merchant: l('Rose Atelier', 'روز أتيليه'),
  branches: [
    // Legacy route IDs are retained for saved links and historical fixtures.
    { id: 'courtyard-rainbow', name: l('Heritage Courtyard', 'فناء التراث'), location: l('Madaba city centre', 'وسط مدينة مادبا'), eligible: true },
    { id: 'courtyard-abdoun', name: l('Garden Terrace', 'تراس الحديقة'), location: l('Madaba area', 'منطقة مادبا'), eligible: true },
    { id: 'courtyard-khalda', name: l('Hilltop Table', 'مائدة التلال'), location: l('Madaba outskirts', 'أطراف مادبا'), eligible: false },
  ],
  amenities: [l('Room service', 'خدمة الغرف'), l('Local concierge', 'خدمة الاستقبال والإرشاد المحلي'), l('Breakfast lounge', 'صالة الإفطار')],
} satisfies Profile;

function immutableProfile(p: Profile): Profile {
  return Object.freeze({
    ...p,
    rooms: Object.freeze([...p.rooms]),
    branches: Object.freeze(p.branches.map(b => Object.freeze({ ...b }))),
    amenities: Object.freeze([...p.amenities]),
  });
}
export const profiles: Readonly<Record<ProfileId, Profile>> = Object.freeze({
  'dead-sea': immutableProfile(deadSea),
  'maison-noura': immutableProfile(maisonNoura),
});
export const profileList: readonly Profile[] = Object.freeze(Object.values(profiles));
export const getProfile = (id: ProfileId): Profile => profiles[id];
