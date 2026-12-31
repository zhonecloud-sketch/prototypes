// Benchmarks the browser's exact controller, not a second policy implementation.
'use strict';
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {gunzipSync} = require('node:zlib');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {Run,neural,search} = require('../dist/run.js');
const engine = require('./engine.cjs')();
const n = 100000;
const results = {};
const sample = [1,42,23688,100000];
function run(method,label,make) {
  const stats={games:n,won:0,losses:{},sumP:0,sumU:0,trust:0,broken:0,
    lowP:Infinity,highP:-Infinity,lowU:Infinity,highU:-Infinity,examples:{}};
  for(let id=1;id<=n;id++) {
    const year=new Run(engine,id,make());
    const s=year.state;
    while(!s.outcome) year.step();
    assert.equal(s.turn,24);
    assert.equal(year.history.length,12);
    if(s.outcome==='won') stats.won++;
    else stats.losses[s.cause]=(stats.losses[s.cause]||0)+1;
    stats.sumP+=Math.round(s.headline*100);
    stats.sumU+=Math.round(s.unemp*100);
    stats.trust+=s.cred;
    stats.broken+=s.broken;
    stats.lowP=Math.min(stats.lowP,s.headline);
    stats.highP=Math.max(stats.highP,s.headline);
    stats.lowU=Math.min(stats.lowU,s.unemp);
    stats.highU=Math.max(stats.highU,s.unemp);
    if(method==='search' || sample.includes(id)) {
      const path=year.history.map(x=>rate[x.move]+say[x.answer]).join('');
      const row=[s.headline,s.unemp,s.cred,s.outlook.headline,s.outlook.unemployment,s.outcome,path];
      if(sample.includes(id)) stats.examples[id]=row;
      if(method==='search') {
        const saved=csv[(label==='prices'?0:n)+id].split(',');
        assert.equal(+saved[0],id);
        assert.equal(saved[1],label);
        assert.equal(row.join(','),saved.slice(3).join(','));
      }
    }
  }
  stats.p=stats.sumP/(n*100);
  stats.u=stats.sumU/(n*100);
  console.log(method,label,stats.won,stats.p,stats.u,stats.losses);
  results[method+'-'+label]=stats;
}
const rate={'cut-50':'C','cut-25':'c',hold:'h','hike-25':'r','hike-50':'R'};
const say={'say-ease':'c','say-steady':'h','say-tighten':'r','no-comment':'n'};
for(const label of ['prices','jobs']) {
  const raw=fs.readFileSync(join(__dirname,'../dist/'+label+'.json'));
  const model=JSON.parse(raw);
  assert.equal(label,model.label);
  run('ml',label,()=>neural(model));
  results['ml-'+label].sha256=createHash('sha256').update(raw).digest('hex');
}
// Only after both ML passes, load the historical controller and comparison data.
const csv=gunzipSync(fs.readFileSync(join(__dirname,'../original/fedsim/replays.csv.gz')))
  .toString().trim().split(/\r?\n/);
assert.equal(csv.length,2*n+1);
const guide=require('../dist/policy.js'),plans=require('../dist/plans.js');
for(const label of ['prices','jobs']) run('search',label,()=>search(guide,plans[label]));
const report=join(__dirname,'../dist/benchmark.json');
if(process.argv.includes('--record')) fs.writeFileSync(report,JSON.stringify(results,null,2)+'\n');
else assert.deepEqual(results,JSON.parse(fs.readFileSync(report)));
console.log('Verified 400,000 games and all 200,000 historical action sequences and outcomes.');
