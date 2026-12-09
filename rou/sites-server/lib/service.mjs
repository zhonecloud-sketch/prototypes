import { newProfile, acquire, simulatePurchase, collectionWealth, COLLECTIBLES } from '../shared/catalogue.js';
import { digest, token, code, emailAddress, playerName, passwordHash, passwordMatches, sameOrigin } from './security.mjs';
import { allowedOrigin, cors, connectFrontend } from './frontend-access.mjs';
import { createRoom } from './room.mjs';
import { createAdmin } from './admin.mjs';

const DAY = 86400000, fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });

// The injected database follows the D1 API, allowing the same service to run in tests.
export function createService(db, config = {}, send = fetch, clock = Date.now) {
  const first = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  async function limit(key, maximum, duration) {
    const now = Date.now(), bucket = Math.floor(now / duration), hash = digest(`${key}:${bucket}`);
    const row = await first('INSERT INTO limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count', hash, now + duration);
    if (row.count > maximum) fail('Too many attempts. Please wait and try again.', 429);
  }
  async function clean() {
    await db.batch([
      db.prepare('DELETE FROM limits WHERE expires_at < ?').bind(Date.now()),
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
      db.prepare('DELETE FROM challenges WHERE expires_at < ?').bind(Date.now()),
      db.prepare('DELETE FROM frontend_access WHERE expires_at < ?').bind(Date.now()),
    ]);
  }
  const publicPlayer = p => ({ id:p.id, email:p.email, username:p.username, verifiedAt:p.verified_at,
    balance:p.balance, profile:JSON.parse(p.profile), wealth:collectionWealth(JSON.parse(p.profile),p.balance) });
  function visitor(request) {
    const client=request.headers.get('x-atelier-client');
    if(/^[a-f0-9-]{36}$/i.test(client||''))return `browser:${client}`;
    if (['localhost','127.0.0.1','[::1]'].includes(new URL(request.url).hostname)) return request.headers.get('oai-authenticated-user-id') || 'local-preview';
    fail('Reload the game before trying again.',400);
  }
  function cookie(request, value, remember = false) {
    return `atelier_session=${value}; Path=/; HttpOnly; SameSite=Strict${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}${value ? remember ? '; Max-Age=2592000' : '' : '; Max-Age=0'}`;
  }
  async function loginSession(request, p, remember) {
    const raw = token(), now = Date.now();
    await run('INSERT INTO sessions (hash,player_id,visitor,created_at,expires_at) VALUES (?,?,?,?,?)', digest(raw),p.id,visitor(request),now,now+(remember?30*DAY:DAY));
    return json({player:publicPlayer(p),sessionToken:raw},200,{'Set-Cookie':cookie(request,raw,remember)});
  }
  async function session(request) {
    const bearer=request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const raw = bearer || request.headers.get('cookie')?.match(/(?:^|;\s*)atelier_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (!raw) return null;
    const p = bearer
      ? await first('SELECT p.*,s.hash AS session_hash FROM players p JOIN sessions s ON s.player_id=p.id WHERE s.hash=? AND s.expires_at>?',digest(raw),Date.now())
      : await first('SELECT p.*,s.hash AS session_hash FROM players p JOIN sessions s ON s.player_id=p.id WHERE s.hash=? AND s.visitor=? AND s.expires_at>?',digest(raw),visitor(request),Date.now());
    return p;
  }
  async function available(email,username) {
    if(await first('SELECT id FROM players WHERE email=?',email))fail('This email is already registered. Sign in to your account.');
    if(await first('SELECT id FROM players WHERE username_key=?',username.toLowerCase()))fail('This username is already taken. Choose a different username.');
  }
  async function sendCode(email, purpose, payload, who) {
    await limit(`email:${email}`,5,3600000);
    const previous = await first('SELECT created_at FROM challenges WHERE email=? AND purpose=? ORDER BY created_at DESC LIMIT 1',email,purpose);
    if (previous && Date.now()-previous.created_at < 60000) fail('Wait 60 seconds before requesting another code.',429);
    const id=crypto.randomUUID(), pin=code(), now=Date.now();
    await run('INSERT INTO challenges (id,email,visitor,purpose,hash,payload,created_at,expires_at,attempts) VALUES (?,?,?,?,?,?,?,?,0)',id,email,who,purpose,digest(`${id}:${pin}`),JSON.stringify(payload),now,now+600000);
    // A newly displayed code invalidates every earlier code for this purpose.
    await run('UPDATE challenges SET consumed_at=? WHERE email=? AND purpose=? AND id<>?',now,email,purpose,id);
    return {challengeId:id,testCode:pin,message:'Enter the security code shown below to finish creating your account.'};
  }
  async function consume(body, who, purpose) {
    const c=await first('UPDATE challenges SET attempts=attempts+1 WHERE id=? AND visitor=? AND purpose=? AND consumed_at IS NULL AND expires_at>? AND attempts<5 RETURNING *',String(body.challengeId||''),who,purpose,Date.now());
    if (!c || !/^\d{6}$/.test(String(body.code)) || digest(`${c.id}:${body.code}`)!==c.hash) fail('The code is invalid, expired or has too many attempts. Request a new code.');
    const used=await first('UPDATE challenges SET consumed_at=? WHERE id=? AND consumed_at IS NULL RETURNING id',Date.now(),c.id);
    if (!used) fail('This code was already used.');
    return c;
  }
  async function mutate(id, operation) {
    for(let attempt=0;attempt<5;attempt++) {
      const p=await first('SELECT * FROM players WHERE id=?',id);
      if(!p) fail('Please log in again.',401);
      const next=operation(JSON.parse(p.profile),p.balance);
      if(next.record){
        const result=await db.batch([
          db.prepare('INSERT OR IGNORE INTO game_records (id,player_id,epoch,record) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM players WHERE id=? AND revision=?)').bind(`${id}:${next.record.roundId}`,id,next.profile.epoch,JSON.stringify(next.record),id,p.revision),
          db.prepare('UPDATE players SET profile=?,balance=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(next.profile),next.balance,id,p.revision),
        ]);
        if(result[1].meta.changes)return publicPlayer(await first('SELECT * FROM players WHERE id=?',id));
        continue;
      }
      const saved=await first('UPDATE players SET profile=?,balance=?,revision=revision+1 WHERE id=? AND revision=? RETURNING *',JSON.stringify(next.profile),next.balance,id,p.revision);
      if(saved) return publicPlayer(saved);
    }
    fail('Your wallet changed in another tab. Please retry the same purchase.',409);
  }
  const room=createRoom(db,mutate,clock);
  const admin=createAdmin(db,config,room,clock);
  const handle=async request => {
    try {
      if(!db) fail('The account database is not ready.',503);
      if(request.method==='OPTIONS')return allowedOrigin(request,config)?new Response(null,{status:204}):json({error:'Origin not allowed.'},403);
      const action=new URL(request.url).pathname.split('/').pop();
      if(action==='connect'&&request.method==='POST'){
        sameOrigin(request,config.FRONTEND_ORIGIN);
        const text=await request.text();if(text.length>2048)fail('Request too large.',413);
        await limit(`invite-ip:${request.headers.get('cf-connecting-ip')||'local'}`,30,900000);
        return json(await connectFrontend(db,config,JSON.parse(text),limit));
      }
      if(request.method==='GET' && action==='session') {
        let p=await session(request);if(p){await room.settle(p.id);p=await session(request);}
        return json({player:p?publicPlayer(p):null,verificationMode:'screen',paymentMode:'simulated'});
      }
      if(request.method!=='POST') fail('Not found.',404);
      sameOrigin(request,config.FRONTEND_ORIGIN);
      const who=visitor(request);
      const text=await request.text(); if(text.length>16384) fail('Request too large.',413);
      let body; try{body=JSON.parse(text);}catch{fail('Invalid request.');}
      if(!body||typeof body!=='object'||Array.isArray(body)) fail('Invalid request.');
      if(['register','login','recover','resend','verify','reset-password','change-password'].includes(action))await limit(`auth-ip:${request.headers.get('cf-connecting-ip')||'local'}`,60,900000);
      await limit(`visitor:${who}:${request.headers.get('cf-connecting-ip')||'local'}`,action.startsWith('admin-')?1200:120,60000);
      await clean();
      if(action==='register') {
        const email=emailAddress(body.email), username=playerName(body.username);
        await available(email,username);
        const password=await passwordHash(body.password);
        return json(await sendCode(email,'register',{username,password},who));
      }
      if(action==='resend') {
        const c=await first('SELECT * FROM challenges WHERE id=? AND visitor=? AND consumed_at IS NULL',String(body.challengeId||''),who);
        if(!c||c.purpose!=='register') fail('Start registration again.');
        return json(await sendCode(c.email,c.purpose,JSON.parse(c.payload),who));
      }
      if(action==='verify') {
        const c=await consume(body,who,'register'), payload=JSON.parse(c.payload), now=Date.now(), id=crypto.randomUUID();
        await available(c.email,payload.username);
        try { await run('INSERT INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)',id,c.email,payload.username,payload.username.toLowerCase(),payload.password,now,now,10000,JSON.stringify(newProfile(now))); }
        catch(error) { if(/UNIQUE/.test(error.message)){await available(c.email,payload.username);fail('The account changed while creating it. Please try again.');} throw error; }
        return loginSession(request,await first('SELECT * FROM players WHERE id=?',id),!!body.remember);
      }
      if(action==='login') {
        const email=emailAddress(body.email); await limit(`login:${email}`,10,900000);
        const p=await first('SELECT * FROM players WHERE email=?',email);
        // Perform the same expensive derivation for missing accounts.
        const dummy='scrypt-v1:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000';
        const valid=await passwordMatches(body.password,p?.password||dummy);
        if(!p||!valid) fail('Email or password is incorrect.',401);
        return loginSession(request,p,!!body.remember);
      }
      if(action==='recover'||action==='reset-password') {
        fail('Password recovery is unavailable. If you are signed in, change your password in Account. Otherwise, contact the developer for help.',503);
      }
      if(action==='change-password') {
        const p=await session(request);if(!p)fail('Log in to your verified account first.',401);
        await limit(`change-password:${p.id}`,10,900000);
        if(!await passwordMatches(body.currentPassword,p.password))fail('Your current password is incorrect.');
        const password=await passwordHash(body.password);
        const result=await db.batch([
          db.prepare('UPDATE players SET password=? WHERE id=? AND password=? AND EXISTS (SELECT 1 FROM sessions WHERE hash=? AND player_id=? AND expires_at>?)').bind(password,p.id,p.password,p.session_hash,p.id,Date.now()),
          db.prepare('DELETE FROM sessions WHERE player_id=? AND hash<>? AND EXISTS (SELECT 1 FROM players WHERE id=? AND password=?)').bind(p.id,p.session_hash,p.id,password)
        ]);
        if(!result[0].meta.changes)fail('Your account changed during this request. Sign in again and retry.',409);
        return json({player:publicPlayer(await first('SELECT * FROM players WHERE id=?',p.id)),message:'Password changed. Your other devices have been signed out.'});
      }
      const p=await session(request); if(!p) fail('Log in to your verified account first.',401);
      if(action.startsWith('admin-'))return json(await admin(request,p,action,body));
      if(action==='change-nickname') {
        let name;
        try { name=playerName(typeof body.username==='string'?body.username:''); }
        catch(error) { fail(error.message); }
        await limit(`change-nickname:${p.id}`,10,900000);
        let saved;
        try {
          saved=await first('UPDATE players SET username=?,username_key=?,revision=revision+1 WHERE id=? AND EXISTS (SELECT 1 FROM sessions WHERE hash=? AND player_id=? AND expires_at>?) RETURNING *',name,name.toLowerCase(),p.id,p.session_hash,p.id,Date.now());
        } catch(error) {
          if(/players\.username_key|players_username_key/.test(error.message))fail('This nickname is already taken. Choose a different nickname.',409);
          throw error;
        }
        if(!saved)fail('Log in to your verified account first.',401);
        return json({player:publicPlayer(saved),message:'Nickname updated.'});
      }
      if(action.startsWith('room-')){
        if(!['room-join','room-poll','room-bet','room-leave'].includes(action))fail('Unknown room action.');
        const result=await room.handle(action,p.id,body);
        return json({room:result,player:publicPlayer(await first('SELECT * FROM players WHERE id=?',p.id))});
      }
      if(action==='logout'||action==='logout-all') {
        await run(action==='logout-all'?'DELETE FROM sessions WHERE player_id=?':'DELETE FROM sessions WHERE hash=?',action==='logout-all'?p.id:p.session_hash);
        return json({message:'Logged out.'},200,{'Set-Cookie':cookie(request,'')});
      }
      if(action==='delete-account') {
        await limit(`delete:${p.id}`,5,900000);
        if(body.confirmation!=='DELETE'||!await passwordMatches(body.password,p.password)) fail('Enter your current password and type DELETE to confirm.');
        await db.batch([db.prepare('DELETE FROM challenges WHERE email=?').bind(p.email),db.prepare('DELETE FROM sessions WHERE player_id=?').bind(p.id),db.prepare('DELETE FROM players WHERE id=?').bind(p.id)]);
        return json({message:'Your test account, wallet, items and orders have been deleted.'},200,{'Set-Cookie':cookie(request,'')});
      }
      if(action==='purchase'||action==='collectible'||action==='complete-order'||action==='showcase') {
        await room.settle(p.id);
        if(!['showcase'].includes(action)&&!/^[a-zA-Z0-9-]{16,80}$/.test(body.requestId||'')) fail('A valid purchase reference is required.');
        const player=await mutate(p.id,(profile,balance)=>{
          if(action==='purchase') return simulatePurchase(profile,balance,body.productId,body.requestId,body.result);
          if(action==='complete-order') {
            const order=profile.orders.find(o=>o.id===body.requestId);
            if(!order) fail('Order not found.',404);
            return simulatePurchase(profile,balance,order.productId,body.requestId,body.result);
          }
          if(action==='showcase') {
            if(!profile.items.some(i=>i.id===body.itemId)) fail('You do not own that collectible.');
            profile.showcase=body.itemId; return {profile,balance};
          }
          const prior=profile.items.find(i=>i.purchaseId===body.requestId);
          if(prior) { if(prior.id!==body.itemId) fail('This purchase reference belongs to another item.'); return {profile,balance}; }
          const next=acquire(profile,balance,body.itemId);
          next.profile.items.at(-1).purchaseId=body.requestId;
          // Orders and collectible IDs use separate namespaces in the UI.
          if(!COLLECTIBLES.some(i=>i.id===body.itemId)) fail('Unknown collectible.');
          return next;
        });
        return json({player});
      }
      fail('Not found.',404);
    } catch(error) {
      const expected=error.status||/password|username|email|collectible|play chips|order|purchase|balance|simulator|product/i.test(error.message);
      if(!expected)console.error('Account request failed',new URL(request.url).pathname,error.message,error.cause?.message||'');
      return json({error:expected?error.message:'The server could not complete this request. Please retry.'},error.status|| (expected?400:500));
    }
  };
  return async request=>cors(await handle(request),request,config);
}
