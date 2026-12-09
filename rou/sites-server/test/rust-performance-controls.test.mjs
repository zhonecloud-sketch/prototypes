import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {fixture} from './rust-fixture.mjs';

const key='7'.repeat(64),hash=createHash('sha256').update(key).digest('hex');
function setup(config={}){
  const f=fixture({PERF_TEST_KEY_HASH:hash,PERF_TEST_UNTIL:String(Date.now()+3600000),ROOM_CAPACITY_LIMIT:'100',...config});
  const run=randomUUID(),control=(operation,body={},token=key)=>f.call({clientId:randomUUID(),token},'perf-control',{run,operation,...body});
  return {f,run,control};
}

test('simulation controls require the expiring owner key and reject other runs',async()=>{
  const {f,control}=setup();try{
    assert.equal((await control('start',{maxRooms:100},'0'.repeat(64))).status,403);
    assert.equal((await control('start',{maxRooms:100})).status,200);
    const other=await f.call({clientId:randomUUID(),token:key},'perf-control',{operation:'seed',run:randomUUID(),offset:0,count:1});
    assert.equal(other.status,404);
    assert.equal((await control('seed',{offset:0,count:11})).status,400);
  }finally{f.sqlite.close();}
  const disabled=setup({PERF_TEST_KEY_HASH:''});
  try{assert.equal((await disabled.control('start',{maxRooms:1})).status,403);}finally{disabled.f.sqlite.close();}
  const expired=setup({PERF_TEST_UNTIL:String(Date.now()-1000)});
  try{assert.equal((await expired.control('start',{maxRooms:1})).status,403);}finally{expired.f.sqlite.close();}
});

test('simulation cleanup only removes labelled accounts after normal settlement',async()=>{
  const {f,control,run}=setup();try{
    const real=f.seed(99);
    assert.equal((await control('start',{maxRooms:100})).status,200);
    assert.equal((await control('start',{maxRooms:100})).status,200);
    assert.match(f.sqlite.prepare("SELECT value FROM runtime_state WHERE key='room'").get().value,/"maxRooms":100(?:,|})/);
    const seeded=await control('seed',{offset:0,count:2});assert.equal(seeded.status,200);
    const [p]=seeded.data.clients;
    assert.ok(p.id.startsWith('perf-'+run));
    assert.equal((await f.call(p,'room-join')).status,200);
    assert.equal((await f.call(p,'room-bet',{operation:'add',roundId:10,roomId:1,requestId:randomUUID(),entries:[{id:'red',amount:25}]})).status,200);
    assert.equal((await control('purge',{offset:0,count:2})).status,409);
    assert.equal((await control('finish')).status,400);
    f.time=314001;await f.call(p,'room-poll');
    f.time=327001;assert.equal((await f.call(p,'room-poll')).status,200);
    const report=await control('inspect',{offset:0,count:2});
    assert.equal(report.data.players.length,2);assert.equal(report.data.records.length,1);
    assert.equal((await control('purge',{offset:0,count:2})).data.removed,2);
    // A concurrent operator Stop must survive restoration of the room limit.
    f.sqlite.prepare("UPDATE runtime_state SET value=json_set(value,'$.running',json('false')) WHERE key='room'").run();
    assert.equal((await control('finish')).data.capacityRestored,true);
    const state=JSON.parse(f.sqlite.prepare("SELECT value FROM runtime_state WHERE key='room'").get().value);
    assert.equal(state.maxRooms,10);assert.equal(state.running,false);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM players WHERE id=?').get(real.id).n,1);
    assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,0);
  }finally{f.sqlite.close();}
});

test('shared cleanup executes four deletes once across a wave of visitors',async()=>{
  const f=fixture(),prepare=f.db.prepare.bind(f.db);let deletes=0;
  f.db.prepare=sql=>{if(/^DELETE FROM (limits|sessions|challenges|frontend_access) /.test(sql))deletes++;return prepare(sql);};
  try{
    const ps=Array.from({length:6},(_,i)=>f.seed(i));
    for(const p of ps)assert.equal((await f.call(p,'room-join')).status,200);
    assert.equal(deletes,4);
  }finally{f.sqlite.close();}
});
