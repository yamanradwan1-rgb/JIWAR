import { TLSSocket } from 'node:tls';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { URL } from 'node:url';
import { prepareOfficePage } from './office-page.ts';

export type PreviewBuild=Readonly<{
  generation:number; revision:string; builtAt:string; artifact:string;
}>;
type Controls={
  /** A live access decision for a verified TLS client. Revocation MUST abort the lease. */
  membership:(fingerprint:string)=>AbortSignal|undefined;
  /** Pinned by a separate operator after source, compatibility and synthetic environment checks. */
  desired:()=>PreviewBuild;
  healthy:(build:PreviewBuild,phase:'before'|'current'|'rollback')=>Promise<boolean>;
};
type Candidate={build:PreviewBuild;page:Awaited<ReturnType<typeof prepareOfficePage>>};

function copy(build:PreviewBuild){
  const {generation,revision,builtAt,artifact}=build;
  if(!Number.isSafeInteger(generation)||generation<1||typeof revision!=='string'||revision.length!==40||
    !/^[a-f0-9]+$/.test(revision)||typeof artifact!=='string'||artifact.length!==64||!/^[a-f0-9]+$/.test(artifact)||
    typeof builtAt!=='string'||new Date(builtAt).toISOString()!==builtAt)throw Error('Invalid development pin');
  return Object.freeze({generation,revision,builtAt,artifact});
}

/** One ephemeral test origin. No networking, credentials, activation or provider on import.
 * The calling operator owns the TLS server, reviewed release pins and shutdown of application pools.
 * There is no control route on the viewer plane. A restart starts empty, never from an assumed pin. */
export function createDevelopmentPreview(input:Parameters<typeof prepareOfficePage>[0], controls:Controls){
  const origin=new URL(input.origin);
  if(origin.origin!==input.origin||origin.protocol!=='https:'||origin.hostname!=='127.0.0.1'){
    throw Error('Local development rehearsal only');
  }
  const composition={...input,property:{...input.property}};
  let active:Candidate|undefined, prior:Candidate|undefined, desired:PreviewBuild|undefined;
  let closed=false,controllerUnavailable=false;
  // The highest accepted request, the last build that failed validation and
  // a transient inability to read the controller are three different facts.
  let failedBuild:PreviewBuild|undefined, interrupted:PreviewBuild|undefined;
  function samePin(a:PreviewBuild,b:PreviewBuild){
    return a.generation===b.generation&&a.artifact===b.artifact&&
      a.revision===b.revision&&a.builtAt===b.builtAt;
  }
  const pending=new Set<ServerResponse>();
  function disconnect(){
    for(const res of pending)res.destroy();
    pending.clear();
  }
  function withdraw(){
    closed=true;
    active=prior=undefined;
    disconnect();
  }
  async function probe(build:PreviewBuild,phase:Parameters<Controls['healthy']>[1]){
    try{return await controls.healthy(build,phase)===true}catch{return false}
  }
  async function refresh(){
    if(closed)return 'stale';
    let pin:PreviewBuild;
    try{pin=copy(controls.desired())}catch{controllerUnavailable=true;return 'failed'}
    if(desired&&pin.generation<=desired.generation){
      if(!samePin(pin,desired))return 'stale';
      const restored=controllerUnavailable;
      controllerUnavailable=false;
      if(interrupted!==desired){
        return restored&&active?.build===desired&&!failedBuild?'ready':'stale';
      }
      // The prior preflight did not reach a decision. Re-load and recheck
      // that exact pin only; do not repeat a rejected or superseded build.
    }
    controllerUnavailable=false;
    interrupted=undefined;
    desired=pin;
    try{
      const page=await prepareOfficePage(composition);
      if(page.artifact!==pin.artifact||!await probe(pin,'before'))throw Error('Not ready');
      if(closed||desired!==pin)return 'stale';
      let current:PreviewBuild;
      try{current=copy(controls.desired())}catch{
        controllerUnavailable=true;
        interrupted=pin;
        return 'failed';
      }
      if(!samePin(current,pin))return 'stale';
      controllerUnavailable=false;
      prior=active;
      active={build:pin,page};
      failedBuild=undefined;
      disconnect();
      return 'ready';
    }catch{
      if(closed||desired!==pin)return 'stale';
      failedBuild=pin;
      return 'failed';
    }
  }
  async function check(){
    const current=active;
    if(!current)return 'unavailable';
    const ok=await probe(current.build,'current');
    if(active!==current||closed)return 'stale';
    if(ok)return 'ready';
    const fallback=prior;
    if(!failedBuild||failedBuild.generation<current.build.generation)failedBuild=current.build;
    active=prior=undefined;
    disconnect();
    if(!fallback||!await probe(fallback.build,'rollback'))return 'unavailable';
    if(active||closed)return 'stale';
    active=fallback;
    return 'rolled_back';
  }
  function handle(req:IncomingMessage,res:ServerResponse){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    let lease:AbortSignal|undefined;
    const socket=req.socket;
    if(!closed&&socket instanceof TLSSocket&&socket.authorized&&req.headers.host===origin.host){
      try{
        const fingerprint=socket.getPeerCertificate()?.fingerprint256;
        if(fingerprint)lease=controls.membership(fingerprint);
      }catch{ /* If the access authority is unavailable, serve nothing. */ }
    }
    if(!(lease instanceof AbortSignal)||lease.aborted){res.writeHead(403);res.end();return}
    const serving=active;
    if(!serving){res.writeHead(503);res.end();return}
    if(req.url==='/__preview'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({actual:serving.build,desired:controllerUnavailable?null:desired,
        controllerUnavailable,failed:!!failedBuild,failedBuild:failedBuild??null}));
      return;
    }
    const abort=()=>res.destroy();
    pending.add(res);
    lease.addEventListener('abort',abort,{once:true});
    res.once('close',()=>{pending.delete(res);lease.removeEventListener('abort',abort)});
    const pin=serving.build;
    const stamp='Test data · بيانات تجريبية · W13 · Guest & staff flows under test · مسارات الخدمة قيد الاختبار · '+
      'Build '+pin.generation+' / البناء الحالي · '+pin.revision+' · '+pin.builtAt+
      (failedBuild?' · Update failed / فشل التحديث · Requested build '+failedBuild.generation+
        ' / البناء المطلوب · '+failedBuild.revision:'')+
      (controllerUnavailable?' · Update status unavailable / حالة التحديث غير متاحة':'');
    return serving.page.serve(req,res,stamp);
  }
  return Object.freeze({handle,refresh,check,withdraw});
}
