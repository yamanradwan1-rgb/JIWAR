import jsQR from 'jsqr';
import type { RoomCardViewV1 } from '../../packages/contracts/src/room-card.ts';
import { randomUUID } from 'node:crypto';
import type { ReceptionViewV1 } from '../../packages/contracts/src/stays.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, request } from 'node:https';
import { once } from 'node:events';
import { type Pool } from 'pg';
import { createOfficeApi } from '../../apps/api/office.ts';
import { staff, certificate } from './office-lab.ts';
import { withDatabase } from './database.ts';

const host='127.0.0.1';
const scope={organizationId:'sea',propertyId:'resort'};
const profile={
  title:{en:'Office',ar:'المكتب'},help:{en:'Help',ar:'مساعدة'},
  policy:{en:'Ask the team',ar:'تواصل مع الفريق'},currency:'JOD',defaultLocale:'ar',
  opens:0,closes:1440,color:'#112244',extension:'0'
};
const inspect={action:'inspect'};
const read={kind:'read'};
const publish={kind:'publish',expectedRevision:0,profile};

type Reply={status:number;view:unknown;cleared:boolean};
type Options={method?:string;headers?:Record<string,string>;raw?:string};
type Post=(route:string,body:unknown,cookie?:string,options?:Options)=>Promise<Reply>;
async function loopback(runtime:Pool,body:(post:Post,origin:string)=>Promise<void>) {
  const tls=await certificate();
  const server=createServer(tls);
  server.listen(0,host);
  await once(server,'listening');
  const addr=server.address();
  assert.ok(addr&&typeof addr!=='string');
  const origin='https://'+host+':'+addr.port;
  const api=createOfficeApi({origin,property:scope,runtime});
  server.on('request',api);
  const post:Post=async(route,value,cookie='',options={})=>{
    const req=request(origin+'/api/v1/staff/'+route,{
      ca:tls.cert,method:options.method??'POST',agent:false,
      headers:{origin,'content-type':'application/json; charset=utf-8',cookie,...options.headers}
    });
    req.end(options.raw??JSON.stringify(value));
    const [response]=await once(req,'response') as [import('node:http').IncomingMessage];
    let raw='';
    for await(const chunk of response) raw+=String(chunk);
    assert.match(response.headers['cache-control']??'',/no-store/);
    assert.equal(response.headers['access-control-allow-origin'],undefined);
    const cleared=response.headers['set-cookie']?.[0]?.includes('Max-Age=0')??false;
    return {status:response.statusCode!,view:raw?JSON.parse(raw):null,cleared};
  };
  try {await body(post,origin);}
  finally {await new Promise<void>(resolve=>server.close(()=>resolve()));}
}

test('office uses the TLS origin and the server property, then checks the actual grant on each action',async()=>{
  await withDatabase(async({admin,issuer,runtime})=>{
    await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('city');
      INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman'),('city','resort','UTC')`);
    const manager=await staff(admin,issuer);
    const other=await staff(admin,issuer,true,'city');
    const basic=await staff(admin,issuer,false);
    await loopback(runtime,async post=>{
      assert.deepEqual((await post('session',inspect)).view,{kind:'signed_out',version:1});
      assert.deepEqual((await post('session',inspect,basic.cookie)).view,{kind:'step_up',version:1});
      assert.deepEqual((await post('property',publish,basic.cookie)).view,{kind:'step_up'});
      assert.deepEqual((await post('property',publish,other.cookie)).view,{kind:'denied'});
      assert.deepEqual((await post('session',inspect,manager.cookie)).view,
        {version:1,kind:'active',audience:'staff',expiresAt:manager.expiresAt});
      const send=async(body:unknown)=>(await post('property',body,manager.cookie)).view;
      assert.deepEqual(await send(read),{kind:'empty'});
      assert.deepEqual(await send({...publish,propertyId:'resort'}),{kind:'invalid'});
      assert.deepEqual(await send({...read,organizationId:'city'}),{kind:'invalid'});
      // An ignored network response followed by a deliberate reread must not apply the edit twice.
      await send(publish);
      assert.deepEqual(await send(read),{kind:'configured',revision:1,effectiveRevision:null,profile});
      assert.deepEqual(await send(publish),{kind:'conflict',revision:1});
      assert.deepEqual(await send({...publish,expectedRevision:1,profile:{...profile,extension:'2'}}),
        {kind:'published',revision:2});
      assert.deepEqual(await send({kind:'restore',expectedRevision:2,fromRevision:1}),{kind:'published',revision:3});
      assert.deepEqual(await send(read),{kind:'configured',revision:3,effectiveRevision:null,profile});
      await admin.query('UPDATE jiwar.staff_grants SET active=false WHERE subject_id=$1',[manager.id]);
      assert.deepEqual(await send(read),{kind:'denied'});
      assert.deepEqual(await send(publish),{kind:'denied'});
      assert.deepEqual(await post('session',{action:'sign_out'},manager.cookie),
        {status:200,view:{version:1,kind:'signed_out'},cleared:true});
      assert.deepEqual(await send(read),{kind:'signed_out'});
      assert.deepEqual((await post('session',inspect,manager.cookie)).view,{version:1,kind:'signed_out'});
      assert.equal((await admin.query('SELECT * FROM jiwar.property_revisions')).rowCount,3);
    });
  });
});

test('office rejects incompatible method, origin and media type; invalid requests have no effects',async()=>{
  await withDatabase(async({admin,runtime})=>{
    await loopback(runtime,async post=>{
      const responses=await Promise.all([
        post('unknown',{}),post('property?draft=1',publish),post('property',publish,'',{method:'PUT'}),
        post('property',publish,'',{headers:{origin:'https://example.invalid'}}),
        post('property',publish,'',{headers:{'content-type':'text/plain'}}),
        post('property',publish,'',{raw:'{'}),post('property',publish,'',{raw:' '.repeat(17000)}),
        post('session',{action:'inspect',actor:'unknown'})
      ]);
      assert.deepEqual(responses.map(r=>r.status),[404,404,405,403,415,400,413,400]);
      for(const reply of responses) assert.equal(reply.view,null);
      assert.equal((await admin.query('SELECT * FROM jiwar.property_revisions')).rowCount,0);
    });
  });
});

test('reception needs its own live grant, reconciles repeats, and returns a location without a personal proof',async()=>{
  await withDatabase(async({admin,issuer,runtime})=>{
    await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea');
      INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman')`);
    const clerk=await staff(admin,issuer);
    const register={kind:'register',label:'106',operationId:randomUUID()};
    await loopback(runtime,async post=>{
      const send=async(body:unknown)=>(await post('reception',body,clerk.cookie)).view;
      assert.deepEqual((await post('reception',register)).view,{kind:'signed_out'});
      assert.deepEqual(await send(register),{kind:'denied'});
      await admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
        VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true)`,[clerk.id]);
      assert.deepEqual(await send({...register,propertyId:'other'}),{kind:'invalid'});
      assert.deepEqual(await send(register),{kind:'changed',revision:1});
      assert.deepEqual(await send(register),{kind:'replayed',revision:1});
      const result=await send({kind:'read',label:'106'}) as ReceptionViewV1;
      assert.ok(result.kind==='room');
      assert.deepEqual(Object.keys(result.room).sort(),['label','locator','revision','roomId','stay']);
      assert.equal(result.room.stay,null);
      assert.notEqual(result.room.roomId,result.room.locator);
      await admin.query("UPDATE jiwar.staff_grants SET active=false WHERE department_id='reception'");
      assert.deepEqual(await send(register),{kind:'denied'});
      assert.deepEqual(await send({kind:'read',label:'106'}),{kind:'denied'});
      assert.equal((await admin.query('SELECT * FROM jiwar.reception_events')).rowCount,1);
    });
  });
});

test('room card encodes only an authorized current public locator, never proof, and rotation blocks reprinting an obsolete code',async()=>{
  await withDatabase(async({admin,issuer,runtime})=>{
    await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea');
      INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman')`);
    const clerk=await staff(admin,issuer), office=await staff(admin,issuer);
    await admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
      VALUES ('sea','resort','reception',$1,1,true,0,9999999999999,0,9999999999999,true)`,[clerk.id]);
    await loopback(runtime,async (post,origin)=>{
      const send=async(body:unknown)=>(await post('reception',body,clerk.cookie)).view;
      assert.deepEqual(await send({kind:'register',label:'D-7',operationId:randomUUID()}),{kind:'changed',revision:1});
      let prior='';
      for(let revision=1;revision<=2;revision++) {
        const result=await send({kind:'read',label:'D-7'}) as ReceptionViewV1;
        assert.ok(result.kind==='room');
        const {label,roomId,locator}=result.room;
        const body={label,revision,locator};
        assert.deepEqual((await post('room-code',body,office.cookie)).view,{kind:'denied'});
        assert.deepEqual((await post('room-code',{...body,identity:'not used'},clerk.cookie)).view,{kind:'invalid'});
        const response=await post('room-code',body,clerk.cookie);
        assert.equal(response.status,200);
        const card=response.view as RoomCardViewV1;
        assert.ok(card.kind==='card');
        assert.deepEqual(Object.keys(card).sort(),['href','kind','rows']);
        assert.equal(card.href,origin+'/guest/room/'+locator);
        assert.notEqual(card.href,prior);
        prior=card.href;
        const size=card.rows.length;
        assert.ok(size>=29 && size<=185);
        const scale=6,width=size*scale;
        const rgba=new Uint8ClampedArray(width*width*4).fill(255);
        for(const [y,row] of card.rows.entries()){
          assert.ok(/^[01]+$/.test(row) && row.length===size && row.startsWith('0000') && row.endsWith('0000'));
          if(y<4||y>=size-4) assert.equal(row.includes('1'),false);
          for(let x=0;x<size;x++) if(row[x]==='1') {
            for(let i=0;i<scale;i++)for(let j=0;j<scale;j++){
              const index=((y*scale+i)*width+x*scale+j)*4;
              rgba.fill(0,index,index+3);
            }
          }
        }
        assert.equal(jsQR(rgba,width,width)?.data,card.href);
        if(revision===1){
          assert.deepEqual(await send({kind:'rotate',roomId,expectedRevision:1,operationId:randomUUID()}),
            {kind:'changed',revision:2});
          assert.deepEqual((await post('room-code',body,clerk.cookie)).view,{kind:'conflict'});
        }
      }
      assert.equal((await admin.query('SELECT * FROM jiwar.reception_events')).rowCount,2);
    });
  });
});
