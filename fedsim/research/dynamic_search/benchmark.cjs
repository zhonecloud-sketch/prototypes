'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const {gzipSync}=require('node:zlib');
const {play}=require('./play.cjs');
const {planner,moves,answers,codes}=require('./planner.cjs');
const {hashes,selected}=require('./freeze.json');
const sha=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const label=k=>k==='p'?'prices':'jobs';
const header='id,result,p,u,trust,forecast_p,forecast_u,violation,first_miss,misses,path\n';

function baseline(method,key) {
  const net=require('./lab/dist/network.js');
  if(method==='v1') {
    const fn=require('./lab/dist/run.js').neural(require('./lab/dist/'+label(key)+'.json'));
    return ()=>{
      let delta=0,prior=0;
      return (month,p,u,trust,rate,news)=>{
        const [move,answer]=fn({month,p:Math.round(p*10),u:Math.round(u*10),trust,
          rate,event:net.news.indexOf(news),delta,prior});
        const i=moves.indexOf(move),j=answers.indexOf(answer);
        assert(i>=0 && j>=0);
        delta=(i-2)/4;
        prior=j-1;
        return 4*i+j;
      };
    };
  }
  const guide=require('./lab/dist/policy.js'),plan=require('./lab/dist/plans.js')[label(key)];
  const cache=new Map();
  return misses=>{
    let path='';
    return (month,p,u,t,rate,news)=>{
      const evt=Math.max(0,guide.events.indexOf(news)),x=Math.round(p*10),y=Math.round(u*10);
      const obs=[x,y,t,evt];
      let code=guide.choose(plan,path,obs);
      if(!code) {
        misses.push(month);
        if(method==='exact') return -1;
        const index=path+':'+guide.key(...obs);
        if(!cache.has(index)) {
          let best;
          for(const [raw,[action,freq]] of Object.entries(plan.nodes[path])) {
            const [a,b,c,d]=guide.decode(+raw);
            const wrong=Number(d!==evt),dist=Math.abs(x-a)+Math.abs(y-b)+Math.abs(t-c);
            if(!best || wrong<best.wrong || (wrong===best.wrong &&
               (dist<best.dist || (dist===best.dist && (freq>best.freq ||
               (freq===best.freq && +raw<best.id))))))
              best={wrong,dist,freq,id:+raw,action};
          }
          cache.set(index,best.action);
        }
        code=cache.get(index);
      }
      path+=code;
      const a=codes.indexOf(code);
      assert(a>=0);
      return a;
    };
  };
}

function run({method,key,ids}) {
  const make=method==='dynamic'?()=>planner(key,selected[key].cfg):baseline(method,key);
  const rows=[];
  for(const id of ids) {
    const misses=[];
    const x=play(id,make(misses));
    rows.push([id,x.result,x.p,x.u,x.t,x.fp,x.fu,x.violation,misses[0],misses.length,x.path]
      .join(','));
  }
  return rows.join('\n')+'\n';
}

function worker(task) {
  return new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:task});
    w.on('message',resolve);
    w.on('error',reject);
    w.on('exit',code=>{if(code) reject(Error('worker exit '+code));});
  });
}
async function test() {
  for(const [file,digest] of Object.entries(hashes)) assert.equal(sha(file),digest,file);
  assert.equal(sha('lab/dist/benchmark.json'),
    'a6f581b6fdbcfc0f51e6eb60abd7660953338bdaaa1bfeeb8d5090b5cecc3890');
  for(const k of ['prices','jobs']) assert.equal(sha('lab/dist/'+k+'.json'),
    require('./lab/dist/benchmark.json')['ml-'+k].sha256);
  const ids=fs.readFileSync('test-ids.txt','utf8').trim().split('\n').map(Number);
  assert.equal(new Set(ids).size,100000);
  fs.mkdirSync('games',{recursive:true});
  const files={};
  async function suite(method,key) {
    const n=method==='dynamic'?10:1,parts=[];
    const start=Date.now();
    for(let i=0;i<n;i++) parts.push(worker({method,key,
      ids:ids.slice(i*ids.length/n,(i+1)*ids.length/n)}));
    const csv=header+(await Promise.all(parts)).join('');
    const file='games/'+method+'-'+key+'.csv.gz';
    fs.writeFileSync(file,gzipSync(csv));
    files[file]=sha(file);
    console.log(method,key,'wins',(csv.match(/,won,/g)||[]).length,
      'incomplete',(csv.match(/,missing,/g)||[]).length,'seconds',(Date.now()-start)/1000);
  }
  for(const key of ['p','u']) await suite('dynamic',key);
  await Promise.all(['exact','nearest','v1'].flatMap(m=>['p','u'].map(k=>suite(m,k))));
  fs.writeFileSync('games.json',JSON.stringify(files,null,2)+'\n');
}
if(isMainThread) test().catch(err=>{console.error(err);process.exitCode=1;});
else parentPort.postMessage(run(workerData));
