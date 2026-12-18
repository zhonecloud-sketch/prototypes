import {heights,coast,samplesPerDegree} from './heights.mjs';
import {pointFor,project} from '../geography.mjs?v=56';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const mix=(a,b,t)=>a+(b-a)*t;
const ridgeOrigin=project(84,48),ridgeEnd=project(140,14);
const snapshots=new WeakMap();

// Read once at launch. The game and battle RNG never participate in rendering.
export async function loadHeights(){
 if(!globalThis.DecompressionStream)return null;
 async function decode(encoded){
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):
   Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
 }
 const [grid,water]=await Promise.all([decode(heights),decode(coast)]);
 if(grid.length!==56*34*samplesPerDegree**2||water.length!==9*grid.length)
  throw Error('Incomplete terrain grid');
 return {grid,water};
}

function shadeTerrain({grid,water}){
 const cols=56*samplesPerDegree,rows=34*samplesPerDegree;
 const surface=document.createElement('canvas');
 const width=surface.width=cols*3,height=surface.height=rows*3;
 const c=surface.getContext('2d'),image=c.createImageData(width,height);
 const v=image.data,edges=new Int32Array(width);
 let seed=6613;
 const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
 // Calculate slopes on the small elevation grid once, then interpolate
 // both fields at the coastline resolution. This is the first mobile frame.
 const elevation=Int16Array.from(grid,n=>n<8?2*n:15+4*(n-8));
 const sample=(x,y)=>elevation[clamp(x,0,cols-1)+clamp(y,0,rows-1)*cols];
 const slope=new Int16Array(grid.length);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)
  slope[y*cols+x]=sample(x+1,y)-sample(x-1,y)+sample(x,y+1)-sample(x,y-1);
 const blend=(field,a,b,c,d,u,v)=>mix(mix(field[a],field[b],u),mix(field[c],field[d],u),v);
 for(let y=0;y<height;y++){
  const lat=48-y/(samplesPerDegree*3),north=clamp((lat-21)/15,0,1);
  const t=(y-1)/3,j=Math.floor(t),dryness=clamp((lat-32)/6,0,1);
  const topRow=Math.max(j,0)*cols,nextRow=Math.min(j+1,rows-1)*cols;
  for(let x=0;x<width;x++){
   const u=(x-1)/3,i=Math.floor(u),l=Math.max(i,0),rCol=Math.min(i+1,cols-1);
   const left=topRow+l,right=topRow+rCol,lowerLeft=nextRow+l,lowerRight=nextRow+rCol;
   const d=blend(elevation,left,right,lowerLeft,lowerRight,u-i,t-j),e=Math.max(0,d-15);
   const light=61*Math.tanh(blend(slope,left,right,lowerLeft,lowerRight,u-i,t-j)/42);
   const lon=84+x/(samplesPerDegree*3),dry=dryness*clamp((115-lon)/12,0,1);
   const hill=clamp((e-12)/66,0,1),peak=clamp((e-156)/36,0,1);
   const coverage=water[y*width+x]/4;
   let r=mix(175+49*north+38*dry-hill*69,239,peak)+light;
   let g=mix(192+17*north-6*dry-hill*46,230,peak)+light;
   let b=mix(142+15*north-13*dry-hill*34,209,peak)+light;
   if(coverage){
    const sea=Math.pow(Math.min(d,14)/14,3);
    const ripple=noise()*10+Math.cos(.083*x+Math.sin(y*.13))*2.2;
    r=mix(r,44+sea*53+ripple,coverage);g=mix(g,91+sea*55+ripple,coverage);
    b=mix(b,100+sea*43+ripple,coverage);
   }
   // A short vertical displacement gives the high ranges a visible near face.
   const top=Math.max(0,y-Math.round(e*e*.0003));
   for(let k=Math.min(edges[x],top);k<=(y===height-1?y:top);k++){
    const p=(x+k*width)*4,grain=noise()*15;
    v[p]=r+grain;v[p+1]=g+grain;v[p+2]=b+grain;v[p+3]=255;
   }
   edges[x]=top+1;
  }
 }
 c.putImageData(image,0,0);
 return surface;
}

function riverLines(map){
 const segments=map.rivers;
 if(segments.map(s=>s.name).join()!=='Yangtze,Han,Han,Huang,Yellow,Yangtze,Yangtze,Yangtze,Yangtze')
  return segments.map(s=>s.points);
 // Join disconnected Natural Earth reaches. The last estuary bends are schematic.
 const join=(...indices)=>indices.flatMap(i=>segments[i].points);
 return [join(2,1),join(3,4),[...join(6,5,0,7,8),[120.4,31.96],
  [120.65,32.04],[120.98,31.96],[121.42,31.52],[121.87,31.3]]];
}

function landPath(ctx,polygons,screen){
 ctx.beginPath();
 for(const poly of polygons){
  for(let i=0;i<poly.length;i++){
   const a=screen(project(...poly[i]));
   if(i)ctx.lineTo(a.x,a.y);else ctx.moveTo(a.x,a.y);
  }
  ctx.closePath();
 }
}

// The relief ends at the edge of the measured elevation grid. Carry the
// atlas paper out to the frame on tall phones and ultrawide displays.
let paper;
function atlasPaper(ctx,width,height){
 if(!paper){
  const tile=document.createElement('canvas');
  tile.width=tile.height=128;
  const c=tile.getContext('2d'),pixels=c.createImageData(128,128);
  let seed=213;
  for(let i=0;i<pixels.data.length;i+=4){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const grain=(seed>>>24)-128;
   pixels.data.set(grain<0?[70,45,16,-grain*.08]:[255,248,211,grain*.14],i);
  }
  c.putImageData(pixels,0,0);
  paper=c.canvas;
 }
 const shade=ctx.createRadialGradient(width/2,height/2,0,width/2,height/2,Math.hypot(width,height)/2);
 shade.addColorStop(0,'#ffedb34d');shade.addColorStop(.72,'#ebbf740c');shade.addColorStop(1,'#593c16a1');
 ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
 ctx.fillStyle=ctx.createPattern(paper,'repeat');ctx.fillRect(0,0,width,height);
}

export function realmGround(ctx,assets,map,screen,width,height,scale){
 const a=screen(ridgeOrigin),b=screen(ridgeEnd);
 ctx.fillStyle='#c8b888';ctx.fillRect(0,0,width,height);
 if(assets.elevations){
  if(!snapshots.has(assets))snapshots.set(assets,shadeTerrain(assets.elevations));
  ctx.drawImage(snapshots.get(assets),a.x,a.y,b.x-a.x,b.y-a.y);
  // Fade into an atlas margin only on extremely wide or tall screens.
  for(const [x,y,u,v] of [[a.x,0,30,0],[b.x,0,-30,0],[0,a.y,0,30],[0,b.y,0,-30]]){
   if((u&&x>0&&x<width)||(v&&y>0&&y<height)){
    const fade=ctx.createLinearGradient(x,y,x+u,y+v);
    fade.addColorStop(0,'#c8b888');fade.addColorStop(1,'#c8b88800');
    ctx.fillStyle=fade;
    ctx.fillRect(x-Math.sign(u),y-Math.sign(v),u||width,v||height);
   }
  }
  if(a.x>0||a.y>0||b.x<width||b.y<height)atlasPaper(ctx,width,height);
 }else{
  // Older embedded browsers can still play using the vector coastline.
  ctx.fillStyle='#447a81';ctx.fillRect(0,0,width,height);
  landPath(ctx,map.land,screen);ctx.fillStyle='#c3c393';ctx.fill();
 }
 ctx.lineCap=ctx.lineJoin='round';
 const line=clamp(scale*.22,1,3.8);
 for(const points of riverLines(map)){
  ctx.beginPath();
  for(const p of points){const q=screen(project(...p));ctx.lineTo(q.x,q.y);}
  ctx.lineWidth=line+1.3;ctx.strokeStyle='#f2e5b591';ctx.stroke();
  ctx.lineWidth=line;ctx.strokeStyle='#39758b';ctx.stroke();
 }
}

// Feather control colours near occupied cities. The game has routes and
// province seats, but does not define surveyable boundaries between them.
export function territories(ctx,screen,map,provinces,color,scale){
 ctx.save();landPath(ctx,map.land,screen);ctx.clip();
 const r=Math.min(90,scale*6);
 for(const p of provinces){
  if(p.owner===255)continue;
  const {x,y}=screen(pointFor(p));
  const shade=ctx.createRadialGradient(x,y,0,x,y,r);
  shade.addColorStop(0,color(p.owner)+'62');shade.addColorStop(1,color(p.owner)+'00');
  ctx.fillStyle=shade;ctx.fillRect(x-r,y-r,2*r,2*r);
 }
 ctx.restore();
}

// Keep an overview target at every seat, including dense clusters. Leave the
// selected marker anchored to its location and reserve space for the controls.
export function spaceSeats(seats,width,height,gap,avoid=[]){
 for(let pass=0;pass<22;pass++){
  let moved=false;
  for(let i=0;i<seats.length;i++)for(let j=i+1;j<seats.length;j++){
   const a=seats[i],b=seats[j],dx=b.x-a.x,dy=b.y-a.y;
   // A gate and its flag extend above the location used for pointer taps.
   const offset=dy+(a.keep?a.r*.6:0)-(b.keep?b.r*.6:0);
   const d=Math.min(Math.hypot(dx,dy),Math.hypot(dx,offset));
   const wanted=Math.max(gap,a.r+b.r+(a.selected||b.selected?6:3));
   if(d>=wanted-.12)continue;
   const delta=wanted-d,len=Math.hypot(dx,dy),ux=len?dx/len:1,uy=len?dy/len:0,k=a.selected?0:b.selected?1:.5;
   a.x-=delta*ux*k;a.y-=delta*uy*k;
   b.x+=delta*ux*(1-k);b.y+=delta*uy*(1-k);moved=true;
  }
  for(const p of seats){
   const margin=p.r+(p.selected?6:2),top=p.keep?p.r*2.1+2:margin;
   const [x,y]=[p.x,p.y];
   p.x=clamp(p.x,margin+3,width-margin-3);p.y=clamp(p.y,top+4,height-margin-3);
   for(const rect of avoid){
    const l=rect.left-margin,t=rect.top-margin,r=rect.right+margin,b=rect.bottom+top;
    if(p.x<=l||p.x>=r||p.y<=t||p.y>=b)continue;
    const options=[[l,p.y],[r,p.y],[p.x,t],[p.x,b]].filter(([u,v])=>
     u>=margin&&v>=top&&u<width-margin&&v<height-margin);
    options.sort(([u,v],[a,b])=>Math.hypot(u-p.x,v-p.y)-Math.hypot(a-p.x,b-p.y));
    if(options.length)[p.x,p.y]=options[0];
   }
   if(p.x!==x||p.y!==y)moved=true;
  }
  if(!moved)break;
 }
}

// Clip generous touch areas at the bisector between two close markers. A
// neighbouring button can never steal a tap at the centre of another one.
export function hitArea(a,seats){
 const radius=21;
 let poly=[[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]];
 for(const b of seats){
  if(b===a)continue;
  const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
  if(d2>8*radius*radius)continue;
  const edge=([x,y])=>x*dx+y*dy-d2/2;
  const clipped=[];
  for(let i=0;i<poly.length;i++){
   const p=poly[i],q=poly[(i+1)%poly.length],u=edge(p),v=edge(q);
   if(u<=0)clipped.push(p);
   if((u<=0)!==(v<=0))clipped.push([mix(p[0],q[0],u/(u-v)),mix(p[1],q[1],u/(u-v))]);
  }
  poly=clipped;
 }
 return 'polygon('+poly.map(([x,y])=>(x+radius).toFixed(1)+'px '+(y+radius).toFixed(1)+'px').join(',')+')';
}

function shape(ctx,diamond,radius,fill,edge,weight){
 ctx.beginPath();
 if(diamond){
  const r=radius*1.14;
  ctx.moveTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,0);ctx.closePath();
 }else ctx.arc(0,0,radius,0,Math.PI*2);
 ctx.fillStyle=fill;ctx.fill();
 ctx.strokeStyle=edge;ctx.lineWidth=weight;ctx.stroke();
}

function keep(ctx,headquarters,color){
 ctx.fillStyle='#2c2b2299';ctx.beginPath();ctx.ellipse(0,3,13,4,0,0,2*Math.PI);ctx.fill();
 ctx.fillStyle='#e9cca0';ctx.strokeStyle='#463322';ctx.lineWidth=1.1;
 ctx.fillRect(-10,-5,20,9);ctx.strokeRect(-10,-5,20,9);
 ctx.fillStyle='#412d21';ctx.fillRect(-2,-1,4,5);
 ctx.fillStyle='#ffe8ad';ctx.fillRect(-7,-11,14,5);
 const roof=(y,r)=>{
  ctx.beginPath();ctx.moveTo(-r,y);ctx.lineTo(-r*.65,y-.5);ctx.lineTo(-r*.28,y-5);
  ctx.lineTo(r*.28,y-5);ctx.lineTo(r*.65,y-.5);ctx.lineTo(r,y);
  ctx.lineTo(r*.7,y+3);ctx.lineTo(-r*.7,y+3);ctx.closePath();
  ctx.fillStyle=headquarters?color:'#23433f';ctx.fill();
  ctx.strokeStyle='#33291e';ctx.stroke();
  ctx.fillStyle='#ffdb92';ctx.fillRect(-r*.68,y+2,r*1.36,1);
 };
 roof(-8,14);roof(-16,10);
 ctx.fillStyle='#422b1b';ctx.fillRect(7,-26,1.5,16);
 ctx.beginPath();ctx.moveTo(8,-26);ctx.lineTo(18,-24);ctx.lineTo(16,-21);ctx.lineTo(18,-18);ctx.lineTo(8,-19);ctx.closePath();
 ctx.fillStyle=color;ctx.fill();ctx.lineWidth=.9;ctx.stroke();
}

export function drawSeat(ctx,s){
 const {x,y,selected,headquarters,color,r,event,controlled}=s;
 ctx.save();ctx.translate(x,y);
 if(selected||controlled){
  const ring=r+(selected?4:2);
  shape(ctx,false,ring,'#ffe89666','#453021',selected?4:3);
  shape(ctx,false,ring,'transparent',selected?'#ffe299':'#fffbdf',selected?2.4:1.3);
 }
 if(s.keep){
  ctx.save();ctx.scale(r/14,r/14);keep(ctx,headquarters,color);ctx.restore();
 }else{
  shape(ctx,s.frontier,r,color,'#372619',1.5);
  if(s.p.owner!==255)shape(ctx,s.frontier,r-1,'transparent','#ffefc9',1);
 }
 if(event){
  const d=r*.84;
  ctx.translate(-d,-d);shape(ctx,false,3.4,'#c32f20','#ffedaf',1.4);
 }
 ctx.restore();
}
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const rect=(x,y,w,h)=>({left:x-w/2,top:y-h/2,right:x+w/2,bottom:y+h/2});

// Try compact placements first. Important names can use a short leader to
// reach a gap without covering any other city or a previously placed label.
function placeName(s,w,h,occupied,width,height,extended){
 const gap=s.r+(s.selected?7:4),below=gap+h/2,above=-(s.keep?s.r*2.1+4:gap)-h/2;
 function tryAt(dx,dy){
  const x=clamp(s.x+dx,w/2+6,width-w/2-6),y=s.y+dy;
  const box=rect(x,y,w+4,h+4);
  if(box.top<4||box.bottom>height-4||occupied.some(r=>intersects(box,r)))return;
  return {x,y,box};
 }
 for(const dx of [0,w*.3,-w*.3]){
  const here=tryAt(dx,below)||tryAt(dx,above);
  if(here)return here;
 }
 for(const dy of [-3,12,-14]){
  const here=tryAt(-gap-w/2,dy)||tryAt(gap+w/2,dy);
  if(here)return here;
 }
 if(!extended)return;
 const range=s.selected?Math.max(115,Math.min(175,width*.43)):78;
 let best,score=Infinity;
 for(let dy=-range;dy<=range;dy+=5)for(let dx=-range;dx<=range;dx+=5){
  const d=Math.hypot(Math.max(0,Math.abs(dx)-w/2),Math.max(0,Math.abs(dy)-h/2));
  if(d>score)continue;
  const pos=tryAt(dx,dy);
  if(!pos)continue;
  const endX=clamp(s.x,pos.box.left+4,pos.box.right-4);
  const endY=clamp(s.y,pos.box.top+4,pos.box.bottom-4);
  const crosses=occupied.some(r=>{
   if(r.id===s.p.id)return false;
   for(let t=.15;t<1;t+=.15){
    const x=mix(s.x,endX,t),y=mix(s.y,endY,t);
    if(x>r.left&&x<r.right&&y>r.top&&y<r.bottom)return true;
   }
   return false;
  });
  const cost=d+Math.hypot(dx,dy)*.2+(crosses?36:0);
  if(cost<score){score=cost;best={...pos,endX,endY};}
 }
 return best;
}

export function drawNames(ctx,seats,blocked,width,height,level,settings){
 const compact=width<550||height<340,detail=level!=='overview';
 const cap=level==='local'?seats.length:detail?(compact?17:30):(compact?10:17);
 const candidates=seats.slice(),hits=[],areas=new Set();
 const occupied=[...blocked,...seats.map(s=>{
  const r=s.r+(s.selected?5:1);
  return {...rect(s.x,s.y-(s.keep?s.r*.55:0),2*r+2,s.keep?s.r*2.85+3:r*2),id:s.p.id};
 })];
 const area=s=>Math.floor(s.x*4/width)+4*Math.floor(s.y*4/height);
 function rank(s){
  if(s.selected)return 0;
  if(s.current)return 1;
  if(s.event&&(s.controlled||s.nearby))return 2;
  if(s.connected&&(detail||s.canReach))return 3;
  if(s.controlled)return 4;
  if(s.nearby)return 5;
  // Spend remaining labels on geographic context across the visible map.
  return 6+(areas.has(area(s))?5:0)+(s.event?0:s.headquarters?1:s.frontier?2:3);
 }
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 while(candidates.length&&hits.length<cap){
  candidates.sort((a,b)=>rank(a)-rank(b)||a.p.id-b.p.id);
  const s=candidates.shift(),p=s.p;
  const strong=s.selected||detail&&s.connected;
  const size=(compact?13:15)+(s.selected?1:0);
  const name=settings.names==='chinese'&&p.zh?p.zh.split(' · ')[0]:p.name;
  const numbered=detail&&settings.showNumbers!==false;
  ctx.font='600 '+size+'px Georgia,serif';
  const opts=numbered?[p.id+'  '+name,name]:[name];
  for(const text of opts){
   const w=Math.ceil(ctx.measureText(text).width)+(strong?12:5),h=size+(strong?8:5);
   const pos=placeName(s,w,h,occupied,width,height,s.selected||s.current||
    (hits.length<5&&(s.connected||s.controlled||s.event)));
   if(!pos)continue;
   const {x,y,box,endX,endY}=pos;
   if(endX!==undefined){
    ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(endX,endY);
    ctx.strokeStyle='#fff0c2';ctx.lineWidth=2.7;ctx.stroke();
    ctx.strokeStyle='#593921';ctx.lineWidth=1.2;ctx.stroke();
   }
   if(strong){
    ctx.fillStyle=s.selected?'#8c3426':'#183d37';
    ctx.strokeStyle='#ffdc94';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,4);ctx.fill();ctx.stroke();
   }else{
    ctx.strokeStyle='#fff2d3e6';ctx.lineWidth=3.5;ctx.strokeText(text,x,y+.5);
   }
   ctx.fillStyle=strong?'#fff0c9':'#322819';ctx.fillText(text,x,y+.5);
   hits.push({...box,id:p.id});occupied.push(box);areas.add(area(s));break;
  }
 }
 ctx.restore();
 return hits;
}

export function drawCompass(ctx,x,y){
 ctx.save();ctx.translate(x,y);
 shape(ctx,false,22,'#132e2bd9','#d2b474',1.4);
 shape(ctx,false,18,'transparent','#e1c48180',1);
 for(let i=0;i<32;i++){
  ctx.rotate(Math.PI/16);
  ctx.fillStyle='#f2d58d';ctx.fillRect(0,16,1,i%4===0?3:1);
 }
 for(const color of ['#e7c488','#b53e23']){
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-4,0);ctx.lineTo(0,15);ctx.lineTo(4,0);
  ctx.closePath();ctx.fill();ctx.rotate(Math.PI);
 }
 shape(ctx,false,2,'#132e2b','#d2b474',1);
 ctx.fillStyle='#fff5d7';ctx.strokeStyle='#352f20';ctx.lineWidth=2;
 ctx.font='bold 12px Georgia';ctx.textAlign='center';ctx.strokeText('N',0,-24);ctx.fillText('N',0,-24);
 ctx.restore();
}
