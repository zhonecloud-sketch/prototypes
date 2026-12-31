'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const {evaluate}=require('./play.cjs');
const {ranges}=require('./reservation.json');
const sha=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const candidates={
  p:[[.245,.24,.04],[.26,.265,.08],[.28,.31,.12]],
  u:[[.215,.24,.025,1.45],[.24,.27,.07,1.25],[.27,.32,.14,1.5]]
};
async function select() {
  const tasks=[];
  for(const [key,settings] of Object.entries(candidates))
    for(const cfg of settings) for(let i=0;i<10;i++)
      tasks.push([key,cfg,ranges.validation[0]+i*10000,10000]);
  const chunks=[],start=Date.now();
  for(let i=0;i<tasks.length;i+=10) {
    const part=await Promise.all(tasks.slice(i,i+10).map(task=>new Promise((ok,fail)=>{
      const w=new Worker(__filename,{workerData:task});
      w.on('message',ok);
      w.on('error',fail);
      w.on('exit',code=>{if(code) fail(Error('worker exit '+code));});
    })));
    const {key,cfg}=part[0];
    const sum=k=>part.reduce((a,v)=>a+v[k],0);
    const row={key,cfg,n:sum('n'),lost:sum('lost'),p:sum('p')/10,u:sum('u')/10,
      low:Math.min(...part.map(x=>x.low)),high:Math.max(...part.map(x=>x.high)),
      loF:Math.min(...part.map(x=>x.loF)),hiF:Math.max(...part.map(x=>x.hiF))};
    assert.equal(row.n,100000);
    console.log(JSON.stringify(row),'elapsed',(Date.now()-start)/1000);
    chunks.push({row,part});
  }
  const selected={};
  for(const k of ['p','u']) selected[k]=chunks.map(x=>x.row).filter(x=>x.key===k)
    .sort((a,b)=>a.lost-b.lost || a[k]-b[k] || a.p+a.u-b.p-b.u)[0];
  const hashes={};
  for(const file of ['planner.cjs','play.cjs','reserve.cjs','select.cjs',
    'test-ids.txt','reservation.json','lab/tests/engine.cjs','lab/dist/engine/rules.js',
    'lab/dist/engine/ga-kernel.js']) hashes[file]=sha(file);
  fs.writeFileSync('validation.json',JSON.stringify(chunks,null,2)+'\n');
  fs.writeFileSync('freeze.json',JSON.stringify({selected,hashes},null,2)+'\n');
}
if(isMainThread) select().catch(err=>{console.error(err);process.exitCode=1;});
else parentPort.postMessage(evaluate(...workerData));
