// Coordinates are lon/lat. Relief is decorative. Geographic locations never snap to the artwork.
(() => {
'use strict';
const shore = [[[138.958,57.088],[135.126,54.73],[136.702,54.604],[137.193,53.977],[138.165,53.755],[138.805,54.255],[139.902,54.19],[141.345,53.09],[141.379,52.239],[140.597,51.24],[140.513,50.046],[140.062,48.447],[138.555,47],[138.22,46.308],[136.862,45.144],[135.515,43.989],[134.869,43.398],[133.537,42.811],[132.906,42.798],[132.278,43.285],[130.936,42.553],[130.78,42.22],[130.64,42.395],[130.634,42.903],[130.64,42.395],[130.78,42.22],[130.4,42.28],[129.966,41.941],[129.667,41.601],[129.705,40.883],[129.188,40.662],[129.01,40.485],[128.633,40.19],[127.967,40.025],[127.533,39.757],[127.502,39.324],[127.385,39.213],[127.783,39.051],[128.35,38.612],[129.213,37.432],[129.46,36.784],[129.468,35.632],[129.091,35.082],[128.186,34.89],[127.387,34.476],[126.486,34.39],[126.374,34.935],[126.559,35.685],[126.117,36.725],[126.86,36.894],[126.175,37.75],[125.689,37.94],[125.568,37.752],[125.275,37.669],[125.24,37.857],[124.981,37.949],[124.712,38.108],[124.986,38.548],[125.222,38.666],[125.133,38.849],[125.387,39.388],[125.321,39.551],[124.737,39.66],[124.266,39.928],[122.868,39.638],[122.131,39.17],[121.055,38.897],[121.586,39.361],[121.377,39.75],[122.169,40.422],[121.64,40.946],[120.769,40.593],[119.64,39.898],[119.023,39.252],[118.043,39.204],[117.533,38.738],[118.06,38.061],[118.878,37.897],[118.912,37.448],[119.703,37.156],[120.823,37.87],[121.711,37.481],[122.358,37.454],[122.52,36.931],[121.104,36.651],[120.637,36.111],[119.665,35.61],[119.151,34.91],[120.228,34.36],[120.62,33.377],[121.229,32.46],[121.908,31.692],[121.892,30.949],[121.264,30.676],[121.504,30.143],[122.092,29.833],[121.938,29.018],[121.684,28.226],[121.126,28.136],[120.395,27.053],[119.585,25.741],[118.657,24.547],[117.282,23.625],[115.891,22.783],[114.764,22.668],[114.153,22.224],[113.807,22.548],[113.241,22.051],[111.844,21.55],[110.785,21.397],[110.444,20.341],[109.89,20.282],[109.628,21.008],[109.864,21.395],[108.523,21.715],[108.05,21.552],[106.715,20.697],[105.882,19.752],[105.662,19.058],[106.427,18.004],[107.362,16.697],[108.269,16.08],[108.877,15.277],[109.335,13.426],[109.2,11.667],[108.366,11.008],[107.221,10.364],[60,7],[60,62]],[[121.951,24.998],[121.778,24.394],[121.176,22.791],[120.747,21.971],[120.22,22.815],[120.106,23.556],[120.695,24.538],[121.495,25.295],[121.951,24.998]],[[143.235,51.757],[143.648,50.748],[144.654,48.976],[143.174,49.307],[142.559,47.862],[143.533,46.837],[143.505,46.138],[142.748,46.741],[142.092,45.967],[141.907,46.806],[142.018,47.78],[141.904,48.859],[142.136,49.615],[142.18,50.952],[141.594,51.935],[141.683,53.302],[142.607,53.762],[142.21,54.225],[142.655,54.366],[142.915,53.705],[143.261,52.741],[143.235,51.757]],[[120.716,18.505],[121.321,18.504],[121.938,18.219],[122.246,18.479],[122.337,18.225],[122.174,17.81],[122.516,17.094],[122.252,16.262],[121.663,15.931],[121.505,15.125],[121.729,14.328],[122.259,14.218],[122.701,14.337],[123.95,13.782],[123.855,13.238],[124.181,12.998],[124.077,12.537],[123.298,13.028],[122.929,13.553],[122.671,13.186],[122.035,13.784],[121.126,13.637],[120.629,13.858],[120.679,14.271],[120.992,14.525],[120.693,14.757],[120.564,14.396],[120.07,14.971],[119.921,15.406],[119.884,16.364],[120.286,16.035],[120.39,17.599],[120.716,18.505]],[[143.143,44.51],[143.91,44.174],[144.613,43.961],[145.321,44.385],[145.543,43.262],[144.06,42.988],[143.184,41.995],[141.611,42.679],[141.067,41.585],[139.955,41.57],[139.818,42.564],[140.312,43.333],[141.381,43.389],[141.672,44.772],[141.968,45.551],[143.143,44.51]],[[140.959,38.174],[140.976,37.142],[140.6,36.344],[140.774,35.843],[140.253,35.138],[138.976,34.668],[137.218,34.606],[135.793,33.465],[135.121,33.849],[135.079,34.597],[133.34,34.376],[132.157,33.905],[130.986,33.886],[132,33.15],[131.333,31.45],[130.686,31.03],[130.202,31.418],[130.448,32.319],[129.815,32.61],[129.408,33.296],[130.354,33.604],[130.878,34.233],[131.884,34.75],[132.618,35.433],[134.608,35.732],[135.678,35.527],[136.724,37.305],[137.391,36.827],[138.858,37.827],[139.426,38.216],[140.055,39.439],[139.883,40.563],[140.306,41.195],[141.369,41.379],[141.914,39.992],[141.885,39.181],[140.959,38.174]],[[133.904,34.365],[134.638,34.149],[134.766,33.806],[134.203,33.201],[133.793,33.522],[133.28,33.29],[133.015,32.705],[132.363,32.989],[132.371,33.464],[132.924,34.06],[133.493,33.945],[133.904,34.365]],[[110.571,19.256],[110.339,18.678],[109.475,18.198],[108.655,18.508],[108.626,19.368],[109.119,19.821],[110.212,20.101],[110.787,20.078],[111.01,19.696],[110.571,19.256]],[[129.67,33.7],[129.78,33.87],[129.82,33.72]],[[129.2,34.09],[129.48,34.65],[129.32,34.14]]];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const image=name=>{const img=new Image();img.src=name+'.webp';return img;};
const land=image('terrain'), plains=image('plains'), sprite=image('cities'), symbols=image('icons');
let patch;
const loaded=i=>i.complete && i.naturalWidth;
const hue=(s,c)=>s.factions[c.owner]?.color||'#74674f';
const capital=(s,c)=>s.factions[c.owner]?.capital===c.id;
const px=(lon,lat)=>[(lon-76)/70,(55-lat)/41];
function trace(ctx,proj) {
  ctx.beginPath();
  for (const poly of shore) {
    for(let i=0;i<poly.length;i++){
      const {x,y}=proj(...poly[i]); if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.closePath();
  }
}
function jewel(ctx,x,y,r,color,gold='#fee49a') {
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();
  ctx.fillStyle=color;ctx.fill();ctx.lineWidth=r>6?1.6:1;ctx.strokeStyle=gold;ctx.stroke();
}
function label(ctx,x,y,text,color='#fff5db',size=15,weight='bold') {
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=weight+' '+size+'px Georgia, serif';
  ctx.fillStyle=color;ctx.fillText(text,x,y);
}
function world(canvas,s,cam,big) {
  const w=canvas.width=big?900:360,h=canvas.height=w*2/3, r=w/360,ctx=canvas.getContext('2d');
  const pr=(lon,lat)=>{let [x,y]=px(lon,lat);return {x:x*w,y:y*h}};
  ctx.fillStyle='#183941';ctx.fillRect(0,0,w,h);
  trace(ctx,pr);ctx.fillStyle='#86875e';ctx.fill();ctx.lineWidth=1.4*r;ctx.strokeStyle='#d3b679';ctx.stroke();
  ctx.save();ctx.clip();
  if(loaded(land)){ctx.globalAlpha=.34;ctx.drawImage(land,0,0,w,h);ctx.globalAlpha=1}
  ctx.fillStyle='#0b262959';ctx.fillRect(0,0,w,h);
  ctx.restore();
  for(const c of s.cities) {
    const {x,y}=pr(c.lon,c.lat);ctx.beginPath();ctx.arc(x,y,r*(capital(s,c)?4.2:2.9),0,7);
    ctx.fillStyle=hue(s,c);ctx.fill();ctx.lineWidth=r*.65;ctx.strokeStyle=capital(s,c)?'#fff6b2':'#ffe8ad9e';ctx.stroke();
  }
  for(const m of HanVoyages.missions){
    const p=m.sites[0],{x,y}=pr(p.lon,p.lat);
    jewel(ctx,x,y,r*5,'#a02f1d');
    if(big){
      const dx=clamp(x+(m.id===4?-24:m.id===2?21:0)*r,33*r,w-33*r);
      ctx.shadowColor='#051417';ctx.shadowBlur=5*r;
      label(ctx,dx,y+(y>h*.8?-14:14)*r,m.region,'#ffedae',11*r);ctx.shadowBlur=0;
    }
  }
  const {x,y}=pr(cam.lon,cam.lat);
  ctx.lineWidth=1.4*r;ctx.strokeStyle='#fff7cf';const a=w*cam.w/(cam.zoom*70),b=h*cam.h/(cam.zoom*1.2*41);
  ctx.strokeRect(x-a/2,y-b/2,a,b);
}
window.HanMap=function(getState,act){
  const el=id=>document.getElementById(id);
  const cover=el('map'),floor=el('land'),mini=el('mini');
  const bg=floor.getContext('2d',{alpha:false}),ctx=cover.getContext('2d');
  const cam={lon:113.75,lat:33.65,zoom:80,w:0,h:0};
  let dpr=1,cy=0,min=0,sel=1,layer='terrain',dirty=true,hits=[],unitHits=[],lastDraw=-1,signature='',z0=80;
  let points=new Map(),tap=null,pinch=null;
  const proj=(lon,lat)=>({x:cam.w/2+(lon-cam.lon)*cam.zoom,y:cy+(cam.lat-lat)*cam.zoom*1.2});
  const at=c=>proj(c.lon,c.lat);
  function bounds(){
    cam.zoom=clamp(cam.zoom,min,260);
    cam.lon=clamp(cam.lon,77,141);cam.lat=clamp(cam.lat,15,52);
    dirty=true;
  }
  function resize(){
    const box=cover.getBoundingClientRect();
    const w=cam.w=box.width||innerWidth,h=cam.h=box.height||innerHeight;
    cy=(el('game').querySelector('header').getBoundingClientRect().bottom+el('bar').getBoundingClientRect().top)/2;
    dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(4800000/(w*h)));
    for(const c of [floor,cover]){
      c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
      c.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
    }
    min=Math.max(6,Math.min(w/62,h/46));
    z0=clamp(Math.min(w/4.3,h/5.6),58,118);
    bounds();
  }
  function centre(c,z=z0){
    if(!c)return;
    cam.lon=c.lon;cam.lat=c.lat;cam.zoom=z;sel=c.id??-1;bounds();paint(performance.now(),true);
  }
  function start(){
    resize();let s=getState();
    if(s.player===0||s.player===-1){
      sel=1;cam.lon=cam.w<640?113.63:113.55;cam.lat=cam.w<640?33.6:33.48;
      cam.zoom=z0;bounds();paint(performance.now(),true);
    }else centre(s.cities[s.factions[s.player].capital]);
  }
  function zoom(r,x=cam.w/2,y=cy) {
    const z=cam.zoom;cam.zoom=clamp(z*r,min,260);
    cam.lon+=(x-cam.w/2)*(1/z-1/cam.zoom);cam.lat-=(y-cy)*(1/z-1/cam.zoom)/1.2;
    bounds();
  }
  function pan(dx,dy){cam.lon-=dx/cam.zoom;cam.lat+=dy/(cam.zoom*1.2);bounds()}
  function background(){
    const {w,h,zoom:z}=cam;
    bg.fillStyle='#11444a';bg.fillRect(0,0,w,h);
    const ocean=bg.createLinearGradient(0,0,w,h);
    ocean.addColorStop(0,'#306968');ocean.addColorStop(1,'#103c49');bg.fillStyle=ocean;bg.fillRect(0,0,w,h);
    bg.strokeStyle='#bdccab18';bg.lineWidth=.8;bg.beginPath();
    for(let j=0;j<h;j+=9)for(let i=(j%2)*19;i<w;i+=38){bg.moveTo(i,j);bg.quadraticCurveTo(i+9,j-4,i+19,j);bg.quadraticCurveTo(i+29,j+4,i+38,j)}
    bg.stroke();
    bg.save();trace(bg,proj);bg.lineJoin='round';
    for(const [col,n] of [['#8bc6ad28',14],['#bdd1aa59',6],['#ebd29a',2.6]]){bg.strokeStyle=col;bg.lineWidth=n;bg.stroke()}
    bg.clip();bg.fillStyle='#95975e';bg.fillRect(0,0,w,h);
    if(loaded(land)){
      // Regional painting and a higher-resolution Central Plains inset share the same projection.
      const p=proj(68,57);
      bg.drawImage(land,p.x,p.y,z*82,z*1.2*47);
      if(loaded(plains)){
        if(!patch){
          patch=document.createElement('canvas');patch.width=plains.naturalWidth;patch.height=plains.naturalHeight;
          const k=patch.getContext('2d');k.drawImage(plains,0,0);
          k.globalCompositeOperation='destination-in';
          for(let j=0;j<2;j++){
            const fade=k.createLinearGradient(0,0,j?patch.width:0,j?0:patch.height);
            fade.addColorStop(0,'transparent');fade.addColorStop(.095,'black');
            fade.addColorStop(.905,'black');fade.addColorStop(1,'transparent');
            k.fillStyle=fade;k.fillRect(0,0,patch.width,patch.height);
          }
        }
        const q=proj(104.7,37.35);
        bg.drawImage(patch,q.x,q.y,z*17.8,z*10.65);
      }
      bg.fillStyle=layer==='powers'?'#14232285':'#182b2844';bg.fillRect(0,0,w,h);
    }
    const s=getState();
    if(layer==='powers'){
      for(const c of s.cities){
        const {x,y}=at(c),r=clamp(z*2.0,24,330);
        if(x<-r||x>w+r||y<-r||y>h+r)continue;
        const g=bg.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,hue(s,c)+'e9');g.addColorStop(.47,hue(s,c)+'ab');g.addColorStop(1,hue(s,c)+'00');
        bg.fillStyle=g;bg.fillRect(x-r,y-r,r*2,r*2)
      }
    }
    bg.restore();
    if(z<42){
      for(const [txt,a,b] of [['TIBETAN PLATEAU',89,32.6],['STEPPE',110,48.5],['WA',136,36.5],['HAN',109.2,37.3],['JIAOZHI',109,20.7],['KOREA',128.2,38.5]]){
        const p=proj(a,b);bg.shadowColor='#132826';bg.shadowBlur=6;
        label(bg,p.x,p.y,txt,'#fff1c2ea',clamp(z*.8,12,19));bg.shadowBlur=0;
      }
    }
    world(mini,s,cam,false);
  }
  function road(a,b,id){
    const A=at(a),B=at(b);
    const curve=(id%2===0?1:-1)*.095;
    return [A,B,{x:(A.x+B.x)/2+(B.y-A.y)*curve,y:(A.y+B.y)/2-(B.x-A.x)*curve}];
  }
  function curveLine(k,[a,b,m]){
    k.beginPath();k.moveTo(a.x,a.y);k.quadraticCurveTo(m.x,m.y,b.x,b.y)
  }
  function routes(s){
    const z=cam.zoom;
    if(z<15)return;
    for(let i=0;i<s.links.length;i++){
      const [ia,ib]=s.links[i],a=s.cities[ia],b=s.cities[ib];
      if(!a||!b)continue;
      const path=road(a,b,i);
      if(path.every(p=>p.x<-30)||path.every(p=>p.x>cam.w+30)||path.every(p=>p.y<-30)||path.every(p=>p.y>cam.h+30))continue;
      curveLine(bg,path);
      const lit=(sel===ia||sel===ib)&&z>=48;
      bg.lineWidth=lit?4.8:3.3;bg.strokeStyle='#381f14a0';bg.stroke();
      bg.lineWidth=lit?2.3:1.45;bg.strokeStyle=lit?'#ffe2a1':'#fbe5aca9';bg.setLineDash(lit?[6,4]:[4,4]);bg.stroke();bg.setLineDash([])
    }
  }
  function banner(k,x,y,f,sz){
    k.save();k.translate(x,y);k.scale(sz,sz);
    k.shadowColor='#111d1c99';k.shadowOffsetY=2;k.shadowBlur=2;
    k.strokeStyle='#392811';k.lineWidth=3;k.beginPath();k.moveTo(0,-5);k.lineTo(0,40);k.stroke();
    k.strokeStyle='#ffe09a';k.lineWidth=1;k.stroke();
    k.beginPath();k.moveTo(-3,0);k.lineTo(24,0);k.lineTo(24,32);k.lineTo(11,27);k.lineTo(-3,32);k.closePath();
    k.fillStyle=f.color;k.fill();k.lineWidth=1.2;k.stroke();k.shadowBlur=k.shadowOffsetY=0;
    const g=k.createLinearGradient(-3,0,24,0);g.addColorStop(0,'#0006');g.addColorStop(.32,'#fff2');g.addColorStop(.6,'#0003');g.addColorStop(1,'#fff1');
    k.fillStyle=g;k.fill();k.fillStyle='#ffe6a2';k.fillRect(-6,-2,33,2.3);
    label(k,10.5,14,f.sigil,'#fff4c6',19);
    k.restore()
  }
  function plate(k,x,y,c,f,main,own,active,size){
    let title=c.name;
    if(layer==='arms')title+='  '+(c.troops/1000).toFixed(1)+'k';
    if(layer==='stores')title+='  '+Math.floor(c.food*200/Math.max(1,c.troops))+'d';
    const fs=clamp(size,13,18);
    k.font='bold '+fs+'px Georgia, serif';
    let w=k.measureText(title).width/2+14,h=fs*.76;
    k.save();k.translate(x,y);
    k.beginPath();k.moveTo(-w+5,-h);k.lineTo(w-5,-h);k.lineTo(w,-h+5);k.lineTo(w,h-5);k.lineTo(w-5,h);k.lineTo(5,h);
    k.lineTo(0,h+4);k.lineTo(-5,h);k.lineTo(-w+5,h);k.lineTo(-w,h-5);k.lineTo(-w,-h+5);k.closePath();
    k.shadowColor='#000a';k.shadowBlur=4;k.shadowOffsetY=2;k.fillStyle=active?'#692618':'#101b1cf2';k.fill();
    k.shadowBlur=k.shadowOffsetY=0;k.lineWidth=active?1.8:1;k.strokeStyle=active||main?'#ffdb7a':'#c7af76';k.stroke();
    label(k,0,.6,title,active||main?'#ffdf91':own?'#fff3d4':'#fffbec',fs);
    k.restore();
    return w;
  }
  function cities(s){
    hits=[];const z=cam.zoom,wide=cam.w>=760;
    const sizes=clamp(z/98,.56,1.18);
    const occupied=[];
    const priority=c=>(c.id===sel?100:0)+(capital(s,c)?40:0)+(s.forces.some(u=>u.phase==='battle'&&u.to===c.id)?50:0)+(c.owner===s.player?5:0)+c.troops/8000;
    const order=[...s.cities].sort((a,b)=>priority(b)-priority(a));
    for(const c of order){
      const {x,y}=at(c);if(x<-80||x>cam.w+80||y<-90||y>cam.h+95)continue;
      const f=s.factions[c.owner],main=capital(s,c),own=c.owner===s.player,active=c.id===sel;
      const w=(active?100:main?89:71)*sizes;
      const fs=clamp((wide?16.5:15)*Math.pow(sizes,.37),13,19);
      bg.font='bold '+fs+'px Georgia,serif';
      const half=Math.max(w/2,bg.measureText(c.name).width/2+15)+(['stores','arms'].includes(layer)?24:0);
      const y0=y-w*.83,y1=y+w*.24+29;
      let show=(main?z>=20:z>=38)||active;
      if(occupied.some(b=>x+half>b.x0&&x-half<b.x1&&y0<b.y1&&y1>b.y0))show=false;
      if(show)occupied.push({x0:x-half,x1:x+half,y0,y1});
      hits.push({x,y,w,main,c,active,show,fs,half});
    }
    for(const h of [...hits].reverse()){
      const {x,y,w,main,c,active,show,fs}=h,f=s.factions[c.owner];
      if(!show){
        const r=clamp(z*.112,3.6,10);
        if(!occupied.some(b=>x>=b.x0&&x<=b.x1&&y>=b.y0&&y<=b.y1))jewel(bg,x,y,r,f.color,main?'#ffeaac':'#ead7b3');
        else h.hidden=true;
        continue;
      }
      bg.save();bg.translate(x,y);
      if(active){
        const g=bg.createRadialGradient(0,0,w*.22,0,0,w*.81);g.addColorStop(0,'#ffdd70cc');g.addColorStop(1,'#ffde7900');
        bg.fillStyle=g;bg.fillRect(-w,-w,w*2,w*2);
        for(const r of [.62,.67]){
          bg.beginPath();bg.ellipse(0,0,w*r,w*r*.48,0,0,7);bg.lineWidth=r>.65?1:2.4;bg.strokeStyle='#ffe899';bg.stroke()
        }
      }
      bg.beginPath();bg.ellipse(0,2,w*.51,w*.20,0,0,7);bg.fillStyle='#18170888';bg.fill();
      const i=main?0:c.terrain==='mountain'?2:['coast','river'].includes(c.terrain)?3:1;
      if(loaded(sprite)){
        const a=sprite.naturalWidth/2;
        bg.shadowColor='#191c15aa';bg.shadowBlur=4;bg.shadowOffsetY=3;
        bg.drawImage(sprite,a*(i%2),a*(i>>1),a,a,-w*.5,-w*.67,w,w*.86);bg.shadowBlur=bg.shadowOffsetY=0;
      }
      banner(bg,w*.19,-w*.76,f,clamp(w/78,.7,1.16));
      plate(bg,0,w*.18+9,c,f,main,c.owner===s.player,active,fs);
      bg.restore()
    }
    for(const m of HanVoyages.missions){
      for(let n=0;n<m.sites.length;n++){
        const c=m.sites[n],{x,y}=at(c);
        if(x<-90||y<-80||x>cam.w+90||y>cam.h+80)continue;
        const focused=sel===-1&&Math.abs(cam.lon-c.lon)<.001&&Math.abs(cam.lat-c.lat)<.001;
        if(n&&!focused&&dist(at(m.sites[0]),{x,y})<105)continue;
        const crowded=n&&hits.some(h=>h.show&&dist(h,{x,y})<75);
        if(crowded&&!focused)continue;
        const color=s.voyages?.done?.[m.id]?'#28745b':'#a03d26';
        if(crowded){
          const tx=x-83,ty=y+48;
          bg.strokeStyle='#ffecb6';bg.lineWidth=2;bg.beginPath();bg.moveTo(x,y);bg.lineTo(tx,ty);bg.stroke();
          jewel(bg,x,y,7,color);jewel(bg,tx,ty,17,color);
          label(bg,tx,ty+1,'旅','#ffe3a8',18);
          bg.fillStyle='#122026e8';bg.fillRect(tx-46,ty+19,92,26);label(bg,tx,ty+32,c.name);
          hits.unshift({x,y,mission:m.id,show:true,half:13,w:12},{x:tx,y:ty,mission:m.id,show:true,half:40,w:50});
          continue;
        }
        jewel(bg,x,y,z<26?10:17,color);
        label(bg,x,y+1,'旅','#ffe3a8',z<26?12:18);
        if(z>=18){
          const name=z<42?m.region:c.name;
          bg.shadowColor='#0e1d1e';bg.shadowBlur=4;
          label(bg,x,y+31,name,'#ffeda8',15);label(bg,x,y+31,name,'#ffeda8',15);bg.shadowBlur=0;
        }
        hits.unshift({x,y,mission:m.id,show:true,half:28,w:32})
      }
    }
  }
  function units(s,time){
    unitHits=[];
    for(const u of s.forces){
      const i=s.links.findIndex(([a,b])=>(a===u.from&&b===u.to)||(b===u.from&&a===u.to));
      const path=road(s.cities[u.from],s.cities[u.to],i);
      const [a,b,m]=path,t=u.progress,k=1-t;
      let x=a.x*k*k+2*t*k*m.x+b.x*t*t,y=a.y*k*k+2*t*k*m.y+b.y*t*t;
      if(u.phase==='battle'){x-=24;y-=24}
      if(x<-60||x>cam.w+60||y<-60||y>cam.h+60)continue;
      if(cam.zoom<28){jewel(ctx,x,y,5,s.factions[u.owner].color);continue}
      const battle=u.phase==='battle',supply=u.kind==='supply';
      ctx.save();
      if(!battle){
        curveLine(ctx,path);ctx.strokeStyle='#0e171a92';ctx.lineWidth=4;ctx.stroke();
        ctx.setLineDash([6,9]);ctx.lineDashOffset=-time/60;ctx.lineWidth=2.5;
        ctx.strokeStyle=u.kind==='retreat'?'#c4bbb2':'#ffe599';ctx.stroke();ctx.setLineDash([]);
      }
      ctx.translate(x,y);
      const r=battle?20:supply?12:15;
      if(battle){
        const p=(time%1100)/1100;
        ctx.beginPath();ctx.arc(0,0,r+25*p,0,7);ctx.strokeStyle='rgba(255,194,90,'+(1-p)+')';ctx.lineWidth=4;ctx.stroke()
      }
      ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fillStyle=battle?'#9e2b1b':s.factions[u.owner].color;ctx.fill();ctx.strokeStyle='#ffe8a8';ctx.lineWidth=1.5;ctx.stroke();
      if(loaded(symbols)) {
        let size=symbols.naturalWidth/4;
        ctx.drawImage(symbols,(supply?1:2)*size,size,size,size,-r*.82,-r*.82,r*1.64,r*1.64);
      }
      ctx.restore();
      unitHits.unshift({x,y,id:u.id});
    }
  }
  function paint(time,force=false){
    let s=getState();if(!s||!cam.w)return;
    if(!force&&!dirty&&time-lastDraw<45)return;
    const sig=s.cities.map(c=>c.owner).join(',')+'|'+s.forces.filter(u=>u.phase==='battle').map(u=>u.id).join(',')+'|'+Math.floor(s.day/(layer==='terrain'?12:2));
    if(dirty||signature!==sig){
      signature=sig;dirty=false;background();routes(s);cities(s)
    }else if(!s.forces.length&&!unitHits.length&&!force)return;
    lastDraw=time;
    ctx.clearRect(0,0,cam.w,cam.h);units(s,time)
  }
  function pick(p){
    const u=unitHits.find(a=>dist(a,p)<22);
    if(u)return act('force',u.id);
    const match=hits.filter(h=>!h.hidden).filter(h=>h.show?
      Math.abs(h.x-p.x)<h.half+3&&p.y>=h.y-h.w*.79&&p.y<=h.y+h.w*.18+29:
      dist(p,h)<20).sort((a,b)=>dist(a,p)-dist(b,p))[0];
    if(match){
      if(match.mission!=null)return act('voyage',match.mission);
      if(!match.show&&cam.zoom<175)return centre(match.c,Math.max(100,cam.zoom*1.6));
      sel=match.c.id;dirty=true;paint(performance.now(),true);act('city',sel);
    }
  }
  cover.onpointerdown=e=>{
    if(e.button!==0)return;
    const p={x:e.clientX,y:e.clientY};
    cover.setPointerCapture(e.pointerId);points.set(e.pointerId,p);
    tap=points.size===1?p:null;
    if(points.size===2)pinch=dist(...points.values());
  };
  cover.onpointermove=e=>{
    const a=points.get(e.pointerId);if(!a)return;
    const b={x:e.clientX,y:e.clientY};points.set(e.pointerId,b);
    if(tap&&dist(tap,b)>6)tap=null;
    if(points.size===1)pan(b.x-a.x,b.y-a.y);
    if(points.size===2){
      const [p,q]=points.values(),d=dist(p,q);if(pinch)zoom(d/pinch,(p.x+q.x)/2,(p.y+q.y)/2);
      pinch=d;pan((b.x-a.x)/2,(b.y-a.y)/2)
    }
  };
  cover.onpointerup=e=>{points.delete(e.pointerId);if(tap&&!points.size)pick(tap);tap=null};
  cover.onpointercancel=cover.onlostpointercapture=e=>{if(points.delete(e.pointerId))tap=null};
  cover.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0016),e.clientX,e.clientY)},{passive:false});
  cover.onkeydown=e=>{
    const k=e.key;
    if(k.startsWith('Arrow')){e.preventDefault();pan(k==='ArrowLeft'?65:k==='ArrowRight'?-65:0,k==='ArrowUp'?65:k==='ArrowDown'?-65:0)}
    if(['+','=','-'].includes(k))zoom(k==='-'?.74:1.35);
    if(k==='Enter'&&sel>=0)act('city',sel)
  };
  for(const im of [land,plains,sprite,symbols])im.onload=()=>{dirty=true;paint(performance.now(),true)};
  addEventListener('resize',()=>{resize();paint(performance.now(),true)});
  function overview(canvas){
    const s=getState();world(canvas,s,cam,true);
    canvas.onclick=e=>{
      const b=canvas.getBoundingClientRect(),x=(e.clientX-b.x)/b.width,y=(e.clientY-b.y)/b.height;
      const distance=m=>Math.hypot((x-m.sites[0].x)*b.width,(y-m.sites[0].y)*b.height);
      const m=[...HanVoyages.missions].sort((a,b)=>distance(a)-distance(b)).find(m=>distance(m)<17);
      if(m)return act('voyage',m.id);
      const nearest=[...s.cities].sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
      const near=Math.hypot((x-nearest.x)*b.width,(y-nearest.y)*b.height)<23;
      centre(near?nearest:{lon:76+x*70,lat:55-y*41},near?z0:Math.max(42,z0*.6));act('close')
    }
  }
  return {start,paint,overview,centre,zoom,get layer(){return layer},set layer(v){layer=v;dirty=true;paint(performance.now(),true)},refresh(){dirty=true;paint(performance.now(),true)}};
};
})();
