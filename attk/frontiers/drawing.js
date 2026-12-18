'use strict';
const $=id=>document.getElementById(id);
const screenCanvas=$('stage');
let pen=screenCanvas.getContext('2d',{alpha:false}), W=1,H=1,D=1,now=0;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function bake(w,h,fn){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=pen;pen=c.getContext('2d');fn();pen=ctx;return c
}
function group(x,y,s,fn){pen.save();pen.translate(x,y);pen.scale(s,s);fn();pen.restore()}
function alpha(a,fn){if(a<=0)return;pen.save();pen.globalAlpha*=clamp(a);fn();pen.restore()}
function path(pts,fill,edge,lw=1){
 pen.beginPath();for(const p of pts)pen.lineTo(...p);
 if(fill){pen.closePath();pen.fillStyle=fill;pen.fill()}
 if(edge){pen.strokeStyle=edge;pen.lineWidth=lw;pen.stroke()}
}
function line(x,y,u,v,col,lw=1){path([[x,y],[u,v]],null,col,lw)}
function oval(x,y,rx,ry,col,edge,lw=1){
 pen.beginPath();pen.ellipse(x,y,rx,ry,0,0,6.284);
 if(col){pen.fillStyle=col;pen.fill()}if(edge){pen.strokeStyle=edge;pen.lineWidth=lw;pen.stroke()}
}
function box(x,y,w,h,c,r=0,edge=null){
 pen.beginPath();pen.roundRect(x,y,w,h,r);pen.fillStyle=c;pen.fill();
 if(edge){pen.strokeStyle=edge;pen.lineWidth=1;pen.stroke()}
}
function textAt(txt,x,y,font,color,align='center',halo='',stroke=3){
 pen.textAlign=align;pen.textBaseline='middle';pen.font=font;
 if(halo){pen.lineJoin='round';pen.strokeStyle=halo;pen.lineWidth=stroke;pen.strokeText(txt,x,y)}
 pen.fillStyle=color;pen.fillText(txt,x,y)
}
function shade(x,y,w,h){oval(x+1,y+1,w,h,'#19231547');oval(x+1,y,w*.7,h*.7,'#19231539')}
function tree(x,y,s,rand,autumn=false){
 const r=rand(), leaf=autumn?'#995c28':r>.5?'#315844':'#466337';
 const hi=autumn?'#ebad43':r>.5?'#809451':'#a3a95c';
 shade(x+1*s,y,s*4,s*1.5);
 line(x,y,x,y-5*s,'#473a24',s*.75);
 for(let i=0;i<3;i++){
  const u=x+(i-1)*1.6*s,v=y-s*(i===1?6.6:4.4);
  oval(u,v,2.6*s,3.25*s,leaf);oval(u-s*.48,v-s,2*s,1.8*s,hi)
 }
}
function pennant(x,y,s,c,glyph,phase=0){
 group(x,y,s,()=>{
  const wave=reduceMotion?0:Math.sin(now*.004+phase)*1.8;
  line(0,0,0,-36,'#432913',1.7);
  oval(0,-36,1.6,1.6,'#f7d384');
  path([[0,-34],[12,-34+wave],[23,-32-wave],[20,-25],[23,-17-wave],[13,-18+wave],[0,-18]],c,'#4c3023',.65);
  path([[1,-33],[12,-33+wave],[22,-31-wave]],null,'#f7cd78',.8);
  path([[1,-19],[12,-19+wave],[21,-18-wave]],null,'#f7cd78',.8);
  if(glyph)textAt(glyph,9,-25.4+wave*.6,'bold 11px serif','#fff1c1')
 })
}
// Orthographic ground plane. The two visible faces and roof share one projection.
function iso(x,y,h=0){return [.88*x-.72*y,.35*x+.46*y-h]}
function block(x,y,w,d,h,z,front,side,top){
 const p=(a,b,c)=>iso(x+a*w,y+b*d,z+c*h);
 path([p(0,1,0),p(1,1,0),p(1,1,1),p(0,1,1)],front);
 path([p(1,0,0),p(1,1,0),p(1,1,1),p(1,0,1)],side);
 path([p(0,0,1),p(1,0,1),p(1,1,1),p(0,1,1)],top)
}
function hall(x,y,w,d,z,floors,tiles,trim){
 const h=w*.31;
 for(let i=0;i<floors;i++){
  block(x-w/2,y-d/2,w,d,h,z,'#e1b97c','#a35a39','#703725');
  for(let k=0;k<=4;k++){
   const X=x+w*(k/4-.5);
   path([iso(X,y+d/2,z),iso(X,y+d/2,z+h)],null,'#772d1d',Math.max(.7,w*.055))
  }
  block(x-w*.13,y+d*.5,w*.26,.3,h*.8,z,'#392b20','#3c251a','#693227');
  const u=w*.68,v=d*.72,b=z+h,top=b+w*.32;
  const a=iso(x-u,y-v,b+1),e=iso(x+u,y-v,b+1),c=iso(x+u,y+v,b+1),k=iso(x-u,y+v,b+1);
  const l=iso(x-w*.38,y,top),r=iso(x+w*.38,y,top);
  path([a,e,c,k],'#392d24');
  path([k,l,r,c,iso(x,y+v,b-1)],tiles,'#263936',.6);
  path([r,e,iso(x+u,y,b-1),c],'#263a3b');
  for(let j=1;j<8;j++){
   const t=j/8-.5;
   path([iso(x+t*w*.76,y,top),iso(x+t*w*1.36,y+v,b)],null,'#e7e0b649',.56)
  }
  path([l,r],null,trim,1.5);
  path([k,iso(x,y+v,b),c],null,trim,1.04);
  path([c,iso(x+u,y,b),e],null,'#b8894a',1);
  for(const side of [-1,1])path([iso(x+w*.38*side,y,top),iso(x+w*.44*side,y,top+2)],null,trim,1.3);
  z=top-1.5;w*=.78;d*=.78
 }
}
function tent(x,y,s){
 group(x,y,s,()=>{
  shade(2,1,11,3.8);oval(0,0,10,3.3,'#897053');
  box(-10,-7,20,7,'#cdbc96');oval(0,-7,10,3.5,'#e8d7b1');
  path([[-10,-7],[-3,-13],[3,-13],[10,-7],[5,-5],[0,-4]],'#ffedc3');
  path([[-10,-6],[-3,-4],[4,-4],[10,-6]],null,'#9f482e',1.5);
  oval(0,-13,3,1.2,'#564533');box(-2,-4,4,6,'#423022')
 })
}
// Visual shorthand for flat-roofed compounds on the western routes.
function adobe(x,y,w,d,z,floors){
 for(let i=0;i<floors;i++){
  const h=w*.45;
  block(x-w/2,y-d/2,w,d,h,z,'#d4a26c','#975c3d','#f2d399');
  block(x-w*.1,y+d*.5,w*.21,.4,h*.64,z,'#533128','#462e20','#6e492d');
  for(const a of [-.38,-.24,.2,.34]){
   block(x+w*a,y+d/2,w*.066,.3,h*.24,z+h*.49,'#68432d','#58371f','#9a6340')
  }
  z+=h;
  block(x-w*.54,y-d*.54,w*1.08,d*1.08,1.45,z,'#e6b879','#ba7b4d','#f5d7a0');
  for(const a of [-.49,.4])for(const b of [-.47,.34])
   block(x+w*a,y+d*b,w*.1,d*.14,w*.1,z+1,'#e1b784','#995c3a','#ffdc9e');
  w*=.76;d*=.76;z+=1.5
 }
}
function timberHouse(x,y,w,d,z){
 const base=z+w*.18,eave=base+w*.32;
 for(const a of [-.46,0,.46])for(const b of [-.44,.44])
  block(x+w*a-.6,y+d*b-.6,1.25,1.25,base-z,z,'#522f23','#37291e','#bea868');
 block(x-w/2,y-d/2,w,d,eave-base,base,'#a97644','#644933','#54352a');
 block(x-w*.16,y+d*.5,w*.32,.2,w*.28,base,'#36251a','#3e2316','#d49a52');
 const edge=(a,b)=>iso(x+w*a,y+d*b,eave);
 const ridge=a=>iso(x+w*a,y,eave+w*.42);
 path([edge(-.66,.68),ridge(-.48),ridge(.48),edge(.66,.68)],'#d4a154','#533728',.65);
 path([ridge(.48),edge(.66,-.68),edge(.66,.68)],'#83502c','#533728',.65);
 for(let i=-6;i<=6;i++)
  path([ridge(i*.072),edge(i*.1,.68)],null,'#ffeda36e',Math.min(.92,w*.04));
 path([ridge(-.53),ridge(.53)],null,'#69422c',1.6)
}
const cityCache=new Map();
function settlement(p,s,x,y,flag){
 const kind=siteKind(p),harbour=kind==='port'&&!!p.quest,key=(harbour?'harbour':kind)+(p.id%3);
 if(!cityCache.has(key))cityCache.set(key,bake(908,634,()=>{
  pen.translate(454,355);pen.scale(3,3);pen.lineJoin='round';
  const rng=randomFor(9142+p.id%3),camp=kind==='camp',sand=kind==='oasis';
  const house=sand?adobe:harbour?timberHouse:hall;
  const tile=sand?'#aa663b':p.id%3===1?'#4a6a66':'#53616a',trim='#e7bb68';
  const wall=(a,b,w,d)=>{
   block(a,b,w,d,13,0,sand?'#c9925c':'#a29478',sand?'#906033':'#6e6655','#e8cf9e');
   block(a,b,w,d,1,12,'#d9bf92','#ac956c','#efd49d');
   for(let i=0;i<Math.max(w,d)-3;i+=5){
    block(a+(w>d?i:1),b+(w>d?1:i),w>d?3:2,w>d?2:3,2,13,'#c4ad84','#8e8264','#f6dfb7');
    if(i%15===0)block(a+(w>d?i:2.8),b+(w>d?2.9:i),w>d?3:2,w>d?2:3,11,0,'#827155','#534b40','#b8a58a')
   }
  };
  const tower=(a,b)=>{
   block(a-8,b-8,16,16,17,0,'#c3b191','#827461','#e9cca4');
   house(a,b,15,13,17,1,tile,trim)
  };
  shade(5,1,122,51);
  block(-71,-71,142,142,2,0,'#8e8057','#766744','#bfa374');
  for(let i=0;i<450;i++)oval(...iso(rng()*134-67,rng()*134-67,2),rng()*2+.3,.52,'#603a2426');
  if(!camp&&!harbour){wall(-67,-68,135,5);wall(-67,-68,5,137);tower(-65,-66)}
  else for(let a=-70;a<=70;a+=4)for(const b of [-1,1])block(a,66*b,1.8,2,7,0,'#754624','#493119','#facc94');
  for(let i=0;i<7;i++)for(let j=0;j<7;j++){
   const a=i*17-51,b=j*17-51;
   if((i>=2&&i<=4&&j>=1&&j<=3)||i===3||j===4)continue;
   if(rng()<.16)tree(...iso(a,b,2),1.65,rng);
   else if(camp)tent(...iso(a,b,2),.76);
   else house(a,b,9+rng()*4,8,2,1,rng()<.22?'#a25838':tile,'#bd945c')
  }
  if(camp)tent(...iso(0,-9,1),2.7);
  else if(harbour){
   for(const a of [-1,1])for(let i=-65;i<=65;i+=5)
    block(a*66,i,2,2,8,0,'#82482b','#52301b','#ffda97');
   timberHouse(0,-11,43,32,2);
   for(let j=0;j<7;j++)block(-6,6+j*1.5,12,1.5,7-j,2,'#916337','#613825','#dca96e');
   for(const a of [-38,0,38])for(let j=0;j<6;j++)
    block(a-6,68+2*j,12,1.85,3,0,'#71432c','#443524','#d0a06a')
  }else{
   block(-26,-34,52,40,6,2,'#e3cda5','#957b61','#edd5aa');
   for(let i=0;i<5;i++)block(-6,6+2*i,12,2,6-i,2,'#9b805e','#a4947b','#eddebf');
   house(0,-12,32,24,8,3,tile,trim);
   wall(64,-66,5,134);wall(-66,64,53,5);wall(13,64,54,5);
   tower(66,-66);tower(-66,66);tower(66,66);
   block(-13,60,26,12,17,1,'#bfa282','#877358','#dcc59e');
   block(-5,71,10,2,9,1,'#312820','#2e231c','#583520');
   oval(...iso(0,73,10),4.5,3.7,'#36261c');
   house(0,66,21,13,18,2,tile,trim)
  }
 }));
 group(x,y,s,()=>{
  pen.drawImage(cityCache.get(key),-454/3,-355/3,908/3,634/3);
  pennant(...iso(0,-12,kind==='camp'?35:harbour?40:48),1.2,flag,p.flag||p.zh[0],p.id);
  if(kind!=='camp'&&!harbour)for(const [a,b] of [[-66,66],[66,-66],[66,66]])pennant(...iso(a,b,25),.69,flag,'',a+b)
 })
}
function keep(x,y,s,roof,flag){
 group(x,y,s,()=>{
  shade(0,0,14,4);box(-10,-7,20,8,'#e8cf9d',.5,'#523f2a');
  box(-2,-5,4,6,'#432d20',1);box(-7,-11,14,4,'#c38b52');
  path([[-14,-10],[-9,-10],[-4,-15],[4,-15],[9,-10],[14,-10],[9,-7],[-9,-7]],roof,'#383735',.85);
  line(-9,-7,9,-7,'#f5c67b',1);box(-4,-18,8,4,'#c09361');
  path([[-9,-18],[-5,-18],[0,-22],[5,-18],[9,-18],[5,-15],[-5,-15]],roof,'#37342f',.85);
  if(flag)pennant(6,-10,.59,flag,'')
 })
}
