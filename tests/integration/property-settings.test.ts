import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { withGuestScope } from '../../packages/database/src/scope.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { changeProperty, readProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { withDatabase } from './database.ts';

const a = { organizationId:'one', propertyId:'resort' };
const city = { organizationId:'one', propertyId:'city' };
const b = { organizationId:'two', propertyId:'resort' };
const alpha = {
  title:{en:'Sea Resort',ar:'منتجع البحر'}, help:{en:'Reception',ar:'الاستقبال'},
  policy:{en:'Ask about late departure.',ar:'يمكنك الاستفسار عن المغادرة المتأخرة.'},
  defaultLocale:'ar', currency:'JOD', color:'#215542', extension:'0', opens:0, closes:1440
} as const;
const beta = {
  ...alpha,title:{en:'City Hotel',ar:'فندق المدينة'},defaultLocale:'en',currency:'USD',color:'#20405C',
  extension:'111',opens:420,closes:1320
} as const;
const publish = (profile: unknown, expectedRevision=0) => ({ kind:'publish', expectedRevision, profile });

async function member(admin: Pool, issuer: Pool, properties: typeof a[], mfa=true) {
  const id=randomUUID();
  const binding=createHash('sha256').update(JSON.stringify(['issuer',id])).digest();
  await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')",[id]);
  await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)',[binding,id]);
  for (const {organizationId,propertyId} of properties) {
    await admin.query(`INSERT INTO jiwar.staff_grants (
      org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_property
    ) VALUES ($1,$2,'office',$3,1,true,0,9999999999999,0,9999999999999,true)`,[organizationId,propertyId,id]);
  }
  const auth=await establishStaffSession(issuer,async()=>({
    issuer:'issuer',subject:id,verificationId:randomUUID(),audience:'staff',assurance:mfa?'mfa':'single',
    verifiedAt:Date.now()-500,expiresAt:Date.now()+3600000
  }));
  assert.ok(auth.kind==='issued');
  return {id,handle:auth.handle};
}

async function setup(admin: Pool) {
  await admin.query(`INSERT INTO jiwar.organizations VALUES ('one'),('two');
    INSERT INTO jiwar.properties VALUES ('one','resort','Asia/Amman'),('one','city','UTC'),('two','resort','UTC')`);
}

test('three independent profiles, office permission and no direct guest or worker access to private revisions', async () => {
  await withDatabase(async ({admin,runtime,issuer,projector})=>{
    await setup(admin);
    const onlyA=await member(admin,issuer,[a]);
    const operator=await member(admin,issuer,[city,b]);
    const low=await member(admin,issuer,[a],false);
    assert.deepEqual(await readProperty(runtime,onlyA.handle,a),{kind:'granted',value:null});
    assert.deepEqual(await changeProperty(runtime,low.handle,a,publish(alpha)),{kind:'step_up'});
    for (const other of [city,b]) {
      assert.deepEqual(await readProperty(runtime,onlyA.handle,other),{kind:'denied'});
      assert.deepEqual(await changeProperty(runtime,onlyA.handle,other,publish(alpha)),{kind:'denied'});
    }
    for(const [scope,manager,profile] of [[a,onlyA,alpha],[city,operator,beta],[b,operator,{...beta,extension:'222'}]] as const){
      assert.deepEqual(await changeProperty(runtime,manager.handle,scope,publish(profile)),
        {kind:'granted',value:{kind:'published',revision:1}});
      assert.deepEqual(await readProperty(runtime,manager.handle,scope),
        {kind:'granted',value:{revision:1,profile,effectiveRevision:null}});
    }
    assert.equal((await admin.query('SELECT * FROM jiwar.property_revisions')).rowCount,3);
    assert.equal((await runtime.query('SELECT * FROM jiwar.property_revisions')).rowCount,0);
    await assert.rejects(projector.query('SELECT actor_id FROM jiwar.property_revisions'),{code:'42501'});
    await assert.rejects(nextPropertyRefresh(runtime,a),/projector/);
    await assert.rejects(nextPropertyRefresh(admin,a),/projector/);
    const guest={...a,subjectId:'guest',stayId:'stay'};
    assert.equal(await withGuestScope(runtime,guest,async c=>(await c.query('SELECT * FROM jiwar.property_revisions')).rowCount),0);
    await admin.query('UPDATE jiwar.staff_grants SET active=false WHERE org_id=$1 AND property_id=$2',[a.organizationId,a.propertyId]);
    assert.deepEqual(await readProperty(runtime,onlyA.handle,a),{kind:'denied'});
    assert.deepEqual(await changeProperty(runtime,onlyA.handle,a,publish(beta,1)),{kind:'denied'});
    assert.equal((await admin.query('SELECT * FROM jiwar.property_revisions')).rowCount,3);
  });
});

test('two editors, stale conflict, scoped refresh, restart and explicit republication from history', async () => {
  await withDatabase(async ({admin,runtime,issuer,projector,restart})=>{
    await setup(admin);
    const first=await member(admin,issuer,[a,b]);
    const second=await member(admin,issuer,[a]);
    await changeProperty(runtime,first.handle,a,publish(alpha));
    await changeProperty(runtime,first.handle,b,publish(beta));
    const pendingA=await nextPropertyRefresh(projector,a);
    const pendingB=await nextPropertyRefresh(projector,b);
    assert.ok(pendingA && pendingB);
    assert.equal(await projectProperty(projector,b,pendingA),'not_current');
    assert.equal(await projectProperty(projector,a,pendingB),'not_current');
    assert.equal(await projectProperty(projector,b,pendingB),'applied');
    assert.equal(await projectProperty(projector,b,pendingB),'not_current');
    assert.equal(await nextPropertyRefresh(projector,b),null);
    const [r,s]=await Promise.all([changeProperty(runtime,first.handle,a,publish(beta,1)),
      changeProperty(runtime,second.handle,a,publish({...alpha,extension:'123'},1))]);
    assert.ok(r.kind==='granted' && s.kind==='granted');
    assert.deepEqual([r.value.kind,s.value.kind].sort(),['conflict','published']);
    assert.equal(await projectProperty(projector,a,pendingA),'not_current');
    const current=await nextPropertyRefresh(projector,a);
    assert.ok(current && current!==pendingA);
    const outcomes=await Promise.all([projectProperty(projector,a,current),projectProperty(projector,a,current)]);
    assert.deepEqual(outcomes.sort(),['applied','not_current']);
    const restored=await changeProperty(runtime,first.handle,a,{kind:'restore',expectedRevision:2,fromRevision:1});
    assert.deepEqual(restored,{kind:'granted',value:{kind:'published',revision:3}});
    const before=await readProperty(runtime,first.handle,a);
    assert.deepEqual(before,{kind:'granted',value:{revision:3,profile:alpha,effectiveRevision:2}});
    const next=await restart();
    const queued=await nextPropertyRefresh(next.projector,a);
    assert.ok(queued);
    assert.equal(await projectProperty(next.projector,a,queued),'applied');
    assert.equal(await projectProperty(next.projector,a,current),'not_current');
    assert.equal(await nextPropertyRefresh(next.projector,a),null);
    assert.deepEqual(await readProperty(next.runtime,first.handle,a),
      {kind:'granted',value:{revision:3,profile:alpha,effectiveRevision:3}});
    assert.deepEqual(await readProperty(next.runtime,first.handle,b),
      {kind:'granted',value:{revision:1,profile:beta,effectiveRevision:1}});
    const revisions=await next.admin.query(`SELECT revision,source_revision,grant_revision,actor_id
      FROM jiwar.property_revisions WHERE org_id='one' AND property_id='resort' ORDER BY revision`);
    assert.equal(revisions.rowCount,3);
    assert.deepEqual(revisions.rows.map(x=>x.source_revision),[null,null,'1']);
    assert.deepEqual(revisions.rows.map(x=>x.grant_revision),['1','1','1']);
    assert.deepEqual(revisions.rows.map(x=>x.actor_id),[first.id,r.value.kind==='published'?first.id:second.id,first.id]);
    const pages=await next.admin.query('SELECT org_id,revision,profile FROM jiwar.property_pages ORDER BY org_id');
    assert.deepEqual(pages.rows,[{org_id:'one',revision:'3',profile:alpha},{org_id:'two',revision:'1',profile:beta}]);
  });
});

test('reject malformed publishing commands before persisting, and isolate edits from mutable inputs',async()=>{
  await withDatabase(async ({admin,runtime,issuer})=>{
    await setup(admin);
    const office=await member(admin,issuer,[a]);
    for(const command of [
      null,{},publish({ ...alpha, extra:true }),publish({...alpha,color:'red'}),publish({...alpha,extension:'not a number'}),
      publish({...alpha,title:{en:'Only'}}),publish({...alpha,help:{en:'\0',ar:'م'}}),
      publish({...alpha,currency:'jod'}),publish({...alpha,defaultLocale:'fr'}),publish({...alpha,opens:1440}),
      publish({...alpha,closes:0}),publish({...alpha,opens:700,closes:700}),publish({...alpha,policy:{en:'x'.repeat(601),ar:'ن'}}),
      publish({...alpha,title:{en:'\ud800',ar:'ع'}}),publish(alpha,-1),{...publish(alpha),propertyId:'city'},
      {kind:'restore',expectedRevision:0,fromRevision:1}
    ]) assert.deepEqual(await changeProperty(runtime,office.handle,a,command),{kind:'invalid'});
    assert.equal((await admin.query('SELECT * FROM jiwar.property_revisions')).rowCount,0);
    const profile={...alpha,title:{...alpha.title,ar:'الواحة'}};
    const scope={...a};
    const submitted=changeProperty(runtime,office.handle,scope,publish(profile));
    profile.title.ar='تعديل متأخر';
    scope.propertyId='city';
    assert.deepEqual(await submitted,{kind:'granted',value:{kind:'published',revision:1}});
    const {rows}=await admin.query('SELECT profile,property_id FROM jiwar.property_revisions');
    assert.equal(rows[0].profile.title.ar,'الواحة');
    assert.equal(rows[0].property_id,'resort');
  });
});
