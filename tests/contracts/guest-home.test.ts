import { inPropertyHours as deskOpen } from '../../modules/properties/domain/hours.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHomeQuery } from '../../modules/guest-portal/domain/display.ts';

test('only a canonical optional room locator is a guest-home hint; no session, property or grant in the body',()=>{
  const locator='e370810e-3643-4a87-8939-6f859ff4d835';
  assert.deepEqual(parseHomeQuery({kind:'read'}),{kind:'read'});
  assert.deepEqual(parseHomeQuery({kind:'read',locator}),{kind:'read',locator});
  for (const invalid of [null,{},[],{kind:'read',locator:null},{kind:'read',locator:'106'},
    {kind:'read',locator:locator.toUpperCase()},{kind:'read',locator:locator+'\n'},
    {kind:'read',room:'1'},{kind:'read',propertyId:'a'},{kind:'read',stayId:'x'},
    {kind:'read',access:true},{kind:'changed'},{kind:'read',locator:undefined}])
    assert.equal(parseHomeQuery(invalid),null);
});

test('office intervals use property time, include opening, exclude closing and fail closed on invalid input',()=>{
  const at=Date.UTC(2026,0,8,5,0);
  assert.equal(deskOpen('Asia/Amman',at-1,480,1200),false);
  assert.equal(deskOpen('Asia/Amman',at,480,1200),true);
  assert.equal(deskOpen('Asia/Amman',at+12*3600000,480,1200),false);
  assert.equal(deskOpen('UTC',at,480,1200),false);
  assert.equal(deskOpen('Asia/Amman',Date.UTC(2026,0,8,21),1320,360),true);
  assert.equal(deskOpen('UTC',Date.UTC(2026,0,8,6),1320,360),false);
  assert.equal(deskOpen('UTC',Date.UTC(2026,0,8,22),1320,360),true);
  assert.equal(deskOpen('UTC',Date.UTC(2026,0,8,0),0,1440),true);
  assert.equal(deskOpen('UTC',Date.UTC(2026,0,8,23,59,59),0,1440),true);
  assert.equal(deskOpen('Wrong/Zone',at,0,1440),null);
  assert.equal(deskOpen('UTC',NaN,0,1440),null);
  assert.equal(deskOpen('UTC',at,720,720),null);
  // Same local 01:30 on each side of the fall-back change. No device or 24-hour arithmetic.
  for(const hour of [5,6]) assert.equal(deskOpen('America/New_York',Date.UTC(2026,10,1,hour,30),90,120),true);
});
