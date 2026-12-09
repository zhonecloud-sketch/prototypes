import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createPool,postgresSql,database} from '../postgres.mjs';
import {migrate} from '../migrate.mjs';
import {vpsService,httpServer} from '../app.mjs';
import {passwordHash} from '../../lib/security.mjs';
import {importSqlite} from '../import-sqlite.mjs';

const url=process.env.VPS_TEST_DATABASE_URL;
const digest=s=>createHash('sha256').update(s).digest('hex');

test('SQL translation preserves bindings and rejects unknown SQLite functions',()=>{
  assert.equal(postgresSql("SELECT '?' AS literal,? AS value,'it''s?' AS text"),"SELECT '?' AS literal,$1 AS value,'it''s?' AS text");
  assert.match(postgresSql('INSERT OR IGNORE INTO room_rounds VALUES (?,?)'),/VALUES \(\$1,\$2\) ON CONFLICT DO NOTHING$/);
  assert.match(postgresSql("UPDATE runtime_state SET value=json_set(runtime_state.value,'$.maxRooms',json(?))"),/jsonb_set\(runtime_state.value::jsonb,'\{maxRooms\}',\$1::jsonb\)::text/);
  assert.throws(()=>postgresSql("SELECT json_extract(profile,'$.new.path') FROM players"),/explicit PostgreSQL translation/);
});

test('room NPC snapshots and payouts for departed winners use PostgreSQL-compatible SQL',()=>{
  const room=readFileSync(new URL('../../rust/src/room.rs',import.meta.url),'utf8');
  const sql=pattern=>postgresSql(room.match(pattern)[1]);
  assert.equal(sql(/"(INSERT INTO runtime_state \(key,value\) VALUES \(\?,\?\)[^"]+ RETURNING key)"/),
    'INSERT INTO runtime_state (key,value) VALUES ($1,$2) ON CONFLICT(key) DO NOTHING RETURNING key');
  const winners=sql(/"(SELECT p\.id,p\.username,p\.balance,g\.record FROM game_records[^"]+)"/);
  assert.match(winners,/WHERE \(g\.record::jsonb ->> 'settledAt'\)::bigint IN \(\$1,\$2\)/);
  assert.match(winners,/coalesce\(\(g\.record::jsonb ->> 'roomId'\)::bigint,1\)=\$3/);
  assert.match(winners,/\(g\.record::jsonb ->> 'net'\)::bigint>0/);
});

async function fixture(config={}){
  const owner=createPool({DATABASE_URL:url}),schema='vps_test_'+randomUUID().replaceAll('-','');
  await owner.query('CREATE SCHEMA '+schema);
  const pool=createPool({DATABASE_URL:url});pool.options.options='-c search_path='+schema;
  await migrate(pool);await migrate(pool);
  let clock=300001;
  const settings={ACCOUNT_MODE:'test',ADMIN_EMAILS:'player0@example.test',ADMIN_KEY_HASH:digest('test-operator'),ROOM_CAPACITY_LIMIT:'100',...config};
  const service=vpsService(pool,settings,fetch,()=>clock);
  async function seed(i,profile={}){
    const p={id:'player-'+i,clientId:randomUUID(),token:randomUUID().replaceAll('-','').repeat(2)};
    const next={version:1,epoch:'epoch-'+i,resetAt:clock,items:[],showcase:null,insightsUntil:0,orders:[],...profile};
    await pool.query('INSERT INTO players VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[p.id,`player${i}@example.test`,'Player_'+i,'player_'+i,'test-only',Date.now(),Date.now(),10000,JSON.stringify(next),0]);
    await pool.query('INSERT INTO sessions VALUES ($1,$2,$3,$4,$5)',[digest(p.token),p.id,'local-preview',Date.now(),Date.now()+86400000]);return p;
  }
  async function call(p,action,body={},admin=false){
    const start=performance.now();
    const response=await service(new Request('http://localhost/api/account/'+action,{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':p.clientId,Authorization:'Bearer '+p.token,...(admin?{'X-Atelier-Admin':'test-operator'}:{})},body:JSON.stringify(body)}));
    return {status:response.status,data:await response.json(),ms:performance.now()-start};
  }
  return {pool,seed,call,service,settings,set time(t){clock=t;},async close(){await pool.end();await owner.query('DROP SCHEMA '+schema+' CASCADE');await owner.end();}};
}

test('PostgreSQL API preserves registration, CORS, passwords and purchase idempotency',{skip:!url},async()=>{
  const f=await fixture();try{
    const p={clientId:randomUUID(),token:''};
    const reg=await f.call(p,'register',{email:'fresh@example.test',username:'Fresh_Player',password:'A long test password 2026!'});
    assert.equal(reg.status,200,JSON.stringify(reg));
    const verified=await f.call(p,'verify',{challengeId:reg.data.challengeId,code:reg.data.testCode});
    assert.equal(verified.status,200,JSON.stringify(verified));p.token=verified.data.sessionToken;
    const buy={productId:'chips-1m',requestId:randomUUID(),result:'success'};
    const results=await Promise.all(Array.from({length:4},()=>f.call(p,'purchase',buy)));
    assert.ok(results.every(r=>r.status===200),JSON.stringify(results));
    assert.equal((await f.call(p,'session')).status,404);
    const row=(await f.pool.query('SELECT balance,profile FROM players WHERE id=$1',[verified.data.player.id])).rows[0];
    assert.equal(row.balance,1010000);assert.equal(JSON.parse(row.profile).orders.length,1);
    const login=await f.call({clientId:randomUUID(),token:''},'login',{email:'fresh@example.test',password:'A long test password 2026!'});
    assert.equal(login.status,200,JSON.stringify(login));
    const preflight=await f.service(new Request('http://localhost/api/account/login',{method:'OPTIONS',headers:{Origin:'http://localhost'}}));assert.equal(preflight.status,204);
    const denied=await f.service(new Request('http://localhost/api/account/login',{method:'OPTIONS',headers:{Origin:'https://untrusted.example'}}));assert.equal(denied.status,403);
  }finally{await f.close();}
});

test('PostgreSQL password changes preserve the current session and revoke other devices',{skip:!url},async()=>{
  const f=await fixture();try{
    const p=await f.seed(0),other={...p,token:randomUUID().replaceAll('-','').repeat(2)};
    await f.pool.query('INSERT INTO sessions VALUES ($1,$2,$3,$4,$5)',[digest(other.token),p.id,'local-preview',Date.now(),Date.now()+86400000]);
    const currentPassword='PostgreSQL current password 2026!';
    await f.pool.query('UPDATE players SET password=$1 WHERE id=$2',[await passwordHash(currentPassword),p.id]);
    const password='PostgreSQL new password 2026!';
    assert.equal((await f.call(p,'change-password',{currentPassword:'wrong',password})).status,400);
    const result=await f.call(p,'change-password',{currentPassword,password});
    assert.equal(result.status,200,JSON.stringify(result));assert.equal(result.data.player.balance,10000);
    assert.equal((await f.call(p,'room-join')).status,200);
    assert.equal((await f.call(other,'room-join')).status,401);
    assert.equal((await f.call({clientId:randomUUID(),token:''},'login',{email:'player0@example.test',password})).status,200);
  }finally{await f.close();}
});

test('500 simultaneous joins allocate 84 rooms and pooled polling preserves seats',{skip:!url},async t=>{
  const f=await fixture();try{
    const players=await Promise.all(Array.from({length:500},(_,i)=>f.seed(i)));
    assert.equal((await f.call(players[0],'admin-capacity',{maxRooms:84},true)).status,200);
    const started=performance.now(),joined=await Promise.all(players.map(p=>f.call(p,'room-join')));
    assert.ok(joined.every(r=>r.status===200),JSON.stringify(joined.filter(r=>r.status!==200).slice(0,3)));
    assert.equal(new Set(joined.map(r=>r.data.room.roomId)).size,84);
    assert.equal(Number((await f.pool.query('SELECT count(*) AS n FROM room_seats')).rows[0].n),500);
    const polls=await Promise.all(players.map(p=>f.call(p,'room-poll')));
    assert.ok(polls.every(r=>r.status===200),JSON.stringify(polls.filter(r=>r.status!==200).slice(0,3)));
    assert.ok(polls.every(r=>r.data.room.seats.some(s=>s.id===r.data.player.id)));
    const admin=await f.call(players[0],'admin-status',{},true);assert.equal(admin.data.rooms.length,84);assert.ok(admin.data.rooms.every(r=>r.roomId>0&&r.players<=6));
    const admissionMs=Math.round(performance.now()-started);
    await f.pool.query('UPDATE room_rounds SET number=1');
    const wagers=await Promise.all(players.map((p,i)=>f.call(p,'room-bet',{roomId:joined[i].data.room.roomId,roundId:10,requestId:randomUUID(),operation:'add',entries:[{id:'red',amount:25}]})));
    assert.ok(wagers.every(r=>r.status===200),JSON.stringify(wagers.filter(r=>r.status!==200).slice(0,3)));
    f.time=314001;assert.ok((await Promise.all(players.map(p=>f.call(p,'room-poll')))).every(r=>r.status===200));
    f.time=327001;const settled=await Promise.all(players.map(p=>f.call(p,'room-poll')));
    assert.ok(settled.every(r=>r.status===200),JSON.stringify(settled.filter(r=>r.status!==200).slice(0,3)));
    assert.equal(Number((await f.pool.query('SELECT count(*) AS n FROM game_records')).rows[0].n),500);
    assert.equal(Number((await f.pool.query('SELECT count(*) AS n FROM players WHERE balance=10025')).rows[0].n),500);
    t.diagnostic('Local PostgreSQL only: 500 joins/polls in '+admissionMs+' ms; full 500-player wager/settlement check in '+Math.round(performance.now()-started)+' ms. Not a VPS throughput certification.');
  }finally{await f.close();}
});

test('simultaneous settlements credit each player once and keep room isolation',{skip:!url},async()=>{
  const f=await fixture();try{
    const ps=[];for(let i=0;i<7;i++){const p=await f.seed(i);ps.push(p);assert.equal((await f.call(p,'room-join')).status,200);}
    await f.pool.query("UPDATE room_rounds SET number=CASE WHEN id=10 THEN 1 ELSE 2 END");
    for(const [p,roomId]of [[ps[0],1],[ps[6],2]])assert.equal((await f.call(p,'room-bet',{roomId,roundId:10,requestId:randomUUID(),operation:'add',entries:[{id:'n:1',amount:100}]})).status,200);
    f.time=314001;for(const p of ps)assert.equal((await f.call(p,'room-poll')).status,200);
    f.time=327001;const outcomes=await Promise.all(Array.from({length:8},(_,i)=>f.call(ps[i%2?6:0],'room-poll')));
    assert.ok(outcomes.every(r=>r.status===200),JSON.stringify(outcomes));
    const rows=(await f.pool.query('SELECT id,balance FROM players WHERE id IN ($1,$2) ORDER BY id',[ps[0].id,ps[6].id])).rows;
    assert.deepEqual(rows.map(r=>r.balance),[13500,9900]);
    assert.equal(Number((await f.pool.query('SELECT count(*) AS n FROM game_records')).rows[0].n),2);
    assert.equal((await f.call(ps[6],'room-bet',{roomId:1,roundId:10,requestId:randomUUID(),operation:'clear'})).status,409);
  }finally{await f.close();}
});

test('Insights snapshot cursor stays stable while new records arrive',{skip:!url},async()=>{
  const f=await fixture();try{
    const p=await f.seed(0,{insightsUntil:Date.now()+86400000});
    for(let i=1;i<=205;i++)await f.pool.query('INSERT INTO game_records (id,player_id,epoch,record) VALUES ($1,$2,$3,$4)',['r'+i,p.id,'epoch-0',JSON.stringify({roundId:i,roomId:1,number:1,bets:[{id:'red',amount:25}],stake:25,returned:50,net:25,settledAt:i*30000+27000})]);
    const first=await f.call(p,'insights-records');assert.equal(first.status,200);assert.equal(first.data.records.length,100);
    await f.pool.query("INSERT INTO game_records (id,player_id,epoch,record) SELECT 'new',player_id,epoch,record FROM game_records LIMIT 1");
    const second=await f.call(p,'insights-records',{epoch:first.data.epoch,cursor:first.data.nextCursor,until:first.data.until});assert.equal(second.data.records.length,100);
    const last=await f.call(p,'insights-records',{epoch:first.data.epoch,cursor:second.data.nextCursor,until:first.data.until});assert.equal(last.data.records.length,5);
  }finally{await f.close();}
});

test('SQLite import preserves balances and explicit history cursors, refuses overwrite',{skip:!url},async()=>{
  const f=await fixture(),sqlite=new DatabaseSync(':memory:');try{
    for(const file of readdirSync(new URL('../../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../../drizzle/'+file,import.meta.url),'utf8'));
    sqlite.prepare('INSERT INTO players VALUES (?,?,?,?,?,?,?,?,?,?)').run('p','p@example.test','Player','player','hash',1,2,7654321,'{"epoch":"e"}',3);
    sqlite.prepare('INSERT INTO game_records (rowid,id,player_id,epoch,record) VALUES (?,?,?,?,?)').run(42,'r','p','e','{}');
    const counts=await importSqlite(f.pool,sqlite);assert.equal(counts.players,1);
    assert.equal((await f.pool.query('SELECT balance FROM players')).rows[0].balance,7654321);
    assert.equal((await f.pool.query('SELECT record_seq FROM game_records')).rows[0].record_seq,42);
    await assert.rejects(importSqlite(f.pool,sqlite),/empty application database/);
    await f.pool.query("INSERT INTO game_records (id,player_id,epoch,record) VALUES ('r2','p','e','{}')");
    assert.equal((await f.pool.query("SELECT record_seq FROM game_records WHERE id='r2'")).rows[0].record_seq,43);
  }finally{sqlite.close();await f.close();}
});

test('PostgreSQL batches roll back all writes when a later statement fails',{skip:!url},async()=>{
  const f=await fixture();try{
    const p=await f.seed(0),client=await f.pool.connect();try{
      const db=database(client);
      await assert.rejects(db.batch([db.prepare('UPDATE players SET balance=? WHERE id=?').bind(1,p.id),db.prepare('INSERT INTO missing_table VALUES (?)').bind(1)]));
      assert.equal((await f.pool.query('SELECT balance FROM players WHERE id=$1',[p.id])).rows[0].balance,10000);
    }finally{client.release();}
  }finally{await f.close();}
});

test('operator CRUD and uploaded RNG datasets retain their PostgreSQL contract',{skip:!url},async()=>{
  const f=await fixture();try{
    const p=await f.seed(0),op=(action,body={})=>f.call(p,'admin-'+action,body,true);
    assert.equal((await op('server',{command:'stop'})).status,200);
    const made=await op('user',{operation:'add',email:'new@example.test',username:'NewTest'});assert.equal(made.status,200,JSON.stringify(made));
    const listed=await op('users',{search:'NewTest'});assert.equal(listed.status,200,JSON.stringify(listed));assert.equal(listed.data.users.length,1);
    const member=listed.data.users[0];
    assert.equal((await op('user',{operation:'edit',id:member.id,revision:member.revision,username:'Changed',balance:25000})).status,200);
    assert.equal((await op('user',{operation:'reset-player',id:member.id,confirmation:'Changed'})).status,200);
    assert.equal((await op('user',{operation:'delete',id:member.id,confirmation:'Changed'})).status,200);
    const created=await op('rng',{operation:'create',name:'Recorded test',count:3});assert.equal(created.status,200);const id=created.data.id;
    assert.equal((await op('rng',{operation:'chunk',id,chunkIndex:0,numbers:[18,11,0]})).status,200);
    const finish=await op('rng',{operation:'finish',id});assert.equal(finish.status,200,JSON.stringify(finish));
    assert.deepEqual((await op('rng-read',{id,chunkIndex:0})).data.numbers,[18,11,0]);
    assert.equal((await op('rng',{operation:'edit',id,index:0,number:7})).status,200);
    assert.equal((await op('rng',{operation:'rename',id,name:'Edited replay'})).status,200);
    assert.equal((await op('rng',{operation:'delete',id,confirmation:'Edited replay'})).status,200);
    assert.equal(Number((await f.pool.query('SELECT count(*) AS n FROM rng_chunks')).rows[0].n),0);
    assert.equal((await op('server',{command:'start'})).status,200);
  }finally{await f.close();}
});

test('standalone HTTP host serves health and enforces API origins',{skip:!url},async()=>{
  const f=await fixture(),server=httpServer(f.pool,{FRONTEND_ORIGIN:'https://frontend.example',PUBLIC_API_ORIGIN:'http://localhost:8787'});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
    assert.equal((await fetch(base+'/healthz')).status,200);
    assert.equal((await fetch(base+'/api/account/login',{method:'OPTIONS',headers:{Origin:'https://frontend.example'}})).status,204);
    assert.equal((await fetch(base+'/api/account/login',{method:'OPTIONS',headers:{Origin:'https://untrusted.example'}})).status,403);
    assert.equal((await fetch(base+'/missing')).status,404);
  }finally{await new Promise(resolve=>server.close(resolve));await f.close();}
});
