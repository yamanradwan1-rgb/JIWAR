// Local synthetic inputs only. No sign-in endpoint.
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Pool } from 'pg';
import { staffCookie } from '../../apps/api/office.ts';
import { establishStaffSession } from '../../modules/identity/index.ts';
import assert from 'node:assert/strict';

export async function staff(admin:Pool,issuer:Pool,mfa=true,org='sea') {
  const id=randomUUID();
  await admin.query("INSERT INTO jiwar.subjects(subject_id,kind) VALUES ($1,'staff')",[id]);
  const binding=createHash('sha256').update(JSON.stringify(['local-test',id])).digest();
  await admin.query('INSERT INTO jiwar.identity_bindings(binding_hash,subject_id) VALUES ($1,$2)',[binding,id]);
  await admin.query(`INSERT INTO jiwar.staff_grants (
    org_id,property_id,department_id,subject_id,revision,active,
    valid_from_ms,valid_until_ms,shift_from_ms,shift_until_ms,can_manage_property
  ) VALUES ($1,'resort','office',$2,1,true,0,9999999999999,0,9999999999999,true)`,[org,id]);
  const session=await establishStaffSession(issuer,async()=>({
    issuer:'local-test',subject:id,verificationId:randomUUID(),audience:'staff',
    assurance:mfa?'mfa':'single',verifiedAt:Date.now()-500,expiresAt:Date.now()+3600000
  }));
  assert.ok(session.kind==='issued');
  const cookie=staffCookie(session.handle);
  assert.ok(cookie.endsWith('; Path=/; Secure; HttpOnly; SameSite=Strict'));
  return {cookie:cookie.split(';')[0]!,expiresAt:session.expiresAt,id};
}

export async function certificate() {
  const root=await mkdtemp(join(tmpdir(),'jiwar-office-'));
  const key=join(root,'key');
  const cert=join(root,'cert');
  try {
    await promisify(execFile)('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
      '-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert]);
    return {key:await readFile(key),cert:await readFile(cert)};
  } finally {await rm(root,{recursive:true});}
}
