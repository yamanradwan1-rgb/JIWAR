import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { join } from 'node:path';
import { TLSSocket } from 'node:tls';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { URL } from 'node:url';
import { createOfficeApi } from './office.ts';

const types={
  html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',
  svg:'image/svg+xml',woff2:'font/woff2',txt:'text/plain; charset=utf-8'
};

/** Load only the two trusted entries and their compiled assets. Never serve a requested disk path. */
export async function createOfficePage(composition:Parameters<typeof createOfficeApi>[0]) {
  const {serve}=await prepareOfficePage(composition);
  return (req:IncomingMessage,res:ServerResponse)=>serve(req,res);
}

/** Hash exactly what was read into memory. A review pin is supplied independently. */
export async function prepareOfficePage(composition:Parameters<typeof createOfficeApi>[0]) {
  const dining=composition.dining==='lab-v1';
  const files:string[]=[];
  async function load(root:string,path:string){
    const name=join(root,path);
    const body=await readFile(name);
    files.push(name.split('\\').join('/')+' '+body.length+' '+createHash('sha256').update(body).digest('hex'));
    return body;
  }
  const api=createOfficeApi(composition);
  const host=new URL(composition.origin).host;
  const assets=new Map<string,{type:string;body:Buffer}>();
  async function add(root:string,path:string,format:keyof typeof types) {
    const body=await load(root,path);
    const prev=assets.get(path);
    if(prev && (!body.equals(prev.body)||types[format]!==prev.type))
      throw Error('Mismatched shared hotel asset: '+path);
    assets.set(path,{type:types[format],body});
  }
  for (const [root,entry,path] of [
    ['build/office','apps/hotel-web/index.html','/'],
    ['build/guest','apps/guest-web/index.html','/guest']
  ] as const) {
    let html=await load(root,entry);
    const followUp=path==='/' && composition.serviceDepartment && composition.followUp==='lab-v1';
    if(composition.notices || followUp || dining){
      const text=html.toString('utf8');
      if(text.split('</head>').length!==2)throw Error('Expected one document head');
      // Opt in a compiled screen, not a privilege. Authorization stays server-side.
      const updates=composition.notices?'<meta name="jiwar-service-updates" content="v1">':'';
      const supervisor=followUp?'<meta name="jiwar-service-follow-up" content="lab-v1">':'';
      const menu=dining?'<meta name="jiwar-hotel-dining" content="lab-v1">':'';
      html=Buffer.from(text.replace('</head>',updates+supervisor+menu+'</head>'));
    }
    assets.set(path,{type:types.html,body:html});
    for(const ext of ['css','js'] as const){
      const links=[...html.toString().matchAll(/(?:href|src)="(\/assets\/[a-zA-Z0-9_-]+\.(css|js))"/g)]
        .filter(match=>match[2]===ext);
      if(links.length!==1) throw Error('Missing or ambiguous hotel entry: '+ext);
      await add(root,links[0]![1]!,ext);
    }
    await add(root,'/fonts/alexandria-variable.woff2','woff2');
    await add(root,'/fonts/LICENSE-Alexandria.txt','txt');
    for(const lang of ['en','ar']) for(const kind of ['primary','reversed']){
      await add(root,'/brand/compact-'+lang+'-'+kind+'.svg','svg');
    }
  }
  const artifact=createHash('sha256').update(files.sort().join('\n')+'\n').digest('hex');
  function serve(req:IncomingMessage,res:ServerResponse,badge?:string){
    if(req.url?.startsWith('/api/')) return api(req,res);
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
    const location=req.url??'';
    // The public locator only chooses the guest document. It issues no
    // credential and need not correspond to any actual property at this stage.
    const card=/^\/guest\/room\/[a-f0-9]{8}-(?:[a-f0-9]{4}-)4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(location);
    const file=assets.get(card?'/guest':location);
    if(!file || !(req.socket instanceof TLSSocket) || req.headers.host!==host ||
      (req.method!=='GET' && req.method!=='HEAD')) {
      res.writeHead(404);
      res.end();
      return;
    }
    let body=file.body;
    if(badge && file.type===types.html){
      const text=body.toString('utf8');
      const target='<div id="root"></div>';
      if(text.split(target).length!==2){res.writeHead(503);res.end();return}
      const safe=badge.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
        // Keep both immutable revision labels readable on narrow RTL and LTR
        // screens without inline styles or interrupting selectable SHA text.
        .replace(/\b[a-f0-9]{40}\b/g,sha=>'<bdi dir="ltr" aria-label="'+sha+'">'+
          sha.match(/.{8}/g)!.join('<wbr>')+'</bdi>');
      body=Buffer.from(text.replace(target,()=>'<aside role="note" dir="ltr">'+safe+'</aside>'+target));
    }
    res.writeHead(200,{'Content-Type':file.type,'Content-Length':body.length});
    res.end(req.method==='HEAD'?undefined:body);
  }
  return {artifact,serve};
}
