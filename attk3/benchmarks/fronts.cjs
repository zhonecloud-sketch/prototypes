// Extra observations for the same 100 all-dynamic starts, before and after.
// Supply an archived game directory. Keep the scored records read-only.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');

function inspect(root,version,row) {
  const E=require(path.join(root,'engine.js')), W=require(path.join(root,'world.js'));
  const state=E.create(W,0,-1,+row.seed,{ai:'dynamic'}), plans=[];
  let casualties=0, activeMonths=0, months=0;
  E.watch(state,(event,id,n)=>{
    if (event==='casualties') casualties+=n;
    if (event!=='plans') return;
    const a=state.factions[id].joint, b=state.factions[a.partner].joint;
    plans.push([a,b]);
  });
  while (!state.result && state.day<10800) {
    // Match the original steps, including the pre-succession checkpoint.
    const end=state.day<5489?5489:10800;
    E.step(state,Math.min(30-state.day%30,end-state.day));
    assert(!state.pending);
    if (state.day%30===0) {
      months++;
      if (state.forces.some(u=>u.kind==='attack' && u.expedition)) activeMonths++;
    }
  }
  const seen=new Map();
  let repeat=0, rapid=0;
  for (const c of [...state.captures].reverse()) {
    if (seen.has(c.city)) {
      repeat++;
      if (c.day-seen.get(c.city)<180) rapid++;
    }
    seen.set(c.city,c.day);
  }
  const pairs=[];
  for (const [a,b] of plans) {
    const gap=Math.abs(a.launched-b.launched);
    if (!(gap<=90)) continue;
    // Observe occupations in a fixed window. A follow-up army can also
    // occupy the district. Each pair contributes at most one count per side.
    const occupied=j=>state.captures.some(c=>c.city===j.objective && c.owner===j.partnerCourt &&
      c.day>=j.launched && c.day<=j.launched+90);
    pairs.push({gap,first:occupied({...a,partnerCourt:b.partner}),second:occupied({...b,partnerCourt:a.partner})});
  }
  const data={version,game:+row.game,seed:+row.seed,day:state.day,winner:state.result?.winner??-1,
    casualties,captures:state.captures.length,repeat,rapid,months,activeMonths,plans:plans.length,
    combined:pairs.length,within30:pairs.filter(p=>p.gap<=30).length,
    eitherOccupied:pairs.filter(p=>p.first||p.second).length,bothOccupied:pairs.filter(p=>p.first&&p.second).length};
  for (const key of ['day','winner','casualties','captures','plans','combined'])
    assert.equal(data[key],+row[key],version+' game '+row.game+' '+key);
  return data;
}

async function main(previous,file) {
  const tasks=[];
  for(const [version,root] of [['updated',path.resolve(previous)],['coordinated',path.resolve(__dirname,'..')]]) {
    const folder=path.join(__dirname,version);
    const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json')));
    for (const name of ['engine.js','council.js','world.js']) {
      const digest=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
      assert.equal(digest,manifest.sha256['../'+name]);
    }
    const [header,...lines]=fs.readFileSync(path.join(folder,'games.csv'),'utf8').trim().split(/\r?\n/);
    const keys=header.split(',');
    for (const line of lines) {
      const fields=line.split(',');
      assert.equal(fields.length,keys.length);
      const row=Object.fromEntries(keys.map((key,i)=>[key,fields[i]]));
      if (row.group==='dynamic') tasks.push({root,version,row});
    }
  }
  assert.equal(tasks.length,200);
  for (let i=0;i<100;i++) assert.equal(tasks[i].row.seed,tasks[i+100].row.seed);
  const count=Math.min(5,require('node:os').availableParallelism()), results=[];
  await Promise.all(Array.from({length:count},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:tasks.filter((_,index)=>index%count===i)});
    worker.on('message',r=>{
      results.push(r);
      if(results.length%20===0) console.log('Replayed '+results.length+' / '+tasks.length);
    });
    worker.on('error',reject);
    worker.on('exit',code=>code?reject(new Error('Replay worker exited '+code)):resolve());
  })));
  assert.equal(results.length,tasks.length);
  results.sort((a,b)=>a.game-b.game || Number(a.version==='coordinated')-Number(b.version==='coordinated'));
  const fields=Object.keys(results[0]);
  fs.writeFileSync(file,[fields,...results.map(r=>fields.map(k=>r[k]))].map(r=>r.join(',')).join('\n')+'\n',{flag:'wx'});
}

if (isMainThread) main(...process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
else for (const t of workerData) parentPort.postMessage(inspect(t.root,t.version,t.row));
