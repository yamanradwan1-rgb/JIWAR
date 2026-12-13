export type Locale = 'en' | 'ar';
export type LocalizedText = Readonly<{ en: string; ar: string }>;
export type Persona = 'guest' | 'hotel' | 'restaurant' | 'merchant';
export type ProfileId = 'dead-sea' | 'maison-noura';
export type DepartmentId = 'housekeeping' | 'food-beverage' | 'maintenance' | 'reception';
export type RequestStatus = 'pending' | 'accepted' | 'in_progress' | 'completed' | 'rejected' | 'cancelled';
export type VoucherStatus = 'issued' | 'redeemed' | 'expired' | 'revoked';
export type MerchantOrderStatus = 'pending' | 'accepted' | 'preparing' | 'out_for_delivery' | 'delivered' | 'rejected' | 'cancelled' | 'delivery_failed';
export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';
export interface BranchFixture {
  readonly id: string;
  readonly name: LocalizedText;
  readonly location: LocalizedText;
  readonly eligible: boolean;
}
export interface Profile {
  readonly id: ProfileId;
  readonly name: LocalizedText;
  readonly shortName: LocalizedText;
  readonly city: LocalizedText;
  readonly location: LocalizedText;
  readonly tagline: LocalizedText;
  readonly room: string;
  readonly rooms: readonly string[];
  readonly restaurant: LocalizedText;
  readonly merchant: LocalizedText;
  readonly branches: readonly BranchFixture[];
  readonly amenities: readonly LocalizedText[];
}
