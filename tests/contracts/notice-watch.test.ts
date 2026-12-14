import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createNoticeWatch } from '../../packages/api-client/src/notice-watch.ts';

const cursor=randomUUID();
const ready='data: ready\n\n';
const wake='data: wake\n\n';
function stream(parts:string[]) {
  const bytes=parts.map(p=>new TextEncoder().encode(p));
  return new Response(new ReadableStream<Uint8Array>({
    pull(controller){
      const data=bytes.shift();
      if(data)controller.enqueue(data);
      else controller.close();
    }
  }),{headers:{'content-type':'text/event-stream; charset=utf-8'}});
}

test('guest and staff subscribe only on their own origin; the applied cursor is never a URL or business command',async t=>{
  const requests:{url:string;body:unknown}[]=[];
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    assert.equal(init.method,'POST');
    assert.equal(init.mode,'same-origin');
    assert.equal(init.credentials,'same-origin');
    assert.equal(init.cache,'no-store');
    assert.equal(init.redirect,'error');
    assert.equal(init.referrerPolicy,'no-referrer');
    const headers=new Headers(init.headers);
    assert.equal(headers.get('content-type'),'application/json');
    assert.equal(headers.get('accept'),'text/event-stream');
    assert.equal(headers.get('last-event-id'),null);
    requests.push({url,body:JSON.parse(String(init.body))});
    return stream(requests.length===1?[...ready,...wake]:[wake]);
  });
  for(const audience of ['guest','staff'] as const) {
    const watch=createNoticeWatch(audience);
    assert.equal(await watch(cursor,new AbortController().signal),'wake');
  }
  assert.deepEqual(requests,['guest','staff'].map(role=>({url:'/api/v1/'+role+'/watch',body:{cursor}})));
});

test('an empty or partial stream, refusal, wrong type, or extra payload never grants access or retries a command',async t=>{
  const replies=[
    new Response(null,{status:403}),new Response(wake),
    stream([ready]),stream(['data: wa']),stream([ready+ready+wake]),
    stream(['data: wake now\n\n']),stream(['data: '+'a'.repeat(256)+'\n\n']),
    stream(['id: value\n'+wake])
  ];
  const count=replies.length;
  const fake=t.mock.method(globalThis,'fetch',async()=>replies.shift());
  const watch=createNoticeWatch('guest');
  for(let i=0;i<count;i++) assert.equal(await watch(cursor,new AbortController().signal),'unavailable');
  assert.equal(fake.mock.callCount(),count);
});

test('cancellation drops a pending stream and pre-cancelled or malformed input never connects',async t=>{
  const controller=new AbortController();
  let closed=0;
  const fake=t.mock.method(globalThis,'fetch',async()=>{
    controller.abort();
    return new Response(new ReadableStream<Uint8Array>({
      start(s){s.enqueue(new TextEncoder().encode(wake));},
      cancel(){closed++;}
    }),{headers:{'content-type':'text/event-stream'}});
  });
  const watch=createNoticeWatch('staff');
  assert.equal(await watch('',controller.signal),'unavailable');
  assert.equal(await watch(cursor,controller.signal),'unavailable');
  assert.equal(await watch(cursor,controller.signal),'unavailable');
  assert.equal(fake.mock.callCount(),1);
  assert.equal(closed,1);
});
