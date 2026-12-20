// Council map. The painted terrain is schematic. The campaign's original
// two-way connections, never the distance on the painting, determine access.
(() => {
'use strict';
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const mix = (a,b,t) => a+(b-a)*t;
const colors=['#2562a6','#317d49','#b53725','#864690','#ba7328','#28686b','#945531','#0e776a','#a12624','#6b7443','#276579','#886036','#696138','#52367e','#ad5028','#655430','#914467','#426857','#2c5973','#735b98','#327371','#97423c'];
const color = id => colors[id] || '#706c5e';
const points = [null,
 [1940,165],[1580,218],[1385,185],[896,240],[975,410],[1385,436],[1168,302],[1648,400],
 [1370,663],[1050,671],[795,563],[576,642],[369,557],[263,399],[380,209],
 [1610,723],[1220,844],[1504,939],[918,882],[754,1035],[1020,1320],[1180,1116],[798,1296],
 [1787,981],[1648,1099],[1792,1260],[1455,1272],[1362,1056],[566,850],[347,820],
 [538,1112],[295,1170],[188,982],[184,1340],[258,1565],[38,1510],[1172,1645],[880,1582],
 [664,1745],[574,1445],[398,1785],[-104,150],[-133,498],[1110,42],[1737,80],
 [2120,178],[2230,343],[2346,827],[2432,922],[588,2085],[544,1951],[-184,1415],[-79,1636]
];
const axes = [
 [[88,-280],[99,40],[104,300],[108,560],[111,814],[112.45,1050],[114.51,1370],[118,1630],[121.5,1900],[133,2520]],
 [[47,-300],[41,160],[38,330],[36,455],[34.7,665],[33,863],[31,1050],[28,1340],[24,1570],[21,1790],[16,2110]]
];
function project(pt){
 return pt.map((v,n)=>{
  const a=axes[n];let i=1;
  while(i<a.length-1 && (n ? v<a[i][0] : v>a[i][0])) i++;
  return mix(a[i-1][1],a[i][1],(v-a[i-1][0])/(a[i][0]-a[i-1][0]));
 });
}
const coast=new Path2D();
for(const ring of HAN.map.land){
 let first=true;
 for(const xy of ring) {
  let [x,y]=project(xy);
  if(xy[0]===90)x=-1600;
  if(xy[0]===133&&xy[1]>40)x=4100;
  if(xy[1]===47)y=-1500;
  if(xy[1]===16&&xy[0]<110)y+=Math.max(0,(xy[0]-94)*2);
  if(first)coast.moveTo(x,y);else coast.lineTo(x,y);
  first=false;
 }
 coast.closePath();
}
// Keep the Yellow River clear of the central city banners as the scale changes.
const labels=[['YELLOW RIVER',1152,524,-.15],['YANGTZE',1285,1196,-.25],['EAST CHINA SEA',2090,1230,0]];
function watercourse(segments,offset){
 const samples=segments.flatMap(i=>HAN.map.rivers[i].points.map(project));
 if(segments[0]===6)samples.push(project([120.8,31.9]),project([121.9,31.5]));
 if(segments[0]===3)samples.push(project([119.3,37.87]));
 const p=new Path2D();
 const knots=[];
 for(let i=0;i<samples.length-1;i++){
  const [x,y]=samples[i],[u,v]=samples[i+1];
  const n=Math.ceil(Math.hypot(x-u,y-v)/13);
  for(let j=0;j<n;j++){
   const X=mix(x,u,j/n),Y=mix(y,v,j/n);
   const dx=Math.sin(Y*.12)*2+Math.sin(Y*.033)*5;
   const dy=Math.cos(X*.09)*2+Math.cos(X*.048)*4;
   knots.push([X+dx,Y+dy-offset*clamp((X-740)/300,0,1)*clamp((1570-X)/195,0,1)]);
  }
 }
 p.moveTo(...knots[0]);
 for(let i=0;i<knots.length-1;i++){
  const [x,y]=knots[i],[u,v]=knots[i+1];
  p.quadraticCurveTo(x,y,(x+u)/2,(y+v)/2);
 }
 p.lineTo(...samples.at(-1));return p;
}
const river=watercourse([3,4],66);
const inlets=[watercourse([2,1],0),watercourse([6,5,0,7,8],0)];
const hash=n => Math.sin(n*37.16+3.5)*.5+.5;
const P = Math.PI*2;
function stroke(c,path,w,col) { c.strokeStyle=col;c.lineWidth=w;c.stroke(path); }
function line(c,x,y,u,v,w,col){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=w;c.strokeStyle=col;c.stroke();}
function oval(c,x,y,a,b,fill,border,w=1) {
 c.beginPath();c.ellipse(x,y,a,b,0,0,P);
 if(fill){c.fillStyle=fill;c.fill();}
 if(border){c.strokeStyle=border;c.lineWidth=w;c.stroke();}
}
function ramp(c,x,y,u,v,...colors){
 const g=c.createLinearGradient(x,y,u,v);
 colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));return g;
}
function halo(c,x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function road(a,b) {
 const [x,y]=points[a],[u,v]=points[b],dist=Math.hypot(x-u,y-v);
 const bend=((a+b)%2?1:-1)*.125;
 const path=new Path2D();path.moveTo(x,y);
 const steps=Math.ceil(dist/18);
 for(let i=1;i<=steps;i++){
  const t=i/steps,offset=(Math.sin(t*Math.PI)*bend+Math.sin(t*14)*.024+(hash(i+a*b)-.5)*.022)*Math.sin(Math.PI*t);
  path.lineTo(mix(x,u,t)+(v-y)*offset,mix(y,v,t)-(u-x)*offset);
 }
 return path;
}
const roads=HAN.scenarios[0].cities.flatMap(city=>city.neighbors.filter(n=>n>city.id).map(n=>[city.id,n,road(city.id,n)]));
// Province boundaries use the perpendicular bisectors between adjacent
// seats as a starting point. Vary the shared edges to follow the terrain.
const regions = points.map((point,i)=>{
 if(!point)return;
 let poly=[[-600,-350],[2800,-350],[2800,2400],[-600,2400]];
 for(const q of points.slice(1)){
  if(q===point)continue;
  const [x,y]=point,[u,v]=q,side=([a,b])=>(a-(u+x)/2)*(u-x)+(b-(v+y)/2)*(v-y);
  const out=[];
  for(let j=0;j<poly.length;j++){
   const a=poly[j],b=poly[(j+1)%poly.length],l=side(a),r=side(b);
   if(l<=0)out.push(a);
   if((l>0)!==(r>0))out.push([mix(a[0],b[0],l/(l-r)),mix(a[1],b[1],l/(l-r))]);
  }
  poly=out;
 }
 const path=new Path2D();
 for(let j=0;j<poly.length;j++){
  const a=poly[j],b=poly[(j+1)%poly.length];
  const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/7);
  for(let k=0;k<n;k++){
   const x=mix(a[0],b[0],k/n),y=mix(a[1],b[1],k/n);
   path.lineTo(x+10*Math.sin(y/33)+2*Math.cos(x/4+y/7),y+10*Math.sin(x/35)+3*Math.sin(x/7-y/9));
  }
 }
 path.closePath();return path;
});
// Rendered when offline and the optional painting is unavailable.
function sketch(c,{left,right,top,bottom}){
 c.fillStyle=ramp(c,0,0,750,1540,'#bca671','#beaf7c','#869768','#56735a');c.fillRect(-1600,-1500,5700,4900);
 for(let i=0;i<1550;i++){
  const x=hash(i*3)*3800-700,y=hash(i*35)*2800-350,r=hash(i*61)*98+34;
  if(x+r<left||x-r>right||y+r<top||y-r>bottom)continue;
  halo(c,x,y,r,i%2?'#324d3a46':'#ffde9b40');
 }
 for(let j=-8;j<120;j++){
  if(j*20+20<top||j*20-50>bottom)continue;
  for(let k=0;k<38;k++){
   const i=j*39+k,x=hash(i)*3120-380,y=j*20+hash(i*9)*20;
   if(x+50<left||x-50>right)continue;
   if(Math.sin(x/160)+Math.cos(y/121)+.8*hash(i*13)>.1)continue;
   const h=hash(i*38)*43+7;
   c.fillStyle=ramp(c,x,y-h,x,y,'#444438c9','#53604503');
   c.beginPath();c.moveTo(x-h,y);c.lineTo(x-h*.4,y-h*.37);c.lineTo(x,y-h);c.lineTo(x+h*.32,y-h*.68);c.lineTo(x+h,y);c.fill();
   c.fillStyle='#ffebc547';c.beginPath();c.moveTo(x-h,y);c.lineTo(x,y-h);c.lineTo(x-h*.13,y-h*.46);c.fill();
  }
 }
}
// Batch the water texture once instead of issuing 2500 strokes per pan frame.
const waves=new Path2D();
for(let i=0;i<2500;i++){
 const x=hash(i*217)*3400-300,y=hash(i*380)*2800-400;
 waves.moveTo(x,y);waves.lineTo(x+10+hash(i)*26,y+.15);
}
function paintGround(c,img,bounds) {
 c.fillStyle=ramp(c,1100,250,2380,1900,'#609496','#386a73','#163c48');
 c.fillRect(-2200,-1500,7100,5200);
 c.lineJoin='round';c.lineCap='round';
 for(const w of [52,29,16,7])stroke(c,coast,w,'#c6ece422');
 stroke(c,waves,1,'#cee5d71e');
 c.save();c.clip(coast);
 if(img) {
  const w=2090,h=1500;
  for(let i=-1;i<3;i++)for(let j=-1;j<3;j++){
   if((i+1)*w-39<bounds.left||i*w-41>bounds.right||(j+1)*h-29<bounds.top||j*h-31>bounds.bottom)continue;
   c.save();c.translate((i+Math.abs(i%2))*w-40,(j+Math.abs(j%2))*h-30);
   c.scale(i%2?-1:1,j%2?-1:1);c.drawImage(img,-.4,-.4,w+1,h+1);c.restore();
  }
  c.fillStyle='#dfbf7915';c.fillRect(-1000,-1200,5000,4000);
 } else sketch(c,bounds);
 c.globalAlpha=.8;
 for(const p of [river,...inlets]){
  const w=p===river?7.7:5;
  for(const [width,col] of [[w+4,'#3b3e2d61'],[w+1.4,'#efdfac91'],[w,'#2c5f65'],[w*.66,'#52858b'],[w*.22,'#a7c2b7c2']])stroke(c,p,width,col);
 }
 c.restore();
 stroke(c,coast,2.2,'#eadba9bd');
}
// Layered silk, a wooden crossbar and a cloth edge. All banners stay
// attached to the city during pan and zoom, independent of simulation time.
function standard(c,owner,glyph,phase){
 c.save();
 const col=color(owner),w=31,h=50;
 c.translate(-w/2,-77);
 line(c,-3,-5,-3,71,3,'#231d16');line(c,-3,-5,-3,70,1,'#be9057');
 oval(c,-3,-7,2.8,3,'#e1b566','#4a321c');line(c,-7,0,w+3,-1,3.8,'#281710');line(c,-8,-1,w+3,-2,1.2,'#f8d782');
 for(const k of [-7,w+3])oval(c,k,-1,1.8,2.5,'#e2b765');
 const d=2*Math.sin(phase);
 let shape=new Path2D();
 shape.moveTo(0,0);shape.lineTo(w,-1);shape.quadraticCurveTo(w-1,18,w+d,h-3);shape.lineTo(w*.52+d,h+5);shape.lineTo(d,h-2);shape.quadraticCurveTo(-2,30,0,0);
 c.shadowColor='#221709b3';c.shadowBlur=5;c.shadowOffsetY=3;c.fillStyle=col;c.fill(shape);c.shadowColor='transparent';
 stroke(c,shape,1.7,'#2b1a0c');stroke(c,shape,1,'#f0cb80');
 c.save();c.clip(shape);c.fillStyle=ramp(c,0,0,w,0,'#0a070574','#fff8bf0d','#07060526','#fff7bb30','#0f09083b');c.fillRect(-3,0,40,62);
 c.fillStyle=ramp(c,0,0,0,h,'#15110a7a','#25171400','#0b0a1269');c.fillRect(-3,0,40,62);
 c.save();c.translate(w*.09,2.5);c.scale(.82,.87);stroke(c,shape,1,'#ffde8eac');c.restore();
 c.font='bold 21px "Kaiti SC","STKaiti","Songti SC","Noto Serif CJK SC",serif';c.textBaseline='middle';c.textAlign='center';c.fillStyle='#fff3c9';c.shadowColor='#1d120e';c.shadowBlur=2;c.shadowOffsetY=1;
 c.fillText(glyph,15.5,23);c.restore();
 c.restore();
}
function fort(c){
 for(let i=0;i<3;i++){
  const x=(i-1)*17,y=i===1?-7:1;
  c.fillStyle='#f1d595';c.fillRect(x-9,y-9,18,20);
  c.fillStyle='#473222';c.fillRect(x-4,y,8,12);
  for(const k of [0,-7]){
   c.fillStyle='#59442e';c.beginPath();c.moveTo(x-15,y-5+k);c.lineTo(x,y-15+k);c.lineTo(x+15,y-5+k);c.fill();
   line(c,x-15,y-5+k,x+15,y-5+k,1.5,'#f4d28d');
  }
 }
}
function cityArt(c,img,city,size){
 const cell=city.id===10?0:city.id===9?2:[24,26,37,39,48,49,50].includes(city.id)?3:[14,15,29,30,33,34,42,43].includes(city.id)?5:([0,1,2,4,7])[city.id%5];
 const w=img?.width/4,h=img?.height/2;
 c.shadowColor='#140d03ac';c.shadowOffsetY=3;c.shadowBlur=5;
 if(img)c.drawImage(img,cell%4*w+.5,Math.floor(cell/4)*h+.5,w-1,h-1,-size/2,-size*.46,size,size*.81);
 else fort(c);
 c.shadowColor='transparent';
}
function route(c,a,b,phase,zoom){
 const [x,y]=points[a],[u,v]=points[b],d=Math.hypot(x-u,y-v);
 if(d<1)return;
 c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x));
 const p=new Path2D();const edge=Math.min(d*.26,(zoom<.37?19:59*Math.pow(zoom,.5))/zoom);
 p.moveTo(edge,-edge*.25);p.quadraticCurveTo(d*.5,-d*.17,d-edge, -edge*.25);
 stroke(c,p,7/zoom,'#361b0c9c');stroke(c,p,4/zoom,'#f8b43b');
 c.setLineDash([7/zoom,11/zoom]);c.lineDashOffset=-phase*7/zoom;stroke(c,p,2/zoom,'#fff6bd');c.setLineDash([]);
 c.translate(d-edge,-edge*.25);c.rotate(.23);c.scale(1/zoom,1/zoom);
 const tip=new Path2D('M 7 0 L -9 -7 L -5 0 L -9 7 Z');c.fillStyle='#ffcd56';c.fill(tip);stroke(c,tip,1,'#614217');c.restore();
}

function create(canvas,media,inspect) {
 const c=canvas.getContext('2d',{alpha:false});
 const backing=document.createElement('canvas'),bc=backing.getContext('2d',{alpha:false});
 let w=0,h=0,dpr=1,scale=1,homeScale=1,fit=1,zoom=1,cx=1210,cy=660,layer='terrain';
 let art=null,towns=null,view=null,hit=[],hot=null,dirty=true,drawn=0,frame=0,drag=null;
 let visible=false,clearMap=false,framing='home';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const onFrame=(t)=>{
  frame=0;
  if(!view||!visible||document.hidden)return;
  if(dirty||!drawn||t-drawn>80){
   if(dirty)background();
   render(reduced?0:t*.002);drawn=t;
  }
  if(!reduced&&view.animate!==false&&(scale>=.37||view.from&&view.to&&view.from!==view.to))start();
 };
 function start(){ if(!frame)frame=requestAnimationFrame(onFrame); }
 function refresh(){dirty=true;start();}
 media('artwork/china-relief-v9.webp').then(img=>{art=img;refresh()});
 media('artwork/capitals-v9.webp').then(img=>{towns=img;refresh()});
 const screen=([x,y])=>[(x-cx)*scale+w/2,(y-cy)*scale+h/2];
 const iconScale=z=>clamp(z**.63,.48,1.3);
 function constrain(){
  cx=clamp(cx,-195,2448);cy=clamp(cy,30-40/scale,2100+16/scale);
  if(scale<=fit){cx=1124;cy=1064;}
 }
 function resize(){
  const r=canvas.getBoundingClientRect();
  if(w!==Math.round(r.width)||h!==Math.round(r.height))cancelGesture();
  visible=Math.round(r.width)>0&&Math.round(r.height)>0;
  if(!visible)return;
  w=Math.round(r.width);h=Math.round(r.height);
  clearMap=window.getComputedStyle(canvas).getPropertyValue('--clearmap').trim()==='1';
  dpr=Math.min(window.devicePixelRatio||1,2,2400/w,1900/h);
  backing.width=canvas.width=Math.round(w*dpr);backing.height=canvas.height=Math.round(h*dpr);
  fit=clearMap?Math.min((w-32)/2616,(h-32)/2043):Math.min((w-46)/2710,(h-106)/2115);
  fit=Math.max(.01,fit);
  homeScale=Math.max(fit*1.2,clearMap?Math.min(w/575,h/260,Math.max(.62,w/1100,h/880)):
   Math.min(w/690,h/480,Math.max(.55,w/1100,h/880)));
  if(framing==='home'&&view)return home();
  if(framing==='overview')return overview();
  if(Array.isArray(framing))return focus(...framing);
  scale=clamp(zoom*homeScale,fit,homeScale*3.2);constrain();refresh();
 }
 function focus(a,b,detail=false){
  if(!a||!points[a])return overview();
  const [x,y]=points[a],[u,v]=points[b]||points[a];
  cx=(x+u)/2;cy=(y+v)/2;
  const dx=Math.abs(x-u),dy=Math.abs(y-v),limit=homeScale*(detail?1.36:1);
  if(clearMap){
   // Account for the tall standards above the towns and nameplates below.
   // Marker size changes nonlinearly with zoom and switches to dots at .37.
   let lo=fit,hi=limit;
   for(let n=0;n<12;n++){
    const z=(lo+hi)/2,k=iconScale(z);
    const width=z<.37?66:Math.max(108,118*k),height=z<.37?38:136*k+38;
    if(dx*z+width<=w&&dy*z+height<=h)lo=z;else hi=z;
   }
   scale=lo;
   const offset=scale<.37?-clamp((h-dy*scale)/2-18,0,10):34*iconScale(scale)-12;
   cy-=offset/scale;
  }else scale=Math.max(fit,Math.min(limit,(w-97)/Math.max(1,dx),(h-121)/Math.max(1,dy)));
  zoom=scale/homeScale;framing=[a,b,detail];constrain();refresh();
 }
 function home(){
  if(!view)return;
  focus(view.from||view.ruler?.home,view.to);framing='home';
 }
 function overview(){scale=fit;zoom=scale/homeScale;framing='overview';constrain();refresh();}
 function magnify(f,x=w/2,y=h/2) {
  const old=scale;
  scale=clamp(scale*f,fit,homeScale*3.2);zoom=scale/homeScale;
  cx+=(x-w/2)*(1/old-1/scale);cy+=(y-h/2)*(1/old-1/scale);
  framing=scale===fit?'overview':null;constrain();refresh();
 }
 function background(){
  dirty=false;
  bc.setTransform(dpr,0,0,dpr,0,0);bc.fillStyle='#223e42';bc.fillRect(0,0,w,h);
  bc.save();bc.translate(w/2,h/2);bc.scale(scale,scale);bc.translate(-cx,-cy);
  const left=cx-w/2/scale,right=cx+w/2/scale,top=cy-h/2/scale,bottom=cy+h/2/scale;
  paintGround(bc,art,{left,right,top,bottom});
  const {s,selected}=view;
  if(layer==='borders'){
   bc.save();bc.clip(coast);
   for(const city of s.cities) {
    const p=regions[city.id];
    bc.fillStyle=color(city.owner)+'8c';bc.fill(p);stroke(bc,p,2.5/scale,'#271b10b0');stroke(bc,p,1.2/scale,'#f9e3adce');
   }
   bc.restore();
  }
  const detailed=layer==='roads';
  bc.lineJoin='round';bc.lineCap='round';
  for(const [a,b,p] of roads){
   const active=selected===a||selected===b;
   const weight=clamp(scale,.48,1.3)/scale;
   if(!active&&!detailed&&scale<.38)continue;
   const strength=active?1:detailed?.94:.62;bc.globalAlpha=strength;
   stroke(bc,p,weight*(active?6:4),'#352916b5');
   if(detailed||active)bc.setLineDash([6/scale,4/scale]);
   stroke(bc,p,weight*(active?3.8:detailed?2.5:1.9),active?'#ffe7a1':'#f0d598');
   bc.setLineDash([]);
  }
  bc.globalAlpha=1;
  if(scale>.46)for(const [txt,x,y,r] of labels){
   bc.save();bc.translate(x,y);bc.rotate(r);bc.textAlign='center';bc.font='italic 13px Georgia,serif';bc.letterSpacing='3px';bc.fillStyle='#e1ebce';bc.shadowColor='#172418';bc.shadowBlur=4;bc.fillText(txt,0,0);bc.restore();
  }
  // A very tall or very wide overview can reveal the straight cropped
  // edges of the geographic data. Let the chart fade into the margin.
  function margin(x,y,u,v){
   bc.fillStyle=ramp(bc,x,y,u,v,'#142d2c00','#142d2c77','#142d2c');
   bc.fillRect(left-1,top-1,right-left+2,bottom-top+2);
  }
  if(left< -360)margin(-360,0,-1480,0);
  if(right>2650)margin(2650,0,3950,0);
  if(top< -160)margin(0,-160,0,-1390);
  if(bottom>1800)margin(0,1800,0,2115);
  bc.restore();
  const vignette=bc.createRadialGradient(w*.5,h*.48,Math.min(w,h)*.13,w*.5,h*.5,Math.hypot(w,h)*.54);
  vignette.addColorStop(0,'#09212000');vignette.addColorStop(.67,'#0a211c24');vignette.addColorStop(1,'#030e0edb');
  bc.fillStyle=vignette;bc.fillRect(0,0,w,h);
  bc.fillStyle=ramp(bc,0,0,0,h,'#07141656','#06151200','#06151200','#07161000','#08131355');bc.fillRect(0,0,w,h);
 }
 function render(phase){
  const {s,ruler,from,to,selected}=view;
  c.setTransform(1,0,0,1,0,0);c.drawImage(backing,0,0);c.setTransform(dpr,0,0,dpr,0,0);
  const mini=scale<.37,small=scale<.61,unit=iconScale(scale);
  c.imageSmoothingQuality='high';
  if(from&&to&&from!==to){
   c.save();c.translate(w/2,h/2);c.scale(scale,scale);c.translate(-cx,-cy);
   route(c,from,to,phase,scale);c.restore();
  }
  const rows=[];
  for(const city of s.cities){
   const [x,y]=screen(points[city.id]);
   if(x< -70||x>w+70||y< -55||y>h+110)continue;
   const id=city.id,owner=s.rulers.find(r=>r.id===city.owner),own=owner&&owner.id===ruler?.id;
   const current=id===selected||id===hot,capital=owner?.home===id,focus=id===from||id===to;
   rows.push({city,id,owner,own,x,y,capital,current,focus,rank:current?0:focus?1:own?2:capital?3:owner?4:5});
  }
  hit=[];
  const compact=w<595;
  const occupied=clearMap?(w>=360&&h>=200?[{x:w-48,y:0,w:48,h:48}]:[]):
   [{x:0,y:0,w:compact?180:355,h:compact?50:70},{x:w-(compact?60:100),y:0,w:100,h:compact?60:105},
   {x:0,y:h-(compact?52:73),w:compact?160:Math.min(445,w*.58),h:80},
   {x:w-(compact?85:72),y:h-(compact?85:225),w:96,h:240}];
  rows.sort((a,b)=>b.rank-a.rank);
  for(const row of rows){
   const {city,x,y,owner,own,id,capital,current,focus}=row;
   const col=color(city.owner);
   c.save();c.translate(x,y);
   let radius=11,top=10;
   if(mini){
    const r=clamp(23*scale,3.7,7)*(capital?1.15:1);
    radius=top=r+(focus||current?5:2);
    oval(c,0,0,r+1,r+1,col,'#141c18',2);oval(c,0,0,r,r,null,own?'#ffdc78':'#e9d7ae',own?2:1);
    if(capital)oval(c,0,0,r*.41,r*.41,'#fff3c2');
    if(focus||current)oval(c,0,0,r+4,r+4,null,'#ffcc5f',2);
   } else {
    const size=unit*(focus||current?1.16:1)*(capital?1:owner?.93:.79);
    c.scale(size,size);radius=36*size;top=(owner?87:29)*size;
    if(current||focus||own){
     const active=current||focus;
     const hi=id===to&&from!==to?'#ffad4f':'#ffdc74';
     const t=Math.sin(phase*1.4);
     halo(c,0,2,67,active?hi+'9a':hi+'42');
     oval(c,0,3,46,24,'#ad74213a','#714115',4);
     oval(c,0,3,46,24,null,hi,2);
     if(active)oval(c,0,3,51+t*2,27+t,null,'#ffdf8bd6',1.2);
    }
    oval(c,0,4,35,15,'#1d1b149d');
    if(owner)standard(c,owner.id,(owner.id>15?owner.name[0]:owner.zh[0]),phase+id*1.5);
    cityArt(c,towns,city,owner?78:63);
   }
   c.restore();
   row.top=top;row.radius=radius;
   occupied.push({x:x-radius,y:y-top,w:2*radius,h:top+radius*.67,id,
    centre:!focus&&!current?[x,y,mini?3:radius*.7]:null});
   if(x+radius>=0&&x-radius<=w&&y+radius>=0&&y-top<=h)hit.push({x,y,radius,top,id});
  }
  rows.sort((a,b)=>a.rank-b.rank);
  for(const {city,id,x,y,owner,own,focus,current,capital,top,radius} of rows){
   if(x<0||x>w||y<0||y>h)continue;
   if(mini&&!current&&!focus&&!capital&&!own)continue;
   const strong=current||focus||own;
   const size=(mini?12:small?13:clamp(16*unit,14,19))+(strong?1:0);
   c.font=(strong?'bold ':'')+size+'px Georgia,"Times New Roman",serif';
   c.textAlign='center';c.textBaseline='middle';
   const name=city.name;
   const width=Math.ceil(c.measureText(name).width)+(mini?9:clearMap&&w<360?12:21),height=size+(mini?5:9);
   const bw=width/2,bh=height/2,px=clamp(x,bw+4,w-bw-4);
   const py=y+(mini?Math.max(10,radius+2):unit*(focus||current?32:owner?26:20))+bh;
   const slots=[[px,py]];
   if(focus||current){
    // Prefer nearby alternatives before connecting a more distant
    // nameplate in dense areas. Keep the city centre free for tapping.
    const above=y-top-4-bh;
    for(const dx of [0,12,-12,24,-24]){
     if(dx)slots.push([px+dx,py]);
     slots.push([px+dx,above]);
    }
    for(const dy of [0,-12,12,-24,24])slots.push([x+radius+bw+5,y+dy],[x-radius-bw-5,y+dy]);
    if(mini)for(let d=30;d<h*.5;d+=12)slots.push([px,y-d-bh],[px,y+d+bh]);
    if(mini)for(let d=20;d<w*.5;d+=12)slots.push([x-bw-d,y],[x+bw+d,y]);
    if(mini)for(const v of y>h/2?[h-bh-5,bh+5]:[bh+5,h-bh-5])slots.push([bw+5,v],[w-bw-5,v]);
   }
   let box;
   // An active city's name can cover an adjacent flag tip as a last
   // resort. Never cover another label or a town's central hit target.
   for(let pass=0;pass<=Number(focus||current)&&!box;pass++){
    for(const [u,v] of slots){
     if(u-bw<3||u+bw>w-3||v-bh<3||v+bh>h-3)continue;
     if(occupied.some(b=>{
      if(b.id===id)return false;
      if(pass&&b.centre){
       const [mx,my,r]=b.centre;
       return Math.abs(mx-u)<bw+2+r&&Math.abs(my-v)<bh+1+r;
      }
      return b.x<u+bw+2&&u-bw-2<b.x+b.w&&b.y<v+bh+1&&v-bh-1<b.y+b.h;
     }))continue;
     box={x:u-bw-2,y:v-bh-1,w:width+4,h:height+2,id};
     if(mini&&(Math.abs(y-v)>bh+24||Math.abs(x-u)>bw+18))line(c,x,y,u,v,1,'#ffdc78c9');
     break;
    }
   }
   if(!box)continue;
   occupied.push(box);hit.push(box);
   c.save();c.translate(box.x+2+bw,box.y+1+bh);
   const tag=new Path2D();tag.moveTo(-bw+4,-bh);tag.lineTo(bw-4,-bh);tag.lineTo(bw,-bh+4);tag.lineTo(bw,bh-4);tag.lineTo(bw-4,bh);tag.lineTo(-bw+4,bh);tag.lineTo(-bw,bh-4);tag.lineTo(-bw,-bh+4);tag.closePath();
   c.shadowColor='#100e0adc';c.shadowBlur=5;c.shadowOffsetY=2;
   c.fillStyle=own?'#102945fa':owner?'#171b18f2':'#2e2c23e3';c.fill(tag);c.shadowColor='transparent';
   stroke(c,tag,strong?1.55:1,strong?'#ffe294':owner?'#c8ad74':'#bda77fa6');
   c.fillStyle=strong?'#ffeab0':owner?'#fff1d0':'#ebdfbd';c.fillText(name,0,.5);
   c.restore();
  }
 }
 function local(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
 function pick([x,y],touch=false){
  // Nameplates are drawn above forts. For nearby dots, share the expanded
  // touch area at their midpoint so either city can still be selected.
  let id,best=Infinity;
  for(const b of hit){
   if(b.w){
    if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return b.id;
    continue;
   }
   const dx=x-b.x,dy=y-b.y;
   const distance=Math.hypot(dx,dy);
   if(distance>Math.max(touch?22:12,b.radius)&&(dy>0||dy< -b.top||Math.abs(dx)>b.radius*.7))continue;
   if(distance<best){best=distance;id=b.id;}
  }
  return id;
 }
 const pointers=new Map();
 function cancelGesture(){
  pointers.clear();drag=null;hot=null;canvas.style.cursor='grab';
 }
 function gesture(){
  const [p,q]=pointers.values();
  if(!q)return {x:p[0],y:p[1],d:0};
  return {x:(p[0]+q[0])/2,y:(p[1]+q[1])/2,d:Math.max(4,Math.hypot(p[0]-q[0],p[1]-q[1]))};
 }
 function anchor(moved){
  const {x,y,d}=gesture();
  // The same world point follows the fingers' midpoint, even when zoom
  // reaches a limit, or when one finger lifts and panning continues.
  drag={x,y,d,scale,worldX:cx+(x-w/2)/scale,worldY:cy+(y-h/2)/scale,moved};
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  pointers.set(e.pointerId,local(e));canvas.setPointerCapture(e.pointerId);
  anchor(pointers.size>1);
 });
 canvas.addEventListener('pointermove',e=>{
  const pos=local(e);
  if(!drag||!pointers.has(e.pointerId)){
   if(e.pointerType==='mouse'&&!drag){
    const id=pick(pos);
    if(hot!==id){hot=id;canvas.style.cursor=hot?'pointer':'grab';drawn=0;start();}
   }
   return;
  }
  pointers.set(e.pointerId,pos);
  const {x,y,d}=gesture();
  if(drag.moved||Math.hypot(x-drag.x,y-drag.y)>(e.pointerType==='touch'?8:5)){
   scale=clamp(d?drag.scale*d/drag.d:drag.scale,fit,homeScale*3.2);zoom=scale/homeScale;
   cx=drag.worldX-(x-w/2)/scale;cy=drag.worldY-(y-h/2)/scale;
   framing=scale===fit?'overview':null;constrain();refresh();
   hot=null;drag.moved=true;canvas.style.cursor='grabbing';
  }
 });
 function release(e){
  if(!pointers.has(e.pointerId))return;
  pointers.delete(e.pointerId);
  if(!pointers.size){
   const tap=drag&&!drag.moved&&e.type==='pointerup',pos=local(e);
   const select=tap&&Math.hypot(pos[0]-drag.x,pos[1]-drag.y)<=8;
   drag=null;canvas.style.cursor='grab';
   if(select)inspect(pick(pos,e.pointerType!=='mouse'));
  }else anchor(true);
 }
 canvas.addEventListener('pointerleave',()=>{if(hot){hot=null;drawn=0;start();}});
 for(const kind of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(kind,release);
 window.addEventListener('blur',cancelGesture);
 canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-100,100)*.0028),...local(e));},{passive:false});
 canvas.addEventListener('keydown',e=>{
  const cmd={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(cmd){cx+=cmd[0]*70/scale;cy+=cmd[1]*70/scale;framing=null;constrain();refresh();}
  else if(e.key==='+'||e.key==='=')magnify(1.35);else if(e.key==='-')magnify(.74);else if(e.key==='Home')home();else return;
  e.preventDefault();
 });
 new ResizeObserver(resize).observe(canvas);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelGesture();else refresh()});
 return {update(state,recenter=false){view=state;if(recenter)home();else refresh();},home,overview,focus,magnify,layer(value){layer=value;refresh();}};
}
globalThis.Atlas={create,color};
})();
