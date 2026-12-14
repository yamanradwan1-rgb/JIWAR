import type { GuestHomeQueryV1 } from '../../../packages/contracts/src/guest-home.ts';

export function parseHomeQuery(raw:unknown):GuestHomeQueryV1|null {
  if(!raw || typeof raw!=='object' || Object.getPrototypeOf(raw)!==Object.prototype) return null;
  const entries={...raw} as Record<string,unknown>;
  if(entries.kind!=='read') return null;
  const count=Reflect.ownKeys(entries).length;
  if(count===1) return {kind:'read'};
  const locator=entries.locator;
  return count===2 && typeof locator==='string' && locator.length===36 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(locator)
    ? {kind:'read',locator}:null;
}
