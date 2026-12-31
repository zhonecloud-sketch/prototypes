'use strict';
// Public observations in, one rate and press decision out. No engine dependency.
const moves=['cut-50','cut-25','hold','hike-25','hike-50'];
const answers=['say-ease','say-steady','say-tighten','no-comment'];
const codes=moves.flatMap((_,i)=>answers.map((_,j)=>'CchrR'[i]+'chrn'[j]));
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
const square=x=>x*x;
const excess=x=>x>0?x*x:0;
const step=a=>((a>>2)-2)/4;
const voice=a=>(a&3)-1;

function credibility(t,last,d) {
  if(last===0) return d===0?Math.min(100,t+4):t-(Math.abs(d)===.5?6:0);
  if(last===2 || !d) return t;
  return d*last<0?t-15:Math.min(100,t+4);
}
function speak(e,v,t) {
  return v===1?e-.0025*t:v===-1?e+.25:v===0?e+.003*(2-e)*t:e;
}

// Reconstruct expectations and the delayed real rates from previous public data.
function observe(h,m,p,u,t,r,news) {
  const gap=9-2*u;
  if(m===1) {
    const lo=Math.max(p-.05,2+gap-.11),hi=Math.min(p+.05,2+gap+.11);
    h.core=(lo+hi)/2;
    h.gap=h.core-2;
    h.e=1+h.core/2;
    h.rr.fill(r-h.e);
    h.energy=0;
  } else {
    const d=step(h.a),v=voice(h.a),trust=credibility(h.t,h.last,d);
    const spoken=speak(h.e,v,trust);
    const next=.68*h.core+.32*spoken+.28*h.gap;
    const supply=clip(p-next-.5*h.energy,-.10,.10);
    const known=h.news==='oil'||h.news==='oil2'?p-next-.5*h.energy:supply;
    const demand=h.news==='boom'||h.news==='minister'?.95:h.news==='crash'?-1.1:0;
    const g=.75*h.gap-.4*(h.rr[0]+h.rr[1]-4)-.003*(v===2?0:v)*trust+demand-.3*known;
    h.gap=gap+clip(g-gap,-.10,.10)*.32;
    h.core=next;
    h.energy=p-next;
    h.e=spoken+.45*(trust/100*(2-spoken)+(1-trust/100)*(p-spoken));
    h.rr.copyWithin(0,1);
    h.rr[3]=r-spoken;
    h.last=v;
  }
  Object.assign(h,{m,t,r,news});
  // Conditional shock means from the published schedule, never the actual draws.
  h.supply.fill(0);
  h.demand.fill(0);
  if(m<=3) {
    h.supply[4]=1.1; h.supply[5]=1.485; h.supply[6]=.385;
  } else if(news==='oil') {
    h.supply[m]=2.2; h.supply[m+1]=.77;
  } else if(news==='oil2') h.supply[m]=clip(h.energy*.35,.63,.91);
  else if(m===4) { h.supply[5]=2.2; h.supply[6]=.77; }
  if(m<=6) h.demand[7]=.475;
  if(m<=7) h.demand[8]=.95;
  if(m<=8) {
    const late=m<=6?.5:m===7?Number(news!=='boom'):Number(news==='boom');
    h.demand[9]=-.55+late*.475;
    h.demand[10]=-.55;
  } else if(m===9 && news!=='crash') h.demand[10]=-1.1;
  if(news==='boom'||news==='minister') h.demand[m]=.95;
  if(news==='crash') h.demand[m]=-1.1;
}

function cost(h,plan,key,cfg,stress=0) {
  let {core,gap,e,energy,last,r,t}=h;
  let a=h.rr[0],b=h.rr[1],c=h.rr[2],d=h.rr[3],effort=0;
  for(let i=h.m;i<=12;i++) {
    const move=step(plan[i]),v=voice(plan[i]);
    r+=move;
    if(r<0||r>12) return Infinity;
    t=credibility(t,last,move);
    if(t<=0) return Infinity;
    last=v;
    e=speak(e,v,t);
    const lag=.4*(a+b-4);
    a=b;b=c;c=d;d=r-e;
    core=.68*core+.32*e+.28*gap;
    const supply=h.supply[i]+.10*stress;
    energy=.5*energy+supply;
    gap=.75*gap-lag-.003*(v===2?0:v)*t+h.demand[i]+.15*stress-.3*supply;
    const p=core+energy;
    e+=.45*(t/100*(2-e)+(1-t/100)*(p-e));
    if(Math.abs(p-2)<=1) t+=2;
    if(Math.abs(p-2)>2.5) t-=4;
    if(Math.abs(e-2)>1) t-=3;
    if((core>3&&r-e<1.75)||(core<1&&r-e>2.25)) t-=5;
    if(t<=0||p>=8.5||gap<=-8) return Infinity;
    t=Math.min(100,t);
    effort+=.01*move*move+.0008*(v!==0)+.00001*excess(80-t);
    if(i<=9 && key==='u') effort+=.0007*excess(75-t);
  }
  const p=core+energy,u=4.5-gap/2;
  for(let i=0;i<2;i++) {
    const lag=.4*(a+b-4);
    a=b;b=c;
    core=.68*core+.32*e+.28*gap;
    energy*=.5;
    gap=.75*gap-lag;
    e+=.45*(t/100*(2-e)+(1-t/100)*(core+energy-e));
  }
  const fp=core+energy,fu=4.5-gap/2;
  const [pad,forecast,extra]=cfg;
  const cushion=extra*Math.min(1,(12-h.m)/4);
  const floor=1+pad+cushion,ceiling=3-pad-cushion;
  const floorF=1+forecast+cushion,ceilingF=3-forecast-cushion;
  const breach=excess(1-p)+excess(p-3)+excess(1-fp)+excess(fp-3)
    +excess(u-5.9)+excess(fu-5.9)+excess((35-t)/20);
  if(breach>0) return 1000+100*breach;
  if(stress) return 0;
  const risk=excess(floor-p)+excess(p-ceiling)+excess(floorF-fp)+excess(fp-ceilingF)
    +excess(u-5.6)+excess(fu-5.6)+excess((45-t)/20);
  return 120*risk+effort+(key==='p'?p+.11*u+.08*square(fp-1.8):
    u+.008*p+cfg[3]*excess(p-2.25)*Math.min(1,(12-h.m)/3));
}

function planner(key,cfg) {
  const h={rr:new Float64Array(4),last:2,supply:new Float64Array(13),
    demand:new Float64Array(13)};
  const plan=new Int8Array(13).fill(9);
  const trial=new Int8Array(13);
  return (m,p,u,t,r,news)=>{
    observe(h,m,p,u,t,r,news);
    let score=Infinity;
    // Only ordinary shocks remain. Enumerate all last-two-meeting plans
    // and stress them with both low and high demand and supply.
    if(m>=11) {
      let best=9;
      for(let a=0;a<20;a++) for(let b=0;b<(m===11?20:1);b++) {
        if(m===11) trial[12]=b;
        trial[m]=a;
        const base=cost(h,trial,key,cfg);
        if(base>=score) continue;
        const value=base+cost(h,trial,key,cfg,-1)+cost(h,trial,key,cfg,1);
        if(value<score) {score=value;best=a;}
      }
      // Replan next month from its own newly visible readings.
      h.a=best;
      return best;
    }
    for(let j=0;j<3;j++) {
      if(j===0) trial.set(plan);
      else {
        // Explore falling rates followed by a reversal. Rate lags make
        // meetings 9 and 10 particularly important to the staff forecast.
        for(let i=m;i<=12;i++) {
          const price=key==='p';
          const move=price?(i<=(j===1?7:6)?0:i<=10?-2:0):
            (i<6?0:i<=8?-(j===1?1:2):i<=10?2:0);
          const guidance=i<=5?1:i<=(price?11:10)?2:0;
          trial[i]=(2+move)*4+guidance;
        }
      }
      let value=Infinity;
      for(let turn=12;turn>=m;turn--) {
        const i=j===1?m+12-turn:turn;
        const from=i<=2?4:0,to=i<=2?16:20;
        let best=Infinity,choice=9;
        for(let a=from;a<to;a++) {
          trial[i]=a;
          const loss=cost(h,trial,key,cfg);
          if(loss<best) {best=loss;choice=a;}
        }
        trial[i]=choice;
        value=best;
      }
      if(value<score) {score=value;plan.set(trial);}
    }
    h.a=plan[m];
    return h.a;
  };
}
module.exports={planner,moves,answers,codes};
