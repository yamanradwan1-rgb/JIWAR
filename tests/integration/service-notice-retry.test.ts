// Disposable PostgreSQL only: no automatic approval, provider or operator.
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { withDatabase } from './database.ts';
import { staff } from './office-lab.ts';
import { issueGuestProof, activateGuest } from '../../modules/guest-access/index.ts';
import { reception } from '../../modules/stays/index.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog, guestCatalog } from '../../modules/services/index.ts';
import { changeServiceTask, submitGuestService } from '../../modules/service-requests/index.ts';
import { processServiceNotice } from '../../modules/notifications/index.ts';
import { startServiceUpdates } from '../../apps/api/service-updates.ts';

type Pools={admin:Pool; runtime:Pool; issuer:Pool; projector:Pool};
const property=(organizationId='sea')=>({organizationId,propertyId:'resort'});
const project=(p:Pools,org='sea')=>processServiceNotice(p.projector,property(org));
const done={kind:'processed',materialized:2,suppressed:0};

async function setup(p:Pools,org='sea') {
  const scope=property(org);
  await p.admin.query('INSERT INTO jiwar.organizations VALUES ($1)',[org]);
  await p.admin.query("INSERT INTO jiwar.properties VALUES ($1,'resort','Asia/Amman')",[org]);
  const desk=await staff(p.admin,p.issuer,true,org), manager=await staff(p.admin,p.issuer,true,org);
  await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,
    revision,active,valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,
    can_assign,can_accept,can_fulfill,can_manage_stays) VALUES
    ($1,'resort','reception',$2,1,true,0,9999999999999,0,9999999999999,false,false,false,true),
    ($1,'resort','housekeeping',$3,1,true,0,9999999999999,0,9999999999999,true,true,true,false)`,
    [org,desk.id,manager.id]);
  const handle=desk.cookie.split('=')[1]!;
  const title={en:'Towels',ar:'مناشف'};
  const profile={title,help:title,policy:title,defaultLocale:'ar',currency:'JOD',color:'#193725',extension:'11',opens:0,closes:1440};
  const published=await changeProperty(p.runtime,handle,scope,{kind:'publish',expectedRevision:0,profile});
  assert.ok(published.kind==='granted'&&published.value.kind==='published');
  const job=await nextPropertyRefresh(p.projector,scope);assert.ok(job);
  assert.equal(await projectProperty(p.projector,scope,job),'applied');
  const item={serviceId:'towels',title,description:title,opens:0,closes:1440,
    availability:'listed',unitPriceMinor:0,currency:'JOD',maxQuantity:3};
  assert.equal((await officeCatalog(p.runtime,handle,scope,{kind:'publish',expectedRevision:0,item})).kind,'published');
  const front=(input:unknown)=>reception(p.runtime,handle,scope,input);
  const label='101';
  assert.equal((await front({kind:'register',label,operationId:randomUUID()})).kind,'changed');
  const vacant=await front({kind:'read',label});assert.ok(vacant.kind==='room');
  assert.equal((await front({kind:'arrive',operationId:randomUUID(),roomId:vacant.room.roomId,
    expectedRevision:vacant.room.revision,startsAt:null,endsAt:Date.now()+3_600_000})).kind,'changed');
  const occupied=await front({kind:'read',label});assert.ok(occupied.kind==='room'&&occupied.room.stay);
  const {stay,locator}=occupied.room;
  const issued=await issueGuestProof(p.runtime,handle,scope,{
    attemptId:randomUUID(),stayId:stay.stayId,expectedRevision:stay.revision},()=>true);
  assert.ok(issued.kind==='issued');
  const guest=await activateGuest(p.issuer,scope,{locator,proof:issued.proof});assert.ok(guest.kind==='activated');
  const view=await guestCatalog(p.runtime,guest.handle,scope,{kind:'read'});
  assert.ok(view.kind==='catalog'&&view.items[0]?.status==='open');
  const reviewRevision=view.items[0].reviewRevision;
  return {
    request:async()=>{
      const result=await submitGuestService(p.runtime,guest.handle,scope,{version:1,draftRevision:1,
        operationKey:randomUUID(),draftId:randomUUID(),serviceId:'towels',quantity:2,reviewRevision});
      assert.ok(result.kind==='created');return result.receipt.reference;
    },
    accept:async(reference:string)=>{
      const result=await changeServiceTask(p.runtime,manager.cookie.split('=')[1]!,
        {...scope,departmentId:'housekeeping'}, {reference,expectedVersion:1,operationId:randomUUID(),type:'accept'});
      assert.equal(result.kind,'changed');
    },
    manager:manager.id
  };
}

// Fail AFTER tentative effects, stream heads and wakes, before the job's
// completion. No real external sender, no arbitrary error text in the ledger.
async function inject(admin:Pool,reference:string,code='JNR01') {
  await admin.query(`CREATE TABLE jiwar.lab_fault (reference uuid PRIMARY KEY,code text NOT NULL);
    GRANT SELECT ON jiwar.lab_fault TO jiwar_owner;
    CREATE FUNCTION jiwar.lab_reject() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
    DECLARE cause text;
    BEGIN
      SELECT f.code INTO cause FROM jiwar.lab_fault f WHERE f.reference=NEW.reference;
      IF cause IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE=cause, MESSAGE='Synthetic source-local refusal'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER lab_reject BEFORE UPDATE OF phase ON jiwar.service_notice_jobs
      FOR EACH ROW WHEN (NEW.phase='processed') EXECUTE FUNCTION jiwar.lab_reject()`);
  await admin.query('INSERT INTO jiwar.lab_fault VALUES ($1,$2)',[reference,code]);
}

async function enable(admin:Pool,attempts=3,wait=30,age=120_000) {
  await admin.query(`INSERT INTO jiwar.service_notice_retry_policy
    (org_id,property_id,policy_revision,max_attempts,base_ms,cap_ms,max_age_ms,review_queue)
    VALUES ('sea','resort',1,$1,$2,$3,$4,'lab-review')`,[attempts,wait,2*wait,age]);
}
async function phases(admin:Pool,ref:string) {
  return (await admin.query(`SELECT phase FROM jiwar.service_notice_jobs WHERE reference=$1 ORDER BY version`,[ref])).rows.map(x=>x.phase);
}
async function marks(admin:Pool,ref:string) {
  return (await admin.query(`SELECT attempt,reason,decision,policy_revision::int AS policy,
    retry_at_ms IS NULL AS held,review_queue FROM jiwar.service_notice_attempts WHERE reference=$1
    ORDER BY version,attempt`,[ref])).rows;
}
async function due(admin:Pool,ref:string) {
  const when=(await admin.query(`SELECT retry_at_ms-floor(extract(epoch FROM clock_timestamp())*1000) AS remaining
    FROM jiwar.service_notice_attempts WHERE reference=$1 ORDER BY attempt DESC LIMIT 1`,[ref])).rows[0];
  assert.ok(when&&when.remaining!==null&&Number(when.remaining)<750);
  await delay(Math.max(0,Number(when.remaining)+2));
}
async function noAdvances(admin:Pool) {
  const r=await admin.query(`SELECT
    (SELECT count(*)::int FROM jiwar.service_notice_effects WHERE position IS NOT NULL) AS effects,
    (SELECT count(*)::int FROM jiwar.service_notice_streams WHERE last_position>0) AS heads,
    (SELECT count(*)::int FROM jiwar.service_notice_wakes) AS wakes`);
  assert.deepEqual(r.rows,[{effects:0,heads:0,wakes:0}]);
}
const failure=(attempt:number,reason:string,held=true)=>({
  attempt,reason,decision:held?'review':'deferred',policy:1,held,review_queue:'lab-review'
});

test('default policy is absent and a general dependency error never becomes a per-source retry',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p),ref=await hotel.request();
    await inject(p.admin,ref);
    assert.deepEqual(await project(p),{kind:'unavailable'});
    assert.deepEqual(await phases(p.admin,ref),['pending']);
    assert.deepEqual(await marks(p.admin,ref),[]);
    await enable(p.admin);
    await p.admin.query("UPDATE jiwar.lab_fault SET code='P0001'");
    assert.deepEqual(await project(p),{kind:'unavailable'});
    assert.deepEqual(await marks(p.admin,ref),[]);
    await p.admin.query(`DELETE FROM jiwar.lab_fault; ALTER TABLE jiwar.service_notice_effects
      ADD CONSTRAINT unrelated_check CHECK(decision<>'materialized')`);
    assert.deepEqual(await project(p),{kind:'unavailable'});
    assert.deepEqual(await marks(p.admin,ref),[]);
    await noAdvances(p.admin);
    await p.admin.query('ALTER TABLE jiwar.service_notice_effects DROP CONSTRAINT unrelated_check');
    assert.deepEqual(await project(p),done);
    for (const role of ['jiwar_projector','jiwar_runtime','jiwar_authenticator']) {
      const result=await p.admin.query(`SELECT has_table_privilege($1,'jiwar.service_notice_attempts','SELECT,INSERT,UPDATE,DELETE')
        OR has_table_privilege($1,'jiwar.service_notice_retry_policy','SELECT,INSERT,UPDATE,DELETE') AS allowed`,[role]);
      assert.equal(result.rows[0].allowed,false);
    }
  });
});

test('post-effect refusal rolls back the tentative head, lets peers progress, and holds a later version over restart',async()=>{
  await withDatabase(async p=>{
    const a=await setup(p),b=await setup(p,'river');
    await enable(p.admin,3,30_000,240_000);
    const ref=await a.request();
    await inject(p.admin,ref);
    assert.deepEqual(await project(p),{kind:'idle'});
    await noAdvances(p.admin);
    assert.deepEqual(await marks(p.admin,ref),[failure(1,'retryable',false)]);
    await a.accept(ref);
    const peer=await a.request(),second=await b.request();
    const fresh=await p.restart();
    assert.deepEqual(await project(fresh),done);
    assert.deepEqual(await project(fresh,'river'),done);
    assert.deepEqual(await phases(fresh.admin,ref),['pending','pending']);
    assert.deepEqual(await phases(fresh.admin,peer),['processed']);
    assert.deepEqual(await phases(fresh.admin,second),['processed']);
    assert.deepEqual(await project(fresh),{kind:'idle'});
    assert.deepEqual(await marks(fresh.admin,ref),[failure(1,'retryable',false)]);
    const audit=await fresh.admin.query(`SELECT count(*)::int AS n FROM jiwar.service_notice_attempts
      WHERE retry_at_ms-at_ms BETWEEN 30000 AND 60000 AND retry_at_ms<deadline_ms`);
    assert.equal(audit.rows[0].n,1);
  });
});

test('two processors after a retry recheck current recipients and advance only one stream once',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin);
    const ref=await hotel.request();
    await inject(p.admin,ref);
    assert.deepEqual(await project(p),{kind:'idle'});
    await noAdvances(p.admin);
    await p.admin.query('DELETE FROM jiwar.lab_fault');
    await p.admin.query("UPDATE jiwar.staff_grants SET active=false,revision=revision+1 WHERE subject_id=$1 AND department_id='housekeeping'",[hotel.manager]);
    await due(p.admin,ref);
    const race=await Promise.all([project(p),project(p)]);
    assert.deepEqual(race.map(r=>r.kind).sort(),['idle','processed']);
    assert.deepEqual(race.find(r=>r.kind==='processed'),{kind:'processed',materialized:1,suppressed:1});
    const result=await p.admin.query(`SELECT topic,decision,position::int FROM jiwar.service_notice_effects
      WHERE reference=$1 ORDER BY topic`,[ref]);
    assert.deepEqual(result.rows,[{topic:'guest',decision:'materialized',position:1},
      {topic:'housekeeping',decision:'revoked',position:null}]);
    assert.deepEqual(await marks(p.admin,ref),[failure(1,'retryable',false)]);
    assert.deepEqual(await phases(p.admin,ref),['processed']);
  });
});

test('an exhausted source remains in review, never replays a successor, and does not consume peer work',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin,2);
    const ref=await hotel.request();await hotel.accept(ref);await inject(p.admin,ref);
    assert.deepEqual(await project(p),{kind:'idle'});
    await due(p.admin,ref);
    assert.deepEqual(await project(p),{kind:'processed',materialized:0,suppressed:2});
    await noAdvances(p.admin);
    assert.deepEqual(await marks(p.admin,ref),[failure(1,'retryable',false),failure(2,'exhausted')]);
    await p.admin.query('DELETE FROM jiwar.lab_fault');
    const next=await hotel.request();
    assert.deepEqual(await project(p),done);
    assert.deepEqual(await phases(p.admin,next),['processed']);
    assert.deepEqual(await project(p),{kind:'idle'});
    assert.deepEqual(await phases(p.admin,ref),['review','pending']);
    const rows=await p.admin.query(`SELECT version::int AS v,decision,count(*)::int AS n
      FROM jiwar.service_notice_effects WHERE reference=$1 AND position IS NULL AND cursor_token IS NULL
      GROUP BY version,decision ORDER BY version`,[ref]);
    assert.deepEqual(rows.rows,[{v:1,decision:'review',n:2},{v:2,decision:'pending',n:2}]);
  });
});

test('only named local faults, unsupported versions and missing evidence go directly to review',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin);
    const version=await hotel.request();
    await inject(p.admin,version,'JNR02');
    const reviewed={kind:'processed',materialized:0,suppressed:2};
    assert.deepEqual(await project(p),reviewed);
    assert.deepEqual(await marks(p.admin,version),[failure(1,'unsupported')]);
    const body=await hotel.request();
    await p.admin.query(`ALTER TABLE jiwar.service_notice_effects ADD CONSTRAINT notice_delivery_contract
      CHECK(decision<>'materialized')`);
    assert.deepEqual(await project(p),reviewed);
    assert.deepEqual(await marks(p.admin,body),[failure(1,'invalid_effect')]);
    await p.admin.query('ALTER TABLE jiwar.service_notice_effects DROP CONSTRAINT notice_delivery_contract');
    const missing=await hotel.request();
    assert.equal((await p.admin.query(`DELETE FROM jiwar.service_outbox o USING jiwar.service_history h
      WHERE h.org_id=o.org_id AND h.property_id=o.property_id AND h.stay_id=o.stay_id AND h.subject_id=o.subject_id
        AND o.event_id=h.event_id AND h.reference=$1`,[missing])).rowCount,1);
    assert.deepEqual(await project(p),reviewed);
    assert.deepEqual(await marks(p.admin,missing),[failure(1,'missing_source')]);
    assert.deepEqual(await project(p),{kind:'idle'});
    await noAdvances(p.admin);
  });
});

test('a wait through the bounded policy deadline suppresses the whole projection, including early recipients',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin,3,20,480);
    const ref=await hotel.request();
    const blocker=await p.admin.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query(`SELECT pg_advisory_xact_lock(122,hashtext(jsonb_build_array('sea','resort',$1::uuid)::text))`,[ref]);
      const result=project(p);
      let waiting=false;
      for (let i=0;i<35&&!waiting;i++) {
        const r=await blocker.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory'
          AND NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))`);
        waiting=r.rows[0].n>0;
        if (!waiting) await delay(5);
      }
      assert.ok(waiting);
      await blocker.query(`SELECT pg_sleep(greatest(0,(created_at_ms+500-floor(extract(epoch FROM clock_timestamp())*1000))/1000.0))
        FROM jiwar.service_notice_jobs WHERE reference=$1`,[ref]);
      await blocker.query('COMMIT');
      assert.deepEqual(await result,{kind:'processed',materialized:0,suppressed:2});
    } finally { await blocker.query('ROLLBACK'); blocker.release(); }
    await noAdvances(p.admin);
    assert.deepEqual(await marks(p.admin,ref),[failure(1,'expired')]);
    assert.deepEqual(await phases(p.admin,ref),['review']);
  });
});

test('a lost commit acknowledgement never duplicates the deferred-attempt receipt',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin,3,30_000,240_000);
    const ref=await hotel.request();await inject(p.admin,ref);
    // Drop only the response to a successful COMMIT in this disposable pool.
    const client=await p.projector.connect(),query=client.query.bind(client);
    let lost=0;
    client.query=new Proxy(client.query,{
      apply(target,self,args) {
        if(args[0]!=='COMMIT'||lost!==0)return Reflect.apply(target,self,args);
        return query('COMMIT').then(()=>{lost++;throw Object.assign(new Error('Lost test response'),{code:'EPIPE'});});
      }
    });
    client.release();
    assert.deepEqual(await project(p),{kind:'unknown'});
    assert.equal(lost,1);
    const fresh=await p.restart();
    assert.deepEqual(await project(fresh),{kind:'idle'});
    assert.deepEqual(await marks(fresh.admin,ref),[failure(1,'retryable',false)]);
    await noAdvances(fresh.admin);
  },{max:1});
});

test('busy polling respects the ready order of a peer, a due retry and a newer peer',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin);
    const head=await hotel.request();await inject(p.admin,head);
    await hotel.accept(head);
    const earlier=await hotel.request();
    assert.deepEqual(await project(p),{kind:'idle'});
    await due(p.admin,head);
    const later=await hotel.request();
    // A retry that is due now has a turn, but must not jump earlier work
    // or be postponed forever in favour of newly arriving commands.
    assert.deepEqual(await project(p),done);
    assert.deepEqual(await phases(p.admin,earlier),['processed']);
    assert.deepEqual(await phases(p.admin,later),['pending']);
    assert.deepEqual(await marks(p.admin,head),[failure(1,'retryable',false)]);
    assert.deepEqual(await project(p),{kind:'idle'});
    assert.deepEqual(await marks(p.admin,head),[failure(1,'retryable',false),failure(2,'retryable',false)]);
    await due(p.admin,head);
    assert.deepEqual(await project(p),done);
    assert.deepEqual(await phases(p.admin,later),['processed']);
    assert.deepEqual(await phases(p.admin,head),['pending','pending']);
    await p.admin.query('DELETE FROM jiwar.lab_fault');
    assert.deepEqual(await project(p),done);
    assert.equal((await project(p)).kind,'processed');
    assert.deepEqual(await phases(p.admin,head),['processed','processed']);
    assert.deepEqual(await project(p),{kind:'idle'});
  });
});

test('a sleeping relay projects ready peers on its next poll even after a shorter source backoff',async()=>{
  await withDatabase(async p=>{
    const hotel=await setup(p);await enable(p.admin,3,45);
    const head=await hotel.request();await inject(p.admin,head);
    await delay(3);const peer=await hotel.request();
    const faults:string[]=[];
    const relay=startServiceUpdates(p.projector,property(),reason=>faults.push(reason));
    try {
      await relay.drain();
      assert.deepEqual(await phases(p.admin,peer),['pending']);
      assert.deepEqual(await marks(p.admin,head),[failure(1,'retryable',false)]);
      // No nudge, manual drain or direct projection from here; wait for both
      // outcomes so passive observation cannot change the causal order.
      const start=performance.now();
      while(performance.now()-start<8500){
        if((await phases(p.admin,head))[0]==='review'&&(await phases(p.admin,peer))[0]==='processed')break;
        await delay(80);
      }
    } finally {await relay.close()}
    assert.deepEqual(faults,[]);
    assert.deepEqual(await phases(p.admin,peer),['processed']);
    assert.deepEqual(await phases(p.admin,head),['review']);
    assert.deepEqual(await marks(p.admin,head),[
      failure(1,'retryable',false),failure(2,'retryable',false),failure(3,'exhausted')
    ]);
    const {rows}=await p.admin.query(`SELECT
        (h.processed_at_ms-h.created_at_ms)::int AS head_ms,
        (j.processed_at_ms-j.created_at_ms)::int AS peer_ms,
        a.retry_at_ms<=j.processed_at_ms AS retry_also_due,
        j.processed_at_ms<=b.at_ms AND j.processed_at_ms<h.processed_at_ms AS peer_first
      FROM jiwar.service_notice_jobs h JOIN jiwar.service_notice_jobs j USING(org_id,property_id)
      JOIN jiwar.service_notice_attempts a ON (h.org_id,h.property_id,h.reference,h.version)=(a.org_id,a.property_id,a.reference,a.version)
      JOIN jiwar.service_notice_attempts b ON (h.org_id,h.property_id,h.reference,h.version)=(b.org_id,b.property_id,b.reference,b.version)
      WHERE h.reference=$1 AND j.reference=$2 AND a.attempt=1 AND b.attempt=2`,[head,peer]);
    assert.equal(rows.length,1);
    assert.equal(rows[0].retry_also_due,true);
    assert.equal(rows[0].peer_first,true);
  });
});
