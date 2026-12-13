type LocalText = Readonly<{ en:string; ar:string }>;

/** Display settings, never a price conversion or a permission. Local minutes refer to the office. */
export type PropertyProfileV1 = Readonly<{
  title: LocalText;
  help: LocalText;
  policy: LocalText;
  defaultLocale: 'en' | 'ar';
  currency: 'JOD' | 'USD' | 'AED';
  color: string;
  extension: string;
  opens: number;
  closes: number;
}>;

export type PropertyChangeV1 = Readonly<
  | { kind:'publish'; expectedRevision:number; profile:PropertyProfileV1 }
  | { kind:'restore'; expectedRevision:number; fromRevision:number }
>;

/** The server selects the organization, property and office grant. Never supplied by the form. */
export type PropertyCommandV1 = { kind:'read' } | PropertyChangeV1;
export type PropertyViewV1 = Readonly<
  | { kind:'configured'; revision:number; effectiveRevision:number|null; profile:PropertyProfileV1 }
  | { kind:'published'|'conflict'; revision:number }
  | { kind:'empty'|'invalid'|'unavailable'|'unknown'|'denied'|'signed_out'|'step_up' }
>;
