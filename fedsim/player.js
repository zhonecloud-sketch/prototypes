/* FedSim · zhone. Connect only to the versioned local game supplied by serve.py. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const G=window.FedGuide;
  const plans={prices:'Inflation first', jobs:'Unemployment first'};
  const other=key=>key==='prices'?'jobs':'prices';
  const pct=n=>n.toFixed(2)+'%';
  const fmt=n=>n.toLocaleString('en-US');
  const valid=n=>Number.isInteger(n) && n>=1 && n<=100000;
  const known='3cb4e961956b6ccbd274ecebac1c83268503bad0f2515f52761c6f559b5e6ce5';
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  const panel=$('player');
  let generation=0,frame=null,timer=null,loading=null,api=null,run=null;
  let id=1,plan='prices',active=false,lastResult=null;
  // Keep the entire official board visible in a narrow browser pane.
  function fitBoard(){
    if(!frame)return;
    const w=$('gameView').clientWidth,h=$('gameView').clientHeight;
    if(w<1||h<1)return;
    const phone=w/h<0.8;
    const scale=Math.min(1,w/(phone?430:1080),h/(phone?760:720));
    frame.style.width=(w/scale)+'px';
    frame.style.height=(h/scale)+'px';
    frame.style.transform='scale('+scale+')';
  }
  new ResizeObserver(fitBoard).observe($('gameView'));
  function stop(){
    clearTimeout(timer);
    active=false;
  }
  function unload(){
    generation++;
    stop();
    clearTimeout(loading);
    api=null;run=null;
    if(frame)frame.remove();
    frame=null;
  }
  function notice(title,description,retry=false,help=false){
    $('playNotice').hidden=false;
    $('noticeTitle').textContent=title;
    $('noticeText').textContent=description;
    $('recover').hidden=!retry;
    $('launchHelp').hidden=!help;
    $('playState').textContent=retry?'Stopped':'Loading';
    $('transport').hidden=true;
    $('playbody').hidden=true;
  }
  function fail(text,help=false){
    unload();
    notice(help?'Start the local game':'Autoplay stopped',text,true,help);
  }
  async function server(){
    const candidates=new Set();
    if(local && location.protocol==='http:')candidates.add(location.origin);
    if(local || location.protocol==='file:'){
      for(const port of [8735,8736])candidates.add('http://127.0.0.1:'+port);
    }
    for(const origin of candidates){
      const cancel=new AbortController();
      const limit=setTimeout(()=>cancel.abort(),1800);
      try{
        const res=await fetch(origin+'/fedsim/runtime.json',{cache:'no-store',signal:cancel.signal,credentials:'omit',redirect:'error'});
        if(!res.ok)continue;
        const info=await res.json();
        if(info.app==='FedSim' && info.sha256===known)return origin;
      }catch{}finally{clearTimeout(limit);}
    }
    return null;
  }
  async function launch(which,replay){
    if(!Object.hasOwn(plans,which) || !valid(replay))return;
    unload();
    plan=which;id=replay;lastResult=null;
    if(!panel.open)panel.showModal();
    notice('Opening the game…','Connecting to the local edition of Twelve Months at the Bank.');
    const request=generation,origin=await server();
    if(request!==generation || !panel.open)return;
    if(!origin){
      fail('Autoplay needs the FedSim launcher. You can still use the guide and play manually on AGX.',true);
      return;
    }
    if(origin!==location.origin){
      // A static preview or a file opened from Finder can move to the loopback launcher.
      location.assign(origin+'/fedsim/#autoplay='+plan+'&replay='+id);
      return;
    }
    frame=document.createElement('iframe');
    frame.title='Twelve Months at the Bank · official offline game';
    frame.tabIndex=-1;
    frame.inert=true;
    frame.src='official/game/index.html?lang=en&seed='+id;
    $('gameView').replaceChildren(frame);
    fitBoard();
    const start=performance.now();
    function ready(){
      if(request!==generation || !panel.open)return;
      try{
        const game=frame.contentWindow;
        if(game?.__GA_READY__ && game.__GA__?.version===1){
          api=game.__GA__;
          // The game's own replay button resets to the next scenario before this listener runs.
          frame.contentDocument.getElementById('again')?.addEventListener('click',()=>{
            if(request===generation && run?.end)begin(plan,id%100000+1,false);
          });
          begin(plan,id,false);
          return;
        }
        if(performance.now()-start>20000)throw Error('The local game did not finish loading. Check that the launcher is running.');
        loading=setTimeout(ready,60);
      }catch(err){fail(err.message);}
    }
    ready();
  }
  function begin(which,replay,reset=true){
    if(!api || !valid(replay) || !Object.hasOwn(plans,which))return;
    stop();
    try{
      if(replay!==id)lastResult=null;
      frame.inert=true;
      if(reset)api.reset(replay);
      id=replay;plan=which;
      run=new FedSession(api,fedsimPlans[plan]);
      $('replayId').value=id;
      $('playNotice').hidden=true;
      $('playbody').hidden=false;
      $('playrail').scrollTop=0;
      panel.scrollTop=0;
      fitBoard();
      active=true;
      render();
      schedule();
    }catch(err){fail(err.message);}
  }
  function schedule(){
    clearTimeout(timer);
    if(active && run && !run.end){
      const delay=run.next.stage==='decide'?1100:900;
      timer=setTimeout(advance,delay/Number($('speed').value));
    }
  }
  function advance(){
    if(!panel.open || !run || run.end)return;
    try{
      run.step();
      if(run.end){
        stop();
        if(run.end.status==='won')lastResult={...lastResult,[plan]:run.end};
      }
      render();
      schedule();
    }catch(err){fail(err.message);}
  }
  function results(){
    const x=run.end;
    const forecast=x.forecast;
    const prior=lastResult?.[other(plan)];
    const row=(label,a,b)=>'<tr><th scope="row">'+label+'</th><td>'+a+'</td><td>'+b+'</td></tr>';
    const verdict=x.status==='won'?'Soft landing':'Game lost';
    const compare=prior?'<section class="compared"><strong>'+plans[other(plan)]+' · same replay</strong>'+
      '<p>'+pct(prior.prices)+' inflation · '+pct(prior.jobs)+' unemployment</p></section>':'';
    return '<div class="finish"><h4>'+verdict+'</h4><p>After meeting '+run.history.length+' · '+x.broken+' broken promises</p></div>'+
      '<table aria-label="Actual game results"><thead><tr><th>Measure</th><th>Final</th><th>Forecast</th></tr></thead><tbody>'+
      row('Inflation',pct(x.prices),forecast?pct(forecast[0]):'—')+
      row('Jobless',pct(x.jobs),forecast?pct(forecast[1]):'—')+
      row('Trust',x.trust,'—')+'</tbody></table>'+compare;
  }
  function live(){
    const next=run.next,[p,u,t,e]=next.values;
    const press=next.stage==='press';
    const item=(label,txt,on)=>'<div class="playChoice'+(on?' now':'')+'"><div class="overline">'+label+'</div><strong>'+txt+'</strong></div>';
    const gauge=(name,value)=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>';
    return '<p class="event">'+(next.month===1?'The economy runs hot':G.news[e])+'</p>'+
      '<dl class="readings">'+gauge('Prices',(p/10).toFixed(1)+'%')+gauge('Jobless',(u/10).toFixed(1)+'%')+gauge('Trust',t)+'</dl>'+
      item(press?'1 · Rate set':'1 · Rate decision',G.moves[next.code[0]][2]+(next.rate===next.after?' at ':' to ')+pct(next.after),!press)+
      item('2 · Press answer','“'+G.say[next.code[1]][1]+'”',press)+
      '<p class="actionCount">'+(run.path.length+Number(press))+' of 24 actions complete · Pre-move gauges</p>';
  }
  function render(){
    const done=!!run.end;
    const month=done?run.history.length:run.next.month;
    frame.inert=!done;
    panel.classList.toggle('finished',done);
    $('playState').textContent=done?'Finished':active?'Autoplay':'Paused';
    $('playNumber').textContent='Replay '+fmt(id)+' · Meeting '+month+' of 12';
    $('playPlan').textContent=plans[plan];
    $('playProgress').innerHTML=Array.from({length:12},(_,i)=>'<span class="'+(i<run.history.length?'done':i===month-1?'now':'')+'"></span>').join('');
    $('playData').innerHTML=done?results():live();
    $('transport').hidden=done;
    $('pause').textContent=active?'Pause':'Resume';
    $('step').disabled=active || done;
    $('compare').hidden=!done;
    $('compare').textContent='Try '+plans[other(plan)].toLowerCase();
    $('nextGame').hidden=!done;
    $('playActions').hidden=!done;
    $('pickGame').hidden=active;
    $('showResults').hidden=!done;
    if(done)$('playrail').scrollTop=0;
  }
  $('pause').onclick=()=>{
    if(!run || run.end)return;
    if(active)stop();else{active=true;schedule();}
    render();
  };
  $('step').onclick=()=>{if(!active)advance();};
  $('speed').onchange=schedule;
  $('retry').onclick=()=>launch(plan,id);
  $('pickGame').onsubmit=e=>{
    e.preventDefault();
    if(!active)begin(plan,$('replayId').valueAsNumber);
  };
  $('nextGame').onclick=()=>begin(plan,id%100000+1);
  $('showResults').onclick=()=>{$('playrail').scrollIntoView({block:'start'});};
  $('compare').onclick=()=>begin(other(plan),id);
  $('closePlayer').onclick=()=>panel.close();
  panel.addEventListener('close',unload);
  window.addEventListener('pagehide',()=>{if(panel.open){panel.close();unload();}});
  window.FedPlayer={launch};
})();
