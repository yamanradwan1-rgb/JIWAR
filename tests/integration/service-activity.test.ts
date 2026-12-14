import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { withDatabase } from './database.ts';
import { staff } from './office-lab.ts';
import { changeMembership } from '../../modules/staff/index.ts';
import { reception } from '../../modules/stays/index.ts';
import { issueGuestProof, activateGuest } from '../../modules/guest-access/index.ts';
import { submitGuestService, changeServiceTask, serviceAssignees, staffQueue,
  guestServiceActivity } from '../../modules/service-requests/index.ts';
import { changeProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { officeCatalog, guestCatalog } from '../../modules/services/index.ts';

type Pools = { admin: Pool; runtime: Pool; issuer: Pool; projector: Pool };
const property = { organizationId: 'sea', propertyId: 'resort' };
const unit = { ...property, departmentId: 'housekeeping' };
const neutral = { kind: 'denied' };
const title = { ar: 'مناشف', en: 'Towels' };
const note = 'منشفتان · Two towels';
const start = Date.now() - 3600000;
const end = start + 7200000;

async function publish(p: Pools, operator: string, hotel = property) {
  const profile = {title:{ar:'الواحة',en:'Oasis'},help:{ar:'الاستقبال',en:'Front desk'},
    policy:{ar:'تواصل مع الاستقبال',en:'Ask reception'},defaultLocale:'ar',currency:'JOD',
    color:'#193725',extension:'11',opens:0,closes:1440};
  const page=await changeProperty(p.runtime,operator,hotel,{kind:'publish',expectedRevision:0,profile});
  assert.ok(page.kind==='granted'&&page.value.kind==='published');
  const job=await nextPropertyRefresh(p.projector,hotel);
  assert.ok(job);
  assert.equal(await projectProperty(p.projector,hotel,job),'applied');
  const item={serviceId:'towels',title,description:{ar:'مناشف نظيفة',en:'Clean towels'},opens:0,closes:1440,
    availability:'listed',unitPriceMinor:125,currency:'JOD',maxQuantity:3};
  const published=await officeCatalog(p.runtime,operator,hotel,{kind:'publish',expectedRevision:0,item});
  assert.equal(published.kind,'published');
}

async function labRequest(p: Pools, handle: string, hotel = property) {
  const view=await guestCatalog(p.runtime,handle,hotel,{kind:'read'});
  assert.ok(view.kind==='catalog'&&view.items[0]?.status==='open');
  const draft={version:1,operationKey:randomUUID(),draftId:randomUUID(),draftRevision:1,
    serviceId:'towels',reviewRevision:view.items[0].reviewRevision,quantity:2,note};
  const submitted=await submitGuestService(p.runtime,handle,hotel,draft);
  assert.ok(submitted.kind==='created');
  assert.deepEqual(await submitGuestService(p.runtime,handle,hotel,draft),{kind:'replayed',receipt:submitted.receipt});
  return submitted.receipt.reference;
}

async function seed(p: Pools) {
  await p.admin.query(`INSERT INTO jiwar.organizations VALUES ('sea'),('river');
    INSERT INTO jiwar.properties VALUES ('sea','resort','Asia/Amman'),('river','resort','Asia/Amman'),('sea','garden','UTC')`);
  const employee = async (department: string, assign = false, accept = false, fulfill = false) => {
    const s = await staff(p.admin, p.issuer);
    if(department!=='reception') await p.admin.query(
      "UPDATE jiwar.staff_grants SET can_manage_property=false WHERE subject_id=$1 AND department_id='office'",[s.id]);
    await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_stays)
      VALUES ('sea','resort',$1,$2,1,true,$3,$4,$3,$4,$5,$6,$7,$8)`,
    [department,s.id,start,end,assign,accept,fulfill,department === 'reception']);
    const handle = s.cookie.slice(s.cookie.indexOf('=')+1);
    return {id:s.id,handle};
  };
  const desk = await employee('reception');
  const manager = await employee('housekeeping',true,true);
  const managerB = await employee('housekeeping',true,true);
  const a = await employee('housekeeping',false,false,true);
  const b = await employee('housekeeping',false,false,true);
  const off = await employee('housekeeping',false,false,true);
  await p.admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=shift_from_ms+1
    WHERE department_id='housekeeping' AND subject_id=$1`,[off.id]);
  const other = await employee('maintenance',true,true,true);
  const front = (command:unknown) => reception(p.runtime, desk.handle, property, command);
  const room = async (label:string) => {
    const v = await front({kind:'read',label}); assert.ok(v.kind==='room'); return v.room;
  };
  for (const label of ['101','102']) assert.equal((await front({kind:'register',label,operationId:randomUUID()})).kind,'changed');
  const vacant=await room('101');
  assert.equal((await front({kind:'arrive', operationId:randomUUID(),roomId:vacant.roomId,
    expectedRevision:vacant.revision,startsAt:null,endsAt:end})).kind,'changed');
  const guest = async (label='101') => {
    const current = await room(label);
    assert.ok(current.stay);
    const issued = await issueGuestProof(p.runtime,desk.handle,property,{
      attemptId:randomUUID(),stayId:current.stay.stayId,expectedRevision:current.stay.revision
    },()=>true);
    assert.ok(issued.kind==='issued');
    const result = await activateGuest(p.issuer,property,{locator:current.locator,proof:issued.proof});
    assert.ok(result.kind==='activated'); return result.handle;
  };
  const handle=await guest(), companion=await guest();
  await publish(p,desk.handle);
  const submit = () => labRequest(p,handle);
  const reference = await submit();
  return {manager,managerB,a,b,off,other,desk,front,room,guest,handle,companion,reference,submit};
}

const op=(reference:string,expectedVersion:number,type:string)=>({reference,expectedVersion,operationId:randomUUID(),type});
const assign=(ref:string,v:number,id:string)=>({...op(ref,v,'assign'),targetId:id,targetRevision:1});
const done=(ref:string,v:number)=>({...op(ref,v,'complete'),delivered:true});

async function count(admin: Pool, expected:number) {
  const { rows: [r] }=await admin.query(`
    SELECT (SELECT count(*)::int FROM jiwar.service_task_events) AS changes,
      (SELECT count(*)::int FROM jiwar.service_task_outbox) AS jobs,
      (SELECT count(*)::int FROM jiwar.service_task_events e JOIN jiwar.service_task_outbox q USING(org_id,property_id,event_id)) AS joined`);
  assert.deepEqual(r,{changes:expected,jobs:expected,joined:expected});
}

test('separate duty and assignment, original guest only, live progress, append-only events survive restart',async()=>{
  await withDatabase(async p=>{
    const {manager,a,b,handle,companion,reference,other,off}=await seed(p);
    const change=(actor:string,t:unknown)=>changeServiceTask(p.runtime,actor,unit,t);
    const timeline=()=>guestServiceActivity(p.runtime,handle,property,{reference});
    const initial=await timeline();
    assert.ok(initial.kind==='activity');
    assert.deepEqual(initial.title,title); assert.equal(initial.quantity,2);
    assert.equal(initial.totalMinor,250); assert.equal(initial.currency,'JOD');
    assert.deepEqual(initial.history.map(s=>s.status),['new']);
    assert.deepEqual(await guestServiceActivity(p.runtime,companion,property,{reference}),neutral);
    assert.deepEqual(await guestServiceActivity(p.runtime,handle,property,{reference: randomUUID()}),neutral);
    assert.equal((await guestServiceActivity(p.runtime,manager.handle,property,{reference})).kind,'signed_out');
    assert.equal((await staffQueue(p.runtime,handle,unit,{})).kind,'signed_out');
    assert.deepEqual(await serviceAssignees(p.runtime,a.handle,unit,{}),neutral);
    const roster=await serviceAssignees(p.runtime,manager.handle,unit,{});
    assert.ok(roster.kind==='assignees');
    assert.equal(roster.more,false);
    assert.deepEqual(roster.items,[a.id,b.id].sort().map(targetId=>({targetId,targetRevision:1})));
    const empty=await staffQueue(p.runtime,a.handle,unit,{});
    assert.ok(empty.kind==='queue'&&!empty.more&&empty.items.length===0);
    assert.deepEqual(await staffQueue(p.runtime,other.handle,unit,{}),neutral);
    assert.deepEqual(await staffQueue(p.runtime,manager.handle,{...unit,organizationId:'river'},{}),neutral);
    assert.deepEqual(await staffQueue(p.runtime,manager.handle,{...unit,propertyId:'garden'},{}),neutral);
    const foreign=await staffQueue(p.runtime,other.handle,{...unit,departmentId:'maintenance'},{reference});
    assert.ok(foreign.kind==='queue'&&foreign.items.length===0);
    assert.deepEqual(await change(manager.handle,assign(reference,1,off.id)),neutral);
    assert.deepEqual(await change(manager.handle,assign(reference,1,other.id)),neutral);
    const task=assign(reference,1,a.id);
    assert.deepEqual(await change(manager.handle,{...task,targetRevision:2}),{kind:'conflict'});
    assert.deepEqual(await change(manager.handle,task),{kind:'changed',reference,version:2,status:'new'});
    assert.deepEqual(await change(manager.handle,task),{kind:'replayed',reference,version:2,status:'new'});
    assert.deepEqual(await change(manager.handle,{...task,targetId:b.id}),{kind:'conflict'});
    assert.deepEqual(await change(a.handle,op(reference,2,'start')),{kind:'invalid_transition'});
    assert.deepEqual(await change(a.handle,op(reference,2,'accept')),neutral);
    const acceptance=op(reference,2,'accept');
    assert.equal((await change(manager.handle,acceptance)).kind,'changed');
    assert.deepEqual(await change(manager.handle,assign(reference,3,b.id)),{kind:'invalid_transition'});
    const accepted=await staffQueue(p.runtime,a.handle,unit,{status:'accepted'});
    assert.ok(accepted.kind==='queue'&&accepted.items[0]?.kind==='task');
    const row=accepted.items[0];
    assert.deepEqual(row.title,title);
    assert.ok(row.assignedToMe&&row.assignmentCurrent&&row.firstAcceptedAt&&row.room==='101'&&row.note===note);
    const reassign={...assign(reference,3,b.id),reason:'coverage'};
    assert.deepEqual(await change(manager.handle,reassign),{kind:'changed',reference,version:4,status:'accepted'});
    const mine=await staffQueue(p.runtime,b.handle,unit,{reference});
    assert.ok(mine.kind==='queue'&&mine.items[0]?.kind==='task');
    assert.equal(mine.items[0].firstAcceptedAt,row.firstAcceptedAt);
    assert.deepEqual(await change(a.handle,op(reference,4,'start')),neutral);
    assert.deepEqual(await change(b.handle,done(reference,4)),{kind:'invalid_transition'});
    assert.deepEqual(await change(b.handle,op(reference,4,'start')),{kind:'changed',reference,version:5,status:'in_progress'});
    const completion=done(reference,5);
    assert.deepEqual(await change(b.handle,{...completion,delivered:false}),{kind:'invalid'});
    assert.deepEqual(await change(b.handle,completion),{kind:'changed',reference,version:6,status:'completed'});
    await count(p.admin,5);
    const open=await staffQueue(p.runtime,manager.handle,unit,{});
    assert.ok(open.kind==='queue'&&open.items.length===0&&!open.more);
    const past=await staffQueue(p.runtime,manager.handle,unit,{reference});
    assert.ok(past.kind==='queue'&&past.items[0]?.status==='completed');
    assert.deepEqual(await change(manager.handle,op(reference,6,'accept')),{kind:'invalid_transition'});
    const audit=await p.admin.query(`SELECT version,actor_id,previous_assignee,assigned_to,reason,state,first_accepted_at_ms
      FROM jiwar.service_task_events ORDER BY version`);
    assert.deepEqual(audit.rows.map(v=>Number(v.version)),[2,3,4,5,6]);
    assert.deepEqual(audit.rows.map(v=>v.actor_id),[manager.id,manager.id,manager.id,b.id,b.id]);
    assert.deepEqual(audit.rows.map(v=>v.state),['new','accepted','accepted','in_progress','completed']);
    const reassigned=audit.rows[2];
    assert.equal(reassigned.previous_assignee,a.id);
    assert.equal(reassigned.assigned_to,b.id);
    assert.equal(reassigned.reason,'coverage');
    assert.deepEqual(audit.rows.slice(1).map(v=>Number(v.first_accepted_at_ms)),Array(4).fill(row.firstAcceptedAt));
    const next=await p.restart();
    assert.deepEqual(await changeServiceTask(next.runtime,b.handle,unit,completion),
      {kind:'replayed',reference,version:6,status:'completed'});
    const final=await guestServiceActivity(next.runtime,handle,property,{reference});
    assert.ok(final.kind==='activity'&&final.status==='completed'&&final.version===6);
    assert.deepEqual(final.history.map(e=>e.status),['new','accepted','in_progress','completed']);
    assert.equal(final.history[1]?.at,row.firstAcceptedAt);
    for(const e of final.history) assert.deepEqual(Object.keys(e).sort(),['at','status']);
    for(const privateValue of [b.id,a.id,manager.id,note,'coverage']) assert.equal(JSON.stringify(final).includes(privateValue),false);
    await count(next.admin,5);
  });
});

test('bounded lookups and competing dispatchers converge on a single ordered history per request',async()=>{
  await withDatabase(async p=>{
    const {manager,managerB,a,b,reference,submit}=await seed(p);
    const change=(handle:string,task:unknown)=>changeServiceTask(p.runtime,handle,unit,task);
    const refs=[reference];
    for (let i=1;i<10;i++) refs.push(await submit());
    const first=await serviceAssignees(p.runtime,manager.handle,unit,{limit:1});
    assert.ok(first.kind==='assignees'&&first.more&&first.items[0]);
    const second=await serviceAssignees(p.runtime,manager.handle,unit,{limit:1,afterId:first.items[0].targetId});
    assert.ok(second.kind==='assignees'&&!second.more&&second.items[0]);
    assert.deepEqual([first.items[0].targetId,second.items[0].targetId],[a.id,b.id].sort());
    const listed:string[]=[];
    let before: {createdAt:number;reference:string}|undefined;
    for(let i=0;i<4;i++) {
      const page=await staffQueue(p.runtime,manager.handle,unit,{limit:3,status:'new',...(before?{before}:{})});
      assert.ok(page.kind==='queue'&&page.more===(i!==3));
      const last=page.items.at(-1);assert.ok(last);
      listed.push(...page.items.map(item=>item.reference));
      before={createdAt:last.createdAt,reference:last.reference};
    }
    const ordered=await p.admin.query('SELECT reference FROM jiwar.service_requests ORDER BY created_at_ms DESC,reference DESC');
    assert.deepEqual(listed,ordered.rows.map(r=>r.reference));
    for(const ref of refs) {
      const race=await Promise.all([change(manager.handle,assign(ref,1,a.id)),change(managerB.handle,assign(ref,1,b.id))]);
      const target=race[0].kind==='changed'?a:b;
      const lost=race.find(v=>v.kind==='stale');
      assert.deepEqual(lost,{kind:'stale',version:2,assignedTo:target.id});
      assert.equal(race.filter(v=>v.kind==='changed').length,1);
      const acceptance=op(ref,2,'accept');
      const actions=[acceptance,op(ref,3,'start'),done(ref,4)];
      for(const task of actions) {
        const actor=task.type==='accept'?manager.handle:target.handle;
        const repeated=await Promise.all([change(actor,task),change(actor,task)]);
        assert.deepEqual(repeated.map(r=>r.kind).sort(),['changed','replayed']);
      }
    }
    await count(p.admin,40);
    const remaining=await staffQueue(p.runtime,manager.handle,unit,{status:'new'});
    assert.ok(remaining.kind==='queue'&&remaining.items.length===0);
    const page=await staffQueue(p.runtime,manager.handle,unit,{status:'completed'});
    assert.ok(page.kind==='queue'&&page.items.length===10&&page.items.every(t=>t.version===5));
  });
});

test('acceptance can precede assignment; changed membership invalidates delivery rather than resuming automatically',async()=>{
  await withDatabase(async p=>{
    const {manager,a,b,desk,reference,handle}=await seed(p);
    const change=(actor:string,t:unknown)=>changeServiceTask(p.runtime,actor,unit,t);
    await p.admin.query("UPDATE jiwar.staff_grants SET can_manage_staff=true WHERE subject_id=$1 AND department_id='office'",[desk.id]);
    const shift=(targetId:string)=>changeMembership(p.runtime,desk.handle,property,{
      kind:'change',departmentId:'housekeeping',targetId,expectedRevision:1,role:'attendant',
      reason:'coverage',shiftFrom:start+1,shiftUntil:end
    });
    assert.equal((await change(manager.handle,op(reference,1,'accept'))).kind,'changed');
    assert.equal((await change(manager.handle,assign(reference,2,a.id))).kind,'changed');
    assert.equal((await shift(a.id)).kind,'changed');
    const own=await staffQueue(p.runtime,a.handle,unit,{});
    assert.ok(own.kind==='queue'&&own.items.length===0);
    assert.deepEqual(await change(a.handle,op(reference,3,'start')),neutral);
    const pending=await staffQueue(p.runtime,manager.handle,unit,{});
    assert.ok(pending.kind==='queue'&&pending.items[0]?.kind==='task'&&!pending.items[0].assignmentCurrent);
    const next={...assign(reference,3,b.id),reason:'rotation'};
    assert.equal((await change(manager.handle,next)).kind,'changed');
    assert.equal((await change(b.handle,op(reference,4,'start'))).kind,'changed');
    assert.equal((await shift(b.id)).kind,'changed');
    assert.deepEqual(await change(b.handle,done(reference,5)),neutral);
    const review=await staffQueue(p.runtime,manager.handle,unit,{});
    assert.ok(review.kind==='queue'&&review.items[0]?.kind==='review_required');
    assert.deepEqual(Object.keys(review.items[0]).sort(),['createdAt','kind','reference','status','version']);
    assert.deepEqual(await change(manager.handle,{...assign(reference,5,a.id),targetRevision:2,reason:'leave'}),
      {kind:'review_required'});
    const current=await guestServiceActivity(p.runtime,handle,property,{reference});
    assert.ok(current.kind==='activity'&&current.status==='in_progress');
    await count(p.admin,4);
  });
});

test('locator rotation preserves an admitted guest; transfer, return to original room and next arrival never inherit delivery',async()=>{
  await withDatabase(async p=>{
    const {manager,a,reference,front,room,handle,guest}=await seed(p);
    const change=(actor:string,t:unknown)=>changeServiceTask(p.runtime,actor,unit,t);
    const inspect=(guestHandle:string)=>guestServiceActivity(p.runtime,guestHandle,property,{reference});
    const original=await room('101');
    assert.equal((await front({kind:'rotate',operationId:randomUUID(),roomId:original.roomId,
      expectedRevision:original.revision})).kind,'changed');
    assert.notEqual((await room('101')).locator,original.locator);
    assert.equal((await inspect(handle)).kind,'activity');
    assert.equal((await change(manager.handle,assign(reference,1,a.id))).kind,'changed');
    assert.equal((await change(manager.handle,op(reference,2,'accept'))).kind,'changed');
    assert.equal((await change(a.handle,op(reference,3,'start'))).kind,'changed');
    const occupancy=async(label:string)=>{
      const current=await room(label);
      assert.ok(current.stay);
      return {roomId:current.roomId,expectedRevision:current.revision,stayId:current.stay.stayId,
        expectedStayRevision:current.stay.revision};
    };
    const inspectStale=async()=>{
      assert.deepEqual(await change(a.handle,done(reference,4)),{kind:'review_required'});
      const q=await staffQueue(p.runtime,manager.handle,unit,{reference});
      assert.ok(q.kind==='queue'&&q.items[0]?.kind==='review_required');
      assert.deepEqual(Object.keys(q.items[0]).sort(),['createdAt','kind','reference','status','version']);
      assert.deepEqual(await inspect(handle),{kind:'signed_out'});
      assert.deepEqual(await guestServiceActivity(p.runtime,handle,property,{kind:'recent'}),{kind:'signed_out'});
    };
    for(const [from,to] of [['101','102'],['102','101']] as const) {
      const dest=await room(to);
      assert.equal((await front({kind:'transfer',operationId:randomUUID(),...await occupancy(from),
        destinationId:dest.roomId,destinationRevision:dest.revision})).kind,'changed');
      await inspectStale();
      assert.deepEqual(await inspect(await guest(to)),neutral);
    }
    assert.equal((await front({kind:'close',operationId:randomUUID(),...await occupancy('101')})).kind,'changed');
    const empty=await room('101');
    assert.equal((await front({kind:'arrive',operationId:randomUUID(),roomId:empty.roomId,expectedRevision:empty.revision,
      startsAt:null,endsAt:end})).kind,'changed');
    await inspectStale();
    const newGuest=await guest();
    assert.deepEqual(await inspect(newGuest),neutral);
    const fresh=await guestServiceActivity(p.runtime,newGuest,property,{kind:'recent'});
    assert.ok(fresh.kind==='recent'&&!fresh.more&&fresh.items.length===0);
    await count(p.admin,3);
  });
});

async function dropNextReply(pool: Pool) {
  const client=await pool.connect();
  const query=client.query.bind(client);
  let commits=0;
  client.query=new Proxy(client.query,{
    apply(target,self,args){
      if(args[0]!=='COMMIT')return Reflect.apply(target,self,args);
      commits++;
      return query('COMMIT').then(()=>{throw Object.assign(new Error('lost response'),{code:'EPIPE'});});
    }
  });
  client.release();
  return ()=>commits;
}

test('outbox write failure rolls back a change, lost commit reply reconciles once, edited intent conflicts',async()=>{
  await withDatabase(async p=>{
    const {manager,a,reference}=await seed(p);
    const command=assign(reference,1,a.id);
    const send=()=>changeServiceTask(p.runtime,manager.handle,unit,command);
    await p.admin.query('ALTER TABLE jiwar.service_task_outbox ADD CONSTRAINT fixture CHECK (false)');
    assert.deepEqual(await send(),{kind:'unavailable'});
    await count(p.admin,0);
    await p.admin.query('ALTER TABLE jiwar.service_task_outbox DROP CONSTRAINT fixture');
    const commits=await dropNextReply(p.runtime);
    assert.deepEqual(await send(),{kind:'unknown'});
    assert.equal(commits(),1);
    await count(p.admin,1);
    assert.deepEqual(await send(),{kind:'replayed',reference,version:2,status:'new'});
    assert.deepEqual(await changeServiceTask(p.runtime,manager.handle,unit,{...command,expectedVersion:2}),{kind:'conflict'});
    await count(p.admin,1);
    await p.admin.query("UPDATE jiwar.staff_grants SET active=false WHERE department_id='housekeeping' AND subject_id=$1",[manager.id]);
    assert.deepEqual(await send(),neutral);
    await count(p.admin,1);
  },{max:1});
});

test('real waits never extend a shift; a queued assignment rechecks its target and a completion rechecks its operator',async()=>{
  await withDatabase(async p=>{
    const {a,b,manager,reference,handle}=await seed(p);
    const change=(h:string,t:unknown)=>changeServiceTask(p.runtime,h,unit,t);
    async function afterExpiry(id:string,task:()=>Promise<{kind:string}>) {
      const holder=await p.admin.connect();
      try {
        await holder.query('BEGIN');
        await holder.query("SELECT 1 FROM jiwar.stays WHERE org_id='sea' AND property_id='resort' FOR UPDATE");
        await p.admin.query(`UPDATE jiwar.staff_grants
          SET shift_until_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint+450
          WHERE subject_id=$1 AND department_id='housekeeping'`,[id]);
        const result=task();
        const limit=Date.now()+700;
        while (!(await holder.query(`SELECT 1 FROM pg_stat_activity
          WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))`)).rowCount) {
          assert.ok(Date.now()<limit,'expected the real stay lock');
          await holder.query('SELECT pg_sleep(0.005)');
        }
        await holder.query('SELECT pg_sleep(0.5)');
        await holder.query('COMMIT');
        assert.deepEqual(await result,neutral);
      } finally {
        await holder.query('ROLLBACK');
        holder.release();
      }
    }
    await afterExpiry(a.id,()=>change(manager.handle,assign(reference,1,a.id)));
    await count(p.admin,0);
    assert.equal((await change(manager.handle,assign(reference,1,b.id))).kind,'changed');
    assert.equal((await change(manager.handle,op(reference,2,'accept'))).kind,'changed');
    assert.equal((await change(b.handle,op(reference,3,'start'))).kind,'changed');
    await afterExpiry(b.id,()=>change(b.handle,done(reference,4)));
    const current=await guestServiceActivity(p.runtime,handle,property,{reference});
    assert.ok(current.kind==='activity'&&current.status==='in_progress');
    const review=await staffQueue(p.runtime,manager.handle,unit,{reference});
    assert.ok(review.kind==='queue'&&review.items[0]?.kind==='review_required');
    await count(p.admin,3);
  });
});

test('different requests cannot consume the same staff operation; incomplete source history is never invented',async()=>{
  await withDatabase(async p=>{
    const {manager,a,reference,submit,handle}=await seed(p);
    const second=await submit();
    const choose=assign(reference,1,a.id);
    const race=await Promise.all([reference,second].map(ref=>
      changeServiceTask(p.runtime,manager.handle,unit,{...choose,reference:ref})));
    assert.deepEqual(race.map(r=>r.kind).sort(),['changed','conflict']);
    await count(p.admin,1);
    const untouched=race[0]?.kind==='changed'?second:reference;
    await p.admin.query(`WITH old AS (SELECT event_id FROM jiwar.service_history WHERE reference=$1)
      DELETE FROM jiwar.service_outbox WHERE event_id IN (SELECT event_id FROM old)`,[untouched]);
    await p.admin.query('DELETE FROM jiwar.service_history WHERE reference=$1',[untouched]);
    assert.deepEqual(await guestServiceActivity(p.runtime,handle,property,{reference:untouched}),neutral);
    const q=await staffQueue(p.runtime,manager.handle,unit,{reference:untouched});
    assert.ok(q.kind==='queue'&&q.items[0]?.kind==='review_required');
    assert.deepEqual(await changeServiceTask(p.runtime,manager.handle,unit,op(untouched,1,'accept')),
      {kind:'review_required'});
    await count(p.admin,1);
  });
});

test('a fresh current device can recover a lost submission from only its latest twenty public items',async()=>{
  await withDatabase(async p=>{
    const {manager,handle,companion,submit}=await seed(p);
    for(let i=0;i<19;i++) await submit();
    const menu=await guestCatalog(p.runtime,handle,property,{kind:'read'});
    assert.ok(menu.kind==='catalog'&&menu.items[0]);
    const intent={version:1,operationKey:randomUUID(),draftId:randomUUID(),draftRevision:1,
      serviceId:'towels',reviewRevision:menu.items[0].reviewRevision,quantity:3,note};
    const commits=await dropNextReply(p.runtime);
    assert.deepEqual(await submitGuestService(p.runtime,handle,property,intent),{kind:'unknown'});
    assert.equal(commits(),1);
    const next=await p.restart();
    const recent=(actor:string)=>guestServiceActivity(next.runtime,actor,property,{kind:'recent'});
    const peer=await recent(companion);
    assert.ok(peer.kind==='recent'&&!peer.more&&peer.items.length===0);
    const list=await recent(handle);
    assert.ok(list.kind==='recent'&&list.more&&list.items.length===20);
    const {rows}=await next.admin.query('SELECT reference,created_at_ms FROM jiwar.service_requests ORDER BY created_at_ms DESC,reference DESC');
    assert.equal(rows.length,21);
    assert.deepEqual(list.items,rows.slice(0,20).map((r,i)=>({
      reference:r.reference,title,quantity:i===0?3:2,status:'new',createdAt:Number(r.created_at_ms)
    })));
    const latest=list.items[0]; assert.ok(latest);
    assert.equal((await changeServiceTask(next.runtime,manager.handle,unit,op(latest.reference,1,'accept'))).kind,'changed');
    const active=await recent(handle);
    assert.ok(active.kind==='recent'&&active.items[0]?.status==='accepted');
    const located=await guestServiceActivity(next.runtime,handle,property,{reference:latest.reference});
    assert.ok(located.kind==='activity'&&located.quantity===3&&located.status==='accepted');
    const replay=await submitGuestService(next.runtime,handle,property,intent);
    assert.ok(replay.kind==='replayed'&&replay.receipt.reference===latest.reference&&replay.receipt.status==='new');
    assert.equal((await next.admin.query('SELECT 1 FROM jiwar.service_requests')).rowCount,21);
  },{max:1});
});

test('two live hotels with room 101 and shared employee assignments do not mix guests, queues or operations',async()=>{
  await withDatabase(async p=>{
    const {desk,manager,a,handle,reference}=await seed(p);
    const hotel={organizationId:'river',propertyId:'resort'};
    const team={...hotel,departmentId:unit.departmentId};
    // A staff account may be independently authorized in both hotels.
    await p.admin.query(`INSERT INTO jiwar.staff_grants(org_id,property_id,department_id,subject_id,revision,active,
      valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_property,can_manage_stays)
      SELECT 'river',property_id,department_id,subject_id,revision,active,
        valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_assign,can_accept,can_fulfill,can_manage_property,can_manage_stays
      FROM jiwar.staff_grants WHERE org_id='sea' AND subject_id=ANY($1::uuid[])`,[[desk.id,manager.id,a.id]]);
    const front=(raw:unknown)=>reception(p.runtime,desk.handle,hotel,raw);
    assert.equal((await front({kind:'register',operationId:randomUUID(),label:'101'})).kind,'changed');
    const empty=await front({kind:'read',label:'101'});assert.ok(empty.kind==='room');
    assert.equal((await front({kind:'arrive',operationId:randomUUID(),roomId:empty.room.roomId,
      expectedRevision:empty.room.revision,startsAt:null,endsAt:end})).kind,'changed');
    const occupied=await front({kind:'read',label:'101'});assert.ok(occupied.kind==='room'&&occupied.room.stay);
    const grant=await issueGuestProof(p.runtime,desk.handle,hotel,{
      stayId:occupied.room.stay.stayId,attemptId:randomUUID(),expectedRevision:occupied.room.stay.revision
    },()=>true);
    assert.ok(grant.kind==='issued');
    const visitor=await activateGuest(p.issuer,hotel,{proof:grant.proof,locator:occupied.room.locator});
    assert.ok(visitor.kind==='activated');
    await publish(p,desk.handle,hotel);
    const second=await labRequest(p,visitor.handle,hotel);
    assert.notEqual(second,reference);
    for(const [scope,mine,theirs,guest] of [[unit,reference,second,handle],[team,second,reference,visitor.handle]] as const) {
      const q=await staffQueue(p.runtime,manager.handle,scope,{});
      assert.ok(q.kind==='queue'&&q.items.length===1&&q.items[0]?.reference===mine);
      const hidden=await staffQueue(p.runtime,manager.handle,scope,{reference:theirs});
      assert.ok(hidden.kind==='queue'&&hidden.items.length===0);
      assert.deepEqual(await changeServiceTask(p.runtime,manager.handle,scope,assign(theirs,1,a.id)),neutral);
      assert.deepEqual(await guestServiceActivity(p.runtime,guest,scope,{reference:theirs}),neutral);
      const recent=await guestServiceActivity(p.runtime,guest,scope,{kind:'recent'});
      assert.ok(recent.kind==='recent'&&recent.items.length===1&&recent.items[0]?.reference===mine);
    }
    const change=assign(reference,1,a.id);
    const results=await Promise.all([changeServiceTask(p.runtime,manager.handle,unit,change),
      changeServiceTask(p.runtime,manager.handle,team,{...change,reference:second})]);
    assert.deepEqual(results.map(r=>r.kind),['changed','changed']);
    await count(p.admin,2);
  });
});
