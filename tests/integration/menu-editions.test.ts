import test from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { changeProperty, readProperty, nextPropertyRefresh, projectProperty } from '../../modules/properties/index.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import { withDatabase } from './database.ts';
import { detail, kitchen, line, list, menuEditor, menuHotel, token, type MenuLab } from './menu-lab.ts';
import { editorMenus, guestMenus, publishMenu, checkMenuLine } from '../../modules/menus/index.ts';
import type { MenuEditionV1 } from '../../packages/contracts/src/dining.ts';

type Hotel = Awaited<ReturnType<typeof menuHotel>>;
async function editor(p:MenuLab,h:Hotel,handle=token(h.editor)) {
  const page=await editorMenus(p.runtime,handle,h.property,list);
  assert.ok(page.kind==='venues');
  assert.ok(page.expiresAt>page.serverNow && page.expiresAt<=page.serverNow+30000);
  assert.equal(page.version,1);
  assert.equal(page.timeZone,'Asia/Amman');
  assert.match(page.editorContext,/^[a-f0-9]{64}$/);
  const condition='"'+page.editorContext+'"';
  const save=(menu:MenuEditionV1,expectedRevision:number,tag=condition)=>
    publishMenu(p.runtime,handle,h.property,{kind:'publish',expectedRevision,menu},tag);
  return {page,condition,save};
}
async function menu(p:MenuLab,h:Hotel,who=h.guest) {
  const page=await guestMenus(p.runtime,who,h.property,detail);
  assert.ok(page.kind==='menu');
  assert.equal(page.menu.venueId,'terrace');
  assert.ok(page.expiresAt>page.serverNow && page.expiresAt<=page.serverNow+30000);
  return page;
}

test('authorized whole venue changes, localized options and a read-only selection, not an order', async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p);
    const {page,condition,save}=await editor(p,h);
    assert.deepEqual(page.venues,[]);
    assert.equal(page.currency,'JOD');
    const empty=await guestMenus(p.runtime,h.guest,h.property,list);
    assert.ok(empty.kind==='venues');
    assert.deepEqual(empty.venues,[]);
    assert.deepEqual(await editorMenus(p.runtime,token(h.editor),h.property,detail),{kind:'missing'});
    assert.deepEqual(await save(kitchen(),0,'*'),{kind:'invalid'});
    assert.deepEqual(await save(kitchen(),0),{kind:'published',revision:1});
    assert.deepEqual(await save(kitchen(),0),{kind:'conflict',revision:1});
    const current=await editorMenus(p.runtime,token(h.editor),h.property,detail);
    assert.ok(current.kind==='edition');
    assert.equal('"'+current.editorContext+'"',condition);
    assert.deepEqual(current.menu,kitchen());
    const venues=await guestMenus(p.runtime,h.guest,h.property,list);
    assert.ok(venues.kind==='venues');
    assert.deepEqual(venues.venues,[{venueId:'terrace',title:kitchen().title,cuisine:kitchen().cuisine,
      description:kitchen().description,opens:0,closes:1440,status:'open'}]);
    const selected=await menu(p,h);
    const item=selected.menu.categories[0]!.items[0]!;
    assert.deepEqual(item.dietary,{en:'Contains wheat',ar:'تحتوي على القمح'});
    assert.equal(item.unitPriceMinor,3500);
    assert.equal(item.groups[0]!.choices[0]!.unitPriceMinor,750);
    assert.equal(item.groups[0]!.choices[0]!.title.ar,'دبس التمر');
    const selection=line(selected.reviewRevision);
    const check=(raw:unknown)=>checkMenuLine(p.runtime,h.guest,h.property,raw);
    assert.deepEqual(await check(selection),{kind:'available',selection});
    for(const options of [[],[{...selection.options[0],choiceId:'lemon'}],[{...selection.options[0],quantity:2}]]){
      assert.deepEqual(await check({...selection,options}),{kind:'invalid'});
    }
    assert.deepEqual(await save({...kitchen(),availability:'paused'},1),{kind:'published',revision:2});
    assert.equal((await menu(p,h)).menu.status,'paused');
    assert.deepEqual(await check(selection),{kind:'review_required'});
    assert.deepEqual(await check(line((await menu(p,h)).reviewRevision)),{kind:'unavailable'});
    assert.deepEqual(await save({...kitchen(),availability:'hidden'},2),{kind:'published',revision:3});
    assert.deepEqual(await guestMenus(p.runtime,h.guest,h.property,detail),{kind:'not_offered'});
    const none=await guestMenus(p.runtime,h.guest,h.property,list);
    assert.ok(none.kind==='venues' && !none.venues.length);
    assert.equal((await editor(p,h)).page.venues[0]!.revision,3);
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.service_requests')).rows[0].count,'0');
    assert.deepEqual((await p.admin.query(`SELECT revision,editor_id,subject_version,membership_revision,
      appointment_revision,profile_revision FROM jiwar.menu_editions ORDER BY revision`)).rows,
    ['1','2','3'].map(revision=>({revision,editor_id:h.editor.id,subject_version:'1',
      membership_revision:'1',appointment_revision:'1',profile_revision:'1'})));
  });
});

test('same venue id across hotels: no authority or review is portable',async()=>{
  await withDatabase(async p=>{
    const a=await menuHotel(p),b=await menuHotel(p,'river');
    const ea=await editor(p,a),eb=await editor(p,b);
    assert.deepEqual(await ea.save(kitchen(),0,eb.condition),{kind:'changed_context'});
    assert.deepEqual(await ea.save(kitchen(),0),{kind:'published',revision:1});
    assert.deepEqual(await eb.save(kitchen(9200),0),{kind:'published',revision:1});
    assert.deepEqual(await editorMenus(p.runtime,token(a.editor),b.property,detail),{kind:'denied'});
    assert.deepEqual(await guestMenus(p.runtime,a.guest,b.property,list),{kind:'signed_out'});
    for(const noneditor of [a.desk,a.dispatcher,a.carrier]){
      assert.deepEqual(await editorMenus(p.runtime,token(noneditor),a.property,list),{kind:'denied'});
      assert.deepEqual(await publishMenu(p.runtime,token(noneditor),a.property,
        {kind:'publish',menu:kitchen(),expectedRevision:1},ea.condition),{kind:'denied'});
    }
    const single=await menuEditor(p,'sea',false);
    assert.deepEqual(await editorMenus(p.runtime,token(single),a.property,list),{kind:'step_up'});
    const another=await a.another();
    const own=await menu(p,a),peer=await menu(p,b),other=await menu(p,a,another);
    assert.equal(peer.menu.categories[0]!.items[0]!.unitPriceMinor,9200);
    assert.notEqual(own.reviewRevision,other.reviewRevision);
    assert.notEqual(own.reviewRevision,peer.reviewRevision);
    assert.deepEqual(await checkMenuLine(p.runtime,a.guest,a.property,line(peer.reviewRevision)),{kind:'review_required'});
    assert.deepEqual(await checkMenuLine(p.runtime,another,a.property,line(own.reviewRevision)),{kind:'review_required'});
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'2');
  },{max:1});
});

type OfferState='listed'|'hidden'|'paused'|'out_of_stock';
function variant(price:number,extra:number,state:OfferState='listed',option:OfferState='listed'):MenuEditionV1 {
  const venue=kitchen(price);
  const category=venue.categories[0]!;
  const item=category.items[0]!;
  const group=item.groups[0]!;
  const choice=group.choices[0]!;
  return {...venue,categories:[{...category,items:[{...item,availability:state,
    groups:[{...group,choices:[{...choice,availability:option,unitPriceMinor:extra}]}]}]}]};
}

test('two editors race each complete edition from first publication; both diners must review new prices',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p);
    const second=await menuEditor(p);
    const a=await editor(p,h),b=await editor(p,h,token(second));
    const firstGuest=h.guest,secondGuest=await h.another();
    const users=[firstGuest,secondGuest];
    const winners=[];
    const check=(guest:string,review:string)=>checkMenuLine(p.runtime,guest,h.property,line(review));
    for(let n=0;n<10;n++) {
      const left=variant(3700+n,850+n),right=variant(4200+n,750+n);
      const old=n===0?[]:await Promise.all(users.map(g=>menu(p,h,g)));
      const [ra,rb]=await Promise.all([a.save(left,n),b.save(right,n)]);
      const success={kind:'published',revision:n+1};
      const conflict={kind:'conflict',revision:n+1};
      const won=ra.kind==='published';
      assert.deepEqual([ra,rb],won?[success,conflict]:[conflict,success]);
      const accepted=won?left:right;
      winners.push({revision:String(n+1),editor_id:won?h.editor.id:second.id,menu:accepted});
      for(const [i,guest] of users.entries()) {
        if(old[i]) assert.deepEqual(await check(guest,old[i]!.reviewRevision),{kind:'review_required'});
        const current=await menu(p,h,guest),item=current.menu.categories[0]!.items[0]!;
        assert.deepEqual([item.unitPriceMinor,item.groups[0]!.choices[0]!.unitPriceMinor],
          won?[3700+n,850+n]:[4200+n,750+n]);
        assert.equal((await check(guest,current.reviewRevision)).kind,'available');
      }
    }
    assert.deepEqual((await p.admin.query('SELECT revision,editor_id,menu FROM jiwar.menu_editions ORDER BY revision')).rows,winners);
    let revision=10;
    for(const [state,option,expected] of [
      ['listed','paused','option_unavailable'],['listed','out_of_stock','option_unavailable'],
      ['listed','hidden','option_unavailable'],['out_of_stock','listed','out_of_stock'],
      ['paused','listed','paused'],['hidden','listed',null]
    ] as const) {
      assert.deepEqual(await a.save(variant(3900,800,state,option),revision),{kind:'published',revision:++revision});
      for(const guest of users) {
        const current=await menu(p,h,guest),item=current.menu.categories[0]?.items[0];
        assert.equal(item?.status??null,expected);
        assert.deepEqual(await check(guest,current.reviewRevision),{kind:expected?'unavailable':'invalid'});
      }
    }
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.service_requests')).rows[0].count,'0');
  });
});

async function loseOnce(pool:Pool) {
  const client=await pool.connect();
  const original=client.query;
  let dropped=0;
  client.query=new Proxy(original,{
    apply(target,self,args) {
      if(args[0]!=='COMMIT') return Reflect.apply(target,self,args);
      client.query=original;
      return client.query('COMMIT').then(()=>{
        dropped++;
        throw Object.assign(new Error('lost reply'),{code:'EPIPE'});
      });
    }
  });
  client.release();
  return ()=>dropped;
}

test('atomic pointer, uncertain commit, fresh read after restart and no implicit media approval',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p),a=await editor(p,h);
    assert.deepEqual(await a.save({...kitchen(),image:{key:'unapproved',alt:{ar:'صورة',en:'Image'}}},0),{kind:'invalid'});
    await p.admin.query('ALTER TABLE jiwar.menu_heads ADD CONSTRAINT lab_reject CHECK(false)');
    assert.deepEqual(await a.save(kitchen(),0),{kind:'unavailable'});
    for(const rel of ['menu_heads','menu_editions']) {
      assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.'+rel)).rows[0].count,'0');
      const acl=await p.admin.query(`SELECT rolname FROM pg_roles WHERE rolname IN
        ('jiwar_runtime','jiwar_projector','jiwar_authenticator') AND
        has_table_privilege(rolname,$1,'SELECT,INSERT,UPDATE,DELETE')`,['jiwar.'+rel]);
      assert.deepEqual(acl.rows,[]);
    }
    await p.admin.query('ALTER TABLE jiwar.menu_heads DROP CONSTRAINT lab_reject');
    const lost=await loseOnce(p.runtime);
    assert.deepEqual(await a.save(kitchen(),0),{kind:'unknown'});
    assert.equal(lost(),1);
    const next=await p.restart();
    const found=await editorMenus(next.runtime,token(h.editor),h.property,detail);
    assert.ok(found.kind==='edition' && found.revision===1);
    assert.deepEqual(found.menu,kitchen());
    const recovered=await editor(next,h);
    assert.equal(recovered.condition,a.condition);
    assert.deepEqual(await recovered.save(kitchen(),0),{kind:'conflict',revision:1});
    assert.equal((await next.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'1');
    assert.equal((await menu(next,h)).menu.status,'open');
  },{max:1});
});

test('venue cap counts hidden heads; two final candidates cannot both reserve a slot',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p);
    const a=await editor(p,h),b=await editor(p,h,token(await menuEditor(p)));
    for(let n=0;n<23;n++) assert.equal((await a.save({...kitchen(1000,'venue-'+n),availability:'hidden'},0)).kind,'published');
    const results=await Promise.all([a.save(kitchen(3000,'east'),0),b.save(kitchen(4000,'west'),0)]);
    assert.deepEqual(results.map(r=>r.kind).sort(),['capacity','published']);
    assert.equal((await editor(p,h)).page.venues.length,24);
    const directory=await guestMenus(p.runtime,h.guest,h.property,list);
    assert.ok(directory.kind==='venues' && directory.venues.length===1);
    assert.deepEqual(await a.save(kitchen(1100,'venue-0'),1),{kind:'published',revision:2});
    assert.deepEqual(await a.save(kitchen(),0),{kind:'capacity'});
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'25');
  });
});

test('context is bound to the admitted target, identity session and appointment generation',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p),a=await editor(p,h);
    const target={...h.property};
    const pending=editorMenus(p.runtime,token(h.editor),target,list);
    Object.assign(target,{organizationId:'river'});
    const selected=await pending;
    assert.ok(selected.kind==='venues');
    assert.equal(selected.editorContext,a.page.editorContext);
    const session=await establishStaffSession(p.issuer,async()=>({
      issuer:'local-test',subject:h.editor.id,verificationId:randomUUID(),audience:'staff',
      assurance:'mfa',verifiedAt:Date.now()-100,expiresAt:Date.now()+3600000
    }));
    assert.ok(session.kind==='issued');
    const newer=await editor(p,h,session.handle);
    assert.notEqual(newer.condition,a.condition);
    assert.deepEqual(await newer.save(kitchen(),0,a.condition),{kind:'changed_context'});
    await p.admin.query('UPDATE jiwar.menu_editors SET active=false,appointment_revision=2');
    assert.deepEqual(await newer.save(kitchen(),0),{kind:'denied'});
    await p.admin.query('UPDATE jiwar.menu_editors SET active=true,appointment_revision=3');
    assert.deepEqual(await newer.save(kitchen(),0),{kind:'changed_context'});
    const eligible=await editor(p,h,session.handle);
    assert.deepEqual(await eligible.save(kitchen(),0),{kind:'published',revision:1});
    assert.deepEqual((await p.admin.query('SELECT revision,appointment_revision FROM jiwar.menu_editions')).rows,
      [{revision:'1',appointment_revision:'3'}]);
  });
});

test('only an effective hotel currency change applies, then the editor must reprice, never convert implicitly',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p),a=await editor(p,h);
    assert.equal((await a.save(kitchen(),0)).kind,'published');
    const view=await menu(p,h);
    const first=await readProperty(p.runtime,h.handle,h.property);
    assert.ok(first.kind==='granted' && first.value && first.value.revision===1);
    const update=await changeProperty(p.runtime,h.handle,h.property,
      {kind:'publish',expectedRevision:1,profile:{...first.value.profile,currency:'USD'}});
    assert.ok(update.kind==='granted' && update.value.kind==='published');
    assert.equal((await menu(p,h)).reviewRevision,view.reviewRevision);
    assert.equal((await editor(p,h)).condition,a.condition);
    const refresh=await nextPropertyRefresh(p.projector,h.property);
    assert.ok(refresh);
    assert.equal(await projectProperty(p.projector,h.property,refresh),'applied');
    assert.deepEqual(await guestMenus(p.runtime,h.guest,h.property,detail),{kind:'not_offered'});
    const page=await guestMenus(p.runtime,h.guest,h.property,list);
    assert.ok(page.kind==='venues' && page.currency==='USD' && page.venues.length===0);
    const checked=()=>checkMenuLine(p.runtime,h.guest,h.property,line(view.reviewRevision));
    assert.deepEqual(await checked(),{kind:'unavailable'});
    assert.deepEqual(await a.save(kitchen(),1),{kind:'changed_context'});
    const b=await editor(p,h);
    assert.equal(b.page.currency,'USD');
    assert.equal(b.page.venues[0]?.currency,'JOD');
    const old=await editorMenus(p.runtime,token(h.editor),h.property,detail);
    assert.ok(old.kind==='edition' && old.menu.currency==='JOD' && old.currency==='USD');
    assert.deepEqual(await b.save(kitchen(),1),{kind:'invalid'});
    assert.deepEqual(await b.save({...variant(550,50),currency:'USD'},1),{kind:'published',revision:2});
    assert.deepEqual(await checked(),{kind:'review_required'});
    const now=await menu(p,h);
    assert.equal(now.menu.currency,'USD');
    assert.equal(now.menu.categories[0]!.items[0]!.unitPriceMinor,550);
    assert.deepEqual((await p.admin.query(
      "SELECT profile_revision,menu->>'currency' AS currency FROM jiwar.menu_editions ORDER BY revision"
    )).rows,[{profile_revision:'1',currency:'JOD'},{profile_revision:'2',currency:'USD'}]);
  });
});

test('guest detail, directory and selection reflect kitchen duty and local opening hours, without an order',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p),a=await editor(p,h);
    assert.equal((await a.save(kitchen(),0)).kind,'published');
    const horizon=Number((await p.admin.query(`UPDATE jiwar.staff_grants SET shift_until_ms=
      floor(extract(epoch FROM clock_timestamp())*1000)+18000 WHERE department_id='food-beverage'
      AND subject_id=$1 RETURNING shift_until_ms`,[h.carrier.id])).rows[0].shift_until_ms);
    const first=await menu(p,h);
    assert.equal(first.menu.status,'open');
    assert.equal(first.expiresAt,horizon);
    const listPage=()=>guestMenus(p.runtime,h.guest,h.property,list);
    const directory=await listPage();
    assert.ok(directory.kind==='venues' && directory.expiresAt===horizon);
    const pick=line(first.reviewRevision);
    assert.equal((await checkMenuLine(p.runtime,h.guest,h.property,pick)).kind,'available');
    await p.admin.query(`UPDATE jiwar.staff_grants SET active=false,revision=revision+1
      WHERE department_id='food-beverage' AND subject_id=$1`,[h.carrier.id]);
    assert.equal((await menu(p,h)).menu.status,'no_coverage');
    assert.deepEqual(await checkMenuLine(p.runtime,h.guest,h.property,pick),{kind:'unavailable'});
    const notStaffed=await listPage();
    assert.ok(notStaffed.kind==='venues' && notStaffed.venues[0]?.status==='no_coverage');
    await p.admin.query(`UPDATE jiwar.staff_grants SET active=true,revision=revision+1,shift_until_ms=9999999999999
      WHERE department_id='food-beverage' AND subject_id=$1`,[h.carrier.id]);
    const {rows}=await p.admin.query(`SELECT (extract(hour FROM z)*60+extract(minute FROM z))::integer AS minute
      FROM (SELECT clock_timestamp() AT TIME ZONE 'Asia/Amman' AS z) t`);
    const opens=(Number(rows[0].minute)+600)%1440;
    assert.equal((await a.save({...kitchen(),opens,closes:opens+1},1)).kind,'published');
    const closed=await menu(p,h);
    assert.equal(closed.menu.status,'closed');
    assert.deepEqual(await checkMenuLine(p.runtime,h.guest,h.property,line(closed.reviewRevision)),{kind:'unavailable'});
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.service_requests')).rows[0].count,'0');
  });
});

test('a real publication wait crossing the MFA and stay deadlines grants neither stale writes nor guest access',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p),a=await editor(p,h);
    assert.equal((await a.save(kitchen(),0)).kind,'published');
    const current=await menu(p,h);
    const held=await p.admin.connect();
    let pending:Promise<readonly {kind:string}[]>|undefined;
    let blocked=0;
    try {
      await held.query('BEGIN');
      await held.query('SELECT pg_advisory_xact_lock(hashtextextended($1,6420))',
        [JSON.stringify([h.property.organizationId,h.property.propertyId])]);
      // Release well before the transaction's separate one-second lock timeout.
      const until=Number((await p.admin.query(`UPDATE jiwar.identity_sessions
        SET verified_at_ms=floor(extract(epoch FROM clock_timestamp())*1000)::bigint-299420
        WHERE subject_id=$1 RETURNING verified_at_ms+300000 AS cutoff`,[h.editor.id])).rows[0].cutoff);
      await p.admin.query('UPDATE jiwar.stays SET ends_at_ms=$1 WHERE stay_id=$2',[until,h.rows[0].stay_id]);
      pending=Promise.all([a.save(kitchen(4000),1),guestMenus(p.runtime,h.guest,h.property,detail),
        checkMenuLine(p.runtime,h.guest,h.property,line(current.reviewRevision))]);
      do {
        blocked=Number((await held.query(`SELECT count(DISTINCT pid) FROM pg_locks
          WHERE locktype='advisory' AND NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))`)).rows[0].count);
        if(blocked<3) await held.query('SELECT pg_sleep(0.005)');
      } while(blocked<3 && Date.now()<until);
      await held.query('SELECT pg_sleep(greatest(0,$1::double precision/1000-extract(epoch FROM clock_timestamp()))+0.01)',[until]);
    } finally {
      await held.query('ROLLBACK');
      held.release();
    }
    assert.deepEqual(await pending,[{kind:'step_up'},{kind:'signed_out'},{kind:'signed_out'}]);
    assert.equal(blocked,3);
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'1');
  });
});

test('lock timeout is a technical failure, not a publication or a permission decision',async()=>{
  await withDatabase(async p=>{
    const h=await menuHotel(p),a=await editor(p,h);
    const holder=await p.admin.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT pg_advisory_xact_lock(hashtextextended($1,6420))',
        [JSON.stringify([h.property.organizationId,h.property.propertyId])]);
      assert.deepEqual(await a.save(kitchen(),0),{kind:'unavailable'});
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
    assert.equal((await p.admin.query('SELECT count(*) FROM jiwar.menu_editions')).rows[0].count,'0');
    assert.deepEqual(await a.save(kitchen(),0),{kind:'published',revision:1});
  });
});
