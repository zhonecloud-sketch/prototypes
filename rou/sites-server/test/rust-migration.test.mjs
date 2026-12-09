import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createService as legacy} from '../lib/service.mjs';
import {createService as rust} from '../rust/node.mjs';
import {digest} from '../lib/security.mjs';

test('existing database, sessions, orders and in-flight wagers survive Rust cutover and rollback',async()=>{
  const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
  for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
  const db={prepare(sql){return {bind(...args){const q=sqlite.prepare(sql);return {async first(){return q.get(...args)||null;},async all(){return {results:q.all(...args)};},async run(){return {meta:q.run(...args)};},rawrun(){return {meta:q.run(...args)};}};}};},async batch(statements){sqlite.exec('BEGIN');try{const result=statements.map(s=>s.rawrun());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  let now=300001,token='';const password='Migration test password 42!',key='migration-operator-key';
  const config={ACCOUNT_MODE:'test',ADMIN_EMAILS:'migration@example.test',ADMIN_KEY_HASH:digest(key)};
  const old=legacy(db,config,fetch,()=>now),next=rust(db,config,fetch,()=>now);let service=old;
  async function call(action,body,extra={}){
    const r=await service(new Request('http://localhost/api/account/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:'http://localhost','Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':'11111111-1111-4111-8111-111111111111',...(token?{Authorization:'Bearer '+token}:{}),...extra},body:body===undefined?undefined:JSON.stringify(body)}));
    const data=await r.json();assert.equal(r.status,200,action+': '+JSON.stringify(data));if(data.sessionToken)token=data.sessionToken;return data;
  }
  const registration=await call('register',{email:'migration@example.test',username:'Migration_Player',password});
  const verified=await call('verify',{challengeId:registration.challengeId,code:registration.testCode});const id=verified.player.id;
  await call('purchase',{productId:'chips-1m',requestId:crypto.randomUUID(),result:'success'});
  for(let i=0;i<2;i++)await call('collectible',{itemId:'watch',requestId:crypto.randomUUID()});
  const pending=crypto.randomUUID();await call('purchase',{productId:'chips-100k',requestId:pending,result:'pending'});
  await call('room-join',{});const reference=crypto.randomUUID();await call('room-bet',{roundId:10,requestId:reference,operation:'add',entries:[{id:'red',amount:100}]});
  const before=(await call('session')).player;const passwordHash=sqlite.prepare('SELECT password FROM players WHERE id=?').get(id).password;
  service=next;
  const after=(await call('session')).player;assert.deepEqual(after,before);
  assert.equal(sqlite.prepare('SELECT password FROM players WHERE id=?').get(id).password,passwordHash);
  assert.equal((await call('admin-status',{}, {'X-Atelier-Admin':key})).users,1);
  const completed=await call('complete-order',{requestId:pending,result:'success'});assert.equal(completed.player.balance,before.balance+100000);
  const repeat=await call('room-bet',{roundId:10,requestId:reference,operation:'add',entries:[{id:'red',amount:100}]});assert.equal(repeat.player.balance,completed.player.balance);
  now=314001;await call('room-poll',{});now=327001;
  const settled=await call('room-poll',{});assert.equal(settled.room.wager.settled,true);assert.equal(settled.player.profile.epoch,before.profile.epoch);
  assert.equal((await call('room-poll',{})).player.balance,settled.player.balance);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,1);
  service=old;
  assert.deepEqual((await call('session')).player,settled.player);
  assert.equal((await call('room-poll',{})).player.balance,settled.player.balance);
  await call('logout',{});token='';await call('login',{email:'migration@example.test',password});
  service=next;await call('logout',{});token='';
  const newRegistration=await call('register',{email:'new-rust@example.test',username:'New_Rust',password});
  await call('verify',{challengeId:newRegistration.challengeId,code:newRegistration.testCode});await call('logout',{});token='';
  service=old;assert.equal((await call('login',{email:'new-rust@example.test',password})).player.username,'New_Rust');
  sqlite.close();
});
