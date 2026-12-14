import test from 'node:test';
import assert from 'node:assert/strict';
import { menuRead, editorCondition, menuLease } from '../../modules/menus/domain/access.ts';

test('only a bounded list or one venue can be requested, without hotel or editor authority', () => {
  assert.deepEqual(menuRead({kind:'list'}),{kind:'list'});
  const id='a'+'0_-'.repeat(15)+'xx';
  const input={kind:'read',venueId:id};
  const result=menuRead(input);
  input.venueId='next';
  assert.deepEqual(result,{kind:'read',venueId:id});
  for(const invalid of [null,[],{kind:'read'},{kind:'list',venueId:id},{kind:'list',propertyId:'other'},
    {kind:'read',venueId:id,editorContext:'a'.repeat(64)},Object.create({kind:'list'}),
    ...[id+'x','',1,' café','01','FOOD','a/venue','a\n'].map(venueId=>({kind:'read',venueId}))]){
    assert.equal(menuRead(invalid),null);
  }
});

test('one quoted compare-only editor condition, never a wildcard or a list', () => {
  const expected='0123456789abcdef'.repeat(4);
  const tag='"'+expected+'"';
  assert.equal(editorCondition(tag),expected);
  for(const invalid of [null,undefined,expected,tag+'\n',' '+tag,'W/'+tag,tag.toUpperCase(),[tag],tag+','+tag,'*',tag.slice(1)]){
    assert.equal(editorCondition(invalid),null);
  }
});

test('a checked menu lease stops at authority, the next applicable transition or 30 seconds', () => {
  assert.equal(menuLease(100,90_000),30_100);
  assert.equal(menuLease(100,101),101);
  assert.equal(menuLease(100,200,155),155);
  assert.equal(menuLease(100,150,155),150);
  assert.equal(menuLease(100,100),null);
  assert.equal(menuLease(100,125,99),null);
  for(const n of [NaN,1.2,-1,Infinity,Number.MAX_SAFE_INTEGER+1]){
    assert.equal(menuLease(n,60_000),null);
    assert.equal(menuLease(10,60_000,n),null);
  }
});
