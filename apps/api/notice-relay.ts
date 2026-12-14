import type { ServerResponse } from 'node:http';
import type { NoticeReadV1 } from '../../packages/contracts/src/notifications.ts';

type Property = Readonly<{organizationId:string;propertyId:string}>;
type Check = () => Promise<NoticeReadV1>;
export type WakeSource = {
  bucket:(cursor:string)=>string;
  project:()=>Promise<{kind:'processed'|'idle'|'unknown'|'unavailable'}>;
  changed:(keys:readonly string[])=>Promise<{kind:'ready';changed:string[]}|{kind:'unavailable'}>;
};
export type NoticeRelay = ReturnType<typeof startNoticeRelay>;

type Watch = {
  response:ServerResponse;
  check:Check;
  key?:string;
  expires:ReturnType<typeof setTimeout>;
  open:boolean;
  busy:boolean;
};
const limit=256, batch=16, parallel=4;
const ready='data: ready\n\n',wake='data: wake\n\n';

/** One explicitly started consumer for one property. There is no running
 * service on module import, no client-provided scope and no listener per tab.
 * Empty/error responses are a cue to revalidate, never a negative receipt. */
export function startNoticeRelay(property:Property,source:WakeSource,
  onFault:(kind:'retry'|'paused')=>void) {
  const scope={organizationId:property.organizationId,propertyId:property.propertyId};
  const pending=new Set<Watch>();
  const enrolling=new Set<Promise<void>>();
  let stopped=false, failures=0, lastCleanup=Date.now();
  let active:Promise<void>|undefined, timer:ReturnType<typeof setTimeout>|undefined;

  function finish(w:Watch,status=200,signal=false){
    if(!pending.delete(w))return;
    clearTimeout(w.expires);
    const r=w.response;
    if(r.destroyed || r.writableEnded)return;
    if(!r.headersSent){
      if(signal)r.setHeader('Content-Type','text/event-stream; charset=utf-8');
      r.writeHead(status);
    }
    r.end(signal?wake:'');
  }

  function authorized(w:Watch,read:NoticeReadV1){
    if(!pending.has(w))return false;
    if(read.kind==='current')return true;
    if(read.kind==='snapshot'||read.kind==='invalidate')finish(w,200,true);
    else finish(w,read.kind==='unavailable'?503:403);
    return false;
  }

  async function subscribe(response:ServerResponse,cursor:string,check:Check) {
    if(response.destroyed||response.writableEnded)return;
    if(stopped||pending.size>=limit||enrolling.size>=limit){response.writeHead(503);response.end();return}
    const registration=enroll(response,cursor,async()=>{
      const read=await check();
      return read.kind==='current' && read.cursor!==cursor?{kind:'unavailable'}:read;
    });
    enrolling.add(registration);
    try{await registration}finally{enrolling.delete(registration)}
  }

  async function enroll(response:ServerResponse,cursor:string,check:Check) {
    const w:Watch={response,check,open:false,busy:false,
      expires:setTimeout(()=>finish(w,503),25_000)};
    pending.add(w);
    response.once('close',()=>finish(w,503));
    response.once('error',()=>finish(w,503));
    try{
      // A cursor is advisory. Do not admit it to a bucket until its binding
      // and the current session have been checked under the role's locks.
      if(!authorized(w,await check()))return;
      w.key=source.bucket(cursor);
      // Cover a commit between the first authorized read and registration.
      // A later change remains visible to subsequent non-consuming polls.
      if(!authorized(w,await check()))return;
      response.setHeader('Content-Type','text/event-stream; charset=utf-8');
      response.setHeader('X-Accel-Buffering','no');
      response.writeHead(200);
      if(!response.write(ready))return finish(w);
      w.open=true;
    }catch{finish(w,503)}
  }

  async function recheck(w:Watch) {
    if(!pending.has(w)||!w.open||w.busy)return;
    w.busy=true;
    try{authorized(w,await w.check())}catch{finish(w,503)}finally{w.busy=false}
  }

  function schedule(delay:number){
    if(stopped)return;
    if(timer)clearTimeout(timer);
    timer=setTimeout(()=>{void drain()},delay);
    timer.unref();
  }

  function shutdown(){
    if(timer)clearTimeout(timer);
    stopped=true;
    for(const w of pending)finish(w,503);
  }

  async function tick(){
    try{
      let count=0;
      while(!stopped && count<batch){
        const result=await source.project();
        if(result.kind==='idle')break;
        if(result.kind!=='processed')throw Error('projection unresolved');
        count++;
      }
      if(stopped)return;
      const candidates=[...pending].filter(w=>w.open && w.key);
      const keys=[...new Set(candidates.map(w=>w.key!))];
      if(keys.length || Date.now()-lastCleanup>=60_000){
        const result=await source.changed(keys);
        if(result.kind!=='ready')throw Error('notice index unavailable');
        lastCleanup=Date.now();
        const hits=new Set(result.changed);
        const queue=candidates.filter(w=>hits.has(w.key!));
        // Never send a hint based on topic membership alone. Verify each
        // connection again; keep identity data out of the stream entirely.
        for(let i=0;!stopped && i<queue.length;i+=parallel)
          await Promise.all(queue.slice(i,i+parallel).map(recheck));
      }
      failures=0;
      schedule(count===batch?25:pending.size?500:1500);
    }catch{
      if(stopped)return;
      failures++;
      if(failures>=4)shutdown();
      else schedule(500*2**(failures-1));
      // Alert only the trusted process owner. No raw errors, queries or keys.
      try{onFault(stopped?'paused':'retry')}catch{shutdown()}
    }
  }

  function drain(){
    if(stopped)return Promise.resolve();
    if(!active){
      if(timer)clearTimeout(timer);
      active=tick().finally(()=>{active=undefined});
    }
    return active;
  }

  function nudge(){
    if(!stopped && !active && !failures)schedule(0);
  }

  schedule(0);
  return {
    matches:(value:Property)=>value.organizationId===scope.organizationId && value.propertyId===scope.propertyId,
    subscribe, drain, nudge,
    // Drain protected reads even for a client that detached mid-check.
    close:async()=>{shutdown();await Promise.all([active,...enrolling])}
  };
}
