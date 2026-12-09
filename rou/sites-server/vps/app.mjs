import {createServer} from 'node:http';
import {createService} from '../rust/node.mjs';
import {withDatabase} from './postgres.mjs';

export function vpsService(pool,config={},send=fetch,clock=Date.now){
  return request=>{
    const action=new URL(request.url).pathname.split('/').pop();
    return withDatabase(pool,action,db=>createService(db,config,send,clock)(request));
  };
}

export function httpServer(pool,config=process.env){
  const service=vpsService(pool,config);
  const origin=new URL(config.PUBLIC_API_ORIGIN||'http://localhost:8787').origin;
  return createServer({requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
    try{
      const incoming=new URL(req.url,'http://request.invalid');
      const url=new URL(origin);url.pathname=incoming.pathname;url.search=incoming.search;
      if(url.pathname==='/healthz'&&req.method==='GET'){
        await pool.query('SELECT 1');res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,backend:'rust',database:'postgresql',...(config.VPS_RELEASE_ID?{release:config.VPS_RELEASE_ID}:{})}));return;
      }
      if(!/^\/api\/account\/[a-z-]+$/.test(url.pathname)||!['GET','POST','OPTIONS'].includes(req.method)){
        res.writeHead(404,{'Content-Type':'application/json'});res.end('{"error":"Not found."}');return;
      }
      const chunks=[];let bytes=0;
      for await(const chunk of req){bytes+=chunk.length;if(bytes>32768){res.writeHead(413,{'Content-Type':'application/json'});res.end('{"error":"Request too large."}');return;}chunks.push(chunk);}
      const headers=new Headers();
      for(const [name,value]of Object.entries(req.headers))if(value!==undefined)headers.set(name,Array.isArray(value)?value.join(','):value);
      // Only trust forwarding headers on the private proxy-to-API network.
      const forwarded=config.TRUST_PROXY==='1'?headers.get('x-forwarded-for')?.split(',').at(-1)?.trim():null;
      headers.set('cf-connecting-ip',forwarded||req.socket.remoteAddress||'unknown');
      const request=new Request(url,{method:req.method,headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
      const response=await service(request);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }catch(error){console.error('VPS request failed:',error.message);if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end('{"error":"The account server is temporarily unavailable. Please retry."}');}
  });
}
