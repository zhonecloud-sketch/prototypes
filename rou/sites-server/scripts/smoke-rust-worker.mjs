// Creates and removes only disposable QA accounts; never edits operator data.
import assert from 'node:assert/strict';
const base=process.argv[2]||'http://127.0.0.1:8791';
const origin=base.startsWith('http://127.0.0.1')?new URL(base).origin:'https://zhonecloud-sketch.github.io';
const clients=[];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(p,action,body){
 const r=await fetch(base+'/api/account/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Atelier-Request':'1','X-Atelier-Client':p.clientId,...(p.token?{Authorization:'Bearer '+p.token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();assert.equal(r.status,200,action+': '+JSON.stringify(data));assert.equal(r.headers.get('x-atelier-backend'),'rust');if(data.sessionToken)p.token=data.sessionToken;return data;
}
try{
 for(let i=0;i<2;i++){
  const tag=Date.now().toString(36)+i,p={email:`rustqa-${tag}@example.test`,username:`RustQA_${tag}`,password:crypto.randomUUID()+'aA!',clientId:crypto.randomUUID()};
  const challenge=await call(p,'register',{email:p.email,username:p.username,password:p.password});assert.ok(challenge.testCode,'Smoke signup requires labelled test-code mode.');
  await call(p,'verify',{challengeId:challenge.challengeId,code:challenge.testCode});clients.push(p);
 }
 const [a,b]=clients;const order=crypto.randomUUID();await call(a,'purchase',{productId:'chips-1m',requestId:order,result:'success'});
 assert.equal((await call(a,'purchase',{productId:'chips-1m',requestId:order,result:'success'})).player.balance,1010000);
 for(let i=0;i<2;i++)await call(a,'collectible',{itemId:'watch',requestId:crypto.randomUUID()});
 const player=(await call(a,'session')).player;assert.equal(player.wealth.copies,2);assert.equal(player.wealth.total,1010000);
 console.log('Rust runtime: signup, session, simulated checkout retries and repeat collectibles passed.');
 // Respect an operator's persisted Stop command; never start/stop the live room.
 let join;
 try{join=await call(a,'room-join',{});}catch(e){if(e.message.includes('stopped by the developer')){console.log('Room is stopped by operator; preserved that state.');process.exitCode=0;}else throw e;}
 if(join){
  await call(b,'room-join',{});let aa,bb;
  for(let i=0;i<20;i++){[aa,bb]=await Promise.all([call(a,'room-poll',{}),call(b,'room-poll',{})]);if(aa.room.serverTime%30000<14000)break;await sleep(2000);}
  assert.equal(aa.room.round.id,bb.room.round.id);assert.ok(aa.room.seats.some(s=>s.username===b.username));
  const id=aa.room.round.id;
  await Promise.all([call(a,'room-bet',{roundId:id,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'red',amount:25}]}),call(b,'room-bet',{roundId:id,requestId:crypto.randomUUID(),operation:'add',entries:[{id:'black',amount:25}]})]);
  for(let i=0;i<20;i++){[aa,bb]=await Promise.all([call(a,'room-poll',{}),call(b,'room-poll',{})]);if(aa.room.wager.settled&&bb.room.wager.settled)break;await sleep(2000);}
  assert.equal(aa.room.wager.settled,true);assert.equal(bb.room.wager.settled,true);assert.equal(aa.room.wager.record.number,bb.room.wager.record.number);
  assert.equal(aa.room.seats.find(s=>s.id===aa.player.id).balance,aa.player.balance);
  assert.equal(aa.room.seats.find(s=>s.id===bb.player.id).balance,bb.player.balance);
  assert.equal((await call(a,'room-poll',{})).player.balance,aa.player.balance);
  await Promise.all([call(a,'room-leave',{}),call(b,'room-leave',{})]);console.log('Rust runtime: two players shared a draw; settlement/retry and leaving passed.');
 }
}finally{
 for(const p of clients)await call(p,'delete-account',{password:p.password,confirmation:'DELETE'});
 console.log('Disposable QA accounts removed.');
}
