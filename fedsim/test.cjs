// Run with node fedsim/test.cjs. No game download is required.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const G=require('./policy.js'),plans=require('./plans.js');
const file=name=>readFileSync(join(__dirname,name));
function data(name){
  const src=file(name+'.js').toString().trim();
  return JSON.parse(src.slice(src.indexOf(' = ')+3,-1));
}
const stats=data('results'),outcomes=data('outcomes');
const lines=gunzipSync(file('replays.csv.gz')).toString().trim().split('\n');
assert.equal(lines.length,200001);
const first=[];
for (const [index,label] of ['prices','jobs'].entries()){
  const plan=plans[label],s=stats[label];
  plan.stats=s;
  let groups=0,singles=0,ending=0,sp=0,su=0,trust=0;
  const decisions=Array.from({length:12},()=>({}));
  const timings={};
  const low=[Infinity,Infinity,Infinity,Infinity,Infinity],high=low.map(()=>-Infinity);
  // Check all reachable filtered menus and the last-meeting ranges.
  for(const [path,node] of Object.entries(plan.nodes)){
    const all=G.matches(plan,path,[null,null,null,null]);
    const actions=new Set(Object.values(node).map(([code])=>code));
    assert.equal(all.code,actions.size===1?[...actions][0]:null);
    assert.equal(all.count,Object.values(node).reduce((sum,x)=>sum+x[1],0));
    for(const [id,[code,count]] of Object.entries(node)){
      const full=G.decode(+id);
      assert.equal(G.key(...full),+id);
      assert.equal(G.choose(plan,path,full),code);
      const match=G.matches(plan,path,full);
      assert.equal(match.code,code);
      assert.equal(match.count,count);
      full.forEach((val,i)=>assert(match.possible[i].includes(val)));
      if(path.length===22){
        const bounds=G.finalRanges({...match,path},outcomes[label]);
        assert.equal(bounds.length,10);
        assert(bounds[0]>=1 && bounds[1]<=3 && bounds[3]<=5.9 && bounds[4]>=35);
        assert(bounds[6]>=1 && bounds[7]<=3 && bounds[9]<=5.9);
        for(let i=0;i<10;i+=2){
          assert(bounds[i]<=bounds[i+1]);
          if(count===1)assert.equal(bounds[i],bounds[i+1]);
        }
        ending+=count;
      }
      groups++;
      if(count===1)singles++;
    }
  }
  assert.equal(ending,100000);
  assert.equal(s.groups,groups);
  assert.equal(s.unique,singles);
  assert.equal(G.matches(plan,plan.open,[99,99,99,99]).code,null);
  // Re-enter every worked example one field at a time, in both directions.
  for(const [number,ex] of Object.entries(s.examples)){
    let path='';
    for(const [rate,p,u,t,e,code] of ex.trace){
      assert.equal(G.rate(path),rate);
      const values=[p,u,t,e];
      for(const order of [[0,1,2,3],[3,2,1,0]]){
        const selected=[null,null,null,null];
        for(const i of order){
          const next=G.matches(plan,path,selected);
          if(next.code)assert.equal(next.code,code);
          if(path.length===22 && next.code){
            const bounds=G.finalRanges({...next,path},outcomes[label]);
            ex.end.forEach((x,j)=>assert(bounds[2*j]<=x && x<=bounds[2*j+1]));
          }
          if(!next.fixed)assert(next.possible[i].includes(values[i]));
          selected[i]=values[i];
        }
        assert.equal(G.matches(plan,path,selected).code,code);
      }
      path+=code;
    }
    assert.equal(path.length,24);
    assert.equal(lines[100000*index+Number(number)].split(',')[9],path);
  }
  for(let n=1;n<=100000;n++){
    const [id,priority,timing,p,u,t,fp,fu,verdict,path]=lines[n+index*100000].split(',');
    assert.equal(Number(id),n);
    assert.equal(label,priority);
    assert.equal(verdict,'won');
    assert(path.startsWith(plan.open) && path.length===24);
    const values=[p,u,t,fp,fu].map(Number);
    values.forEach((x,i)=>{low[i]=Math.min(low[i],x);high[i]=Math.max(high[i],x);});
    const pc=Math.round(p*100),uc=Math.round(u*100);
    sp+=pc;su+=uc;trust+=Number(t);
    if(index===0)first[n]=[pc,uc];
    else assert(first[n][0]<pc && first[n][1]>uc);
    const tt=timings[timing]??={n:0,won:0,p:0,u:0};
    tt.n++;tt.won++;tt.p+=pc;tt.u+=uc;
    for(let i=0;i<12;i++){
      const code=path.slice(i*2,i*2+2);
      decisions[i][code]=(decisions[i][code]||0)+1;
    }
  }
  assert.deepEqual([s.sumP,s.sumU,s.trust,s.won],[sp,su,trust/100000,100000]);
  assert.deepEqual(s.choices,decisions);
  assert.deepEqual(s.timing,timings);
  ['prices','jobs','trust','forecastPrices','forecastJobs'].forEach((k,i)=>assert.deepEqual(s.ranges[k],[low[i],high[i]]));
  console.log(label+' passed. '+groups+' distinct menu states, 100,000 outcomes, '+Object.keys(s.examples).length+' examples.');
}
