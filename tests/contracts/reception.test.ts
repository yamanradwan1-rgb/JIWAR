import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { isCurrent, parseReception, reconcileArrival } from '../../modules/stays/domain/commands.ts';

const operationId = randomUUID();
const roomId = randomUUID();
const source = { roomId, expectedRevision: 1, operationId };
const occupied = { ...source, stayId: randomUUID(), expectedStayRevision: 2 };

test('accept canonical commands only, bind the supplied revision and take an immutable snapshot', () => {
  const transfer = { ...occupied, kind:'transfer', destinationId:randomUUID(), destinationRevision:3 };
  const commands = [
    {kind:'register',label:'W-205',operationId}, {kind:'read',label:'9'},
    {kind:'arrive', ...source, startsAt:null, endsAt:150},
    {kind:'arrive', ...source, startsAt:100, endsAt:101},
    {kind:'rotate', ...source}, {kind:'check_in', ...occupied}, {kind:'close', ...occupied},
    {kind:'extend', ...occupied, endsAt:300}, transfer
  ];
  for (const command of commands) {
    const parsed=parseReception(command);
    assert.deepEqual(parsed,command);
    assert.notEqual(parsed,command);
    assert.ok(Object.isFrozen(parsed));
    assert.equal(parseReception({...command,propertyId:'other'}),null);
    assert.equal(parseReception({...command,proof:'not public here'}),null);
    if (command.kind!=='read') assert.equal(parseReception({...command,operationId:'wrong'}),null);
  }
  assert.deepEqual(JSON.stringify(parseReception(transfer)),
    JSON.stringify(parseReception(Object.fromEntries(Object.entries(transfer).reverse()))));
  for (const command of [
    undefined,null,{},[],{kind:'register',label:'101'},{kind:'move', ...occupied},
    {...source,kind:'close'},{...occupied,kind:'close',expectedStayRevision:0},
    {...source,kind:'arrive',startsAt:100,endsAt:99},{...source,kind:'arrive',startsAt:1.5,endsAt:4},
    {...transfer,destinationId:roomId},{...transfer,destinationRevision:2**31},
    {...transfer,roomId:roomId+'\n'},{...transfer,operationId:'00000000-0000-0000-0000-000000000000'}
  ]) assert.equal(parseReception(command),null);
  for (const label of ['','-12','A--9','9-','X\n','a1','A'.repeat(17),'guest@example.test',' غرفة '])
    assert.equal(parseReception({kind:'read',label}),null);
});

test('only a live checked-in stay is current, including the start but never the end',()=>{
  const stay={state:'active',startsAt:100,endsAt:200} as const;
  for(const [now,visible] of [[99,false],[100,true],[199,true],[200,false]] as const)
    assert.equal(isCurrent(stay,now),visible);
  for(const state of ['scheduled','closed'] as const) assert.equal(isCurrent({...stay,state},150),false);
});

test('late, mismatched and discontinuous PMS messages cannot mutate occupancy',()=>{
  const cursor={version:5,eventId:'e5',fingerprint:'a5'};
  assert.equal(reconcileArrival(cursor,cursor,false),'duplicate');
  assert.equal(reconcileArrival(cursor,{...cursor,fingerprint:'changed'},false),'manual_review');
  assert.equal(reconcileArrival(cursor,{version:3,eventId:'e3',fingerprint:'a3'},false),'stale');
  assert.equal(reconcileArrival(cursor,{version:7,eventId:'e7',fingerprint:'a7'},false),'manual_review');
  const next={version:6,eventId:'e6',fingerprint:'a6'};
  assert.equal(reconcileArrival(cursor,next,true),'manual_review');
  assert.equal(reconcileArrival(cursor,next,false),'propose');
  assert.equal(reconcileArrival(null,{...next,version:1},false),'propose');
  assert.equal(reconcileArrival(null,next,false),'manual_review');
});
