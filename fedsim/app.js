/* FedSim · zhone. All calculations and saved choices stay in this browser. */
(() => {
  'use strict';
  const G=window.FedGuide, plans=fedsimPlans, results=fedsimResults;
  const labels={prices:'Inflation first',jobs:'Unemployment first'};
  const names=['Prices','Jobless','Trust','News banner'];
  const short={h:'Steady',r:'Rises',c:'Cuts',n:'Silence'};
  const lesson={
    prices:[
      'The first four rises reduce demand before the spending boom. Their effect takes several meetings to reach prices.',
      'The press answer works immediately. This rise also keeps the promise from meeting 1.',
      'This plan continues to restrain demand. A rate change reaches demand after a delay.',
      'The fourth increase brings the rate to 5.50%. Oil can lift headline inflation while demand is already slowing.',
      'The oil effect fades over time. Holding the rate lets the earlier changes take effect.',
      'The earlier rises still affect demand. This cut helps keep the final result and the forecast above the 1% floor.'
    ],
    jobs:[
      'The initial rises help contain inflation. This leaves room for cuts before the credit shock.',
      'This move keeps the previous promise. The press answer helps contain price expectations.',
      'Raise the rate but change the message. Steady guidance sets up a hold at meeting 4.',
      'Hold to keep the previous promise. Silence leaves the next rate change open.',
      'This early cut reaches demand as the spending boom develops. Silence leaves the next move open.'
    ]
  };
  const $=id=>document.getElementById(id);
  const number=n=>n.toLocaleString('en-US');
  const pct=(x,d=2)=> (Math.round(x*10**d+1e-8)/10**d).toFixed(d)+'%';
  const idx=n=>String(n).padStart(2,'0');
  const defaultReadings=()=>[null,null,null,null];
  const fresh=()=>({m:1,inputs:Array.from({length:12},defaultReadings)});
  const storage='fedsim.month12.v1.10880500.37374011';
  let priority='prices',live={prices:fresh(),jobs:fresh()},demo=false,sample='2511',demoStep=7;
  let schedule=[],current=1;
  for(const name in plans)plans[name].stats=results[name];
  function load(){
    try{
      const x=JSON.parse(localStorage.getItem(storage));
      if(!x)return;
      if(Object.hasOwn(labels,x.priority))priority=x.priority;
      for(const name in live){
        const state=x.live[name];
        if(!state || !Number.isInteger(state.m) || state.m<1 || state.m>12 || !Array.isArray(state.inputs) || state.inputs.length!==12)continue;
        if(state.inputs.every(row=>Array.isArray(row) && row.length===4 && row.every(v=>v===null || Number.isInteger(v))))live[name]=state;
      }
    }catch{}
  }
  function persist(){
    try {localStorage.setItem(storage,JSON.stringify({priority,live}));}catch{}
  }
  function metric(value,caption,first){
    return '<span class="metric'+(first?' first':'')+'"><strong>'+pct(value,4)+'</strong>'+caption+'</span>';
  }
  function renderPriorities(){
    for(const name of Object.keys(labels)){
      const row=results[name],button=document.createElement('button');
      button.className='strategy';
      button.id='tab-'+name;
      button.type='button';
      const caption='<span class="identity"><span class="name"><span class="radio"></span>'+labels[name]+'</span><span class="success">'+number(row.won)+' / '+number(row.n)+' wins</span></span>';
      button.innerHTML=caption+metric(row.p,'Inflation',name==='prices')+metric(row.u,'Unemployment',name==='jobs');
      button.onclick=()=>{priority=name;render();};
      $('priorities').append(button);
    }
  }
  function scan(){
    const plan=plans[priority],state=live[priority],example=results[priority].examples[sample];
    let path='';
    schedule=[];
    for(let i=0;i<12;i++){
      const values=demo?example.trace[i].slice(1,5):state.inputs[i];
      const status=G.matches(plan,path,values);
      const after=status.code ? G.rate(path+status.code) : null;
      schedule.push({...status,values,path,rate:G.rate(path),after});
      if(!status.code)break;
      path+=status.code;
    }
    current=Math.min(demo?demoStep:state.m,schedule.length);
    if(!demo)state.m=current;
  }
  function log(){
    const panel=$('log');
    panel.replaceChildren();
    $('logmode').textContent=demo?'Replay '+number(+sample):labels[priority];
    for(let m=1;m<=12;m++){
      const row=document.createElement('button'),r=schedule[m-1];
      row.type='button';
      row.className='lrow'+(current===m?' currentrow':'');
      row.disabled=!r;
      if(m===current)row.setAttribute('aria-current','step');
      row.setAttribute('aria-label','Meeting '+m+(r?.code?' · '+G.moves[r.code[0]][2]+' · '+pct(r.after)+' · '+short[r.code[1]]:r?' · enter gauges':' · pending'));
      const status=m<current?'past':'';
      let html='<span class="'+status+'">'+idx(m)+'</span>';
      if(r?.code) {
        const move=G.moves[r.code[0]], delta=move[1];
        const style=delta===0?'':delta>0?'rise':'cut';
        html+='<span class="'+style+'">'+move[2].replace(' point','')+'</span><span>'+pct(r.after)+'</span><span>'+short[r.code[1]]+'</span>';
      }else if(r)html+='<span class="muted">Enter gauges</span>';
      else html+='<span>—</span><span>—</span><span>—</span>';
      row.innerHTML=html;
      row.onclick=()=>go(m);
      panel.append(row);
    }
  }
  function go(m){
    if(m<1||m>schedule.length)return;
    if(demo)demoStep=m;else live[priority].m=m;
    render();
    if($('current').getBoundingClientRect().top<0 || matchMedia('(max-width:810px)').matches)$('current').scrollIntoView({block:'start'});
  }
  function labelFor(key,v){return key===3?G.news[v]:key===2?String(v):pct(v/10,1);}
  function enter(row){
    const area=$('inputs'),selection=$('selection');
    area.replaceChildren();selection.replaceChildren();
    area.hidden=!demo && row.fixed;
    selection.hidden=row.fixed || demo;
    if(area.hidden)return;
    if(demo){
      row.values.forEach((v,i)=>{
        const box=document.createElement('div');box.className='readout'+(i===3?' newsline':'');
        const text=i===3&&current===1?'The economy runs hot':labelFor(i,v);
        box.innerHTML=names[i]+'<strong>'+text+'</strong>';
        area.append(box);
      });
      return;
    }
    row.possible.forEach((options,k)=>{
      if(k===3 && row.values[k]===null && options.length===1 && options[0]===0)return;
      const field=document.createElement('label'),control=document.createElement('select');
      field.textContent=names[k];field.className=k===3?'newsline':'';
      control.id='gauge-'+k;
      control.setAttribute('aria-label',names[k]);
      const v=row.values[k];
      const forced=v==null && options.length===1;
      if(!forced)control.add(new Option('Select…',''));
      for(const item of options)control.add(new Option(labelFor(k,item),String(item)));
      if(v!=null && !options.includes(v))control.add(new Option(labelFor(k,v),String(v)));
      control.value=forced?String(options[0]):v==null?'':String(v);
      control.disabled=forced;
      control.onchange=()=>{
        const game=live[priority];
        const incoming=control.value===''?null:Number(control.value);
        if(game.inputs[current-1][k]===incoming)return;
        game.inputs[current-1][k]=incoming;
        for(let i=current;i<12;i++)game.inputs[i]=defaultReadings();
        render();
        const rebuilt=$('gauge-'+k);
        if(rebuilt && !rebuilt.disabled)rebuilt.focus({preventScroll:true});
      };
      field.append(control);area.append(field);
    });
    const info=document.createElement('span');
    info.textContent=number(row.count)+' matching '+(row.count===1?'case':'cases')+' · '+(row.code?'One decision':row.decisions.length+' possible decisions');
    const clear=document.createElement('button');clear.type='button';clear.textContent='Clear readings';
    clear.hidden=row.values.every(x=>x===null);
    clear.onclick=()=>{
      const game=live[priority];
      for(let i=current-1;i<12;i++)game.inputs[i]=defaultReadings();
      render();
    };
    selection.append(info,clear);
  }
  function explain(r){
    if(r.fixed)return lesson[priority][current-1];
    if(!r.code)return 'Use the values shown on the game board. If a value is missing, check your earlier rate moves and press answers.';
    const field=r.values[3] ?? (r.possible[3].length===1?r.possible[3][0]:null);
    if(current===12)return 'The press answer updates the final numbers immediately. The game also checks a two-month forecast after this answer.';
    if(current===11)return 'One meeting remains. The game still checks the forecast, so follow both parts of this decision.';
    if(field===5)return 'The bank failure reduces demand this month. The Jobless gauge will reflect the shock after the press answer.';
    if(field===3)return 'The spending boom increases demand. Its effect on prices comes later. Use the readings from before this month’s update.';
    if(field===4)return 'The minister’s request signals another month of strong demand. It does not require you to cut.';
    if(field===2)return 'High fuel costs are still affecting the headline rate. The energy effect decays as the year progresses.';
    if(current>=9)return 'The forecast includes earlier rate decisions. Today’s press answer also changes expectations and demand.';
    return 'The recommendation uses your previous choices and the readings that distinguish the matching games.';
  }
  function finalResults(row){
    const area=$('final');
    area.hidden=current!==12 || !row.code;
    area.replaceChildren();
    if(area.hidden)return;
    const values=demo?results[priority].examples[sample].end.flatMap(x=>[x,x]):G.finalRanges(row,fedsimOutcomes[priority]);
    const range=(i,format=pct)=>format(values[i])+(values[i]===values[i+1]?'':'–'+format(values[i+1]));
    const source=demo?'Replay '+number(+sample):number(row.count)+' matching '+(row.count===1?'replay':'replays');
    area.innerHTML='<h3>After the final press answer</h3>'+
      '<p>'+source+' · '+(demo || row.count===1?'Soft landing':'All won')+'</p>'+
      '<table><thead><tr><th>Measure</th><th>Final</th><th>Forecast</th></tr></thead><tbody>'+
      '<tr><td>Inflation</td><td>'+range(0)+'</td><td>'+range(6)+'</td></tr>'+
      '<tr><td>Unemployment</td><td>'+range(2)+'</td><td>'+range(8)+'</td></tr>'+
      '<tr><td>Trust</td><td>'+range(4,String)+'</td><td>—</td></tr></tbody></table>'+
      '<p>'+(demo?'This replay used the readings shown above.':'The results match your earlier choices and the readings selected for this meeting.')+' The game displays percentages to one decimal place.</p>';
  }
  function paint(){
    const row=schedule[current-1],choice=row.code,plan=plans[priority];
    $('round').innerHTML='Meeting '+idx(current)+' <span>/ 12</span>';
    $('phase').textContent=demo?'Example':row.fixed?'Opening moves':'Live readings';
    $('bar').innerHTML=Array.from({length:12},(_,i)=>'<span class="'+(i+1===current?'now':i+1<current?'done':'')+'"></span>').join('');
    $('bar').setAttribute('aria-label','Meeting '+current+' of 12');
    const opening=plan.open.length/2;
    enter(row);
    const newsTip=$('gauge-3')?' Watch for news as the meeting starts. Choose “No banner” only for a quiet meeting.':' Check any readings that the guide fills in.';
    $('message').textContent=demo?'Recorded inputs for replay '+number(+sample)+'. Your own meeting log stays separate.':
      row.fixed?'Follow both steps. The first '+opening+' meetings use the same moves in every replay of this plan. Read the gauges from meeting '+(opening+1)+'.':
      'Use the gauges before the rate move.'+newsTip;
    const area=$('guidance');
    area.classList.toggle('empty',!choice);
    if(choice){
      const move=G.moves[choice[0]][2],say=G.say[choice[1]][1];
      area.innerHTML='<div class="main-choice"><div><div class="eyebrow">1 &nbsp; Rate decision</div><div class="move">'+move+'</div></div>'+
        '<div class="ratebox">'+pct(row.rate)+'<span aria-hidden="true">→</span><strong>'+pct(row.after)+'</strong></div></div>'+
        '<div class="pressbox"><div class="eyebrow">2 &nbsp; Press answer</div><div class="quote">“'+say+'”</div></div>';
    } else {
      area.innerHTML=row.count?'<h3>Which move fits this meeting?</h3><p>Enter the remaining readings above. The rate move and press answer appear together when the matching cases agree.</p>':
        '<h3>No matching replay</h3><p>Clear the readings and check the meeting log against the game.</p>';
    }
    $('explanation').textContent=explain(row);
    finalResults(row);
    $('back').disabled=current===1;
    $('next').disabled=!choice;
    $('next').textContent=current===12?'Review criteria':demo?'Next example step →':'Next meeting →';
  }
  function render(){
    for(const name of Object.keys(labels)){
      const el=$('tab-'+name);
      el.classList.toggle('active',priority===name);el.setAttribute('aria-pressed',String(priority===name));
    }
    $('replay').hidden=!demo;$('reset').hidden=demo;
    $('live').setAttribute('aria-pressed',String(!demo));$('example').setAttribute('aria-pressed',String(demo));
    scan();paint();log();persist();
  }
  function report(){
    const a=results.prices,b=results.jobs;
    const row=(title,f)=>'<tr><td>'+title+'</td><td>'+f(a)+'</td><td>'+f(b)+'</td></tr>';
    const range=key=>s=>s.ranges[key].map(v=>pct(v)).join('–');
    $('evidence').innerHTML='<p>Each mean uses one reading per replay, after the final press answer. The game stores two decimal places and shows one on screen.</p>'+
      '<table><thead><tr><th>Standard replays</th><th>Inflation first</th><th>Jobs first</th></tr></thead><tbody>'+
      row('Soft landings',s=>number(s.won)+' / '+number(s.n))+
      row('Mean final inflation',s=>pct(s.p,4))+row('Mean final unemployment',s=>pct(s.u,4))+
      row('Final inflation range',range('prices'))+row('Final unemployment range',range('jobs'))+
      row('Forecast inflation',range('forecastPrices'))+row('Forecast unemployment',range('forecastJobs'))+
      row('Lowest final trust',s=>s.ranges.trust[0])+
      row('Broken promises',s=>s.broken)+'</tbody></table>'+
      '<h3>How to win</h3><p>Keep inflation and unemployment below 8.5% and trust above zero throughout the game. Final and forecast inflation must both be 1–3%. Final and forecast unemployment must both be at most 5.9%. Trust must finish at 35 or higher. The game checks the forecast before rounding.</p>'+
      '<h3>How the plans compare</h3><p>Each plan minimizes its first measure among the winning candidates tested. The lower second measure breaks an exact tie. The forecast affects the win check only.</p>'+
      '<p>Both plans used the same 100,000 standard replays for selection and verification. Some combinations of readings occurred only once. These results apply to those games when you follow the plan from meeting 1. A different version or difficulty can behave differently.</p>'+
      '<p><a href="replays.csv.gz" download>Replay results · compressed CSV</a> &nbsp; · &nbsp; <a href="README.md">Method and checks</a></p>';
    $('report').showModal();
  }
  load();renderPriorities();
  for(const id of Object.keys(results.prices.examples)){
    const ex=results.prices.examples[id];
    const timings=ex.timing.split('/');
    $('replay').add(new Option('Replay '+number(+id)+' · Boom '+timings[1]+', credit shock '+timings[2],id));
  }
  $('replay').value=sample;
  $('replay').onchange=()=>{sample=$('replay').value;render();};
  $('live').onclick=()=>{demo=false;render();};
  $('example').onclick=()=>{demo=true;render();};
  $('back').onclick=()=>go(current-1);
  $('next').onclick=()=>{if(current===12)report();else go(current+1);};
  $('reset').onclick=()=>{
    $('clearMsg').textContent='This clears your '+labels[priority].toLowerCase()+' log. The other plan stays saved.';
    $('clear').returnValue='keep';$('clear').showModal();
  };
  $('clear').onclose=()=>{if($('clear').returnValue==='clear'){live[priority]=fresh();render();}};
  $('reportBtn').onclick=report;
  $('closeReport').onclick=()=>$('report').close();
  $('openGame').onclick=()=>FedPlayer.launch(priority,demo?Number(sample):1+Math.floor(Math.random()*100000));
  render();
  const start=new URLSearchParams(location.hash.slice(1));
  if(start.has('autoplay') && (location.hostname==='127.0.0.1'||location.hostname==='localhost')){
    history.replaceState(null,'',location.pathname+location.search);
    FedPlayer.launch(start.get('autoplay'),Number(start.get('replay')));
  }
})();
