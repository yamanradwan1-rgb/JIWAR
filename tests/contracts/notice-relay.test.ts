import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { ServerResponse } from 'node:http';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { NoticeReadV1 } from '../../packages/contracts/src/notifications.ts';
import { startNoticeRelay, type WakeSource } from '../../apps/api/notice-relay.ts';

const property={organizationId:'o',propertyId:'p'};
function lab(){
  const pending=new Set<string>(),faults:string[]=[];
  const source:WakeSource={
    bucket:cursor=>'bucket-'+cursor,
    project:async()=>({kind:'idle'}),
    changed:async inputs=>({kind:'ready',changed:inputs.filter(x=>pending.has(x))})
  };
  const watch=()=>startNoticeRelay(property,source,kind=>faults.push(kind));
  return {pending,faults,source,watch};
}
class Response extends EventEmitter {
  headersSent=false;
  destroyed=false;
  writableEnded=false;
  data='';
  type='';
  code=0;
  setHeader(name:string,value:string){if(name==='Content-Type')this.type=value;}
  writeHead(code:number){this.code=code;this.headersSent=true;}
  write(value:string){this.data+=value;return true;}
  end(value=''){this.data+=value;this.writableEnded=true;this.emit('close');}
  socket(){return this as unknown as ServerResponse;}
}
const ready='data: ready\n\n',wake='data: wake\n\n';
const current=(cursor:string)=>async():Promise<NoticeReadV1>=>({kind:'current',cursor});

test('relay authenticates before streaming; stale cursor during enrollment cannot lose its wake',async()=>{
  const {watch}=lab(),hub=watch(),cursor=randomUUID();
  try{
    const refused=new Response();
    await hub.subscribe(refused.socket(),cursor,async()=>({kind:'denied'}));
    assert.equal(refused.code,403);
    assert.equal(refused.data,'');
    const stale=new Response();
    let reads=0;
    await hub.subscribe(stale.socket(),cursor,async()=>++reads===1?
      {kind:'current',cursor}:{kind:'invalidate',cursor:randomUUID()});
    assert.equal(reads,2);
    assert.equal(stale.data,wake);
    assert.ok(stale.writableEnded);
  }finally{await hub.close()}
});

test('one batched probe, independent authorizations, no signal for an unrelated or withdrawn audience',async()=>{
  const {watch,source,pending}=lab(),hub=watch();
  const x=randomUUID(),y=randomUUID();
  const a=new Response(),b=new Response(),c=new Response();
  let allowed=true,seen=0;
  const check=async():Promise<NoticeReadV1>=>allowed?{kind:'current',cursor:x}:{kind:'invalidate',cursor:randomUUID()};
  try{
    await hub.subscribe(a.socket(),x,check);
    await hub.subscribe(b.socket(),x,async()=>allowed?check():{kind:'signed_out'});
    await hub.subscribe(c.socket(),y,current(y));
    assert.equal(a.data,ready);
    assert.match(a.type,/text\/event-stream/);
    allowed=false;
    pending.add(source.bucket(x));
    const original=source.changed;
    source.changed=async values=>{seen++;assert.deepEqual([...values].sort(),[source.bucket(x),source.bucket(y)].sort());return original(values)};
    await hub.drain();
    assert.equal(seen,1);
    assert.equal(a.data,ready+wake);
    assert.equal(b.data,ready);
    assert.equal(c.data,ready);
    assert.ok(a.writableEnded && b.writableEnded && !c.writableEnded);
    c.destroyed=true;c.emit('close');await hub.drain();
    assert.equal(seen,1);
  }finally{await hub.close()}
});

test('one bounded consumer, no synthetic receipt on an uncertain projection and no unbounded retry',async()=>{
  const {watch,source,faults}=lab();
  let calls=0;
  source.project=async()=>{calls++;await setImmediate();return {kind:'unknown'}};
  const hub=watch();
  try{
    await Promise.all(Array.from({length:50},()=>hub.drain()));
    assert.equal(calls,1);
    await hub.drain();await hub.drain();await hub.drain();await hub.drain();
    assert.equal(calls,4);
    assert.equal(faults.at(-1),'paused');
    const r=new Response(),c=randomUUID();
    await hub.subscribe(r.socket(),c,current(c));
    assert.equal(r.code,503);
    assert.equal(r.data,'');
  }finally{await hub.close()}
});

test('a departed browser releases its slot even before authorization completes',async()=>{
  const {watch}=lab(),hub=watch(),r=new Response(),cursor=randomUUID();
  try{
    let release!:(v:NoticeReadV1)=>void;
    const pending=new Promise<NoticeReadV1>(resolve=>{release=resolve});
    const join=hub.subscribe(r.socket(),cursor,()=>pending);
    r.destroyed=true;r.emit('close');release({kind:'current',cursor});
    await join;assert.equal(r.data,'');
    await hub.close();await hub.drain();
    const after=new Response();
    await hub.subscribe(after.socket(),cursor,current(cursor));
    assert.equal(after.code,503);
  }finally{await hub.close()}
});

test('a mismatched current read cannot attach a different cursor; stalled readers are released immediately',async()=>{
  const {watch,source}=lab(),hub=watch(),c=randomUUID();
  const rejected=new Response(),slow=new Response(),healthy=new Response();
  try{
    await hub.subscribe(rejected.socket(),c,current(randomUUID()));
    assert.equal(rejected.code,503);
    assert.equal(rejected.data,'');
    slow.write=()=>false;
    await hub.subscribe(slow.socket(),c,current(c));
    assert.ok(slow.writableEnded);
    await hub.subscribe(healthy.socket(),c,current(c));
    let probes=0;
    source.changed=async keys=>{probes++;assert.deepEqual(keys,[source.bucket(c)]);return {kind:'ready',changed:[]}};
    await hub.drain();
    assert.equal(probes,1);
    assert.equal(healthy.data,ready);
    assert.ok(!healthy.writableEnded);
  }finally{await hub.close()}
});

test('bounded open slots, one fixed wake and no registration after shutdown',async()=>{
  const {watch,source,pending}=lab(),hub=watch(),c=randomUUID();
  let reads=0,refresh=false,inflight=0,peak=0;
  const protect=async():Promise<NoticeReadV1>=>{
    reads++;
    if(!refresh)return {kind:'current',cursor:c};
    peak=Math.max(peak,++inflight);
    await setImmediate();
    inflight--;
    return {kind:'invalidate',cursor:randomUUID()};
  };
  const views=Array.from({length:256},()=>new Response());
  try{
    await Promise.all(views.map(r=>hub.subscribe(r.socket(),c,protect)));
    const extra=new Response();
    await hub.subscribe(extra.socket(),c,protect);
    assert.equal(extra.code,503);
    assert.equal(reads,512);
    views[0]!.destroyed=true;views[0]!.emit('close');
    const next=new Response();
    await hub.subscribe(next.socket(),c,protect);
    assert.equal(next.data,ready);
    refresh=true;
    pending.add(source.bucket(c));
    await hub.drain();
    assert.equal(peak,4);
    assert.equal(reads,770);
    assert.ok(views.slice(1).every(r=>r.writableEnded&&r.data===ready+wake));
    assert.equal(next.data,ready+wake);
  }finally{await hub.close()}
});

test('draining stops admission and waits for outstanding enrollment checks, including detached readers',async()=>{
  const {watch}=lab(),hub=watch(),r=new Response(),cursor=randomUUID();
  let release!:(v:NoticeReadV1)=>void;
  const stalled=new Promise<NoticeReadV1>(resolve=>{release=resolve});
  const join=hub.subscribe(r.socket(),cursor,()=>stalled);
  r.destroyed=true;
  r.emit('close');
  let drained=false;
  const done=hub.close().then(()=>{drained=true});
  try{
    await setImmediate();
    assert.equal(drained,false);
    const refused=new Response();
    await hub.subscribe(refused.socket(),cursor,current(cursor));
    assert.equal(refused.code,503);
  }finally{
    release({kind:'current',cursor});await Promise.all([join,done]);
  }
  assert.equal(drained,true);
  assert.equal(r.data,'');
});
