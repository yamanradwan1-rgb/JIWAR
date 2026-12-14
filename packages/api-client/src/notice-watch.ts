export type NoticeWatch = (cursor:string, signal:AbortSignal) => Promise<'wake'|'unavailable'>;

const ready='data: ready\n\n';
const wake='data: wake\n\n';

/** A single, optional subscription for a currently mounted view. The caller
 * must recheck the protected notice endpoint on any outcome. This code never
 * interprets a transport signal as an order, an acknowledgement or a grant. */
export function createNoticeWatch(audience:'guest'|'staff'):NoticeWatch {
  return async (cursor, signal)=>{
    if(signal.aborted || (audience!=='guest' && audience!=='staff') || typeof cursor!=='string' ||
        cursor.length!==36 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(cursor)) return 'unavailable';
    const attempt=new AbortController();
    const cancel=()=>attempt.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,27_000);
    try {
      const response=await fetch('/api/v1/'+audience+'/watch',{
        method:'POST',mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json',Accept:'text/event-stream'},
        body:JSON.stringify({cursor}),signal:attempt.signal
      });
      if(!response.body) return 'unavailable';
      const reader=response.body.getReader();
      try {
        if(response.status!==200 || response.redirected ||
            !/^text\/event-stream(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get('content-type')??'')) {
          return 'unavailable';
        }
        // The only valid stream is an optional ready frame followed by one
        // wake. Bound bytes even when the client receives fragmented chunks.
        let text='',count=0;
        const decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
        while(!attempt.signal.aborted) {
          const part=await reader.read();
          if(part.done || attempt.signal.aborted) return 'unavailable';
          count+=part.value.byteLength;
          if(count>ready.length+wake.length) return 'unavailable';
          text+=decode.decode(part.value,{stream:true});
          if(text===wake || text===ready+wake) return count===text.length?'wake':'unavailable';
          if(!wake.startsWith(text) && !(ready+wake).startsWith(text)) return 'unavailable';
        }
        return 'unavailable';
      } finally {
        void reader.cancel().catch(()=>{});
        reader.releaseLock();
      }
    } catch {
      return 'unavailable';
    } finally {
      cancel();
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
    }
  };
}
