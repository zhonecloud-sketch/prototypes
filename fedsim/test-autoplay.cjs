// Re-run the browser controller against the original API and the saved 200,000 games.
'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {compileFunction}=require('node:vm');
const {gunzipSync}=require('node:zlib');
const Session=require('./session.js');
const plans=require('./plans.js');
if(!process.argv[2])throw Error('Supply the game ZIP as the first argument.');
const archive=resolve(process.argv[2]);
const bytes=readFileSync(archive);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5');
const lib={};
for(const name of ['ga-kernel.js','rules.js']){
  const src=execFileSync('unzip',['-p',archive,'game/'+name],{encoding:'utf8'});
  compileFunction(src,['window'])(lib);
}
const api=lib.GAKernel(lib.GAME_RULES).api;
const csv=gunzipSync(readFileSync(resolve(__dirname,'replays.csv.gz'))).toString().trim().split('\n');
assert.equal(csv.length,200001);
api.reset(1);
const changed=new Session(api,plans.prices);
api.step('hold');
assert.throws(()=>changed.step(),/changed outside/);
assert.equal(api.state().turn,1);
api.reset(1);
const blocked=new Session(api, {open:plans.prices.open,nodes:{}});
assert.throws(()=>{for(let i=0;i<13;i++)blocked.step();},/No matching decision/);
assert.equal(api.state().turn,12);
const max=process.argv.includes('--sample')?100:100000;
for(const [i,label] of ['prices','jobs'].entries()){
  for(let n=1;n<=max;n++){
    const [seed,priority,,p,u,t,fp,fu,verdict,path]=csv[100000*i+n].split(',');
    assert.equal(Number(seed),n);
    assert.equal(priority,label);
    api.reset(n);
    const run=new Session(api,plans[label]);
    for(let k=0;k<24;k++)run.step();
    assert.equal(run.history.length,12);
    assert.equal(run.path,path);
    assert.equal(run.end.status,verdict);
    assert.equal(verdict,'won');
    assert.deepEqual([run.end.prices,run.end.jobs,run.end.trust,...run.end.forecast],[p,u,t,fp,fu].map(Number));
    if(n%25000===0 || n===max)console.log(label,n,'complete');
  }
}
console.log('All actions, final readings, trust, forecasts and verdicts matched.');
