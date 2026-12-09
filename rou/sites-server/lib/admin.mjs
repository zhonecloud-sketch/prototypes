import { timingSafeEqual } from 'node:crypto';
import { digest,token,emailAddress,playerName,passwordHash } from './security.mjs';
import { newProfile,collectionWealth } from '../shared/catalogue.js';
import { CHUNK_SIZE,readRuntime,writeRuntime } from './runtime.mjs';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
export function createAdmin(db,config,room,clock=Date.now){
  const first=(sql,...values)=>db.prepare(sql).bind(...values).first();
  const run=(sql,...values)=>db.prepare(sql).bind(...values).run();
  const rows=async(sql,...values)=>(await db.prepare(sql).bind(...values).all()).results;
  const audit=(actor,action,target)=>db.prepare('INSERT INTO operator_audit (id,actor,action,target,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),actor,action,String(target),clock());
  const log=async(actor,action,target)=>audit(actor,action,target).run();
  const stopped=async()=>{if((await readRuntime(db)).running)fail('Stop multiplayer before changing users or RNG data.');};
  async function settlePending(){
    for(const p of await rows("SELECT id FROM players WHERE json_extract(profile,'$.game.wager.settled')=0 LIMIT 500"))await room.settle(p.id);
  }
  return async(request,actor,action,body)=>{
    const admins=String(config.ADMIN_EMAILS||'').toLowerCase().split(',').map(s=>s.trim());
    const expected=String(config.ADMIN_KEY_HASH||''),actual=digest(request.headers.get('x-atelier-admin')||'');
    if(!admins.includes(actor.email)||!/^[a-f0-9]{64}$/.test(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))fail('Operator access denied. Use an authorised account and the private operator key.',403);
    await settlePending();
    if(action==='admin-status')return {runtime:await readRuntime(db),
      users:(await first('SELECT count(*) AS n FROM players')).n,
      seats:await rows('SELECT s.seat,p.username,s.last_seen FROM room_seats s JOIN players p ON p.id=s.player_id WHERE s.last_seen>?',clock()-15000),
      datasets:await rows('SELECT * FROM rng_datasets ORDER BY created_at DESC'),
      audit:await rows('SELECT * FROM operator_audit ORDER BY created_at DESC LIMIT 30')};
    if(action==='admin-server'){
      if(!['start','stop'].includes(body.command))fail('Choose Start or Stop.');
      const state=await readRuntime(db);
      if(state.source==='recorded'){
        const dataset=await first('SELECT count FROM rng_datasets WHERE id=?',state.datasetId);
        if(body.command==='stop'&&state.running&&dataset)state.resumeIndex=(state.startIndex+Math.max(0,Math.floor(clock()/30000)-state.startRound+1))%dataset.count;
        if(body.command==='start'&&!state.running){state.startIndex=state.resumeIndex??state.startIndex;state.startRound=Math.floor(clock()/30000)+1;}
      }
      state.running=body.command==='start';
      state.changedAt=clock();state.changedBy=actor.email;
      await writeRuntime(db,state);await log(actor.email,body.command,'multiplayer');
      return {runtime:state};
    }
    if(action==='admin-users'){
      const offset=integer(body.offset,0,10000000)?body.offset:0;
      const search=String(body.search||'').slice(0,100),pattern='%'+search.replace(/[\\%_]/g,'\\$&')+'%';
      const found=await rows("SELECT id,email,username,balance,profile,revision,created_at FROM players WHERE email LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\' ORDER BY created_at,id LIMIT 51 OFFSET ?",pattern,pattern,offset);
      return {users:found.slice(0,50).map(p=>{const profile=JSON.parse(p.profile);return {id:p.id,email:p.email,username:p.username,balance:p.balance,wealth:collectionWealth(profile,p.balance),revision:p.revision,createdAt:p.created_at,resetAt:profile.resetAt};}),hasMore:found.length>50};
    }
    if(action==='admin-user'){
      await stopped();
      if(body.operation==='add'){
        if(config.ACCOUNT_MODE!=='test')fail('Developer-created accounts are available only in test mode.');
        const email=emailAddress(body.email),username=playerName(body.username),id=crypto.randomUUID();
        const password=token().slice(0,24),invite=token(),profile=newProfile(clock());
        if(await first('SELECT id FROM players WHERE email=? OR username_key=?',email,username.toLowerCase()))fail('That email or username already exists.');
        await db.batch([
          db.prepare('INSERT INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)').bind(id,email,username,username.toLowerCase(),await passwordHash(password),clock(),clock(),10000,JSON.stringify(profile)),
          db.prepare('INSERT INTO tester_invites (email,hash) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET hash=excluded.hash').bind(email,digest(invite)),
          audit(actor.email,'add-test-player',id),
        ]);
        return {message:'Test player created. Deliver these private credentials only to this tester. No email was sent.',credentials:{email,password,invite}};
      }
      const p=await first('SELECT * FROM players WHERE id=?',String(body.id||''));if(!p)fail('Player not found.',404);
      const profile=JSON.parse(p.profile),wager=profile.game?.wager;
      if(wager&&!wager.settled&&wager.bets.length)fail('This player has an accepted wager. Wait for settlement before changing the account.');
      if(body.operation==='invite'){
        const invite=token();
        await db.batch([db.prepare('INSERT INTO tester_invites (email,hash) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET hash=excluded.hash').bind(p.email,digest(invite)),db.prepare('DELETE FROM frontend_access WHERE email=?').bind(p.email),audit(actor.email,'replace-test-invitation',p.id)]);
        return {message:'Previous invitation connections are revoked. Keep this replacement private.',credentials:{email:p.email,invite}};
      }
      if(body.operation==='delete'){
        if(p.id===actor.id)fail('You cannot delete the account currently operating this page.');
        if(body.confirmation!==p.username)fail('Type the exact username to confirm deletion.');
        await db.batch([db.prepare('DELETE FROM challenges WHERE email=?').bind(p.email),db.prepare('DELETE FROM frontend_access WHERE email=?').bind(p.email),db.prepare('DELETE FROM tester_invites WHERE email=?').bind(p.email),db.prepare('DELETE FROM players WHERE id=?').bind(p.id),audit(actor.email,'delete-player',p.id)]);
        return {message:'Player and associated records deleted.'};
      }
      let balance=p.balance,username=p.username,next=profile;
      if(body.operation==='edit'){
        if(body.revision!==p.revision)fail('The player changed. Refresh before saving.',409);
        username=playerName(body.username);
        if(!integer(body.balance,0,Number.MAX_SAFE_INTEGER))fail('Enter a non-negative whole-chip balance.');
        balance=body.balance;collectionWealth(profile,balance);
      }else if(['reset-records','reset-player'].includes(body.operation)){
        if(body.confirmation!==p.username)fail('Type the exact username to confirm the reset.');
        if(body.operation==='reset-player'){next=newProfile(clock());balance=10000;}
        else{next.epoch=crypto.randomUUID();next.resetAt=clock();if(next.game){next.game.net=0;next.game.recent=[];next.game.lastBets=[];next.game.wager=null;}}
      }else fail('Unknown user operation.');
      const updated=await db.batch([
        db.prepare('INSERT INTO operator_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM players WHERE id=? AND revision=?)').bind(crypto.randomUUID(),actor.email,body.operation,p.id,clock(),p.id,p.revision),
        db.prepare('UPDATE players SET username=?,username_key=?,balance=?,profile=?,revision=revision+1 WHERE id=? AND revision=?').bind(username,username.toLowerCase(),balance,JSON.stringify(next),p.id,p.revision),
      ]);
      if(!updated[1].meta.changes)fail('The player changed. Refresh before saving.',409);
      return {message:body.operation==='reset-records'?'Current analysis record restarted; wealth preserved.':'Player updated.'};
    }
    if(action==='admin-rng-read'){
      const dataset=await first('SELECT * FROM rng_datasets WHERE id=?',String(body.id||''));if(!dataset)fail('RNG database not found.',404);
      const index=integer(body.chunkIndex,0,Math.ceil(dataset.count/CHUNK_SIZE)-1)?body.chunkIndex:0;
      const chunk=await first('SELECT numbers FROM rng_chunks WHERE dataset_id=? AND chunk_index=?',dataset.id,index);
      return {dataset,chunkIndex:index,chunkSize:CHUNK_SIZE,numbers:chunk?JSON.parse(chunk.numbers):[]};
    }
    if(action==='admin-rng'){
      await stopped();
      const state=await readRuntime(db),operation=body.operation;
      if(operation==='create'){
        if(!integer(body.count,1,2000000))fail('Import between 1 and 2,000,000 numbers.');
        const name=String(body.name||'').trim().slice(0,120);if(!name)fail('Give this database a name.');
        const id=crypto.randomUUID();await run('INSERT INTO rng_datasets (id,name,count,ready,created_at) VALUES (?,?,?,0,?)',id,name,body.count,clock());await log(actor.email,'create-rng',id);
        return {id,chunkSize:CHUNK_SIZE};
      }
      if(operation==='source'){
        if(body.id){const d=await first('SELECT * FROM rng_datasets WHERE id=? AND ready=1',body.id);if(!d)fail('Finish uploading this database first.');if(!integer(body.startIndex,0,d.count-1))fail('Choose a valid starting record.');}
        Object.assign(state,{source:body.id?'recorded':'crypto',datasetId:body.id||null,startIndex:body.startIndex||0,startRound:Math.floor(clock()/30000)+1});
        delete state.resumeIndex;
        await writeRuntime(db,state);await log(actor.email,'select-rng',body.id||'crypto');return {runtime:state,message:'Source selected. It takes effect from the next full round after Start.'};
      }
      const d=await first('SELECT * FROM rng_datasets WHERE id=?',String(body.id||''));if(!d)fail('RNG database not found.',404);
      if(operation==='chunk'){
        if(d.ready)fail('A completed import cannot accept upload chunks.');
        const index=body.chunkIndex,ns=body.numbers;
        if(!integer(index,0,Math.ceil(d.count/CHUNK_SIZE)-1)||!Array.isArray(ns)||ns.length!==Math.min(CHUNK_SIZE,d.count-index*CHUNK_SIZE)||ns.some(n=>!integer(n,0,36)))fail('Invalid RNG chunk. Every result must be a whole number from 0 to 36.');
        await run('INSERT INTO rng_chunks (dataset_id,chunk_index,count,numbers) VALUES (?,?,?,?) ON CONFLICT(dataset_id,chunk_index) DO UPDATE SET count=excluded.count,numbers=excluded.numbers',d.id,index,ns.length,JSON.stringify(ns));
        return {uploaded:(index*CHUNK_SIZE)+ns.length,total:d.count};
      }
      if(operation==='finish'){
        const totals=await first('SELECT count(*) AS chunks,sum(count) AS total FROM rng_chunks WHERE dataset_id=?',d.id);
        if(totals.chunks!==Math.ceil(d.count/CHUNK_SIZE)||totals.total!==d.count)fail('Upload is incomplete. Remove this draft and import the file again.');
        await run('UPDATE rng_datasets SET ready=1 WHERE id=?',d.id);await log(actor.email,'finish-rng',d.id);return {message:'RNG database imported.'};
      }
      if(operation==='rename'){
        const name=String(body.name||'').trim().slice(0,120);if(!name)fail('Enter a name.');
        await run('UPDATE rng_datasets SET name=? WHERE id=?',name,d.id);
      }else if(operation==='edit'){
        if(!d.ready||!integer(body.index,0,d.count-1)||!integer(body.number,0,36))fail('Enter a valid record number and roulette result.');
        if(state.datasetId===d.id)fail('Select server RNG before editing this database.');
        const chunkIndex=Math.floor(body.index/CHUNK_SIZE),chunk=await first('SELECT numbers FROM rng_chunks WHERE dataset_id=? AND chunk_index=?',d.id,chunkIndex);
        const ns=JSON.parse(chunk.numbers);ns[body.index%CHUNK_SIZE]=body.number;
        await run('UPDATE rng_chunks SET numbers=? WHERE dataset_id=? AND chunk_index=?',JSON.stringify(ns),d.id,chunkIndex);
      }else if(operation==='delete'){
        if(state.datasetId===d.id)fail('Select server RNG before deleting the active database.');
        if(body.confirmation!==d.name)fail('Type the database name to confirm deletion.');
        await run('DELETE FROM rng_datasets WHERE id=?',d.id);
      }else fail('Unknown RNG operation.');
      await log(actor.email,operation+'-rng',d.id);return {message:'RNG database updated.'};
    }
    fail('Unknown operator action.',404);
  };
}
