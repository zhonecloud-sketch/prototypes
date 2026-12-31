// Run with node training/train.cjs prices or node training/train.cjs jobs.
'use strict';
const {Worker,isMainThread,parentPort} = require('node:worker_threads');
const {writeFileSync} = require('node:fs');
const {join} = require('node:path');
const net = require('../dist/network.js');
const engine = require('../tests/engine.cjs')();
const {api,def} = engine;
const square = x => Math.max(0,x)**2;
function evaluate(w, seeds, collect) {
  let p=0, u=0, lost=0, risk=0, bad=[], close=[];
  for (const seed of seeds) {
    api.reset(seed);
    const s=engine.S;
    let delta=0, prior=0;
    while (!s.outcome) {
      const a=net.decide(w,s.month,Math.round(s.headline*10)/10,
        Math.round(s.unemp*10)/10,s.cred,s.rate,net.news.indexOf(s.news),delta,prior);
      delta=((a>>2)-2)/4;
      prior=(a&3)-1;
      def.apply(s,{id:net.moves[a>>2]});
      def.apply(s,{id:net.answers[a&3]});
    }
    p+=Math.round(100*s.headline);
    u+=Math.round(100*s.unemp);
    if (s.outcome!=='won') {
      lost++;
      if (collect) bad.push(seed);
    }
    // Penalize proximity to a loss, including the official two-month forecast.
    if (!s.outlook) risk+=10+12-s.month;
    else {
      const inflation=Math.max(Math.abs(s.headline-2),Math.abs(s.outlook.headline-2));
      const jobs=Math.max(s.unemp,s.outlook.unemployment);
      const danger=square(inflation-.77)+square(jobs-5.67)+square((46-s.cred)/25);
      if (collect && danger>0) close.push({seed,danger});
      risk+=danger;
    }
  }
  const tail=close.sort((a,b)=>b.danger-a.danger).slice(0,20).map(x=>x.seed);
  return {p:p/seeds.length/100,u:u/seeds.length/100,lost,risk:risk/seeds.length,bad,tail};
}
if (!isMainThread) {
  parentPort.on('message',({batch,seeds,collect})=>{
    parentPort.postMessage(batch.map(w=>evaluate(w,seeds,collect)));
  });
} else {
  main(process.argv[2]).catch(e=>{console.error(e);process.exit(1);});
}

async function main(label) {
  if (!['prices','jobs'].includes(label)) throw Error('Use prices or jobs');
  const price=label==='prices', primary=price?'p':'u', other=price?'u':'p';
  let rng=price?15371:93749;
  function random() {
    rng^=rng<<13; rng^=rng>>>17; rng^=rng<<5;
    return (rng>>>0)/4294967296;
  }
  const normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
  const workers=Array.from({length:5},()=>new Worker(__filename));
  let games=0;
  async function score(batch,seeds,collect=false) {
    const slice=Math.ceil(batch.length/workers.length);
    games+=batch.length*seeds.length;
    return (await Promise.all(workers.map((w,i)=>new Promise(resolve=>{
      w.once('message',resolve);
      w.postMessage({batch:batch.slice(i*slice,(i+1)*slice),seeds,collect});
    })))).flat();
  }
  const randomNet=()=>Float64Array.from({length:net.size},()=>normal()*.31);
  const range=(start,n)=>Array.from({length:n},(_,i)=>start+i);
  const pop=100, keep=12;
  let elite=[], hard=[], pool=[], trace=[];
  const dir=__dirname;
  for (let g=1;g<=500;g++) {
    const batch=elite.slice();
    while (batch.length<pop) {
      if (!elite.length || random()<.02) {batch.push(randomNet()); continue;}
      const parent=elite[Math.floor(random()**2*keep)];
      const child=parent.slice();
      const width=random()<.5 ? .1 : 1;
      const sigma=(.009+.18*random()**2)*(g<120?1:.6);
      for(let i=0;i<child.length;i++) if(random()<width) child[i]+=sigma*normal();
      batch.push(child);
    }
    const fresh=g<120?32:g<300?48:80;
    const seeds=range(1000000+g*100,fresh);
    for(let i=0;i<Math.min(hard.length,24);i++) seeds.push(hard[Math.floor(random()*hard.length)]);
    const scores=await score(batch,seeds);
    const loss=x=>x[primary]+.005*x[other]+(g<150?8:16)*x.risk+50*x.lost/seeds.length;
    const order=batch.map((_,i)=>i).sort((a,b)=>loss(scores[a])-loss(scores[b]));
    elite=order.slice(0,keep).map(i=>batch[i]);
    if (g%10===0) {
      const sample=range(2000000+g*1000,5000);
      const report=await score(elite.slice(0,4),sample,true);
      const winner=report.reduce((a,x,i)=>x.lost<report[a].lost ||
        (x.lost===report[a].lost && x[primary]<report[a][primary])?i:a,0);
      const {bad,tail,...stats}=report[winner];
      hard=[...new Set(hard.concat(...report.map(x=>x.bad.slice(0,20))))].slice(-160);
      pool.push(elite[winner]);
      trace.push({g,games,...stats});
      console.log(label,g,games,JSON.stringify(stats),hard.length);
    }
  }
  // Rank the first phase on a separate development set.
  const validation=await score(pool,range(800000,50000));
  const order=pool.map((_,i)=>i).sort((a,b)=>validation[a].lost-validation[b].lost ||
    validation[a][primary]-validation[b][primary] || validation[a][other]-validation[b][other]);
  const best=order[0];
  const first=validation.map(({bad,tail,...x},i)=>({g:trace[i].g,...x}));
  console.log(label,'Phase 1',first[best],games,'simulations');

  // Mutate the best network on fresh games and a rotating set of near losses.
  // Do not feed development or validation cases into the mutations.
  elite=[pool[best]];
  const finalists=[pool[best]], generations=[trace[best].g];
  hard=[];
  for(let g=1;g<=240;g++) {
    if((g-1)%5===0) {
      const block=range(3000000+(g-1)*5000,25000);
      const chunks=await Promise.all(workers.map((w,i)=>new Promise(resolve=>{
        w.once('message',([result])=>resolve(result));
        w.postMessage({batch:[elite[0]],seeds:block.slice(5000*i,5000*(i+1)),collect:true});
      })));
      games+=block.length;
      hard=[...new Set(hard.concat(...chunks.map(x=>x.bad.concat(x.tail.slice(0,5)))))].slice(-180);
    }
    const batch=elite.slice();
    while(batch.length<70) {
      const next=elite[Math.floor(random()**2*elite.length)].slice();
      const sigma=.002+.035*random()**3;
      const width=random()<.5 ? .08 : .65;
      for(let i=0;i<next.length;i++) if(random()<width) next[i]+=normal()*sigma;
      batch.push(next);
    }
    const seeds=range(5000000+g*100,96);
    for(let i=0;i<48 && hard.length;i++) seeds.push(hard[Math.floor(random()*hard.length)]);
    const scores=await score(batch,seeds);
    const penalty=g<=100?60:g<=180?30:15;
    const loss=x=>x[primary]+.005*x[other]+penalty*x.risk+10*x.lost;
    const ranks=batch.map((_,i)=>i).sort((a,b)=>loss(scores[a])-loss(scores[b]));
    elite=ranks.slice(0,8).map(i=>batch[i]);
    if(g%12===0) {
      finalists.push(elite[0]);
      generations.push(500+g);
      console.log(label,500+g,games,'simulations');
    }
  }
  // Choose by loss count, primary mean, then secondary mean. No benchmark games.
  const final=await score(finalists,range(6000000,200000));
  const selected=final.map((_,i)=>i).sort((a,b)=>final[a].lost-final[b].lost ||
    final[a][primary]-final[b][primary] || final[a][other]-final[b][other])[0];
  const model={label,generation:generations[selected],weights:[...finalists[selected]]};
  writeFileSync(join(dir,'../dist/',label+'.json'),JSON.stringify(model)+'\n');
  const summary=final.map(({bad,tail,...x},i)=>({g:generations[i],...x}));
  writeFileSync(join(dir,label+'-training.json'),
    JSON.stringify({games,trace,development:first,validation:summary},null,2)+'\n');
  console.log(label,'Selected',summary[selected],games,'simulations');
  await Promise.all(workers.map(w=>w.terminate()));
}
