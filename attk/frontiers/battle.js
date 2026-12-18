'use strict';
let fight=null,board=null,hexes=[],unitTargets=[];
const terrainNames=['Plain','Forest','Hill','Mountain','River','Fort','Stronghold'];
const armyColor=['#ab3926','#254d79'];
const cell=(x,y)=>y*13+x;
function adjacent(i){
 const x=i%13,y=(i/13)|0,d=x%2;
 return [[x,y-1],[x,y+1],[x-1,y-1+d],[x-1,y+d],[x+1,y-1+d],[x+1,y+d]]
 .filter(([a,b])=>a>=0&&a<13&&b>=0&&b<12).map(([a,b])=>cell(a,b))
}
function hexDist(a,b){
 const x=a%13,y=b%13,dx=x-y,dz=Math.floor(a/13)-Math.floor(b/13)-Math.floor(x/2)+Math.floor(y/2);
 return Math.max(Math.abs(dx),Math.abs(dz),Math.abs(dx+dz))
}
function occupant(i){return fight.units.find(u=>u.hp>0&&u.pos===i)}
function paths(u,limit=999){
 const dist=new Map([[u.pos,0]]),prev=new Map(),open=[u.pos],t=fight.tiles;
 while(open.length){
  open.sort((a,b)=>dist.get(b)-dist.get(a));
  const i=open.pop();
  for(const j of adjacent(i)){
   const cost=dist.get(i)+(t[j]===4?3:t[j]===1||t[j]===2?2:1);
   if(cost>limit||t[j]===3||occupant(j)||cost>=(dist.get(j)??Infinity))continue;
   dist.set(j,cost);prev.set(j,i);open.push(j)
  }
 }
 return {dist,prev}
}
function enemies(u){return fight.units.filter(v=>v.hp>0&&v.side!==u.side)}
function canHit(u,v){return u.side!==v.side&&v.hp>0&&hexDist(u.pos,v.pos)<=u.range}
function startBattle(p,auto=false){
 const tiles=tileData(p),castle=tiles.indexOf(6);
 const goal=p.goal||'gate';
 const entries=p.entry.filter(i=>tiles[i]!==3&&tiles[i]!==6);
 const allies=[entries[0],entries[entries.length-1],entries[Math.floor(entries.length/2)]];
 const defenders=[castle];
 for(let i=0;i<156&&defenders.length<3;i++){
  const j=(castle+i*17)%156;
  if(hexDist(j,castle)>2||tiles[j]===3||tiles[j]===4||allies.includes(j)||defenders.includes(j))continue;
  defenders.push(j)
 }
 const bonus=Math.min(12,wonFrontiers()*2);
 const units=[...allies,...defenders].map((pos,i)=>{
  const max=[95,82,70,82,58,55][i]+(i<3?bonus:0);
  return {id:i,pos,hp:max,max,side:i<3?0:1,done:false,range:i===2||i===5?3:1,
   name:['Guard','Riders','Bows','Captain','Spears','Archers'][i],speed:i===1?6:4}
 });
 fight={p,tiles,castle,units,goal,auto,active:0,round:1,side:0,action:null,due:performance.now()+550,outcome:null};
 board=null;
 updateBattle()
}
function legalMoves(u){
 const walk=paths(u,u.speed).dist;
 walk.delete(u.pos);return walk
}
function actor(){return fight.units[fight.active]}
function orderMove(u,j){
 const prev=paths(u).prev,route=[j];
 while(route[0]!==u.pos){
  if(!prev.has(route[0]))return;
  route.unshift(prev.get(route[0]))
 }
 fight.action={kind:'move',u,route,start:performance.now(),time:reduceMotion?35:route.length*100};
 dirty=true
}
function strike(u,v){
 const tile=fight.tiles[v.pos];
 const cover=tile===2||tile===1?4:tile===5||tile===6?6:0;
 const damage=[40,36,28,25,21,18][u.id]-cover;
 fight.action={kind:'hit',u,v,damage,start:performance.now(),time:reduceMotion?80:500};
 dirty=true
}
function selectUnit(i){
 if(!fight||fight.side||fight.action||fight.outcome||!fight.units[i].hp||fight.units[i].done)return;
 fight.active=i;fight.auto=false;updateBattle()
}
function battleClick(x,y){
 if(!fight||fight.side||fight.auto||fight.action||fight.outcome||tween)return;
 const distance=p=>Math.hypot(x-p.x,(y-p.y)/.79);
 const sprite=unitTargets.find(t=>distance(t)<t.r);
 const tile=hexes.reduce((a,b)=>distance(a)<distance(b)?a:b);
 const i=sprite?sprite.u.pos:tile.i;
 if(!sprite&&distance(tile)>tile.size*1.24)return;
 const u=actor(),v=occupant(i);
 if(v&&v.side===0){
  if(v.done)message(v.name+' have acted this round.');else selectUnit(v.id);
 }else if(v&&canHit(u,v))strike(u,v);
 else if(!v&&legalMoves(u).has(i))orderMove(u,i);
 else message(v?'Move closer to attack.':terrainNames[fight.tiles[i]]+' · Outside movement range')
}
function battleOver(won){
 const f=fight;f.outcome=won?'win':'loss';f.auto=false;
 const fresh=won&&!occupied(f.p);
 if(won){taken.add(f.p.id);persist();refreshCount()}
 $('outcome').textContent=won?(f.p.quest?'Expedition complete':'Victory'):'Defeat';
 $('result').querySelector('h2').textContent=f.p.name+(won?' secured':' holds');
 const reward=fresh&&f.p.quest?(wonFrontiers()<=6?' Future companies gain 2 extra health.':' Added to the expedition record.'):'';
 $('result').querySelector('p').textContent=won?'Won in '+f.round+' rounds.'+reward+' The campaign map now shows your banner.':'Your last company has fallen. Try a different approach or return to the map.';
 $('result').showModal();dirty=true
}
function advanceActor(u){
 const f=fight;u.done=true;
 if(!f.units.some(v=>!v.side&&v.hp>0))return battleOver(false);
 if(!f.units.some(v=>v.side&&v.hp>0)||(f.goal==='captain'&&f.units[3].hp<=0)||(f.goal==='gate'&&occupant(f.castle)?.side===0))return battleOver(true);
 let next=f.units.find(v=>v.hp>0&&v.side===f.side&&!v.done);
 if(!next){
  f.side=1-f.side;
  if(!f.side)f.round++;
  for(const v of f.units)if(v.side===f.side)v.done=false;
  next=f.units.find(v=>v.hp>0&&v.side===f.side)
 }
 f.active=next.id;f.due=performance.now()+(f.auto?155:320);updateBattle()
}
function autoAction(){
 const f=fight,u=actor(),targets=enemies(u);
 const target=targets.filter(v=>canHit(u,v)).sort((a,b)=>a.hp-b.hp)[0];
 if(target)return strike(u,target);
 const {dist,prev}=paths(u);
 let best=u.pos,score=Infinity;
 for(const [pos,cost] of dist){
  const gap=Math.min(...targets.map(v=>hexDist(pos,v.pos)));
  const win=!u.side&&f.goal==='gate'&&pos===f.castle;
  const value=win?-1e4:Math.max(gap-u.range,0)*500+cost;
  if(value<score){best=pos;score=value}
 }
 while(dist.get(best)>u.speed)best=prev.get(best);
 if(best===u.pos)advanceActor(u);else orderMove(u,best)
}
function stepBattle(){
 const f=fight;
 if(!f||f.outcome||tween||$('library').open)return;
 const a=f.action;
 if(a){
  dirty=true;
  if(now<a.start+a.time)return;
  f.action=null;
  if(a.kind==='hit')a.v.hp=Math.max(0,a.v.hp-a.damage);
  else a.u.pos=a.route.at(-1);
  advanceActor(a.u)
 }else if((f.auto||f.side)&&now>=f.due)autoAction()
}
function updateBattle(){
 const f=fight,u=actor();dirty=true;
 $('round').textContent='Round '+f.round+' · '+(f.side?'Enemy turn':'Your turn');
 $('battleName').textContent=f.p.name;
 $('goal').textContent=objective[f.goal]+(f.goal==='all'?'.':' or defeat all guards.');
 $('troops').replaceChildren();
 for(const v of f.units.slice(0,3)){
  const button=document.createElement('button');
  button.innerHTML='<span>'+v.name+'</span><b>'+v.hp+'</b>';
  button.disabled=!v.hp||v.done||f.side===1;
  button.classList.toggle('active',u===v);button.onclick=()=>selectUnit(v.id);
  $('troops').append(button)
 }
 $('force').textContent=(u.side?'Blue • ':'Red • ')+u.name+' · '+u.hp+' HP';
 $('tip').textContent=f.auto?'Auto battle in progress':u.side?'The garrison is responding.':'Move onto gold or strike a marked enemy.';
 $('end').disabled=!!f.side||f.auto;
 $('auto').textContent=f.auto?'Manual':'Auto battle';
 $('auto').classList.toggle('active',f.auto)
}
$('end').onclick=()=>{
 if(!fight||fight.side||fight.action||tween)return;
 for(const u of fight.units)if(!u.side)u.done=true;
 advanceActor(actor())
};
$('auto').onclick=()=>{
 if(fight&&!fight.outcome){fight.auto=!fight.auto;updateBattle()}
};
// Flat-topped hexes on an oblique tabletop. Features and hit tests share these centres.
function hex(x,y,size,fill,edge,lw=1){
 const pts=[];for(let i=0;i<6;i++)pts.push([x+Math.cos(i*Math.PI/3)*size*1.16,y+Math.sin(i*Math.PI/3)*size*.65]);
 path(pts,fill,edge,lw)
}
function boardLayout(){
 const narrow=W<650&&H>W;
 const top=narrow?174:H<530?64:94,bottom=narrow?175:H<530?14:28;
 const pad=parseFloat(getComputedStyle($('mission')).left)||12;
 const left=narrow?7.5:pad+$('mission').offsetWidth+5;
 const right=narrow?7.5:pad+$('commands').offsetWidth+5;
 const space=W-left-right;
 const size=Math.max(4,Math.min(space/23.6,(H-top-bottom)/14.5));
 const x=left+space/2,y=top+(H-top-bottom)/2;
 hexes=fight.tiles.map((t,i)=>{
  const q=i%13,r=(i/13)|0;
  return {i,t,size,x:x+(q-6)*1.74*size,y:y+(r+(q&1)*.5-5.75)*1.126*size}
 })
}
function buildBoard(){
 boardLayout();
 const bg=localCountry(fight.p);
 board=bake(Math.round(W*D),Math.round(H*D),()=>{
  pen.scale(D,D);
  const s=Math.max(W/bg.width,H/bg.height);
  pen.drawImage(bg,(W-bg.width*s)/2,(H-bg.height*s)/2,bg.width*s,bg.height*s);
  pen.fillStyle='#0b201db5';pen.fillRect(0,0,W,H);
  const rng=randomFor(2917+fight.p.id);
  const rows=hexes.slice().sort((a,b)=>a.y-b.y);
  for(const {x,y,size:r} of rows)hex(x,y+r*.24,r*1.015,'#423b27','#211d14');
  const sand=fight.p.kind==='oasis';
  const fills=[sand?'#ceaa6b':'#a8ac63','#658353','#af955b','#827969','#508a97','#bca46d','#d6bd84'];
  for(const {x,y,t,size:r} of rows){
   hex(x,y,r*1.015,fills[t],'#443e275e',.95);
   for(let i=0;i<14;i++){
    const u=x+r*(rng()-.5)*1.55,v=y+r*(rng()-.5)*.85;
    if(t===4)line(u,v,u+r*.22,v,'#d0eee55f',.8);
    else oval(u,v,r*(rng()*.06+.024),r*.028,rng()<.5?'#44341325':'#fff9b73d')
   }
  }
  for(const {x,y,t,size:r} of rows){
   if(t===1)for(let n=0;n<7;n++)tree(x+(rng()-.5)*r*1.15,y+(rng()-.5)*r*.5,r*.056,rng,rng()<.24);
   if(t===2||t===3)group(x,y,r*(t===3?1:.55),()=>{
    path([[-.88,.19],[-.15,-.9],[.05,-.94],[.59,-.23],[.9,.17],[.11,.34]],'#c2b189');
    path([[.05,-.94],[.59,-.23],[.9,.17],[.11,.34],[.2,-.16]],'#5d6058');
    path([[-.9,.2],[-.3,-.32],[-.05,.05],[.25,.27]],'#8b805e');
    if(t===3)path([[-.35,-.6],[-.15,-.9],[.05,-.94],[.33,-.59],[.01,-.68],[-.13,-.55]],'#efe2c5')
   });
   if(t===5||t===6)keep(x,y+r*.11,r*(t===6?.047:.032),'#25413c',t===6?'#ba8126':null);
   if(t===6)hex(x,y,r*.96,'#eac14d22','#ffe189',2.5)
  }
 })
}
function soldier(x,y,s,u,active){
 const team=armyColor[u.side];
 group(x,y,s,()=>{
  shade(0,2,15,5);
  oval(0,0,15,6,team,active?'#fff2a3':'#e8ddbd',active?2.4:1.2);
  pennant(-8,-4,.91,team,u.side?'守':'漢',u.id);
  for(const d of [-1,1]){
   line(d*2,-8,d*4,-1,'#2a2621',3);
   line(d*2,-14,d*6,-9,'#352d26',3)
  }
  path([[-5,-16],[5,-16],[7,-5],[-6,-5]],team,'#452e1c',.85);
  line(-5,-10,5,-10,'#efbf6f',1.4);
  oval(0,-19,4.2,4.6,'#ecbc8a','#452822',.8);
  oval(0,-21,5.2,3.7,'#373941','#f6cd85',.8);
  line(-6,-20,6,-20,'#23242b',1.6);oval(0,-25,1.9,3.1,team);
  if(u.range===3){pen.beginPath();pen.arc(4,-12,10,-1.35,1.35);pen.strokeStyle='#56331f';pen.lineWidth=1.9;pen.stroke();line(6,-22,6,-2,'#fff4b9',.8)}
  else{line(8,-1,10,-28,'#472817',1.75);path([[7,-25],[10,-33],[12,-25]],'#fff7d3','#292524',.8)}
  if(active||u.id===3)oval(0,-36,3,3,'#ffdb76','#513820');
  box(-14,6,28,4,'#152223',1);box(-13,7,26*u.hp/u.max,2,u.side?'#76bef1':'#ffc35c',1);
  textAt(String(u.hp),0,16,'bold 10px system-ui','#fff0d7','center','#302e23',2.8)
 })
}
function paintBattle(z){
 if(!fight)return;
 if(!board)buildBoard();
 const f=fight,u=actor(),a=f.action;
 const t=a?clamp((now-a.start)/a.time):0;
 const zoom=1+(1-smooth(2.28,3,z))*1.27,target=hexes[f.castle];
 pen.save();pen.translate(W/2,H/2);pen.scale(zoom,zoom);
 pen.translate(-mix(W/2,target.x,(zoom-1)*.59),-mix(H/2,target.y,(zoom-1)*.59));
 pen.drawImage(board,0,0,W,H);
 if(!f.auto&&!u.side&&!a&&!f.outcome){
  for(const i of legalMoves(u).keys()){
   const h=hexes[i];hex(h.x,h.y,h.size*.93,'#ffdb605c','#ffeda2',1.2)
  }
  for(const v of enemies(u))if(canHit(u,v)){
   const h=hexes[v.pos];hex(h.x,h.y,h.size*.94,'#df432479','#ffe0ad',2.6);
   textAt('×',h.x+h.size*.66,h.y-7,'bold 18px serif','#fff2d9','center','#a92916')
  }
 }
 const points=f.units.filter(v=>v.hp>0).map(v=>{
   const h=hexes[v.pos];let x=h.x,y=h.y;
   if(a&&v===a.u){
    if(a.kind==='move'){
     const q=t*(a.route.length-1),i=Math.floor(q),from=hexes[a.route[i]],to=hexes[a.route[i+1]??a.route[i]];
     x=mix(from.x,to.x,q-i);y=mix(from.y,to.y,q-i)-Math.abs(Math.sin(q*Math.PI))*4
    }else if(v.range===1){
     const dest=hexes[a.v.pos];x=mix(x,dest.x,Math.sin(t*Math.PI)*.42);y=mix(y,dest.y,Math.sin(t*Math.PI)*.42)
    }
   }
   // Stagger files so that the banner in front does not cover the health bar
   // of the company in the next hex. Keep both feet inside their own hexes.
   const stack=f.units.some(w=>w.hp>0&&Math.abs(w.pos-v.pos)===13);
   if(stack)x+=(Math.floor(v.pos/13)%2?1:-1)*h.size*.405;
   return {x,y,u:v,s:Math.min(h.size/(stack?40:29),1.45)}
 }).sort((a,b)=>a.y-b.y);
 unitTargets=[];
 for(const v of points){
  alpha(v.u.done&&v.u.side===f.side?.73:1,()=>soldier(v.x,v.y,v.s,v.u,v.u===u));
  unitTargets.unshift({x:v.x,y:v.y-7*v.s,r:14*v.s,u:v.u})
 }
 if(a?.kind==='hit'){
  const v=hexes[a.v.pos],from=hexes[a.u.pos];
  if(t<.55&&u.range>1){
   const q=t/.55,x=mix(from.x,v.x,q),y=mix(from.y,v.y,q)-Math.sin(q*Math.PI)*44;
   oval(x,y-10,4,3,'#fff4a4','#612c1d')
  }
  if(t>.45){
   line(v.x-9,v.y+3,v.x+10,v.y-22,'#fff5b4',3);
   textAt('−'+a.damage,v.x,v.y-28*t-13,'bold 17px system-ui','#ffdd84','center','#77261a')
  }
 }
 pen.restore()
}
