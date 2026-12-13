import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { createServer, request } from 'node:https';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { type Pool } from 'pg';
import { createOfficeApi, staffCookie } from '../../apps/api/office.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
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

async function staff(admin:Pool,issuer:Pool,mfa=true,org='sea') {
  const id=randomUUID();
  await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')",[id]);
  const binding=createHash('sha256').update(JSON.stringify(['local-test',id])).digest();
  await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)',[binding,id]);
  await admin.query(`INSERT INTO jiwar.staff_grants (
    org_id,property_id,department_id,subject_id,revision,active,
    valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_property
  ) VALUES ($1,'resort','office',$2,1,true,0,9999999999999,0,9999999999999,true)`,[org,id]);
  const session=await establishStaffSession(issuer,async()=>({
    issuer:'local-test',subject:id,verificationId:randomUUID(),audience:'staff',
    assurance:mfa?'mfa':'single',verifiedAt:Date.now()-500,expiresAt:Date.now()+3600000
  }));
  assert.ok(session.kind==='issued');
  const cookie=staffCookie(session.handle);
  assert.ok(cookie.endsWith('; Path=/; Secure; HttpOnly; SameSite=Strict'));
  return {cookie:cookie.split(';')[0]!,expiresAt:session.expiresAt,id};
}

async function certificate() {
  const root=await mkdtemp(join(tmpdir(),'jiwar-office-'));
  const key=join(root,'key');
  const cert=join(root,'cert');
  try {
    await promisify(execFile)('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
      '-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:'+host,'-keyout',key,'-out',cert]);
    return {key:await readFile(key),cert:await readFile(cert)};
  } finally {await rm(root,{recursive:true});}
}

type Reply={status:number;view:unknown;cleared:boolean};
type Options={method?:string;headers?:Record<string,string>;raw?:string};
type Post=(route:string,body:unknown,cookie?:string,options?:Options)=>Promise<Reply>;
async function loopback(runtime:Pool,body:(post:Post)=>Promise<void>) {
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
  try {await body(post);}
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
