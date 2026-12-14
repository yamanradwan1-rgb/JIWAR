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

/** Property-local wall time from a server instant. This is only an advisory
 * contact schedule. Service acceptance has its own clock and availability. */
export function deskOpen(timeZone:string,at:number,opens:number,closes:number):boolean|null {
  if(!timeZone || !Number.isSafeInteger(at) || !Number.isInteger(opens) || !Number.isInteger(closes)
    || opens<0 || opens>=1440 || closes<1 || closes>1440 || opens===closes) return null;
  try {
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
      .formatToParts(at);
    const minutes=60*Number(parts.find(p=>p.type==='hour')?.value)+Number(parts.find(p=>p.type==='minute')?.value);
    if(!Number.isInteger(minutes) || minutes<0 || minutes>=1440) return null;
    return opens<closes?minutes>=opens&&minutes<closes:minutes>=opens||minutes<closes;
  } catch { return null; }
}
