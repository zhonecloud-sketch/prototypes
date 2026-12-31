'use strict';
// Run from dynamic_search. Keep the archived V1 planner and its hashes intact.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const {gzipSync}=require('node:zlib');
const {compileFunction}=require('node:vm');
const {play}=require('./play.cjs');
const {hashes}=require('./freeze.json');

function run({key,cfg,first,n,record}) {
  // Apply only the V2 opening and the removal of the final stress checks.
  // All margins come from cfg. The underlying win test is unchanged.
  const open=key==='p'?'rrrrrhhnCn':'rrrrrhhnCnCcCc';
  const src=fs.readFileSync('planner.cjs','utf8')
    .replace('let score=Infinity;',`
      if(m<=open.length/2) {
        h.a=plan[m]=codes.indexOf(open.slice(2*m-2,2*m));
        return h.a;
      }
      let score=Infinity;`)
    .replace('base+cost(h,trial,key,cfg,-1)+cost(h,trial,key,cfg,1)','base');
  const make=compileFunction(src+'\nreturn planner;',['open','module'])(open,{});
  let hits=0,lost=0;
  const rows=[];
  for(let id=first;id<first+n;id++) {
    const x=play(id,make(key,cfg));
    if(x.result!=='won') lost++;
    else if(x[key]<=(key==='p'?1.10:3.70)) hits++;
    if(record) rows.push([id,x.result,x.p,x.u,x.t,x.fp,x.fu,x.violation,
      '',0,x.path].join(','));
  }
  return {hits,lost,rows:rows.join('\n')};
}

function worker(task) {
  return new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:task});
    w.on('message',resolve);
    w.on('error',reject);
    w.on('exit',code=>{if(code) reject(Error('worker exit '+code));});
  });
}

async function measure(key,cfg,first,n,parts,record=false) {
  const runs=await Promise.all(Array.from({length:parts},(_,i)=>
    worker({key,cfg,first:first+i*n/parts,n:n/parts,record})));
  const sum=k=>runs.reduce((s,r)=>s+r[k],0);
  if(record) {
    const header='id,result,p,u,trust,forecast_p,forecast_u,violation,'+
      'first_miss,misses,path\n';
    const csv=header+runs.map(r=>r.rows).join('\n')+'\n';
    const file='../output/evidence/'+first+'-v3-'+key+'.csv.gz';
    fs.writeFileSync(file,gzipSync(csv));
  }
  return {key,cfg,first,n,hits:sum('hits'),lost:sum('lost')};
}

async function main() {
  for(const file of ['planner.cjs','play.cjs','lab/tests/engine.cjs']) {
    const hash=require('node:crypto').createHash('sha256');
    assert.equal(hash.update(fs.readFileSync(file)).digest('hex'),hashes[file]);
  }
  const grid=[...Array.from({length:13},(_,i)=>i/100),.16,.20,.24];
  const cases=[];
  for(const p of grid) {
    for(const f of [0,.12,.24]) cases.push(['p',[p,f,0]]);
    cases.push(['u',[.215,p,0,1.45]]);
  }
  const rank=(a,b)=>b.hits-a.hits||a.lost-b.lost;
  const best=(rows,k)=>rows.filter(r=>r.key===k).sort(rank);
  const screen=[];
  for(let i=0;i<cases.length;i+=10)
    screen.push(...await Promise.all(cases.slice(i,i+10).map(([k,cfg])=>
      measure(k,cfg,120000001,10000,1))));
  const finalists=['p','u'].flatMap(k=>best(screen,k).slice(0,3));
  console.log('Finalists',finalists);
  const validation=[];
  for(const {key,cfg} of finalists)
    validation.push(await measure(key,cfg,130000001,100000,10));
  const selected=['p','u'].map(k=>best(validation,k)[0]);
  console.log('Selected',selected);
  fs.writeFileSync('../output/v3-selection.json',
    JSON.stringify({screen,validation,selected},null,2)+'\n');
  for(const first of [150000001,210000001])
    for(const {key,cfg} of selected)
      console.log(await measure(key,cfg,first,100000,10,true));
}
if(isMainThread) main().catch(err=>{console.error(err);process.exitCode=1;});
else parentPort.postMessage(run(workerData));
