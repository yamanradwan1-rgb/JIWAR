import type { MenuReadV1 } from '../../../packages/contracts/src/menu-access.ts';

export function venueId(value:unknown):value is string {
  return typeof value==='string' && /^[a-z][a-z0-9_-]{0,47}$/.test(value);
}

export function menuRead(raw:unknown):MenuReadV1|null {
  if(!raw || typeof raw!=='object' || Object.getPrototypeOf(raw)!==Object.prototype ||
    !Object.hasOwn(raw,'kind') || !('kind' in raw)) return null;
  const count=Reflect.ownKeys(raw).length;
  if(raw.kind==='list' && count===1) return {kind:'list'};
  if(raw.kind==='read' && count===2 && Object.hasOwn(raw,'venueId') && 'venueId' in raw && venueId(raw.venueId))
    return {kind:'read',venueId:raw.venueId};
  return null;
}

export function editorCondition(value:unknown):string|null {
  return typeof value==='string' && /^"[a-f0-9]{64}"$/.test(value) ? value.slice(1,-1) : null;
}

// A conservative display hint measured from the time of the protected
// read. The caller applies shorter validity windows where relevant.
export function menuLease(now:number,authority:number,...cutoffs:number[]):number|null {
  if(![now,authority,...cutoffs].every(Number.isSafeInteger) || now<0) return null;
  const end=Math.min(now+30_000,authority,...cutoffs);
  return end>now ? end : null;
}
