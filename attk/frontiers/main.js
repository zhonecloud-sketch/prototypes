'use strict';
let selected=place(10),dirty=true,tween=null,trip=false,waitUntil=0,view=0,filtered=false,mode='places';
const SAVE='attk.han-frontiers.demo.1';
let taken=new Set();
try{const items=JSON.parse(localStorage.getItem(SAVE));if(Array.isArray(items))taken=new Set(items.filter(i=>Number.isInteger(i)&&place(i)))}catch{}
const occupied=p=>taken.has(p.id);
const occupationName=p=>occupied(p)?'Your garrison':p.ruler;
const wonFrontiers=()=>frontier.filter(occupied).length;
function persist(){try{localStorage.setItem(SAVE,JSON.stringify([...taken]))}catch{message('Progress stays in this session.')}}
function refreshCount(){
 $('counter').textContent=wonFrontiers()+'/'+frontier.length;
 $('quests').setAttribute('aria-label','Expeditions, '+wonFrontiers()+' of '+frontier.length+' completed')
}
let noticeTimeout;
function message(str){
 $('notice').textContent=str;$('notice').classList.add('show');clearTimeout(noticeTimeout);
 noticeTimeout=setTimeout(()=>$('notice').classList.remove('show'),2300)
}
function refresh(){
 const p=selected,urban=view===2,war=view===3;
 for(const tab of document.querySelectorAll('[data-step]')){
  tab.classList.toggle('active',+tab.dataset.step===view);
  tab.setAttribute('aria-pressed',String(+tab.dataset.step===view))
 }
 $('placeCard').hidden=war||trip;
 $('key').hidden=view!==0||trip||camera.z>.44;
 $('tools').hidden=war||trip;
 $('trip').hidden=!trip;
 $('combat').hidden=!war;
 $('combat').style.visibility=tween?'hidden':'visible';
 $('region').textContent=p.quest?'Expedition · '+p.ruler:p.region+' · Seat '+p.id;
 $('city').textContent=p.name;$('zh').textContent=p.zh;
 $('owner').textContent=occupied(p)?'Secured · Your garrison':p.quest?p.quest:occupationName(p)+(p.home?' · Headquarters':'');
 $('story').hidden=!urban;
 $('story').innerHTML=p.quest?'<b>'+objective[p.goal]+'</b>'+p.task:'<b>Approach from '+place(p.origin).name+'</b>Occupy the stronghold or defeat the defenders.';
 $('next').textContent=urban?(occupied(p)?'Replay battle':p.quest?'Begin quest':'Enter battle'):p.kind==='camp'?'Approach camp':'Approach city';
 $('tour').innerHTML=urban?'Realm':'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M6 3v18l14-9Z"/></svg> Play tour';
 $('tripLabel').textContent=view===0?'Realm overview':view===2?'Approaching '+p.name:'Descending into battle';
 $('minus').disabled=!urban&&camera.z<=0&&!tween;
 dirty=true
}
function resize(){
 W=innerWidth;H=innerHeight;D=Math.min(devicePixelRatio||1,2,2350/Math.max(W,H));
 screenCanvas.width=Math.round(W*D);screenCanvas.height=Math.round(H*D);
 pen.setTransform(D,0,0,D,0,0);
 vignette=pen.createRadialGradient(W*.5,H*.45,Math.min(W,H)*.24,W*.5,H*.5,Math.hypot(W,H)*.55);
 vignette.addColorStop(0,'#35210f00');vignette.addColorStop(.73,'#43250e15');vignette.addColorStop(1,'#0a1f2399');
 board=null;dirty=true
}
window.addEventListener('resize',resize);
const destination=(p,z)=>({x:p.geo[0],y:p.geo[1],z});
function fly(target,duration,after){
 tween={from:{...camera},target,start:performance.now(),duration:reduceMotion?95:duration,after};
 refresh()
}
function tickCamera(){
 if(!tween)return;
 const f=tween,t=clamp((now-f.start)/f.duration),s=smooth(0,1,t);
 // Pan early on approach and late on departure so both endpoints stay visible.
 const q=f.target.z>=f.from.z?1-Math.pow(1-s,3):s*s*s;
 camera.x=mix(f.from.x,f.target.x,q);camera.y=mix(f.from.y,f.target.y,q);
 camera.z=mix(f.from.z,f.target.z,s);
 dirty=true;
 if(t>=1){tween=null;Object.assign(camera,f.target);f.after?.();refresh()}
}
function cancelTrip(){trip=false;waitUntil=0}
function go(step,p=selected,guided=false){
 if(!guided)cancelTrip();
 if($('result').open)$('result').close();
 if(p!==selected&&camera.z>1.3){
  view=0;
  fly(broad(),850,()=>{fight=null;go(step,p,guided)});return
 }
 selected=p;view=step;
 if(step===0){
  fly(broad(),Math.max(520,camera.z*820),()=>{fight=null;if(trip)waitUntil=performance.now()+640})
 }else if(step===2){
  fly(destination(p,2),guided?3950:camera.z<1.2?2350:950,()=>{
   fight=null;
   if(trip)waitUntil=performance.now()+1700
  })
 }else{
  startBattle(p,guided);
  fly(destination(p,3),guided?2200:1450,()=>{
   if(trip){cancelTrip();message('Tour complete · Auto battle is on')}
   fight.due=performance.now()+1200;
   updateBattle()
  })
 }
}
function playTour(){
 trip=true;
 if(camera.z>.06)go(0,selected,true);
 else{waitUntil=performance.now()+450;refresh()}
}
function cameraButton(n){
 if(n===3&&view===3)return;
 if(n===3&&(camera.z<1.97||view!==2)){
  trip=true;go(2,selected,true);return
 }
 go(n)
}
for(const btn of document.querySelectorAll('[data-step]'))btn.onclick=()=>cameraButton(+btn.dataset.step);
$('tour').onclick=()=>view===2?go(0):playTour();
$('next').onclick=()=>cameraButton(view===2?3:2);
$('stop').onclick=()=>{
 cancelTrip();if(view===3&&fight){fight.auto=false;updateBattle()}
 refresh()
};
$('reset').onclick=()=>go(0);
$('withdraw').onclick=()=>go(2);
$('retry').onclick=()=>{$('result').close();startBattle(selected);refresh()};
$('return').onclick=()=>go(0);
$('result').oncancel=e=>{e.preventDefault();go(0)};
function drawList(){
 const el=$('entries');el.replaceChildren();
 const q=$('query').value.trim().toLowerCase();
 const list=mode==='quests'?frontier:places;
 let count=0;
 for(const p of list){
  const index=[p.name,p.id,p.zh,p.ruler,p.region,p.quest,p.kind].join(' ').toLowerCase();
  if(q&&!index.includes(q))continue;
  count++;
  const btn=document.createElement('button');btn.type='button';btn.dataset.place=p.id;
  const flag=occupied(p)?' · Secured':'';
  btn.innerHTML='<strong>'+p.name+' &nbsp;<span>'+p.zh+'</span></strong><b>'+(p.quest?p.ruler+' · '+p.quest:p.region+' · '+p.ruler)+flag+'</b>';
  if(p.quest)btn.innerHTML+='<p>'+p.history+'</p>';
  btn.onclick=()=>{$('library').close();go(2,p)};
  el.append(btn)
 }
 if(!count)el.textContent='No matching places.'
}
function openBook(type){
 mode=type;
 const help=type==='help';
 $('query').value='';$('query').hidden=help;
 $('category').textContent=help?'Han Frontiers':type==='quests'?'Frontier ledger':'Campaign atlas';
 $('listTitle').textContent=help?'Field guide':type==='quests'?'Expeditions':'Places';
 $('intro').textContent=help?'This independent prototype starts with the 189 campaign. It does not read or modify ATTK saves.':type==='quests'?wonFrontiers()+' of 12 secured. Each of your first six frontier victories gives future companies 2 extra health. The quests are fictional and span different decades.':'Select any of the 41 original seats or 12 optional expeditions. Each visit starts a separate encounter.';
 if(help){
  $('entries').innerHTML=[
   ['Camera','Play tour follows the selected city into an automatic battle. Use the three camera buttons to travel manually. Select a marker or name, drag to pan, and pinch or scroll to zoom. The + and − buttons step between scales.'],
   ['Battles','Your army wears red. Select a company, then choose a gold tile to move or a marked enemy to strike. Each company acts once per round. Bows reach three hexes. Mountains block movement. River crossings cost three steps. Hills, forts and forests grant cover.'],
   ['Objectives','The gold hex marks the stronghold. Use the mission objective or eliminate all guards. Auto battle can be switched off at any time. Withdraw to leave without a new conquest.'],
   ['Historical scope','The base seats follow ATTK. City scenes are illustrative. Town markers, camps and itineraries are approximate. The missions include historical contacts later than 189. All conquests are fictional.'],
   ['Geography','Modern GMT Earth Relief, SRTM15+ v2.7, Tozer et al. (2019). River lines are adapted from Natural Earth at 1:50m.'],
   ['Reading','Book of the Later Han, chapters 87, 88 and 90. Records of the Three Kingdoms, Wei 30. Book of Liang, chapter 54. UNESCO, Capital Cities and Tombs of the Ancient Koguryo Kingdom.'],
   ['Progress',taken.size+' locations secured in this browser. Victories and bonuses are local to the prototype.']
  ].map(([a,b])=>'<div class="note"><b>'+a+'</b><p>'+b+'</p></div>').join('');
  if(reliefBands.length===6&&location.protocol==='https:'){
   const links=document.createElement('div');
   links.className='note';
   links.innerHTML='<a href="./" download="han-frontiers.html">Download offline game</a> &nbsp; · &nbsp; <a href="tour.mp4" target="_blank" rel="noopener">Watch 15-second tour</a>';
   $('entries').prepend(links)
  }
  if(taken.size){
   const reset=document.createElement('button');reset.textContent='Clear prototype progress';
   reset.onclick=()=>{if(reset.dataset.confirm){taken.clear();persist();refreshCount();refresh();$('library').close()}else{reset.textContent='Confirm clearing all prototype victories';reset.dataset.confirm='yes'}};
   $('entries').append(reset)
  }
 }else drawList();
 $('entries').scrollTop=0;$('library').showModal();
 if(!help&&W>700)$('query').focus()
}
$('query').oninput=drawList;
$('places').onclick=()=>openBook('places');
$('quests').onclick=()=>openBook('quests');
$('help').onclick=()=>openBook('help');
$('library').querySelector('.close').onclick=()=>$('library').close();
$('library').addEventListener('click',e=>{if(e.target===$('library'))$('library').close()});
const nearby=(x,y)=>{
 const label=hitRegions.find(t=>t.label&&x>=t.label[0]&&x<=t.label[2]&&y>=t.label[1]&&y<=t.label[3]);
 if(label)return label;
 let distance=matchMedia('(pointer:coarse)').matches?22:15,hit;
 for(const n of hitRegions){
  const d=Math.hypot(n.x-x,n.y-y);if(d<distance){distance=d;hit=n}
 }
 return hit
};
function mapTap(x,y){
 if(view===3){battleClick(x,y);return}
 if(view===2){
  const [u,v]=at(...selected.geo);
  if(Math.abs(x-u)<W*.24&&Math.abs(y-v)<H*.32)go(3);
  return
 }
 const hit=nearby(x,y);
 if(hit)go(2,hit.p)
}
function zoomBy(d,x=W/2,y=H/2){
 if(tween||trip||view===3)return;
 if(view===2){go(d>0?3:0);return}
 if(camera.z+d>1.18){
  const focus=nearby(x,y)?.p||selected;
  go(2,focus);return
 }
 projection();const pt=unproject(x,y);
 camera.z=clamp(camera.z+d,0,1.18);
 projection();const after=unproject(x,y);
 camera.x+=pt[0]-after[0];camera.y+=pt[1]-after[1];bounds();refresh()
}
$('plus').onclick=()=>{if(view===0&&camera.z<.75)fly(destination(selected,.85),800);else go(view===0?2:3)};
$('minus').onclick=()=>{if(view===2){view=0;fly(destination(selected,.85),820)}else go(0)};
const pointers=new Map();
let gesture=false,down=null,lastWheel=0;
function pinchDistance(){
 const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)
}
screenCanvas.onpointerdown=e=>{
 if(trip||tween)return;
 screenCanvas.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 down={x:e.clientX,y:e.clientY};gesture=pointers.size>1
};
screenCanvas.onpointermove=e=>{
 const x=e.clientX,y=e.clientY,prev=pointers.get(e.pointerId);
 if(!prev){if(e.pointerType==='mouse')screenCanvas.style.cursor=view===3||nearby(x,y)||view===2?'pointer':'grab';return}
 const original=pointers.size===2?pinchDistance():0;
 pointers.set(e.pointerId,{x,y});
 if(original){
  const [l,r]=[...pointers.values()];
  const ratio=pinchDistance()/original;
  if(view===0||Math.abs(Math.log(ratio))>.03)zoomBy(Math.log(ratio)/Math.log(4.95),(l.x+r.x)/2,(l.y+r.y)/2);
  gesture=true;return
 }
 if(down&&Math.hypot(x-down.x,y-down.y)>5)gesture=true;
 if(!gesture||view!==0||tween)return;
 camera.z=Math.max(camera.z,.025);camera.x-=(x-prev.x)/(turnScale*X);camera.y+=(y-prev.y)/yscale;
 bounds();$('minus').disabled=false;dirty=true
};
screenCanvas.onpointerup=e=>{
 if(!gesture&&pointers.size===1&&pointers.has(e.pointerId)&&!tween)mapTap(e.clientX,e.clientY);
 pointers.delete(e.pointerId);down=null
};
screenCanvas.onpointercancel=e=>{pointers.delete(e.pointerId);down=null;gesture=true};
screenCanvas.addEventListener('wheel',e=>{
 e.preventDefault();
 const t=performance.now();
 if(view!==2||t-lastWheel>360)zoomBy(clamp(-e.deltaY*.0016,-.25,.25),e.clientX,e.clientY);
 lastWheel=t
},{passive:false});
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='Escape'){if(trip)$('stop').click();else go(view===3?2:0)}
 if(e.key==='+'||e.key==='=')$('plus').click();
 if(e.key==='-')$('minus').click();
 if(e.key==='/'||e.key==='f'){e.preventDefault();openBook('places')}
});
let painted=0;
function frame(t){
 now=t;
 if(!$('library').open){
  tickCamera();
  if(trip&&waitUntil&&t>=waitUntil){
   waitUntil=0;go(view===0?2:3,selected,true)
  }
  if(view===3)stepBattle();
  if(dirty||(!reduceMotion&&t-painted>(view===0?80:45))){
   pen.setTransform(D,0,0,D,0,0);pen.lineJoin='round';pen.lineCap='round';
   paintMap();dirty=false;painted=t
  }
 }
 requestAnimationFrame(frame)
}
async function launch(){
 try{
  resize();refreshCount();
  await makeRelief();
  refresh();$('loading').hidden=true;
  requestAnimationFrame(frame)
 }catch(e){$('loadingText').textContent='The atlas could not open. Use a current browser with DecompressionStream support.';console.error(e)}
}
launch();
