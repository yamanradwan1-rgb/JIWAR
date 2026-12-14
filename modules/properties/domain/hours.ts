/** Property-local wall time. The server supplies the actual instant. */
export function inPropertyHours(timeZone:string,at:number,opens:number,closes:number):boolean|null {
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
