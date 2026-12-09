// Hosting I/O only. Validation, SQL, authorization and game rules live in Rust.
import {randomBytes,scrypt} from 'node:crypto';
import {handle} from './pkg/atelier_backend.js';
export function createService(db,config={},send=fetch,clock=Date.now){
  return async request=>{
  const started=Date.now();let statements=0,databaseMs=0;
  async function measured(count,work){statements+=count;const start=Date.now();try{return await work();}finally{databaseMs+=Date.now()-start;}}
  const host={
    now:()=>Date.now(),clock:()=>clock(),random:n=>randomBytes(n).toString('hex'),
    async query(sql,args,kind){return measured(1,async()=>JSON.stringify(await db.prepare(sql).bind(...JSON.parse(args))[kind]()));},
    async batch(entries){const list=JSON.parse(entries);return measured(list.length,async()=>JSON.stringify(await db.batch(list.map(([sql,args])=>db.prepare(sql).bind(...args)))));},
    async derive(password,salt){return new Promise((resolve,reject)=>scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(e,b)=>e?reject(e):resolve(b.toString('hex'))));},
    log(message){console.error('Rust account request failed',message);}
  };
    const settings=Object.fromEntries(['ACCOUNT_MODE','FRONTEND_ORIGIN','ADMIN_EMAILS','ADMIN_KEY_HASH','TEST_INVITES','ROOM_CAPACITY_LIMIT','PERF_TEST_KEY_HASH','PERF_TEST_UNTIL'].map(k=>[k,config[k]||'']));
    const country=request.headers.get('x-atelier-edge-country')||request.cf?.country;
    const input={url:request.url,method:request.method,headers:Object.fromEntries(request.headers),body:['GET','HEAD','OPTIONS'].includes(request.method)?'':await request.text(),config:settings,country};
    const result=JSON.parse(await handle(JSON.stringify(input),host));
    result.headers['Server-Timing']=`db;dur=${databaseMs};desc="${statements} statements", app;dur=${Date.now()-started}`;
    return new Response(result.body===null?null:JSON.stringify(result.body),{status:result.status,headers:result.headers});
  };
}
