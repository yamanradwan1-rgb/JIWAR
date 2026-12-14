// Authenticated synthetic stays and a kitchen editor with no office grant.
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { staff } from './office-lab.ts';
import { seedTowels } from '../office/towel-lab.ts';
import { activateGuest, issueGuestProof } from '../../modules/guest-access/index.ts';
import type { MenuEditionV1 } from '../../packages/contracts/src/dining.ts';

export type MenuLab = {admin:Pool;issuer:Pool;projector:Pool;runtime:Pool};
export const list = {kind:'list'} as const;
export const detail = {kind:'read',venueId:'terrace'} as const;
export const token=(person:{cookie:string})=>person.cookie.split('=')[1]!;
export function kitchen(price=3500,venueId='terrace'): MenuEditionV1 {
  return {
    venueId, currency:'JOD', opens:0, closes:1440, availability:'listed', image:null,
    title:{en:'The terrace',ar:'الشرفة'},cuisine:{en:'Levantine',ar:'مشرقي'},
    description:{en:'An all-day hotel kitchen',ar:'مطبخ الفندق طوال اليوم'},
    categories:[{categoryId:'breakfast',title:{en:'Breakfast',ar:'الفطور'},items:[{
      itemId:'pancakes',title:{en:'Pancakes',ar:'فطائر'},description:{en:'With fruit',ar:'مع الفاكهة'},
      dietary:{en:'Contains wheat',ar:'تحتوي على القمح'},image:null,availability:'listed',
      unitPriceMinor:price,maxQuantity:4,groups:[{
        groupId:'topping',title:{en:'One topping',ar:'إضافة واحدة'},min:1,max:1,choices:[
          {choiceId:'date-syrup',title:{en:'Date syrup',ar:'دبس التمر'},availability:'listed',
            unitPriceMinor:750,maxQuantity:1}
        ]
      }]
    }]}]
  };
}

export function line(reviewRevision:string,venueId='terrace') {
  return {venueId,itemId:'pancakes',quantity:2,reviewRevision,
    options:[{groupId:'topping',choiceId:'date-syrup',quantity:1}]};
}

export async function menuEditor(p:MenuLab,org='sea',mfa=true) {
  const user=await staff(p.admin,p.issuer,mfa,org);
  await p.admin.query(`UPDATE jiwar.staff_grants SET active=false,revision=revision+1
    WHERE org_id=$1 AND property_id='resort' AND department_id='office' AND subject_id=$2`,[org,user.id]);
  await p.admin.query(`INSERT INTO jiwar.staff_grants
    (org_id,property_id,department_id,subject_id,revision,active,valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms)
    VALUES ($1,'resort','food-beverage',$2,1,true,0,9999999999999,0,9999999999999)`,[org,user.id]);
  await p.admin.query(`INSERT INTO jiwar.menu_editors VALUES
    ($1,'resort','food-beverage',$2,1,1,1,true,0,9999999999999)`,[org,user.id]);
  return user;
}

export async function menuHotel(p:MenuLab,org:'sea'|'river'='sea') {
  const seed=await seedTowels(p,org);
  const {property,handle}=seed;
  const editor=await menuEditor(p,org);
  await p.admin.query(`INSERT INTO jiwar.staff_grants
    (org_id,property_id,department_id,subject_id,revision,active,valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,
     can_assign,can_accept,can_fulfill) VALUES
    ($1,'resort','food-beverage',$2,1,true,0,9999999999999,0,9999999999999,true,true,false),
    ($1,'resort','food-beverage',$3,1,true,0,9999999999999,0,9999999999999,false,false,true)`,
  [org,seed.dispatcher.id,seed.carrier.id]);
  const activate=async(proof:string)=>{
    const result=await activateGuest(p.issuer,property,{locator:seed.rooms[0].locator,proof});
    assert.ok(result.kind==='activated');
    return result.handle;
  };
  const guest=await activate(seed.proof.proof);
  const another=async()=>{
    const attemptId=randomUUID();
    const proof=await issueGuestProof(p.runtime,handle,property,
      {stayId:seed.rows[0].stay_id,expectedRevision:1,attemptId},
      witness=>witness.attemptId===attemptId && witness.actorId===seed.desk.id &&
        witness.organizationId===org && witness.propertyId===property.propertyId &&
        witness.stayId===seed.rows[0].stay_id && witness.expectedRevision===1);
    assert.ok(proof.kind==='issued');
    return activate(proof.proof);
  };
  return {...seed,editor,guest,another};
}
