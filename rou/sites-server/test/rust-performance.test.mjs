import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './rust-fixture.mjs';

test('ordinary polls use seven statements and expiry is enforced between cleanups',async()=>{
  const f=fixture(),p=f.seed(0);
  assert.equal((await f.call(p,'room-join')).status,200);
  const early=await f.call(p,'room-poll');assert.equal(early.status,200);assert.ok(early.queries<=8);
  f.time=310001;
  const polls=[];
  for(let i=0;i<5;i++){
    const r=await f.call(p,'room-poll');assert.equal(r.status,200);polls.push(r.queries);
  }
  assert.equal(polls.sort((a,b)=>a-b)[2],7);
  const requestId=crypto.randomUUID(),body={operation:'add',entries:[{id:'red',amount:25}],roundId:10,roomId:1,requestId};
  const bet=await f.call(p,'room-bet',body);assert.equal(bet.status,200);assert.ok(bet.queries<=15);
  const retry=await f.call(p,'room-bet',body);assert.equal(retry.data.player.balance,9975);
  assert.equal(retry.data.room.wager.bets.length,1);
  f.sqlite.prepare('UPDATE sessions SET expires_at=? WHERE player_id=?').run(Date.now()-1,p.id);
  assert.equal((await f.call(p,'room-poll')).status,401);
  f.sqlite.close();
});

test('racing completed settlements do not write or conflict with the wallet',async()=>{
  const f=fixture(),p=f.seed(0);
  try{
    await f.call(p,'room-join');
    await f.call(p,'room-bet',{operation:'add',entries:[{id:'red',amount:25}],roundId:10,roomId:1,requestId:crypto.randomUUID()});
    f.time=314001;await f.call(p,'room-poll');f.time=327001;
    let release,reads=0;const committed=new Promise(r=>release=r),prepare=f.db.prepare.bind(f.db),batch=f.db.batch.bind(f.db);
    f.db.prepare=sql=>{
      const original=prepare(sql);
      if(sql==='SELECT * FROM room_rounds WHERE id=?')return {bind(...args){
        const statement=original.bind(...args),first=statement.first.bind(statement);
        statement.first=async()=>{const value=await first();if(reads++>0)await committed;return value;};return statement;
      }};
      return original;
    };
    f.db.batch=async statements=>{const result=await batch(statements);release();return result;};
    const results=await Promise.all(Array.from({length:12},()=>f.call(p,'room-poll')));
    assert.ok(results.every(r=>r.status===200),JSON.stringify(results.filter(r=>r.status!==200)));
    assert.equal(f.sqlite.prepare('SELECT revision FROM players WHERE id=?').get(p.id).revision,2);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,1);
  }finally{f.sqlite.close();}
});
