import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './rust-fixture.mjs';

const DAY=86400000,HOUR=3600000,GMT_PLUS_8=8*HOUR;
const guest=()=>({clientId:crypto.randomUUID()});

test('country reporting deduplicates sessions, expires older visits and requires operator access',async()=>{
  const {sqlite,seed,call}=fixture(),operator=seed(0),player=seed(1),visitor=guest();
  assert.equal((await call(visitor,'admin-analytics',{},true)).status,401);
  assert.equal((await call(operator,'admin-analytics',{},false,'US')).status,403);
  assert.equal((await call(player,'admin-analytics',{},true)).status,403);

  assert.deepEqual((await call(visitor,'analytics-visit',{},false,'MY')).data,{recorded:true,countryCaptured:true});
  assert.equal((await call(visitor,'analytics-visit',{},false,'MY')).status,200);
  assert.equal((await call(player,'analytics-visit',{},false,'SG')).status,200);
  assert.equal((await call(player,'analytics-visit',{},false,'XX')).status,200);
  const joining=guest();
  await call(joining,'analytics-visit',{},false,'JP');
  await call({...joining,token:player.token},'analytics-visit',{},false,'SG');
  sqlite.prepare('INSERT INTO analytics_guest_visits VALUES (?,?,?)').run('expired','GB',Math.floor(Date.now()/DAY)-30);
  assert.deepEqual((await call(guest(),'analytics-visit',{},false,'invalid')).data,{recorded:true,countryCaptured:false});

  const report=await call(operator,'admin-analytics',{},true);
  assert.equal(report.status,200);
  assert.deepEqual(report.data.guests,[{country:null,count:1},{country:'MY',count:1}]);
  assert.deepEqual(report.data.registered,[{country:null,count:1},{country:'SG',count:1}]);
  assert.equal(report.data.players.find(p=>p.id===player.id).country,'SG');
  const refreshed=await call(operator,'admin-analytics',{},true,'MY');
  assert.deepEqual(refreshed.data.registered,[{country:'MY',count:1},{country:'SG',count:1}]);
  assert.equal(refreshed.data.players.find(p=>p.id===operator.id).country,'MY');
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM analytics_guest_visits').get().n,2);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM analytics_guest_visits WHERE visitor=?').get(visitor.clientId).n,0);
});

test('the report combines retained multiplayer records with validated, idempotent solo results',async()=>{
  const {sqlite,seed,call}=fixture(),operator=seed(0),player=seed(1),other=seed(2);
  const insert=sqlite.prepare('INSERT INTO game_records (id,player_id,epoch,record) VALUES (?,?,?,?)');
  insert.run('current',player.id,'prior-epoch',JSON.stringify({stake:37,net:-37,settledAt:Date.now()-2*DAY}));
  insert.run('older',player.id,'prior-epoch',JSON.stringify({stake:10,net:10,settledAt:Date.now()-35*DAY}));
  insert.run('other',other.id,'some-epoch',JSON.stringify({stake:37,net:37,settledAt:Date.now()-2*DAY}));
  const play={playerId:player.id,roundRef:crypto.randomUUID(),number:1,bets:[{id:'red',amount:10},{id:'n:2',amount:5}],stake:999,net:999};
  assert.equal((await call(guest(),'analytics-solo',play)).status,401);
  assert.equal((await call(other,'analytics-solo',play)).status,400);
  assert.equal((await call(player,'analytics-solo',{...play,number:37})).status,400);
  assert.equal((await call(player,'analytics-solo',{...play,bets:[{id:'n:1-4-5',amount:10}]})).status,400);
  assert.equal((await call(player,'analytics-solo',{...play,bets:[{id:'red',amount:Number.MAX_SAFE_INTEGER}]})).status,400);
  const duplicate=await Promise.all([call(player,'analytics-solo',play),call(player,'analytics-solo',play)]);
  assert.ok(duplicate.every(r=>r.status===200));
  assert.equal(sqlite.prepare('SELECT balance FROM players WHERE id=?').get(player.id).balance,10000);

  const overall=await call(operator,'admin-analytics',{},true);
  assert.equal(overall.status,200);
  assert.equal(overall.data.periodDays,30);
  assert.equal(overall.data.bucketMs,DAY);
  assert.deepEqual(overall.data.totals,{multiplayer:2,solo:1});
  assert.deepEqual(overall.data.days,[{day:27,stake:74,net:0,count:2},{day:29,stake:15,net:5,count:1}]);
  const selected=await call(operator,'admin-analytics',{playerId:player.id},true);
  assert.equal(selected.status,200);
  assert.equal(selected.data.player.username,'Player_1');
  assert.deepEqual(selected.data.days,[{day:27,stake:37,net:-37,count:1},{day:29,stake:15,net:5,count:1}]);
  const createdAt=sqlite.prepare('SELECT created_at FROM players WHERE id=?').get(player.id).created_at;
  assert.deepEqual(selected.data.players.find(p=>p.id===player.id),{id:player.id,username:'Player_1',country:null,createdAt,multiplayer:1,solo:1});
  const wider=await call(operator,'admin-analytics',{range:{fromDay:overall.data.today-35,toDay:overall.data.today}},true);
  assert.equal(wider.data.periodDays,36);
  assert.deepEqual(wider.data.totals,{multiplayer:3,solo:1});

  sqlite.prepare('DELETE FROM players WHERE id=?').run(player.id);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM analytics_solo_rounds').get().n,0);
  assert.equal((await call(operator,'admin-analytics',{playerId:player.id},true)).status,404);
});

test('today and custom ranges filter plays and guest visits at GMT+8 midnight',async()=>{
  const {sqlite,seed,call}=fixture(),operator=seed(0),player=seed(1);
  const today=Math.floor((Date.now()+GMT_PLUS_8)/DAY),midnight=today*DAY-GMT_PLUS_8;
  const createdAt=midnight-40*DAY;
  sqlite.prepare('UPDATE players SET created_at=? WHERE id=?').run(createdAt,player.id);
  await call(player,'analytics-visit',{},false,'MY');
  const insert=sqlite.prepare('INSERT INTO game_records (id,player_id,epoch,record) VALUES (?,?,?,?)');
  for(const [id,settledAt] of [['yesterday',midnight-1],['today',midnight],['tomorrow',midnight+DAY]]){
    insert.run(id,player.id,'epoch',JSON.stringify({stake:37,net:37,settledAt}));
  }
  sqlite.prepare('INSERT INTO analytics_solo_rounds VALUES (?,?,?,?,?)').run(player.id,'today-solo',midnight,37,-37);
  const visit=sqlite.prepare('INSERT INTO analytics_guest_visits VALUES (?,?,?)');
  visit.run('guest-yesterday','SG',today-1);
  visit.run('guest-today','MY',today);

  const current=await call(operator,'admin-analytics',{range:'today',playerId:player.id},true);
  assert.equal(current.status,200);
  assert.equal(current.data.start,midnight);
  assert.equal(current.data.periodDays,1);
  assert.equal(current.data.bucketMs,HOUR);
  assert.deepEqual(current.data.totals,{multiplayer:1,solo:1});
  assert.deepEqual(current.data.guests,[{country:'MY',count:1}]);
  assert.deepEqual(current.data.days,[{day:0,stake:74,net:0,count:2}]);
  assert.deepEqual(current.data.players[0],{id:player.id,username:'Player_1',country:'MY',createdAt,multiplayer:1,solo:1});

  const previous=await call(operator,'admin-analytics',{range:{fromDay:today-1,toDay:today-1}},true);
  assert.equal(previous.status,200);
  assert.equal(previous.data.bucketCount,24);
  assert.deepEqual(previous.data.totals,{multiplayer:1,solo:0});
  assert.deepEqual(previous.data.guests,[{country:'SG',count:1}]);
  assert.deepEqual(previous.data.days,[{day:23,stake:37,net:37,count:1}]);
  assert.deepEqual(previous.data.registered,current.data.registered);
  assert.equal(previous.data.players[0].createdAt,createdAt);
  assert.equal((await call(operator,'admin-analytics',{range:{fromDay:today,toDay:today-1}},true)).status,400);
  assert.equal((await call(operator,'admin-analytics',{range:{fromDay:today,toDay:today+1}},true)).status,400);
});
