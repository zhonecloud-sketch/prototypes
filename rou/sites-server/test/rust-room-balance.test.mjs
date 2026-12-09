import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createService} from '../rust/node.mjs';
import {fixture} from './rust-fixture.mjs';

test('the shared NPC lineup leaves room for humans and settles the same payout for both viewers',async()=>{
  const f=fixture(),a=f.seed(0),b=f.seed(1);
  try{
    const joined=await f.call(a,'room-join');assert.equal(joined.status,200);
    const bots=room=>room.seats.filter(s=>s.npc);
    assert.ok(bots(joined.data.room).length>=1&&bots(joined.data.room).length<=5);
    assert.equal((await f.call(b,'room-join')).status,200);
    const [left,right]=await Promise.all([f.call(a,'room-poll'),f.call(b,'room-poll')]);
    assert.deepEqual(left.data.room.seats,right.data.room.seats);
    assert.ok(left.data.room.seats.find(s=>s.id===b.id&&!s.npc));
    const stored=f.sqlite.prepare("SELECT value FROM runtime_state WHERE key='room-npcs:1'");
    const number=f.sqlite.prepare('SELECT number FROM room_rounds WHERE id=10').get().number;
    const seeded=JSON.parse(stored.get().value);
    seeded.lineup=[[0,[{id:'n:'+number,amount:100}]]];seeded.balances[0]=24900;
    seeded.sessions=[{index:0,seat:3,leave_round:11}];
    f.sqlite.prepare("UPDATE runtime_state SET value=? WHERE key='room-npcs:1'").run(JSON.stringify(seeded));
    f.time=314000;await Promise.all([f.call(a,'room-poll'),f.call(b,'room-poll')]);
    f.time=327000;
    const [first,second]=await Promise.all([f.call(a,'room-poll'),f.call(b,'room-poll')]);
    assert.equal(first.status,200);assert.equal(second.status,200);
    assert.deepEqual(first.data.room.payouts,second.data.room.payouts);
    const bot=bots(first.data.room)[0];
    assert.equal(bot.username,'KC Liew');assert.equal(bot.country,'Malaysia');
    assert.equal(bot.balance,28500);assert.equal(bot.payout.net,3500);
    assert.equal(first.data.player.balance,10000);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,0);
    f.time=330001;
    const next=await f.call(a,'room-poll');
    assert.equal(next.data.room.payouts[0].payout.roundId,10);
    assert.ok(!bots(next.data.room).some(s=>s.id===bot.id));
    const rotated=JSON.parse(stored.get().value);
    assert.equal(rotated.round_id,11);
    assert.ok(rotated.cooldowns[0]>=35&&rotated.cooldowns[0]<=83);
  }finally{f.sqlite.close();}
});

test('a winner who has left the room still reaches another viewer on their next poll',async()=>{
  const f=fixture(),winner=f.seed(0),viewer=f.seed(1);
  try{
    for(const player of [winner,viewer])assert.equal((await f.call(player,'room-join')).status,200);
    const number=f.sqlite.prepare('SELECT number FROM room_rounds WHERE id=10').get().number;
    assert.equal((await f.call(winner,'room-bet',{roundId:10,roomId:1,operation:'add',entries:[{id:'n:'+number,amount:10}],requestId:crypto.randomUUID()})).status,200);
    f.time=314000;await Promise.all([f.call(winner,'room-poll'),f.call(viewer,'room-poll')]);
    f.time=327000;assert.equal((await f.call(winner,'room-leave')).status,200);
    const response=await f.call(viewer,'room-poll');assert.equal(response.status,200);
    assert.ok(!response.data.room.seats.some(s=>s.id===winner.id));
    assert.equal(response.data.room.payouts.find(s=>s.id===winner.id).payout.net,350);
  }finally{f.sqlite.close();}
});

test('room publishes every seated bankroll after settlement, without waiting for each player to poll',async()=>{
  const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
  for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
  const db={prepare(sql){return {bind(...args){const q=sqlite.prepare(sql);return {async first(){return q.get(...args)||null;},async all(){return {results:q.all(...args)};},async run(){return {meta:q.run(...args)};},rawrun(){return {meta:q.run(...args)};}};}};},async batch(statements){sqlite.exec('BEGIN');try{const result=statements.map(s=>s.rawrun());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  let now=300001;
  const service=createService(db,{ACCOUNT_MODE:'test'},fetch,()=>now);
  async function call(client,action,body={}){
    const r=await service(new Request('http://localhost/api/account/'+action,{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':client.clientId,...(client.token?{Authorization:'Bearer '+client.token}:{})},body:JSON.stringify(body)}));
    const data=await r.json();assert.equal(r.status,200,action+': '+JSON.stringify(data));if(data.sessionToken)client.token=data.sessionToken;return data;
  }
  try{
    const humanSeats=room=>room.seats.filter(s=>!s.npc);
    const players=[];
    for(let i=0;i<2;i++){
      const client={clientId:crypto.randomUUID()},reg=await call(client,'register',{email:`balance${i}@example.test`,username:`Balance_${i}`,password:'Room balance test password 42!'});
      const verified=await call(client,'verify',{challengeId:reg.challengeId,code:reg.testCode});client.id=verified.player.id;players.push(client);
      await call(client,'room-join');
      const number=sqlite.prepare('SELECT number FROM room_rounds WHERE id=10').get().number;
      await call(client,'room-bet',{roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'n:'+number,amount:10}]});
    }
    const [a,b]=players;
    const before=await call(a,'room-poll');
    assert.deepEqual(humanSeats(before.room).map(s=>s.balance),[9990,9990]);
    now=314001;await call(a,'room-poll');await call(b,'room-poll');
    now=326999;const spinning=await call(a,'room-poll');
    assert.deepEqual(humanSeats(spinning.room).map(s=>s.balance),[9990,9990]);
    assert.ok(spinning.room.seats.every(s=>s.payout===null));
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,0);
    now=327000;
    const settled=await call(a,'room-poll');
    assert.deepEqual(humanSeats(settled.room).map(s=>s.balance),[10350,10350]);
    assert.equal(settled.player.balance,10350);
    assert.equal(sqlite.prepare('SELECT balance FROM players WHERE id=?').get(b.id).balance,10350);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,2);
    assert.deepEqual(Object.keys(settled.room.seats[0]).sort(),['balance','id','payout','seat','showcase','username']);
    for(const seat of humanSeats(settled.room)){
      assert.deepEqual(seat.payout,{roomId:1,roundId:10,number:settled.room.round.number,returned:360,net:350});
      assert.equal('bets' in seat.payout,false,'public animation data must not expose private wagers');
    }
    await Promise.all([call(a,'room-poll'),call(b,'room-poll')]);
    assert.deepEqual(humanSeats((await call(a,'room-poll')).room).map(s=>s.balance),[10350,10350]);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,2);
    now=331000;
    await call(b,'room-bet',{roundId:11,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'n:0',amount:10}]});
    const nextBet=await call(a,'room-poll');
    assert.equal(nextBet.room.seats.find(s=>s.id===b.id).payout?.roundId,10,'the next wager must not erase an unseen payout');
    assert.equal(nextBet.room.seats.find(s=>s.id===b.id).payout?.returned,360);
  }finally{sqlite.close();}
});

async function fullRoom(){
  const f=fixture(),players=Array.from({length:6},(_,i)=>f.seed(i));
  for(const p of players)assert.equal((await f.call(p,'room-join')).status,200);
  const number=f.sqlite.prepare('SELECT number FROM room_rounds WHERE id=10').get().number;
  const bet=async(p,entries)=>{const r=await f.call(p,'room-bet',{roundId:10,requestId:crypto.randomUUID(),operation:'add',entries});assert.equal(r.status,200,JSON.stringify(r.data));};
  async function settle(){for(const time of [314000,326000]){f.time=time;for(const p of players)assert.equal((await f.call(p,'room-poll')).status,200);}f.time=327000;}
  return {f,players,number,bet,settle};
}

test('all six winners are published to every player with no viewer-specific extra payout',async()=>{
  const {f,players,number,bet,settle}=await fullRoom();
  try{
    for(const p of players)await bet(p,[{id:'n:'+number,amount:10}]);await settle();
    const expected=players.map(p=>p.id).sort();
    for(const viewer of players){
      const r=await f.call(viewer,'room-poll');assert.equal(r.status,200);
      assert.deepEqual(r.data.room.seats.filter(s=>s.payout).map(s=>s.id).sort(),expected);
      assert.ok(r.data.room.seats.every(s=>s.payout.net===350&&s.payout.returned===360));
    }
  }finally{f.sqlite.close();}
});

test('a non-betting spectator receives the same five winning recipients without winning themselves',async()=>{
  const {f,players,number,bet,settle}=await fullRoom();
  try{
    for(const p of players.slice(0,5))await bet(p,[{id:'n:'+number,amount:10}]);await settle();
    const spectator=players[5],r=await f.call(spectator,'room-poll');assert.equal(r.status,200);
    assert.equal(r.data.player.balance,10000);assert.equal(r.data.room.seats.find(s=>s.id===spectator.id).payout,null);
    const winners=r.data.room.seats.filter(s=>s.payout).map(s=>s.id).sort();assert.deepEqual(winners,players.slice(0,5).map(p=>p.id).sort());
    for(const viewer of players.slice(0,5))assert.deepEqual((await f.call(viewer,'room-poll')).data.room.seats.filter(s=>s.payout).map(s=>s.id).sort(),winners);
  }finally{f.sqlite.close();}
});

test('positive chip returns on losing or break-even wagers are excluded from winner animation data',async()=>{
  const {f,players,number,bet,settle}=await fullRoom();
  try{
    await bet(players[0],Array.from({length:37},(_,n)=>({id:'n:'+n,amount:10})));
    await bet(players[1],Array.from({length:37},(_,n)=>n).filter(n=>n!==(number+1)%37).map(n=>({id:'n:'+n,amount:10})));
    await bet(players[2],[{id:'n:'+number,amount:10}]);await settle();
    const r=await f.call(players[5],'room-poll');assert.equal(r.status,200);
    assert.equal(r.data.room.seats.find(s=>s.id===players[0].id).balance,9990);
    assert.equal(r.data.room.seats.find(s=>s.id===players[0].id).payout,null);
    assert.equal(r.data.room.seats.find(s=>s.id===players[1].id).balance,10000);
    assert.equal(r.data.room.seats.find(s=>s.id===players[1].id).payout,null);
    assert.deepEqual(r.data.room.seats.filter(s=>s.payout).map(s=>s.id),[players[2].id]);
  }finally{f.sqlite.close();}
});
