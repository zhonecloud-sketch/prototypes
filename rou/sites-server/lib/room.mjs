import { randomInt } from 'node:crypto';
import { readRuntime,recordedNumber } from './runtime.mjs';
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
export const ROOM_BETS=new Map();
const add=(numbers,id='n:'+numbers.join('-'))=>ROOM_BETS.set(id,{numbers,gross:36/numbers.length});
for(let n=0;n<=36;n++)add([n]);
for(let n=1;n<=36;n++){
  if(n%3!==0)add([n,n+1]);if(n<=33)add([n,n+3]);
  if(n%3===1){add([n,n+1,n+2]);if(n<=31)add([n,n+1,n+2,n+3,n+4,n+5]);}
  if(n<=32&&n%3!==0)add([n,n+1,n+3,n+4]);
}
for(const ns of [[0,1],[0,2],[0,3],[0,1,2],[0,2,3],[0,1,2,3]])add(ns);
const red=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const ns=Array.from({length:36},(_,i)=>i+1);
for(const [id,select] of Object.entries({red:n=>red.has(n),black:n=>!red.has(n),odd:n=>n%2,even:n=>n%2===0,low:n=>n<=18,high:n=>n>=19}))add(ns.filter(select),id);
for(let i=1;i<=3;i++){add(ns.filter(n=>(n-1)%3===i-1),'column'+i);add(ns.slice((i-1)*12,i*12),'dozen'+i);}
export const roomClock=(now=Date.now())=>({id:Math.floor(now/30000),start:Math.floor(now/30000)*30000,elapsed:now%30000});
export function roomReturn(bets,number){return bets.reduce((sum,b)=>sum+(ROOM_BETS.get(b.id).numbers.includes(number)?b.amount*ROOM_BETS.get(b.id).gross:0),0);}

export function createRoom(db,mutate,clock=Date.now) {
  const first=(sql,...args)=>db.prepare(sql).bind(...args).first();
  const run=(sql,...args)=>db.prepare(sql).bind(...args).run();
  async function round(id){
    const existing=await first('SELECT * FROM room_rounds WHERE id=?',id);if(existing)return existing;
    const state=await readRuntime(db),number=await recordedNumber(db,state,id);
    await run('INSERT OR IGNORE INTO room_rounds (id,number) VALUES (?,?)',id,number??randomInt(37));
    return first('SELECT * FROM room_rounds WHERE id=?',id);
  }
  async function settle(id){
    const p=await first('SELECT profile FROM players WHERE id=?',id);
    const wager=p&&JSON.parse(p.profile).game?.wager;
    if(!wager||wager.settled||clock()<wager.roundId*30000+27000)return;
    const draw=await round(wager.roundId);
    await mutate(id,(profile,balance)=>{
      const w=profile.game?.wager;
      if(!w||w.settled||w.roundId!==draw.id)return {profile,balance};
      const stake=w.bets.reduce((s,b)=>s+b.amount,0),returned=roomReturn(w.bets,draw.number);
      const record={roundId:w.roundId,number:draw.number,bets:w.bets,stake,returned,net:returned-stake,settledAt:clock()};
      w.settled=true;w.record=record;
      profile.game.lastPayout={roomId:1,roundId:record.roundId,number:draw.number,returned,net:record.net};
      profile.game.net=(profile.game.net||0)+record.net;
      profile.game.lastBets=w.bets;
      profile.game.recent=[...(profile.game.recent||[]),draw.number].slice(-222);
      return {profile,balance:balance+returned,record:stake?record:null};
    });
  }
  async function snapshot(playerId){
    await settle(playerId);
    const time=roomClock(clock()),draw=await round(time.id);
    const p=await first('SELECT profile FROM players WHERE id=?',playerId);
    const profile=JSON.parse(p.profile);
    const rows=await db.prepare('SELECT s.seat,p.id,p.username,p.balance,p.profile FROM room_seats s JOIN players p ON p.id=s.player_id WHERE s.last_seen>? ORDER BY s.seat').bind(clock()-15000).all();
    const runtime=await readRuntime(db);
    return {serverTime:clock(),running:runtime.running,source:runtime.source,round:{id:time.id,start:time.start,number:time.elapsed>=20000?draw.number:null},
      wager:profile.game?.wager||null,lastBets:profile.game?.lastBets||[],recent:profile.game?.recent||[],net:profile.game?.net||0,
      seats:rows.results.map(r=>{const p=JSON.parse(r.profile),w=p.game?.wager,s=p.game?.lastPayout,c=Number.isSafeInteger(s?.net)?s:(w?.settled?w.record:null);return {seat:r.seat,id:r.id,username:r.username,balance:r.balance,showcase:p.showcase,
        payout:c?.returned>0&&c.net>0&&(c.roomId||1)===1&&c.roundId>=time.id-1&&c.roundId<=time.id?{roomId:1,roundId:c.roundId,number:c.number,returned:c.returned,net:c.net}:null};})};
  }
  return {settle,async handle(action,playerId,body){
    await settle(playerId);
    if(['room-join','room-bet'].includes(action)&&!(await readRuntime(db)).running)fail('Multiplayer is stopped by the developer. Please try again after it starts.');
    if(action==='room-join'){
      await run('DELETE FROM room_seats WHERE last_seen<?',clock()-15000);
      // D1 limits compound SELECT terms; VALUES supports all six seats.
      await run('INSERT OR IGNORE INTO room_seats (seat,player_id,last_seen) SELECT column1,?,? FROM (VALUES (1),(2),(3),(4),(5),(6)) WHERE column1 NOT IN (SELECT seat FROM room_seats) ORDER BY column1 LIMIT 1',playerId,clock());
      if(!await first('SELECT seat FROM room_seats WHERE player_id=?',playerId))fail('This six-player room is full. Please try again shortly.');
    }
    if(action==='room-leave'){
      const p=await first('SELECT profile FROM players WHERE id=?',playerId),w=JSON.parse(p.profile).game?.wager;
      if(w&&!w.settled&&w.bets.length)fail('Wait for the accepted wager to settle before leaving the room.');
      await run('DELETE FROM room_seats WHERE player_id=?',playerId);return {left:true};
    }
    if(!await first('SELECT seat FROM room_seats WHERE player_id=? AND last_seen>?',playerId,clock()-15000))fail('Your seat expired. Return to launch and join Multiplayer again.');
    await run('UPDATE room_seats SET last_seen=? WHERE player_id=?',clock(),playerId);
    if(action==='room-bet'){
      if(!/^[a-zA-Z0-9-]{16,80}$/.test(body.requestId||''))fail('Invalid wager reference.');
      if(!['add','undo','clear'].includes(body.operation))fail('Unknown wager operation.');
      const entries=body.entries||[];
      if(body.operation==='add'&&(!Array.isArray(entries)||!entries.length||entries.length>50||entries.some(b=>!ROOM_BETS.has(b.id)||!Number.isSafeInteger(b.amount)||b.amount<=0)))fail('Invalid wager.');
      await mutate(playerId,(profile,balance)=>{
        const time=roomClock(clock());
        if(body.roundId!==time.id||time.elapsed>=20000)fail('Betting is closed for this round.');
        profile.game||={recent:[],net:0,lastBets:[]};
        if(profile.game.wager?.roundId!==time.id)profile.game.wager={roundId:time.id,bets:[],requests:[],settled:false};
        const w=profile.game.wager;if(w.requests.includes(body.requestId))return {profile,balance};
        if(w.requests.length>=300)fail('This round has reached its action limit.');
        const before=w.bets.reduce((s,b)=>s+b.amount,0);
        if(body.operation==='add')w.bets.push(...entries.map(b=>({id:b.id,amount:b.amount,group:body.requestId})));
        if(body.operation==='clear')w.bets=[];
        if(body.operation==='undo'){const last=w.bets.at(-1);if(last)w.bets=w.bets.filter(b=>b.group!==last.group);}
        const after=w.bets.reduce((s,b)=>s+b.amount,0),remaining=balance+before-after;
        if(remaining<0)fail('Your available bankroll does not cover this wager.');
        if(w.bets.length>300||!Number.isSafeInteger(remaining+after*36))fail('The wager exceeds the supported limit.');
        w.requests.push(body.requestId);return {profile,balance:remaining};
      });
    }
    return snapshot(playerId);
  }};
}
