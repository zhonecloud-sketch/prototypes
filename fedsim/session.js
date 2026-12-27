// FedSim · zhone. Drive one official game, one legal action at a time.
(function(scope){
  'use strict';
  const guide=typeof module!=='undefined'?require('./policy.js'):scope.FedGuide;
  const check=(ok,why)=>{if(!ok)throw new Error(why);};
  class FedSession {
    constructor(api,plan){
      this.api=api;
      this.plan=plan;
      this.path='';
      this.history=[];
      this.pending=null;
      this.end=null;
      this.read();
    }
    read(){
      const s=this.api.state();
      const status=this.api.status();
      const month=this.history.length+1;
      const press=this.pending!==null;
      check(s.months===12 && s.difficulty===2,'Use the standard twelve-meeting game.');
      check(s.turn===this.path.length+Number(press),'The game changed outside FedSim. Restart this replay.');
      if(status!=='playing'){
        check(!press && (status==='won'||status==='lost'),'Unexpected game result.');
        check(status!=='won'||(month===13 && s.outlook),'The game ended before the final review.');
        this.end={status,cause:s.cause,prices:s.headline,jobs:s.unemp,trust:s.cred,
          forecast:s.outlook?[s.outlook.headline,s.outlook.unemployment]:null,broken:s.broken};
        this.next=null;
        return;
      }
      check(month<=12 && s.month===month && s.stage===(press?'press':'decide'),'Unexpected meeting or stage. Restart this replay.');
      if(press){
        check(s.rate===this.pending.after,'The rate changed unexpectedly.');
        this.next={...this.pending,stage:'press',id:guide.say[this.pending.code[1]][0]};
      }else{
        check(s.rate===guide.rate(this.path),'The rate does not match the earlier moves.');
        check((month===1 && s.news==='open')||guide.events.includes(s.news),'Unexpected news. Autoplay stopped.');
        // Only the two rounded gauges, trust, current news and earlier choices reach the policy.
        const values=guide.read(s);
        const code=guide.choose(this.plan,this.path,values);
        check(code && guide.moves[code[0]] && guide.say[code[1]],'No matching decision. Autoplay stopped before making a move.');
        this.next={month,values,code,rate:s.rate,after:s.rate+guide.moves[code[0]][1],
          stage:'decide',id:guide.moves[code[0]][0]};
      }
    }
    step(){
      check(!this.end,'The game has finished.');
      const before=this.next;
      this.read();
      check(this.next && this.next.id===before.id && this.next.values.every((v,i)=>v===before.values[i]),
        'The readings changed. Autoplay stopped.');
      const action=this.next;
      check(this.api.legalActions().some(a=>a.id===action.id),'This action is unavailable. Autoplay stopped.');
      check(this.api.step(action.id),'The game rejected the action. Autoplay stopped.');
      if(action.stage==='decide'){
        this.pending=action;
      }else{
        this.history.push(this.pending);
        this.path+=this.pending.code;
        this.pending=null;
      }
      this.read();
    }
  }
  if(typeof module!=='undefined')module.exports=FedSession;
  else scope.FedSession=FedSession;
})(globalThis);
