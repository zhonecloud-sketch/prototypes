'use strict';
const widthDEM=2700,heightDEM=1710;
let relief,flat,raised,grain,vignette,country=null,localId=0;
const X=.843;
const camera={x:105,y:29,z:0};
let turnScale,yscale,hitRegions=[];
const broad=()=>({x:105,y:28.5,z:0});
function realmScale(){
 if(W<650&&H>W)return Math.min((W-40)/48,(H-340)/35);
 return Math.min((W-90)/48,(H-(H>540?130:78))/35)
}
function projection(){
 const z=camera.z;
 turnScale=Math.max(3,realmScale())*Math.pow(4.95,z);
 yscale=turnScale*(1-.33*smooth(.6,2.2,z))
}
const cxMap=()=>W/2+smooth(1,1.94,camera.z)*(W>650?Math.min(74,W*.08):0);
const cyMap=()=>H*.5+(H<540?12:6)-(W<650&&H>W?Math.min(102,58+camera.z*18):0);
function at(x,y){
 return [cxMap()+(x-camera.x)*turnScale*X,cyMap()+(camera.y-y)*yscale]
}
function unproject(x,y){
 return [camera.x+(x-cxMap())/(turnScale*X),camera.y-(y-cyMap())/yscale]
}
function bounds(){
 if(camera.z<.01){Object.assign(camera,broad());return}
 camera.x=clamp(camera.x,73.5,134.5);camera.y=clamp(camera.y,9,47)
}
async function makeRelief(){
 const bands=await Promise.all(reliefBands.map(async encoded=>{
  const bytes=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer())
 }));
 const w=widthDEM,h=heightDEM,rng=randomFor(6613);
 relief=new Uint8Array(w*h);
 if(bands.length===6&&bands.every(b=>b.length===w*285)){
  bands.forEach((b,i)=>relief.set(b,i*w*285))
 }else if(bands.length===1&&bands[0].length===450*285){
  // The small local grid covers the same extent as the hosted relief.
  // Interpolate height and water coverage separately to preserve coastlines.
  const grid=bands[0];
  const lerp=(a,b,t)=>a+(b-a)*t;
  const blend=(a,b,c,d,u,v)=>lerp(lerp(a,b,u),lerp(c,d,u),v);
  for(let y=0;y<h;y++){
   const fy=clamp((y-2.5)/6,0,283.9999),row=Math.floor(fy),v=fy-row;
   for(let x=0;x<w;x++){
    const fx=clamp((x-2.5)/6,0,448.9999),col=Math.floor(fx),u=fx-col;
    const i=row*450+col,a=grid[i],b=grid[i+1],c=grid[i+450],d=grid[i+451];
    const sea=blend(+(a<15),+(b<15),+(c<15),+(d<15),u,v);
    const value=blend(a,b,c,d,u,v);
    relief[y*w+x]=sea>=.5?Math.min(14,Math.round(value)):Math.max(15,Math.round(value))
   }
  }
 }else throw Error('Unrecognized terrain dimensions');
 const image=new ImageData(w,h),high=new ImageData(w,h),v=image.data,raisedData=high.data,last=new Int32Array(w);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=y*w+x,d=relief[k],j=k*4;
  const lon=60+x/30,lat=60-y/30;
  const e=Math.max(0,d-15),haze=clamp((e-112)/76);
  const desert=clamp((lat-32)/6)*clamp((115-lon)/12);
  const dry=clamp(desert+.12*Math.sin(x*.027)+.055*Math.cos(y*.045));
  const slope=((relief[k+1]-relief[k-1])+(relief[k+w]-relief[k-w]))||0;
  const broadSlope=((relief[k+3]-relief[k-3])+(relief[k+3*w]-relief[k-3*w]))||0;
  const exposure=Math.tanh((slope*.8+broadSlope*.32)/32);
  const light=exposure*61+(rng()-.5)*12;
  const peak=clamp((e-161)/32),hill=clamp((e-12)/66);
  let r,g,b;
  if(d<15){
   const sea=Math.pow(d/14,3);
   const foam=(relief[k-1]>=15||relief[k+1]>=15||relief[k-w]>=15||relief[k+w]>=15)?25:0;
   const ripple=(rng()-.5)*7+Math.cos(.061*x+Math.sin(y*.08))*1.9+foam;
   r=44+sea*53+ripple;g=91+sea*55+ripple;b=100+sea*43+ripple
  }else{
   let a=clamp((lat-21)/15);
   r=mix(175,224,a)+dry*39-hill*69+haze*8;
   g=mix(192,209,a)-dry*5-hill*46-haze*14;
   b=mix(142,157,a)-dry*12-hill*34-haze*5;
   r=mix(r,239,peak)+light;g=mix(g,230,peak)+light;b=mix(b,209,peak)+light
  }
  v[j]=r;v[j+1]=g;v[j+2]=b;v[j+3]=255;
  const front=Math.max(0,Math.round(y-e*e*.00041));
  for(let t=Math.min(last[x],front);t<=(y===h-1?h-1:front);t++){
    const off=(x+t*w)*4;
    raisedData[off]=r+exposure*13;raisedData[off+1]=g+exposure*11;raisedData[off+2]=b+exposure*10;raisedData[off+3]=255
  }
  last[x]=front+1
 }
 flat=bake(w,h,()=>pen.putImageData(image,0,0));
 raised=bake(w,h,()=>pen.putImageData(high,0,0));
 const specks=bake(224,224,()=>{
  const im=pen.createImageData(224,224);
  for(let i=0;i<im.data.length;i+=4){
   im.data[i]=im.data[i+1]=im.data[i+2]=rng()<.48?255:0;im.data[i+3]=Math.floor(rng()*16)
  }
  pen.putImageData(im,0,0)
 });
 grain=pen.createPattern(specks,'repeat')
}
function geography(){
 const [x,y]=at(60,60),w=90*turnScale*X,h=57*yscale,z=camera.z;
 const slope=smooth(.18,1.42,z);
 pen.fillStyle='#c6b285';pen.fillRect(0,0,W,H);
 const fill=(img)=>{
  // Extend the margins as a subdued printed border at very wide aspect ratios.
  const u=Math.max(0,-x/w*widthDEM),v=Math.max(0,-y/h*heightDEM);
  const r=Math.min(widthDEM,(W-x)/w*widthDEM),b=Math.min(heightDEM,(H-y)/h*heightDEM);
  if(r>u&&b>v)pen.drawImage(img,u,v,r-u,b-v,x+u*w/widthDEM,y+v*h/heightDEM,(r-u)*w/widthDEM,(b-v)*h/heightDEM);
 };
 if(slope<1)fill(flat);
 alpha(slope,()=>fill(raised));
 if(x>0||y>0||x+w<W||y+h<H){
  for(const [a,b,c,d] of [[x,0,x+90,0],[x+w,0,x+w-90,0],[0,y,0,y+90],[0,y+h,0,y+h-90]]){
   if((a===0&&b>0&&b<H)||(b===0&&a>0&&a<W)){
    const g=pen.createLinearGradient(a,b,c,d);g.addColorStop(0,'#c6b285');g.addColorStop(1,'#c6b28500');
    pen.fillStyle=g;pen.fillRect(a,b,c-a||W,d-b||H)
   }
  }
 }
 if(z<1.65){
  pen.lineCap='round';pen.lineJoin='round';
  const width=clamp(turnScale*.067,1.1,4.3);
  alpha(1-smooth(1.25,1.65,z),()=>{
   for(const r of rivers){
    const points=r.map(coord=>at(...coord));
    path(points,null,'#f2e5b582',width+1.5);path(points,null,'#397187',width)
   }
  })
 }
}
function localCountry(p){
 if(localId===p.id)return country;
 localId=p.id;
 const desert=p.kind==='oasis',port=siteKind(p)==='port',steppe=p.kind==='camp';
 const rng=randomFor(911+p.id*193);
 country=bake(2100,1500,()=>{
  pen.translate(1050,750);pen.scale(1.5,1.5);
  const ground=pen.createLinearGradient(0,-450,0,480);
  ground.addColorStop(0,desert?'#e3c79a':'#9eb193');ground.addColorStop(1,desert?'#dfb97d':'#b5b572');
  pen.fillStyle=ground;pen.fillRect(-710,-510,1420,1020);
  for(let i=0;i<6000;i++){
   const x=rng()*1380-690,y=rng()*980-490;
   oval(x,y,3+rng()*17,1+rng()*7,rng()>.4?'#f6db9b18':'#264d3615')
  }
  const crops=desert?['#bea56e','#95a05b','#968d4a','#c4ad6c']:['#bfaf57','#b5b965','#8f9d56','#99ad5f','#c3a458','#858f43','#849c5e'];
  for(let i=-12;i<12;i++)for(let j=-12;j<12;j++){
   const a=i*53,b=j*42;
   if((Math.abs(a)<90&&Math.abs(b)<80)||rng()<(steppe?.82:.28))continue;
   const p0=iso(a,b);
   const n=rng();
   path([p0,iso(a+50,b),iso(a+50,b+40),iso(a,b+40)],crops[Math.floor(rng()*crops.length)],'#70774a',.5);
   for(let k=1;k<13;k++){
    const l=k*3;
    path([iso(a,b+l),iso(a+50,b+l)],null,n>.5?'#fbe6a648':'#34442436',1.1)
   }
  }
  // Foothills and shadow faces recede behind the town.
  for(let layer=0;layer<4;layer++){
   const base=-396+layer*60;
   for(let i=-600;i<740;i+=rng()*60+32){
    const h=35+rng()*128,w=65+rng()*70;
    const pal=desert?['#b89873','#8a6946','#cda675']:['#779277','#415d50','#66845e'];
    const u=i+w*.35,v=base-h;
    const mt=pen.createLinearGradient(0,v,0,base+9);
    mt.addColorStop(0,pal[2]);mt.addColorStop(1,desert?'#c5a470':'#819568');
    path([[i-w*.55,base],[i-36,base-h*.43],[u-12,v+4],[u,v],[u+22,v+h*.19],[i+w,base+10],[i+18,base+17]],mt);
    path([[u,v],[u+22,v+h*.19],[i+w,base+10],[u+6,base+10],[u-10,base-h*.42],[u+5,v+h*.33]],pal[1]);
    for(let l=0;l<11;l++){
     const q=u-30+rng()*50;
     path([[u-3,v+6],[q,base-h*.43],[q+rng()*60-30,base-6]],null,'#f4efa926',rng()*2)
    }
   }
   pen.fillStyle='#ffefcf'+['56','43','2a','0d'][layer];pen.fillRect(-710,-510,1420,base+545);
  }
  const water=x=>145+Math.sin(x*.0103+.85)*36-Math.sin(.017*x)*17;
  const bank=port?75:22;
  for(let i=0;i<980;i++){
   const x=rng()*1300-650,y=rng()*700-270;
   if(Math.abs(y-water(x))<bank+6||Math.abs(x)<120&&Math.abs(y)<74)continue;
   if(Math.abs(y-(-x*.46))<12||Math.abs(y-x*.43)<12)continue;
   if(!desert||rng()<.2)for(let j=0;j<3;j++)tree(x+rng()*9,y+rng()*5,.7+rng()*1.15,rng,rng()<.14)
  }
  // Trade roads follow the city gates.
  for(const [a,b] of [[.43,1],[-.53,1]]){
   const road=Array.from({length:151},(_,i)=>{const x=(i-75)*10;return [x,a*x+Math.sin(x*.015)*12]});
   path(road,null,'#806634aa',11);path(road,null,'#dabb82',8)
  }
  const curve=Array.from({length:181},(_,i)=>{const x=i*8-720;return [x,water(x)]});
  path(curve,null,'#6b6942',bank+11);path(curve,null,'#edda93',bank+7);path(curve,null,'#386a69',bank+3);path(curve,null,'#578e86',bank);
  for(let i=0;i<1600;i++){
   const x=rng()*1400-700,y=water(x)+(rng()-.5)*bank*.87;
   line(x,y,x+rng()*9+1,y,'#fffcd44a',.7)
  }
  // Centre each span on the intersection of its road and the river.
  for(const [x,angle] of [[-202.4,-.615],[322,.424]]){
   group(x,water(x),1,()=>{
    const span=bank*.76+5;
    pen.rotate(angle-Math.PI/2);box(-10,-span,20,span*2,'#755331');
    for(let j=-span;j<span;j+=3.6)box(-8,j,16,3,'#c09a65');
    for(const k of [-1,1])line(k*9,-span-2,k*9,span,'#533b23',2)
   })
  }
  if(port)for(const x of [-174,-31,116]){
   const y=water(x);path([[x-18,y],[x+16,y],[x+10,y+5],[x-10,y+5]],'#562f1e');
   line(x,y,x,y-30,'#3a291a',1.3);path([[x+1,y-29],[x+12,y-8],[x+1,y-5]],'#ffdf9a')
  }
  for(let i=0;i<38000;i++){
   pen.fillStyle=rng()>.5?'#fff8c72a':'#261d111a';pen.fillRect(rng()*1400-700,rng()*1000-500,.65+rng(),.6)
  }
 });
 return country
}
function cityView(p,z){
 const [a,b]=at(...p.geo);
 const v=smooth(1.16,1.95,z), l=Math.min(W*.48,H*.84)/254;
 const size=l*Math.pow(3.55,z-2);
 if(v>0){
  const scale=Math.max((Math.max(a,W-a)+4)/700,(Math.max(b,H-b)+4)/500,size);
  const ground=localCountry(p);
  alpha(v,()=>{
   pen.drawImage(ground,a-700*scale,b-500*scale,1400*scale,1000*scale)
  })
 }
 const flag=occupied(p)?'#15644e':palette[p.owner]||'#a23926';
 alpha(smooth(.88,1.47,z),()=>settlement(p,Math.max(.125,size),a,b,flag));
 if(z>=1.63)alpha(smooth(1.64,1.96,z)*(1-smooth(2.08,2.37,z)),()=>{
  // Rising smoke and birds animate the town between camera movements.
  if(!reduceMotion)for(let i=0;i<5;i++){
   const q=(now*.00019+i*.21)%1;
   oval(a+size*(39+q*14+Math.sin(q*5)*3),b-size*(28+q*55),size*(q*5+3),size*(q*7+3),'rgba(248,244,215,'+(.32*(1-q))+')')
  }
  const f=W<650?16:19;
  const h=b-size*114-9;
  pen.font='600 '+f+'px Georgia';const mw=pen.measureText(p.name).width+42;
  if(h>72){box(a-mw/2,h-17,mw,34,'#102b27e8',5,'#dac07d');textAt(p.name,a,h,'600 '+f+'px Georgia','#fff1c8')}
 })
}
function overlap(a,b){return a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]}
function zone(el){const r=el.getBoundingClientRect();return [r.left-4,r.top-4,r.right+4,r.bottom+4]}
function labelsAndSeats(p,z){
 const [a,b]=at(...p.geo);
 const nodes=places.map(city=>{
  const [x,y]=at(...city.geo);
  return {city,x,y,rank:city===p?99:city.quest?80:occupied(city)?79:p.neighbors.includes(city.id)&&z>.54?75:city.home?65:[1,12,15,29,37,41,36,39].includes(city.id)?60:4}
 }).filter(n=>n.x>-22&&n.y>-24&&n.x<W+22&&n.y<H+25).sort((a,b)=>b.rank-a.rank||a.city.id-b.city.id);
 hitRegions=[];
 const avoids=[...document.querySelectorAll('header>*,#placeCard,#key,#tools,#trip')].filter(el=>!el.hidden&&el.offsetWidth).map(zone);
 const small=H<525||W<700;
 const radius=small?4:5.4;
 const dots=nodes.map(({x,y,city})=>{
  const r=city.quest||city.home||z>.55?radius+4:radius;
  return [x-r,y-r*(city.quest?1.2:2.2),x+r,y+r]
 });
 if(z<1.45){
  alpha(1-smooth(.82,1.3,z),()=>{
   const words=[['T A R I M   B A S I N',83,39.5,0],['G O B I',102.7,42.8,0],['T I B E T A N   P L A T E A U',89,32,0],['S O U T H   C H I N A   S E A',114,15,-.14],['E A S T   C H I N A   S E A',125.9,28.1,-.81],['S T E P P E',112.8,46,0]];
   for(const [label,lon,lat,theta] of words){
    const [x,y]=at(lon,lat);
    if(!small&&x>50&&y>75&&x<W-45&&y<H-45)group(x,y,1,()=>{
      pen.rotate(theta);
      textAt(label,0,0,'italic 12px Georgia',label.includes('S E A')?'#e3f2d3ac':'#3f342a9c')
    })
   }
  });
  alpha(.35+.65*smooth(.13,.8,z),()=>{
   for(const id of p.neighbors){
    const q=place(id),[x,y]=at(...q.geo);
    if((p.quest||q.quest)&&z<.5&&p.id!==selected.id)continue;
    const mid=[(x+a)/2-(y-b)*.08,(b+y)/2+(x-a)*.08];
    for(const [c,l] of [['#f5d594c7',3.4],['#78311f',1.45]]){
     pen.strokeStyle=c;pen.lineWidth=l;pen.setLineDash([5,4]);pen.beginPath();pen.moveTo(a,b);pen.quadraticCurveTo(...mid,x,y);pen.stroke()
    }
    pen.setLineDash([])
   }
  });
 }
 for(const {city:q,x,y} of [...nodes].reverse()){
  if(p===q&&z>1.05)continue;
  const r=radius, color=occupied(q)?'#12604b':palette[q.owner]||'#966137';
  const picked=q===p;
  if(picked){
   const rr=(small&&z<.3?15:21)+(reduceMotion?0:Math.sin(now*.003)*2);
   oval(x,y-3,rr,rr*.73,'#fff1a445','#5e3422',4);
   oval(x,y-3,rr,rr*.73,null,'#ffe39a',2.3)
  }
  if(q.quest){
   const d=r+2.8;
   shade(x,y+2,d+2,d*.54);
   group(x,y,1,()=>{
    pen.rotate(Math.PI/4);box(-d,-d,d*2,d*2,occupied(q)?'#235f51':'#663b20',1.3,'#ffedb0');
    box(-d*.56,-d*.56,d*1.12,d*1.12,occupied(q)?'#b2e3bd':'#ffc55c',.4)
   })
  }else if(picked||q.home||z>.55||occupied(q)){
   const size=picked?(small?.82:1.14):(small?.48:.64)+smooth(0,.93,z)*.43;
   keep(x,y+4,size,'#213c3a',color)
  }else{
   oval(x,y+1,r+1.7,r+1.5,'#30271978');oval(x,y,r,r,q.owner===255?'#f7e9c1':color,'#473622',1.4);
   if(q.owner!==255)oval(x,y,r+1,r+1,null,'#ffe5a1',1)
  }
 }
 const reserve=[];
 for(const n of nodes){
  const {city:q,x,y}=n;
  if(z>1.23&&q===p)continue;
  const extra=q===p||q.quest||occupied(q);
  const fs=(small?12:14)+(q===p?2:0),font=(extra?'600 ':'500 ')+fs+'px Georgia,serif';
  pen.font=font;
  const w=pen.measureText(q.name).width+(extra?18:6),h=fs+7;
  const gap=q===p?(small?16:22):q.quest||q.home||z>.55?13:9;
  let label=null;
  if(n.rank>4||z>.53){
   const placements=[[0,gap+h/2],[gap+w/2,-3],[-gap-w/2,-3],[0,-gap-h/2-(q.home||z>.55?11:4)]];
   if(q===p)placements.push([gap+w/2,gap+h/2],[-gap-w/2,gap+h/2],[-gap-w/2,-gap-h/2],[gap+w/2,-gap-h/2]);
   for(const [dx,dy] of placements){
    const u=x+dx,v=y+dy,rect=[u-w/2-1,v-h/2-1,u+w/2+1,v+h/2+1];
    if(rect[0]<7||rect[2]>W-7||rect[1]<8||rect[3]>H-8||avoids.some(o=>overlap(o,rect))||reserve.some(o=>overlap(o,rect)))continue;
    if(dots.some(d=>overlap(d,rect)))continue;
    if(extra){
     const bg=occupied(q)?'#124939f2':q===p?'#8a3125f5':'#4c321dee';
     box(u-w/2,v-h/2,w,h,bg,4,q===p?'#ffe8a2':'#e6bd7f');
     textAt(q.name,u,v,font,'#fff2cc')
    }else textAt(q.name,u,v,font,'#1b2b22','center','#f9ebc8e5',3.6)
    label=rect;reserve.push(rect);break
   }
  }
  hitRegions.push({p:q,x,y,label})
 }
}
function compass(){
 if(W<700||H<520)return;
 group(W-57,126,.94,()=>{
  oval(0,0,29,29,'#132e2bd9','#d2b474',1.3);oval(0,0,24,24,null,'#cfa76077');
  for(let i=0;i<32;i++){
   pen.rotate(Math.PI/16);
   line(0,22,0,i%4===0?17:20,'#f8d9999e',.8)
  }
  path([[0,21],[-5,0],[0,-21],[5,0]],'#e6c88c');
  path([[0,21],[-5,0],[0,0],[5,0],[0,-21]],'#a64126');
  oval(0,0,2.8,2.8,'#244a40','#d8b46b');
  textAt('N',0,-38,'bold 13px Georgia','#ffefc6','center','#303121b7')
 })
}
function paintMap(){
 const z=camera.z;
 projection();hitRegions=[];
 if(z<2.89){
  geography();
  if(z>1.0)cityView(selected,z);
  alpha(1-smooth(1.08,1.48,z),()=>labelsAndSeats(selected,z));
  alpha(1-smooth(.35,1.2,z),compass)
 }
 if(z>2.28)alpha(smooth(2.28,2.88,z),()=>paintBattle(z));
 pen.fillStyle=grain;pen.fillRect(0,0,W,H);
 pen.fillStyle=vignette;pen.fillRect(0,0,W,H)
}
