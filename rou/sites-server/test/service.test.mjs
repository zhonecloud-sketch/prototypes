import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync,readdirSync } from 'node:fs';
import { digest } from '../lib/security.mjs';
import { createService } from '../lib/service.mjs';

const password='a long test password 42!';
function fixture(config={},clock=Date.now) {
  const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
  for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
  const db={prepare(sql){return {bind(...values){const q=sqlite.prepare(sql);return {
    async first(){return q.get(...values)||null;},async all(){return {results:q.all(...values)};},async run(){return {meta:q.run(...values)};},rawrun(){return {meta:q.run(...values)};},
  };}};},async batch(statements){sqlite.exec('BEGIN');try{const result=[];for(const s of statements)result.push(s.rawrun());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  const network=[];
  const service=createService(db,config,async(...args)=>{network.push(args);throw Error('Unexpected outbound request');},clock);
  let cookie='';
  async function call(action,body={},opts={}) {
    const headers={'Content-Type':'application/json','X-Atelier-Request':'1',Origin:'http://localhost',Cookie:opts.cookie??cookie,...opts.headers};
    const response=await service(new Request(`http://localhost/api/account/${action}`,{method:opts.get?'GET':'POST',headers,...(opts.get?{}:{body:JSON.stringify(body)})}));
    if(response.headers.has('set-cookie')&&!opts.noCookie)cookie=response.headers.get('set-cookie').split(';')[0];
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')};
  }
  async function signup(email='player@example.test',username='Player_1') {
    const reg=await call('register',{email,username,password});assert.equal(reg.status,200,JSON.stringify(reg.data));
    const pin=reg.data.testCode;
    const verified=await call('verify',{challengeId:reg.data.challengeId,code:pin});assert.equal(verified.status,200,JSON.stringify(verified.data));
    return verified;
  }
  return {call,signup,sqlite,network,service,getCookie:()=>cookie};
}

test('registration displays a browser-bound code; replay and other origins are rejected',async()=>{
  const f=fixture(),r=await f.call('register',{email:'TEST@example.test',username:'Tester',password});
  assert.equal(r.status,200);assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM players').get().n,0);
  const pin=r.data.testCode;assert.match(pin,/^\d{6}$/);assert.equal(f.network.length,0);
  const saved=f.sqlite.prepare('SELECT hash,payload FROM challenges WHERE id=?').get(r.data.challengeId);
  assert.equal(saved.hash,digest(`${r.data.challengeId}:${pin}`));assert.ok(!saved.payload.includes(pin));
  assert.equal((await f.call('verify',{challengeId:r.data.challengeId,code:'x'})).status,400);
  const good=await f.call('verify',{challengeId:r.data.challengeId,code:pin});assert.equal(good.status,200);
  assert.equal(good.data.player.email,'test@example.test');assert.match(good.cookie,/HttpOnly; SameSite=Strict/);
  assert.equal((await f.call('verify',{challengeId:r.data.challengeId,code:pin})).status,400);
  assert.equal((await f.call('purchase',{}, {headers:{Origin:'https://untrusted.example'}})).status,403);
});

test('a signed-in player can change their nickname without affecting their wager or room seat',async()=>{
  const f=fixture({},()=>300001);
  const original=(await f.signup('first@example.test','First Player')).data.player;
  const first={cookie:f.getCookie()};
  await f.signup('second@example.test','Second Player');
  const second={cookie:f.getCookie()};
  assert.equal((await f.call('change-nickname',{username:'Anonymous'},{cookie:''})).status,401);
  assert.equal((await f.call('change-nickname',{username:'<bad>'},first)).status,400);
  assert.equal((await f.call('change-nickname',{username:'second player'},first)).status,409);
  assert.equal((await f.call('room-join',{},first)).status,200);
  assert.equal((await f.call('room-join',{},second)).status,200);
  const bet=await f.call('room-bet',{roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'red',amount:100}]},first);
  assert.equal(bet.status,200);
  const updated=await f.call('change-nickname',{username:'  José Roulette  '},first);
  assert.equal(updated.status,200,JSON.stringify(updated.data));
  assert.deepEqual(updated.data.player,{...bet.data.player,username:'José Roulette'});
  const own=await f.call('room-poll',{},first);
  assert.deepEqual(own.data.room.wager,bet.data.room.wager);
  const peer=await f.call('room-poll',{},second);
  assert.equal(peer.data.room.seats.find(s=>s.id===original.id).username,'José Roulette');
  const competing=await Promise.all([f.call('change-nickname',{username:'Shared Name'},first),f.call('change-nickname',{username:'shared name'},second)]);
  assert.deepEqual(competing.map(r=>r.status).sort(),[200,409]);
});

test('registration needs no delivery settings and resend replaces the previous code',async()=>{
  const f=fixture(),r=await f.call('register',{email:'player@example.test',username:'ScreenPlayer',password});
  assert.equal(r.status,200);assert.equal((await f.call('session',{}, {get:true})).data.verificationMode,'screen');
  f.sqlite.prepare('UPDATE challenges SET created_at=created_at-61000').run();
  const resent=await f.call('resend',{challengeId:r.data.challengeId});assert.equal(resent.status,200);
  assert.notEqual(resent.data.challengeId,r.data.challengeId);assert.match(resent.data.testCode,/^\d{6}$/);
  assert.equal((await f.call('verify',{challengeId:r.data.challengeId,code:r.data.testCode})).status,400);
  assert.equal((await f.call('verify',{challengeId:resent.data.challengeId,code:resent.data.testCode})).status,200);
  assert.equal(f.network.length,0);
});

test('signed-out recovery never returns a reset code for existing or unknown accounts',async()=>{
  const f=fixture();await f.signup();await f.call('logout',{});
  for(const email of ['player@example.test','missing@example.test']){
    const r=await f.call('recover',{email});assert.equal(r.status,503);assert.equal(r.data.testCode,undefined);assert.equal(r.data.challengeId,undefined);
  }
  assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM challenges WHERE purpose='recover'").get().n,0);
});

test('anonymous purchases fail closed',async()=>{
  const f=fixture();assert.equal((await f.call('purchase',{productId:'chips-1m',requestId:crypto.randomUUID(),result:'success'})).status,401);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM players').get().n,0);
});

test('players can log in and change passwords without delivery settings',async()=>{
  const f=fixture();await f.signup();await f.call('logout',{});
  assert.equal((await f.call('login',{email:'player@example.test',password})).status,200);
  assert.equal((await f.call('change-password',{currentPassword:password,password:'another long password 2026!'})).status,200);
  assert.equal(f.network.length,0);
});

test('legacy recovery challenges cannot reset passwords or be resent',async()=>{
  const f=fixture(),p=await f.signup(),id=crypto.randomUUID(),pin='123456',now=Date.now();
  f.sqlite.prepare('INSERT INTO challenges (id,email,visitor,purpose,hash,payload,created_at,expires_at,attempts) VALUES (?,?,?,?,?,?,?,?,0)').run(id,'player@example.test','local-preview','recover',digest(`${id}:${pin}`),JSON.stringify({playerId:p.data.player.id,emailDelivered:true}),now,now+600000);
  assert.equal((await f.call('resend',{challengeId:id})).status,400);
  assert.equal((await f.call('reset-password',{challengeId:id,code:pin,password:'unauthorised password 2026!'})).status,503);
  assert.equal((await f.call('login',{email:'player@example.test',password})).status,200);
});

test('five code failures, expiry and resend cooldown are enforced',async()=>{
  const f=fixture();const r=await f.call('register',{email:'test@example.test',username:'Tester',password});const id=r.data.challengeId;
  assert.equal((await f.call('resend',{challengeId:id})).status,429);
  for(let i=0;i<5;i++)assert.equal((await f.call('verify',{challengeId:id,code:'bad'})).status,400);
  const pin=r.data.testCode;assert.equal((await f.call('verify',{challengeId:id,code:pin})).status,400);
  f.sqlite.prepare('UPDATE challenges SET attempts=0,expires_at=0 WHERE id=?').run(id);
  assert.equal((await f.call('verify',{challengeId:id,code:pin})).status,400);
});
test('server checkout is idempotent, prices are server-owned, copies preserve wealth',async()=>{
  const f=fixture();await f.signup();const requestId=crypto.randomUUID();
  const results=await Promise.all([1,2,3].map(()=>f.call('purchase',{productId:'chips-1m',requestId,result:'success',chips:999999999,cents:1})));
  for(const r of results){assert.equal(r.status,200);assert.equal(r.data.player.balance,1010000);}
  const id=crypto.randomUUID();const first=await f.call('collectible',{itemId:'watch',requestId:id});assert.equal(first.data.player.balance,810000);
  const retry=await f.call('collectible',{itemId:'watch',requestId:id});assert.equal(retry.data.player.profile.items.length,1);
  const second=await f.call('collectible',{itemId:'watch',requestId:crypto.randomUUID()});
  assert.equal(second.data.player.balance,610000);assert.equal(second.data.player.wealth.copies,2);
  assert.equal(second.data.player.wealth.itemValue,400000);assert.equal(second.data.player.wealth.total,1010000);
  assert.equal((await f.call('purchase',{productId:'chips-100k',requestId,result:'success'})).status,400);
});
test('concurrent purchases cannot overspend or lose copies',async()=>{
  const f=fixture();await f.signup();await f.call('purchase',{productId:'chips-1m',requestId:crypto.randomUUID(),result:'success'});
  const results=await Promise.all(Array.from({length:4},()=>f.call('collectible',{itemId:'watch',requestId:crypto.randomUUID()})));
  assert.equal(results.filter(r=>r.status===200).length,4);
  await f.call('collectible',{itemId:'watch',requestId:crypto.randomUUID()});
  assert.equal((await f.call('collectible',{itemId:'watch',requestId:crypto.randomUUID()})).status,400);
  const current=await f.call('session',{}, {get:true});assert.equal(current.data.player.balance,10000);assert.equal(current.data.player.wealth.copies,5);
});
test('pending and declined orders do not credit; pending success credits once',async()=>{
  const f=fixture();await f.signup();const requestId=crypto.randomUUID();
  assert.equal((await f.call('purchase',{productId:'chips-100k',requestId,result:'pending'})).data.player.balance,10000);
  assert.equal((await f.call('complete-order',{requestId,result:'success'})).data.player.balance,110000);
  assert.equal((await f.call('complete-order',{requestId,result:'success'})).data.player.balance,110000);
  const declined=crypto.randomUUID();await f.call('purchase',{productId:'chips-100k',requestId:declined,result:'decline'});
  assert.equal((await f.call('complete-order',{requestId:declined,result:'success'})).data.player.balance,110000);
});
test('logout and deletion require authentication and the current password',async()=>{
  const f=fixture();await f.signup();const old=f.getCookie();await f.call('logout',{});
  assert.equal((await f.call('session',{}, {get:true,cookie:old})).data.player,null);
  assert.equal((await f.call('delete-account',{confirmation:'DELETE',password})).status,401);
  assert.equal((await f.call('login',{email:'player@example.test',password,remember:true})).status,200);
  assert.equal((await f.call('delete-account',{confirmation:'DELETE',password:'wrong'})).status,400);
  assert.equal((await f.call('delete-account',{confirmation:'DELETE',password})).status,200);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM players').get().n,0);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM sessions').get().n,0);
});

test('password changes require the current password, retain this session and revoke others',async()=>{
  const f=fixture();await f.signup();const first=f.getCookie();
  await f.call('login',{email:'player@example.test',password});const current=f.getCookie(),updated='new screen password 2026!';
  for(const currentPassword of [undefined,'wrong'])assert.equal((await f.call('change-password',{currentPassword,password:updated})).status,400);
  assert.equal((await f.call('change-password',{currentPassword:password,password:'short'})).status,400);
  assert.equal((await f.call('session',{}, {get:true,cookie:first})).data.player.email,'player@example.test');
  const changed=await f.call('change-password',{currentPassword:password,password:updated});assert.equal(changed.status,200,JSON.stringify(changed.data));
  assert.equal(changed.data.player.email,'player@example.test');
  assert.equal((await f.call('session',{}, {get:true,cookie:current})).data.player.email,'player@example.test');
  assert.equal((await f.call('session',{}, {get:true,cookie:first})).data.player,null);
  assert.equal((await f.call('change-password',{currentPassword:password,password:updated})).status,400);
  assert.equal((await f.call('login',{email:'player@example.test',password})).status,401);
  assert.equal((await f.call('login',{email:'player@example.test',password:updated})).status,200);
  assert.equal(f.network.length,0);
});

test('password changes reject anonymous requests and another account password',async()=>{
  const f=fixture();await f.signup();
  const body={currentPassword:password,password:'other account password 2026!'};
  assert.equal((await f.call('change-password',body,{cookie:''})).status,401);
  const own='a separate account password 2026!';await f.call('change-password',{currentPassword:password,password:own});
  await f.signup('other@example.test','OtherPlayer');
  assert.equal((await f.call('change-password',{currentPassword:own,password:body.password})).status,400);
});

test('concurrent password changes cannot reuse the old password or revoke the winning session',async()=>{
  const f=fixture();await f.signup();const first=f.getCookie();
  await f.call('login',{email:'player@example.test',password});const second=f.getCookie();
  const attempts=[{cookie:first,next:'first new password 2026!'},{cookie:second,next:'second new password 2026!'}];
  const result=await Promise.all(attempts.map(x=>f.call('change-password',{currentPassword:password,password:x.next},{cookie:x.cookie})));
  assert.equal(result.filter(x=>x.status===200).length,1,JSON.stringify(result));
  const winner=result.findIndex(x=>x.status===200),loser=1-winner;
  assert.ok([400,409].includes(result[loser].status));
  assert.equal((await f.call('session',{}, {get:true,cookie:attempts[winner].cookie})).data.player.email,'player@example.test');
  assert.equal((await f.call('session',{}, {get:true,cookie:attempts[loser].cookie})).data.player,null);
  assert.equal((await f.call('login',{email:'player@example.test',password:attempts[winner].next})).status,200);
});

test('hosted registration returns on-screen codes without a provider',async()=>{
  const f=fixture(),headers={Origin:'https://backend.test','X-Atelier-Request':'1','Content-Type':'application/json','X-Atelier-Client':crypto.randomUUID()};
  const response=await f.service(new Request('https://backend.test/api/account/register',{method:'POST',headers,body:JSON.stringify({email:'player@example.test',username:'HostedPlayer',password})}));
  const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));assert.match(data.testCode,/^\d{6}$/);assert.equal(f.network.length,0);
});

test('registration codes cannot be used from another browser',async()=>{
  const f=fixture(),created=await f.call('register',{email:'player@example.test',username:'LocalPlayer',password},{headers:{'X-Atelier-Client':crypto.randomUUID()}});
  const r=await f.call('verify',{challengeId:created.data.challengeId,code:created.data.testCode},{headers:{'X-Atelier-Client':crypto.randomUUID()}});
  assert.equal(r.status,400);assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM players').get().n,0);
});

test('sessions are bound to the invited visitor and account data does not leak',async()=>{
  const f=fixture();await f.signup();const first=f.getCookie();
  assert.equal((await f.call('session',{}, {get:true,headers:{'oai-authenticated-user-id':'someone-else'}})).data.player,null);
  await f.call('logout',{});await f.signup('second@example.test','Second');
  assert.equal((await f.call('session',{}, {get:true})).data.player.username,'Second');
  assert.equal((await f.call('session',{}, {get:true,cookie:first})).data.player,null);
});

test('public GitHub registration and bearer login need no invitation; account access stays private',async()=>{
  const frontend='https://zhonecloud-sketch.github.io';
  const f=fixture({FRONTEND_ORIGIN:frontend,ACCOUNT_MODE:'test'});
  const headers={Origin:frontend,'X-Atelier-Request':'1','Content-Type':'application/json','X-Atelier-Client':crypto.randomUUID()};
  async function call(action,body,other={}){const r=await f.service(new Request('https://backend.test/api/account/'+action,{method:body===undefined?'GET':'POST',headers:{...headers,...other},...(body===undefined?{}:{body:JSON.stringify(body)})}));return {status:r.status,data:await r.json()};}
  const preflight=await f.service(new Request('https://backend.test/api/account/login',{method:'OPTIONS',headers:{Origin:frontend}}));
  assert.equal(preflight.status,204);assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/X-Atelier-Client/);
  assert.equal((await call('session')).data.player,null);
  assert.equal((await call('room-join',{})).status,401);
  const reg=await call('register',{email:'anyone@example.test',username:"Zoë O'Neil-2",password});assert.equal(reg.status,200);
  const code=reg.data.testCode;assert.match(code,/^\d{6}$/);
  const wrongBrowser=await call('verify',{challengeId:reg.data.challengeId,code},{'X-Atelier-Client':crypto.randomUUID()});assert.equal(wrongBrowser.status,400);
  const verified=await call('verify',{challengeId:reg.data.challengeId,code});assert.equal(verified.status,200);assert.ok(verified.data.sessionToken);
  headers.Authorization='Bearer '+verified.data.sessionToken;
  assert.equal((await call('session')).data.player.username,"Zoë O'Neil-2");
  assert.equal((await call('room-join',{})).status,200);
  assert.equal((await call('register',{email:'anyone@example.test',username:'Different',password})).data.error,'This email is already registered. Sign in to your account.');
  assert.equal((await call('register',{email:'other@example.test',username:"zoë o'neil-2",password})).data.error,'This username is already taken. Choose a different username.');
  assert.equal((await call('purchase',{productId:'chips-100k',requestId:crypto.randomUUID(),result:'success'},{Origin:'https://elsewhere.test'})).status,403);
  assert.equal((await call('admin-status',{})).status,403);
  delete headers.Authorization;
  const recovery=await call('recover',{email:'anyone@example.test'});assert.equal(recovery.status,503);assert.equal(recovery.data.testCode,undefined);
  const login=await call('login',{email:'anyone@example.test',password});assert.equal(login.status,200);assert.equal(login.data.player.username,"Zoë O'Neil-2");
});

test('players share one hidden draw; server enforces betting time and settles once',async()=>{
  let now=300001;const f=fixture(undefined,()=>now);
  const alice=await f.signup('alice@example.test','Alice'),a=f.getCookie();
  const bob=await f.signup('bob@example.test','Bob'),b=f.getCookie();
  const ra=await f.call('room-join',{}, {cookie:a}),rb=await f.call('room-join',{}, {cookie:b});
  assert.equal(ra.status,200);assert.equal(rb.data.room.seats.filter(s=>!s.npc).length,2);assert.equal(ra.data.room.round.number,null);
  const requestId=crypto.randomUUID();
  const placed=await f.call('room-bet',{roundId:10,requestId,operation:'add',entries:[{id:'red',amount:100}]},{cookie:a});
  assert.equal(placed.data.player.balance,9900);
  assert.equal((await f.call('room-bet',{roundId:10,requestId,operation:'add',entries:[{id:'red',amount:100}]},{cookie:a})).data.player.balance,9900);
  assert.equal((await f.call('room-bet',{roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'invented',amount:1}]},{cookie:a})).status,400);
  now=314000;await f.call('room-poll',{}, {cookie:a});await f.call('room-poll',{}, {cookie:b});
  now=320001;const closedA=await f.call('room-poll',{}, {cookie:a}),closedB=await f.call('room-poll',{}, {cookie:b});
  assert.equal(closedA.data.room.round.number,closedB.data.room.round.number);assert.ok(Number.isInteger(closedA.data.room.round.number));
  assert.equal((await f.call('room-bet',{roundId:10,requestId:crypto.randomUUID(),operation:'clear'},{cookie:a})).status,400);
  now=327001;const settled=await f.call('room-poll',{}, {cookie:a}),again=await f.call('room-poll',{}, {cookie:a});
  assert.equal(settled.data.player.balance,again.data.player.balance);assert.equal(settled.data.room.wager.settled,true);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,1);
  assert.equal((await f.call('room-poll',{}, {cookie:b})).data.player.balance,10000);
  assert.equal((await f.call('room-leave',{}, {cookie:a})).status,200);
});

test('a one-room capacity limit admits six, reuses expired seats, and refunds undo',async()=>{
  let now=600001;const f=fixture({ROOM_CAPACITY_LIMIT:'1'},()=>now);const cookies=[];
  for(let i=0;i<7;i++){await f.signup(`seat${i}@example.test`,`Seat${i}`);cookies.push(f.getCookie());}
  const joined=await Promise.all(cookies.map(cookie=>f.call('room-join',{}, {cookie})));
  assert.equal(joined.filter(r=>r.status===200).length,6);
  const cookie=cookies[joined.findIndex(r=>r.status===200)];
  await f.call('room-bet',{roundId:20,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'n:0-1-2',amount:50},{id:'n:1-2-3-4-5-6',amount:50}]},{cookie});
  assert.equal((await f.call('room-leave',{}, {cookie})).status,400);
  assert.equal((await f.call('room-bet',{roundId:20,requestId:crypto.randomUUID(),operation:'undo'},{cookie})).data.player.balance,10000);
  now+=16000;assert.equal((await f.call('room-join',{}, {cookie:cookies[6]})).status,200);
});

test('operator access requires account and separate key; stop drains accepted wagers and resets preserve wealth',async()=>{
  let now=900001;const operatorKey='a-private-operator-key-for-tests';
  const f=fixture({ADMIN_EMAILS:'operator@example.test',ADMIN_KEY_HASH:digest(operatorKey)},()=>now);
  const owner=await f.signup('operator@example.test','Operator'),adminCookie=f.getCookie();
  const op=(action,body={})=>f.call('admin-'+action,body,{cookie:adminCookie,headers:{'X-Atelier-Admin':operatorKey}});
  assert.equal((await f.call('admin-status',{})).status,403);
  const target=await f.signup('player@example.test','Player'),playerCookie=f.getCookie();
  assert.equal((await f.call('admin-status',{}, {headers:{'X-Atelier-Admin':operatorKey}})).status,403);
  assert.equal((await op('user',{operation:'reset-records',id:target.data.player.id,confirmation:'Player'})).status,400);
  await f.call('room-join',{}, {cookie:playerCookie});
  await f.call('room-bet',{roundId:30,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'red',amount:100}]},{cookie:playerCookie});
  assert.equal((await op('server',{command:'stop'})).data.runtime.running,false);
  assert.equal((await f.call('room-bet',{roundId:30,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'black',amount:100}]},{cookie:playerCookie})).status,400);
  assert.equal((await op('user',{operation:'reset-records',id:target.data.player.id,confirmation:'Player'})).status,400);
  now=927001;await op('status');
  const before=(await f.call('session',{}, {get:true,cookie:playerCookie})).data.player;
  assert.equal((await op('user',{operation:'reset-records',id:before.id,confirmation:'Player'})).status,200);
  const after=(await f.call('session',{}, {get:true,cookie:playerCookie})).data.player;
  assert.equal(after.balance,before.balance);assert.notEqual(after.profile.epoch,before.profile.epoch);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,1);
  assert.equal((await op('user',{operation:'edit',id:after.id,revision:-1,username:'Changed',balance:50})).status,409);
  assert.equal((await op('user',{operation:'delete',id:owner.data.player.id,confirmation:'Operator'})).status,400);
  assert.equal((await op('server',{command:'start'})).data.runtime.running,true);
  assert.ok((await op('status')).data.audit.length>=3);
});

test('operator test-account CRUD creates private invitation, invalidates it and cascades deletion',async()=>{
  const key='private-operator-key';
  const f=fixture({ACCOUNT_MODE:'test',ADMIN_EMAILS:'operator@example.test',ADMIN_KEY_HASH:digest(key)});
  const reg=await f.call('register',{email:'operator@example.test',username:'Operator',password});
  await f.call('verify',{challengeId:reg.data.challengeId,code:reg.data.testCode});const cookie=f.getCookie();
  const op=(action,body={})=>f.call('admin-'+action,body,{cookie,headers:{'X-Atelier-Admin':key}});
  await op('server',{command:'stop'});
  const created=await op('user',{operation:'add',email:'new@example.test',username:'NewTest'});
  assert.equal(created.status,200,JSON.stringify(created.data));assert.ok(created.data.credentials.password);
  const connect=await f.call('connect',created.data.credentials);assert.equal(connect.status,200);
  const login=await f.call('login',created.data.credentials,{headers:{'X-Atelier-Access':connect.data.accessToken}});
  assert.equal(login.status,200);
  const listed=(await op('users',{search:'NewTest'})).data.users;assert.equal(listed.length,1);
  const p=listed[0];
  assert.equal((await op('user',{operation:'edit',id:p.id,revision:p.revision,username:'Changed',balance:25000})).status,200);
  assert.equal((await op('user',{operation:'reset-player',id:p.id,confirmation:'Changed'})).status,200);
  assert.equal((await op('users',{search:'Changed'})).data.users[0].balance,10000);
  assert.equal((await op('user',{operation:'delete',id:p.id,confirmation:'wrong'})).status,400);
  assert.equal((await op('user',{operation:'delete',id:p.id,confirmation:'Changed'})).status,200);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM sessions WHERE player_id=?').get(p.id).n,0);
  assert.equal((await f.call('connect',created.data.credentials)).status,403);
  assert.equal((await op('users',{search:'Changed'})).data.users.length,0);
});

test('RNG import is validated and replay start/stop/reset persists without a browser process',async()=>{
  let now=1200001;const key='operator-secret';
  const f=fixture({ADMIN_EMAILS:'op@example.test',ADMIN_KEY_HASH:digest(key)},()=>now);
  await f.signup('op@example.test','Operator');
  const op=(action,body={})=>f.call('admin-'+action,body,{headers:{'X-Atelier-Admin':key}});
  await op('server',{command:'stop'});
  const created=await op('rng',{operation:'create',name:'Recorded test',count:3}),id=created.data.id;
  assert.equal((await op('rng',{operation:'finish',id})).status,400);
  assert.equal((await op('rng',{operation:'chunk',id,chunkIndex:0,numbers:[18,37,0]})).status,400);
  assert.equal((await op('rng',{operation:'chunk',id,chunkIndex:0,numbers:[18,11,0]})).status,200);
  assert.equal((await op('rng',{operation:'finish',id})).status,200);
  assert.deepEqual((await op('rng-read',{id,chunkIndex:0})).data.numbers,[18,11,0]);
  assert.equal((await op('rng',{operation:'chunk',id,chunkIndex:0,numbers:[0,0,0]})).status,400);
  const pinned=(await op('status')).data.runtime.feed?.pinned===true;
  const selection=await op('rng',{operation:'source',id,startIndex:0});
  assert.equal(selection.status,pinned?400:200);
  now=3600001;await op('server',{command:'start'});
  now=3630001;await f.call('room-join');
  now=3644001;await f.call('room-poll');
  now=3650001;const drawn=(await f.call('room-poll')).data.room.round.number;
  if(pinned)assert.ok(Number.isInteger(drawn)&&drawn>=0&&drawn<=36);else assert.equal(drawn,18);
  await op('server',{command:'stop'});
  assert.equal((await op('rng',{operation:'edit',id,index:0,number:7})).status,pinned?200:400);
  await op('rng',{operation:'source',id:null,startIndex:0});
  assert.equal((await op('rng',{operation:'edit',id,index:0,number:7})).status,200);
  assert.equal((await op('rng',{operation:'rename',id,name:'Edited replay'})).status,200);
  assert.equal((await op('rng',{operation:'delete',id,confirmation:'Recorded test'})).status,400);
  assert.equal((await op('rng',{operation:'delete',id,confirmation:'Edited replay'})).status,200);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM rng_chunks WHERE dataset_id=?').get(id).n,0);
  // Past accepted draws remain immutable when a source dataset is edited/deleted.
  assert.equal(f.sqlite.prepare('SELECT number FROM room_rounds WHERE id=121').get().number,drawn);
});
