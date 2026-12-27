// Verify the on-screen plans against the original rules in the official v0.1.1 archive.
// Run from the prototypes root with node fedsim/verify.cjs <zip> [--export].
'use strict';
const fs=require('node:fs');
const {resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {compileFunction}=require('node:vm');
const {gzipSync}=require('node:zlib');
const assert=require('node:assert/strict');
const guide=require('./policy.js');
const source=process.argv[2], write=process.argv.includes('--export');
if(!source) throw Error('Pass the AGX offline archive as the first argument.');
const plans=require(process.env.PLAN_FILE || './plans.js');
const lib={};
for(const [file,expected] of [
  ['ga-kernel.js','5a5fbd7ddd8ea551e76cac09febad6cab7be17b4986b8186a37783b2c83068e9'],
  ['rules.js','1313c234c7ecae85912241a5ef3af7b3c6c612883984d243035018d38859053d']
]){
  const js=execFileSync('unzip',['-p',resolve(source),'game/'+file]);
  assert.equal(createHash('sha256').update(js).digest('hex'),expected,'Archive mismatch for '+file);
  compileFunction(js.toString(),['window'])(lib);
}
const engine=lib.GAKernel(lib.GAME_RULES);
const count=100000;
const report={}, rows=[], outcomes={};
const examples=new Set([1,8,2382,2511,31321,53691,97110]);
const folder=process.env.OUTPUT || __dirname;
function tally(plan,label) {
  const final=outcomes[label]={};
  const stats={n:0,won:0,lost:{},sumP:0,sumU:0,displayP:0,displayU:0,trust:0,broken:0,
    ranges:{},choices:Array.from({length:12},()=>({})),timing:{},examples:{},groups:0,unique:0};
  const lowHigh=(name,v)=>{
    const pair=stats.ranges[name]??=[v,v];
    pair[0]=Math.min(pair[0],v);pair[1]=Math.max(pair[1],v);
  };
  const cases={};
  let minP=Infinity,minU=Infinity,maxP=-Infinity,maxU=-Infinity;
  for(let seed=1;seed<=count;seed++) {
    engine.api.reset(seed);
    const s=engine.S;
    let path='',months=[];
    let lastKey;
    const trace=[];
    for(let m=1;m<=12;m++){
      assert.equal(s.month,m);
      assert.equal(s.stage,'decide');
      // Only these four readings and our earlier choices reach the policy.
      const values=guide.read(s), code=guide.choose(plan,path,values);
      if(m===12)lastKey=guide.key(...values);
      if(!code)throw Error('Missing '+JSON.stringify({seed,m,path,values,label}));
      if(examples.has(seed))trace.push([s.rate,...values,code]);
      if(path.length>=plan.open.length) {
        const id=guide.key(...values);
        const groups=cases[path]??={};
        groups[id]=(groups[id]||0)+1;
      }
      if(['oil','boom','crash'].includes(s.news))months.push(m);
      const choices=stats.choices[m-1];
      choices[code]=(choices[code]||0)+1;
      assert(engine.api.step(guide.moves[code[0]][0]),'Illegal rate move');
      assert(engine.api.step(guide.say[code[1]][0]),'Illegal press answer');
      path+=code;
      if(m<12)assert(!s.outcome,'Early loss on replay '+seed);
    }
    assert(s.outlook && s.history.length===13);
    assert.equal(s.history[12].headline,s.headline);
    assert.equal(s.history[12].unemployment,s.unemp);
    const p=Math.round(100*s.headline),u=Math.round(100*s.unemp);
    stats.n++;
    stats.won+=s.outcome==='won';
    if(s.outcome!=='won')stats.lost[s.cause]=(stats.lost[s.cause]||0)+1;
    stats.sumP+=p;
    stats.sumU+=u;
    stats.displayP+=Math.round(10*s.headline);
    stats.displayU+=Math.round(10*s.unemp);
    stats.trust+=s.cred;
    stats.broken+=s.broken;
    lowHigh('prices',s.headline);lowHigh('jobs',s.unemp);
    lowHigh('forecastPrices',s.outlook.headline);lowHigh('forecastJobs',s.outlook.unemployment);
    lowHigh('trust',s.cred);
    if(p<minP){minP=p;stats.minPriceReplay=seed;}
    if(u<minU){minU=u;stats.minJobsReplay=seed;}
    if(p>maxP){maxP=p;stats.maxPriceReplay=seed;}
    if(u>maxU){maxU=u;stats.maxJobsReplay=seed;}
    const timing=months.join('/');
    const group=stats.timing[timing]??={n:0,won:0,p:0,u:0};
    group.n++;group.won+=s.outcome==='won';group.p+=p;group.u+=u;
    const end=[s.headline,s.unemp,s.cred,s.outlook.headline,s.outlook.unemployment];
    if(examples.has(seed))stats.examples[seed]={trace,end,timing};
    if(write){
      rows.push([seed,label,timing,...end,s.outcome,path].join(','));
      const byKey=final[path.slice(0,-2)]??={};
      const pair=byKey[lastKey]??=end.flatMap(x=>[x,x]);
      end.forEach((v,i)=>{
        pair[2*i]=Math.min(pair[2*i],v);
        pair[2*i+1]=Math.max(pair[2*i+1],v);
      });
    }
  }
  for(const [path,groups] of Object.entries(cases))for(const [id,n] of Object.entries(groups)){
    assert.equal(n,plan.nodes[path][id][1],'Count mismatch '+path+' '+id);
    stats.groups++;stats.unique+=n===1;
  }
  assert.equal(Object.keys(cases).length,Object.keys(plan.nodes).length);
  assert.equal(stats.groups,Object.values(plan.nodes).reduce((n,row)=>n+Object.keys(row).length,0));
  stats.p=stats.sumP/count/100;stats.u=stats.sumU/count/100;
  stats.displayP/=count*10;stats.displayU/=count*10;stats.trust/=count;
  console.log(label,JSON.stringify({...stats,examples:undefined,choices:undefined,timing:undefined}));
  assert.equal(stats.won,count);
  return stats;
}
for(const label of ['prices','jobs'])report[label]=tally(plans[label],label);
if(write){
  fs.writeFileSync(resolve(folder,'results.js'),'// FedSim · zhone · month 12, after the press answer\nconst fedsimResults = '+JSON.stringify(report)+';\n');
  fs.writeFileSync(resolve(folder,'outcomes.js'),'// FedSim · zhone · ranges after the last answer, by decision history and gauges\nconst fedsimOutcomes = '+JSON.stringify(outcomes)+';\n');
  rows.unshift('replay,priority,oil_boom_crash,final_inflation,final_unemployment,final_trust,forecast_inflation,forecast_unemployment,verdict,moves_and_press');
  fs.writeFileSync(resolve(folder,'replays.csv.gz'),gzipSync(rows.join('\n')+'\n',{level:9}));
}
