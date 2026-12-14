import { test } from 'node:test';
import { once } from 'node:events';
import { createServer,request } from 'node:https';
import { Buffer } from 'node:buffer';
import type { IncomingMessage } from 'node:http';
import assert from 'node:assert/strict';
import { createOfficeApi } from '../../apps/api/office.ts';
import { menuHotel,kitchen,line,list,detail, type MenuLab } from './menu-lab.ts';
import { certificate } from './office-lab.ts';
import { withDatabase } from './database.ts';

type Post = (path:string,cookie:string,data:unknown,opts?: {
  expected?:number;condition?:string;size?:number;chunks?:boolean;sender?:string;
})=>Promise<Record<string,unknown>>;

async function routes(p:MenuLab,body:(post:Post,activate:()=>void,h:Awaited<ReturnType<typeof menuHotel>>)=>Promise<void>) {
  const h=await menuHotel(p);
  const tls=await certificate();
  const server=createServer(tls);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const address=server.address();
    assert.ok(address && typeof address==='object');
    const origin='https://127.0.0.1:'+address.port;
    const scope={origin,property:h.property,runtime:p.runtime};
    const off=createOfficeApi(scope);
    const on=createOfficeApi({...scope,dining:'lab-v1'});
    let active=off;
    server.on('request',(req,res)=>void active(req,res));
    const post:Post=async(path,cookie,data,{expected=200,condition,size,chunks=false,sender=origin}={})=>{
      const json=Buffer.from(JSON.stringify(data));
      const bytes=size===undefined?json:Buffer.concat([json,Buffer.alloc(size-json.length,32)]);
      const req=request(origin+'/api/v1/'+path,{method:'POST',agent:false,ca:tls.cert,headers:{
        cookie,origin:sender,'content-type':'application/json; charset=utf-8',
        ...(condition?{'If-Match':condition}:{}),...(chunks?{}:{'content-length':bytes.length})
      }});
      const reply=once(req,'response');
      if(chunks){
        req.write(bytes.subarray(0,-1));
        req.end(bytes.subarray(-1));
      } else req.end(bytes);
      const [res]=await reply as [IncomingMessage];
      const blocks:Buffer[]=[];
      for await(const block of res) blocks.push(block);
      const response=Buffer.concat(blocks);
      assert.equal(res.statusCode,expected);
      assert.equal(res.headers['cache-control'],'private, no-store');
      assert.equal(res.headers['set-cookie'],undefined);
      if(expected!==200) {
        assert.equal(response.length,0);
        return {};
      }
      return JSON.parse(response.toString('utf8')) as Record<string,unknown>;
    };
    await body(post,()=>{active=on;},h);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
}

const guest='guest/menus',staff='staff/menus',publish=staff+'/publish',select=guest+'/select';
const command={kind:'publish',menu:kitchen(),expectedRevision:0};
const current=(value:Record<string,unknown>)=>{
  assert.ok(typeof value.editorContext==='string' && /^[a-f0-9]{64}$/.test(value.editorContext));
  return '"'+value.editorContext+'"';
};

test('the dining host is explicitly selected; tenant, staff, guest and publication condition stay separate',async()=>{
  await withDatabase(p=>routes(p,async(post,enable,h)=>{
    const visitor='__Host-jiwar-guest='+h.guest;
    const editor=h.editor.cookie;
    const both=editor+'; '+visitor;
    for(const path of [guest,staff,publish,select]) await post(path,both,list,{expected:404});
    enable();
    await post(guest,both,list,{sender:'https://unrelated.invalid',expected:403});
    assert.deepEqual(await post(guest,editor,list),{kind:'signed_out'});
    assert.deepEqual(await post(staff,visitor,list),{kind:'signed_out'});
    assert.deepEqual(await post(staff,h.dispatcher.cookie,list),{kind:'denied'});
    assert.deepEqual(await post(staff,editor,{...list,property:'other'}),{kind:'invalid'});
    const initial=await post(staff,both,list);
    const condition=current(initial);
    assert.deepEqual(initial.venues,[]);
    assert.deepEqual(await post(publish,editor,command),{kind:'invalid'});
    assert.deepEqual(await post(publish,editor,command,{condition:'*'}),{kind:'invalid'});
    assert.deepEqual(await post(publish,editor,command,{condition:'"'+'a'.repeat(64)+'"'}),{kind:'changed_context'});
    assert.deepEqual(await post(publish,visitor,command,{condition}),{kind:'signed_out'});
    assert.deepEqual(await post(publish,h.dispatcher.cookie,command,{condition}),{kind:'denied'});
    assert.deepEqual(await post(publish,both,command,{condition}),{kind:'published',revision:1});
    const currentMenu=await post(staff,editor,detail);
    assert.equal(currentMenu.kind,'edition');
    assert.deepEqual(currentMenu.menu,kitchen());
    const publicMenu=await post(guest,both,detail);
    assert.equal(publicMenu.kind,'menu');
    assert.ok(!Object.hasOwn(publicMenu,'editorContext') && typeof publicMenu.reviewRevision==='string');
    const selection=line(publicMenu.reviewRevision);
    assert.deepEqual(await post(select,both,selection),{kind:'available',selection});
    const update={...command,menu:kitchen(4200),expectedRevision:1};
    assert.deepEqual(await post(publish,editor,update,{condition}),{kind:'published',revision:2});
    assert.deepEqual(await post(select,visitor,selection),{kind:'review_required'});
    assert.deepEqual(await post(publish,editor,update,{condition}),{kind:'conflict',revision:2});
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.service_requests')).rows[0].count,'0');
  }));
});

test('only the complete edition and selection admit larger raw UTF-8 bodies, including chunked requests',async()=>{
  await withDatabase(p=>routes(p,async(post,enable,h)=>{
    enable();
    const visitor='__Host-jiwar-guest='+h.guest,editor=h.editor.cookie;
    const condition=current(await post(staff,editor,list));
    const paths=[guest,staff,'guest/activity','staff/queue','staff/property'];
    for(const chunks of [false,true]) {
      for(const path of paths) await post(path,path.startsWith('guest')?visitor:editor,list,{size:16385,chunks,expected:413});
      assert.equal((await post(guest,visitor,list,{size:16384,chunks})).kind,'venues');
      assert.equal((await post(staff,editor,list,{size:16384,chunks})).kind,'venues');
      await post(publish,editor,command,{size:131073,condition,chunks,expected:413});
      await post(select,visitor,line('a'.repeat(64)),{size:32769,chunks,expected:413});
    }
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'0');
    let revision=0;
    for(const chunks of [false,true]) {
      for(const size of [131071,131072]) {
        const data={...command,expectedRevision:revision};
        assert.deepEqual(await post(publish,editor,data,{condition,size,chunks}),{kind:'published',revision:++revision});
        const offered=await post(guest,visitor,detail);
        assert.ok(typeof offered.reviewRevision==='string');
        const selection=line(offered.reviewRevision);
        for(const length of [32767,32768]) {
          assert.deepEqual(await post(select,visitor,selection,{size:length,chunks}),{kind:'available',selection});
        }
      }
    }
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'4');
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.service_requests')).rows[0].count,'0');
  }));
});
