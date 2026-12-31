// Both policies receive the same public observations and their own last actions.
(function(root) {
  'use strict';
  const net = typeof module!=='undefined' ? require('./network.js') : root.FedNetwork;
  function neural(model) {
    const w = model.weights;
    if (w.length!==net.size || !w.every(Number.isFinite)) throw Error('Invalid network');
    return ({month,p,u,trust,rate,event,delta,prior}) => {
      const a = net.decide(w,month,p/10,u/10,trust,rate,event,delta,prior);
      return [net.moves[a>>2],net.answers[a&3]];
    };
  }
  function search(guide,plan) {
    let path='';
    return ({p,u,trust,event}) => {
      const code=guide.choose(plan,path,[p,u,trust,Math.max(0,event-1)]);
      if(!code) throw Error('No matching search decision for this replay.');
      path+=code;
      return [guide.moves[code[0]][0],guide.say[code[1]][0]];
    };
  }
  class Run {
    constructor(engine,seed,policy) {
      if(!Number.isInteger(seed) || seed<1 || seed>100000) throw Error('Choose replay 1 to 100,000.');
      this.engine=engine;
      this.policy=policy;
      this.history=[];
      this.pending=null;
      engine.api.reset(seed);
      this.state=engine.S;
    }
    step() {
      const {api}=this.engine, s=this.state;
      if(s.outcome) throw Error('The year has ended.');
      const decide=s.stage==='decide';
      if(decide) {
        const last=this.history.at(-1);
        const inputs={month:s.month,p:Math.round(s.headline*10),u:Math.round(s.unemp*10),
          trust:s.cred,rate:s.rate,event:net.news.indexOf(s.news),
          delta:last?.delta??0,prior:last ? net.answers.indexOf(last.answer)-1 : 0};
        const [move,answer]=this.policy(inputs);
        this.pending={month:s.month,news:s.news,before:s.rate,move,answer};
      }
      const row=this.pending;
      // The official step method rejects any action outside its legal menu.
      if(!api.step(decide ? row.move : row.answer)) throw Error('The game rejected an action.');
      if(!decide) {
        this.history.push({...row,rate:s.rate,delta:s.rate-row.before,
          p:s.headline,u:s.unemp,trust:s.cred});
        this.pending=null;
      }
    }
  }
  const runner={Run,neural,search};
  if(typeof module!=='undefined') module.exports=runner;
  else root.FedRunner=runner;
})(globalThis);
