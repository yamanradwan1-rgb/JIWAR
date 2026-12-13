import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TLSSocket } from 'node:tls';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { URL } from 'node:url';
import { createOfficeApi } from './office.ts';

const types={
  html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',
  svg:'image/svg+xml',woff2:'font/woff2',txt:'text/plain; charset=utf-8'
};

/** Load only the trusted office entry and the assets that it needs. Never serve a requested disk path. */
export async function createOfficePage(composition:Parameters<typeof createOfficeApi>[0]) {
  const api=createOfficeApi(composition);
  const host=new URL(composition.origin).host;
  const root='build/office';
  const html=await readFile(join(root,'apps/hotel-web/index.html'));
  const assets=new Map([['/',{type:types.html,body:html}]]);
  const add=async(path:string,format:keyof typeof types)=>{
    assets.set(path,{type:types[format],body:await readFile(join(root,path))});
  };
  for(const ext of ['css','js'] as const){
    const links=[...html.toString().matchAll(/(?:href|src)="(\/assets\/[a-zA-Z0-9_-]+\.(css|js))"/g)]
      .filter(match=>match[2]===ext);
    if(links.length!==1) throw Error('Missing or ambiguous hotel office entry: '+ext);
    await add(links[0]![1]!,ext);
  }
  await add('/fonts/alexandria-variable.woff2','woff2');
  await add('/fonts/LICENSE-Alexandria.txt','txt');
  for(const lang of ['en','ar']) for(const kind of ['primary','reversed']){
    await add('/brand/compact-'+lang+'-'+kind+'.svg','svg');
  }
  return (req:IncomingMessage,res:ServerResponse)=>{
    if(req.url?.startsWith('/api/')) return api(req,res);
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
    const file=assets.get(req.url??'');
    if(!file || !(req.socket instanceof TLSSocket) || req.headers.host!==host ||
      (req.method!=='GET' && req.method!=='HEAD')) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.body.length});
    res.end(req.method==='HEAD'?undefined:file.body);
  };
}
