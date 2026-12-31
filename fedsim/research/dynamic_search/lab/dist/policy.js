// Keys store the visible readings in tenths, trust and the current announcement.
// A two-character choice records the move and the press answer, in that order.
(function (scope) {
  'use strict';
  const moves = {
    C: ['cut-50', -0.5, 'Cut ½ point'], c: ['cut-25', -0.25, 'Cut ¼ point'],
    h: ['hold', 0, 'Hold'], r: ['hike-25', 0.25, 'Raise ¼ point'], R: ['hike-50', 0.5, 'Raise ½ point']
  };
  const say = {
    c: ['say-ease', 'We see room to cut.'], h: ['say-steady', 'Rates are about right.'],
    r: ['say-tighten', 'More rises may come.'], n: ['no-comment', 'No comment']
  };
  const events = ['quiet','oil','oil2','boom','minister','crash'];
  const news = ['No banner', 'Oil prices jump!', 'Fuel still dear', 'Shoppers go wild', 'Minister demands a cut', 'Big lender fails!'];
  const key = (p,u,t,e) => (((e*150+p)*150+u)*101+t);
  function decode(k) {
    const g=Math.floor(k/101), t=k-g*101, h=Math.floor(g/150), u=g-h*150;
    const e=Math.floor((h+50)/150), p=h-150*e;
    return [p,u,t,e];
  }
  function read(s) {
    return [Math.round(s.headline*10), Math.round(s.unemp*10), s.cred, Math.max(0,events.indexOf(s.news))];
  }
  function choose(plan, path, gauges) {
    if (path.length<plan.open.length) return plan.open.slice(path.length,path.length+2);
    return plan.nodes[path]?.[key(...gauges)]?.[0];
  }
  function rate(path) {
    let r=4.5;
    for(let i=0;i<path.length;i+=2) r+=moves[path[i]][1];
    return r;
  }
  function matches(plan,path,inputs) {
    if (path.length<plan.open.length) {
      const fixed=path===plan.open.slice(0,path.length) ? plan.open.slice(path.length,path.length+2) : null;
      return {code:fixed, count:fixed?plan.stats.n:0, possible:[[],[],[],[]], decisions:fixed?[fixed]:[], fixed:true};
    }
    const rows=plan.nodes[path] || {}, choices=new Set(), options=[0,1,2,3].map(()=>new Set());
    const finalKeys=path.length===22?[]:null;
    let count=0;
    for(const [id,[code,n]] of Object.entries(rows)){
      const actual=decode(Number(id));
      let different=-1;
      for(let i=0;i<4;i++) {
        if(inputs[i]!=null && inputs[i]!==actual[i]){
          if(different!==-1){different=-2;break;}
          different=i;
        }
      }
      if(different===-2)continue;
      if(different>=0) {options[different].add(actual[different]);continue;}
      actual.forEach((v,i)=>options[i].add(v));
      if(finalKeys)finalKeys.push(id);
      choices.add(code);count+=n;
    }
    return {code:choices.size===1?[...choices][0]:null,count,possible:options.map(a=>[...a].sort((a,b)=>a-b)),decisions:[...choices],fixed:false,finalKeys};
  }
  // Outcome data is read only after a final decision has been selected.
  function finalRanges(row, outcomes) {
    if(!row.code || !row.finalKeys?.length)return null;
    const cases=outcomes[row.path];
    const totals=cases[row.finalKeys[0]].slice();
    for(const key of row.finalKeys.slice(1)){
      const next=cases[key];
      for(let i=0;i<totals.length;i+=2){
        totals[i]=Math.min(totals[i],next[i]);
        totals[i+1]=Math.max(totals[i+1],next[i+1]);
      }
    }
    return totals;
  }
  const api={moves,say,events,news,key,decode,read,choose,rate,matches,finalRanges};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else scope.FedGuide=api;
})(globalThis);
