import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { CommitUncertain } from '../../../packages/database/src/scope.ts';
import type { ReceptionChangeV1, ReceptionViewV1, StayV1 } from '../../../packages/contracts/src/stays.ts';
import { withStaffGrant, type Access } from '../../staff/index.ts';
import { parseReception, isCurrent } from '../domain/commands.ts';
import type { Hotel } from './lock.ts';

type Tenant = readonly [string,string];
type Room = { room_id:string; label:string; locator:string; revision:number };
type Stay = { stay_id:string; room_id:string; revision:number; occupancy:number;
  state:StayV1['state']; starts_at_ms:string; ends_at_ms:string };
type Change = ReceptionChangeV1;
type Receipt = { command_hash:Buffer; actor_id:string; room_revision:number };
type Locked = { previous?:Receipt; room?:Room; destination?:Room; stay?:Stay };
const conflict = {kind:'conflict'} as const;
const intent = (command:Change)=>createHash('sha256').update(JSON.stringify(command)).digest();

async function lookup(client:PoolClient, tenant:Tenant, label:string, now:number):Promise<ReceptionViewV1> {
  const {rows:[r]}=await client.query<Room & {
    stay_id:string|null; state:StayV1['state']; stay_revision:number; starts_at_ms:string; ends_at_ms:string;
  }>(`SELECT r.room_id,r.label,r.locator,r.revision,s.stay_id,s.state,s.revision AS stay_revision,
        s.starts_at_ms,s.ends_at_ms
      FROM jiwar.rooms r LEFT JOIN jiwar.stays s
        ON s.org_id=r.org_id AND s.property_id=r.property_id AND s.room_id=r.room_id AND s.state<>'closed'
      WHERE r.org_id=$1 AND r.property_id=$2 AND r.label=$3`,[...tenant,label]);
  if(!r) return {kind:'missing'};
  const stay=r.stay_id===null ? null : {stayId:r.stay_id,state:r.state,revision:r.stay_revision,
    startsAt:Number(r.starts_at_ms),endsAt:Number(r.ends_at_ms)};
  return {kind:'room',now,room:{roomId:r.room_id,label:r.label,locator:r.locator,revision:r.revision,stay}};
}

// Serialize just this operation and its occupancy/rooms. A missing-room registration
// takes a label lock. Unrelated rooms, staff reads and guest activity are independent.
async function lockChange(client:PoolClient, tenant:Tenant, command:Change):Promise<Locked>{
  const lock=async (type:string,id:string)=>{
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,7))',
      [JSON.stringify(['reception',...tenant,type,id])]);
  };
  await lock('operation',command.operationId);
  const {rows:[previous]}=await client.query<Receipt>(`
    SELECT command_hash,actor_id,room_revision FROM jiwar.reception_events
    WHERE org_id=$1 AND property_id=$2 AND operation_id=$3`,[...tenant,command.operationId]);
  if(previous) return {previous};
  if(command.kind==='register') {
    await lock('label',command.label);
    return {};
  }

  // Before any mutation, lock the stay first, then both physical rooms in UUID
  // order. Check the session again after waits via withStaffGrant.
  const locked:Locked={};
  if('stayId' in command){
    const {rows:[stay]}=await client.query<Stay>(`
      SELECT stay_id,room_id,revision,occupancy,state,starts_at_ms,ends_at_ms FROM jiwar.stays
      WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 FOR UPDATE`,[...tenant,command.stayId]);
    if(stay) locked.stay=stay;
  }
  const rooms=command.kind==='transfer' ? [command.roomId,command.destinationId] : [command.roomId];
  const {rows}=await client.query<Room>(`
    SELECT room_id,label,locator,revision FROM jiwar.rooms
    WHERE org_id=$1 AND property_id=$2 AND room_id=ANY($3::uuid[]) ORDER BY room_id FOR UPDATE`,
    [...tenant,rooms]);
  for(const room of rows){
    if(room.room_id===command.roomId) locked.room=room;
    else locked.destination=room;
  }
  return locked;
}

async function vacant(client:PoolClient,tenant:Tenant,room:string) {
  return (await client.query(`SELECT 1 FROM jiwar.stays WHERE org_id=$1 AND property_id=$2
    AND room_id=$3 AND state<>'closed'`,[...tenant,room])).rowCount===0;
}
async function enter(client:PoolClient,tenant:Tenant,s:Stay,now:number){
  await client.query(`INSERT INTO jiwar.stay_visits(org_id,property_id,stay_id,occupancy,room_id,entered_at_ms)
    VALUES ($1,$2,$3,$4,$5,$6)`,[...tenant,s.stay_id,s.occupancy,s.room_id,now]);
}
async function leave(client:PoolClient,tenant:Tenant,s:Stay,now:number){
  const changed=await client.query(`
    UPDATE jiwar.stay_visits SET left_at_ms=$6
    WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 AND occupancy=$4 AND room_id=$5 AND left_at_ms IS NULL`,
    [...tenant,s.stay_id,s.occupancy,s.room_id,Math.min(now,Number(s.ends_at_ms))]);
  if(changed.rowCount!==1) throw Error('No current room assignment');
}

async function journal(client:PoolClient,tenant:Tenant,access:Access,command:Change,
  source:string,revision:number,stay?:Stay):Promise<ReceptionViewV1>{
  const move=command.kind==='transfer'?command:null;
  await client.query(`INSERT INTO jiwar.reception_events (
      org_id,property_id,operation_id,command_hash,actor_id,grant_revision,command,room_id,room_revision,
      destination_id,destination_revision,stay_id,stay_revision,committed_at_ms,starts_at_ms,ends_at_ms)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [...tenant,command.operationId,intent(command),access.actor.subjectId,access.actor.revision,command.kind,source,revision,
      move?.destinationId??null,move?move.destinationRevision+1:null,stay?.stay_id??null,stay?.revision??null,
      access.now,stay?.starts_at_ms??null,stay?.ends_at_ms??null]);
  return {kind:'changed',revision};
}

async function apply(client:PoolClient, tenant:Tenant, command:Change,
  access:Access, locked:Locked):Promise<ReceptionViewV1>{
  const {now}=access;
  const {room,destination,previous}=locked;
  if(previous) return previous.actor_id===access.actor.subjectId && previous.command_hash.equals(intent(command))
    ? {kind:'replayed',revision:previous.room_revision} : conflict;
  if(command.kind==='register'){
    const {rows:[created]}=await client.query<Room>(`
      INSERT INTO jiwar.rooms(org_id,property_id,label) VALUES ($1,$2,$3)
      ON CONFLICT (org_id,property_id,label) DO NOTHING RETURNING room_id`,[...tenant,command.label]);
    return created ? journal(client,tenant,access,command,created.room_id,1) : conflict;
  }
  if(!room||room.revision!==command.expectedRevision) return conflict;

  let changed:Stay|undefined;
  if(command.kind==='arrive'){
    const scheduled=command.startsAt!==null;
    if(command.endsAt<=now || (command.startsAt!==null&&command.startsAt<=now)) return {kind:'invalid'};
    if(!await vacant(client,tenant,room.room_id)) return conflict;
    const {rows:[created]}=await client.query<Stay>(`
      INSERT INTO jiwar.stays(org_id,property_id,room_id,state,starts_at_ms,ends_at_ms)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [...tenant,room.room_id,scheduled?'scheduled':'active',command.startsAt??now,command.endsAt]);
    if(!created) throw Error('No arrival');
    if(!scheduled) await enter(client,tenant,created,now);
    changed=created;
  } else if(command.kind!=='rotate'){
    const stay=locked.stay;
    if(!stay||stay.room_id!==room.room_id||stay.revision!==command.expectedStayRevision||stay.state==='closed') return conflict;
    const startsAt=Number(stay.starts_at_ms),endsAt=Number(stay.ends_at_ms);
    const current=isCurrent({state:stay.state,startsAt,endsAt},now);
    if(command.kind==='check_in' && !(stay.state==='scheduled' && startsAt<=now && now<endsAt)) return conflict;
    if(command.kind==='extend' && (!current||command.endsAt<=endsAt)) return conflict;
    if(command.kind==='transfer' && (!current||!destination||destination.revision!==command.destinationRevision ||
      !await vacant(client,tenant,destination.room_id))) return conflict;

    const leaving=command.kind==='transfer'||command.kind==='close';
    if(leaving && stay.state==='active') await leave(client,tenant,stay,now);
    const {rows:[updated]}=await client.query<Stay>(`
      UPDATE jiwar.stays SET revision=revision+1,state=$4,room_id=$5,occupancy=occupancy+$6,ends_at_ms=$7
      WHERE org_id=$1 AND property_id=$2 AND stay_id=$3 AND revision=$8 RETURNING *`,
      [...tenant,stay.stay_id,command.kind==='close'?'closed':'active',
       command.kind==='transfer'?command.destinationId:room.room_id,leaving?1:0,
       command.kind==='extend'?command.endsAt:endsAt,stay.revision]);
    if(!updated) throw Error('No stay update');
    if(command.kind==='transfer'||command.kind==='check_in') await enter(client,tenant,updated,now);
    changed=updated;
  }
  const ids=command.kind==='transfer'?[room.room_id,command.destinationId]:[room.room_id];
  const result=await client.query(`UPDATE jiwar.rooms SET revision=revision+1,
      locator=CASE WHEN $4 THEN gen_random_uuid() ELSE locator END,
      locator_revision=locator_revision+CASE WHEN $4 THEN 1 ELSE 0 END
    WHERE org_id=$1 AND property_id=$2 AND room_id=ANY($3::uuid[])`,[...tenant,ids,command.kind==='rotate']);
  if(result.rowCount!==ids.length) throw Error('Room not updated');
  return journal(client,tenant,access,command,room.room_id,room.revision+1,changed);
}

/** Tenant comes from server configuration and an active reception grant, not the command. */
export async function reception(pool:Pool,handle:string,hotel:Hotel,raw:unknown):Promise<ReceptionViewV1>{
  const command=parseReception(raw);
  if(!command) return {kind:'invalid'};
  const scope={organizationId:hotel.organizationId,propertyId:hotel.propertyId,departmentId:'reception'};
  const tenant=[scope.organizationId,scope.propertyId] as const;
  try {
    const result=await withStaffGrant<Locked,ReceptionViewV1>(pool,handle,scope,{kind:'manage_stays'},
      async client=>command.kind==='read'?{}:lockChange(client,tenant,command),
      async (client,access,locked)=>command.kind==='read'
        ? lookup(client,tenant,command.label,access.now)
        : apply(client,tenant,command,access,locked));
    return result.kind==='granted'?result.value:result;
  } catch(error) {
    if(error instanceof CommitUncertain) return {kind:command.kind==='read'?'unavailable':'unknown'};
    throw error;
  }
}
