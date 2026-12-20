(() => {
'use strict';
const $=id=>document.getElementById(id);
const icons={
 city:'M2 10h20M4 10V7l4 1 4-5 4 5 4-1v3M3 20V13H1m22 0h-2v7M1 21h22M6 20v-7h12v7m-8 0v-3a2 2 0 0 1 4 0v3M8 10v3m8-3v3M12 1v2',
 troops:'M4 15v-3a8 8 0 0 1 16 0v3m-18 0h20M9 5V3l3-2 3 2v2M6 16l-2 4 5 2 1-5m8-1 2 4-5 2-1-5M12 6v6M7 10l1 2m9-2-1 2M3 18l-1 1m19-1 1 1',
 grain:'M4 22 17 7m-4 5c-1-3-1-6 2-8 1 3 1 6-2 8ZM9 16c-2-3-2-6 0-8 2 3 2 5 0 8Zm-4 4c-2-2-3-5-2-8 2 2 3 4 2 8Zm7-7c3 1 6 1 8-2-2-1-5-1-8 2Zm-4 4c3 2 6 2 8 0-2-2-5-2-8 0Zm-4 4c3 2 6 2 8 0-3-2-5-2-8 0ZM17 8c-1-3 1-5 4-7 0 3-1 6-4 7Z',
 coin:'M2 11a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm2 0a7 7 0 1 1 14 0 7 7 0 1 1-14 0Zm5-2h4v4H9ZM8 21a10 10 0 0 0 13-13M19 19l-1.5-1.5m3-1.5-1.5-1m-3 6-1-2',
 swords:'M3 3l4 1 12 13-2 2L4 7ZM15 20l5-5m-2 3 4 4M3 21l5-5m-5-2 7 7M8 13l-2 2 3 3 3-3m1-6 5-5 4-1-1 4-5 5M7 7l9 9',
 shield:'M12 2c3 2 6 3 9 3 0 8-1 13-9 17C4 18 3 13 3 5c3 0 6-1 9-3Zm0 3v14c5-3 6-7 6-11l-6-3ZM6 8l4-2M6 11l4-2M7 14l3-2',
 flag:'M5 22V3m0 2c4-5 9 3 16-1l-3 5 3 5c-6 4-11-4-16 0M3 22h4M5 3V1m4 4v6m6-4 3 0',
 scroll:'M5 3h14a2 2 0 0 1 0 4h-2M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M3 19a2 2 0 0 1 2-2h12M7 7h6M7 10h6M7 13h4M19 21a2 2 0 0 0 0-4h-2',
 horse:'M4 21c3-2 5-6 5-10l-5 3-2-3 5-6V2l5 2 3-2-1 4c5 2 7 9 7 15M6 9h.5m6-1c3 2 5 6 5 10M3 21h19',
 alliance:'M2 12l4-7 5 2 3-1 5 2 3 6-4 2m-12 2-4-6m9-5-3 4 2 1 3-2 6 6-2 2-4-3m3 3-2 2-4-3m3 3-2 1-5-4',
 people:'M8 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8ZM1 21v-2a7 6 0 0 1 14 0v2m0-17a4 4 0 0 1 0 7m2 3c4 0 6 3 6 7',
 pin:'M5 10a7 7 0 0 1 14 0c0 4-7 12-7 12S5 14 5 10Zm4 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
 terrain:'M1 19 9 4l5 9 3-5 6 11H1ZM6 10l3 2 2-3m3 4-3 6',
 borders:'M2 5l7-2 6 2 7-2v16l-7 2-6-2-7 2ZM9 3v16m6-14v16',
 roads:'M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM15 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM9 6h8a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8',
 frame:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M8 12h8m-4-4v8',
 center:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
 sun:'M6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 leaf:'M4 21c2-7 6-10 12-14M6 17C3 7 14 7 21 2c0 11-4 18-15 15Zm1-4 5 1',
 snow:'M12 1v22M2 6l20 12M2 18 22 6M9 3l3 3 3-3M9 21l3-3 3 3M3 9l4 .2-.5-4M21 9l-4 .2.5-4M3 15l4-.2-.5 4M21 15l-4-.2.5 4',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',close:'M5 5l14 14M19 5 5 19',menu:'M3 6h18M3 12h18M3 18h18',
 music:'M3 10h4l5-5v14l-5-5H3ZM16 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14',
 mute:'M3 10h4l5-5v14l-5-5H3Zm13 0 6 6m0-6-6 6',
 down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',save:'M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5',
 load:'M12 15V2m-5 5 5-5 5 5M3 16v5h18v-5',seal:'M5 16h14l2 3H3ZM4 22h16M8 16c2-3 2-5 1-7a4 4 0 1 1 6 0c-1 2-1 4 1 7M7 13h10',
 help:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm7-3a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.2',wide:'M9 4H3v6m12-6h6v6M3 14v6h6m12-6v6h-6',
 check:'m4 12 5 5L20 6',undo:'M3 4v6h6M3 10c2-4 5-6 9-6a9 9 0 1 1-7 15',pause:'M6 4h4v16H6ZM14 4h4v16h-4Z',play:'M6 4v16l14-8Z',skip:'M3 5v14l9-7Zm10 0v14l9-7Z'
};
const icon=(key,w=22)=>'<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="'+(['play','pause','skip'].includes(key)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(w>25?1.25:1.7)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(icons[key]||icons.scroll)+'"/></svg>';
const site='https://attk3-council-of-the-han.zhonecloud.chatgpt.site/';
const local=location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname);
// The repo already contains the artwork. The standalone simulation can
// also render its own vector terrain if all optional media are absent.
const roots=location.host===new URL(site).host?['./assets/']:
 local&&location.pathname.includes('/attk3/')?['../attk/assets/',site+'assets/']:
 local?['./assets/','../attk/assets/']:[site+'assets/','../attk/assets/'];
const cache=new Map();
function media(file) {
 if(!cache.has(file))cache.set(file,new Promise(resolve=>{
  let k=0;const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>k<roots.length?image.src=roots[k++]+file:resolve(null);
  image.src=roots[k++]+file;
 }));
 return cache.get(file);
}
function hydrate(scope=document){
 for(const el of scope.querySelectorAll('[data-art]')){
  const file=el.dataset.art;
  media('artwork/'+file).then(img=>{
   if(!img||el.dataset.art!==file||!el.isConnected)return;
   if(el.tagName==='IMG'){el.src=img.src;el.hidden=false;}
   else{el.style.backgroundImage='url("'+img.src+'")';el.querySelector('span')?.remove();}
  });
 }
}
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const season=m=>['Winter','Spring','Summer','Autumn'][Math.floor((m%12)/3)];
const date=v=>months[v.month-1]+' '+v.year+' CE';
const n=x=>(x||0).toLocaleString('en-US');
const compact=x=>x<10000?n(x):x<999500?Math.round(x/1000)+'K':+(x/1e6).toFixed(1)+'M';
const face=r=>'<div class="face" data-art="'+r.portrait.atlas+'" style="background-position:'+(r.portrait.cell%4*100/3)+'% '+(Math.floor(r.portrait.cell/4)*100/3)+'%"><span>'+r.name[0]+'</span><b style="background:'+Atlas.color(r.id)+'">'+(r.id>15?r.name[0]:r.zh[0])+'</b></div>';
const button=(act,label,symbol,css='tool',value='')=>'<button class="'+css+'" data-act="'+act+'" data-v="'+value+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+(css==='tool'?'':label)+'</button>';
const link=(act,label,id='')=>'<button class="minor" data-act="'+act+'" data-v="'+id+'">'+label+'</button>';
const facts=pairs=>'<div class="facts">'+pairs.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>';
const box=$('sheet'),key='attk3.council.1';
const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},put(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}};
let state,seed,journal=[],watch=0,choice=0,selected=null,layer='terrain',running=false,pace=1,timer,delayToast,menuMode='';
let setup,mode='solo',tab='realm',music=storage.get(key+'.music')==='on',tune='',playing=null;
let chronicleFilter='mine',statusText='',saveFail=false;
const city=id=>state.cities[id-1],ruler=id=>state.rulers.find(r=>r.id===id),leader=()=>ruler(state.pending?.ruler??watch)||state.rulers[0];
const personal=(e,r=leader())=>e.ruler===r.id||e.other===r.id;
const report=()=>state.log.filter(e=>personal(e));
const delta=(a,b)=>(a>b?'+':'')+n(a-b);
function sinceCouncil(r,full=false){
 const d=r.decree;
 if(!d)return '';
 const changes=delta(r.seats,d.seats)+(Math.abs(r.seats-d.seats)===1?' city':' cities')+' · '+delta(r.army,d.troops)+' troops';
 if(!full)return changes;
 const site=city(d.city);
 const rows=report().filter(e=>12*(e.year-HAN.scenarios[state.scenario].year)+e.month-1>=d.turn);
 const outcome=rows.reverse().find(e=>e.city===d.city&&e.from&&e.ruler===r.id&&e.title!==r.name+' · '+d.title);
 return '<div class="aftermath"><small>Since your decree · '+(state.turn-d.turn)+' months</small>'+
  '<h3>'+d.title+'</h3>'+(outcome?'<p>'+outcome.title+'. '+outcome.text+'</p>':'')+
  (site?'<p class="note">'+site.name+' · '+(ruler(site.owner)?.name||'Unclaimed')+' · '+n(site.troops)+' troops</p>':'')+
  '<p class="note">'+changes+' · '+delta(r.morale,d.morale)+' morale</p>'+
  '<p class="note">'+delta(r.gold,d.gold)+' gold · '+delta(r.food,d.food)+' grain</p></div>';
}
const map=Atlas.create($('map'),media,inspect);
function toast(message){
 clearTimeout(delayToast);$('toast').textContent=message;$('toast').hidden=false;
 delayToast=setTimeout(()=>$('toast').hidden=true,3300);
}
function fileData(){
 return JSON.stringify({format:'ATTK3-v1',scenario:state.scenario,humans:state.humans,seed,turn:state.turn,journal,watch,pace});
}
function save(){
 if(!storage.put(key,fileData())&&!saveFail){saveFail=true;toast('Device storage unavailable. Save a file from the menu.');}
}
// Restore by replaying the seeded clock and signed-off decisions only.
// No imported city, ruler, narrative or HTML enters the live interface.
function replay(data){
 const f=JSON.parse(data);
 if(f?.format!=='ATTK3-v1'||!Number.isInteger(f.seed)||f.seed<0||f.seed>0xffffffff||
 !Number.isInteger(f.turn)||f.turn<0||f.turn>4000||!Array.isArray(f.journal)||f.journal.length>12000||
 !Array.isArray(f.humans)||f.humans.length>21)throw Error('Unknown campaign');
 const s=Campaign.create(f.scenario,f.humans,f.seed);
 let pos=0;
 while(s.turn<f.turn||pos<f.journal.length){
  if(s.end)throw Error('Ended');
  if(s.pending){
   const [turn,id,index,action,at]=f.journal[pos++];
   const opt=s.pending.options[index];
   if(s.turn!==turn||id!==s.pending.ruler||!Number.isInteger(index)||!opt||opt.action!==action||(opt.city??null)!==at)throw Error('Unmatched decree');
   Campaign.choose(s,index);
  }else if(s.turn<f.turn)Campaign.step(s);
  else throw Error('Unexpected order');
 }
 if(!s.rulers.some(r=>r.id===f.watch))throw Error('No such court');
 return {s,seed:f.seed,journal:f.journal,watch:f.watch,pace:[1,2,4,8].includes(f.pace)?f.pace:1};
}
function begin(snapshot,auto=false){
 clearTimeout(timer);state=snapshot.s;seed=snapshot.seed;journal=snapshot.journal;watch=snapshot.watch;pace=snapshot.pace;
 selected=null;choice=0;running=auto&&!state.pending&&!state.end;layer='terrain';map.layer(layer);setWide(false);$('detail').hidden=true;
 if(box.open)box.close();
 draw(true,true);save();schedule();
}
function load(data){
 try{const snap=replay(data);storage.put(key+'.prior',fileData());begin(snap);toast('Campaign restored · '+date(state));}
 catch{alert('This file is not a compatible ATTK III campaign. Your current game is unchanged.');}
}
function download(){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([fileData()],{type:'application/json'}));
 a.download='attk3-'+leader().name.replaceAll(' ','-')+'-'+state.year+'-'+state.month+'.json';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function schedule(){
 clearTimeout(timer);
 if(running&&!state.pending&&!state.end&&!box.open&&!document.hidden&&!selected)timer=setTimeout(()=>advance(false),1400/pace);
}
function advance(skip){
 if(state.end||state.pending)return;
 if(selected)inspect(null);
 const limit=skip?(state.humans.length?96:12):1;
 for(let k=0;k<limit&&!state.pending&&!state.end;k++)Campaign.step(state);
 const stop=!!(state.pending||state.end);
 if(stop){running=false;choice=0;setWide(false);}
 const r=leader();
 if(r.dead&&!stop)watch=(state.rulers.find(t=>!t.dead&&state.humans.includes(t.id))||state.rulers.filter(t=>!t.dead).sort((a,b)=>b.han-a.han)[0]).id;
 if(state.pending)watch=state.pending.ruler;
 if(state.end?.winner!=null)watch=state.end.winner;
 draw(stop||skip,stop||skip);save();schedule();
}
function issue(){
 if(!state.pending||state.end)return;
 const d=state.pending,o=d.options[choice];
 journal.push([state.turn,d.ruler,choice,o.action,o.city??null]);
 Campaign.choose(state,choice);choice=0;selected=null;$('detail').hidden=true;
 if(!state.pending)setReading(false);
 if(state.pending)watch=state.pending.ruler;
 if(state.end?.winner!=null)watch=state.end.winner;
 running=!state.pending&&!state.end;
 draw(true,true);save();schedule();
}
function toggle(){
 if(state.end)return;
 if(state.pending){setWide(false);$('scroll').scrollTop=0;toast('The council awaits your decree.');return;}
 if(selected){inspect(null);running=false;}
 running=!running;draw();schedule();
}
function sound(){
 const control=$('sound');control.innerHTML=icon(music?'music':'mute');control.setAttribute('aria-label',control.title=music?'Mute music':'Play music');
 control.setAttribute('aria-pressed',music);
 const desired=music?(['Offensive','Coalition war','Martial rule'].includes(leader().policy)&&!state.end?'battle-music-v17':'council-music'):'';
 if(desired===tune)return;
 tune=desired;playing?.pause();playing=null;
 if(!tune)return;
 let idx=0;
 const song=playing=new Audio();song.loop=true;song.volume=.28;
 const next=()=>{
  if(playing!==song)return;
  if(idx>=roots.length){music=false;sound();toast('Music is unavailable. The campaign can continue.');return;}
  song.src=roots[idx++]+'music/'+tune+'.mp3';
  song.play().catch(err=>{
   if(playing!==song||err.name==='AbortError')return;
   if(err.name==='NotAllowedError'){music=false;sound();}else next();
  });
 };
 next();
}
const scenes={war:[190,200,208,222],council:['default',220,229],diplomacy:[194,219,192],defense:[215,200],harvest:[207,229],succession:[223,220],crisis:[192,222]};
const titles={war:'War council',council:'Imperial council',diplomacy:'Diplomatic mission',defense:'Council of defense',harvest:'Harvest council',succession:'Court appointment',crisis:'Emergency council'};
const symbols={war:'swords',diplomacy:'alliance',council:'scroll',defense:'shield',harvest:'grain',succession:'people',crisis:'flag'};
const realmNames=['Shanshan','Xianbei','Goguryeo','Wa','Linyi','Ailao'];
function scene(file,title){
 const img=$('sceneImage');
 if(img.dataset.art!==file){img.hidden=true;img.dataset.art=file;hydrate($('scene'));}
 $('sceneType').textContent=title;
}
function clock(){
 const moving=running&&!selected;
 $('play').innerHTML=icon(state.pending||moving?'pause':'play',17);
 $('play').setAttribute('aria-label',$('play').title=state.end?'Campaign ended':state.pending?'Paused for council':moving?'Pause campaign':'Resume campaign');
 $('play').disabled=!!state.end;
}
function hud(){
 const r=leader(),at=city(r.home),sec=season(state.month);
 const label=r.name+' '+r.id+' '+at?.name;
 if($('ruler').dataset.label!==label){
  $('ruler').dataset.label=label;
  $('ruler').innerHTML=face(r)+'<div><strong>'+r.name+'</strong><span class="home">'+icon('pin',14)+(at?.name||'In exile')+'</span></div>';
  hydrate($('ruler'));
 }
 const stat=(symbol,label,value,extra='')=>'<div class="stat" title="'+label+'">'+icon(symbol,32)+'<div><span>'+label+'</span><strong>'+(value>=10000?'<span class="longNum">'+n(value)+'</span><span class="shortNum">'+compact(value)+'</span>':n(value))+extra+'</strong></div></div>';
 $('stats').innerHTML=stat('city','Han cities',r.han,'<i> / 41</i>')+stat('troops','Troops',r.army)+stat('coin','Gold',r.gold)+stat('grain','Grain',r.food);
 $('stats').setAttribute('aria-label',r.han+' of 41 Han cities, '+n(r.army)+' troops, '+n(r.gold)+' gold, '+n(r.food)+' grain. Realm report');
 clock();
 $('date').innerHTML=icon(sec==='Winter'?'snow':sec==='Summer'?'sun':'leaf',24)+'<div><label>'+sec+'</label><strong>'+months[state.month-1]+' '+state.year+'<span> CE</span></strong></div>';
 $('speed').textContent=pace+'×';
 $('speed').setAttribute('aria-label','Simulation speed '+pace+'×. Change speed');
 const e=report()[0]||state.log[0];
 const notice=state.pending&&r.decree?sinceCouncil(r):e?e.title:'The Han court is in turmoil';
 $('dispatch').innerHTML=icon('scroll',24)+'<strong>Chronicle</strong><span>'+notice+'</span>'+icon('up',17);
 sound();
}
function updateMap(recenter=false){
 const r=leader(),d=state.pending,opt=d?.options[choice];
 const from=d?(opt.from||opt.city||r.home):r.from||r.home;
 const to=d?(opt.city||null):r.target;
 map.update({s:state,ruler:r,from,to,selected,animate:!box.open},recenter);
}
function options(){
 const d=state.pending;
 $('choices').innerHTML=d.options.map((o,i)=>'<button class="option" data-act="option" data-v="'+i+'" aria-pressed="'+(choice===i)+'">'+icon(o.icon,32)+'<span><strong>'+o.title+'</strong><em>'+o.text+'</em></span><i aria-hidden="true"></i></button>').join('');
 $('order').innerHTML='<button class="primary" data-act="issue">'+icon('seal')+'<span>Issue decree<span id="decreeCount"></span><span id="decreeName"></span></span></button>';
 previewDecree();
}
function previewDecree(){
 const options=state.pending.options;
 $('decreeName').textContent=options[choice].title;
 $('decreeCount').textContent=' · '+(choice+1)+' of '+options.length;
}
function council(){
 const d=state.pending,r=leader(),list=scenes[d.kind]||scenes.council;
 const file='history-v36/'+list[(r.turns||0)%list.length]+'.webp';
 scene(file,titles[d.kind]||'Council');
 $('brief').innerHTML=(state.humans.length>1?'<small style="margin-bottom:6px">'+r.name+' · Player '+(state.humans.indexOf(r.id)+1)+'</small>':'')+
  (r.decree?'<button class="afterLink" data-act="log">'+icon('scroll',16)+' Last decree · '+sinceCouncil(r)+'</button>':'')+
  '<h1>'+d.title+'</h1><p class="story">'+d.text+'</p><div id="choices" role="group" aria-label="Choose a decree"></div>';
 options();
}
function campaignBrief(){
 const r=leader(),end=state.end;
 if(end){
  scene(end.winner===null?'clan-destroyed-v31.webp':'triumph-v17.webp','Campaign ended');
  $('brief').innerHTML='<h1>'+end.title+'</h1><p class="story">'+end.text+'</p>'+
   facts([['Elapsed',Math.floor(state.turn/12)+'y '+state.turn%12+'m'],['Decrees',journal.length],['Han cities',r.han+' / 41'],['Expeditions',r.expeditions.length+' / 6']])+link('log','Read the chronicle');
  $('order').innerHTML=button('new','New campaign','flag','primary');return;
 }
 const events=(state.humans.length?report():state.log).slice(0,3);
 const active=!!r.target;
 scene(active?'history-v36/215.webp':'launch-v9.webp',running?(state.humans.length?'Campaign in progress':'Spectator'):'Campaign paused');
 const desc=active?('The army marches from '+city(r.from).name+' to '+city(r.target).name+'. '+
  (r.march>state.turn?'Arrival expected in '+(r.march-state.turn)+' month'+(r.march-state.turn!==1?'s':'')+'.':'')):
  (r.advisor||'The council')+' oversees the garrisons and supplies of '+r.seats+' '+(r.seats===1?'city':'cities')+'.';
 $('brief').innerHTML='<h1>'+r.policy+'</h1><p class="story">'+desc+'</p>'+
  '<h3>Dispatches</h3>'+(events.length?events.map(e=>'<div class="latest"><small>'+date(e)+'</small><b>'+e.title+'</b><p>'+e.text+'</p></div>').join(''):'<p class="note">No reports have arrived yet.</p>')+link('log','Read the chronicle');
 $('order').innerHTML=running?button('skip',state.humans.length?'Next decision':'Advance one year','skip','secondary'):button('play','Resume campaign','play','primary');
}
function markOverflow(){
 const el=$('scroll');el.classList.toggle('more',el.scrollHeight-el.scrollTop-el.clientHeight>3);
}
$('scroll').addEventListener('scroll',markOverflow,{passive:true});
const overflowWatch=new ResizeObserver(markOverflow);
for(const id of ['scroll','brief','scene'])overflowWatch.observe($(id));
function draw(recenter=false,reset=false){
 hud();updateMap(recenter);refreshLayers();
 const y=$('scroll').scrollTop;
 if(state.pending)council();else campaignBrief();
 $('panel').setAttribute('aria-label',state.pending?'A decree is required':'Campaign status');
 $('scroll').scrollTop=reset?0:y;markOverflow();
 const msg=state.pending?leader().name+' · '+state.pending.title:state.end?.title||'';
 if(msg!==statusText){$('reader').textContent=msg;statusText=msg;}
}
function inspect(id){
 if(document.body.classList.contains('wide')&&!id&&selected==null)return;
 const c=city(id),pane=$('detail');
 selected=c?.id||null;pane.hidden=!selected;
 if(c){
  const r=ruler(c.owner);
  pane.innerHTML=button('hide','Close city','close')+'<button class="cityStrip" data-act="city" data-v="'+id+'">'+icon('city',20)+
  '<span><strong>'+c.name+' · '+c.zh+'</strong><span>'+(r?r.name+' · '+n(c.troops)+' troops':'Unclaimed city')+'</span></span>'+icon('up',18)+'</button>'+
  '<h2>'+c.name+' <span>'+c.zh+'</span></h2>'+
  '<p>'+(r?r.name+(r.home===id?' · Capital':'')+' · '+n(c.troops)+' troops':'Unclaimed city')+'</p>'+
  '<p>'+(c.officers[0]?'Governor · '+c.officers[0].name:r?'Governed by the court':'Open to settlement')+'</p>'+
  link('city','City intelligence',id);
 }
 clock();updateMap();schedule();
}
const layerNames=[['terrain','Terrain'],['borders','Realms'],['roads','Routes']];
function refreshLayers(){
 for(const el of $('layers').children)el.setAttribute('aria-pressed',el.dataset.v===layer);
 const active=layerNames.find(x=>x[0]===layer)[1];
 const control=$('mapBar').querySelector('[data-act="layers"]');
 control.innerHTML=icon(layer,20)+'<span>'+active+'</span>';
 control.setAttribute('aria-label','Map layers · '+active);
}
function mapSettings(){
 const items=layerNames.map(([id,label])=>button('layer',label,id,'menuItem',id)).join('');
 sheet('Campaign map','Map layers','<div class="stack">'+items+'</div>',button('overview','Show all cities','frame','secondary'),'layers');
 for(const el of box.querySelectorAll('[data-act="layer"]'))el.setAttribute('aria-pressed',el.dataset.v===layer);
}
function setReading(on){
 document.body.classList.toggle('reading',on);
 const control=$('panelToggle');
 control.innerHTML=icon(on?'down':'up',19)+'<span>'+(on?'Map':'Expand')+'</span>';
 control.setAttribute('aria-label',on?'Show map and council':'Expand council');
 control.setAttribute('aria-expanded',on);
}
function toggleReading(){
 if(selected)inspect(null);
 const on=!document.body.classList.contains('reading');
 setReading(on);
 $('scroll').scrollTop=0;
 if(!on)revealChoice();
}
function revealChoice(){
 const option=$('choices')?.children[choice];
 if(!option)return;
 const view=$('scroll'),panel=view.getBoundingClientRect(),item=option.getBoundingClientRect();
 if(item.top<panel.top)view.scrollTop+=item.top-panel.top-4;
 else if(item.bottom>panel.bottom)view.scrollTop+=Math.min(item.top-panel.top,item.bottom-panel.bottom+4);
 markOverflow();
}
function setWide(wide){
 setReading(false);
 document.body.classList.toggle('wide',wide);$('return').hidden=!wide;
 const control=$('mapBar').querySelector('[data-act="wide"]');
 control.innerHTML=icon(wide?'scroll':'wide',19)+'<span>'+(wide?'Council':'Full map')+'</span>';
 control.setAttribute('aria-label',wide?'Return to council':'Show full map');
 control.setAttribute('aria-expanded',wide);
}
function installControls(){
 $('layers').innerHTML=layerNames.map(([id,label])=>'<button data-act="layer" aria-label="'+label+'" data-v="'+id+'">'+icon(id,19)+label+'</button>').join('');
 const dock=(act,label,sym,caption='')=>'<button data-act="'+act+'" aria-label="'+label+'" title="'+label+'">'+icon(sym,20)+(caption?'<span>'+caption+'</span>':'')+'</button>';
 $('mapBar').innerHTML=dock('layers','Map layers','terrain')+dock('log','Chronicle','scroll','Log')+dock('home','Focus on decision or capital','center','Focus')+
  dock('out','Zoom out','minus')+dock('in','Zoom in','plus')+dock('wide','Map or council','wide');
 $('pocketMap').innerHTML=icon('borders',19)+'<span>Map</span>';
 $('zoom').innerHTML=button('wide','Toggle full map','wide')+button('home','Focus on current decision or capital','center')+button('overview','Show all cities','frame')+button('in','Zoom in','plus')+button('out','Zoom out','minus');
 $('compass').innerHTML='<svg viewBox="0 0 90 94"><g transform="translate(45 50)" stroke="#e9cc88" stroke-width=".85"><circle r="34" fill="#0c1b19ad"/><circle r="31" fill="none"/><circle r="22" fill="#17272891"/>'+
 Array.from({length:48},(_,i)=>'<path transform="rotate('+i*7.5+')" d="M0 30V'+(i%3?27.5:24)+'"/>').join('')+
 Array.from({length:8},(_,i)=>'<g transform="rotate('+i*45+') scale('+(i%2?.52:1)+')"><path d="M0 -40 -5 0H0Z" fill="'+(i===0?'#ac3423':'#f2d493')+'"/><path d="M0 -40 5 0H0Z" fill="'+(i===0?'#ec6142':'#563f28')+'"/></g>').join('')+
 '<circle r="4.5" fill="#1a2722"/><circle r="2" fill="#dfb673"/></g><text x="45" y="11" fill="#ffeaac" text-anchor="middle" font-size="13" font-family="Georgia">N</text></svg>';
 $('menu').innerHTML=icon('menu',25);$('return').innerHTML=icon('scroll',20)+' Council';$('exit').innerHTML=icon('close');
}
function sheet(category,heading,body,footer='',modeName=''){
 menuMode=modeName;$('category').textContent=category;$('heading').textContent=heading;
 $('content').innerHTML=body;$('sheetFoot').hidden=!footer;$('sheetFoot').innerHTML=footer;
 if(!box.open)box.showModal();
 $('content').scrollTop=0;hydrate(box);clearTimeout(timer);updateMap();
}
// iOS may shrink only the visual viewport while the city search keyboard is open.
function fitSheet(){
 const screen=window.visualViewport;
 if(!screen||screen.scale!==1)return;
 box.style.setProperty('--visible',screen.height+'px');
 box.style.setProperty('--offset',screen.offsetTop+'px');
 if(box.open&&document.activeElement===$('search'))revealSearch();
}
function revealSearch(){
 const field=$('search'),content=$('content');
 if(!field||content.clientHeight>350)return;
 // Keep results just below the field when the keyboard obscures most of the page.
 content.scrollTop+=field.getBoundingClientRect().top-content.getBoundingClientRect().top-5;
}
fitSheet();
window.visualViewport?.addEventListener('resize',fitSheet);
window.visualViewport?.addEventListener('scroll',fitSheet);
box.addEventListener('close',()=>{menuMode='';updateMap();schedule();});
box.addEventListener('click',e=>{
 if(e.target!==box)return;
 const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close();
});
function menu(){
 const item=(act,label,sym)=>button(act,label,sym,'menuItem');
 sheet('ATTK III · '+date(state),'Council of the Han',
  '<img class="banner" data-art="launch-v9.webp" alt="" hidden><div class="stack">'+item('new','New campaign','flag')+item('realm','Realm report','city')+item('download','Save to file','save')+item('load','Load from file','load')+
  (storage.get(key+'.prior')?item('restore','Restore previous campaign','undo'):'')+item('music',music?'Mute music':'Play music',music?'mute':'music')+item('help','How to play','help')+
  '<p class="note">'+(saveFail?'Use Save to file to keep this campaign.':'Autosaved in this browser. A file lets you continue on another device.')+'</p></div>','','menu');
}
function help(){
 sheet('ATTK III · Council of the Han','How to play',
  '<h3>Unite the Han</h3><p>Hold all 41 Han cities at once. The six frontier expeditions are optional. If every human court loses its last city, the campaign ends.</p>'+
  '<h3>Decide at council</h3><p>Select a course to preview its destination. Issue a decree to commit. Governors collect taxes, raise troops and move supplies. Generals choose routes, defend borders and fight. They continue the campaign until the next council.</p>'+
  '<h3>Read the map</h3><p>Your cities have gold rings. A curved gold line marks a proposed or active march. Select any city for its garrison and connections. Drag, pinch or use the zoom controls. Realms shows approximate borders. Routes shows every road and sea crossing.</p>'+
  '<p class="phoneHelp">Tap the current map layer for other views or to see all cities. Tap a city, then its name for intelligence. Expand shows the full council briefing. Tap a choice to see its effect before you issue a decree.</p>'+
  '<h3>Weigh the cost</h3><p>New military and economic policies replace the previous policy. One-time payments preserve it. A decree rallies the army for ten months. The bonus is 20% for up to three cities and drops by four percentage points with each additional city.</p>'+
  '<h3>Follow a campaign</h3><p>Open the ruler portrait for diplomatic ties and city reports. Read the chronicle for battle losses and recent decrees. Space pauses the clock. Next decision runs ahead to the next council. Opening a report holds time while you read.</p>'+
  '<h3>Share the council</h3><p>Local players take turns on one device. Check the ruler above the question before committing. In spectator mode all courts govern themselves.</p>',button('menu','Campaign menu','menu','secondary'));
}
function filter(items,current,action){
 return '<div class="filter '+action+'">'+items.map(([id,name])=>'<button data-act="'+action+'" data-v="'+id+'" aria-pressed="'+(id===current)+'">'+name+'</button>').join('')+'</div>';
}
function newGame(){
 const proto=HAN.scenarios[setup.scenario];
 const titles=['The Han in peril','Warlords at odds','Contest for the north','The southern campaign','Three powers rise','The end of the Han'];
 const seats=proto.rulers.filter(r=>r.id<16);
 const roster=seats.map(r=>{
  const chosen=setup.humans.includes(r.id),total=proto.cities.filter(c=>c.owner===r.id).length;
  return '<button class="person" data-act="pick" data-v="'+r.id+'" aria-pressed="'+chosen+'">'+face(r)+'<span class="flex"><strong>'+r.name+'</strong><em>'+proto.cities[r.home-1].name+' · '+total+'</em></span>'+(chosen?icon('check',18):'')+'</button>';
 }).join('');
 const head=filter(HAN.scenarios.map((x,i)=>[i,x.year]),setup.scenario,'year')+
  '<h3>'+titles[setup.scenario]+'</h3>'+filter([['solo','Solo'],['shared','Pass & play'],['watch','Spectator']],mode,'mode');
 const body=mode==='watch'?'<img data-art="history-v36/229.webp" alt="" hidden style="width:100%"><p class="note">All rulers act independently. Select a court in the realm report to follow its progress.</p>':
  '<p class="note" style="margin-bottom:10px">'+(mode==='shared'?'Choose two or more rulers on this device.':'Choose your ruler.')+' Each seat shows the capital and city count.</p><div class="roster">'+roster+'</div>';
 const selection=mode==='watch'?'No human players':setup.humans.length>2?setup.humans.length+' rulers selected':setup.humans.map(id=>seats.find(r=>r.id===id)?.name).join(', ')||'No rulers selected';
 const foot='<p class="note">'+selection+'</p>'+button('start','Start campaign','flag','primary');
 sheet('ATTK III · Choose a starting year','New campaign',head+body,foot,'new');
 box.querySelector('[data-act="start"]').disabled=mode==='shared'?setup.humans.length<2:mode==='solo'&&!setup.humans.length;
}
function launch(){
 const humans=mode==='watch'?[]:setup.humans;
 if(mode==='shared'&&humans.length<2||mode==='solo'&&humans.length!==1)return;
 const seed=crypto.getRandomValues(new Uint32Array(1))[0];
 storage.put(key+'.prior',fileData());
 begin({s:Campaign.create(setup.scenario,humans,seed),journal:[],seed,watch:humans[0]??0,pace:1},true);
}
function realm(){
 const r=leader();
 const tabs=filter([['realm','Court'],['cities','Cities'],['rivals','Rulers'],['frontiers','Frontiers']],tab,'tab');
 let body='';
 if(tab==='realm'){
  body='<div class="person">'+face(r)+'<div><strong>'+r.name+' · '+(city(r.home)?.name||'In exile')+'</strong><em>'+r.policy+(r.until>state.turn?' · '+(r.until-state.turn-1>0?(r.until-state.turn-1)+' months left':'ends this month'):'')+'</em></div></div>'+
  facts([['Han cities',r.han+' / 41'],['All holdings',r.seats],['Army',n(r.army)],['Morale',r.morale+' / 100'],['Gold',n(r.gold)],['Grain',n(r.food)],['Advisor',r.advisor||'Council'],['Decrees',journal.filter(x=>x[1]===r.id).length]])+
  '<h3>Trade pacts</h3><p>'+(r.allies.map(id=>ruler(id).name+' · '+(r.treaties[id]-state.turn)+' months').join('<br>')||'No active pacts.')+'</p><h3>Unification</h3><p class="note">Hold all 41 Han cities to win. Your officers handle taxes, supplies, garrisons and battles.</p>';
 }else if(tab==='cities'){
  const cities=state.cities.slice().sort((a,b)=>(b.owner===r.id)-(a.owner===r.id)||a.name.localeCompare(b.name));
  body='<input type="search" placeholder="Search by city or ruler" aria-label="Search by city or ruler" id="search"><div id="results" class="stack">'+cities.map(c=>'<button data-act="city" data-v="'+c.id+'" class="person"><span style="color:'+Atlas.color(c.owner)+'">'+icon('city')+'</span><span class="flex"><strong>'+c.name+' · '+c.zh+'</strong><em>'+(ruler(c.owner)?.name||'Unclaimed')+'</em></span>'+n(c.troops)+'</button>').join('')+'</div><p id="empty" hidden>No matching cities.</p>';
 }else if(tab==='rivals'){
  body='<div class="stack">'+state.rulers.filter(t=>!t.dead).sort((a,b)=>b.han-a.han||b.army-a.army).map(t=>
   '<button class="person" data-act="'+(state.humans.length?'city':'follow')+'" data-v="'+(state.humans.length?t.home:t.id)+'">'+face(t)+'<span class="flex"><strong>'+t.name+(state.humans.includes(t.id)?' · Player '+(state.humans.indexOf(t.id)+1):'')+'</strong><em>'+t.han+' Han · '+t.seats+' total · '+n(t.army)+' troops</em></span>'+(r.id===t.id?icon('check',18):'')+'</button>').join('')+'</div>';
 }else {
  body='<p class="note">Hold both seats of a frontier court at once. An expedition stays complete even after a loss.</p>'+realmNames.map((name,i)=>{
   const towns=[city(i*2+42),city(i*2+43)];
   return '<h3>'+name+' · '+(r.expeditions.includes(name)?'Complete':towns.filter(c=>c.owner===r.id).length+' / 2')+'</h3><div class="routeList">'+towns.map(c=>'<button data-act="city" data-v="'+c.id+'">'+c.name+'</button>').join('')+'</div>';
  }).join('');
 }
 sheet(date(state),'Realm report',tabs+body,'','realm');
 if($('search'))$('search').onfocus=revealSearch;
 if($('search'))$('search').oninput=e=>{
  let count=0;
  for(const node of $('results').children){
   node.hidden=!node.textContent.toLowerCase().includes(e.target.value.toLowerCase().trim());if(!node.hidden)count++;
  }
  $('empty').hidden=!!count;
 };
}
function citySheet(id){
 const c=city(id),r=ruler(c.owner);
 const routes=c.neighbors.map(i=>'<button data-act="city" data-v="'+i+'">'+city(i).name+'</button>').join('');
 const body='<p>'+(r?r.name+(r.home===id?' · Capital':''):'Unclaimed')+' · '+(id<=41?'Han city':realmNames[Math.floor((id-42)/2)])+'</p>'+
  facts([['Garrison',n(c.troops)],['Population',n(c.population)],['Training',Math.round(c.training)+' / 100'],['Loyalty',Math.round(c.loyalty)+' / 100'],['Fort level',c.castle],['Land',c.land+' / 100']])+
  '<h3>Direct routes</h3><div class="routeList">'+routes+'</div><h3>Officers</h3>'+
  (c.officers.length?c.officers.map((o,i)=>'<div class="entry"><div><b>'+o.name+(!i?' · Governor':'')+'</b><p>War '+o.war+' · Intelligence '+o.int+' · Charm '+o.charm+'</p></div></div>').join(''):'<p class="note">No officers stationed here.</p>')+
  '<br>'+link('cities','All cities');
 sheet('City intelligence',c.name+' · '+c.zh,body,button('locate','Locate on map','center','secondary',id),'city');
}
function log(){
 const filterList=[['mine',leader().name],['all','All courts'],['orders','Decrees']];
 const rows=chronicleFilter==='all'?state.log:chronicleFilter==='mine'?report():state.log.filter(e=>state.humans.includes(e.ruler)&&e.title.startsWith(ruler(e.ruler).name+' · '));
 let entries=rows.map(e=>'<button class="entry" data-act="locate" data-v="'+(e.city||ruler(e.ruler)?.home||0)+'">'+icon(symbols[e.kind])+'<div class="flex"><time>'+date(e)+' · '+ruler(e.ruler).name+'</time><b>'+e.title+'</b><p>'+e.text+'</p></div>'+(e.city?icon('pin',17):'')+'</button>').join('');
 sheet('Campaign chronicle',date(state),filter(filterList,chronicleFilter,'filter')+
  (chronicleFilter==='mine'?sinceCouncil(leader(),true):'')+
  (entries||'<p class="note">No dispatches yet. Reports will appear as the campaign unfolds.</p>'),'','log');
}
function action(act,value,el){
 const id=Number(value);
 switch(act){
  case 'option':
   choice=id;
   for(const item of $('choices').children)item.setAttribute('aria-pressed',item===el);
   previewDecree();
   selected=null;$('detail').hidden=true;updateMap(true);revealChoice();break;
  case 'issue':issue();break;
  case 'play':toggle();break;
  case 'skip':advance(true);break;
  case 'speed':pace=pace===8?1:pace*2;hud();save();schedule();break;
  case 'music':music=!music;storage.put(key+'.music',music?'on':'off');sound();if(menuMode==='menu')menu();break;
  case 'wide':setWide(!document.body.classList.contains('wide'));break;
  case 'reading':toggleReading();break;
  case 'layers':mapSettings();break;
  case 'layer':layer=value;map.layer(layer);refreshLayers();if(menuMode==='layers')box.close();break;
  case 'home':inspect(null);map.home();break;
  case 'overview':if(menuMode==='layers')box.close();inspect(null);map.overview();break;
  case 'in':map.magnify(1.35);break;
  case 'out':map.magnify(1/1.35);break;
  case 'hide':inspect(null);break;
  case 'locate':if(id){box.close();if(!$('field').clientWidth)setWide(true);map.focus(id,null,true);inspect(id);}break;
  case 'city':citySheet(id);break;
  case 'cities':tab='cities';realm();break;
  case 'tab':tab=value;realm();break;
  case 'follow':watch=id;inspect(null);box.close();draw(true,true);save();break;
  case 'realm':tab='realm';realm();break;
  case 'menu':menu();break;
  case 'log':chronicleFilter=state.humans.length?'mine':'all';log();break;
  case 'filter':chronicleFilter=value;log();break;
  case 'new':mode='solo';setup={scenario:state.scenario,humans:[0]};newGame();break;
  case 'year':setup.scenario=id;setup.humans=setup.humans.filter(x=>HAN.scenarios[id].rulers.some(r=>r.id===x));if(!setup.humans.length)setup.humans=[0];newGame();break;
  case 'mode':mode=value;if(mode==='solo')setup.humans=[setup.humans[0]??0];newGame();break;
  case 'pick':{
   const y=$('content').scrollTop;
   if(mode==='solo')setup.humans=[id];
   else if(setup.humans.includes(id))setup.humans=setup.humans.filter(x=>x!==id);
   else setup.humans.push(id);
   newGame();$('content').scrollTop=y;
   box.querySelector('[data-act="pick"][data-v="'+id+'"]')?.focus({preventScroll:true});break;
  }
  case 'start':launch();break;
  case 'download':download();break;
  case 'load':$('load').value='';$('load').click();break;
  case 'restore':load(storage.get(key+'.prior'));break;
  case 'help':help();break;
  case 'close':box.close();break;
 }
}
$('load').addEventListener('change',async()=>{
 const f=$('load').files?.[0];if(!f)return;
 if(f.size>1e6){alert('This file is too large for a campaign.');return;}
 try{load(await f.text())}catch{alert('The selected file could not be read.');}
});
document.addEventListener('click',e=>{
 const node=e.target.closest('button[data-act]');
 if(node&&!node.disabled)action(node.dataset.act,node.dataset.v,node);
});
document.addEventListener('keydown',e=>{
 if(box.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 if(e.key==='Escape'){if(selected)inspect(null);else if(document.body.classList.contains('wide'))setWide(false);else if(document.body.classList.contains('reading'))toggleReading();else menu();}
 if(e.code==='Space'&&!e.target.closest('input')&&!e.target.matches('button:focus-visible')){e.preventDefault();toggle();}
 if(state.pending&&!document.body.classList.contains('wide')&&/^[1-3]$/.test(e.key))$('choices').children[Number(e.key)-1]?.click();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);playing?.pause();}else{schedule();playing?.play().catch(()=>{});}});
installControls();
let first;
try{const stored=storage.get(key);if(stored)first=replay(stored);}catch{toast('Saved campaign incompatible. A new council has opened.');}
begin(first||{s:Campaign.create(0,[0],189),seed:189,journal:[],watch:0,pace:1});
})();
