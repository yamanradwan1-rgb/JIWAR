import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:https';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect, type Page } from '@playwright/test';
import { createOfficePage } from '../../apps/api/office-page.ts';
import { startServiceUpdates } from '../../apps/api/service-updates.ts';
import { activateGuest, issueGuestProof } from '../../modules/guest-access/index.ts';
import { reception } from '../../modules/stays/index.ts';
import { certificate } from '../integration/office-lab.ts';
import { withDatabase } from '../integration/database.ts';
import { seedTowels } from './towel-lab.ts';

const control=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const queue='[data-queue-item]';
const activity='[data-activity-item]';

async function post(page:Page,path:string,body:object){
  return page.evaluate(async ({path,body})=>{
    const result=await fetch('/api/v1/'+path,{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(result.status!==200)throw Error('Unexpected response');
    return result.json();
  },{path,body});
}

test('a namesake room in a different hotel and its next occupant never inherit requests or live changes',
  {timeout:90_000}, async()=>{
  await withDatabase(async db=>{
    const browser=await chromium.launch({executablePath:process.env.JIWAR_CHROMIUM,
      args:['--disable-background-networking','--disable-sync']});
    const stop:(()=>Promise<void>)[]=[];
    const faults:string[]=[];
    try{
      type Lab=Awaited<ReturnType<typeof seedTowels>>;
      // These ephemeral, loopback-only test servers deliberately have the same
      // hostname. Each identity needs its own cookie jar, not just another port.
      async function hotel(fixture:Lab){
        const {property}=fixture;
        const notices=startServiceUpdates(db.projector,property,kind=>faults.push(kind));
        const server=createServer(await certificate());
        stop.push(async()=>{
          await notices.close();
          server.closeAllConnections();
          await new Promise<void>(ok=>server.close(()=>ok()));
        });
        server.listen(0,'127.0.0.1');
        await once(server,'listening');
        const addr=server.address();
        assert.ok(addr&&typeof addr!=='string');
        const origin='https://127.0.0.1:'+addr.port;
        server.on('request',await createOfficePage({origin,property,runtime:db.runtime,
          notices,serviceDepartment:'housekeeping'}));
        async function client(proof?:string){
          const context=await browser.newContext({ignoreHTTPSErrors:true,locale:'en-GB',
            viewport:proof?{width:390,height:844}:{width:1240,height:860},serviceWorkers:'block'});
          let credential=fixture.dispatcher.cookie;
          if(proof){
            const session=await activateGuest(db.issuer,property,{locator:fixture.rooms[0].locator,proof});
            assert.ok(session.kind==='activated');
            credential='__Host-jiwar-guest='+session.handle;
          }
          const [name,value]=credential.split('=');
          assert.ok(name && value);
          await context.addCookies([{url:origin+'/',name,value,httpOnly:true,secure:true,sameSite:'Strict'}]);
          const page=await context.newPage();
          page.setDefaultTimeout(8000);
          page.on('pageerror',()=>faults.push('page'));
          let watches=0;
          await context.route('**/*',route=>{
            const url=new URL(route.request().url());
            if(url.origin!==origin || url.search){faults.push('origin');return route.abort()}
            return route.continue();
          });
          page.on('response',r=>{if(r.status()===200&&r.url().endsWith('/watch'))watches++});
          await page.goto(origin+(proof?'/guest':'/'));
          await control(page,proof?'Recent requests':'Service queue').click();
          await expect.poll(()=>watches).toBeGreaterThan(0);
          return page;
        }
        return {client};
      }
      async function submit(page:Page,operator:Page,note:string){
        await control(page,'Browse services').click();
        await control(page,'Choose Extra towels').click();
        await page.getByRole('textbox',{name:'Note for the team'}).fill(note);
        await control(page,'Review request').click();
        await control(page,'Confirm request').click();
        const item=page.locator(activity);
        await expect(item).toHaveCount(1);
        const first=(await item.locator('bdi[dir="ltr"]').allTextContents()).find(v=>v.length===36);
        assert.ok(first);
        const visible=operator.locator(queue).filter({hasText:first});
        await expect(visible).toContainText(note);
        return first;
      }
      const a=await seedTowels(db);
      const b=await seedTowels(db,'river');
      const east=await hotel(a), west=await hotel(b);
      const ga=await east.client(a.proof.proof), da=await east.client();
      const gb=await west.client(b.proof.proof), dbh=await west.client();
      const bRef=await submit(gb,dbh,'طلب خاص بالغرفة الغربية');
      const before=await post(gb,'guest/notices',{});
      const beforeDuty=await post(dbh,'staff/notices',{});
      const note='الغرفة الشرقية فقط';
      const aRef=await submit(ga,da,note);
      assert.notEqual(aRef,bRef);
      await expect(ga.locator(activity)).not.toContainText(bRef);
      await expect(da.locator(queue)).not.toContainText(bRef);
      await expect(gb.locator(activity)).not.toContainText(aRef);
      await expect(dbh.locator(queue)).not.toContainText(note);
      await expect(dbh.locator(queue)).not.toContainText(aRef);
      // Assert the wire projection separately. A client that silently hides
      // an extra field or row should not turn a server mistake into a pass.
      const peer=await post(dbh,'staff/queue',{});
      assert.ok(peer.kind==='queue'&&peer.items.length===1&&peer.items[0].reference===bRef);
      assert.ok(!JSON.stringify(peer).includes(note)&&!JSON.stringify(peer).includes(aRef));
      function deniedOnly(received:unknown,kind:'denied'|'signed_out'){
        assert.ok(JSON.stringify(received)===JSON.stringify({kind}),'expected only the refusal tag');
      }
      // References are taken from each successful guest screen only after
      // dispatch has shown them independently; they never seed another view.
      const query={reference:aRef};
      deniedOnly(await post(gb,'guest/activity',query),'denied');
      const foreign=await post(dbh,'staff/queue',query);
      assert.ok(foreign.kind==='queue'&&foreign.items.length===0&&foreign.more===false);
      assert.deepEqual(Object.keys(foreign).sort(),['asOf','items','kind','more','operations']);
      assert.ok(!JSON.stringify(foreign).includes(note)&&!JSON.stringify(foreign).includes(aRef));
      deniedOnly(await post(dbh,'staff/tasks',{...query,operationId:randomUUID(),
        expectedVersion:1,type:'assign',targetId:b.carrier.id,targetRevision:1}),'denied');
      const read=async()=>{
        const data=await reception(db.runtime,a.handle,a.property,{kind:'read',label:'101'});
        assert.ok(data.kind==='room');return data.room;
      };
      const room=await read();
      assert.ok(room.stay);
      const close=await reception(db.runtime,a.handle,a.property,{kind:'close',operationId:randomUUID(),
        roomId:room.roomId,expectedRevision:room.revision,stayId:room.stay.stayId,expectedStayRevision:room.stay.revision});
      assert.equal(close.kind,'changed');
      await expect(da.locator(queue)).toContainText('Supervisor review required');
      await expect(da.locator(queue)).not.toContainText(note);
      deniedOnly(await post(ga,'guest/notices',{}),'signed_out');
      deniedOnly(await post(ga,'guest/activity',query),'signed_out');
      const vacant=await read();
      assert.equal(vacant.stay,null);
      const arrive=await reception(db.runtime,a.handle,a.property,{kind:'arrive',operationId:randomUUID(),
        roomId:vacant.roomId,expectedRevision:vacant.revision,startsAt:null,endsAt:Date.now()+3600000});
      assert.equal(arrive.kind,'changed');
      const next=await read();
      assert.ok(next.stay&&next.stay.stayId!==room.stay.stayId&&room.locator===next.locator);
      const attemptId=randomUUID();
      const proof=await issueGuestProof(db.runtime,a.handle,a.property,{
        stayId:next.stay.stayId,expectedRevision:next.stay.revision,attemptId
      },value=>value.actorId===a.desk.id&&value.attemptId===attemptId&&value.stayId===next.stay?.stayId&&
        value.expectedRevision===next.stay.revision&&value.propertyId===a.property.propertyId&&
        value.organizationId===a.property.organizationId);
      assert.ok(proof.kind==='issued');
      const replacement=await east.client(proof.proof);
      await expect(replacement.locator(activity)).toHaveCount(0);
      const empty=await post(replacement,'guest/activity',{kind:'recent'});
      assert.ok(empty.kind==='recent'&&empty.items.length===0);
      deniedOnly(await post(replacement,'guest/activity',query),'denied');
      const newRef=await submit(replacement,da,'طلب النزيل التالي');
      assert.ok(newRef!==aRef&&newRef!==bRef);
      const now=await post(replacement,'guest/activity',{kind:'recent'});
      assert.ok(now.kind==='recent'&&now.items.length===1&&now.items[0].reference===newRef);
      for(const reply of [empty,now]){
        const body=JSON.stringify(reply);
        assert.ok(!body.includes(aRef)&&!body.includes(bRef)&&!body.includes(note));
      }
      await expect(replacement.locator(activity)).not.toContainText(aRef);
      const redacted=await post(da,'staff/queue',query);
      assert.ok(redacted.kind==='queue'&&redacted.items.length===1&&redacted.more===false);
      const item=redacted.items[0];
      assert.deepEqual(Object.keys(item).sort(),['createdAt','kind','reference','status','version']);
      assert.ok(item.kind==='review_required'&&item.reference===aRef&&item.version===1&&item.status==='new');
      assert.ok(!JSON.stringify(redacted).includes(note));
      for(const [who,route,last] of [[gb,'guest/notices',before],[dbh,'staff/notices',beforeDuty]] as const){
        assert.equal(last.kind,'snapshot');
        const current=await post(who,route,{cursor:last.cursor});
        assert.ok(current.kind==='current'&&current.cursor===last.cursor);
      }
      const counts=await db.admin.query(`SELECT count(*)::int AS total,
        count(*) FILTER(WHERE r.org_id='sea')::int AS east,
        count(*) FILTER(WHERE r.org_id='river')::int AS west,
        count(*) FILTER(WHERE e.purpose='activity' AND e.topic='guest' AND r.subject_id=e.subject_id::text
          AND e.authority=d.occupancy)::int AS own,
        count(*) FILTER(WHERE e.purpose='queue' AND e.topic=r.department_id AND e.subject_id=
          CASE WHEN r.org_id='sea' THEN $1::uuid WHEN r.org_id='river' THEN $2::uuid END)::int AS duty,
        count(*) FILTER(WHERE j.phase='processed' AND e.decision='materialized' AND e.version=1)::int AS sent,
        count(DISTINCT r.stay_id)::int AS stays, count(DISTINCT e.reference)::int AS refs
        FROM jiwar.service_requests r JOIN jiwar.service_destinations d USING(org_id,property_id,reference)
        JOIN jiwar.service_notice_jobs j USING(org_id,property_id,reference)
        JOIN jiwar.service_notice_effects e USING(org_id,property_id,reference,version)`,
        [a.dispatcher.id,b.dispatcher.id]);
      assert.deepEqual(counts.rows,[{total:6,east:4,west:2,own:3,duty:3,sent:6,stays:3,refs:3}]);
      assert.equal((await db.admin.query('SELECT count(*)::int AS n FROM jiwar.service_task_events')).rows[0].n,0);
      assert.deepEqual(faults,[]);
    }finally{await browser.close();await Promise.all(stop.map(close=>close()))}
  });
});
