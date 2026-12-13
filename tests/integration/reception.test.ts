import test from 'node:test';
import assert from 'node:assert/strict';
import { withDatabase } from './database.ts';
import { lockStay } from '../../modules/stays/index.ts';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { reception } from '../../modules/stays/index.ts';
import type { RoomV1 } from '../../packages/contracts/src/stays.ts';

test('007 locks a live stay against a scoped room, not a public room locator alone', async()=>{
  await withDatabase(async({admin,runtime})=>{
    const scope={organizationId:'one',propertyId:'east'};
    const staff=randomUUID(),room=randomUUID(),stay=randomUUID();
    await admin.query(`
      INSERT INTO jiwar.organizations VALUES ('one');
      INSERT INTO jiwar.properties VALUES ('one','east','Asia/Amman');`);
    await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')",[staff]);
    await admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
          valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
          VALUES ('one','east','reception',$1,1,true,0,9999999999999,0,9999999999999,true)`, [staff]);
    await admin.query("INSERT INTO jiwar.rooms(org_id,property_id,room_id,label) VALUES ('one','east',$1,'107')",[room]);
    await admin.query(`INSERT INTO jiwar.stays(org_id,property_id,stay_id,room_id,state,starts_at_ms,ends_at_ms)
        VALUES ('one','east',$1,$2,'active',1,1000)`,[stay,room]);
    const c=await runtime.connect();
    try {
      await c.query('BEGIN');
      assert.equal(await lockStay(c,scope,stay),null);
      await c.query(`SELECT set_config('jiwar.org_id','one',true),set_config('jiwar.property_id','east',true),
        set_config('jiwar.department_id','reception',true),set_config('jiwar.subject_id',$1,true),
        set_config('jiwar.stay_id','',true)`,[staff]);
      const value=await lockStay(c,scope,stay);
      assert.equal(value?.roomId,room);
      assert.equal(value?.occupancy,1);
      assert.equal(value?.locatorRevision,1);
      assert.equal(await lockStay(c,{...scope,propertyId:'west'},stay),null);
      await c.query('ROLLBACK');
    } finally { c.release(true); }
  });
});

const east={organizationId:'one',propertyId:'east'};
const west={...east,propertyId:'west'};
const other={...east,organizationId:'two'};
const changed=(revision:number)=>({kind:'changed',revision});
const replayed=(revision:number)=>({kind:'replayed',revision});
const conflict={kind:'conflict'};

async function setup(admin:Pool,issuer:Pool) {
  await admin.query(`
    INSERT INTO jiwar.organizations VALUES ('one'),('two');
    INSERT INTO jiwar.properties VALUES ('one','east','Asia/Amman'),('one','west','Asia/Amman'),('two','east','Asia/Amman');`);
  return async (scope=east,assurance:'single'|'mfa'='mfa')=>{
    const subject=randomUUID();
    await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')",[subject]);
    const binding=createHash('sha256').update(JSON.stringify(['desk',subject])).digest();
    await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)',[binding,subject]);
    await admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_stays)
      VALUES ($1,$2,'reception',$3,1,true,0,9999999999999,0,9999999999999,true)`,
      [scope.organizationId,scope.propertyId,subject]);
    const session=await establishStaffSession(issuer,async()=>({
      issuer:'desk',subject,verificationId:randomUUID(),audience:'staff',assurance,
      verifiedAt:Date.now()-500,expiresAt:Date.now()+3600000
    }));
    assert.ok(session.kind==='issued');
    return {subject,handle:session.handle};
  };
}

function commands(runtime:Pool,handle:string,scope=east) {
  const send=(value:unknown)=>reception(runtime,handle,scope,value);
  const read=async(label:string)=>{
    const result=await send({kind:'read',label});
    assert.ok(result.kind==='room');
    return result.room;
  };
  const add=async(label:string)=>{
    assert.deepEqual(await send({kind:'register',label,operationId:randomUUID()}),changed(1));
    return read(label);
  };
  return {send,read,add};
}

const current=(room:RoomV1)=>({roomId:room.roomId,expectedRevision:room.revision,operationId:randomUUID()});
const arrive=(room:RoomV1)=>({kind:'arrive',...current(room),startsAt:null,endsAt:Date.now()+600000});
function live(room:RoomV1) {
  assert.ok(room.stay);
  return {...current(room),stayId:room.stay.stayId,expectedStayRevision:room.stay.revision};
}
function transfer(from:RoomV1,to:RoomV1) {
  return {...live(from),kind:'transfer',destinationId:to.roomId,destinationRevision:to.revision};
}

test('manual arrival, extension, rotation, transfer, departure and next occupant are disjoint across restart',async()=>{
  await withDatabase(async({admin,issuer,runtime,restart})=>{
    const desk=await setup(admin,issuer);
    const {handle}=await desk();
    const {send,add,read}=commands(runtime,handle);
    const a=await add('205'),b=await add('B-06');
    assert.equal(a.stay,null);
    const arrival=arrive(a);
    assert.deepEqual(await send(arrival),changed(2));
    assert.deepEqual(await send(arrival),replayed(2));
    assert.deepEqual(await send({...arrival,endsAt:arrival.endsAt+1}),conflict);
    const first=await read('205');
    const extend={kind:'extend',...live(first),endsAt:arrival.endsAt+1000};
    assert.deepEqual(await send(extend),changed(3));
    assert.deepEqual(await send({kind:'rotate',...current(first)}),conflict);
    const before=await read('205');
    assert.deepEqual(await send({kind:'rotate',...current(before)}),changed(4));
    const after=await read('205');
    assert.notEqual(after.locator,before.locator);
    assert.deepEqual(after.stay,before.stay);
    const move=transfer(after,b);
    assert.deepEqual(await send(move),changed(5));
    const moved=await read('B-06');
    assert.equal(moved.stay?.stayId,first.stay?.stayId);
    assert.equal(moved.stay?.endsAt,extend.endsAt);
    assert.equal((await read('205')).stay,null);
    assert.deepEqual(await send({kind:'close',...live(after)}),conflict);
    const close={kind:'close',...live(moved)};
    assert.deepEqual(await send(close),changed(3));
    const free=await read('B-06');
    assert.equal(free.stay,null);
    assert.deepEqual(await send(arrive(free)),changed(4));
    const replacement=await read('B-06');
    assert.notEqual(replacement.stay?.stayId,first.stay?.stayId);
    const resumed=await restart();
    const again=commands(resumed.runtime,handle);
    for(const [command,expected] of [[arrival,2],[move,5],[close,3]] as const)
      assert.deepEqual(await again.send(command),replayed(expected));
    assert.deepEqual(await again.read('B-06'),replacement);
    const visits=(await resumed.admin.query('SELECT * FROM jiwar.stay_visits WHERE stay_id=$1 ORDER BY occupancy',[live(first).stayId])).rows;
    assert.equal(visits.length,2);
    assert.equal(visits[0].room_id,a.roomId);
    assert.equal(visits[1].room_id,b.roomId);
    assert.equal(visits[0].left_at_ms,visits[1].entered_at_ms);
    assert.notEqual(visits[1].left_at_ms,null);
    assert.equal((await resumed.admin.query('SELECT * FROM jiwar.reception_events')).rowCount,8);
  });
});

test('shared labels and operation IDs do not cross properties, organizations, grants or actors',async()=>{
  await withDatabase(async({admin,runtime,issuer})=>{
    const account=await setup(admin,issuer);
    const op={kind:'register',operationId:randomUUID(),label:'205'};
    const first=await account(),second=await account(),limited=await account(east,'single');
    assert.deepEqual(await reception(runtime,limited.handle,east,op),{kind:'step_up'});
    assert.deepEqual(await reception(runtime,first.handle,west,op),{kind:'denied'});
    assert.deepEqual(await reception(runtime,first.handle,other,op),{kind:'denied'});
    const a=commands(runtime,first.handle);
    assert.deepEqual(await a.send(op),changed(1));
    assert.deepEqual(await reception(runtime,second.handle,east,op),conflict);
    const room=await a.read('205');
    for(const hotel of [west,other]){
      const {handle}=await account(hotel);
      const peer=commands(runtime,handle,hotel);
      assert.deepEqual(await peer.send(op),changed(1));
      assert.notEqual((await peer.read('205')).roomId,room.roomId);
      assert.deepEqual(await peer.send(arrive(room)),conflict);
    }
    await admin.query('UPDATE jiwar.staff_grants SET active=false WHERE subject_id=$1',[first.subject]);
    assert.deepEqual(await a.send(op),{kind:'denied'});
    assert.deepEqual(await a.send({kind:'read',label:'205'}),{kind:'denied'});
    assert.equal((await admin.query('SELECT * FROM jiwar.reception_events')).rowCount,3);
  },{max:1});
});

test('concurrent arrivals and departures keep one effect; an open destination prevents a partial transfer',async()=>{
  await withDatabase(async({admin,runtime,issuer})=>{
    const account=await setup(admin,issuer);
    const one=commands(runtime,(await account()).handle);
    const two=commands(runtime,(await account()).handle);
    for(let i=0;i<10;i++) {
      const a=await one.add('A'+i),b=await two.add('B'+i);
      const arrival=arrive(a);
      const results=await Promise.all([one.send(arrival),two.send(arrive(a))]);
      assert.deepEqual(results.map(r=>r.kind).sort(),['changed','conflict']);
      const from=await one.read(a.label);
      assert.deepEqual(await two.send(arrive(b)),changed(2));
      const blocked=await one.read(b.label);
      assert.deepEqual(await one.send(transfer(from,blocked)),conflict);
      assert.deepEqual(await one.read(a.label),from);
      assert.deepEqual(await two.send({kind:'close',...live(blocked)}),changed(3));
      const free=await one.read(b.label);
      const race=await Promise.all([one.send(transfer(from,free)),two.send({kind:'close',...live(from)})]);
      assert.deepEqual(race.map(r=>r.kind).sort(),['changed','conflict']);
      assert.equal((await one.read(a.label)).stay,null);
      assert.equal(Boolean((await one.read(b.label)).stay),race[0]?.kind==='changed');
    }
    assert.equal((await admin.query('SELECT * FROM jiwar.reception_events')).rowCount,60);
    assert.equal((await admin.query("SELECT * FROM jiwar.stays")).rowCount,20);
  });
});

test('scheduled check-in is explicit and elapsed occupancy cannot be extended or resurrected',async()=>{
  await withDatabase(async({admin,runtime,issuer})=>{
    const desk=await setup(admin,issuer);
    const {handle}=await desk(),{send,read,add}=commands(runtime,handle);
    const room=await add('8');
    const scheduled={...arrive(room),startsAt:Date.now()+60000};
    assert.deepEqual(await send(scheduled),changed(2));
    const early=await read('8');
    assert.equal(early.stay?.state,'scheduled');
    const checkIn={kind:'check_in',...live(early)};
    assert.deepEqual(await send(checkIn),conflict);
    assert.deepEqual(await send(arrive(early)),conflict);
    assert.deepEqual(await send({kind:'extend',...live(early),endsAt:scheduled.endsAt+5000}),conflict);
    // Private synthetic clock fixture, no arbitrary time parameter in the service.
    await admin.query('UPDATE jiwar.stays SET starts_at_ms=$1',[Date.now()-1000]);
    assert.deepEqual(await send(checkIn),changed(3));
    const active=await read('8');
    assert.equal(active.stay?.state,'active');
    await admin.query('UPDATE jiwar.stays SET ends_at_ms=$1',[Date.now()]);
    assert.deepEqual(await send({kind:'extend',...live(active),endsAt:scheduled.endsAt+5000}),conflict);
    const cancel={kind:'close',...live(active)};
    assert.deepEqual(await send(cancel),changed(4));
    assert.equal((await read('8')).stay,null);
    assert.deepEqual(await send(checkIn),replayed(3));
    assert.equal((await read('8')).stay,null);
    const reservation=await read('8');
    assert.deepEqual(await send({...scheduled,...current(reservation)}),changed(5));
    const next=await read('8');
    assert.deepEqual(await send({kind:'close',...live(next)}),changed(6));
    assert.equal((await admin.query('SELECT * FROM jiwar.stay_visits')).rowCount,1);
  });
});

test('rollback of a transfer includes both calendars. Lost COMMIT is recovered without reapplying it',async()=>{
  await withDatabase(async({admin,runtime,issuer})=>{
    const desk=await setup(admin,issuer);
    const {handle}=await desk(),{send,read,add}=commands(runtime,handle);
    const a=await add('12'),b=await add('13');
    assert.deepEqual(await send(arrive(a)),changed(2));
    const old=await read('12');
    const move=transfer(old,b);
    await admin.query("ALTER TABLE jiwar.reception_events ADD CONSTRAINT test_abort CHECK(command<>'transfer')");
    await assert.rejects(send(move),{code:'23514'});
    assert.deepEqual(await read('12'),old);
    assert.deepEqual(await read('13'),b);
    assert.equal((await admin.query('SELECT * FROM jiwar.stay_visits')).rowCount,1);
    await admin.query('ALTER TABLE jiwar.reception_events DROP CONSTRAINT test_abort');
    const c=await runtime.connect();
    const query=c.query.bind(c);
    c.query=new Proxy(c.query,{
      apply(target,self,args){
        if(args[0]!=='COMMIT') return Reflect.apply(target,self,args);
        return query('COMMIT').then(()=>{throw Error('test response lost');});
      }
    });
    c.release();
    assert.deepEqual(await send(move),{kind:'unknown'});
    assert.deepEqual(await send(move),replayed(3));
    assert.equal((await read('12')).stay,null);
    assert.equal((await read('13')).stay?.stayId,old.stay?.stayId);
    assert.equal((await admin.query('SELECT * FROM jiwar.stay_visits')).rowCount,2);
    assert.equal((await admin.query("SELECT * FROM jiwar.reception_events WHERE command='transfer'")).rowCount,1);
  },{max:1});
});
