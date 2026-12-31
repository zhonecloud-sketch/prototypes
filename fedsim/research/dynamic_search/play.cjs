'use strict';
const assert=require('node:assert/strict');
const e=require('./lab/tests/engine.cjs')();
const {planner,moves,answers,codes}=require('./planner.cjs');

function play(id,choose) {
  e.api.reset(id);
  const s=e.S;
  let path='';
  while(!s.outcome) {
    const a=choose(s.month,Math.round(s.headline*10)/10,Math.round(s.unemp*10)/10,
      s.cred,s.rate,s.news);
    if(a===-1) return {result:'missing',path,miss:s.month};
    assert(e.api.step(moves[a>>2]) && e.api.step(answers[a&3]));
    path+=codes[a];
  }
  const f=s.outlook && e.def.forecast(s);
  const fp=f?.headline,fu=f && e.def.unemployment(f.gap);
  const violation=f?Number(Math.abs(fp-2)>1)+2*Number(fu>5.9):null;
  if(f) assert.equal(s.outcome==='won',!violation && Math.abs(s.headline-2)<=1 &&
    e.def.unemployment(s.gap)<=5.9 && s.cred>=35);
  return {result:s.outcome==='won'?'won':s.cause,p:s.headline,u:s.unemp,t:s.cred,
    fp,fu,violation,path};
}
function evaluate(key,cfg,first,n) {
  const start=Date.now();
  let p=0,u=0,lost=0,forecast=0,low=Infinity,high=-Infinity,loF=Infinity,hiF=-Infinity,
    maxU=-Infinity,minT=Infinity;
  const causes={},examples=[];
  for(let id=first;id<first+n;id++) {
    const x=play(id,planner(key,cfg));
    p+=Math.round(x.p*100);
    u+=Math.round(x.u*100);
    low=Math.min(low,x.p);high=Math.max(high,x.p);
    loF=Math.min(loF,x.fp??Infinity);hiF=Math.max(hiF,x.fp??-Infinity);
    maxU=Math.max(maxU,x.u,x.fu??-Infinity);minT=Math.min(minT,x.t);
    if(x.result!=='won') {
      lost++;
      causes[x.result]=(causes[x.result]||0)+1;
      if(x.violation) forecast++;
      if(examples.length<4) examples.push({id,...x});
    }
  }
  return {key,cfg,n,first,lost,causes,forecast,p:p/(100*n),u:u/(100*n),
    low,high,loF,hiF,maxU,minT,examples,seconds:(Date.now()-start)/1000};
}
module.exports={play,evaluate};
