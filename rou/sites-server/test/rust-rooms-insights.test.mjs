import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './rust-fixture.mjs';

test('60 concurrent players receive ten private six-seat rooms, with no overbooking',async()=>{
  const f=fixture();try{
    const players=Array.from({length:61},(_,i)=>f.seed(i));
    const joined=await Promise.all(players.map(p=>f.call(p,'room-join')));
    assert.equal(joined.filter(r=>r.status===200).length,60);
    assert.equal(joined.filter(r=>r.status===409).length,1);
    const admitted=joined.map((r,i)=>({response:r,player:players[i]})).filter(x=>x.response.status===200);
    const rejected=players[joined.findIndex(r=>r.status===409)];
    const rooms=new Map();
    admitted.forEach(({response:r})=>rooms.set(r.data.room.roomId,(rooms.get(r.data.room.roomId)||0)+1));
    assert.equal(rooms.size,10);assert.ok([...rooms.values()].every(n=>n===6));
    const rounds=await Promise.all(admitted.map(({player})=>f.call(player,'room-poll')));
    for(let i=0;i<60;i++){
      const room=rounds[i].data.room;assert.equal(room.seats.length,6);assert.ok(room.seats.some(s=>s.id===admitted[i].player.id));
      assert.deepEqual(room.seats.map(s=>s.seat),[1,2,3,4,5,6]);assert.equal(room.round.number,null);
      assert.ok(room.seats.every(s=>!('email' in s)));
    }
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM room_rounds').get().n,10);
    const repeat=admitted[0];
    const repeated=await Promise.all(Array.from({length:6},()=>f.call(repeat.player,'room-join')));
    assert.ok(repeated.every(r=>r.data.room.roomId===repeat.response.data.room.roomId));
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM room_seats WHERE player_id=?').get(repeat.player.id).n,1);
    const op=players[0];const status=await f.call(op,'admin-status',{},true);
    assert.equal(status.data.rooms.length,10);assert.equal(status.data.runtime.maxRooms,10);
    assert.equal((await f.call(op,'admin-capacity',{maxRooms:9},true)).status,409);
    assert.equal((await f.call(op,'admin-capacity',{maxRooms:11},true)).status,400);
    for(const x of admitted.filter(x=>x.response.data.room.roomId===10))assert.equal((await f.call(x.player,'room-leave')).status,200);
    assert.equal((await f.call(op,'admin-capacity',{maxRooms:9},true)).status,200);
    assert.equal((await f.call(rejected,'room-join')).status,409);
    assert.equal((await f.call(op,'admin-capacity',{maxRooms:10},true)).status,200);
    assert.equal((await f.call(rejected,'room-join')).data.room.roomId,10);
    f.time+=16000;const recycled=await f.call(players[0],'room-join');assert.equal(recycled.data.room.roomId,1);
    console.log('60-player local Rust allocation/poll batch:',Math.round(rounds.reduce((s,r)=>s+r.ms,0)/60),'ms mean concurrent elapsed; not a hosted capacity benchmark.');
  }finally{f.sqlite.close();}
});

test('room-scoped draws and bankrolls settle independently; pending stakes retain their room',async()=>{
  const f=fixture();try{
    const ps=Array.from({length:7},(_,i)=>f.seed(i));for(const p of ps)assert.equal((await f.call(p,'room-join')).status,200);
    // Deterministic fixture draws prove that room 2 cannot settle using room 1.
    f.sqlite.prepare('UPDATE room_rounds SET number=1 WHERE id=10').run();
    f.sqlite.prepare('UPDATE room_rounds SET number=2 WHERE id=-10002').run();
    for(const [p,roomId] of [[ps[0],1],[ps[6],2]]){
      assert.equal((await f.call(p,'room-bet',{roomId,roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'n:1',amount:100}]})).status,200);
    }
    assert.equal((await f.call(ps[6],'room-bet',{roomId:1,roundId:10,requestId:crypto.randomUUID(),operation:'clear'})).status,409);
    f.time=314001;await f.call(ps[0],'room-poll');
    f.time=316001;assert.equal((await f.call(ps[6],'room-join')).data.room.roomId,2);
    f.time=327000;
    const a=await f.call(ps[0],'room-poll'),b=await f.call(ps[6],'room-poll');
    assert.equal(a.data.player.balance,13500);assert.equal(b.data.player.balance,9900);
    assert.equal(a.data.room.wager.record.roomId,1);assert.equal(b.data.room.wager.record.roomId,2);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,2);
  }finally{f.sqlite.close();}
});

test('Insights reads only the authenticated current epoch, paginates a stable snapshot and resets without wealth loss',async()=>{
  const f=fixture();try{
    const a=f.seed(0,{insightsUntil:Date.now()+86400000}),b=f.seed(1);
    const insert=f.sqlite.prepare('INSERT INTO game_records VALUES (?,?,?,?)');
    function row(id=1){return {roundId:id,roomId:1,number:1,bets:[{id:'red',amount:25}],stake:25,returned:50,net:25,settledAt:id*30000+27000};}
    for(let i=1;i<=250;i++)insert.run('a-'+i,a.id,'epoch-0',JSON.stringify(row(i)));
    insert.run('old',a.id,'old-epoch',JSON.stringify(row()));insert.run('b-only',b.id,'epoch-1',JSON.stringify(row()));
    const first=await f.call(a,'insights-records',{playerId:b.id});assert.equal(first.data.records.length,100);assert.equal(first.data.premium,true);
    assert.equal(first.data.records[0].bets[0].gross,2);assert.equal(first.data.records[0].bets[0].nums.length,18);
    insert.run('new-arrival',a.id,'epoch-0',JSON.stringify(row(251)));
    const second=await f.call(a,'insights-records',{epoch:first.data.epoch,cursor:first.data.nextCursor,until:first.data.until});assert.equal(second.data.records.length,100);
    const third=await f.call(a,'insights-records',{epoch:first.data.epoch,cursor:second.data.nextCursor,until:first.data.until});assert.equal(third.data.records.length,50);assert.equal(third.data.nextCursor,null);
    assert.equal((await f.call(b,'insights-records')).data.records.length,1);
    assert.equal((await f.call(a,'insights-records',{epoch:'epoch-1'})).status,409);
    const reset=await f.call(a,'reset-insights',{confirmation:'RESET'});assert.equal(reset.status,200);assert.equal(reset.data.player.balance,10000);assert.equal(reset.data.player.profile.insightsUntil>Date.now(),true);
    assert.equal((await f.call(a,'insights-records')).data.records.length,0);
    assert.equal((await f.call(a,'insights-records',{epoch:first.data.epoch})).status,409);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records WHERE player_id=?').get(a.id).n,252);
    await f.call(a,'room-join');await f.call(a,'room-bet',{roomId:1,roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'red',amount:25}]});
    assert.equal((await f.call(a,'reset-insights',{confirmation:'RESET'})).status,400);
  }finally{f.sqlite.close();}
});

test('settling a full room stays within 50 database statements and never touches another room',async()=>{
  const f=fixture();try{
    const ps=Array.from({length:12},(_,i)=>f.seed(i));
    for(const p of ps){const joined=await f.call(p,'room-join');await f.call(p,'room-bet',{roomId:joined.data.room.roomId,roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'red',amount:25}]});}
    f.time=314001;for(const p of ps)await f.call(p,'room-poll');
    f.time=327000;const r=await f.call(ps[0],'room-poll');assert.equal(r.status,200);assert.ok(r.queries<=50,`${r.queries} database statements`);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,6);
    assert.equal(JSON.parse(f.sqlite.prepare('SELECT profile FROM players WHERE id=?').get(ps[6].id).profile).game.wager.settled,false);
  }finally{f.sqlite.close();}
});
