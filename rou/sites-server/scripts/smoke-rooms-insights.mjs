// Uses only disposable QA accounts; preserves operator settings and real users.
import assert from 'node:assert/strict';
const base=process.argv[2]||'http://127.0.0.1:8768',origin=base.startsWith('http://127.0.0.1')?new URL(base).origin:'https://zhonecloud-sketch.github.io';
const clients=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(p,action,body){
  const r=await fetch(base+'/api/account/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':p.clientId,...(p.token?{Authorization:'Bearer '+p.token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const d=await r.json();assert.equal(r.status,200,action+': '+JSON.stringify(d));assert.equal(r.headers.get('x-atelier-backend'),'rust');if(d.sessionToken)p.token=d.sessionToken;return d;
}
try{
  for(let i=0;i<7;i++){
    const tag=Date.now().toString(36)+i,p={clientId:crypto.randomUUID(),password:crypto.randomUUID()+'Aa!',email:`roomqa-${tag}@example.test`,username:`RoomQA_${tag}`};
    const c=await call(p,'register',{email:p.email,username:p.username,password:p.password});assert.ok(c.testCode,'Requires explicit test email mode.');
    await call(p,'verify',{challengeId:c.challengeId,code:c.testCode});clients.push(p);
  }
  const joined=await Promise.all(clients.map(p=>call(p,'room-join',{})));
  assert.ok(new Set(joined.map(d=>d.room.roomId)).size>=2,'Seven players must use at least two rooms.');
  console.log('Seven hosted QA players allocated across multiple rooms.');
  let snapshots;
  for(let n=0;n<18;n++){
    snapshots=await Promise.all(clients.map(p=>call(p,'room-poll',{})));
    if(snapshots.every(d=>d.room.serverTime-d.room.round.start<12000)&&new Set(snapshots.map(d=>d.room.round.id)).size===1)break;
    await sleep(2000);
  }
  await Promise.all(clients.map((p,i)=>call(p,'room-bet',{roomId:snapshots[i].room.roomId,roundId:snapshots[i].room.round.id,requestId:crypto.randomUUID(),operation:'add',entries:Array.from({length:37},(_,n)=>({id:'n:'+n,amount:1}))})));
  for(let n=0;n<20;n++){
    snapshots=await Promise.all(clients.map(p=>call(p,'room-poll',{})));
    if(snapshots.every(d=>d.room.wager?.settled))break;await sleep(2000);
  }
  const draws=new Map();
  for(const d of snapshots){
    assert.equal(d.room.wager.settled,true);assert.equal(d.player.balance,9999);assert.equal(d.room.wager.record.roomId,d.room.roomId);
    assert.ok(d.room.seats.length<=6);assert.equal(d.room.seats.find(s=>s.id===d.player.id).balance,9999);
    const previous=draws.get(d.room.roomId);if(previous!==undefined)assert.equal(previous,d.room.wager.record.number);draws.set(d.room.roomId,d.room.wager.record.number);
  }
  for(const p of clients){const r=await call(p,'insights-records',{});assert.equal(r.records.length,1);assert.equal(r.records[0].bets[0].nums.length,1);assert.ok(r.records[0].sourceId);assert.ok(r.records[0].drawKey);}
  await call(clients[0],'purchase',{productId:'insights-30d',requestId:crypto.randomUUID(),result:'success'});
  assert.equal((await call(clients[0],'insights-records',{})).premium,true);
  const reset=await call(clients[0],'reset-insights',{confirmation:'RESET'});assert.equal(reset.player.balance,9999);assert.equal((await call(clients[0],'insights-records',{})).records.length,0);
  console.log('Room isolation, settlement, personal records, test Insights pass and reset passed.');
}finally{
  for(const p of clients){
    // Do not abandon accepted QA wagers when a smoke assertion fails.
    try{let current=await call(p,'session');if(current.player?.profile.game?.wager?.settled===false){while(Date.now()<current.player.profile.game.wager.roundId*30000+27500)await sleep(1000);await call(p,'session');}
      await call(p,'delete-account',{password:p.password,confirmation:'DELETE'});
    }catch(e){console.error('QA cleanup needs attention for '+p.username+': '+e.message);process.exitCode=1;}
  }
  console.log('Disposable QA accounts cleaned. Operator settings were not changed.');
}
