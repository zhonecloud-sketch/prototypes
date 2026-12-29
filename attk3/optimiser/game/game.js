((localStorage) => {
(() => {
'use strict';
const $=id=>document.getElementById(id), E=HanEngine,V=HanVoyages,W=HanWorld;
// Android browsers can disable media and screen APIs independently of the game.
// A denied feature must never stop input, clock updates or an open dialog.
function optional(service,method,fallback){
  return (...args)=>{
    try{return window[service]?.[method]?.(...args)??fallback}
    catch{return fallback}
  }
}
const A=Object.fromEntries(['pause','war','unlock','say','play','set','get','voices','available'].map(k=>[
  k,optional('HanSound',k,{get:{muted:true,music:0,voice:0,sfx:0},voices:[],available:{}}[k])
]));
const keepAwake=optional('HanAwake','set'),screenStatus=optional('HanAwake','status','Unavailable · may dim');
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
function portrait(f,name) {
  if (!f) return art(7);
  const n=W.portraits.get(name);
  if (n==null) return badge(f);
  const x=n%5*25,y=Math.floor(n%25/5)*25;
  return '<span class="portrait" role="img" aria-label="'+escapeText(name)+'" style="background-image:url(portraits/officers-'+Math.floor(n/25)+'.webp);background-position:'+x+'% '+y+'%;--fc:'+f.color+'"><i>'+f.sigil+'</i></span>';
}
const avatar=f=>portrait(f,f?.ruler);
const intro=(f,extra)=>'<div class="intro">'+avatar(f)+'<div><h3>'+f.ruler+'</h3><small>'+extra+'</small></div></div>';
const group=(a,values,sel,disabled)=>'<div class="opts choices-'+Object.keys(values).length+'">'+Object.entries(values).map(([key,value])=>btn(a,value,key,String(sel)===key?'active':'',key===disabled)).join('')+'</div>';
const kind={attack:'Offensive',supply:'Supply train',commission:'Officer transfer',reinforce:'Reinforcement',settle:'Settlement',retreat:'Withdrawal'};
const engaged=u=>u.phase==='battle'||u.phase==='clash';
const rations=E.rationDays;
const rate=v=>v.toLocaleString('en-US',{maximumFractionDigits:2});
const policies={
  policy:['Domestic policy',{balanced:'Balanced',prosperity:'Prosperity',fortify:'Fortify',mobilize:'Mobilize'},{
    balanced:'Share revenue between public works, training and recruitment.',
    prosperity:'Grow tax income, grain reserves and public loyalty. Recruit fewer soldiers.',
    fortify:'Spend more on walls and drills. A poor district still has to pay its garrison.',
    mobilize:'Raise larger armies more quickly. The extra levies consume grain and slow the recovery of loyalty.'}],
  posture:['Military posture',{hold:'Hold',balanced:'Cautious',expand:'Expand'},{
    hold:'Guard the frontier. A specific order for war still takes priority.',
    balanced:'Commit troops when the officers see a favourable opening.',
    expand:'Take greater risks on campaign. With no priority rival after the opening years, the council can propose ending safe passage to reopen a quiet front. Peace orders still apply.'}],
  doctrine:['Battle plan',{adapt:'Adapt',rush:'Rush',siege:'Siege',reserve:'Reserve'},{
    adapt:'Rush when the army reaches the fort’s 2–3× threshold. Otherwise lay siege. Defenders fortify unless a sortie has at least a 70% chance of victory.',
    rush:'Storm the gates before relief arrives. Below the threshold, expect heavy losses. On defence, order a sortie even at long odds.',
    siege:'Cut off the garrison and spend 35% more grain each day. On defence, fortify and wait for help. On the road, establish a fortified camp.',
    reserve:'Screen the approach and save fresh troops for a counterattack. Strong against a rush, especially at passes and river crossings. A long siege can cut off support.'}],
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
    const saved=data?.s;
    // Keep every previous campaign's graph, standing orders and mandate.
    const old=[62,74].includes(saved?.cities?.length);
    const opening=W.scenarios[saved?.scenario??0];
    if(!opening||(!old&&saved?.cities?.length!==W.cities.length)||saved.factions.length<(old?9:opening.factions.length)||
       !saved.factions.every((f,i)=>f.id===i && (i<(old?9:opening.factions.length) ||
         Number.isInteger(f.parent) && f.parent>=0 && f.parent<i && f.founder &&
         /^#[0-9a-f]{6}$/i.test(f.color) && f.sigil==='独'))||
       saved.year!==opening.year||!saved.cities.every((c,i)=>c.name===W.cities[i].name))return null;
    W.markHeartland(saved.cities);
    saved.scenario??=0;
    const ratings=new Map(opening.factions.flatMap(f=>f.officers.map(o=>[o.name,o.intelligence])));
    for(const f of saved.factions){
      for(const o of f.officers)o.intelligence??=ratings.get(o.name)??Math.round(.4*o.command+.6*o.governance);
      if (f.parent==null) {
        f.color=opening.factions[f.id].color;
        f.sigil=opening.factions[f.id].sigil;
      }
      f.doctrine??='adapt';
    }
    saved.treaties??=saved.events.filter(e=>e.type==='treaty');
    if(!saved.opening)saved.legacyOpening=true;
    E.restoreRelations(saved);
    if(saved.cities.some(c=>!c.role))E.refreshDeployment(saved);
    return data;
  }catch{}
  return null;
}
const speeds=[1,3,8,20];
const restored=load('auto');
let s=restored?.s||E.create(W,0,0,208), speed=restored?.speed||1, running=false, started=!!restored, gameLast=0, uiLast=0,saveLast=0;
let scenario=s.scenario,newAI='dynamic',priorAwake='',logLimit=70,logTop=0;
let page='',param='',stack=[],selection=s.player,resumeSwitch=false,filter=s.player<0?'all':'own',side='all',tab='cities',storeOK=true, lastNews='',hudRuler='',toastTimer;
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
// Allow time to read an upset even when many daily reports arrive at 20×.
let storyNews='',storyUntil=0;
function announceStory(event){
  storyNews=upsetText(event);
  storyUntil=performance.now()+7500;
}
function reportText(){
  if(s.pending?.kind==='report')return s.pending.headline+' · Paused';
  if(s.pending?.kind==='battle')return 'Your commanders await battle orders.';
  if(s.pending)return 'Envoys await your decision.';
  if(performance.now()<storyUntil)return storyNews;
  if(lastNews)return lastNews;
  if(s.result)return s.events[0]?.text||'Campaign ended';
  if(!started)return 'Choose a strategy, then press play.';
  if(!running&&!s.result)return 'Campaign paused · Press play to resume.';
  return s.events.find(e=>s.player<0||[e.owner,e.other].includes(s.player))?.text||s.events[0]?.text||'The council awaits news.';
}
function hud(force=false){
  const f=lead(),d=E.date(s);
  const key=f.ruler+f.cities+s.player;
  if(force||key!==hudRuler){
    const ruler=f.ruler.replace(/ (chief|king)$/,'<span class="rank"> $1</span>');
    $('ruler').innerHTML=avatar(me())+'<div><strong>'+(me()?ruler:'Observer')+'</strong><small>'+(me()?f.cities+(f.cities===1?' city':' cities'):'All realms')+icon('down')+'</small></div>';hudRuler=key
  }
  const totals=me()||s.factions.reduce((a,b)=>({troops:a.troops+b.troops,gold:a.gold+b.gold,food:a.food+b.food}));
  $('totals').innerHTML=[['Troops',totals.troops,6],['Gold',totals.gold,4],['Grain',totals.food,5]].map(([k,v,i])=>'<span title="'+k+' · '+num(v)+'">'+art(i)+'<small>'+k+'</small>'+compact(v)+'</span>').join('');
  $('date').innerHTML='<strong>'+date()+'</strong><small>'+d.season+' · '+(s.result&&!s.pending?'Ended':running?'Live':'Paused')+'</small>';
  $('news').textContent=reportText();
  $('news').classList.toggle('upset',!!storyNews&&$('news').textContent===storyNews);
  const atWar=s.forces.some(u=>engaged(u)&&(s.player<0||s.player===u.owner||s.player===u.enemy));
  $('armies').classList.toggle('contact',atWar);
  $('armies').setAttribute('aria-label',atWar?'Armies · battle in progress':'Armies');
  if(force){
    $('speed').textContent=speed+'×';$('audio').innerHTML=icon(A.get().muted?'silent':'audio');
    $('run').innerHTML=icon(running?'pause':'play');$('run').classList.toggle('playing',running);
    $('run').title=s.result?'View outcome':running?'Pause':'Play';$('run').setAttribute('aria-label',$('run').title)
  }
}
function play(on){
  if(on&&s.pending)return open('offer','',true);
  const first=!started;
  running=on&&!s.result;gameLast=performance.now();lastNews='';storyUntil=0;
  started=started||running;
  hud(true);
  if(!running&&started)save();
  keepAwake(running);A.pause(!running);
  if(running){if(first){A.play('start');A.say('start')}else A.play('select')}
}
function focusEvent(u){
  return s.player<0||[u.owner,u.other].includes(s.player)||u.parties?.includes(s.player);
}
function upsetText(e){
  const {side,chance,story}=e.upset;
  return (side==='attacker'?'Attackers':'Defenders')+' lost at '+chance+'% · '+story
}
function updates(prev){
  let fresh=[];
  for(const e of s.events){if(e.id===prev)break;if(focusEvent(e))fresh.push(e)}
  const e=fresh.find(e=>e.upset)||fresh.find(e=>['capture','defeat','battle','crisis','treaty','mandate'].includes(e.type))||fresh[0];
  if(!e)return;
  if(e.upset)announceStory(e);
  lastNews=e.upset?storyNews:e.text;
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
function pauseForCouncil(){
  play(false);stack=[];open('offer','',true);
  A.play(s.pending.kind==='battle'||s.pending.channel==='battle'?'battle':'treaty')
}
function tick(now){
  const delta=Math.max(0,Math.min(.5,(now-gameLast)/1000));gameLast=now;
  if(film)advanceFilm(delta);
  if(running&&!document.hidden){
    const prev=s.events[0]?.id;
    E.step(s,delta*2*speed);
    const message=E.awaitingOrders(s)?'':V.step(s);
    if(prev!==s.events[0]?.id)updates(prev);
    if(message){lastNews=message;A.play('quest');A.say(s.voyages.active?'council':'quest')}
    if(s.pending){
      pauseForCouncil()
    }else if(s.result){
      play(false);map.refresh();close();open('end');let win=s.result.winner===s.player||s.player===-1;A.play(win?'victory':'defeat');A.say(s.player<0?'outcome':win?'victory':'defeat','advisor',true)
    }
    if(now-uiLast>235){
      hud();A.war(s.forces.some(u=>engaged(u)&&(s.player<0||s.player===u.owner||s.player===u.enemy)));
      if(page==='log'&&s.events[0]?.id!==logTop&&body.scrollTop<5)render(true);
      if(panel.open&&['realm','city','district','armies','force','relations','rival','world','voyage'].includes(page)&&!body.contains(document.activeElement)&&now-uiLast<800&&Math.floor(uiLast/1500)!==Math.floor(now/1500))render(true);
      uiLast=now;
    }
    if(now-saveLast>7000){save();saveLast=now}
  }
  if(!document.hidden)map.paint(running?now:gameLast);
  requestAnimationFrame(tick)
}
function open(name,id='',replace=false){
  if(name==='log')logLimit=70;
  if(panel.open&&!replace)stack.push([page,film?'annals':param,body.scrollTop]);
  if(!panel.open){stack=[];panel.showModal()}
  page=name;param=id;render();
  (page==='offer'?$('heading'):$('close')).focus({preventScroll:true})
}
function close(){
  if(page==='offer'&&s.pending)return;
  if(panel.open)panel.close();
  film=null;stack=[];page='';map.refresh();hud(true)
}
function back(){
  if(!stack.length)return close();
  const [p,a,y]=stack.pop();page=p;param=a;render();body.scrollTop=y
}
const loyalty=o=>'<span class="'+(o.loyalty<25?'bad':o.loyalty>=70?'good':'')+'">Loyalty '+o.loyalty+'</span>';
function successionReport(f) {
  const x=f.succession;
  if (!x) return '';
  const title=section('Succession · '+date(x.day));
  const change=note(escapeText(x.heir)+' succeeded '+escapeText(x.old)+'.');
  const result={coup:'deposed the heir and took control of this court.',
    revolt:'declared independence.',defection:'defected to a neighbouring court.'};
  if (x.outcome!=='pending') return title+change+note(result[x.outcome]?
    escapeText(x.officer)+' '+result[x.outcome]:x.outcome==='ended'?'The reign ended before the review.':'The heir kept control at the review.');
  if (s.player>=0 && f.id!==s.player) return title+change+note('Allegiance review on '+date(x.review)+'.');
  const risk=f.officers.slice(1).filter(o=>o.loyalty<65 && x.losses.some(t=>t.name===o.name))
    .sort((a,b)=>a.loyalty-b.loyalty);
  return title+change+note('Allegiance review on '+date(x.review)+' · '+risk.length+' officers below 65 loyalty.')+
    (s.player===f.id && risk.length?note('Select a district to nominate an officer for a reward before the review. Field officers must return first.'):'')+
    risk.map(o=>{
      const c=s.cities[o.city];
      const loss=x.losses.find(t=>t.name===o.name).lost;
      return row(c&&s.player===f.id?'district':c?'city':'force',c?.id??o.force,o.name,
        (c?.name||'In the field')+' · Succession −'+loss,portrait(f,o.name),'Loyalty '+o.loyalty);
    }).join('');
}
function jointReport(f) {
  const j=E.jointOrder(s,f);
  if (!j) return '';
  const ally=s.factions[j.partner], enemy=s.factions[j.enemy];
  const assignment=g=>{
    const order=g.joint, base=s.cities[order.from], target=s.cities[order.objective];
    const route=base?base.name+' → '+target.name:target.name;
    const state=order.launched!=null?'Launched '+date(order.launched):
      base && base.owner!==g.id?'Base lost':target.owner!==enemy.id?'Target changed hands':
      !g.wars.includes(enemy.id)?'Awaiting war orders':
      s.day<order.start && !enemy.holdDays?'Gathering troops':'Awaiting dispatch';
    return note(escapeText(g.ruler+' · '+route)+'<br>Planned start '+date(order.start)+' · '+state);
  };
  return section('Joint campaign · '+escapeText(enemy.ruler))+note('Orders expire '+date(j.until))+
    assignment(f)+assignment(ally);
}
// Show the council's private assessment only when observing the campaign.
function councilReport(g) {
  if (!g.cities || !E.dynamic(s,g)) return '';
  const p=E.profile(g.ruler), m=g.council;
  const traits=section('Council · '+p.style)+note('Risk '+p.risk+' · Cooperation '+p.cooperation+
    ' · Muster review after '+p.patience+' days');
  if (s.player>=0 || !m) return traits;
  const target=s.factions[m.target], last=m.last;
  const events={loss:'Lost a district',capture:'Captured a district',retreat:'Expedition withdrew',
    attack:'War declared against this court',betrayal:'Agreement broken by a rival',truce:'Truce signed'};
  const record=Object.values(m.history).reduce((t,h)=>{
    t.wins+=h.successes; t.losses+=h.losses; t.retreats+=h.failures; return t;
  },{wins:0,losses:0,retreats:0});
  return traits+'<p class="advice">'+escapeText(m.intent)+(target?.cities?' · '+escapeText(target.ruler):'')+'</p>'+
    note(escapeText(m.reason))+jointReport(g)+
    (g.fronts?.length?section('Planned fronts')+fronts(g):'')+section('Court memory')+
    note(num(record.wins)+' captures · '+num(record.losses)+' losses · '+num(record.retreats)+' withdrawals')+
    (m.best!=null && m.progress!=null?note('Territorial high of '+num(m.best)+' districts · '+num(s.day-m.progress)+' days ago'):'')+
    (last?note('Day '+num(last.day)+' · '+(events[last.kind]||'Update')+
      (s.cities[last.city]?' · '+escapeText(s.cities[last.city].name):'')+
      (s.factions[last.other]?' · '+escapeText(s.factions[last.other].name):'')):
      note('No military or treaty outcomes yet.'));
}

function realmList(f){
  const rows=s.cities.filter(c=>!f||c.owner===f.id);
  if(tab==='officers')return note('Command directs armies and drills. Intelligence determines ambush odds. Governance improves harvests, revenue and rewards. Below 25 loyalty, officers may desert. Below 20 they can defect to a neighbouring enemy.')+
    (s.legacySuccession?'':note('A ruler’s death reduces personal loyalty. Below 65 at the next review, officers can challenge the heir.'))+
    (f?[f]:s.factions).filter(a=>a.cities).map(a=>section(a.ruler+' · '+a.officers.length)+[...a.officers].sort((a,b)=>b.command-a.command).map(o=>{
      let u=s.forces.find(v=>v.id===o.force);
      return row(u?'force':'city',u?u.id:o.city,o.name,(u?'En route to '+s.cities[u.to].name:s.cities[o.city]?.name||'At court')+' · '+loyalty(o),portrait(a,o.name),'Command '+o.command+'<br>Int. '+o.intelligence+' · Gov. '+o.governance)
    }).join('')).join('');
  return rows.sort((a,b)=>a.name.localeCompare(b.name)).map(c=>row('city',c.id,c.name+(s.factions[c.owner].capital===c.id?' · HQ':''),c.governor+' · '+num(c.troops)+' troops',portrait(s.factions[c.owner],c.governor),num(c.loyalty)+'% loyal')).join('')
}
function position(f){
  return stats([['Districts',f.cities+' / '+s.cities.length],['Officers',f.officers.length],['Population',compact(f.population)],['Troops',num(f.troops)],['Gold',num(f.gold)],['Grain',num(f.food)],['Command',num(f.command)],['Governance',num(f.governance)]])
}
function farmLedger(f,c){
  const h=E.farmReport(s,f,c),total=h.civil+h.army;
  const ratio=h.ratio===null?'No troops':rate(h.ratio)+' per soldier';
  const good=h.net>=0;
  const mood=good?'good':'bad';
  const balance=(good?'+':'−')+rate(Math.abs(h.net));
  const width=100/Math.max(h.crops,total,1);
  return section('Farms and households')+
    '<div class="fields"><div><b>'+num(h.farmers)+' farmers</b><small>'+ratio+'</small></div>'+
    '<div><b>'+num(h.children)+' children</b><small>'+num(h.maturing)+' start work in March</small></div></div>'+
    '<div class="grain-book">'+
    '<div><strong>Grain per day</strong><b class="'+mood+'">'+balance+' '+(good?'surplus':'shortfall')+'</b></div>'+
    '<div><span>Harvest</span><span>'+rate(h.crops)+'</span></div>'+
    '<div class="strip"><i style="width:'+(width*h.crops)+'%"></i></div>'+
    '<div><span>Food needed</span><span>'+rate(total)+'</span></div>'+
    '<div class="strip"><i style="width:'+(width*h.civil)+'%"></i><i style="width:'+(width*h.army)+'%"></i></div>'+
    '<small>Households '+rate(h.civil)+' · Troops '+rate(h.army)+'</small></div>'+
    note('Harvest is a yearly average.'+(c?'':' Field armies count toward the total.')+
      (s.day>=360?' Births last March · '+num(h.births)+'.':''))+
    (!c?note(h.room?'Up to '+num(h.room)+' farmers could enlist. District food, pay and yearly limits apply.':
      'Recruitment on hold. Each new levy must leave more than four farmers per soldier.'):'')
}
function rationReport(f){
  const {garrison,field,daily,stock,cargo,shortest,days}=E.provisions(s,f);
  const u=shortest?.unit;
  return farmLedger(f)+section('Army provisions')+
    stats([['Garrisons / day',rate(garrison)],['Field / day',rate(field)],['Army / day',rate(garrison+field)],['180-day need',num((garrison+field)*180)]])+
    note(num(stock)+' grain in cities and army packs'+(daily?' would feed everyone for '+num(days)+' days if shared.':' available.')+
      (cargo?' Another '+num(cargo)+' is in transit.':''))+
    (u?row(u.kind?'force':'city',u.id,u.kind?u.leader+' → '+s.cities[u.to].name:u.name,
      'First to run short without resupply',art(5),'<span class="'+(shortest.days<30?'bad':'')+'">'+shortest.days+' days</span>'):'')+
    note('Each force draws on local stores. Estimates include households and assume no harvests or deliveries.')
}
function status(f,g){
  if(!g||g.id===f.id)return f.name;
  if(!f.cities)return 'Fallen';
  return f.wars.includes(g.id)?'At war':f.allies.includes(g.id)?'Allied':f.pacts.includes(g.id)?'Safe passage':'Neutral'
}
function riskOrders(f){
  if(s.autoBattle&&!f.raiding)return '';
  const options={wait:'Wait'};
  if(!s.autoBattle)options.ambush='Seek ambush';
  if(f.raiding)options.raid='Raid';
  const order=f.outmatched||'wait';
  const detail={
    wait:'When a regular assault looks too costly, wait for better odds.',
    ambush:'Allow a risky march with a 10-point intelligence lead if the trap can cover the garrison. You decide at contact. Relief or an interception can change the odds.',
    raid:'When conquest looks unlikely, send raiders to seize supplies and return home. Allow at least '+(f.raiding?.interval||0)+' days between raids. Below one soldier per eight farmers, allow a full year.'
  };
  return section('Outmatched attacks')+group('outmatched',options,order)+note(detail[order])
}
function strategic(f){
  const names=['policy','posture','doctrine','diplomacy','research'];
  return names.map(k=>{
    const [title,options,text]=policies[k],v=f[k];
    let p=section(title)+group(k,options,v)+note(text[v]);
    if(k==='policy'){
      const h=E.farmReport(s,f);
      p+='<aside class="scouts"><strong>'+num(h.farmers)+' farmers · '+num(h.troops)+' soldiers</strong>'+
        note('Grain per day '+(h.net>0?'+':'')+rate(h.net)+' on average. '+(h.room?'Up to '+num(h.room)+' may enlist.':'More than four farmers per soldier are needed to recruit.'))+'</aside>';
    }
    if(k==='doctrine')p='<div id="plans">'+section('Battle decisions')+
      group('autoBattle',{on:'Auto',off:'Ask me'},s.autoBattle?'on':'off')+
      note(s.autoBattle?'Commanders follow your battle plan at first contact.':'Choose a plan at first contact. Each battle result involving your court pauses the clock until you press Resume.')+
      riskOrders(f)+p+note('Orders lock at first contact. Adapt can turn a siege into a rush when enough troops arrive.')+scouts(f)+'</div>';
    if(k==='posture')p+='<label>Priority rival<select id="target"><option value="-1">Let the council decide</option>'+s.factions.filter(a=>a.id!==f.id&&a.cities).map(a=>'<option value="'+a.id+'" '+(a.id===f.target?'selected':'')+'>'+a.ruler+' · '+status(a,f)+'</option>').join('')+'</select></label>';
    if(k==='research')p+=Object.keys(options).map(t=>'<small>'+options[t]+' · Level '+f.levels[t]+' / 3</small><meter min="0" max="300" value="'+(f.levels[t]*100+f.progress[t])+'"></meter>').join('');
    return p
  }).join('')
}
function scouts(f){
  // Intelligence concerns the next front. Do not predict a winner or disclose
  // an uncommitted opponent's orders.
  const u=s.forces.find(q=>q.kind==='attack'&&!engaged(q)&&[q.owner,q.enemy].includes(f.id));
  const from=s.cities[u?.from??f.camp],to=s.cities[u?.to??f.objective];
  if(!from||!to||from.owner===to.owner)return '';
  const rival=to.owner===f.id?from.owner:to.owner;
  if(!f.wars.includes(rival))return '';
  const attacker=u||from,defending=to.owner===f.id;
  const arrival=u?Math.ceil(u.duration*(1-u.progress)):null;
  const days=rations(attacker)-(arrival||0);
  const target=(2+to.fort/100).toFixed(2);
  const tip=defending
    ?(days<16?'The enemy has little grain. Hold behind the walls and make them wait.':'Fortify while relief is on the way. Commanders recommend a sortie at 70% odds or better.')
    :days<16?'The column has little grain. A siege will exhaust it quickly.':
      'Rush needs about '+target+' attackers per defender here. Below that, compare the army’s grain with the garrison’s stores before laying siege.';
  return '<aside class="scouts"><strong>'+from.name+' → '+to.name+'</strong>'+
    note((arrival===null?'Assembling':arrival+' days to contact')+' · '+cap(to.terrain)+' · Walls '+num(to.fort)+'%')+
    note(tip)+'</aside>'
}
const projectNames={irrigation:'Irrigation',flood:'Flood control',training:'Training',weapons:'Weapons',auto:'Governor decides',save:'Save gold'};
function workText(work){
  return work?projectNames[work.key]+' +'+rate(work.gain)+' · '+work.cost+' gold':'No project spending'
}
function districtPanel(c){
  const f=s.factions[c.owner],next=(Math.floor(s.day/30)+1)*30;
  if(f!==me()||s.result)return note(c.name+' is under '+f.ruler+'’s control. Open the city report for current conditions.');
  const {reward,work,budget,market}=E.districtPlan(s,c,next);
  const staff=f.officers.filter(o=>o.city===c.id&&o.force===null&&o!==f.officers[0]).sort((a,b)=>a.loyalty-b.loyalty);
  const select=(key,items)=>'<select data-district="'+key+'">'+items.map(([value,text])=>
    '<option value="'+escapeText(value)+'" '+(c[key]===value?'selected':'')+'>'+escapeText(text)+'</option>').join('')+'</select>';
  const card=(k,value,caption,disabled=false)=>btn('project','<strong>'+projectNames[k]+'</strong><b>'+
    (disabled?'—':num(value)+'%')+'</b><meter min="0" max="100" value="'+value+'"></meter><small>'+caption+'</small>',
    k,'project '+(c.project===k?'active':''),disabled);
  const prior=c.review;
  return '<div class="office">'+portrait(f,c.governor)+'<div><h3>'+c.name+'</h3><small>'+c.governor+' · Gov. '+c.governorSkill+'</small></div>'+
    '<div>'+art(4)+'<b>'+num(c.gold)+'</b><small>Local gold</small></div></div>'+
    section('Monthly project')+group('project',{auto:'Governor decides',save:'Save gold'},c.project)+
    '<div class="projects">'+card('irrigation',c.irrigation,'Yield '+(c.farmers?200*E.harvest(f,c)/c.farmers:0).toFixed(2)+'×')+
    card('flood',c.flood,E.floodplain(c)?num(c.flood*.8)+'% less damage':'Outside flood zone',!E.floodplain(c))+
    card('training',c.training,'Command '+c.defence)+
    card('weapons',100*E.coverage(c),num(c.weapons)+' in stock')+'</div>'+
    note('Choose one priority. '+(market?'Arms market open next month.':'Arms market closed next month.')+' One gold buys 100 weapons.')+
    section('Officer reward')+'<label>Recipient'+select('nominee',[['','Governor decides'],...staff.map(o=>[o.name,o.name+' · Loyalty '+o.loyalty])])+'</label>'+
    '<label>Monthly limit'+select('rewardLimit',[0,25,50,75,100].map(n=>[n,n?n+' gold':'No rewards']))+'</label>'+
    '<aside class="scouts"><strong>Next review · '+date(next)+'</strong>'+
    note('Up to '+num(budget)+' gold available at current reserves.')+
    note(reward?reward.by+' awards '+reward.cost+' gold to '+reward.target.name+' · Loyalty +'+reward.gain:'No reward planned')+
    note(workText(work))+'</aside>'+
    (prior?section('Last review · '+date(prior.day))+note(prior.reward?prior.reward.by+' awarded '+prior.reward.cost+' gold to '+prior.reward.name+' · Loyalty +'+prior.reward.gain:'No reward paid')+note(workText(prior.work)):'')+
    note('Orders repeat on the first of each month. Payroll and food come first, then one reward and one project. Siege or shortages suspend projects.')+
    note('Governors favour the least loyal officer below 70. A nomination takes priority. Loyalty gain equals gold × governance ÷ 400, rounded down. The ruler approves the governor’s own reward.')
}
function offensiveBrief(c){
  const order=E.readiness(s,c);
  if(!order)return '';
  const train=s.forces.filter(u=>u.owner===c.owner&&u.kind==='supply'&&u.campId==null&&u.destination===c.id&&u.food>0)
    .sort((a,b)=>a.arrival-b.arrival)[0];
  const next=train?note('Next convoy · '+num(train.food)+' grain due '+date(train.arrival)+'.'):'';
  const reserve=order.target?note('Campaign reserve · '+num(Math.ceil(E.dailyGrain(c)*E.campaignDays))+' grain for '+E.campaignDays+' days. Short raids and interceptions have separate requirements.'):'';
  return '<aside class="scouts"><strong>'+(order.target?'Offensive · '+order.target.name:'Frontier orders')+'</strong>'+
    note((rations(c)??0)+' days of grain · '+order.reason)+next+reserve+'</aside>';
}
function cityStats(c){
  const f=s.factions[c.owner],base=W.cities[c.id];
  const links=c.near.map(i=>s.cities[i]);
  const traders=V.corridors(s).filter(r=>r.stops.includes(c));
  return '<div class="city-head">'+intro(f,f.name+' · '+cap(c.terrain))+
    '<div class="governor">'+portrait(f,c.governor)+'<div><small>Governor</small><strong>'+c.governor+'</strong></div></div></div>'+
    (f===me()&&!s.result?offensiveBrief(c):'')+
    (f===me()&&!s.result?btn('district','District orders · '+projectNames[c.project],c.id,'wide primary'):'')+
    note((s.year===208?'Spring 208 · '+c.note:'Spring '+s.year+' · Opening control by '+W.scenarios[s.scenario].factions[c.origin].ruler)+ (c.core?' · One of the 41 cities':''))+stats([['Population',num(c.population)],['Garrison',num(c.troops)],['Training',num(c.training)+'%'],['Grain',num(c.food)],['Gold',num(c.gold)],['Public loyalty',num(c.loyalty)+'%'],['Walls',num(c.fort)+'%'],['Irrigation',num(c.irrigation)+'%'],['Flood control',E.floodplain(c)?num(c.flood)+'%':'—'],['Crop yield',(c.farmers?200*E.harvest(f,c)/c.farmers:0).toFixed(2)+'×'],['Trade',c.commerce.toFixed(2)+'×'],['Weapons',num(c.weapons)],['Equipped',num(100*E.coverage(c))+'%']])+
    farmLedger(f,c)+section(c.role||'Garrison')+
    note((c.quota?'Target strength '+num(c.quota)+' troops. ':'')+(E.dailyGrain(c)?'Households and garrison · '+rate(E.dailyGrain(c))+' grain a day · '+rations(c)+' days without harvest or resupply.':'No residents.'))+
    note('Payroll and repairs · '+rate(E.dailyPay(f,c))+' gold a day. Departing armies take their own grain and occupation pay.')+
    (c.troops&&rations(c)<30?'<p class="bad">Low grain. Without fresh supplies, soldiers desert and loyalty falls.</p>':'')+
    s.forces.filter(u=>u.to===c.id||u.destination===c.id).map(forceRow).join('')+
    section('Officers here')+(f.officers.filter(o=>o.city===c.id&&o.force===null).map(o=>'<div class="row">'+portrait(f,o.name)+'<span>'+o.name+'<small>'+loyalty(o)+'</small></span><em>Command '+o.command+'<br>Int. '+o.intelligence+' · Gov. '+o.governance+'</em></div>').join('')||note('Local officials hold the district. A field commander must arrive before it can launch an offensive.'))+
    section('Regional estimate')+note('Earlier register weight · '+num(base.registerWeight)+' people. Estimated reach · '+base.reach+'%. These figures help place depots. The campaign models the people supported by farms and garrisons.')+
    note('Approximate seat · '+c.lat.toFixed(2)+'° N, '+c.lon.toFixed(2)+'° E')+
    section('Connecting routes')+links.map(d=>row('city',d.id,d.name,s.factions[d.owner].ruler+' · '+compact(d.troops)+' troops',
      badge(s.factions[d.owner]),num(V.routeKm(c,d))+' km<br>'+E.duration(f,c,d)+' days')).join('')+
    (traders.length?section('Trade routes')+traders.map(({m})=>row('voyage',m.id,m.region,m.name,tradeBadge)).join(''):'')
}
function forceRow(u){
  const a=s.cities[u.from],b=s.cities[u.to],destination=s.cities[u.destination]||b;
  const label=u.campId!=null?'Support for the siege of '+destination.name:u.phase==='battle'?'Battle at '+b.name:u.phase==='clash'?'Clash near '+b.name:a.name+' → '+destination.name;
  const cargo=[u.troops?num(u.troops)+' troops':'',u.food&&u.kind==='supply'?num(u.food)+' grain':'',u.gold?num(u.gold)+' gold':''].filter(Boolean);
  return row('force',u.id,label,[u.leader,engaged(u)?u.stage||'Fighting':u.raid&&u.kind==='attack'?'Raid':kind[u.kind],...cargo].join(' · '),portrait(s.factions[u.owner],u.leader))
}
function fronts(f){
  return [{from:f.camp,to:f.objective},...(f.fronts||[])].map(r=>frontRow(f,r)).join('');
}
function frontRow(f,r){
  const camp=s.cities[r.from],target=s.cities[r.to];
  if(!camp||!target||camp.owner!==f.id||target.owner===f.id||!f.wars.includes(target.owner)||
     s.forces.some(u=>u.owner===f.id&&u.kind==='attack'&&u.to===target.id))return '';
  const goal=E.expeditionSize(s,f,camp,target);
  const readiness=E.readiness(s,camp);
  const reason=readiness?.target===target || !readiness?.target?readiness?.reason||'Waiting for the council.':'Reviewing this route.';
  return row('city',camp.id,camp.name+' → '+target.name,f.ruler+' · Target '+num(goal)+' troops · '+num(camp.troops)+' at base · '+reason,badge(f));
}
function ambushBrief(a,u,v,defending){
  if(!a)return '';
  const victory=v?'Drive the other column back.':defending?'Repel the attackers.':u.raid?'Loot the stores and withdraw.':'Take the city.';
  const defeat=v?'Your column retreats.':!defending?'Your army retreats.':u.raid?'Raiders loot your stores.':'You lose the city.';
  return '<aside class="ambush"><div><h2>Ambush</h2><strong>'+a.chance+'% success</strong></div>'+
    '<p>Intelligence gap <b>'+(a.gap>0?'+':'')+a.gap+'</b> · Up to <b>1:'+a.ratio+'</b></p>'+
    (!a.decisive?'<p>Your trap covers '+num(a.capacity)+' enemy troops.</p>':'')+
    '<p><b class="good">Success</b> · Lose '+num(a.ownLoss)+' troops, inflict '+num(a.enemyLoss)+' casualties. '+
    (a.decisive?victory:'Only the vanguard is caught. Fight on with reserves.')+'</p>'+
    '<p><b class="bad">Failure · '+(100-a.chance)+'%</b> · Lose '+num(a.failedLoss)+' troops (65%). '+defeat+'</p>'+
    btn('order','Risk ambush · '+a.chance+'%','ambush','wide')+'</aside>'
}
const gatePlans={rush:'Sortie',siege:'Fortify',reserve:'Reserve'};
function fortBrief(u,b,{limit,needed,sortie}){
  const ready=u.troops>=needed;
  const strength=b.troops?(u.troops/b.troops).toFixed(2):'';
  const ratio=b.troops?(!ready&&strength===(limit/100).toFixed(2)?'&lt;':'')+strength+'×':'Open';
  return '<div class="fort-odds">'+
    '<span>Attackers <b class="'+(ready?'good':'')+'">'+ratio+'</b></span>'+
    '<span>Rush at <b>'+(limit/100).toFixed(2)+'×</b></span>'+
    '<span>Sortie <b class="'+(sortie>=70?'good':'')+'">'+sortie+'%</b></span></div>'
}
function siegeBrief(u,b,contact=false){
  const camp=rations({...u,phase:'battle',plan:'siege'}),city=rations(b);
  const relief=s.forces.filter(a=>['supply','reinforce'].includes(a.kind)&&(a.destination??a.to)===b.id&&
    (a.owner===b.owner||s.factions[a.owner].allies.includes(b.owner)))
    .map(a=>({a,days:Math.max(0,Math.ceil((a.arrival??a.started+a.duration)-s.day))}))
    .sort((a,b)=>a.days-b.days)[0];
  const eta=relief?' '+kind[relief.a.kind]+' due '+(relief.days===1?'tomorrow.':relief.days?'in '+relief.days+' days.':'today.'):' No relief in sight.';
  const train=E.supportForecast(s,u);
  const supply=train?(train.sent?'On the way to camp':'Available for a siege')+' · '+(train.men?num(train.men)+' troops and ':'')+num(train.food)+' grain in '+train.days+' days.':
    camp<=city?'Attackers need at least '+num(city-camp+1)+' more siege days to outlast the city.':'The garrison will run short first without help.';
  const early=relief?.a.kind==='reinforce'&&relief.days<city&&(!train||relief.days<train.days);
  const works=u.works!=null?'Engineers · '+u.works+' of 7 days.':
    contact && s.factions[u.owner].levels.arms>=3 && u.gold>=30 && b.fort>0?'Siege includes engineers for 30 gold.':'';
  return note((contact?'':('Siege rations · Attackers '+camp+' days · Garrison '+city+' days. '))+'Garrison ·'+eta)+
    note(supply)+(early?'<p class="bad">Relief can break the siege before help reaches the attackers.</p>':'')+
    (works?note(works+' They can lower the rush threshold by up to 0.14×. The minimum is 2×.'):'')+
    note('Relief troops can break the siege. A sealed city yields when its grain runs out.')

}
function oddsLine(chance){
  return chance==null?'':note('Opening estimate · Attackers '+chance+'% · Defenders '+(100-chance)+'%')
}
function scenarioPicker(opening){
  return '<div class="scenario"><label>Starting campaign<select id="scenario">'+
    W.scenarios.map((o,i)=>({o,i})).sort((a,b)=>a.o.year-b.o.year).map(({o,i})=>
      '<option value="'+i+'" '+(i===scenario?'selected':'')+'>'+o.year+' · '+o.name+'</option>').join('')+
    '</select></label>'+note(opening.summary)+'</div>'
}
function battleCouncil(q){
  const u=s.forces.find(x=>x.id===q.force),v=s.forces.find(x=>x.id===q.rival);
  const a=s.cities[u.from],b=s.cities[u.to],site=v&&u.progress<.5?a:b;
  const defending=!v&&!q.attacking;
  const title=v?'Road clash':(u.raid?(defending?'Repel raid':'Raid'):defending?'Defend':'Attack')+' · '+b.name;
  const forecast=E.ambushForecast(s,q),gate=!v?E.fortForecast(s,u):null;
  const below=gate&&!u.raid&&u.troops<gate.needed;
  const sides=q.attacking?[u,v||b]:[v||b,u];
  const side=(x,i)=>{
    const f=s.factions[x.owner],officer=i?forecast?.rival:forecast?.leader;
    const supply=below&&x===u?rations({...u,phase:'battle',plan:'siege'})+' days at siege':
      x.troops?rations(x)+' days of grain':'Unguarded';
    return '<div style="--fc:'+f.color+'"><div>'+portrait(f,officer?.name||x.leader)+'<small>'+(i?'Enemy':'You')+' · '+f.ruler+'</small></div>'+
      '<strong>'+(officer?.name||x.leader||'Garrison')+'</strong>'+
      (officer?'<small>Intelligence '+officer.intelligence+'</small>':'')+
      '<b>'+num(x.troops)+'</b><small>'+supply+'</small></div>'
  };
  const labels=defending?gatePlans:{...policies.doctrine[1],withdraw:'Withdraw'};
  const advice=v?'Rush breaks a fortified camp. A siege pins down reserves. Reserves counter a rush.':
    defending?'Fortify to wait for relief. A successful sortie drives the attackers back. Failure costs 32% of the garrison.':
    u.raid?'Rush the stores before the garrison can respond. Reserves can screen the approach.':
    'Rush needs '+num(gate.needed)+' troops'+(below?' ('+num(gate.needed-u.troops)+' more)':'')+'. Siege uses 35% more grain. Withdraw brings the army home.';
  const html='<div class="orders"><div class="orn">'+date()+' · Paused</div>'+
    note(a.name+' → '+b.name+' · '+cap(site.terrain)+(v?' · First contact':' · Walls '+num(b.fort)+'%'))+
    (u.raid||v?.raid?note('Raiders will try to seize gold and grain, then withdraw.'):'')+
    oddsLine(E.battleOdds(s,u,v||b))+'<div class="battle-line">'+sides.map(side).join('')+'</div>'+
    (gate&&!u.raid?fortBrief(u,b,gate):gate&&defending?note('Sortie · '+gate.sortie+'% chance of victory'):'')+
    '<p class="advice">Recommended · '+labels[q.recommended]+'</p>'+note(advice)+
    (below?siegeBrief(u,b,true):'')+ambushBrief(forecast,u,v,defending)+'</div>';
  const buttons=q.options.filter(k=>k!=='ambush').map(k=>btn('order',labels[k],k,k===q.recommended?'primary':'')).join('');
  return {title,html,buttons}
}
function campaignBrief(u){
  const t=s.cities[u.to],o=s.forces.find(q=>q.id===u.rival);
  const other=u.phase==='battle'?t:o;
  const label=(k,army)=>(army===t?gatePlans:policies.doctrine[1])[k]||'Assessing';
  const bank=u.phase==='clash'&&u.contact<.5?s.cities[u.from]:t;
  const left=s.factions[u.owner],right=s.factions[other?.owner??u.enemy];
  const battleSide=(f,army,plan,loss,morale)=>'<div style="--fc:'+f.color+'">'+badge(f)+'<strong>'+f.ruler+'</strong>'+
    '<small>'+label(plan,army)+'</small><b>'+num(army?.troops||0)+'</b><small>'+num(loss||0)+' lost</small>'+
    '<meter max="100" value="'+Math.round(morale||0)+'"></meter><small>Morale '+num(morale||0)+'</small></div>';
  const waiting=E.encircles(u,t);
  return section(u.stage||'In battle')+note('Day '+(Math.floor(s.day-u.began)+1)+' · '+cap(bank.terrain)+
    (u.phase==='battle'?' · Walls '+num(t.fort)+'%':''))+
    oddsLine(u.phase==='battle'&&u.counter==='rush'&&u.sortie!=null?100-u.sortie:u.winChance)+
    '<div class="battle-line">'+battleSide(left,u,u.plan,u.loss,u.morale)+battleSide(right,other,u.counter,u.inflicted,other?.morale??u.resolve)+'</div>'+
    (u.phase==='battle'&&!u.raid?fortBrief(u,t,E.fortForecast(s,u)):'')+
    (waiting?siegeBrief(u,t):(u.entryDay>s.day&&u.phase==='battle'?note('The approach to the gate takes at least '+Math.ceil(u.entryDay-s.day)+' more days.'):'')+
      note(policies.doctrine[2][u.plan]||'Commanders are assessing the ground.'))+
    (me()&&[u.owner,u.enemy].includes(s.player)?btn('plans','Plan the next battle','','wide'):'')
}
function chronicle(){
  const tabs={all:'All',...(me()?{own:'Our court'}:{}),battle:'War',treaty:'Diplomacy',supply:'Supply',personnel:'Officers',opening:'Opening'};
  const opening=s.opening||[],diplomacy=s.treaties||[];
  const all=[...new Map([...opening,...diplomacy,...s.captures,...s.events].map(e=>[e.id,e])).values()].sort((a,b)=>b.day-a.day||b.id-a.id);
  const list=filter==='opening'?opening:all.filter(e=>filter==='own'?focusEvent(e):
    filter==='battle'?['battle','capture','defeat','march','muster'].includes(e.type):
    filter==='supply'?['supply','crisis','harvest'].includes(e.type):
    filter==='personnel'?e.type==='personnel':
    filter==='treaty'?e.type==='treaty':true);
  logTop=s.events[0]?.id||0;
  return group('filter',tabs,filter)+
    (filter==='opening'?note(s.legacyOpening?'Relations at the first load of this earlier campaign.':'Relations when the campaign began.'):'')+
    (list.length?list.slice(0,logLimit).map(e=>{
      const c=s.cities[e.city],label=e.type==='treaty'?'Diplomacy':cap(e.type);
      const holder=e.cityRuler?' ('+escapeText(e.cityRuler)+')':'';
      const head='<small>'+date(e.day)+' · <b>'+label+'</b>'+(c?' · '+c.name+holder:'')+'</small>';
      const report='<span>'+head+escapeText(e.text)+'</span>';
      return c?btn('city',report,c.id,'row report-entry'):'<div class="row report-entry">'+report+'</div>';
    }).join(''):note('No reports in this category yet.'))+
    (list.length>logLimit?btn('older','Older reports','','wide'):'')
}
function soundPanel(){
  const p=A.get(),voices=A.voices();
  return btn('mute',p.muted?'Unmute all audio':'Mute all audio','','wide')+
    ['music','sfx','voice'].map((k,i)=>'<label>'+['Background music','Sound effects','Spoken reports'][i]+' · <output id="level-'+k+'">'+num(p[k]*100)+'%</output><input type="range" data-vol="'+k+'" min="0" max="100" step="1" value="'+Math.round(p[k]*100)+'"></label>').join('')+
    section('Court voices')+note(A.available().voice?'Select a Mandarin voice for Chinese announcements. Available voices depend on this device.':'Speech is unavailable on this device. Read the Chronicle for reports.')+
    ['advisor','marshal'].map(role=>'<label>'+cap(role)+'<select data-role="'+role+'"><option value="">Automatic · English</option>'+voices.map(v=>'<option value="'+escapeText(v.id)+'" '+(p[role]===v.id?'selected':'')+'>'+escapeText(v.name)+' · '+escapeText(v.lang)+'</option>').join('')+'</select></label>'+btn('sample','Hear '+role,role,'wide',!A.available().voice||p.muted||!p.voice)).join('')
}

const tradeBadge='<b class="badge" style="--fc:#11615e">旅</b>';
function itinerary(m){
  const place=p=>p.id!=null?s.factions[p.owner].ruler+' · '+compact(p.troops)+' troops':p.kind==='market'?'Market':p.kind==='pasture'?'Pasture':'Waypoint';
  return section('Outward journey · ~'+num(m.distance)+' km')+
    note('Select a stop to find it on the map. Distances are approximate. The journey time includes exchanges and the return trip.')+
    '<div class="itinerary">'+m.path.map((p,i)=>btn('stop',
      '<span>'+p.name+'<small>'+place(p)+'</small></span><em>'+(i?num(V.km(m.path[i-1],p))+' km':'Start')+'</em>',
      m.id+'/'+p.name,'row'+(m.districts.includes(p)?' destination':''))).join('')+'</div>'
}
function goal(f){
  if(!f)return '';
  const {held,complete,missing}=E.unification(s,f.id);
  return '<div class="heartland"><strong>Unify China · '+held+' / 41 cities</strong>'+
    (complete?note('You hold all 41 traditional cities. The final chronicle will record your other holdings and net gains.')+
      (s.result?btn('end','View outcome','','wide primary'):btn('finish','End campaign','','wide primary')):
      '<details><summary>Find the remaining '+missing.length+(missing.length===1?' city':' cities')+' on the map</summary><div>'+
        missing.map(c=>btn('locate',c.name,c.id)).join('')+'</div></details>')+'</div>';
}
function elapsedTime(){
  const {days,years,months,remainder}=E.campaignLength(s);
  const pair=(n,label)=>num(n)+' '+label+(n===1?'':'s');
  const parts=[years&&pair(years,'year'),months&&pair(months,'month'),remainder&&pair(remainder,'day')].filter(Boolean);
  const final=parts.pop();
  const calendar=parts.length?parts.join(', ')+' and '+final:final;
  return {calendar:calendar||'The opening day',days:pair(days,'day')};
}
function register(f){
  const result=E.unification(s,f.id);
  const own=s.cities.filter(c=>c.owner===f.id);
  const start=f.founder||W.scenarios[s.scenario].factions[f.id].ruler;
  const otherStart=own.filter(c=>!c.core&&c.origin===f.id).length;
  const list=(title,places)=>!places.length?'':section(title+' · '+places.length)+
    places.sort((a,b)=>a.name.localeCompare(b.name)).map(c=>{
      const initial=W.scenarios[s.scenario].factions[c.origin]?.ruler;
      const now=s.factions[c.owner];
      return row('city',c.id,c.name,'At the start · '+(initial||'Unknown'),badge(now),now.ruler)
    }).join('');
  return intro(f,result.total+' districts at the close of the campaign')+
    note(start+' began with '+result.starting+' districts. The following counts use ownership on the first and last days. A district taken twice counts once.')+
    stats([['At the start',result.starting],['New holdings',result.gained],['Starting land lost',result.lost],['At the end',result.total]])+
    note(result.starting+' + '+result.gained+' − '+result.lost+' = '+result.total+' districts.')+
    (result.extra?note('Of the '+result.extra+' other '+(result.extra===1?'district':'districts')+', your court held '+otherStart+' at the start and gained '+(result.extra-otherStart)+' during the campaign.'):'')+
    list('Traditional cities',own.filter(c=>c.core))+
    list('Other districts',own.filter(c=>!c.core))+
    list('Starting districts lost',s.cities.filter(c=>c.origin===f.id&&c.owner!==f.id));
}
function triumph(f){
  const {extra,name,seal,starting,total,net,after}=E.unification(s,f.id);
  const time=elapsedTime(),done=Object.keys(s.voyages?.done||{}).length;
  const won=f.united;
  // Older campaigns can still identify the last city in the surviving reports.
  const day=won?.day??s.events.find(e=>e.type==='mandate'&&e.owner===f.id&&e.text.includes('holds all 41'))?.day;
  const last=won?.last??s.captures.find(e=>e.day===day&&e.owner===f.id&&s.cities[e.city]?.core)?.city;
  const place=s.cities[last]?.name;
  const founder=won?.ruler||f.ruler;
  const record=(place?'With '+place+' secured, ':'')+founder+' reunited China under '+name+'.';
  const outer=s.cities.filter(c=>c.owner===f.id&&!c.core&&c.origin!==f.id).slice(-2);
  const honour=total===s.cities.length?'Every district on the map came under one banner.':
    after?'After unification, '+after+' more district'+(after===1?' joined':'s joined')+' the realm.':
    outer.length?'Your banner also flew over '+outer.map(c=>c.name).join(' and ')+'.':
    extra?'The court kept its lands beyond the traditional cities.':'';
  const balance=net===0?'No net change':net>0?'Net gain '+num(net):'Net loss '+num(-net);
  const portrait=avatar(f),stamp='<b class="royal-seal" lang="zh">'+seal+'</b>';
  const particles=(n,kind)=>'<div class="'+kind+'" aria-hidden="true">'+Array.from({length:n},(_,i)=>
    '<i style="--x:'+((i*37)%99)+'%;--delay:'+((i*73)%2800)+'ms;--drift:'+((i*97)%139-69)+'px;--tilt:'+((i*41)%178)+'deg"></i>').join('')+'</div>';
  const dateLine=date()+' CE';
  return '<article class="triumph"><div class="tableau" aria-live="polite">'+
    '<section class="scene capital">'+particles(41,'lights')+
      '<div class="edict"><small>'+dateLine+'</small>'+stamp+'<h2>China is reunited</h2></div>'+
      '<div class="scene-caption"><strong>'+name+'</strong><span>After '+time.days+' of campaigning, you brought all 41 cities together.</span>'+
      '<span>'+time.calendar+'</span></div></section>'+
    '<section class="scene homage">'+particles(65,'leaves')+
      '<div class="laurel">'+portrait+'<h2>'+f.ruler+'</h2></div>'+
      '<div class="scene-caption"><strong>The people give thanks</strong><span>As the court bows before '+f.ruler+', families fill the streets to welcome the soldiers home.</span></div></section>'+
    '<section class="scene annals" aria-label="Imperial annals" tabindex="0"><div class="volume">'+
      '<div class="leaf title-leaf"><small>Imperial annals</small>'+portrait+'<h2>'+f.ruler+'</h2>'+
      '<div class="dynasty">'+stamp+'<strong>'+name+'</strong></div><time>'+dateLine+'</time></div>'+
      '<div class="leaf record-leaf"><h3>Peace restored</h3>'+
      '<p class="inscription">'+record+' '+honour+'</p>'+
      '<p class="legacy">Two thousand years later, readers still turn to this page to learn who ended the wars.</p>'+
      '<div class="duration"><strong>'+time.days+'</strong><span>'+time.calendar+'</span></div>'+
      '<div class="account"><strong>'+total+' districts</strong>'+
      '<span>41 traditional cities'+(extra?' and '+extra+' other district'+(extra===1?'':'s'):'')+'</span>'+
      '<span>Began with '+starting+' · '+balance+'</span>'+
      '<span>'+num(f.population)+' people · '+done+' expedition'+(done===1?'':'s')+'</span></div>'+
      btn('register','District register',f.id,'register-link')+'</div></div></section></div>'+
    '<nav class="chapters" aria-label="Victory scenes">'+['Unification','Homage','Annals'].map((t,i)=>btn('chapter',t,i)).join('')+
      '<button data-do="pauseFilm" aria-label="Pause ending">'+icon('pause')+'</button></nav></article>';
}
let film=null;
function chapter(index,play=false){
  const reel=body.querySelector('.triumph');
  if(!reel)return;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  reel.classList.toggle('manual',!play);
  film={reel,index,playing:play&&index<2,elapsed:0,still};
  reel.querySelectorAll('.scene').forEach((el,i)=>{
    el.classList.toggle('shown',index===i);
    el.inert=index!==i;
    el.setAttribute('aria-hidden',String(index!==i));
    if(i===index)el.scrollTop=0
  });
  reel.querySelectorAll('[data-do=chapter]').forEach((el,i)=>el.setAttribute('aria-pressed',String(index===i)));
  reel.style.setProperty('--progress',index===2||!play?'100%':'0%');
  filmControls();
}
function filmControls(){
  const {reel,index,playing}=film;
  reel.classList.toggle('paused',!playing&&index<2);
  const b=reel.querySelector('[data-do=pauseFilm]');
  b.innerHTML=icon(playing?'pause':'play');
  b.setAttribute('aria-label',playing?'Pause ending':index===2?'Replay ending':'Resume ending');
}
function advanceFilm(delta){
  if(!film||!film.playing||document.hidden||!panel.open||page!=='end')return;
  film.elapsed+=delta;
  const progress=film.elapsed/[4.8,6][film.index];
  if(progress>=1)chapter(film.index+1,true);
  else if(!film.still)film.reel.style.setProperty('--progress',(progress*100).toFixed(1)+'%');
}
function render(keep=false){
  const old=keep?body.scrollTop:0, f=me(), id=Number(param);
  let title='',html='',buttons='';
  const done=btn('close','Map','','primary');
  const missionList=()=>V.list(s).map(m=>row('voyage',m.id,m.region,m.sites.map(p=>p.name).join(' · '),tradeBadge,m.status==='active'?m.remaining+' days':cap(m.status))).join('');
  switch(page){
    case 'menu':
      title='Council menu';
      html='<div class="orn">ATTK III</div>'+note(W.scenarios[s.scenario].name+' · '+date()+' CE')+
        (f&&E.unification(s)?.complete?(s.result?btn('end','View outcome','','wide'):btn('finish','End campaign · China united','','wide primary')):'')+
        btn('switch','Switch ruler','','wide primary')+btn('new','New campaign','','wide')+
        btn('slots','Save or load','','wide')+btn('audio','Music, voices and sound','','wide')+btn('guide','How to play','','wide')+btn('history','History and sources','','wide')+
        (s.legacyOpening?note('This save keeps the old deployment. Start a new campaign to use the revised opening.'):'')+
        (s.cities.length<W.cities.length?note('This campaign keeps its original roads and '+s.cities.length+' districts. A new campaign uses the expanded map of '+W.cities.length+' districts.'):'')+
        note(priorAwake?'Screen during play · '+priorAwake:'Screen · '+screenStatus())+note(storeOK?'Progress saves on this device.':'Storage unavailable. Progress lasts until this page closes.');
      buttons=done;break;
    case 'switch':
    case 'new':{
      const fresh=page==='new',opening=W.scenarios[scenario],world=fresh?opening:s;
      const courts=world.factions.map((a,id)=>fresh?{...a,id,capital:opening.capitals[id],
        cities:opening.owners.filter(owner=>owner===id).length}:a).filter(a=>a.cities);
      const g=courts.find(a=>a.id===selection);
      const openingTroops=fresh&&g?W.cities.reduce((n,c,i)=>n+(opening.owners[i]===g.id?c.troops:0),0):0;
      title=fresh?'New campaign':'Switch ruler';
      html=(fresh?scenarioPicker(opening):'<div class="orn">'+date()+' CE · Day '+(Math.floor(s.day)+1)+'</div>')+
        (!fresh&&!started?btn('new','Choose a starting year','','wide'):'')+
        note(fresh?(started?'Your current game will be saved in Previous campaign.':'Choose a ruler for the opening campaign.'):
          'Keep the current date, armies and orders. Changing rulers or observing resets diplomacy and battle decisions to Auto.')+
        (g?intro(g,g.name+' · '+g.cities+(g.cities===1?' city':' cities')+' · '+g.officers.length+' officers')+
          (fresh?note('Opening estimate · '+num(openingTroops)+' soldiers · '+num(4*openingTroops)+' farmers')+note(g.note):note('Capital · '+s.cities[g.capital].name+' · '+num(g.troops)+' troops · '+num(g.farmers)+' farmers')):
          '<p>Watch all '+courts.length+' courts. Their councils make every decision.</p>')+
        (fresh?section('Computer rulers')+
          group('councils',{dynamic:'Dynamic',classic:'Classic'},newAI)+
          note(newAI==='dynamic'?'Rulers coordinate attacks, supply separate armies and contest the mandate. Observe all powers to see their plans in Strategy.':
            'Use the original council rules for this campaign.')+
          note('Both modes apply succession loyalty. An officer can defect, declare independence or depose a weak heir.'):'')+
        btn('choose','Observe all powers',-1,'wide '+(selection<0?'active':''))+
        [false,true].map(frontier=>{
          const group=courts.filter(a=>{const h=a.house??a.id;return (h>=9&&h!==21)===frontier});
          return group.length?section(frontier?'Frontier & island courts':'Mainland courts')+'<div class="grid">'+group.map(a=>
            btn('choose',avatar(a)+'<span>'+a.ruler+'<small>'+(fresh?W:s).cities[a.capital].name+'</small></span>',a.id,a.id===selection?'active':'')
          ).join('')+'</div>':''
        }).join('');
      buttons=btn('launch',fresh?'Start new campaign':!g?'Observe all powers':'Lead '+g.ruler,'','primary');break
    }
    case 'slots':{
      title='Saves';html=note('These saves stay in this browser. Loading a campaign pauses the clock.');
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
      html=section('Set a direction')+'<p>Tap the portrait to change rulers or observe the current campaign. Use New campaign to choose a starting year and ruler. Press play to run the clock. Use Strategy to direct spending, battles and diplomacy.</p>'+
        note('The clock keeps moving while you read reports. Press pause first to deliberate. Each second represents two days at normal speed. Tap the speed to cycle through 1×, 3×, 8× and 20×.')+
        section('Follow the campaign')+'<p>Drag the map and pinch to zoom. Select a city to inspect its garrison and roads or a marching force to follow its campaign. Zoom in for more city names.</p>'+
        section('Farms and households')+note('Each court starts with four farmers per soldier. Four farmers normally grow eight portions a day. They eat four and one soldier eats two. The two portions left can feed children or go into storage. One grain holds 400 portions.')+
        note('Children eat one portion and begin work at ten. Workers leave the rolls at fifty. Each couple can have 5–10 children over 20 years if food allows. Farmers need land to work. Children also need a share of the stored grain. Each March the rolls update. Only adults aged 18 or older can enlist.')+
        note('A levy takes workers off the land. The council keeps more than four farmers per soldier when recruiting. Prosperity, irrigation and Farming increase the harvest. Capture a city to gain its households and fields.')+
        section('Succession and loyalty')+note('When a ruler dies, each officer loses loyalty. A weak heir can cause a larger loss. Open Strategy to see who is at risk. Nominate a district officer for a reward before the review in 30 days.')+
        note('An officer below 65 loyalty can challenge the heir. A provincial leader may take the local garrison independent. A senior officer in the capital may depose the heir. Officers below 50 may defect to a neighbour. You keep control of your court after a coup.')+
        section('Joint campaigns')+note('Allies and pact partners can choose separate targets. The longer march usually starts first, after 14 days. A rival close to victory can prompt an earlier start. Each army still needs supplies and permission to attack. A truce can cancel the plan.')+
        note('A well supplied court can muster up to three armies at different bases. After a year without a territorial gain, large courts look for another route or a rival willing to submit.')+
        section('Armies and supplies')+note('Offensives require more than four 30-day months of local grain, a commander, sufficient pay and favourable strength. Short raids and defensive interceptions use separate limits. Open a city report to check readiness.')+note('The ruler and threatened fronts hold the main armies. Most towns keep small guards. Officers muster troops, transport pay and send grain to supply a campaign.')+
        note('Active fronts aim for 165 days of grain. Convoys also cover consumption on the way. The next delivery appears in the city report. An army at the walls can receive grain from several depots.')+
        note('Shortages can lead to desertion and unrest. Opening battle estimates compare the two forces. Sorties and ambushes use their own chances. When a side loses with odds above 70%, the Chronicle adds a fictional account.')+
        note('Realm totals include garrisons, marching troops and armies in combat. Besieging armies use 35% more grain while cutting relief. The Grain layer includes the food needed by local households.')+
        note('Attackers size the column for defenders, nearby relief, terrain and walls. They leave stores at home and pack for the march, a long siege and the first weeks of occupation.')+
        section('District orders')+note('Open a city you control to choose a monthly project and reward policy. Governors act automatically. Irrigation improves harvests. Dikes reduce flood damage along coasts and rivers. Commanders train smaller garrisons faster. Merchants offer up to 100 lots of 100 weapons each month they visit.')+
        note('Officers lose loyalty after defeats, shortages and lost postings. A subordinate below 25 may desert. Below 20 they defect if a neighbouring enemy offers refuge. At zero they leave even without a rival. A departing commander leaves the army with an acting captain. Chronicle → Officers records personnel changes.')+
        section('Battle plans')+note('In Strategy or Armies, set Battle decisions to Ask me to issue orders at first contact. The clock also pauses for each battle result involving your court. Press Resume after reading it. Auto follows your standing plan.')+
        note('On the road, Rush disrupts a siege, Siege pins down reserves and Reserve counters a rush.')+
        note('At a fort, Adapt chooses Rush at the displayed threshold of 2–3 attackers per defender. Stronger walls raise it. Below it, commanders choose Siege. Defenders Fortify unless a sortie has at least a 70% chance of success.')+
        note('When a smaller force besieges fortified defenders, both wait. The city has no harvest or market purchases. Grain convoys extend its supplies. Reinforcements can lift the siege. If the garrison runs out of grain first, it surrenders. If the attackers run out, they withdraw.')+
        note('Officers check the return journey and home stores before marching. Depots can send supplies or troops directly to a siege camp. Adapt switches to Rush when the army reaches the threshold. After a failed siege, commanders wait a year before trying the same fort. They can lift an inconclusive siege after a year when the defenders still have more days of food.')+
        section('Envoys')+note('Choose Ask me in Diplomacy for proposals and foreign decisions affecting your court. Read each outcome and press Resume to continue. Switching rulers resets both diplomacy and battle decisions to Auto.')+
        note('When allies join a defensive war, separate peace needs more than 180 days without fighting on that front or a decisive victory. In this game a decisive defeat means losing at least 1,000 troops, 40% of the force and three times the victor’s losses.')+
        section('Map layers')+note('In Provinces, gold borders separate powers and dotted lines divide districts. Tap a district to inspect its seat. The crosshair returns to headquarters.')+
        note('Armies and supplies travel between bannered districts. Teal routes connect markets and waypoints through intermediaries. Open Expeditions to trace a journey. Every district with a banner can change hands. Unfortified waypoints have no garrison.')+
        note('Tents mark assembly points. Riders carry officers, soldiers march under banners, and carts carry grain and pay. Tap crossed swords for the two battle plans, losses and morale.')+
        section('Ambush')+note('Choose Ask me to see both commanders’ intelligence and the chance of springing a trap. A lead of 10, 20 or 40 points raises its reach from 1:2 to 1:3, 1:5 or 1:10. Under Outmatched attacks, Seek ambush lets a smaller army march when the intelligence gap favours it. Read the losses before committing. Failure can cost the city.')+
        section('Frontier raids')+note('Some courts send raiders when they lack the strength to occupy a city. Intercept them or defend the gates. Survivors can carry gold and grain home after three days. A truce stops the raids. If you lead a raiding court, choose Raid under Outmatched attacks to authorize them.')+
        section('Unify China')+note('Hold the 41 traditional cities to earn the ending. Realm lists the cities still outside your control. Choose Continue to explore farther, then End campaign in the council menu while you still hold all 41.')+
        section('Secure the mandate')+'<p>Hold '+Math.ceil(s.cities.length*2/3)+' of '+s.cities.length+' districts for 90 consecutive days or unify the map outright. After the mandate you can continue to unification. If your court falls, you can observe the remaining powers.</p>'+
        note('Food and gold are stored locally. A large treasury cannot rescue an isolated army until a convoy arrives. Officers split between leading troops and governing cities. A skilled officer in the field cannot also run a district.');
      buttons=btn('history','History')+done;break;
    case 'history':
      title='History and sources';
      html=section(W.scenarios[s.scenario].name+' · '+s.year)+note(W.scenarios[s.scenario].summary)+
        section('Campaigns')+note('Each spring opening places the armies and courts before the main campaign. The same district names, approximate manpower and resources are used throughout. Some frontier rulers represent their communities across several decades. Portraits are artistic reconstructions.')+
        [[6,'Yuan Shao at Guandu'],[36,'Guan Yu and the northern armies'],[1,'The western coalition'],[32,'Liu Bei and the division of Jing'],[58,'Lu Xun at Yiling'],[35,'The northern expeditions'],[49,'The Shi family in Jiaozhi']].map(([n,label])=>
          '<p><a href="https://zh.wikisource.org/wiki/三國志/卷'+String(n).padStart(2,'0')+'" target="_blank" rel="noopener">Sanguozhi · '+label+'</a></p>').join('')+
        section('Before Red Cliffs · 208')+W.method.map(t=>'<p>'+t+'</p>').join('')+
        section('Reading the map')+note('The court at Xu and Cao Cao’s headquarters at Ye serve different purposes. Liu Bei’s banner marks his command under Liu Biao. Ma Teng and Han Sui share a western coalition in this model.')+
        note('The relief is painted and the shoreline simplified. The map projects approximate site coordinates. Province lines divide land between nearby seats and update with control. They are estimates of each city’s reach. The Hexi markets and Loulan in the Shanshan region trade through local intermediaries. Some stops represent archaeological sites or seasonal ranges. Missions and precise itineraries are fictional.')+
        section('Frontier courts')+note('The Wa, Han and Xianbei accounts describe polities across several decades. Groupings, officers known only by title, the site of Himiko’s court and the identity of the island raiders are scenario choices.')+
        '<p><a href="https://zh.wikisource.org/wiki/三國志/卷30" target="_blank" rel="noopener">Sanguozhi · Peoples beyond the frontiers</a></p><p><a href="https://db.history.go.kr/ancient/level.do?levelId=sg_002r_0040_0170" target="_blank" rel="noopener">Samguk Sagi · I-eum resists a Wa incursion, 208</a></p>'+
        section('At the walls')+note('The 2–3× threshold is a campaign rule. Cao Cao describes besieging Xiapi with twice the enemy’s strength. Du Mu credits divisions among the defenders. At Qushan, the garrisons surrendered after their supply routes were cut and relief withdrew.')+
        '<p><a href="https://zh.wikisource.org/zh/十一家注孫子/卷上#謀攻篇" target="_blank" rel="noopener">Sunzi · Cao Cao and Du Mu on Xiapi</a></p><p><a href="https://zh.wikisource.org/zh-hant/三國志/卷22" target="_blank" rel="noopener">Sanguozhi · Chen Tai at Qushan</a></p>'+
        section('Records and estimates')+note('A 360-day year keeps seasons consistent. The opening troops include reserves and local garrisons. Gold and grain are simulation units. Treat the ratings as estimates of relative capacity.')+
        note('The army figures are estimates for spring 208. Later accounts place 150,000–160,000 northern troops on campaign and 30,000 in Sun Quan’s first contingent. They cover only part of each command. The household ratios and life cycle are game rules.')+
        note('Han banners show family names. Frontier seals can identify a polity when a ruler’s name is unknown. Different colours distinguish the three Liu courts. The conditions for separate peace are campaign rules.')+
        note('At Guandu, Cao Cao faced shortages after months of fighting. Zhou Yu and Cao Ren faced each other at Jiangling for over a year. Zhuge Liang later put troops to work growing food at Wuzhang. Six months is a planning period in this game.')+
        '<p><a href="https://zh.wikisource.org/wiki/三國志/卷35" target="_blank" rel="noopener">Sanguozhi · Zhuge Liang at Wuzhang</a></p><p><a href="https://zh.wikisource.org/wiki/三國志/卷28" target="_blank" rel="noopener">Sanguozhi · Deng Ai’s military farms</a></p>'+
        '<p><a href="https://zh.wikisource.org/wiki/三國志/卷47" target="_blank" rel="noopener">Sanguozhi · Sun Quan and Huang Zu</a></p><p><a href="https://zh.wikisource.org/wiki/三國志/卷01" target="_blank" rel="noopener">Sanguozhi · Cao Cao’s southern campaign</a></p>'+
        '<p><a href="https://zh.wikisource.org/wiki/後漢書/卷113" target="_blank" rel="noopener">Hou Hanshu · Administrative geography</a></p><p><a href="https://zh.wikisource.org/wiki/三國志/卷54" target="_blank" rel="noopener">Sanguozhi · Zhou Yu and the river campaign</a></p><p><a href="https://hdl.handle.net/1885/148674" target="_blank" rel="noopener">Rafe de Crespigny · Generals of the South</a></p>'+note('Each expedition lists its geographic and archaeological sources.');
      buttons=done;break;
    case 'audio':title='Audio';html=soundPanel();buttons=done;break;
    case 'realm':{
      title=f?f.name:'All realms';
      html=(f?intro(f,'Headquarters · '+(s.cities[f.capital]?.name||'Lost'))+position(f)+
        successionReport(f)+goal(f)+note(s.mandate!=null?'Unification · Control all '+s.cities.length+' districts.':'Mandate · Hold '+s.required+' districts for 90 days. Current streak '+Math.floor(f.holdDays)+' days.'):'')+
        group('tab',{cities:'Districts',officers:'Officers',all:'All cities'},tab)+
        (f&&tab==='cities'?rationReport(f)+section('Districts'):'')+realmList(tab==='all'?null:f);
      buttons=btn('relations','Powers')+done;break
    }
    case 'district':{
      title='District orders';
      html=districtPanel(s.cities[id]);buttons=btn('back','City report')+done;break
    }
    case 'city':{
      const c=s.cities[id];title=c.name;
      html=cityStats(c);
      buttons=btn('locate','Centre map',id)+btn(c.owner===s.player?'strategy':'rival',c.owner===s.player?'Strategy':s.factions[c.owner].ruler,c.owner,'primary');break
    }
    case 'offer':{
      const q=s.pending,opponent=s.factions[q.other];
      if(q.kind==='report'){
        const battle=q.channel==='battle',place=s.cities[q.city];
        title=battle?'Battle result':'Diplomatic report';
        const standing=battle?'Opponent'+(place?' · '+place.name:''):status(opponent,f);
        const more=s.offers.filter(item=>item.kind==='report').length;
        html='<div class="orn">'+date(q.day)+' · Paused</div>'+
          intro(opponent,standing)+
          '<article class="dispatch">'+section(escapeText(q.headline))+
          q.lines.map(line=>'<p>'+escapeText(line)+'</p>').join('')+'</article>'+
          (more?note(more+' more report'+(more===1?'':'s')+' to read.'):'');
        buttons=btn('resume','Resume','','primary');break
      }
      if(q.kind==='battle'){
        ({title,html,buttons}=battleCouncil(q));break
      }
      title='Envoys';
      html='<div class="orn">'+date()+' · Paused</div>'+intro(opponent,status(opponent,f))+
        section(q.title)+'<p>'+q.text+'</p>'+
        '<p class="advice">Council advice · '+(q.recommended?q.accept:q.decline)+'</p>';
      buttons=btn('answer',q.decline,'no')+btn('answer',q.accept,'yes','primary');break
    }
    case 'relations':
      title='Diplomacy';
      html=(f&&!s.result?section('Diplomatic decisions')+
        group('autoDiplomacy',{on:'Auto',off:'Ask me'},s.autoDiplomacy?'on':'off')+
        note(s.autoDiplomacy?'The council answers proposals and records its decisions in Chronicle.':'Time pauses for proposals and foreign decisions affecting your court, even when no reply is needed. Press Resume after each report.'):
        note('Select a ruler to see their alliances and wars.'))+
        [...s.factions].sort((a,b)=>b.cities-a.cities||b.troops-a.troops).map(g=>row(g===f?'realm':'rival',g.id,g.ruler,g.cities+' cities · '+compact(g.troops)+' troops',avatar(g),g.cities?(g===f?'Your court':f?status(g,f):g.wars.length?g.wars.length+(g.wars.length===1?' war':' wars'):'At peace'):'Fallen')).join('');
      buttons=btn('treaties','Treaties')+done;break;
    case 'rival':{
      const g=s.factions[id];title=g.name;
      html=intro(g,g.cities?status(g,f)+(f?' · Relations '+Math.round(f.relations[id]):''):'Fallen')+
        (g.parent!=null?note('Independent command founded by '+g.founder+' after a revolt in '+s.factions[g.parent].name+'.'):
          note('Opening position · '+g.note))+position(g)+successionReport(g)+councilReport(g)+
        (g.cities?['wars','allies','pacts'].map((key,i)=>g[key].length?section(['At war','Allied','Safe passage'][i])+note(g[key].map(n=>s.factions[n].ruler).join(' · ')):'').join(''):'');
      if(f&&g!==f&&g.cities&&!s.result){
        const w=E.peaceLock(s,f.id,id);
        html+=section('Standing instructions')+group('stance',{auto:'Council',peace:'Peace',war:'War'},f.stances[id],w?'peace':'')+
          (w?note('Defensive war · '+w.members.map(i=>s.factions[i].ruler).join(' and ')+' against '+s.factions[w.enemy].ruler+'. '+
            'Separate peace needs a decisive victory or more than 180 days without fighting. Quiet for '+Math.floor(s.day-w.last)+' days.'):
          note('Peace stops new attacks and sends envoys. War breaks agreements immediately. Commanders attack when supplied, even under Hold.'))+
          btn('focus',f.target===id?'Clear priority':'Make priority rival',id,'wide')
      }
      if(g.cities)html+=farmLedger(g);
      html+=section('Territory')+s.cities.filter(c=>c.owner===id).map(c=>row('city',c.id,c.name,c.governor,portrait(g,c.governor),num(c.troops))).join('');
      buttons=g.cities?btn('locate','Locate headquarters',g.capital,'primary'):done;break
    }
    case 'strategy':
      title='Strategy';
      if(!f||s.result){
        html=note(s.result?'Campaign complete.':s.ai==='classic'?'Classic councils direct each realm.':
          'Select a ruler to inspect their strategy and court memory.')+
          s.factions.filter(a=>a.cities).map(g=>row('rival',g.id,g.ruler,
            s.player<0 && E.dynamic(s,g) && g.council?E.profile(g.ruler).style+' · '+escapeText(g.council.intent):
            cap(g.policy)+' · '+cap(g.posture)+' · '+cap(g.diplomacy),avatar(g))).join('');
        buttons=done;break
      }
      html=successionReport(f)+note('Standing instructions take effect immediately. Governors choose projects and commanders decide when to march.')+strategic(f);
      buttons=btn('world','Expeditions')+btn('apply',running?'Map':started?'Resume':'Begin','','primary');break;
    case 'armies':{
      title='Armies';
      const units=s.forces.filter(u=>!f||side==='all'||u.owner===f.id||u.enemy===f.id);
      const muster=s.factions.filter(g=>g.cities&&(!f||side==='all'||g===f)).map(fronts).join('');
      const deployed=units.filter(engaged),moving=units.filter(u=>!engaged(u));
      html=(f?group('side',{all:'All powers',own:'Our fronts'},side):'')+
        (f&&!s.result?btn('plans','Battle decisions · '+(s.autoBattle?'Auto':'Ask me'),'','wide'):'')+
        (deployed.length?section('In battle')+deployed.map(forceRow).join(''):'')+
        (muster?section('Assembly points')+muster:'')+
        (moving.length?section('On the road')+moving.map(forceRow).join(''):!units.length?note('No forces on the road. Garrisons are training and building reserves.'):'')+
        section('Military strength')+[...s.factions].filter(g=>g.cities).sort((a,b)=>b.troops-a.troops).map(g=>row(g===f?'realm':'rival',g.id,g.ruler,g.officers.length+' officers · '+g.cities+' cities',badge(g),num(g.troops))).join('');
      buttons=done;break
    }
    case 'force':{
      const u=s.forces.find(n=>n.id===id);
      title=u?(u.leader==='Quartermaster'?'Supply train':u.leader):'March ended';
      if(!u){html=note('The force has left the field. Its latest report is in the Chronicle.');buttons=btn('log','Chronicle')+done;break}
      const a=s.cities[u.from],b=s.cities[u.to],dest=s.cities[u.destination]||b;
      const eta=Math.ceil((u.arrival??u.started+u.duration)-s.day);
      const commander=s.factions[u.owner].officers.find(o=>o.force===u.id);
      html=(commander?'<div class="intro">'+portrait(s.factions[u.owner],commander.name)+'<div><h3>'+commander.name+'</h3><small>Command '+commander.command+' · Intelligence '+commander.intelligence+'</small></div></div>':'')+section(u.campId!=null?'Support for the siege of '+dest.name:u.raid&&u.kind==='attack'?'Raid':u.kind==='reinforce'&&!u.troops?'Officer transfer':kind[u.kind])+
        (u.raid&&u.kind==='attack'?note('Raiders target gold and grain. They will withdraw after three days at the gates or sooner if the garrison breaks.'):'')+
        note(s.factions[u.owner].ruler+' · '+a.name+' → '+b.name+(dest===b?'':' → '+dest.name))+
        (engaged(u)?campaignBrief(u):'<meter value="'+u.progress+'" max="1"></meter>'+note(Math.max(0,eta)+' days to arrival')+
          (f&&u.kind==='attack'&&[u.owner,u.enemy].includes(f.id)?btn('plans','Review battle plan','','wide'):''))+
        (u.troops?stats([['Troops',num(u.troops)],['Grain',num(u.food)],['Gold',num(u.gold)],['Morale',num(u.morale)],['Officer',u.leader],['Rations',rations(u)+' days'],['Training',num(u.training)+'%'],['Equipped',num(100*E.coverage(u))+'%']])+
          note(rate(E.dailyGrain(u))+' grain a day'+(u.phase==='battle'&&u.plan==='siege'?' including the 35% siege cost.':'.')):
         u.kind==='commission'?note(u.leader+' is taking up a new post.'):stats([['Grain',num(u.food)],['Gold',num(u.gold)]]))+
        (commander?note(commander.name+' · Command '+commander.command+' · Int. '+commander.intelligence+' · '+loyalty(commander)):'')+
        section('Destination')+row('city',dest.id,dest.name,dest.governor,badge(s.factions[dest.owner]),num(dest.troops)+' troops');
      buttons=btn('track',engaged(u)?'Show battle':'Show route',u.id,'primary');break
    }
    case 'log':{
      title='Chronicle';html=chronicle();buttons=done;break
    }
    case 'world':
      title='Expeditions';
      html='<canvas id="overview" aria-label="Tap to travel to a region"></canvas>'+note('Tap the map to travel. All '+s.cities.length+' bannered districts are open to conquest. Teal routes carry merchants across borders.')+missionList();
      buttons=btn('layer','Map layers')+done;break;
    case 'voyage':{
      const m=V.list(s)[id];title=m.region;
      html=section(m.name)+'<p>'+m.story+'</p>'+note(m.benefit)+stats([['Gold',num(m.cost.gold)],['Grain',num(m.cost.food)],['Journey',m.days+' days'],['Status',cap(m.status)]])+
        (m.status==='active'?'<meter value="'+m.progress+'" max="1"></meter>'+note(m.remaining+' days left'):'')+note(m.reason)+
        btn('itinerary','Show entire route · ~'+num(m.distance)+' km out',id,'wide')+note(m.context)+
        m.sites.map((site,i)=>{
          const c=m.districts[i],owner=s.factions[c.owner];
          return section(site.name)+(owner?row('city',c.id,owner.ruler,owner.name+' · '+num(c.troops)+' troops',badge(owner),'City report'):'')+note(site.note)+'<small>'+site.lat.toFixed(2)+'° N, '+site.lon.toFixed(2)+'° E · <a target="_blank" rel="noopener" href="'+site.source+'">Source</a></small>'+btn('visit','Show on map',id*2+i,'wide')
        }).join('')+itinerary(m);
      buttons=btn('world','All routes')+(m.status==='ready'?btn('send','Send envoys',id,'primary'):done);break
    }
    case 'layer':
      title='Map layers';
      html=[['terrain','Terrain','Cities, military roads and teal trade routes'],['powers','Provinces','Gold frontiers, dotted districts and capital seals'],['arms','Garrisons','Compare troops stationed in each city'],['stores','Grain','Days of food held in reserve']].map(([k,t,h])=>btn('maplayer','<span>'+t+'<small>'+h+'</small></span>'+(k===map.layer?icon('check'):''),k,'row')).join('')+
        section('Standards')+'<div class="grid">'+s.factions.filter(g=>g.cities).map(g=>btn('locate',badge(g)+g.ruler,g.capital)).join('')+'</div>';buttons=done;break;
    case 'register':{
      title='District register';html=register(s.factions[id]);buttons=btn('back','Return to the annals','','primary');break
    }
    case 'end':{
      const win=s.factions[s.result?.winner];
      if(win && (s.result.reason==='celebrated'||s.result.reason==='unified'&&win===f)){
        title='The final chronicle';
        html=triumph(win);
        buttons=btn('replay','Replay')+btn('log','Chronicle')+btn('new','New campaign','','primary');
        break
      }
      if(win && s.result.reason==='heartland'){
        title='The 41 cities';
        html=intro(win,win.cities+' districts · '+date()+' CE')+
          section('China is united')+note('Your court holds all 41 traditional cities. End the campaign to see your victory, or continue beyond the frontier. You can finish later from Realm or the council menu while you hold all 41.');
        buttons=btn('continue','Continue')+btn('finish','End campaign','','primary');
        break
      }
      title=win?(win===f?'Mandate won':'New mandate'):'Court fallen';
      const ambush=s.events.find(e=>e.day===s.day&&e.ambush&&e.owner===s.player);
      html=(ambush?note(ambush.text):'')+(win?intro(win,win.cities+' districts · '+date()+' CE'):'')+'<p>'+(win?win.ruler+(s.result.reason==='unified'?' has unified every district.':' held at least '+s.required+' districts for 90 consecutive days.'):'Your last district has fallen after '+Math.floor(s.day)+' days.')+'</p>'+note('Expeditions completed · '+Object.keys(s.voyages?.done||{}).length+' of '+V.missions.length);
      buttons=(win===f&&E.unification(s)?.complete?btn('finish','End campaign','','primary'):btn('log','Chronicle'))+(s.result.reason==='unified'?'':btn('continue',s.result.reason==='eliminated'?'Observe':'Continue'))+btn('new','New campaign','','primary');break
    }
  }
  panel.dataset.page=page;
  panel.classList.toggle('victory',page==='end'&&html.includes('class="triumph"'));
  $('close').style.visibility=page==='offer'?'hidden':'visible';
  $('heading').textContent=title;$('back').style.visibility=stack.length?'visible':'hidden';
  if(body.innerHTML!==html)body.innerHTML=html;
  foot.innerHTML=buttons;body.scrollTop=old;
  if(panel.classList.contains('victory')){
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    chapter(still||param==='annals'?2:0,!still)
  }else film=null;
  if(page==='world')map.overview($('overview'))
}

function action(a,arg=''){
  const id=Number(arg);
  if(s.pending&&!['answer','order','resume'].includes(a))return;
  if(a==='project'&&page==='district'){
    if(E.districtOrder(s,+param,{project:arg})){A.play('seal');save()}
    render(true);return
  }
  if(a==='plans'){
    open('strategy');$('plans')?.scrollIntoView({block:'start'});return
  }
  if(a==='track'){
    const u=s.forces.find(q=>q.id===id);
    if(!u)return render();
    close();map.track(u);return
  }
  if(s.pending){
    const current=s.pending;
    const resolved=a==='resume'?E.resumeReport(s):a==='order'?E.resolveBattle(s,arg):E.resolveOffer(s,arg==='yes');
    if(!resolved)return;
    if(a==='order'&&!E.awaitingOrders(s))V.step(s);
    save();A.play('seal');
    if(s.pending){hud();open('offer','',true);return}
    if(s.result){close();open('end');return}
    const tale=s.events.find(e=>e.upset&&e.day===current.day&&current.lines?.includes(e.text));
    const reply=tale?upsetText(tale):current.kind==='report'?current.lines.at(-1):s.events[0]?.text;
    close();play(true);if(tale)announceStory(tale);lastNews=reply||'';hud();
    return
  }
  if(a==='older'){logLimit+=70;render(true);return}
  if(a==='treaties'){filter='treaty';return open('log')}
  if(a==='log')filter=me()?'own':'all';
  if(a==='autoDiplomacy'&&me()&&!s.pending){
    s.autoDiplomacy=arg==='on';
    E.log(s,'treaty',me().ruler+(s.autoDiplomacy?' delegates replies to the council.':' will receive envoys in person.'),s.player,me().capital);
    save();render(true);return
  }
  if(a==='autoBattle'&&me()&&!s.pending){
    s.autoBattle=arg==='on';
    if(s.autoBattle&&me().outmatched==='ambush')E.set(s,{outmatched:'wait'});
    E.log(s,'council',me().ruler+(s.autoBattle?' delegates battle orders to commanders.':' will issue orders at first contact.'),s.player,me().capital);
    save();render(true);return
  }
  if(a==='close')return close();
  if(a==='back')return back();
  if(a==='run'){
    if(s.result)return open('end');
    return play(!running)
  }
  if(a==='speed'){speed=speeds[(speeds.indexOf(speed)+1)%speeds.length];hud(true);return}
  if(a==='finish'){
    if(!E.finishCampaign(s))return;
    play(false);save();close();open('end');A.play('victory');A.say('victory','advisor',true);return
  }
  if(a==='chapter'&&film){chapter(id);return}
  if(a==='pauseFilm'&&film&&film.index<2){
    film.playing=!film.playing;
    if(film.playing)film.reel.classList.remove('manual');
    filmControls();return
  }
  if((a==='replay'||a==='pauseFilm')&&film){
    body.innerHTML='';param='';render();chapter(0,true);A.play('victory');return
  }
  if(a==='continue'&&E.continueCampaign(s)){
    side='all';filter=me()?'own':'all';tab='cities';
    close();play(true);save();toast(me()?'Campaign continues':'Observing all courts');return
  }
  if(a==='plus'||a==='minus'){map.zoom(a==='plus'?1.38:1/1.38);return}
  if(a==='home'){map.centre(s.cities[lead().capital]||s.cities[1]);return}
  if(a==='maplayer'){map.layer=arg;close();return}
  if(a==='locate'){close();map.centre(s.cities[id]);return}
  if(a==='itinerary'){close();map.showRoute(V.list(s)[id]);return}
  if(a==='stop'){
    const [route,name]=arg.split('/'),p=V.list(s)[+route].path.find(c=>c.name===name);
    if(p){close();map.centre(p,120,+route)}
    return
  }
  if(a==='visit'){
    const m=V.list(s)[Math.floor(id/2)],site=m.districts[id%2];close();map.centre(site,155,m.id);return
  }
  if(a==='new'||a==='switch'){
    scenario=s.scenario;
    selection=me()?.cities?s.player:(a==='new'&&me()?0:-1);
    if(page!=='menu')resumeSwitch=running||!started;
  }
  if(a==='councils' && page==='new' && (arg==='dynamic'||arg==='classic')){
    newAI=arg;render(true);return
  }
  if(a==='choose'){selection=id;render();return}
  if(a==='launch'&&page==='switch'){
    if(!E.switchRuler(s,selection))return;
    filter=me()?'own':'all';side='all';tab='cities';lastNews='';
    close();map.start();play(resumeSwitch);save();
    toast((me()?me().ruler:'Observing all courts')+' · '+date());return
  }
  if(a==='launch'&&page==='new'){
    if(started)save('previous');
    s=E.create(W,scenario,selection,Math.floor(Math.random()*4294967296),{ai:newAI});
    speed=1;started=false;filter=me()?'own':'all';tab='cities';side='all';map.layer='terrain';close();map.start();play(true);save();return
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
    s=data.s;speed=data.speed;started=true;filter=me()?'own':'all';side='all';tab='cities';
    close();map.start();play(false);save();if(s.pending)open('offer');else toast('Campaign loaded');return
  }
  if(a==='mute'){A.set({muted:!A.get().muted});hud(true);render(true);return}
  if(a==='sample'){A.say('preview',arg,true);return}
  if(a==='send'){
    const result=V.start(s,id);if(result.ok){A.play('seal');save();lastNews=result.message;close();if(!running)play(true);toast(result.message)}
    else render(true);return
  }
  if(a==='apply'){close();if(!running)play(true);return}
  if(a==='tab'||a==='filter'||a==='side'){
    if(a==='tab')tab=arg;if(a==='filter'){filter=arg;logLimit=70;}if(a==='side')side=arg;render();return
  }
  if(a==='focus'||a==='stance'||a==='outmatched'||a in policies){
    const patch=a==='stance'?{rival:Number(param),stance:arg}:a==='focus'?{target:me()?.target===id?-1:id}:{[a]:arg};
    if(E.set(s,patch)){A.play('seal');save()}
    if(s.pending)return pauseForCouncil();
    render(true);return
  }
  if(a==='menu'||a==='new'||a==='switch') {
    if(a==='menu')resumeSwitch=running||!started;
    if(running){priorAwake=screenStatus();play(false)}else priorAwake=''
  }
  if(a==='realm')tab='cities';
  
  if(a==='world'&&stack.some(item=>item[0]==='world')){while(stack.length&&page!=='world')back();return}
  open(a,arg);A.play(a==='city'?'select':'open')
}
document.addEventListener('pointerdown',()=>A.unlock(),{capture:true});
$('menu').addEventListener('click',e=>{
  e.stopPropagation();action('menu');
});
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
  if(e.target.id==='scenario' && page==='new'){
    const old=W.scenarios[scenario].factions[selection];
    const house=old?.house??selection;
    scenario=Number(e.target.value);
    if(selection>=0)selection=Math.max(0,W.scenarios[scenario].factions.findIndex((f,i)=>(f.house??i)===house));
    render();$('scenario').focus({preventScroll:true});return
  }
  const key=e.target.dataset.district;
  if(key&&page==='district'){
    const value=key==='rewardLimit'?Number(e.target.value):e.target.value;
    if(E.districtOrder(s,+param,{[key]:value})){A.play('seal');save()}
    render(true);return
  }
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
try{window.speechSynthesis?.addEventListener?.('voiceschanged',()=>{if(page==='audio')render(true)})}catch{}
A.pause(true);hud(true);map.start();if(s.pending)open('offer');requestAnimationFrame(tick);

// zhone · serve.py loads this inside the embedded game UI's private scope.
// The unmodified engine owns every game state and determines the result.
{
  const readOnly = new Set(('close back city district voyage force plans filter older stop end locate ' +
    'register chapter guide history tab relations treaties rival world side log track layer itinerary ' +
    'visit maplayer replay pauseFilm plus minus home realm armies strategy').split(' '));
  const keepReadOnly = () => {
    for (const button of document.querySelectorAll('button[data-do]')) {
      if (!readOnly.has(button.dataset.do)) button.disabled = true;
    }
    for (const control of panel.querySelectorAll('input,select')) control.disabled = true;
  };
  keepReadOnly();
  new MutationObserver(() => {
    keepReadOnly();
    if (panel.open && !s.result) window.HanBoard.onInspect?.();
  }).observe(panel, {childList:true, subtree:true, attributes:true, attributeFilter:['open']});
  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && !panel.open && !e.target.closest('button')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) window.HanBoard.onToggle?.();
    }
  }, true);

  window.HanBoard = {
    attach(state) {
      if (panel.open) close();
      s = state;
      started = true;
      running = false;
      selection = s.player;
      scenario = s.scenario;
      filter = 'own';
      tab = 'cities';
      side = 'all';
      lastNews = '';
      storyUntil = 0;
      // Use both native Ask me switches in the same order as the benchmark.
      action('autoBattle', 'off');
      action('autoDiplomacy', 'off');
      map.start();
      map.layer = 'terrain';
      map.centre(s.cities[me().capital], Math.min(93, Math.max(46, innerWidth / 11)));
      hud(true);
    },
    dismiss() { if (panel.open) close(); },
    outcome() { if (s.result) open('end', '', true); },
    draw(status, changed) {
      hud(true);
      $('date').querySelector('small').textContent = E.date(s).season + ' · ' + status;
      if (changed) {
        gameLast = performance.now();
        map.refresh();
      }
    },
    overview() {
      map.layer = 'powers';
      map.centre({lon:110.7, lat:32.7}, Math.min(39, Math.max(15, Math.min(innerWidth / 25, (innerHeight - 120) / 20))));
    }
  };
}
})();
})({getItem(){return null},setItem(){}});