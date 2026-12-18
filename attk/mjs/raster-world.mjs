import {campaignColor} from './realm/powers.mjs';
import {fieldFor,HAN_COUNT} from './frontiers.mjs';
import {courierMotion} from './courier-motion.mjs?v=56';
import {drawAIDiagnostics} from './ai-diagnostics.mjs?v=60';
import {campaignReports} from './realm/reports.mjs';
import {activeBattleUnit,combatAnimationDuration,combatAnimationPhase,chargePosition,ambushAnimations,combatAnimations} from './battle-presentation.mjs?v=60';
import {battlefieldKey,battlefieldFile,paintBattlefield,BATTLEFIELD_BOUNDS} from './battlefield-art.mjs?v=56';
import {provinceTerrain} from './campaign-fidelity.mjs?v=56';
import {loadHeights,realmGround,territories,spaceSeats,hitArea,drawSeat,drawNames} from './realm/map.mjs?v=2';
import {pointFor,provinceDirection} from './geography.mjs?v=56';
import {tilePoint,reachable,living,viewedUnit,TERRAIN,placementCells} from './battle.mjs?v=60';
// Solid averages of main.exe's ruler-indexed two-row map patterns.
// Native lookup: DS:0048 -> DS:3ad0; see docs/changes.md#record-native-display-v47.
export const ownershipPalette=['#5555aa','#00ff55','#aa5555','#aaff55','#aaaaaa','#55aaaa','#555555','#55ffaa','#55aa55','#aaaa00','#80aa2a','#00aa55','#aaaa55','#00aaaa','#55aa00','#2ad4aa'];
export const ownershipColor=owner=>ownershipPalette[owner]||'#a0aaa4';
export async function loadRasterAssets(){const assets={};await Promise.all([loadHeights().then(grid=>{assets.elevations=grid;}),...['personalCombatChallenge','personalCombatWin','personalCombatLoss','personalCombatClose1','fire','clan','heir','history','courier','portraits','events','army','launch','capitals','weather','disasters','omens','stories','officersHistoric','officersCustom','triumph',...Array.from({length:22},(_,i)=>'officers'+i),...Array.from({length:41},(_,i)=>battlefieldKey(i+1))].map(key=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{assets[key]=im;resolve();};im.onerror=()=>reject(Error('Artwork could not load: '+key));const file=key.startsWith('battlefield')?battlefieldFile(Number(key.slice(11))).replace(/\.webp$/,''):{personalCombatChallenge:'personal-combat-challenge',personalCombatWin:'personal-combat-win',personalCombatLoss:'personal-combat-loss',personalCombatClose1:'personal-combat-close-1',fire:'fire-v42',clan:'clan-destroyed-v31',heir:'heir-vows-vengeance-v31',triumph:'triumph-v17',officersCustom:'officers-custom-v49',officersHistoric:'officers-historic-v30',history:'history-v30',disasters:'disasters-v30',omens:'omens-v30',stories:'stories-v30',army:'army-v23',launch:'launch-v9',capitals:'capitals-v9'}[key]||key;im.src='./assets/artwork/'+file+'.webp';}))]);return assets;}
const realmViews=new WeakMap();
export function createRasterWorld(canvas,labels,game,map,terrains,assets,mode,onSelect,onHex,{onCombatCue,onCourierMotion,turnHighlighted=()=>true}={}){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas 2D is unavailable.');let width=1,height=1,dpr=1,running=true,frames=0,dirty=true,scale=1,center={x:0,z:7},lastFrame=0,actionTime=0,lastAction=JSON.stringify(game.s.battle?.lastAction),combat=null,combatQueue=[],combatCueCycle=0,combatElapsed=0,combatPaused=false,combatFrameTime=0,combatCallbacks=[],positionCache=new Map(),moves=new Map(),buttons=new Map();const army=assets.army;let aiDiagnostics=null;let eventLog,eventReport,eventMonth,eventCount,eventIds=new Set();const currentEvents=()=>{const month=game.s.year*12+game.s.month;if(eventCount!==game.s.log.length||eventLog!==game.s.log||eventReport!==game.s.lastReport||eventMonth!==month){eventCount=game.s.log.length;eventLog=game.s.log;eventReport=game.s.lastReport;eventMonth=month;eventIds=new Set(campaignReports(game).map(r=>r.province).filter(Boolean));}return eventIds;};const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 const isRealm=mode==='china';
 const world=canvas.parentElement;
 let fit=1,viewport=1,seats=[],names=[],flight=null,home;
 const screen=p=>({x:width/2+(p.x-center.x)*scale,y:viewport/2+(p.z-center.z)*scale});
 const coord=(x,y)=>({x:center.x+(x-width/2)/scale,z:center.z+(y-viewport/2)/scale});
 const routeScale=()=>Math.max(9.5,fit*2.1);
 const closeScale=()=>Math.max(19,fit*4.2);
 const distanceToDetail=()=>Math.max(6,1.25*fit);
 const points=game.s.provinces.map(pointFor);
 const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
 const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
 function overview(){
  flight=null;
  const toolbar=world.querySelector('.map-toolbar')?.offsetHeight||0;
  viewport=height;
  if(isRealm){
   // Leave the northern cities below the floating search and ownership bar.
   const tools=world.querySelector('#realmTools');
   const inset=Math.max(48,tools?tools.offsetTop+tools.offsetHeight:0)+5;
   fit=Math.max(.7,Math.min((width-47)/(east-west),(viewport-48-inset)/(south-north)));
   home={x:(west+east)/2,z:(north+south)/2-inset/(2*fit)};
   scale=fit;center={...home};
  }else{
   const {width:cols,height:rows}=BATTLEFIELD_BOUNDS;
   scale=game.s.battle?Math.max(1,Math.min((width-32)/20,(height-62-toolbar)/22)):
    Math.max(1,Math.min((width-36)/cols,(height-toolbar-34)/rows));
   center={x:0,z:toolbar/(2*scale)};
  }
  dirty=true;
 }
 function constrain(){
  if(!isRealm)return;
  const clamp=(value,a,b)=>Math.max(a,Math.min(b,value));
  center.x=clamp(center.x,west,east);
  center.z=clamp(center.z,north,south);
 }
 function resize(){
  const r=world.getBoundingClientRect(),changed=width!==r.width||height!==r.height;
  width=Math.max(1,r.width);height=Math.max(1,r.height);
  dpr=Math.min(globalThis.devicePixelRatio||1,game.s.settings.quality==='high'?2:game.s.settings.quality==='low'?1:1.5);
  if(changed||!isRealm){
   const last=realmViews.get(game);
   // Panel expansion resizes the map during a pan. Keep the destination
   // and relative magnification when switching between map and report.
   const pending=flight,oldCenter=center,ratio=home?scale/fit:1;
   overview();
   if(isRealm&&pending){
    travel(pending.to,Math.max(routeScale(),pending.nextScale));
   }else if(isRealm&&ratio>1.001){
    scale=Math.min(Math.max(29,closeScale()*1.4),fit*ratio);
    center=oldCenter;
    constrain();
   }else if(isRealm&&last?.width===width&&last.height===height&&last.turn===game.s.turn&&
      last.player===game.s.player&&last.selected===game.s.selected){
    scale=last.scale;center={...last.center};
   }
  }
  dirty=true;
  // ResizeObserver runs between the animation callback and the paint.
  // Resize and paint together so opening Details never clears a frame.
  if(isRealm&&frames&&changed&&running)paint(performance.now());
 }
 function travel(target,nextScale){
  flight=null;
  if(reducedMotion){center=target;scale=nextScale;dirty=true;return;}
  flight={start:performance.now(),from:center,to:target,initial:scale,nextScale};
 }
 function animate(time){
  if(!flight)return;
  const f=flight,t=Math.max(0,Math.min(1,(time-f.start)/340)),k=t*t*(3-2*t);
  scale=f.initial+(f.nextScale-f.initial)*k;
  const pan=f.nextScale>=f.initial?1-(1-k)**2:k*k;
  center={x:f.from.x+(f.to.x-f.from.x)*pan,z:f.from.z+(f.to.z-f.from.z)*pan};
  if(t===1){center=f.to;scale=f.nextScale;flight=null;}
  dirty=true;
 }
 function label(id,text,kind,click){let b=buttons.get(id);if(!b){b=document.createElement('button');b.className=kind;b.onclick=click;labels.append(b);buttons.set(id,b);}if(b.textContent!==text)b.textContent=text;return b;}
 function update(){dirty=true;const b=game.s.battle;if(mode==='province'&&b){const stamp=JSON.stringify(b.lastAction);if(stamp!==lastAction){lastAction=stamp;actionTime=performance.now();const action=b.lastAction,ambushes=ambushAnimations(b,action,id=>game.officer(id).name);combatQueue=[...combatAnimations({...action,landing:{...b.units.find(u=>u.id===action?.unit)}}),...ambushes];if(combatQueue.length){combat=combatQueue.shift();combatCueCycle=0;if(combat.type==='ambush'&&['move','moveEnemy'].includes(action?.type))combat.delay=650;combatElapsed=0;combatFrameTime=performance.now();}}for(const u of living(b).filter(u=>u.placed)){const p=tilePoint(u.q,u.r),old=positionCache.get(u.id);if(old&&(old.x!==p.x||old.z!==p.z))moves.set(u.id,{from:old,to:p,start:performance.now()});positionCache.set(u.id,p);}}}
 function china(time){
  const selectedProvince=game.province(game.s.selected),connected=new Set(selectedProvince.neighbors);
  const detail=scale>=distanceToDetail(),close=scale>=closeScale()-.01;
  const compact=width<550||viewport<340;
  const owners=game.s.settings.ownership!==false;
  const routes=!world.querySelector('#provinceConnections')?.hidden;
  const iconScale=Math.min(1.2,Math.max(.63,scale/15));
  const radius=detail?13*iconScale:Math.min(6,Math.max(4.2,scale*1.35));
  world.dataset.zoom=detail?(close?'local':'routes'):'overview';
  realmGround(ctx,assets,map,screen,width,viewport,scale);
  if(owners)territories(ctx,screen,map,game.s.provinces,campaignColor,scale);
  const live=currentEvents(),capital=game.ruler().home;
  const active=new Set([...game.s.wars.map(w=>w.target),...live]);
  const nearby=new Set(game.s.provinces.filter(p=>p.owner===game.s.player).flatMap(p=>p.neighbors));
  seats=[];
  for(const p of game.s.provinces){
   const a=screen(pointFor(p)),selected=p.id===game.s.selected;
   const current=p.id===capital,controlled=p.owner===game.s.player;
   const headquarters=p.owner!==255&&game.ruler(p.owner)?.home===p.id;
   const color=owners?campaignColor(p.owner):p.owner===255?'#f5ebc9':'#765234';
   const keep=detail||headquarters||selected;
   const r=selected?Math.max(12,radius):keep?Math.max(compact?7.2:9.5,radius):radius;
   const visible=a.x>6&&a.x<width-6&&a.y>6&&a.y<viewport-6;
   const node=label('p'+p.id,String(p.id),'province-label',e=>{
    // Pointer release already handles touch and mouse. Keyboard clicks have no count.
    if(!e.detail)chooseSeat(p.id);
   });
   node.setAttribute('aria-label',`Select ${p.name}${headquarters?', ruler’s headquarters':controlled?', controlled province':''}`);
   node.setAttribute('aria-pressed',String(selected));
   node.setAttribute('aria-description',p.owner===255?'Unoccupied':'Ruled by '+game.ruler(p.owner).name);
   node.classList.toggle('selected',selected);
   node.classList.toggle('controlled',controlled);
   node.classList.toggle('connected',connected.has(p.id));
   node.classList.toggle('current-capital',current);
   node.classList.toggle('has-event',live.has(p.id));
   node.dataset.eventCount=live.has(p.id)?'1':'0';
   node.dataset.connections=p.neighbors.join(',');
   node.dataset.seat=p.id;
   node.style.setProperty('--owner-color',campaignColor(p.owner));
   node.dataset.owner=p.owner;
   node.dataset.symbol=keep?'gate':p.id>HAN_COUNT?'diamond':'circle';
   node.style.display=visible?'block':'none';
   if(!visible)delete node.dataset.name;
   if(visible)seats.push({...a,p,selected,headquarters,detail,keep,event:active.has(p.id),
    current,controlled,nearby:nearby.has(p.id),canReach:selectedProvince.owner===game.s.player,
    frontier:p.id>HAN_COUNT,connected:connected.has(p.id),color,r,node});
  }
  const bounds=world.getBoundingClientRect();
  const avoid=['#campaignBar','#realmTools','#provinceConnections','.map-controls','.view-controls']
   .flatMap(key=>{
    const el=world.querySelector(key);
    if(!el?.offsetWidth||el.hidden)return [];
    const r=el.getBoundingClientRect();
    return [{left:r.left-bounds.left-4,top:r.top-bounds.top-4,right:r.right-bounds.left+4,bottom:r.bottom-bounds.top+4}];
   });
  spaceSeats(seats,width,viewport,detail?19:11,avoid);
  const atSeat=p=>seats.find(s=>s.p===p)||screen(pointFor(p));
  if(detail||routes){
   ctx.save();ctx.setLineDash([4,3]);
   const from=atSeat(selectedProvince);
   for(const id of connected){
    const to=atSeat(game.province(id));
    ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);
    ctx.strokeStyle='#fff1b8d9';ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle='#703c23';ctx.lineWidth=1.25;ctx.stroke();
   }
   ctx.restore();
  }
  for(const s of seats){
   const {node,x,y}=s;
   node.style.left=x+'px';node.style.top=y+'px';
   node.style.clipPath=hitArea(s,seats);

  }
  names=drawNames(ctx,seats,avoid,width,viewport,world.dataset.zoom,game.s.settings);
  for(const s of seats)drawSeat(ctx,s);
  for(const s of seats){
   if(names.some(n=>n.id===s.p.id))s.node.dataset.name=s.p.name;
   else delete s.node.dataset.name;
  }


 const j=game.s.journey;if(j){const leg=j.legs[j.leg],route=leg.route.map(id=>atSeat(game.province(id)));ctx.beginPath();route.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.strokeStyle='#f7d98b';ctx.lineWidth=2;ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([]);let at=route[leg.index];const motion=courierMotion(game,time);if(motion.moving){const t=motion.progress,from=atSeat(game.province(motion.from)),to=atSeat(game.province(motion.to));at={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};}
  const im=assets.courier,sw=im.width/4,sh=im.height,frame=motion.moving?Math.floor(time/130)%4:0,h=20,w=h*sw/sh;ctx.save();ctx.translate(at.x,at.y);if(leg.index&&route[leg.index].x<route[leg.index-1].x)ctx.scale(-1,1);ctx.drawImage(im,frame*sw,0,sw,sh,-w/2,-h/2,w,h);ctx.restore();
 }
 }

 function hex(c,q,r){const p=screen(tilePoint(q,r));c.beginPath();for(let i=0;i<6;i++){const a=i*Math.PI/3,x=p.x+Math.cos(a)*scale,y=p.y+Math.sin(a)*scale;i?c.lineTo(x,y):c.moveTo(x,y);}c.closePath();return p;}
 function province(time){const b=game.s.battle,p=game.province(b?.target||game.s.selected),tiles=b?.terrain||provinceTerrain(p,terrains[p.id-1]),selected=b?.units.find(u=>u.id===b.selected&&viewedUnit(game,u,b)),preview=!b&&game.mapApproachProvince&&p.neighbors.includes(game.mapApproachProvince)?{target:p.id,terrain:tiles,units:[],fire:{},entryDirection:provinceDirection(p,game.province(game.mapApproachProvince))}:null,reach=b?(b.phase==='deployment'?placementCells(b,b.side,selected):game.battlePlacementSide?placementCells(b,game.battlePlacementSide,null,game.battlePlacementDirection):selected&&selected.side===b.side&&turnHighlighted(b,selected)?reachable(b,selected):[]):preview?placementCells(preview,'attack'):[];ctx.fillStyle='#283b2e';ctx.fillRect(0,0,width,height);
 // A single province painting replaces the former terrain atlas and blending code.
 paintBattlefield(ctx,assets[battlefieldKey(fieldFor(p.id))],scale,screen);
 for(let index=0;index<tiles.length;index++){const kind=tiles[index];if(kind!==5&&kind!==6)continue;const pos=screen(tilePoint(index%13,Math.floor(index/13))),im=assets.capitals,sw=im.width/4,sh=im.height/2,cell=kind===6?0:1,h=scale*(kind===6?1.9:1.5);ctx.drawImage(im,cell%4*sw,Math.floor(cell/4)*sh,sw,sh,pos.x-h*(sw/sh)/2,pos.y-h*.6,h*(sw/sh),h);}
 for(let r=0;r<12;r++)for(let q=0;q<13;q++){
  const type=tiles[r*13+q];if(type===9||type===99)continue;
  const pos=hex(ctx,q,r);
  if(reach.some(v=>v.q===q&&v.r===r)){ctx.fillStyle='#efcc663c';ctx.fill();ctx.strokeStyle='#f3d175';ctx.lineWidth=1.3;ctx.stroke();}
  if(b?.fire[r*13+q]){const grd=ctx.createRadialGradient(pos.x,pos.y,1,pos.x,pos.y,scale);grd.addColorStop(0,'#ffe276d9');grd.addColorStop(.4,'#ed722aba');grd.addColorStop(1,'#ed452800');ctx.fillStyle=grd;ctx.globalAlpha=.7+.2*Math.sin(time*.01+q+r);ctx.fill();ctx.globalAlpha=1;}
 }

 if(selected&&activeBattleUnit(b,selected)&&turnHighlighted(b,selected)&&!combat){hex(ctx,selected.q,selected.r);ctx.strokeStyle='#f3d175';ctx.lineWidth=2.5;ctx.stroke();}
 if(b&&game.s.paused&&aiDiagnostics)drawAIDiagnostics(ctx,aiDiagnostics,{screen,scale,width,height,fontSize:globalThis.getComputedStyle?.(canvas).fontSize||'12px'});
 const phase=combat?combatAnimationPhase(combat,combatElapsed,game.s):null,snapshots=combat?.combatUnits||[],orderedSnapshots=combat?.type==='charge'?[...snapshots.filter(v=>v.id!==combat.unit),...snapshots.filter(v=>v.id===combat.unit)]:snapshots,units=b?[...living(b).filter(u=>u.placed&&!snapshots.some(v=>v.id===u.id)),...orderedSnapshots.map(v=>({...b.units.find(u=>u.id===v.id),...v,placed:true}))]:[],activeIds=new Set();for(const u of units){if(combat?.type==='charge'&&phase.phase==='attack'&&u.id===combat.target)continue;if(b&&!snapshots.some(v=>v.id===u.id)&&!viewedUnit(game,u,b)){const hidden=buttons.get('u'+u.id);if(hidden)hidden.style.display='none';continue;}activeIds.add('u'+u.id);let loc=tilePoint(u.q,u.r),moving=snapshots.some(v=>v.id===u.id)&&!(combat?.type==='ambush'&&phase.phase==='march'&&u.id===combat.target)?null:moves.get(u.id),walk=false;if(moving){const t=Math.min(1,(time-moving.start)/650);if(t<1){loc={x:moving.from.x+(moving.to.x-moving.from.x)*t,z:moving.from.z+(moving.to.z-moving.from.z)*t};walk=true;}else moves.delete(u.id);}if(combat?.type==='charge'&&u.id===combat.unit){const charge=chargePosition(combat,u,combatElapsed);loc=charge;walk=charge.walk;}const active=!combat&&activeBattleUnit(b,u)&&turnHighlighted(b,u),pulse=active&&!reducedMotion?.46+.54*(.5+.5*Math.cos(time*2*Math.PI/1200)):1;const flash=combat?.type==='ambush'&&phase.phase==='attack'?(u.id===(phase.frame===0?combat.unit:combat.target)?1:.35):1;ctx.globalAlpha=pulse*flash;const a=screen(loc),attack=snapshots.some(v=>v.id===u.id)&&phase.phase==='attack'||b?.lastAction?.unit===u.id&&['challenge','fireball'].includes(b?.lastAction?.type)&&time-actionTime<700,frame=snapshots.some(v=>v.id===u.id)&&phase.phase==='attack'?phase.frame:walk||attack?Math.floor(time/135)%2:0,row=(u.side==='defend'?2:0)+(attack?1:0),sw=army.width/4,sh=army.height/4,sz=Math.max(18,scale*1.8);ctx.fillStyle=u.allyOwner!==undefined&&!u.betrayed?'#e1bd42ec':u.side==='attack'?'#b6443bec':'#437aabec';ctx.beginPath();ctx.ellipse(a.x,a.y+scale*.25,scale*.72,scale*.24,0,0,Math.PI*2);ctx.fill();ctx.save();ctx.translate(a.x,a.y);if(u.side==='defend')ctx.scale(-1,1);const bounce=walk?Math.sin(time/85)*Math.min(1.8,scale*.05):0;ctx.drawImage(army,frame*sw,row*sh,sw,sh,-sz*(sw/sh)/2,-sz*.73+bounce,sz*(sw/sh),sz);ctx.restore();ctx.globalAlpha=1;const commander=b.leaders[u.side]===u.id,node=label('u'+u.id,u.soldiers.toLocaleString(),'unit-label',()=>onHex(u.q,u.r));node.onclick=()=>onHex(u.q,u.r);
  // Adjacent hex centres are 1.5 scale units apart. At overview size the
  // count doubles as the touch target. Zooming in reveals the full banner.
  const compact=scale<32, span=Math.max(17,Math.floor(scale*1.45));
  node.style.maxWidth=span+'px';
  node.classList.toggle('compact-unit',compact);
  node.classList.toggle('tiny-unit',span<27);
  const precision=span>=27&&u.soldiers<10000?1:0;
  node.dataset.short=u.soldiers>=1000 ? Number((u.soldiers/1000).toFixed(precision))+'k' : String(u.soldiers);
  node.title=game.officer(u.id).name+' · '+u.soldiers.toLocaleString();
  node.classList.toggle('active-turn',active);
  node.style.opacity=String(pulse*flash);node.style.left=a.x+'px';node.style.top=(a.y+scale*(compact ? .28 : .54))+'px';node.style.display=a.x>0&&a.x<width&&a.y>0&&a.y<height-10?'block':'none';node.classList.toggle('selected',b?.selected===u.id);node.classList.toggle('commander',commander);node.dataset.side=u.side;node.dataset.attacking=String(attack);node.dataset.attackFrame=String(frame);node.dataset.soldiers=String(u.soldiers);node.setAttribute('aria-label',`${commander?'Commander, ':''}${game.officer(u.id).name}, ${u.soldiers} soldiers, hex ${u.q+1}, ${u.r+1}`);activeIds.add('flag'+u.id);const flag=label('flag'+u.id,(commander?'★ ':'')+(game.s.settings.names==='chinese'?(game.officer(u.id).zh||game.officer(u.id).name):game.officer(u.id).name),'army-flag',()=>onHex(u.q,u.r));flag.dataset.side=u.side;flag.classList.toggle('commander',commander);flag.style.left=a.x+'px';flag.style.top=(a.y-scale*.53)+'px';flag.style.maxWidth=span+'px';flag.style.opacity=String(pulse*flash);flag.style.display=compact?'none':node.style.display;flag.setAttribute('aria-label',`${game.officer(u.id).name} army flag`);}
 if(b&&assets.fire)for(const key of Object.keys(b.fire)){if(!b.fire[key])continue;const i=Number(key),q=i%13,r=Math.floor(i/13),pos=screen(tilePoint(q,r)),h=Math.max(38,scale*2.1)*(1+.05*Math.sin(time*.016+q+r)),w=h*assets.fire.width/assets.fire.height;ctx.globalAlpha=.5;ctx.drawImage(assets.fire,pos.x-w/2,pos.y-h*.83,w,h);ctx.globalAlpha=1;}
 if(b?.phase==='battle'&&game.battleHuman()&&!combat)for(const cell of reach){const pos=screen(tilePoint(cell.q,cell.r));ctx.fillStyle='#112019e8';ctx.beginPath();ctx.arc(pos.x,pos.y,11,0,2*Math.PI);ctx.fill();ctx.fillStyle='#f3d175';ctx.font='600 12px Georgia, serif';ctx.textAlign='center';ctx.fillText(cell.cost+'',pos.x,pos.y+4);}
 if(b&&b.weather!=='sunny'){ctx.fillStyle=b.weather==='rain'?'#263c5b18':b.weather==='cloudy'?'#15233820':'#5a667210';ctx.fillRect(0,0,width,height);if(b.weather==='rain'){ctx.strokeStyle='#c8d9e84a';ctx.lineWidth=1;for(let i=0;i<60;i++){const x=(i*71+time*.08)%width,y=(i*97+time*.28)%height;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-4,y+12);ctx.stroke();}}}
 for(const [id,node]of buttons)if((id.startsWith('u')||id.startsWith('flag'))&&!activeIds.has(id)){node.remove();buttons.delete(id);}
 // Fit two-digit coordinates in the small margin around the City painting.
 const size=b?14:Math.min(14,Math.max(9,Math.floor(scale*1.23)));
 const corner=screen({x:BATTLEFIELD_BOUNDS.left,z:BATTLEFIELD_BOUNDS.top});
 ctx.fillStyle='#e9d9ad';ctx.font='600 '+size+'px Georgia, serif';ctx.textAlign='center';
 for(let q=0;q<13;q++){
  const a=screen(tilePoint(q,0));
  ctx.fillText(q+1,a.x,b?a.y-scale*1.12:corner.y-4);
 }
 for(let r=0;r<12;r++){
  const a=screen(tilePoint(0,r));
  ctx.fillText(r+1,b?a.x-scale*1.4:corner.x-9,a.y+4);
 }
 }
 function paint(time){
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  if(isRealm)china(time);else province(time);
  dirty=false;frames++;
 }
 function frame(time){if(!running)return;requestAnimationFrame(frame);if(document.hidden||time-lastFrame<33)return;lastFrame=time;onCourierMotion?.(courierMotion(game,time).moving);if(combat){if(!combatPaused)combatElapsed+=Math.min(100,Math.max(0,time-combatFrameTime));combatFrameTime=time;if(combatElapsed>=combatAnimationDuration(combat,game.s)){combat=combatQueue.shift()||null;combatCueCycle=0;combatElapsed=0;if(!combat){const callbacks=combatCallbacks;combatCallbacks=[];for(const fn of callbacks)fn();}}}if(combat&&!combatPaused){const phase=combatAnimationPhase(combat,combatElapsed,game.s);if(phase.phase!=='march')while(combatCueCycle<phase.cycle){combatCueCycle++;onCombatCue?.(combat,combatCueCycle);}}animate(time);if(mode==='china'&&!dirty&&!game.s.journey)return;paint(time);}
 const pointers=new Map();
 let drag=false,start=null,pinch=0;
 const local=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 function down(e){
  if(e.button>0)return;
  flight=null;
  canvas.setPointerCapture?.(e.pointerId);
  pointers.set(e.pointerId,local(e));start=local(e);
  drag=pointers.size>1;
  if(drag){
   const [a,b]=[...pointers.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y);
  }
 }
 function move(e){
  const old=pointers.get(e.pointerId);if(!old)return;
  const p=local(e);pointers.set(e.pointerId,p);
  if(pointers.size===2){
   const [a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);
   if(pinch&&d)zoom(pinch/d,{x:(a.x+b.x)/2,y:(a.y+b.y)/2});
   pinch=d;drag=true;
  }else if(start&&(drag||Math.hypot(p.x-start.x,p.y-start.y)>5)){
   drag=true;center.x-=(p.x-old.x)/scale;center.z-=(p.y-old.y)/scale;constrain();dirty=true;
  }
 }
 function chooseSeat(id){
  const repeat=id===game.s.selected;
  if(onSelect(id,false)===false)return;
  if(repeat&&scale<routeScale())travel(pointFor(game.province(id)),routeScale());
  else if(scale>=distanceToDetail()){
   const pt=screen(pointFor(game.province(id)));
   if(pt.x<62||pt.x>width-62||pt.y<40||pt.y>viewport-44)travel(pointFor(game.province(id)),scale);
  }
 }
 function release(e){
  if(!drag&&pointers.size===1&&pointers.has(e.pointerId)){
   const tap=local(e),p=coord(tap.x,tap.y);
   if(!isRealm){
    let best=null,min=1.05;
    for(let q=0;q<13;q++)for(let row=0;row<12;row++){
     const c=tilePoint(q,row),d=Math.hypot(c.x-p.x,c.z-p.z);
     if(d<min){min=d;best={q,r:row};}
    }
    if(best)onHex(best.q,best.r);
   }else{
    const name=names.find(n=>tap.x>=n.left&&tap.x<=n.right&&tap.y>=n.top&&tap.y<=n.bottom);
    const distance=s=>Math.hypot(s.x-tap.x,s.y-tap.y);
    const nearby=seats.filter(s=>distance(s)<23).sort((a,b)=>distance(a)-distance(b));
    if(name)chooseSeat(name.id);else if(nearby.length)chooseSeat(nearby[0].p.id);
   }
  }
  clear(e);
 }
 function clear(e){pointers.delete(e.pointerId);pinch=0;start=null;drag=true;}
 function wheel(e){e.preventDefault();zoom(e.deltaY>0?1.12:.88,local(e));}
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',clear);
 canvas.addEventListener('wheel',wheel,{passive:false});
 canvas.addEventListener('dblclick',e=>zoom(.6,local(e)));
 if(isRealm){
  // Pointer capture routes drags and pinches starting on a seat to the canvas.
  // The button itself remains available for Enter, Space and assistive clicks.
  labels.onpointerdown=down;
  labels.onwheel=wheel;
 }
 function zoom(n,pivot){
  if(!isRealm){scale=Math.max(5,Math.min(55,scale/n));dirty=true;return;}
  const max=Math.max(29,closeScale()*1.4);
  if(!pivot){
   const current=flight?.nextScale||scale;
   const target=pointFor(game.province(game.s.selected));
   if(n<1){
    const next=current<routeScale()?routeScale():current<closeScale()?closeScale():Math.min(current/n,max);
    travel(target,next);
   }else if(current>closeScale()+.1)travel(center,Math.max(closeScale(),current/n));
   else if(current>routeScale()+.1)travel(target,routeScale());
   else travel({...home},fit);
   return;
  }
  flight=null;
  const before=coord(pivot.x,pivot.y);
  scale=Math.min(max,Math.max(fit,scale/n));
  const after=coord(pivot.x,pivot.y);
  center.x+=before.x-after.x;center.z+=before.z-after.z;
  if(scale===fit)overview();else constrain();
  dirty=true;
 }
 const observer=new ResizeObserver(resize);observer.observe(canvas.parentElement);resize();update();requestAnimationFrame(frame);
 return {focus(id){if(isRealm)travel(pointFor(game.province(id)),Math.max(routeScale(),scale));else update();dirty=true;},overview,zoom,update,setAIDiagnostics(data){aiDiagnostics=data;dirty=true;},setQuality(){resize();},pauseCombat(value){combatPaused=value;combatFrameTime=performance.now();},afterCombat(fn){if(combat)combatCallbacks.push(fn);else fn();},get combatAnimating(){return !!combat;},get stats(){return {renderer:'Canvas 2D raster',frames,webgl:false,courierAnimation:mode==='china'?courierMotion(game,lastFrame):null,battlefieldPaintings:41,combatAnimation:combat?{units:combat.combatUnits.map(u=>u.id),type:combat.type,...combatAnimationPhase(combat,combatElapsed,game.s),queued:combatQueue.length}:null,aiOverlay:aiDiagnostics?{paths:aiDiagnostics.showPaths,jungles:aiDiagnostics.showJungles,unit:aiDiagnostics.unit.id,routeHexes:aiDiagnostics.route?.path.length??0,forestHexes:aiDiagnostics.jungles.length}:null};},destroy(){
  if(isRealm){
   realmViews.set(game,{width,height,center:{...center},scale,turn:game.s.turn,player:game.s.player,selected:game.s.selected});
   labels.onpointerdown=labels.onwheel=null;
  }
  running=false;onCourierMotion?.(false);combat=null;combatQueue=[];combatCallbacks=[];observer.disconnect();labels.replaceChildren();}};
}
