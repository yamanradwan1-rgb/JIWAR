import type { PropertyProfileV1 as Profile, PropertyChangeV1 as ProfileChange } from '../../../packages/contracts/src/property.ts';

export type { Profile, ProfileChange };

function shape(raw: unknown, keys: string[]): raw is Record<string,unknown> {
  return !!raw && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype &&
    Object.keys(raw).length === keys.length && keys.every(k=>Object.hasOwn(raw,k));
}

function label(value: unknown, max: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.length<=max &&
    !/[<>\uD800-\uDFFF]/u.test(value) && [...value].every(c=>c.charCodeAt(0)>=32);
}

function local(value: unknown, max: number) {
  if (!shape(value,['en','ar']) || !label(value.en,max) || !label(value.ar,max)) return null;
  return {en:value.en,ar:value.ar};
}

function integer(n: unknown, min: number, max: number): n is number {
  return typeof n==='number' && Number.isSafeInteger(n) && n>=min && n<=max;
}

export function readProfile(raw: unknown): Profile | null {
  if (!shape(raw,['title','help','policy','defaultLocale','currency','color','extension','opens','closes'])) return null;
  const { defaultLocale,currency,color,extension,opens,closes }=raw;
  const title=local(raw.title,80), help=local(raw.help,100), policy=local(raw.policy,600);
  if (!title || !help || !policy || (defaultLocale!=='en' && defaultLocale!=='ar') ||
      (currency!=='JOD' && currency!=='USD' && currency!=='AED') ||
      typeof color!=='string' || !/^#[a-fA-F0-9]{6}$/.test(color) ||
      typeof extension!=='string' || !/^[0-9]{1,8}$/.test(extension) ||
      !integer(opens,0,1439) || !integer(closes,1,1440) || opens===closes) return null;
  return {title,help,policy,defaultLocale,currency,color,extension,opens,closes};
}

// Detach the checked payload before any grant lookup or resource wait.
export function readChange(raw: unknown): ProfileChange | null {
  if (!shape(raw,['kind','expectedRevision','profile']) && !shape(raw,['kind','expectedRevision','fromRevision'])) {
    return null;
  }
  const {kind,expectedRevision}=raw;
  if (!integer(expectedRevision,0,Number.MAX_SAFE_INTEGER-1)) return null;
  if (kind==='publish' && Object.hasOwn(raw,'profile')) {
    const value=readProfile(raw.profile);
    if (value) return {kind,expectedRevision,profile:value};
  }
  if (kind==='restore' && Object.hasOwn(raw,'fromRevision') &&
      integer(raw.fromRevision,1,expectedRevision-1)) return {kind,expectedRevision,fromRevision:raw.fromRevision};
  return null;
}
