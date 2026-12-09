import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createService} from '../rust/node.mjs';
import {digest} from '../lib/security.mjs';
export function fixture(config={}){
  const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
  for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
  let clock=300001,queries=0;
  const db={prepare(sql){return {bind(...args){const q=sqlite.prepare(sql);return {async first(){queries++;return q.get(...args)||null;},async all(){queries++;return {results:q.all(...args)};},async run(){queries++;return {meta:q.run(...args)};},rawrun(){queries++;return {meta:q.run(...args)};}};}};},async batch(statements){sqlite.exec('BEGIN');try{const result=statements.map(s=>s.rawrun());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  const key='local-fixture-operator',service=createService(db,{ACCOUNT_MODE:'test',ADMIN_EMAILS:'player0@example.test',ADMIN_KEY_HASH:digest(key),...config},fetch,()=>clock);
  function seed(i,profile={}){
    const client={id:'player-'+i,clientId:crypto.randomUUID(),token:crypto.randomUUID().replaceAll('-','').repeat(2)};
    const p={version:1,epoch:'epoch-'+i,resetAt:clock,items:[],showcase:null,insightsUntil:0,orders:[],...profile};
    sqlite.prepare('INSERT INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)').run(client.id,`player${i}@example.test`,'Player_'+i,'player_'+i,'test-only',Date.now(),Date.now(),10000,JSON.stringify(p));
    sqlite.prepare('INSERT INTO sessions VALUES (?,?,?,?,?)').run(digest(client.token),client.id,'local-preview',Date.now(),Date.now()+86400000);
    return client;
  }
  async function call(client,action,body={},admin=false,country){
    const before=queries,start=performance.now();
    const request=new Request('http://localhost/api/account/'+action,{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':client.clientId,...(client.token?{Authorization:'Bearer '+client.token}:{}),...(admin?{'X-Atelier-Admin':key}:{})},body:JSON.stringify(body)});
    if(country)Object.defineProperty(request,'cf',{value:{country}});
    const r=await service(request);
    return {status:r.status,data:await r.json(),queries:queries-before,ms:performance.now()-start};
  }
  return {sqlite,db,service,seed,call,set time(value){clock=value;},get time(){return clock;}};
}
