import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './rust-fixture.mjs';
const anchor=Date.parse('2026-10-17T16:00:00Z'),interval=30000,week=20160;
const numbers=readFileSync(new URL('../rust/data/2m-rng.bin',import.meta.url));
test('all rooms use consecutive weekly archive values, loop labels and stable draw keys',async()=>{
  const f=fixture(),players=Array.from({length:7},(_,i)=>f.seed(i));f.time=anchor;
  for(const player of players)assert.equal((await f.call(player,'room-join')).status,200);
  for(const slot of [0,week-1,week,numbers.length-1,numbers.length,numbers.length+1]){
    f.time=anchor+slot*interval;
    // Refresh expired seats before testing each boundary.
    for(const player of players)await f.call(player,'room-join');
    f.time+=14000;for(const player of players)await f.call(player,'room-poll');
    f.time+=6001;
    const a=await f.call(players[0],'room-poll'),b=await f.call(players[6],'room-poll');
    assert.equal(a.status,200);assert.equal(b.status,200);
    assert.notEqual(a.data.room.roomId,b.data.room.roomId);
    assert.equal(a.data.room.round.number,numbers[slot%numbers.length]);assert.equal(b.data.room.round.number,a.data.room.round.number);
    assert.equal(a.data.room.source,'recorded');assert.equal(a.data.room.feed.repeated,slot>=numbers.length);assert.equal(a.data.room.feed.record,slot%numbers.length+1);
  }
  const repeated=f.sqlite.prepare('SELECT draw_key FROM room_rounds WHERE id IN (?,?) ORDER BY id').all(anchor/interval,anchor/interval+numbers.length);
  assert.equal(repeated.length,2);assert.equal(repeated[0].draw_key,repeated[1].draw_key,'Insights identifies repeated source draws');
});
test('stop/start does not rewind the calendar, source overrides fail, accepted draws stay immutable',async()=>{
  const f=fixture(),p=f.seed(0);f.time=anchor+1000;
  await f.call(p,'room-join');const round=anchor/interval;
  await f.call(p,'room-bet',{roundId:round,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'red',amount:25}]});
  f.sqlite.prepare('UPDATE room_rounds SET number=17,source_id=?,draw_key=? WHERE id=?').run('legacy-test','legacy:cutover',round);
  await f.call(p,'admin-server',{command:'stop'},true);
  assert.equal((await f.call(p,'admin-rng',{operation:'source',id:null,startIndex:0},true)).status,400);
  f.time=anchor+14000;await f.call(p,'room-poll');
  f.time=anchor+27001;
  const result=await f.call(p,'room-poll');assert.equal(result.status,200);assert.equal(result.data.room.wager.record.number,17);
  f.time=anchor+100*interval;
  const resumed=await f.call(p,'admin-server',{command:'start'},true);assert.equal(resumed.data.runtime.feed.record,101);
  const joined=await f.call(p,'room-join');assert.equal(joined.data.room.feed.record,101);
});
