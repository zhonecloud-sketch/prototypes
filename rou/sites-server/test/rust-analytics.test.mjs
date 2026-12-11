import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './rust-fixture.mjs';
import {analyse} from '../../client/insights-model.js';
import {serverRecords} from '../../client/server-records.js';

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
  const push={...play,roundRef:crypto.randomUUID(),bets:[{id:'red',amount:1000},{id:'black',amount:1000}]};
  assert.equal((await call(player,'analytics-solo',push)).status,200);
  assert.equal(sqlite.prepare('SELECT balance FROM players WHERE id=?').get(player.id).balance,10000);

  const overall=await call(operator,'admin-analytics',{},true);
  assert.equal(overall.status,200);
  assert.equal(overall.data.periodDays,30);
  assert.equal(overall.data.bucketMs,DAY);
  assert.deepEqual(overall.data.totals,{multiplayer:2,solo:2});
  assert.deepEqual(overall.data.days,[{day:27,stake:74,net:0,count:2,wins:1,losses:1,breakEven:0},{day:29,stake:2015,net:5,count:2,wins:1,losses:0,breakEven:1}]);
  assert.deepEqual(overall.data.expectedOutcomes,{rounds:2,wins:19/37,losses:19/37,breakEven:36/37});
  assert.deepEqual(overall.data.winRateDays,[{day:29,rounds:2,actualWins:1,expectedWins:19/37}]);
  const selected=await call(operator,'admin-analytics',{playerId:player.id},true);
  assert.equal(selected.status,200);
  assert.equal(selected.data.player.username,'Player_1');
  assert.deepEqual(selected.data.days,[{day:27,stake:37,net:-37,count:1,wins:0,losses:1,breakEven:0},{day:29,stake:2015,net:5,count:2,wins:1,losses:0,breakEven:1}]);
  const createdAt=sqlite.prepare('SELECT created_at FROM players WHERE id=?').get(player.id).created_at;
  assert.deepEqual(selected.data.players.find(p=>p.id===player.id),{id:player.id,username:'Player_1',country:null,createdAt,multiplayer:1,solo:2});
  const wider=await call(operator,'admin-analytics',{range:{fromDay:overall.data.today-35,toDay:overall.data.today}},true);
  assert.equal(wider.data.periodDays,36);
  assert.deepEqual(wider.data.totals,{multiplayer:3,solo:2});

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
  sqlite.prepare('INSERT INTO analytics_solo_rounds (player_id,round_ref,settled_at,stake,net) VALUES (?,?,?,?,?)').run(player.id,'today-solo',midnight,37,-37);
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
  assert.deepEqual(current.data.days,[{day:0,stake:74,net:0,count:2,wins:1,losses:1,breakEven:0}]);
  assert.deepEqual(current.data.players[0],{id:player.id,username:'Player_1',country:'MY',createdAt,multiplayer:1,solo:1});

  const previous=await call(operator,'admin-analytics',{range:{fromDay:today-1,toDay:today-1}},true);
  assert.equal(previous.status,200);
  assert.equal(previous.data.bucketCount,24);
  assert.deepEqual(previous.data.totals,{multiplayer:1,solo:0});
  assert.deepEqual(previous.data.guests,[{country:'SG',count:1}]);
  assert.deepEqual(previous.data.days,[{day:23,stake:37,net:37,count:1,wins:1,losses:0,breakEven:0}]);
  assert.deepEqual(previous.data.registered,current.data.registered);
  assert.equal(previous.data.players[0].createdAt,createdAt);
  assert.equal((await call(operator,'admin-analytics',{range:{fromDay:today,toDay:today-1}},true)).status,400);
  assert.equal((await call(operator,'admin-analytics',{range:{fromDay:today,toDay:today+1}},true)).status,400);
});

test('player chart matches Multiplayer Insights by source across dates and resets',async()=>{
  const {sqlite,seed,call}=fixture(),operator=seed(0),player=seed(1),other=seed(2);
  const insert=sqlite.prepare('INSERT INTO game_records (id,player_id,epoch,record) VALUES (?,?,?,?)');
  const record=(id,owner,epoch,sourceId,days,number,stake,drawKey,even=false)=>{
    const settledAt=Date.now()-days*DAY-HOUR,returned=even?stake:number===1?2*stake:0;
    const bets=even?[{id:'red',amount:stake/2},{id:'black',amount:stake/2}]:[{id:'red',amount:stake}];
    insert.run(`wager-${id}`,owner.id,epoch,JSON.stringify({roundId:id,settledAt,sourceId,drawKey,number,
      bets,stake,returned,net:returned-stake}));
  };
  record(1,player,'old-epoch','replay:archive',1,1,148,'old');
  record(2,player,'epoch-1','replay:archive',0,1,37,'repeat');
  record(3,player,'epoch-1',undefined,2,0,74,'legacy');
  record(4,player,'epoch-1','replay:archive',45,0,111,'repeat');
  record(5,other,'epoch-2','replay:archive',0,1,37,'other');
  record(6,player,'epoch-1','replay:archive',44,1,2000,'even',true);
  sqlite.prepare('INSERT INTO analytics_solo_rounds (player_id,round_ref,settled_at,stake,net) VALUES (?,?,?,?,?)').run(player.id,'solo-round',Date.now()-HOUR,37,-37);

  const personal=await call(player,'insights-records');
  assert.equal(personal.status,200);
  const records=serverRecords(personal.data.records,player.id,personal.data.epoch);
  const admin=await call(operator,'admin-analytics',{playerId:player.id,range:'today'},true);
  assert.equal(admin.status,200);
  const chart=admin.data.playerInsights;
  assert.equal(chart.resetAt,personal.data.resetAt);
  assert.deepEqual([...new Set(chart.days.map(row=>row.source))],['replay:archive','legacy']);
  assert.ok(chart.periodDays>30);
  assert.ok(chart.days.every(({day})=>Number.isInteger(day)&&day>=0&&day<chart.bucketCount));
  for(const sourceId of ['replay:archive','legacy']){
    const expected=analyse(records,{sourceId});
    assert.deepEqual(chart.expectedOutcomes[sourceId],expected.expectedOutcomes);
    const points=chart.winRateDays[sourceId];
    assert.equal(points.reduce((total,row)=>total+row.rounds,0),expected.wagered);
    assert.equal(points.reduce((total,row)=>total+row.actualWins,0),expected.outcomeCurve.at(-1).wins);
    assert.ok(Math.abs(points.reduce((total,row)=>total+row.expectedWins,0)-expected.expectedOutcomes.wins)<1e-10);
    const rows=chart.days.filter(row=>row.source===sourceId);
    const totals=rows.reduce((a,r)=>({
      count:a.count+r.count,net:a.net+r.net,stake:a.stake+r.stake,
    }),{count:0,net:0,stake:0});
    assert.deepEqual(totals,{count:expected.wagered,net:expected.net,stake:expected.stake});
    assert.ok(Math.abs(totals.stake/37+expected.expected)<1e-8);
    for(const key of ['wins','losses','breakEven']){
      assert.equal(rows.reduce((total,row)=>total+row[key],0),expected.outcomeCurve.at(-1)[key]);
    }
  }

  assert.equal((await call(player,'reset-insights',{confirmation:'RESET'})).status,200);
  const reset=await call(operator,'admin-analytics',{playerId:player.id},true);
  assert.equal(reset.status,200);
  assert.deepEqual(reset.data.playerInsights.days,[]);
  assert.deepEqual(reset.data.totals,{multiplayer:4,solo:1});
});
