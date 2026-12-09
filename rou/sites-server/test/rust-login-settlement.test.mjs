import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {fixture} from './rust-fixture.mjs';

const password='Login settlement regression password 42!',salt='login-settlement-test';
const hash='scrypt-v1:'+salt+':'+scryptSync(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024}).toString('hex');
async function pending(number=1){
  const f=fixture(),player=f.seed(0);
  f.sqlite.prepare('UPDATE players SET password=? WHERE id=?').run(hash,player.id);
  await f.call(player,'room-join');
  f.sqlite.prepare('UPDATE room_rounds SET number=1 WHERE id=10').run();
  await f.call(player,'room-bet',{roomId:1,roundId:10,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'n:'+number,amount:100}]});
  f.time=327000;
  const login=(pass=password)=>f.call(player,'login',{email:'player0@example.test',password:pass});
  const saved=()=>{
    const row=f.sqlite.prepare('SELECT balance,profile FROM players WHERE id=?').get(player.id);
    return {balance:row.balance,wager:JSON.parse(row.profile).game.wager,
      records:f.sqlite.prepare('SELECT count(*) AS n FROM game_records').get().n,
      sessions:f.sqlite.prepare('SELECT count(*) AS n FROM sessions').get().n};
  };
  return {f,player,login,saved};
}

test('fresh login settles overdue winning and losing wagers before returning the wallet',async()=>{
  for(const [number,balance,net] of [[1,13500,3500],[2,9900,-100]]){
    const h=await pending(number);try{
      const response=await h.login();assert.equal(response.status,200);
      assert.ok(response.data.sessionToken);assert.equal(response.data.player.balance,balance);
      const wager=response.data.player.profile.game.wager;
      assert.equal(wager.settled,true);assert.equal(wager.record.net,net);
      assert.equal(h.saved().records,1);
      const again=await h.login();assert.equal(again.data.player.balance,balance);
      assert.equal(h.saved().records,1);
    }finally{h.f.sqlite.close();}
  }
});

test('login during betting or spinning leaves the live wager pending without a refund',async()=>{
  const h=await pending();try{
    for(const time of [319999,320001,326999]){
      h.f.time=time;const response=await h.login();assert.equal(response.status,200);
      assert.equal(response.data.player.balance,9900);
      assert.equal(response.data.player.profile.game.wager.settled,false);
      assert.equal(h.saved().records,0);
    }
  }finally{h.f.sqlite.close();}
});

test('invalid credentials cannot trigger settlement or issue a session',async()=>{
  const h=await pending();try{
    const before=h.saved();const response=await h.login('incorrect password');
    assert.equal(response.status,401);assert.equal(response.data.sessionToken,undefined);
    assert.deepEqual(h.saved(),before);
  }finally{h.f.sqlite.close();}
});

test('simultaneous fresh logins settle a pending wager only once',async()=>{
  const h=await pending();try{
    const responses=await Promise.all(Array.from({length:4},()=>h.login()));
    assert.ok(responses.every(r=>r.status===200&&r.data.player.balance===13500));
    assert.equal(h.saved().records,1);assert.equal(h.saved().balance,13500);
  }finally{h.f.sqlite.close();}
});

test('a temporary database failure leaves the wager saved for the next login',async()=>{
  const h=await pending();try{
    const before=h.saved(),batch=h.f.db.batch;
    h.f.db.batch=async()=>{throw Error('Simulated settlement database outage');};
    const failed=await h.login();assert.equal(failed.status,500);
    assert.equal(failed.data.sessionToken,undefined);assert.deepEqual(h.saved(),before);
    h.f.db.batch=batch;
    const retried=await h.login();assert.equal(retried.status,200);
    assert.equal(retried.data.player.balance,13500);assert.equal(h.saved().records,1);
  }finally{h.f.sqlite.close();}
});

test('a failed wallet write rolls the settlement record back and never refunds',async()=>{
  const h=await pending();try{
    const before=h.saved(),batch=h.f.db.batch;
    h.f.db.batch=async statements=>{
      statements[1].rawrun=()=>{throw Error('Simulated wallet write failure');};
      return batch(statements);
    };
    const failed=await h.login();assert.equal(failed.status,500);assert.deepEqual(h.saved(),before);
    h.f.db.batch=batch;
    const retried=await h.login();assert.equal(retried.status,200);
    assert.equal(retried.data.player.balance,13500);assert.equal(h.saved().records,1);
  }finally{h.f.sqlite.close();}
});

test('losing a response after settlement commits cannot pay or refund twice on retry',async()=>{
  const h=await pending();try{
    const batch=h.f.db.batch;
    h.f.db.batch=async statements=>{await batch(statements);throw Error('Simulated lost commit response');};
    const failed=await h.login();assert.equal(failed.status,500);
    assert.equal(failed.data.sessionToken,undefined);
    assert.equal(h.saved().balance,13500);assert.equal(h.saved().wager.settled,true);
    assert.equal(h.saved().records,1);
    h.f.db.batch=batch;
    for(let i=0;i<2;i++){
      const retried=await h.login();assert.equal(retried.status,200);
      assert.equal(retried.data.player.balance,13500);assert.equal(h.saved().records,1);
    }
  }finally{h.f.sqlite.close();}
});

test('restoring a saved session still recovers an overdue wager',async()=>{
  const h=await pending();try{
    const response=await h.f.service(new Request('http://localhost/api/account/session',{
      headers:{'X-Atelier-Client':h.player.clientId,Authorization:'Bearer '+h.player.token}
    }));
    assert.equal(response.status,200);const data=await response.json();
    assert.equal(data.player.balance,13500);assert.equal(data.player.profile.game.wager.settled,true);
    assert.equal(h.saved().records,1);
  }finally{h.f.sqlite.close();}
});
