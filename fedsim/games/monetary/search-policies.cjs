// Run via dynamic-strategy.cjs with --grid. Test every threshold combination
// on every replay. Share a state only when all choices so far are identical.
// Every last press answer has its own actual game verdict.
module.exports = function search(engine, actions, press) {
  const assert = require('node:assert/strict');
  const N=100000, third=[36,37,38,'jobless'], quiet=[43,44,45], eighth=[45,46,47,48,60];
  const crunch=[60,45,43,41,0], tenth=[27,28,29], eleventh=[26,27,28,29];
  const prefixes=[];
  for(const a of third) for(const b of quiet) for(const c of eighth)
    for(const d of crunch) for(const e of tenth) for(const f of eleventh) prefixes.push([a,b,c,d,e,f]);
  // Separate the results by Jobless minus Prices going into meeting 12.
  // Each cell stores the total inflation, unemployment, losses and count.
  const width=128, stride=12, data=new Float64Array(prefixes.length*width*stride);
  class Node {
    constructor(s, totalP, totalU, move) {
      this.s=s;
      this.P=totalP;
      this.U=totalU;
      this.p=Math.round(10*s.headline);
      this.u=Math.round(10*s.unemp);
      this.t=s.cred;
      this.news=s.news;
      this.last=move[1];
      this.forks={};
    }
    take(code) {
      if(this.forks[code])return this.forks[code];
      const s={...this.s, lines:{...this.s.lines}, history:this.s.history.slice()};
      // All paths start at 4.50%, hold for five months and stay in the legal range.
      engine.def.apply(s,{id:actions[code[0]]});
      engine.def.apply(s,{id:press[code[1]]});
      if(s.outcome && s.history.length!==13)throw Error('Early end');
      const x=new Node(s,this.P+Math.round(100*s.headline),this.U+Math.round(100*s.unemp),code);
      this.forks[code]=x;
      return x;
    }
    terminal() {
      if(this.row)return this.row;
      const row=[], move=this.last==='R'?'r':'h';
      for(const answer of ['R','H','C']){
        const v=this.take(move+answer);
        assert(v.s.outcome);
        row.push(v.P,v.U,Number(v.s.outcome!=='won'),1);
      }
      const bucket=this.u-this.p+48;
      assert(bucket>=0 && bucket<width);
      this.offset=bucket*stride;
      this.row=row;
      return row;
    }
  }
  const fixed=['hH','hH','hH','hH','hH','hH','hC','CR','rR','rR','rC','cH'];
  let bp=0,bu=0;
  for(let seed=1;seed<=N;seed++) {
    engine.api.reset(seed);
    const init=new Node(engine.S,0,0,'');
    let ref=init;
    for(const code of fixed)ref=ref.take(code);
    assert.equal(ref.s.outcome,'won');
    bp+=ref.P;bu+=ref.U;
    const m3=init.take('hH').take('hH');
    let index=0;
    for(const a of third) {
      const tight=a==='jobless'?m3.u>=39:m3.p<=a;
      const g=m3.take(tight?'hR':'hH').take('hR').take('hN').take('CN');
      for(const b of quiet) {
        const boom=g.news==='boom', warn=g.t<70 && g.u<=(boom?45:b);
        const h=g.take(warn?(g.t<=65 && boom?'cR':'CR'):'CH');
        for(const c of eighth) {
          const q=h.take(h.last==='R'?'rR':h.t<65 || (h.t<70 && h.u<=c)?'hR':'cR');
          for(const d of crunch) {
            const v=q.take(q.news==='crash' && q.u>=d?'rR':'RR');
            for(const e of tenth) {
              const w=v.take(v.p>=e?'RR':'RH');
              for(const f of eleventh) {
                const z=w.take((w.last==='R'?'r':'h')+(w.p>=f?'R':'H'));
                const row=z.terminal(), k=(index++)*width*stride+z.offset;
                for(let j=0;j<stride;j++)data[k+j]+=row[j];
              }
            }
          }
        }
      }
    }
    assert.equal(index,prefixes.length);
    if(seed%10000===0)console.error('Completed',seed);
  }
  let count=0,allWon=0,best=null,prices=null,jobs=null;
  for(let i=0;i<prefixes.length;i++) {
    for(let rise=12;rise<=20;rise++) for(let steady=Math.max(18,rise);steady<=25;steady++) {
      let P=0,U=0,losses=0,n=0;
      for(let j=0;j<width;j++){
        const k=(i*width+j)*stride+(j-48<=rise?0:j-48<=steady?4:8);
        P+=data[k];U+=data[k+1];losses+=data[k+2];n+=data[k+3];
      }
      assert.equal(n,N);
      count++;
      if(losses)continue;
      allWon++;
      const score=Math.min(bp-P,bu-U);
      const result={thresholds:[...prefixes[i],rise,steady],inflation:P/(1200*N),unemployment:U/(1200*N),score:score/(1200*N)};
      if(!best || result.score>best.score)best=result;
      if(!prices || result.inflation<prices.inflation || (result.inflation===prices.inflation && result.unemployment<prices.unemployment))prices=result;
      if(!jobs || result.unemployment<jobs.unemployment || (result.unemployment===jobs.unemployment && result.inflation<jobs.inflation))jobs=result;
    }
  }
  console.log(JSON.stringify({count,allWon,best,prices,jobs},null,2));
  assert.deepEqual(best.thresholds,['jobless',43,45,60,27,27,15,19]);
};
