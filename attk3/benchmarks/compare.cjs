// Matched, single-pass observer games. No packages required.
'use strict';
const {Worker, isMainThread, parentPort, workerData} = require('node:worker_threads');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const W = require('../world.js');
const modes = {classic:'classic', liu:1, dynamic:'dynamic'};
const sampleSize = 100, succession = 5489, lastDay = 10800;
const extra=['plans','combined','parallel','separate','successions','affected','loyaltyLost','defections','revolts','coups'];
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const baseline=path.join(__dirname,'updated');
const baselineHashes={
  'by-court.csv':'f97f2155f6e0bbb10cf781e1d940c2f78d9e3dd8233e9cbcd8c4ec760e37fb54',
  'courts.csv':'503e5fcc1af27f8b63f97ad54090b858ec76e93828a1a21cb1453642da4cb8e0',
  'games.csv':'b8c63e6426a224470e11a009b06fbe7941d1865b2bcb0c47ba8873f5aaeae9a4',
  'manifest.json':'90bea9633282ad4e4546d91625361598779388fd0f701acbf5de1873ec22138c',
  'successions.csv':'4804f71174c9c81e4331f67678fc562c10a90f42549c6703a9d0467c9ad87b7b',
  'summary.json':'600b56c73fe9ffd964bbaecbe5c8d816fee17ed9ba1f38b16578ab5c3f516561'
};
function prior() {
  for (const [file,h] of Object.entries(baselineHashes)) assert.equal(digest(path.join(baseline,file)),h);
  return JSON.parse(fs.readFileSync(path.join(baseline,'manifest.json'),'utf8'));
}
const hashes = () => Object.fromEntries(['../world.js','../engine.js','../council.js','./compare.cjs'].map(file =>
  [file, crypto.createHash('sha256').update(fs.readFileSync(require.resolve(file))).digest('hex')]));

function sample() {
  const keys = new Set();
  while (keys.size < sampleSize) keys.add(crypto.randomInt(0x100000000));
  return [...keys];
}

function run(game, seed, group) {
  assert(Object.hasOwn(modes,group));
  const s = E.create(W,0,-1,seed,{ai:modes[group]});
  assert.equal(s.factions[1].ruler,'Liu Bei');
  assert.equal(s.required,66);
  assert.equal(s.factions.filter(f => E.dynamic(s,f)).length,group==='classic'?0:group==='liu'?1:s.factions.length);
  const courts=[];
  const register=f=>courts[f.id]??={game,group,id:f.id,founder:f.founder||f.ruler,
    parent:f.parent??-1,start:f.parent!=null?0:f.cities,
    expeditions:0,successful:0,captures:0,transfers:0,casualties:0,treaties:0,months:0,leanMonths:0,
    ...Object.fromEntries(extra.map(k=>[k,0])),beforeSuccession:0,earlyUsurper:''};
  s.factions.forEach(register);
  let lastChange=0, early;
  // Retain read-only references so that expired plans remain measurable.
  const orders=[];
  E.watch(s,(event,id,n) => {
    if (event==='plans') {
      const left=s.factions[id].joint, right=s.factions[left.partner].joint;
      assert.equal(right.partner,id);
      assert.equal(left.day,right.day);
      assert.equal(left.enemy,right.enemy);
      assert.notEqual(left.objective,right.objective);
      assert.equal(left.other,right.objective);
      assert.equal(right.other,left.objective);
      assert.equal(s.cities[left.from].owner,id);
      assert.equal(s.cities[right.from].owner,left.partner);
      for (const order of [left,right]) {
        assert.equal(s.cities[order.objective].owner,order.enemy);
        assert(s.cities[order.from].near.includes(order.objective));
      }
      orders.push({id,left,right});
    }
    register(s.factions[id]);
    assert(Object.hasOwn(courts[id],event));
    courts[id][event]+=n;
    if (event==='captures' || event==='transfers') lastChange=s.day;
  });
  function standings() {
    const liu=s.factions[1];
    return {day:s.day,winner:s.result?.winner??-1,ruler:s.result?s.factions[s.result.winner].ruler:'',
      liu:liu.cities,largest:Math.max(...s.factions.map(f=>f.cities)),
      alive:s.factions.filter(f=>f.cities).length};
  }
  for (const until of [succession,lastDay]) {
    while (!s.result && s.day<until) {
      const d=s.day;
      E.step(s,Math.min(30-d%30,until-d));
      assert(s.day>d && !s.pending && s.player===-1);
      if (s.day%30===0) for (const f of s.factions) if (f.cities) {
        courts[f.id].months++;
        if (E.leanStores(f)) courts[f.id].leanMonths++;
      }
    }
    if (!early) {
      early=standings();
      for (const f of s.factions) {
        courts[f.id].beforeSuccession=f.cities;
        courts[f.id].earlyUsurper=f.usurper||'';
      }
    }
  }
  if (s.result) {
    const winner=s.factions[s.result.winner];
    assert(winner.holdDays>=90 || winner.cities===s.cities.length);
  }
  for (const f of s.factions) {
    const r=courts[f.id];
    r.end=f.cities;
    r.usurper=f.usurper||'';
    r.finalRuler=f.ruler;
    assert.equal(f.stances.length,s.factions.length);
    assert.equal(f.relations.length,s.factions.length);
    if (f.cities) assert.equal(f.ruler,f.officers[0]?.name);
    assert(f.officers.every(o=>o.loyalty>=0 && o.loyalty<=100));
    r.active=s.forces.filter(u=>u.owner===f.id && u.kind==='attack' && u.expedition).length;
    r.failed=r.expeditions-r.successful-r.active;
    assert(r.failed>=0 && r.end>=0 && Number.isFinite(f.troops));
  }
  const sum=k=>courts.reduce((n,f)=>n+f[k],0);
  assert.equal(sum('end'),98);
  assert.equal(sum('beforeSuccession'),98);
  assert.equal(sum('captures'),s.captures.length);
  assert.equal(sum('treaties')%2,0);
  const winner=s.factions[s.result?.winner],earlyCourt=courts[early.winner];
  const entry={game,seed,group,earlyWinner:early.winner,earlyDay:early.day,earlyLiu:early.liu,
    earlyLargest:early.largest,earlyAlive:early.alive,...standings(),reason:s.result?.reason??'time_limit',
    quietDays:s.day-lastChange,captures:sum('captures'),transfers:sum('transfers'),
    casualties:sum('casualties'),expeditions:sum('expeditions'),failed:sum('failed'),active:sum('active'),
    agreements:sum('treaties')/2,months:sum('months'),leanMonths:sum('leanMonths'),
    ...Object.fromEntries(extra.map(k=>[k,sum(k)])),courtCount:courts.length,
    earlyHouse:earlyCourt?.earlyUsurper||earlyCourt?.founder||'',
    winningHouse:winner?.usurper||courts[winner?.id]?.founder||''};
  const transitions=(s.successions||[]).map(t=>({game,group,...t,officer:t.officer||''}));
  assert.equal(entry.successions,transitions.length);
  assert.equal(entry.revolts,courts.length-21);
  assert.equal(entry.coups,transitions.filter(t=>t.outcome==='coup').length);
  assert.equal(entry.loyaltyLost,transitions.reduce((n,t)=>n+t.lost,0));
  const operations=orders.map(({id,left:a,right:b})=>{
    const gap=a.launched!=null && b.launched!=null?Math.abs(a.launched-b.launched):null;
    return {game,group,day:a.day,enemy:a.enemy,firstCourt:id,firstBase:a.from,firstTarget:a.objective,
      firstLaunch:a.launched??'',secondCourt:a.partner,secondBase:b.from,secondTarget:b.objective,
      secondLaunch:b.launched??'',daysApart:gap??'',combined:Number(gap!=null && gap<=90)};
  });
  assert.equal(entry.plans,operations.length);
  assert.equal(entry.combined,operations.filter(r=>r.combined).length);
  return {entry,courts,transitions,operations};
}

function csv(rows) {
  const keys=Object.keys(rows[0]);
  const cell=v=>/[,\n"]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':v;
  return [keys.join(','),...rows.map(row=>keys.map(k=>cell(row[k])).join(','))].join('\n')+'\n';
}

async function main(folder,repeat) {
  const sha256=hashes();
  const compare=repeat==='--matched';
  const previous=compare?prior():repeat && JSON.parse(fs.readFileSync(repeat,'utf8'));
  if (previous && !compare) assert.deepEqual(previous.sha256,sha256,'Benchmark code has changed.');
  if (compare) {
    assert.equal(previous.sha256['../world.js'],sha256['../world.js']);
    assert.equal(previous.succession,succession); assert.equal(previous.lastDay,lastDay);
    assert.deepEqual(previous.modes,modes); assert.equal(previous.player,-1);
  }
  const seeds=previous?previous.seeds:sample();
  assert.equal(seeds.length,sampleSize);
  assert.equal(new Set(seeds).size,sampleSize);
  const tasks=seeds.flatMap((seed,i)=>Object.keys(modes).map(group=>({game:i+1,seed,group})));
  const dir=folder||('council-test-'+Date.now());
  fs.mkdirSync(dir);
  const save=(f,data)=>fs.writeFileSync(path.join(dir,f),data);
  save('manifest.json',JSON.stringify({scenario:'Before Red Cliffs',year:208,player:-1,modes,sampleSize,
    baseline:compare?baselineHashes:undefined, successionRules:'officer loyalty and challenges',
    sampling:compare?'matched with previous 100 starts':previous?'repeat':'uniform 32-bit numbers without replacement',succession,lastDay,
    started:new Date().toISOString(),node:process.version,sha256,seeds},null,2)+'\n');
  const results=[];
  const workers=Math.min(5,require('node:os').availableParallelism());
  // Keep each matched triplet together. No observations pass between games.
  await Promise.all(Array.from({length:workers},(_,n)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:tasks.filter(t=>(t.game-1)%workers===n)});
    worker.on('message',r=>{
      results.push(r);
      if (results.length%12===0) console.log('Finished '+results.length+' / '+tasks.length);
    });
    worker.on('error',reject);
    worker.on('exit',status=>status===0?resolve():reject(new Error('Worker exited '+status)));
  })));
  assert.deepEqual(hashes(),sha256);
  assert.equal(results.length,tasks.length);
  const rank=Object.keys(modes);
  results.sort((a,b)=>a.entry.game-b.entry.game || rank.indexOf(a.entry.group)-rank.indexOf(b.entry.group));
  for (const [i,{entry}] of results.entries()) {
    const {game,seed,group}=entry;
    assert.deepEqual({game,seed,group},tasks[i]);
  }
  save('games.csv',csv(results.map(r=>r.entry)));
  save('courts.csv',csv(results.flatMap(r=>r.courts)));
  save('successions.csv',csv(results.flatMap(r=>r.transitions)));
  save('operations.csv',csv(results.flatMap(r=>r.operations)));
  console.log('Saved all '+results.length+' games to '+dir);
}

if (!isMainThread) {
  for (const {game,seed,group} of workerData) parentPort.postMessage(run(game,seed,group));
} else if (require.main===module) main(...process.argv.slice(2)).catch(error=>{
  console.error(error);
  process.exitCode=1;
});
module.exports={run,hashes,modes,lastDay,succession,sampleSize,prior,baseline,extra};
