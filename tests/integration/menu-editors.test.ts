// Synthetic staff and isolated test properties. No external identity, menu or order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { Pool, PoolClient } from 'pg';
import { withDatabase } from './database.ts';
import { staff } from './office-lab.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { withStaffGrant } from '../../modules/staff/index.ts';
import type { Action, PropertyDepartment } from '../../modules/staff/index.ts';

type Pools = { admin:Pool; runtime:Pool; issuer:Pool };
const scope = { organizationId:'sea', propertyId:'resort', departmentId:'food-beverage' };
const west = { ...scope, propertyId:'west' };
const peer = { ...scope, organizationId:'river' };
const action = { kind:'manage_menu' } as const;
const supervise = { kind:'supervise' } as const;
const denied = { kind:'denied' };
const far = 9999999999999;
const never = async () => assert.fail('staff operation reached an ineligible resource');

async function seed({admin, issuer}:Pools) {
  await admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('river');
    INSERT INTO jiwar.properties(org_id,property_id,timezone) VALUES
      ('sea','resort','Asia/Amman'),('river','resort','Asia/Amman'),('sea','west','Asia/Amman')`);
  const editor = await staff(admin, issuer);
  const dispatcher = await staff(admin, issuer);
  const single = await staff(admin, issuer, false);
  const current = await admin.query('SELECT verified_at_ms FROM jiwar.identity_sessions WHERE subject_id=$1',[editor.id]);
  assert.equal(current.rowCount,1);
  const deadline = Number(current.rows[0].verified_at_ms) + 300000;
  assert.ok(deadline < editor.expiresAt);
  await admin.query(`UPDATE jiwar.staff_grants SET can_manage_property=false WHERE subject_id=$1`,[editor.id]);
  await admin.query(`INSERT INTO jiwar.staff_grants
    (org_id,property_id,department_id,subject_id,revision,active,valid_from_ms,valid_until_ms,
     shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill)
    SELECT org_id,property_id,d,id,1,true,1,$4,2,$4,id=$2,id=$2,id=$2
    FROM jiwar.properties,unnest(ARRAY['food-beverage','housekeeping']) d,
      unnest(ARRAY[$1::uuid,$2::uuid,$3::uuid]) id`,[editor.id,dispatcher.id,single.id,far]);
  const actor = (x:typeof editor) => ({id:x.id,handle:x.cookie.split('=')[1]!});
  return { editor:actor(editor), dispatcher:actor(dispatcher), single:actor(single), deadline };
}

function appoint(admin:Pool, id:string, property:PropertyDepartment=scope, kind:'manage_menu'|'supervise'='manage_menu') {
  const table = kind==='manage_menu' ? 'menu_editors' : 'service_supervisors';
  return admin.query(`INSERT INTO jiwar.${table}
    (org_id,property_id,department_id,subject_id,subject_version,membership_revision,
     appointment_revision,active,valid_from_ms,valid_until_ms)
    VALUES ($1,$2,$3,$4,1,1,1,true,0,$5)`,
    [property.organizationId,property.propertyId,property.departmentId,id,far]);
}

function read({runtime}:Pools, handle:string, here:PropertyDepartment=scope, choice:Action=action) {
  return withStaffGrant(runtime,handle,here,choice,async () => null, async (_,access) => {
    assert.equal(access.target,null);
    const { actor,now,...visible } = access;
    assert.ok(now>0);
    return { revision:actor.revision,...visible };
  });
}

function granted(validUntil:number, appointmentRevision=1, revision=1, subjectVersion=1) {
  return { kind:'granted', value:{ target:null, revision, menuEditor:{ subjectVersion, appointmentRevision, validUntil } } };
}

test('menu edit requires recent MFA and separate appointment, independent of office, queue and supervisor access',async()=>{
  await withDatabase(async p=>{
    const {editor,dispatcher,single,deadline} = await seed(p);
    assert.deepEqual(await withStaffGrant(p.runtime,single.handle,scope,action,never,never),{kind:'step_up'});
    await appoint(p.admin,dispatcher.id,scope,'supervise');
    assert.equal((await read(p,dispatcher.handle,scope,supervise)).kind,'granted');
    assert.equal((await read(p,dispatcher.handle,scope,{kind:'queue'})).kind,'granted');
    for(const other of [editor,dispatcher]) {
      assert.deepEqual(await withStaffGrant(p.runtime,other.handle,scope,action,never,never),denied);
    }
    await appoint(p.admin,editor.id);
    await appoint(p.admin,single.id);
    assert.deepEqual(await read(p,single.handle),{kind:'step_up'});
    assert.deepEqual(await read(p,editor.handle),granted(deadline));
    for (const kind of ['supervise','queue','accept','fulfill','manage_stays','manage_property','manage_staff'] as const) {
      assert.deepEqual(await read(p,editor.handle,scope,{kind}),denied);
    }
    await appoint(p.admin,editor.id,scope,'supervise');
    const boss={kind:'granted',value:{target:null,revision:1,supervisor:{subjectVersion:1,appointmentRevision:1,validUntil:deadline}}};
    assert.deepEqual(await read(p,editor.handle,scope,supervise),boss);
    assert.deepEqual(await read(p,editor.handle),granted(deadline));
    await p.admin.query('UPDATE jiwar.menu_editors SET active=false,appointment_revision=2 WHERE subject_id=$1',[editor.id]);
    assert.deepEqual(await read(p,editor.handle),denied);
    assert.deepEqual(await read(p,editor.handle,scope,supervise),boss);
    await p.admin.query('UPDATE jiwar.menu_editors SET active=true,appointment_revision=3 WHERE subject_id=$1',[editor.id]);
    await p.admin.query('UPDATE jiwar.service_supervisors SET active=false,appointment_revision=2 WHERE subject_id=$1',[editor.id]);
    assert.deepEqual(await read(p,editor.handle,scope,supervise),denied);
    assert.deepEqual(await read(p,editor.handle),granted(deadline,3));
  },{max:1});
});

test('same identifier in two properties never carries an editor grant; unscoped reads and direct table access are absent',async()=>{
  await withDatabase(async p=>{
    const {editor,deadline}=await seed(p);
    assert.equal((await p.admin.query('SELECT count(*)::int AS n FROM jiwar.menu_editors')).rows[0].n,0);
    await appoint(p.admin,editor.id);
    const wrong={...scope,departmentId:'housekeeping'};
    await assert.rejects(appoint(p.admin,editor.id,wrong),{code:'23514'});
    for(const area of [wrong,west,peer]) {
      assert.deepEqual(await withStaffGrant(p.runtime,editor.handle,area,action,never,never),denied);
    }
    await appoint(p.admin,editor.id,peer);
    await p.admin.query("UPDATE jiwar.menu_editors SET active=false,appointment_revision=2 WHERE org_id='sea'");
    const next=await p.restart();
    assert.deepEqual(await read(next,editor.handle),denied);
    assert.deepEqual(await read(next,editor.handle,peer),granted(deadline));
    assert.deepEqual(await read(next,editor.handle,west),denied);
    assert.equal((await next.runtime.query('SELECT FROM jiwar.lock_menu_editor()')).rowCount,0);
    for(const role of ['jiwar_runtime','jiwar_authenticator','jiwar_projector']){
      const result=await next.admin.query(`SELECT has_table_privilege($1,'jiwar.menu_editors','SELECT,INSERT,UPDATE,DELETE') AS direct,
        has_function_privilege($1,'jiwar.lock_menu_editor()','EXECUTE') AS probe`,[role]);
      assert.deepEqual(result.rows,[{direct:false,probe:role==='jiwar_runtime'}]);
    }
  },{max:1});
});

test('reissued identity and returned membership need a new explicit menu appointment; old revisions cannot reactivate',async()=>{
  await withDatabase(async p=>{
    const {editor,deadline}=await seed(p);
    await appoint(p.admin,editor.id);
    for (const sql of [
      'DELETE FROM jiwar.menu_editors',
      "UPDATE jiwar.menu_editors SET property_id='west',appointment_revision=2",
      'UPDATE jiwar.menu_editors SET membership_revision=3,appointment_revision=2',
      'UPDATE jiwar.menu_editors SET subject_version=3,appointment_revision=2',
      'UPDATE jiwar.menu_editors SET valid_until_ms=100'
    ]) await assert.rejects(p.admin.query(sql),{code:'23514'});
    await p.admin.query(`UPDATE jiwar.staff_grants SET active=false,revision=2
      WHERE subject_id=$1 AND department_id='food-beverage'`,[editor.id]);
    await assert.rejects(appoint(p.admin,editor.id,peer),{code:'23514'});
    assert.deepEqual(await read(p,editor.handle),denied);
    await p.admin.query(`UPDATE jiwar.staff_grants SET active=true,revision=3
      WHERE subject_id=$1 AND department_id='food-beverage'`,[editor.id]);
    assert.deepEqual(await withStaffGrant(p.runtime,editor.handle,scope,action,never,never),denied);
    await p.admin.query('UPDATE jiwar.menu_editors SET membership_revision=3,appointment_revision=2');
    assert.deepEqual(await read(p,editor.handle),granted(deadline,2,3));
    await p.admin.query('UPDATE jiwar.subjects SET active=false WHERE subject_id=$1',[editor.id]);
    assert.deepEqual(await read(p,editor.handle),{kind:'signed_out'});
    await p.admin.query('UPDATE jiwar.subjects SET active=true WHERE subject_id=$1',[editor.id]);
    const clock=await p.admin.query(`SELECT changed_at_ms FROM jiwar.subjects WHERE subject_id=$1`,[editor.id]);
    const latest=Number(clock.rows[0].changed_at_ms);
    await delay(5);
    const at=Date.now();
    assert.ok(at>latest);
    const fresh=await establishStaffSession(p.issuer,async()=>({
      issuer:'local-test',subject:editor.id,verificationId:randomUUID(),audience:'staff',
      assurance:'mfa',verifiedAt:at,expiresAt:at+60000
    }));
    assert.ok(fresh.kind==='issued');
    assert.deepEqual(await read(p,fresh.handle),denied);
    await p.admin.query('UPDATE jiwar.menu_editors SET active=false,appointment_revision=3');
    await p.admin.query('UPDATE jiwar.menu_editors SET active=true,subject_version=3,appointment_revision=4');
    assert.deepEqual(await read(p,fresh.handle),granted(at+60000,4,3,3));
    assert.deepEqual(await read(p,editor.handle),{kind:'signed_out'});
  });
});

async function blocked(holder:PoolClient, waiting:number) {
  const end=Date.now()+750;
  while(Date.now()<end) {
    const {rows}=await holder.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS held',[waiting]);
    if(rows[0]?.held) return;
    await delay(5);
  }
  assert.fail('expected an actual database lock wait');
}

test('a concurrent menu withdrawal closes the pending read without changing supervision',async()=>{
  await withDatabase(async p=>{
    const {editor}=await seed(p);
    await appoint(p.admin,editor.id);
    await appoint(p.admin,editor.id,scope,'supervise');
    const id=(await p.runtime.query('SELECT pg_backend_pid() AS id')).rows[0].id;
    const owner=await p.admin.connect();
    try {
      await owner.query('BEGIN');
      await owner.query('UPDATE jiwar.menu_editors SET active=false,appointment_revision=2');
      const op=withStaffGrant(p.runtime,editor.handle,scope,action,never,never);
      await blocked(owner,id);
      await owner.query('COMMIT');
      assert.deepEqual(await op,denied);
    } finally {
      await owner.query('ROLLBACK');owner.release();
    }
    assert.equal((await read(p,editor.handle,scope,supervise)).kind,'granted');
    await p.admin.query('UPDATE jiwar.menu_editors SET active=true,appointment_revision=3');
    const locked=await withStaffGrant(p.runtime,editor.handle,scope,action,async()=>{
      await assert.rejects(p.admin.query('SELECT FROM jiwar.menu_editors FOR UPDATE NOWAIT'),{code:'55P03'});
      // An editor read never takes the other appointment's row lock.
      assert.equal((await p.admin.query('SELECT 1 FROM jiwar.service_supervisors FOR UPDATE NOWAIT')).rowCount,1);
      return true;
    },async (_,access)=>access.menuEditor?.appointmentRevision);
    assert.deepEqual(locked,{kind:'granted',value:3});
  },{max:1});
});

test('the final editor decision recomputes appointment and MFA after waiting for the menu resource',async()=>{
  await withDatabase(async p=>{
    const {editor,deadline}=await seed(p);
    await appoint(p.admin,editor.id);
    const shorter=deadline-100000;
    await p.admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=$1
      WHERE department_id='food-beverage' AND subject_id=$2`,[shorter,editor.id]);
    assert.deepEqual(await read(p,editor.handle),granted(shorter));
    const id=(await p.runtime.query('SELECT pg_backend_pid() AS id')).rows[0].id;
    const owner=await p.admin.connect();
    try {
      for(const expiry of ['appointment','mfa'] as const) {
        const instant='floor(extract(epoch FROM clock_timestamp())*1000)::bigint';
        if(expiry==='appointment') {
          await owner.query(`UPDATE jiwar.menu_editors SET valid_until_ms=${instant}+500,appointment_revision=2`);
        } else {
          await owner.query('UPDATE jiwar.menu_editors SET valid_until_ms=$1,appointment_revision=3',[far]);
          await owner.query(`UPDATE jiwar.identity_sessions SET verified_at_ms=${instant}-299500 WHERE subject_id=$1`,[editor.id]);
        }
        await owner.query('BEGIN');
        await owner.query('SELECT pg_advisory_xact_lock(6420,1)');
        const op=withStaffGrant(p.runtime,editor.handle,scope,action,async client=>{
          await client.query('SELECT pg_advisory_xact_lock_shared(6420,1)');
        },never);
        await blocked(owner,id);
        await owner.query('SELECT pg_sleep(0.58)');
        await owner.query('COMMIT');
        const expected=expiry==='appointment'?denied:{kind:'step_up'};
        assert.deepEqual(await op,expected);
        assert.deepEqual(await withStaffGrant(p.runtime,editor.handle,scope,action,never,never),expected);
      }
    }finally{
      await owner.query('ROLLBACK');owner.release();
    }
  },{max:1});
});
