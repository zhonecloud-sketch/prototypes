(() => {
'use strict';
const $=id=>document.getElementById(id), E=HanEngine,V=HanVoyages,A=HanSound,W=HanWorld;
const panel=$('panel'),body=$('content'),foot=$('foot'),storeKey='han.208.3.';
const icons={
  menu:'M3 6h18M3 12h18M3 18h18',
  close:'M5 5l14 14M19 5L5 19',back:'M15 5l-7 7 7 7',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',
  home:'M12 2v4m0 12v4M2 12h4m12 0h4 M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  layer:'M2 7l10-5 10 5-10 5z M2.5 12l9.5 5 9.5-5M2.5 17l9.5 5 9.5-5',
  audio:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  silent:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  play:'M7 4l13 8-13 8z',pause:'M6 5h3v14H6zM15 5h3v14h-3z',down:'M5 9l7 7 7-7',
  check:'M4 12l5 5L20 6'
};
function icon(k){return '<svg viewBox="0 0 24 24" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'}
for(const k of ['menu','close','back','plus','minus','home','layer'])$(k).innerHTML=icon(k);
const escapeText=v=>String(v).replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
const num=v=>Math.round(v).toLocaleString('en-US');
const compact=v=>v>=1000000?(v/1e6).toFixed(2)+'m':v>=10000?(v/1000).toFixed(1)+'k':num(v);
const cap=v=>v[0].toUpperCase()+v.slice(1);
const art=i=>'<i class="art a'+i+'"></i>';
const btn=(a,t,id='',cl='',disabled=false)=>'<button data-do="'+a+'" data-id="'+id+'" class="'+cl+'" '+(disabled?'disabled':'')+'>'+t+'</button>';
const note=t=>'<p class="sub">'+t+'</p>';
const section=t=>'<h2>'+t+'</h2>';
const stats=pairs=>'<div class="stats">'+pairs.map(([k,v])=>'<span><small>'+k+'</small><b>'+v+'</b></span>').join('')+'</div>';
const row=(a,i,title,sub='',left='',right='')=>btn(a,left+'<span><strong>'+title+'</strong><small>'+sub+'</small></span><em>'+right+'</em>',i,'row');
const badge=f=>'<b class="badge" style="--fc:'+f.color+'">'+f.sigil+'</b>';
const avatar=f=>!f?art(7):f.ruler!==W.factions[f.id].ruler?badge(f):
  '<span class="portrait" style="background-position:'+(f.id%3)*50+'% '+Math.floor(f.id/3)*50+'%;--fc:'+f.color+'"><i>'+f.sigil+'</i></span>';
const intro=(f,extra)=>'<div class="intro">'+avatar(f)+'<div><h3>'+f.ruler+'</h3><small>'+extra+'</small></div></div>';
const group=(a,values,sel)=>'<div class="opts">'+Object.entries(values).map(([key,value])=>btn(a,value,key,String(sel)===key?'active':'')).join('')+'</div>';
const kind={attack:'Offensive',supply:'Supply train',reinforce:'Reinforcement',settle:'Settlement',retreat:'Withdrawal'};
const policies={
  policy:['Domestic policy',{balanced:'Balanced',prosperity:'Prosperity',fortify:'Fortify',mobilize:'Mobilize'},{
    balanced:'Share revenue between public works, training and recruitment.',
    prosperity:'Grow tax income, grain reserves and public loyalty. Recruit fewer soldiers.',
    fortify:'Spend more on walls and drills. A poor district still has to pay its garrison.',
    mobilize:'Raise larger armies more quickly. The extra levies consume grain and slow the recovery of loyalty.'}],
  posture:['Military posture',{hold:'Hold',balanced:'Cautious',expand:'Expand'},{
    hold:'Guard the frontier. A specific order for war still takes priority.',
    balanced:'Commit troops when the officers see a favourable opening.',
    expand:'Take greater risks on campaign. Long marches leave fewer men to defend home.'}],
  diplomacy:['Foreign policy',{trade:'Trade',alliance:'Alliance',isolate:'Isolation'},{
    trade:'Use safe passage and trade agreements to increase revenue.',
    alliance:'Seek mutual defence and send relief to allies under pressure.',
    isolate:'Avoid new agreements and keep resources at home. Expeditions are suspended before departure.'}],
  research:['Development',{agriculture:'Farming',roads:'Roads',arms:'Arms'},{
    agriculture:'Each level increases grain output by 12%.',roads:'Each level cuts travel time by 10%.',arms:'Each level raises fighting strength by 8%.'}]
};
function load(slot){
  try{
    const data=JSON.parse(localStorage.getItem(storeKey+slot));
    if(data?.s?.cities?.length===W.cities.length&&data.s.factions.length===W.factions.length&&data.s.year===208&&data.s.cities.every((c,i)=>c.name===W.cities[i].name))return data;
  }catch{}
  return null;
}
const speeds=[1,3,8,20];
const restored=load('auto');
let s=restored?.s||E.create(W,0,0,208), speed=restored?.speed||1, running=false, started=!!restored, gameLast=0, uiLast=0,saveLast=0;
let priorAwake='';
let page='',param='',stack=[],selection=s.player, filter='all',side='all',tab='cities',storeOK=true, lastNews='',hudRuler='',toastTimer;
const map=new HanMap(()=>s,action);
const me=()=>s.factions[s.player];
const lead=()=>me()||s.factions.reduce((a,b)=>b.cities>a.cities?b:a);
const month=['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const date=(day=s.day,state=s)=>{const d=E.date(state,day);return d.day+' '+month[d.month]+' '+d.year};
function save(slot='auto'){
  try{localStorage.setItem(storeKey+slot,JSON.stringify({s,speed}));storeOK=true;return true}
  catch{storeOK=false;return false}
}
function toast(t){
  let el=$('toast');clearTimeout(toastTimer);el.textContent=t;el.hidden=false;
  toastTimer=setTimeout(()=>el.hidden=true,3000)
}
function reportText(){
  if(lastNews)return lastNews;
  if(s.result)return s.events[0]?.text||'Campaign ended';
  if(!started)return 'Set your strategy, then press play to begin.';
  if(!running&&!s.result)return 'Campaign paused · Press play to resume.';
  return s.events.find(e=>s.player<0||[e.owner,e.other].includes(s.player))?.text||s.events[0]?.text||'The council awaits news.';
}
function hud(force=false){
  const f=lead(),d=E.date(s);
  const key=f.ruler+f.cities+s.player;
  if(force||key!==hudRuler){
    $('ruler').innerHTML=avatar(me())+'<div><strong>'+(me()?f.ruler:'Observer')+'</strong><small>'+(me()?f.cities+(f.cities===1?' city':' cities'):'All realms')+icon('down')+'</small></div>';hudRuler=key
  }
  const totals=me()||s.factions.reduce((a,b)=>({troops:a.troops+b.troops,gold:a.gold+b.gold,food:a.food+b.food}));
  $('totals').innerHTML=[['Troops',totals.troops,6],['Gold',totals.gold,4],['Grain',totals.food,5]].map(([k,v,i])=>'<span title="'+k+' · '+num(v)+'">'+art(i)+'<small>'+k+'</small>'+compact(v)+'</span>').join('');
  $('date').innerHTML='<strong>'+date()+'</strong><small>'+d.season+' · '+(s.result?'Ended':running?'Live':'Paused')+'</small>';
  $('news').textContent=reportText();
  if(force){
    $('speed').textContent=speed+'×';$('audio').innerHTML=icon(A.get().muted?'silent':'audio');
    $('run').innerHTML=icon(running?'pause':'play');$('run').classList.toggle('playing',running);
    $('run').title=s.result?'View outcome':running?'Pause':'Play';$('run').setAttribute('aria-label',$('run').title)
  }
}
function play(on){
  const first=!started;
  running=on&&!s.result;HanAwake.set(running);A.pause(!running);gameLast=performance.now();lastNews='';
  if(running){started=true;if(first){A.play('start');A.say('start')}else A.play('select')}
  else if(started)save();
  hud(true);
}
function focusEvent(u){
  return s.player<0||[u.owner,u.other].includes(s.player);
}
function updates(prev){
  let fresh=[];
  for(const e of s.events){if(e.id===prev)break;if(focusEvent(e))fresh.push(e)}
  const e=fresh.find(e=>['capture','defeat','battle','crisis','treaty','mandate'].includes(e.type))||fresh[0];
  if(!e)return;
  lastNews=e.text;
  const own=e.owner===s.player, watching=s.player<0;
  const cue=({capture:own||watching?'gain':'loss',defeat:own?'loss':'gain',battle:'battle',crisis:'danger',treaty:'treaty',march:own||watching?'march':'danger',development:'seal',harvest:'wind',council:'open'})[e.type];
  if(!cue)return;
  const report={
    defeat:e.text.includes('withdraws')?(own?'retreat':'defended'):'council',
    crisis:'crisis',development:'development',council:'council',
    treaty:/are at war/.test(e.text)?'conflict':/cease hostilities/.test(e.text)?'peace':
      /form a defensive alliance|agree to safe passage/.test(e.text)?'treaty':'council'
  }[e.type]||cue;
  A.play(cue);
  if(cue!=='wind')A.say(watching?'council':report,['battle','loss','danger','retreat','march','defended'].includes(report)?'marshal':'advisor')
}
function tick(now){
  const delta=Math.max(0,Math.min(.5,(now-gameLast)/1000));gameLast=now;
  if(running&&!document.hidden){
    const prev=s.events[0]?.id;
    E.step(s,delta*2*speed);
    const message=V.step(s);
    if(message){lastNews=message;A.play('quest');A.say(s.voyages.active?'council':'quest')}else if(prev!==s.events[0]?.id)updates(prev);
    if(s.result){
      play(false);map.refresh();close();open('end');let win=s.result.winner===s.player||s.player===-1;A.play(win?'victory':'defeat');A.say(s.player<0?'outcome':win?'victory':'defeat','advisor',true)
    }
    if(now-uiLast>235){
      hud();A.war(s.forces.some(u=>u.phase==='battle'&&(s.player<0||s.player===u.owner||s.player===u.enemy)));
      if(panel.open&&['realm','city','armies','force','relations','rival','world','voyage'].includes(page)&&!body.contains(document.activeElement)&&now-uiLast<800&&Math.floor(uiLast/1500)!==Math.floor(now/1500))render(true);
      uiLast=now;
    }
    if(now-saveLast>7000){save();saveLast=now}
  }
  if(!document.hidden)map.paint(running?now:gameLast);
  requestAnimationFrame(tick)
}
function open(name,id='',replace=false){
  if(panel.open&&!replace)stack.push([page,param,body.scrollTop]);
  if(!panel.open){stack=[];panel.showModal()}
  page=name;param=id;render();$('close').focus({preventScroll:true})
}
function close(){
  if(panel.open)panel.close();
  stack=[];page='';map.refresh();hud(true)
}
function back(){
  if(!stack.length)return close();
  const [p,a,y]=stack.pop();page=p;param=a;render();body.scrollTop=y
}
function realmList(f){
  const rows=s.cities.filter(c=>!f||c.owner===f.id);
  if(tab==='officers')return note('Command shapes field strength. Governance improves the district’s income and grain output.')+
    (f?[f]:s.factions).filter(a=>a.cities).map(a=>section(a.ruler+' · '+a.officers.length)+[...a.officers].sort((a,b)=>b.command-a.command).map(o=>{
      let u=s.forces.find(v=>v.id===o.force);
      return row(u?'force':'city',u?u.id:o.city,o.name,u?'On the road to '+s.cities[u.to].name:s.cities[o.city]?.name||'At court',badge(a),'Command '+o.command+'<br>Gov. '+o.governance)
    }).join('')).join('');
  return rows.sort((a,b)=>a.name.localeCompare(b.name)).map(c=>row('city',c.id,c.name+(s.factions[c.owner].capital===c.id?' · HQ':''),c.governor+' · '+num(c.troops)+' troops',badge(s.factions[c.owner]),num(c.loyalty)+'% loyal')).join('')
}
function position(f){
  return stats([['Districts',f.cities+' / '+s.cities.length],['Officers',f.officers.length],['Population',compact(f.population)],['Troops',num(f.troops)],['Gold',num(f.gold)],['Grain',num(f.food)],['Command',num(f.command)],['Governance',num(f.governance)]])
}
function status(f,g){
  if(!g||g.id===f.id)return f.name;
  if(!f.cities)return 'Fallen';
  return f.wars.includes(g.id)?'At war':f.allies.includes(g.id)?'Allied':f.pacts.includes(g.id)?'Safe passage':'Neutral'
}
function strategic(f){
  const names=['policy','posture','diplomacy','research'];
  return names.map(k=>{
    const [title,options,text]=policies[k],v=f[k];
    let p=section(title)+group(k,options,v)+note(text[v]);
    if(k==='posture')p+='<label>Priority rival<select id="target"><option value="-1">Let the council decide</option>'+s.factions.filter(a=>a.id!==f.id&&a.cities).map(a=>'<option value="'+a.id+'" '+(a.id===f.target?'selected':'')+'>'+a.ruler+' · '+status(a,f)+'</option>').join('')+'</select></label>';
    if(k==='research')p+=Object.keys(options).map(t=>'<small>'+options[t]+' · Level '+f.levels[t]+' / 3</small><meter min="0" max="300" value="'+(f.levels[t]*100+f.progress[t])+'"></meter>').join('');
    return p
  }).join('')
}
function cityStats(c){
  const f=s.factions[c.owner],base=W.cities[c.id];
  const links=c.near.map(i=>s.cities[i]);
  return intro(f,f.name+' · '+cap(c.terrain))+
    note('Spring 208 · '+c.note)+stats([['Governor',c.governor],['Population',num(c.population)],['Garrison',num(c.troops)],['Training',num(c.training)+'%'],['Grain',num(c.food)],['Gold',num(c.gold)],['Loyalty',num(c.loyalty)+'%'],['Walls',num(c.fort)+'%'],['Crop yield',c.yield.toFixed(2)+'×'],['Trade',c.commerce.toFixed(2)+'×']])+
    note(c.troops?Math.floor(c.food*200/c.troops)+' days of grain at the current garrison size, before new harvests.':'No standing garrison.')+
    section('Officers here')+(f.officers.filter(o=>o.city===c.id&&o.force===null).map(o=>'<div class="row"><span>'+o.name+'</span><em>Command '+o.command+' · Gov. '+o.governance+'</em></div>').join('')||note('Local officials hold the district. A field commander must arrive before it can launch an offensive.'))+
    section('Opening estimate')+note('Regional weight of '+num(base.registerWeight)+' people × '+base.reach+'% administrative reach ≈ '+num(base.population)+' people available for taxes and recruitment. The council accounts for disruption and displacement.')+
    note('Approximate seat · '+c.lat.toFixed(2)+'° N, '+c.lon.toFixed(2)+'° E')+
    section('Connecting routes')+links.map(d=>row('city',d.id,d.name,s.factions[d.owner].ruler,badge(s.factions[d.owner]),compact(d.troops)+' troops')).join('')
}
function forceRow(u){
  const a=s.cities[u.from],b=s.cities[u.to],battle=u.phase==='battle';
  return row('force',u.id,battle?'Siege of '+b.name:a.name+' to '+b.name,u.leader+' · '+(u.kind==='reinforce'&&!u.troops?'Officer transfer':kind[u.kind]),badge(s.factions[u.owner]),u.troops?num(u.troops)+' troops':u.kind==='supply'?[u.food?num(u.food)+' grain':'',u.gold?num(u.gold)+' gold':''].filter(Boolean).join('<br>'):'')
}
function soundPanel(){
  const p=A.get(),voices=A.voices();
  return btn('mute',p.muted?'Unmute all audio':'Mute all audio','','wide')+
    ['music','sfx','voice'].map((k,i)=>'<label>'+['Background music','Sound effects','Spoken reports'][i]+' · <output id="level-'+k+'">'+num(p[k]*100)+'%</output><input type="range" data-vol="'+k+'" min="0" max="100" step="1" value="'+Math.round(p[k]*100)+'"></label>').join('')+
    section('Court voices')+note(A.available().voice?'Select a Mandarin voice for Chinese announcements. Available voices depend on this device.':'Speech is unavailable on this device. Read the Chronicle for reports.')+
    ['advisor','marshal'].map(role=>'<label>'+cap(role)+'<select data-role="'+role+'"><option value="">Automatic · English</option>'+voices.map(v=>'<option value="'+escapeText(v.id)+'" '+(p[role]===v.id?'selected':'')+'>'+escapeText(v.name)+' · '+escapeText(v.lang)+'</option>').join('')+'</select></label>'+btn('sample','Hear '+role,role,'wide',!A.available().voice||p.muted||!p.voice)).join('')
}

function render(keep=false){
  const old=keep?body.scrollTop:0, f=me(), id=Number(param);
  let title='',html='',buttons='';
  const done=btn('close','Return to map','','primary');
  const missionList=()=>V.list(s).map(m=>row('voyage',m.id,m.region,m.name,'<b class="badge">旅</b>',m.status==='active'?m.remaining+' days':cap(m.status))).join('');
  switch(page){
    case 'menu':
      title='Council of the Han';
      html='<div class="orn">ATTK III</div>'+note('Before Red Cliffs · '+date()+' CE')+
        btn('new','New campaign','','wide primary')+
        btn('slots','Save or load','','wide')+btn('audio','Music, voices and sound','','wide')+btn('guide','How to play','','wide')+btn('history','History and sources','','wide')+
        note(priorAwake?'Screen during play · '+priorAwake:'Screen · '+HanAwake.status())+note(storeOK?'Progress saves on this device.':'Storage unavailable. Progress lasts until this page closes.');
      buttons=done;break;
    case 'new':{
      title='Choose your ruler';
      const g=W.factions[selection],owned=W.scenarios[0].owners;
      html='<div class="orn">Spring 208 · Before Red Cliffs</div>'+
        (g?intro({...g,id:selection},g.name+' · '+owned.filter(n=>n===selection).length+' cities · '+g.officers.length+' officers')+note(g.note):'<p>Watch the nine courts govern and fight for the mandate. All decisions are automatic.</p>')+
        '<div class="grid">'+W.factions.map((a,i)=>btn('choose',avatar({...a,id:i})+'<span>'+a.ruler+'<small>'+W.cities[W.scenarios[0].capitals[i]].name+'</small></span>',i,i===selection?'active':'')).join('')+'</div>'+
        btn('choose','Observe all powers',-1,'wide '+(selection<0?'active':''))+
        note(started?'Starting replaces autosave. The current campaign will remain in Previous campaign.':'Choose a ruler to change your opening position. Officers handle daily affairs.');
      buttons=btn('launch',selection<0?'Start observing':'Lead '+g.ruler+'’s court','','primary');break
    }
    case 'slots':{
      title='Campaign saves';html=note('These saves stay in this browser. Loading a campaign pauses the clock.');
      for(const slot of ['previous',1,2,3]){
        const q=load(slot)?.s;
        const t=slot==='previous'?'Previous campaign':'Save '+slot;
        if(slot==='previous'&&!q)continue;
        html+=section(t)+note(q?(q.factions[q.player]?.ruler||'Observer')+' · '+date(q.day,q)+' CE · '+Math.floor(q.day)+' days':'Empty');
        html+='<div class="opts">'+(slot!=='previous'?btn(q?'replace':'save',q?'Replace':'Save here',slot):'')+(q?btn('load','Load',slot):'')+'</div>'
      }
      if(!storeOK)html+=note('This browser did not allow local storage.');
      buttons=done;break
    }
    case 'replace':
      title='Replace save '+id+'?';html=note('The campaign stored in this slot will be replaced.');buttons=btn('back','Cancel')+btn('save','Replace',id,'primary');break;
    case 'guide':
      title='How to play';
      html=section('Set a direction')+'<p>Tap the portrait to choose a ruler. Press play to run the campaign. In Strategy, decide where your council spends, how it fights and whom it approaches.</p>'+
        note('The clock keeps moving while you read reports. Press pause first to deliberate. Each second represents two days at normal speed. Tap the speed to cycle through 1×, 3×, 8× and 20×.')+
        section('Follow the campaign')+'<p>Drag the map and pinch to zoom. Select a city to inspect its garrison or a marching force to follow its campaign. Small diamonds expand as you zoom in.</p>'+
        note('Use the map layers to compare grain and troops. The crosshair returns to your headquarters. Open Expeditions to visit the full map and the five optional routes.')+
        section('Secure the mandate')+'<p>Hold '+Math.ceil(s.cities.length*2/3)+' of '+s.cities.length+' districts for 90 consecutive days or unify the map outright. After the mandate you can continue to unification. If your court falls, you can observe the remaining powers.</p>'+
        note('Food and gold are stored locally. A large treasury cannot rescue an isolated army until a convoy arrives. Officers split between leading troops and governing cities. A skilled officer in the field cannot also run a district.');
      buttons=btn('history','Historical notes')+done;break;
    case 'history':
      title='The spring of 208';
      html=W.method.map(t=>'<p>'+t+'</p>').join('')+
        section('Reading the map')+note('The court at Xu and Cao Cao’s headquarters at Ye serve different purposes. Liu Bei’s banner marks his command under Liu Biao. Ma Teng and Han Sui share a western coalition in this model.')+
        note('The relief is painted and the shoreline simplified. The map projects approximate site coordinates. Some frontier markers represent archaeological sites or seasonal ranges. The missions are fictional.')+
        section('Records and estimates')+note('A 360-day year keeps seasons consistent. The opening troops include reserves and local garrisons. Gold and grain are simulation units. Treat the ratings as estimates of relative capacity.')+
        '<p><a href="https://zh.wikisource.org/wiki/後漢書/卷113" target="_blank" rel="noopener">Hou Hanshu · Administrative geography</a></p><p><a href="https://zh.wikisource.org/wiki/三國志/卷54" target="_blank" rel="noopener">Sanguozhi · Zhou Yu and the river campaign</a></p><p><a href="https://hdl.handle.net/1885/148674" target="_blank" rel="noopener">Rafe de Crespigny · Generals of the South</a></p>'+note('Each expedition lists its own geographic and archaeological sources.');
      buttons=done;break;
    case 'audio':title='Sound and voices';html=soundPanel();buttons=done;break;
    case 'realm':{
      title=f?f.name:'All realms';
      html=(f?intro(f,'Headquarters · '+(s.cities[f.capital]?.name||'Lost'))+position(f)+
        note(s.mandate!=null?'Unification · Control all '+s.cities.length+' districts.':'Mandate · Hold '+s.required+' districts for 90 days. Current streak '+Math.floor(f.holdDays)+' days.'):'')+
        group('tab',{cities:'Districts',officers:'Officers',all:'All cities'},tab)+realmList(tab==='all'?null:f);
      buttons=btn('relations','Compare powers')+done;break
    }
    case 'city':{
      const c=s.cities[id];title=c.name;
      html=cityStats(c);
      buttons=btn('locate','Centre map',id)+btn(c.owner===s.player?'strategy':'rival',c.owner===s.player?'Strategy':s.factions[c.owner].ruler,c.owner,'primary');break
    }
    case 'relations':
      title='Diplomacy';
      html=note('Select a ruler to inspect their strength and set relations.')+
        [...s.factions].sort((a,b)=>b.cities-a.cities||b.troops-a.troops).map(g=>row(g===f?'realm':'rival',g.id,g.ruler,g.cities+' cities · '+num(g.troops)+' troops',avatar(g),g.cities?(g===f?'Your court':status(g,f)):'Fallen')).join('');
      buttons=done;break;
    case 'rival':{
      const g=s.factions[id];title=g.name;
      html=intro(g,g.cities?status(g,f)+(f?' · Relations '+Math.round(f.relations[id]):''):'Fallen')+
        note('Opening position · '+g.note)+position(g);
      if(f&&g!==f&&g.cities&&!s.result){
        html+=section('Standing instructions')+group('stance',{auto:'Discretion',peace:'Seek peace',war:'Go to war'},f.stances[id])+
          note('Seek peace stops new attacks and sends envoys. War breaks agreements immediately. Commanders attack when supplied, even under Hold.')+
          btn('focus',f.target===id?'Clear priority':'Make priority rival',id,'wide')
      }
      html+=section('Territory')+s.cities.filter(c=>c.owner===id).map(c=>row('city',c.id,c.name,c.governor,badge(g),num(c.troops))).join('');
      buttons=g.cities?btn('locate','Locate headquarters',g.capital,'primary'):done;break
    }
    case 'strategy':
      title='Council strategy';
      if(!f||s.result){
        html=note(s.result?'Campaign complete.':'The council directs each realm independently.')+s.factions.filter(a=>a.cities).map(g=>row('rival',g.id,g.ruler,cap(g.policy)+' · '+cap(g.posture)+' · '+cap(g.diplomacy),avatar(g))).join('');buttons=done;break
      }
      html=note('Standing instructions take effect immediately. Governors choose projects and commanders decide when to march.')+strategic(f);
      buttons=btn('world','Expeditions')+btn('apply',running?'Return to map':started?'Resume':'Begin campaign','','primary');break;
    case 'armies':{
      title='Armies in motion';
      const units=s.forces.filter(u=>!f||side==='all'||u.owner===f.id||u.enemy===f.id);
      html=(f?group('side',{all:'All powers',own:'Our fronts'},side):'')+(units.length?units.map(forceRow).join(''):note('No forces on the road. The garrisons are training and building reserves.'))+
        section('Military strength')+[...s.factions].filter(g=>g.cities).sort((a,b)=>b.troops-a.troops).map(g=>row(g===f?'realm':'rival',g.id,g.ruler,g.officers.length+' officers · '+g.cities+' cities',badge(g),num(g.troops))).join('');
      buttons=done;break
    }
    case 'force':{
      const u=s.forces.find(n=>n.id===id);
      title=u?u.leader:'March complete';
      if(!u){html=note('The force has left the field. Its latest report is in the Chronicle.');buttons=btn('log','Chronicle')+done;break}
      const a=s.cities[u.from],b=s.cities[u.to];
      html=section(u.kind==='reinforce'&&!u.troops?'Officer transfer':kind[u.kind])+'<p>'+a.name+' to '+b.name+'</p><meter value="'+u.progress+'" max="1"></meter>'+
        note(u.phase==='battle'?'Fighting at '+b.name:Math.ceil(u.duration*(1-u.progress))+' days to arrival')+
        stats([['Troops',num(u.troops)],['Grain',num(u.food)],['Gold',num(u.gold)],['Morale',num(u.morale)],['Ruler',s.factions[u.owner].ruler],['Travel',u.duration+' days']])+
        section('Destination')+row('city',b.id,b.name,b.governor,badge(s.factions[b.owner]),num(b.troops)+' troops');
      buttons=btn('locate','Show destination',b.id,'primary');break
    }
    case 'log':{
      title='Chronicle';
      const es=s.events.filter(e=>filter==='all'||(filter==='own'?focusEvent(e):['battle','capture','defeat','march'].includes(e.type)));
      html=group('filter',f?{all:'All reports',own:'Our court',battle:'Campaigns'}:{all:'All reports',battle:'Campaigns'},filter)+
        (es.length?es.map(e=>{let c=s.cities[e.city];let text='<span><small>'+date(e.day)+' · '+cap(e.type)+'</small>'+e.text+'</span>';
          return c?btn('city',text+'<em>'+c.name+'</em>',c.id,'row'):'<div class="row">'+text+'</div>'}).join(''):note('No reports yet.'));
      buttons=done;break
    }
    case 'world':
      title='Map and expeditions';
      html='<canvas id="overview" aria-label="Tap to travel to a region"></canvas>'+note('Tap the map to travel. The five trade missions are optional. Your officers arrange supplies and routes.')+missionList();
      buttons=btn('layer','Map layers')+done;break;
    case 'voyage':{
      const m=V.list(s)[id];title=m.region;
      html=section(m.name)+'<p>'+m.story+'</p>'+note(m.benefit)+stats([['Gold',num(m.cost.gold)],['Grain',num(m.cost.food)],['Journey',m.days+' days'],['Status',cap(m.status)]])+
        (m.status==='active'?'<meter value="'+m.progress+'" max="1"></meter>'+note(m.remaining+' days left'):'')+note(m.reason)+
        m.sites.map((site,i)=>section(site.name)+note(site.note)+'<small>'+site.lat.toFixed(2)+'° N, '+site.lon.toFixed(2)+'° E · <a target="_blank" rel="noopener" href="'+site.source+'">Source</a></small>'+btn('visit','Show on map',id*2+i,'wide')).join('');
      buttons=btn('world','All routes')+(m.status==='ready'?btn('send','Send envoys',id,'primary'):done);break
    }
    case 'layer':
      title='Map layers';
      html=[['terrain','Terrain','Cities and roads'],['powers','Influence','Show the reach of each power'],['arms','Garrisons','Compare troops stationed in each city'],['stores','Grain','Days of food held in reserve']].map(([k,t,h])=>btn('maplayer','<span>'+t+'<small>'+h+'</small></span>'+(k===map.layer?icon('check'):''),k,'row')).join('')+
        section('Standards')+'<div class="grid">'+s.factions.filter(g=>g.cities).map(g=>btn('locate',badge(g)+g.ruler,g.capital)).join('')+'</div>';buttons=done;break;
    case 'end':{
      const win=s.factions[s.result?.winner];
      title=win?(win===f?'Mandate secured':'The mandate passes'):'Your court has fallen';
      html=(win?intro(win,win.cities+' districts · '+date()+' CE'):'')+'<p>'+(win?win.ruler+(s.result.reason==='unified'?' has unified every district.':' held at least '+s.required+' districts for 90 consecutive days.'):'Your last district has fallen after '+Math.floor(s.day)+' days.')+'</p>'+note('Expeditions completed · '+Object.keys(s.voyages?.done||{}).length+' of 5');
      buttons=btn('log','Chronicle')+(s.result.reason==='unified'?'':btn('continue',s.result.reason==='eliminated'?'Observe':'Continue'))+btn('new','New campaign','','primary');break
    }
  }
  panel.dataset.page=page;
  $('heading').textContent=title;$('back').style.visibility=stack.length?'visible':'hidden';
  if(body.innerHTML!==html)body.innerHTML=html;
  foot.innerHTML=buttons;body.scrollTop=old;
  if(page==='world')map.overview($('overview'))
}

function action(a,arg=''){
  const id=Number(arg);
  if(a==='close')return close();
  if(a==='back')return back();
  if(a==='run'){
    if(s.result)return open('end');
    return play(!running)
  }
  if(a==='speed'){speed=speeds[(speeds.indexOf(speed)+1)%speeds.length];hud(true);return}
  if(a==='continue'&&s.result&&s.result.reason!=='unified'){
    if(s.result.reason==='eliminated'){
      s.player=-1;side='all';filter='all';tab='cities';
    }else{
      s.mandate=s.result.winner;
      s.required=s.cities.length;
    }
    s.result=null;close();play(true);save();toast(s.player<0?'Observing all courts':'Campaign continues until unification');return
  }
  if(a==='plus'||a==='minus'){map.zoom(a==='plus'?1.38:1/1.38);return}
  if(a==='home'){map.centre(s.cities[lead().capital]||s.cities[1]);return}
  if(a==='maplayer'){map.layer=arg;close();return}
  if(a==='locate'){close();map.centre(s.cities[id]);return}
  if(a==='visit'){
    const m=V.missions[Math.floor(id/2)],site=m.sites[id%2];close();map.centre(site,155);return
  }
  if(a==='new'){selection=s.player}
  if(a==='choose'){selection=id;render(true);return}
  if(a==='launch'){
    if(started)save('previous');
    s=E.create(W,0,selection,Math.floor(Math.random()*4294967296));
    speed=1;started=false;filter='all';tab='cities';side='all';map.layer='terrain';close();map.start();play(true);save();return
  }
  if(a==='save'){
    const ok=save(arg);
    if(page==='replace')back();else render(true);
    if(ok){A.play('seal');$('heading').textContent='Saved in slot '+arg}
    return
  }
  if(a==='load'){
    const data=load(arg);if(!data)return;
    if(started)save('previous');
    s=data.s;speed=data.speed;started=true;filter='all';side='all';tab='cities';
    close();map.start();play(false);save();toast('Campaign loaded');return
  }
  if(a==='mute'){A.set({muted:!A.get().muted});hud(true);render(true);return}
  if(a==='sample'){A.say('preview',arg,true);return}
  if(a==='send'){
    const result=V.start(s,id);if(result.ok){A.play('seal');save();lastNews=result.message;close();if(!running)play(true);toast(result.message)}
    else render(true);return
  }
  if(a==='apply'){close();if(!running)play(true);return}
  if(a==='tab'||a==='filter'||a==='side'){
    if(a==='tab')tab=arg;if(a==='filter')filter=arg;if(a==='side')side=arg;render();return
  }
  if(a==='focus'||a==='stance'||a in policies){
    const patch=a==='stance'?{rival:Number(param),stance:arg}:a==='focus'?{target:me()?.target===id?-1:id}:{[a]:arg};
    if(E.set(s,patch)){A.play('seal');save()}
    render(true);return
  }
  if(a==='menu'||a==='new') {
    if(running){priorAwake=HanAwake.status();play(false)}else priorAwake=''
  }
  if(a==='realm')tab='cities';
  
  if(a==='world'&&stack.some(item=>item[0]==='world')){while(stack.length&&page!=='world')back();return}
  A.play(a==='city'?'select':'open');open(a,arg)
}
document.addEventListener('pointerdown',()=>A.unlock(),{capture:true});
document.addEventListener('click',e=>{
  const b=e.target.closest?.('button[data-do]');if(!b||b.disabled)return;
  A.unlock();
  if(['back','close'].includes(b.dataset.do))A.play('close');
  if(['speed','plus','minus','home','choose','tab','filter','side'].includes(b.dataset.do))A.play('tap');
  action(b.dataset.do,b.dataset.id)
});
body.addEventListener('input',e=>{
  const k=e.target.dataset.vol;
  if(k){A.set({[k]:+e.target.value/100});$('level-'+k).textContent=e.target.value+'%'}
});
body.addEventListener('change',e=>{
  const k=e.target.dataset.role;
  if(k)A.set({[k]:e.target.value});
  if(e.target.dataset.vol){render(true);A.play('select')}
  if(e.target.id==='target'){E.set(s,{target:+e.target.value});A.play('seal');save()}
});
panel.addEventListener('cancel',e=>{e.preventDefault();back()});
panel.addEventListener('click',e=>{
  const b=panel.getBoundingClientRect();
  if(e.target===panel&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))close()
});
document.addEventListener('keydown',e=>{
  if(!panel.open&&e.code==='Space'&&e.target.tagName!=='BUTTON'){
    e.preventDefault();if(!e.repeat){A.unlock();action('run')}
  }
});
addEventListener('pagehide',()=>{if(started)save()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(started)save()}else{gameLast=performance.now();map.refresh()}
});
if('speechSynthesis' in window)window.speechSynthesis?.addEventListener?.('voiceschanged',()=>{if(page==='audio')render(true)});
A.pause(true);hud(true);map.start();requestAnimationFrame(tick);
})();
