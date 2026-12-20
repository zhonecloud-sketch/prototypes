// Coordinates are lon/lat. Relief is decorative. Geographic locations never snap to the artwork.
(() => {
'use strict';
const shore = [[[138.958,57.088],[135.126,54.73],[136.702,54.604],[137.193,53.977],[138.165,53.755],[138.805,54.255],[139.902,54.19],[141.345,53.09],[141.379,52.239],[140.597,51.24],[140.513,50.046],[140.062,48.447],[138.555,47],[138.22,46.308],[136.862,45.144],[135.515,43.989],[134.869,43.398],[133.537,42.811],[132.906,42.798],[132.278,43.285],[130.936,42.553],[130.78,42.22],[130.64,42.395],[130.634,42.903],[130.64,42.395],[130.78,42.22],[130.4,42.28],[129.966,41.941],[129.667,41.601],[129.705,40.883],[129.188,40.662],[129.01,40.485],[128.633,40.19],[127.967,40.025],[127.533,39.757],[127.502,39.324],[127.385,39.213],[127.783,39.051],[128.35,38.612],[129.213,37.432],[129.46,36.784],[129.468,35.632],[129.091,35.082],[128.186,34.89],[127.387,34.476],[126.486,34.39],[126.374,34.935],[126.559,35.685],[126.117,36.725],[126.86,36.894],[126.175,37.75],[125.689,37.94],[125.568,37.752],[125.275,37.669],[125.24,37.857],[124.981,37.949],[124.712,38.108],[124.986,38.548],[125.222,38.666],[125.133,38.849],[125.387,39.388],[125.321,39.551],[124.737,39.66],[124.266,39.928],[122.868,39.638],[122.131,39.17],[121.055,38.897],[121.586,39.361],[121.377,39.75],[122.169,40.422],[121.64,40.946],[120.769,40.593],[119.64,39.898],[119.023,39.252],[118.043,39.204],[117.533,38.738],[118.06,38.061],[118.878,37.897],[118.912,37.448],[119.703,37.156],[120.823,37.87],[121.711,37.481],[122.358,37.454],[122.52,36.931],[121.104,36.651],[120.637,36.111],[119.665,35.61],[119.151,34.91],[120.228,34.36],[120.62,33.377],[121.229,32.46],[121.908,31.692],[121.892,30.949],[121.264,30.676],[121.504,30.143],[122.092,29.833],[121.938,29.018],[121.684,28.226],[121.126,28.136],[120.395,27.053],[119.585,25.741],[118.657,24.547],[117.282,23.625],[115.891,22.783],[114.764,22.668],[114.153,22.224],[113.807,22.548],[113.241,22.051],[111.844,21.55],[110.785,21.397],[110.444,20.341],[109.89,20.282],[109.628,21.008],[109.864,21.395],[108.523,21.715],[108.05,21.552],[106.715,20.697],[105.882,19.752],[105.662,19.058],[106.427,18.004],[107.362,16.697],[108.269,16.08],[108.877,15.277],[109.335,13.426],[109.2,11.667],[108.366,11.008],[107.221,10.364],[60,7],[60,62]],[[121.951,24.998],[121.778,24.394],[121.176,22.791],[120.747,21.971],[120.22,22.815],[120.106,23.556],[120.695,24.538],[121.495,25.295],[121.951,24.998]],[[143.235,51.757],[143.648,50.748],[144.654,48.976],[143.174,49.307],[142.559,47.862],[143.533,46.837],[143.505,46.138],[142.748,46.741],[142.092,45.967],[141.907,46.806],[142.018,47.78],[141.904,48.859],[142.136,49.615],[142.18,50.952],[141.594,51.935],[141.683,53.302],[142.607,53.762],[142.21,54.225],[142.655,54.366],[142.915,53.705],[143.261,52.741],[143.235,51.757]],[[120.716,18.505],[121.321,18.504],[121.938,18.219],[122.246,18.479],[122.337,18.225],[122.174,17.81],[122.516,17.094],[122.252,16.262],[121.663,15.931],[121.505,15.125],[121.729,14.328],[122.259,14.218],[122.701,14.337],[123.95,13.782],[123.855,13.238],[124.181,12.998],[124.077,12.537],[123.298,13.028],[122.929,13.553],[122.671,13.186],[122.035,13.784],[121.126,13.637],[120.629,13.858],[120.679,14.271],[120.992,14.525],[120.693,14.757],[120.564,14.396],[120.07,14.971],[119.921,15.406],[119.884,16.364],[120.286,16.035],[120.39,17.599],[120.716,18.505]],[[143.143,44.51],[143.91,44.174],[144.613,43.961],[145.321,44.385],[145.543,43.262],[144.06,42.988],[143.184,41.995],[141.611,42.679],[141.067,41.585],[139.955,41.57],[139.818,42.564],[140.312,43.333],[141.381,43.389],[141.672,44.772],[141.968,45.551],[143.143,44.51]],[[140.959,38.174],[140.976,37.142],[140.6,36.344],[140.774,35.843],[140.253,35.138],[138.976,34.668],[137.218,34.606],[135.793,33.465],[135.121,33.849],[135.079,34.597],[133.34,34.376],[132.157,33.905],[130.986,33.886],[132,33.15],[131.333,31.45],[130.686,31.03],[130.202,31.418],[130.448,32.319],[129.815,32.61],[129.408,33.296],[130.354,33.604],[130.878,34.233],[131.884,34.75],[132.618,35.433],[134.608,35.732],[135.678,35.527],[136.724,37.305],[137.391,36.827],[138.858,37.827],[139.426,38.216],[140.055,39.439],[139.883,40.563],[140.306,41.195],[141.369,41.379],[141.914,39.992],[141.885,39.181],[140.959,38.174]],[[133.904,34.365],[134.638,34.149],[134.766,33.806],[134.203,33.201],[133.793,33.522],[133.28,33.29],[133.015,32.705],[132.363,32.989],[132.371,33.464],[132.924,34.06],[133.493,33.945],[133.904,34.365]],[[110.571,19.256],[110.339,18.678],[109.475,18.198],[108.655,18.508],[108.626,19.368],[109.119,19.821],[110.212,20.101],[110.787,20.078],[111.01,19.696],[110.571,19.256]],[[129.67,33.7],[129.78,33.87],[129.82,33.72]],[[129.2,34.09],[129.48,34.65],[129.32,34.14]]];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const image=name=>{const img=new Image();img.src=name+'.webp';return img;};
const land=image('terrain'), plains=image('plains'), sprite=image('cities'), relief=image('relief'), sutlej=image('sutlej'), tarim=image('tarim');
const loaded=i=>i.complete && i.naturalWidth;
const hue=(s,c)=>s.factions[c.owner]?.color||'#74674f';
const capital=(s,c)=>c.id!=null&&s.factions[c.owner]?.capital===c.id;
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
function label(ctx,x,y,text,color='#fff5db',size=15,weight='bold') {
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=weight+' '+size+'px Georgia, serif';
  ctx.fillStyle=color;ctx.fillText(text,x,y);
}
// A district is the catchment of a seat in the simulation, not a claim of
// survey precision. Neutral boundary points keep the outside regions free.
const districts=new WeakMap();
function partition(cities){
  if(districts.has(cities))return districts.get(cities);
  const neutral=[[95,24],[98,29],[99,33],[98,36],[102,40],[108,39],[112,42],
    [116,43],[120,45],[125,45],[128,42],[129,39],[126,36],[125,31],[121,23],
    [116,20],[110,18],[105,17],[103,20],[100,22]].map(([lon,lat])=>({lon,lat,id:-1}));
  // Limit the reach of the outermost camps, island seats and oases.
  if(cities.length>74)for(const [lon,lat] of [
    [75,31],[76,37],[80,42],[86,44],[92,44],[97,43],[98,48],[103,53],[109,49],
    [111,45],[138,38],[139,34],[134,31],[128,30],[104,15],[85,32],[80,27],[90,35]
  ])neutral.push({lon,lat,id:-1});
  const seeds=cities.concat(neutral);
  const result=cities.map(c=>{
    // Each point carries the neighbour on its incoming edge. Clip successively
    // against the perpendicular bisectors in the same projection as the map.
    let p=[[70,10],[146,10],[146,54],[70,54]].map(([x,y])=>({x,y,id:-1}));
    for(const n of seeds){
      if(c===n)continue;
      const dx=n.lon-c.lon,dy=(n.lat-c.lat)*1.44;
      const side=a=>dx*(a.x-(c.lon+n.lon)/2)+dy*(a.y-(c.lat+n.lat)/2);
      const out=[];
      let a=p[p.length-1],sa=side(a);
      for(const b of p){
        const sb=side(b);
        if((sa<=0)!==(sb<=0)){
          const t=sa/(sa-sb);
          out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,id:sa>0?n.id:b.id})
        }
        if(sb<=0)out.push(b);
        a=b;sa=sb;
      }
      p=out;
    }
    // Perturb shared edges identically on both sides for a fine ink outline.
    const lines=[];
    let a=p[p.length-1];
    for(const b of p){
      const len=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)*9);
      const edge=[];
      for(let i=0;i<=len;i++){
        const t=len?i/len:0,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
        edge.push([x+.09*Math.sin(y*3+x)+.025*Math.sin(y*8+x)+.011*Math.sin(x*4-y*19),
          y+.075*Math.cos(x*2.6-y)+.024*Math.cos(x*8-y)+.01*Math.sin(x*16+y*7)]);
      }
      lines.push({other:b.id,edge});a=b;
    }
    return {c,lines,left:Math.min(...p.map(v=>v.x))-.15,right:Math.max(...p.map(v=>v.x))+.15,
      bottom:Math.min(...p.map(v=>v.y))-.15,top:Math.max(...p.map(v=>v.y))+.15};
  });
  districts.set(cities,result);
  return result;
}
function provinces(k,s,pr,{w,h,political,small=false,zoom=0,selected=-1}){
  const frontier=[],local=[],focus=[];
  k.save();
  for(const d of partition(s.cities)){
    const tl=pr(d.left,d.top),br=pr(d.right,d.bottom);
    if(tl.x>w||tl.y>h||br.x<0||br.y<0)continue;
    k.beginPath();
    for(const {other,edge} of d.lines){
      const points=edge.map(p=>pr(...p));
      for(const {x,y} of points)k.lineTo(x,y);
      if(other<0||other>d.c.id)(s.cities[other]?.owner!==d.c.owner?frontier:local).push(points)
      if(d.c.id===selected)focus.push(points)
    }
    k.closePath();
    k.fillStyle=hue(s,d.c)+(small?'db':political?'99':'16');k.fill();
    if(political&&!small){
      const a=pr(d.c.lon,d.c.lat),r=Math.max(40,Math.hypot(br.x-tl.x,br.y-tl.y)*.55);
      const wash=k.createRadialGradient(a.x,a.y,0,a.x,a.y,r);
      wash.addColorStop(0,d.c.id===selected?'#ffda7559':'#ffeab314');
      wash.addColorStop(1,'#06131f4d');
      k.fillStyle=wash;k.fill();
    }
  }
  k.lineJoin=k.lineCap='round';
  function outline(edges,...strokes){
    k.beginPath();
    for(const line of edges){
      k.moveTo(line[0].x,line[0].y);
      for(const {x,y} of line)k.lineTo(x,y)
    }
    for(const [width,color,dash=[]] of strokes){
      k.setLineDash(dash);k.lineWidth=width;k.strokeStyle=color;k.stroke();
    }
  }
  if(political&&!small){
    if(zoom>=28)outline(local,[1.8,'#121b244d'],[1,'#fff2c796',[2,5]]);
    outline(frontier,[9,'#0c141c42'],[4.7,'#121924cd'],[2.3,'#cc9854'],[1,'#ffebae']);
    outline(focus,[6,'#f5cb5a38'],[3,'#483616da'],[1.6,'#fff1ae']);
  }else outline(frontier,[3,'#10181c99'],[small?1.5:1.25,small?'#ffe5a3':'#ffe3a0bd']);
  k.restore()
}
function districtAt(s,x,y){
  function inside(poly){
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[i],[c,d]=poly[j];
      if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
    }
    return hit
  }
  if(!shore.some(inside))return;
  for(const d of partition(s.cities)){
    if(x<d.left||x>d.right||y<d.bottom||y>d.top)continue;
    if(inside(d.lines.flatMap(line=>line.edge)))return d.c
  }
}
// The distant continental painting has only ~19 pixels per degree. At close
// range, project overlapping, feathered regional insets into the same space.
// Only the source patches are cached, never a zoomed world-size bitmap.
const tiles=[];
function patch(index){
  if(tiles[index])return tiles[index];
  const img=index===6?tarim:index===5?sutlej:index===4?plains:relief;
  if(!loaded(img))return;
  const p=document.createElement('canvas'),size=img.naturalWidth/2;
  p.width=index>=4?img.naturalWidth:size-10;
  p.height=index>=4?img.naturalHeight:size-10;
  const k=p.getContext('2d');
  k.drawImage(img,index>=4?0:(index%2)*size+5,index>=4?0:(index>>1)*size+5,p.width,p.height,0,0,p.width,p.height);
  k.globalCompositeOperation='destination-in';
  for(let j=0;j<2;j++){
    const fade=k.createLinearGradient(0,0,j?p.width:0,j?0:p.height);
    fade.addColorStop(0,'transparent');fade.addColorStop(.12,'black');
    fade.addColorStop(.88,'black');fade.addColorStop(1,'transparent');
    k.fillStyle=fade;k.fillRect(0,0,p.width,p.height)
  }
  return tiles[index]={ink:k.createPattern(k.canvas,'no-repeat'),w:p.width,h:p.height}
}
function imprint(k,tile,p,w,h,angle=0){
  k.save();k.translate(p.x,p.y);k.rotate(angle);k.scale(w/tile.w,h/tile.h);
  k.translate(-tile.w/2,-tile.h/2);k.fillStyle=tile.ink;
  k.fillRect(0,0,tile.w,tile.h);k.restore()
}
function detail(k,cam,pr,cy){
  const {w,h,zoom:z,lon,lat}=cam;
  if(z<36)return;
  const fields=[{dx:5.15,dy:2.86,m:8.52,n:5.68},{dx:2.08,dy:1.73,m:3.34,n:3.34}];
  k.save();
  for(const [layer,{dx,dy,m,n}] of fields.entries()){
    const left=Math.floor((lon-w/(2*z))/dx)-2,right=Math.ceil((lon+w/(2*z))/dx)+1;
    const top=Math.ceil((lat+cy/(1.2*z))/dy)+1,bottom=Math.floor((lat-(h-cy)/(1.2*z))/dy)-1;
    for(let j=top;j>=bottom;j--)for(let i=left;i<=right;i++){
      const seed=Math.sin(i*24.1+j*53.8),size=Math.cos(i*82.1+j*21.2);
      const x=(i+.4*Math.sin(j*84)+.055*seed)*dx,y=(j+.05*size)*dy;
      const basin=x<101&&y>36.6&&y<43.8;
      const central=x>=99&&x<=124&&y>25&&y<41;
      if(basin)continue;
      if(layer===0&&(x<96||x>127||y<23||y>43)||layer===1&&central)continue;
      const p=pr(x,y);
      const a=m*z*(1.07+.1*size),b=n*z*(1.1+.12*seed);
      if(p.x<-a*.6||p.x>w+a*.6||p.y<-b*.6||p.y>h+b*.6)continue;
      const material=layer===0?4:y<26?3:y>40?1:x<99?0:2;
      const tile=patch(material);
      if(!tile)continue;
      k.globalAlpha=clamp((z-36)/(layer?64:46),0,1);
      imprint(k,tile,p,Math.cos(i*32+j*2.3)<0?-a:a,b,.11*seed)
    }
  }
  // The Hexi and Tarim oases lie north of the snowy plateau. Vary the
  // orientation of adjoining sheets and fade their edges into the foothills.
  if(lon-w/(2*z)<103 && lat+cy/(1.2*z)>36 && lat-(h-cy)/(1.2*z)<45){
    const desert=patch(6);
    k.globalAlpha=clamp((z-36)/42,0,1);
    if(desert)for(const [x,y,span,tilt] of [[79.1,39.15,-9,.08],[84.5,39.2,8,-.13],
        [96.7,40.6,-10,.17],[90.12,39.65,10,.03]]){
      const p=pr(x,y);
      if(p.x+6*z<0||p.x-6*z>w||p.y+4*z<0||p.y-4*z>h)continue;
      imprint(k,desert,p,span*z,Math.abs(span)*z*desert.h/desert.w,tilt);
    }
  }
  const west=pr(80.35,31.53);
  if(west.x+5*z>0&&west.x-5*z<w&&west.y+3.4*z>0&&west.y-3.4*z<h){
    const panorama=patch(5);
    k.globalAlpha=clamp((z-36)/42,0,1);
    if(panorama)imprint(k,panorama,west,10*z,10*z*panorama.h/panorama.w)
  }
  k.restore()
}
// Routes share segments where merchants use the same corridor. Paint shared
// sections once, and put the inspected or active itinerary on top.
function tradeLines(k,s,pr,highlight=-1,scale=1,overview=false,road=null,anchor=c=>pr(c.lon,c.lat)){
  const seen=new Set();
  k.save();k.lineCap=k.lineJoin='round';
  const line=(path,lit)=>{
    k.beginPath();
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      const segment=a.name+'|'+b.name;
      if(!lit&&seen.has(segment))continue;
      seen.add(segment);
      const p=anchor(a),q=anchor(b);
      k.moveTo(p.x,p.y);
      if(road&&a.id!=null&&b.id!=null){
        const index=s.links.findIndex(([i,j])=>i===a.id&&j===b.id||i===b.id&&j===a.id);
        const {bend}=road(a,b,index);
        k.quadraticCurveTo(bend.x,bend.y,q.x,q.y);
      }else k.lineTo(q.x,q.y);
    }
    k.setLineDash([]);k.lineWidth=(lit?6:3.4)*scale;k.strokeStyle='#0b272ceb';k.stroke();
    k.lineWidth=(lit?3.2:1.8)*scale;k.strokeStyle=lit?'#ffdb7d':'#99ebda';
    if(!overview)k.setLineDash([8*scale,4*scale,1*scale,4*scale]);
    k.stroke();
  };
  for(const route of HanVoyages.corridors(s))line(route.stops,false);
  if(highlight>=0)line(HanVoyages.list(s)[highlight].path,true);
  k.restore();
}
function world(canvas,s,cam,big) {
  const w=canvas.width=big?900:360,h=canvas.height=w*2/3, r=w/360,ctx=canvas.getContext('2d');
  const pr=(lon,lat)=>{let [x,y]=px(lon,lat);return {x:x*w,y:y*h}};
  ctx.fillStyle='#183941';ctx.fillRect(0,0,w,h);
  trace(ctx,pr);ctx.fillStyle='#86875e';ctx.fill();ctx.lineWidth=1.4*r;ctx.strokeStyle='#d3b679';ctx.stroke();
  ctx.save();ctx.clip();
  if(loaded(land)){ctx.globalAlpha=.34;ctx.drawImage(land,0,0,w,h);ctx.globalAlpha=1}
  ctx.fillStyle='#0b262959';ctx.fillRect(0,0,w,h);
  provinces(ctx,s,pr,{w,h,political:true,small:true});
  ctx.restore();
  tradeLines(ctx,s,pr,s.voyages?.active?.id,big?1.55:.72,true);
  for(const c of s.cities) {
    const main=capital(s,c);
    if(!big&&!main)continue;
    const {x,y}=pr(c.lon,c.lat);ctx.beginPath();ctx.arc(x,y,r*(big?1.65:2.8),0,7);
    ctx.fillStyle=main?'#ffde93':'#fbf5e7';ctx.fill();ctx.lineWidth=r*.75;ctx.strokeStyle='#242b32';ctx.stroke();
  }
  for(const {m,stops} of HanVoyages.corridors(s)){
    for(const p of stops){
      const main=p===m.sites[0];
      if(p.id!=null||!main&&!big)continue;
      const {x,y}=pr(p.lon,p.lat);
      ctx.beginPath();ctx.arc(x,y,(main?4.5:1.6)*r,0,7);
      ctx.fillStyle=main?'#9c301e':'#a8f4de';ctx.fill();
      ctx.lineWidth=r;ctx.strokeStyle=main?'#ffe1a0':'#142321';ctx.stroke()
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
  let points=new Map(),tap=null,pinch=null,routeId=-1,focusSite=null;
  const proj=(lon,lat)=>({x:cam.w/2+(lon-cam.lon)*cam.zoom,y:cy+(cam.lat-lat)*cam.zoom*1.2});
  // Crowded ports still use the same footprint. Separate their symbols
  // symmetrically, and draw roads and travelling armies to the same anchors.
  // Only the drawing moves. The simulation uses the original coordinates.
  const symbolWidth=()=>layer==='powers'?clamp(cam.zoom*.40,5,25):clamp(cam.zoom*.61,9,84);
  let layoutCities,layoutKey;
  const offsets=new Map();
  function layout(s){
    const w=symbolWidth(),key=cam.zoom+'|'+w;
    if(layoutCities===s.cities && layoutKey===key)return;
    layoutCities=s.cities;layoutKey=key;offsets.clear();
    const points=s.cities.map(c=>({x:c.lon*cam.zoom,y:-c.lat*1.2*cam.zoom}));
    for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
      const dx=points[i].x-points[j].x,dy=points[i].y-points[j].y;
      if(Math.abs(dx)>=w*1.08 || Math.abs(dy)>=w*.92)continue;
      const x=w*1.08-Math.abs(dx),y=w*.92-Math.abs(dy);
      const ox=x<y?Math.sign(dx)*x/2:0,oy=x<y?0:Math.sign(dy)*y/2;
      for(const [c,sign] of [[s.cities[i],1],[s.cities[j],-1]]){
        const offset=offsets.get(c)||{x:0,y:0};
        offset.x+=ox*sign;offset.y+=oy*sign;offsets.set(c,offset);
      }
    }
  }
  function at(c){
    const p=proj(c.lon,c.lat),offset=offsets.get(c);
    if(offset){p.x+=offset.x;p.y+=offset.y}
    return p;
  }

  function bounds(){
    cam.zoom=clamp(cam.zoom,min,260);
    cam.lon=clamp(cam.lon,77,141);cam.lat=clamp(cam.lat,15,52);
    dirty=true;
  }
  function resize(){
    const box=cover.getBoundingClientRect();
    const w=cam.w=box.width||innerWidth,h=cam.h=box.height||innerHeight;
    cy=(el('game').querySelector('header').getBoundingClientRect().bottom+el('bar').getBoundingClientRect().top)/2;
    dpr=Math.min(devicePixelRatio||1,3,Math.sqrt(8400000/(w*h)));
    for(const c of [floor,cover]){
      c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
      c.getContext('2d').setTransform(c.width/w,0,0,c.height/h,0,0);
    }
    min=Math.max(6,Math.min(w/62,h/46));
    z0=clamp(Math.min(w/4.3,h/5.6),58,118);
    bounds();
  }
  function centre(c,z=z0,route=-1){
    if(!c)return;
    routeId=route;focusSite=c.id==null&&c.core===false?c:null;
    cam.lon=c.lon;cam.lat=c.lat;cam.zoom=z;sel=c.id??-1;bounds();paint(performance.now(),true);
  }
  function showRoute(m){
    const xs=m.path.map(c=>c.lon),ys=m.path.map(c=>c.lat);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.max(...ys),bottom=Math.min(...ys);
    const w=cam.w-(cam.w<600?114:250),h=el('bar').getBoundingClientRect().top-el('game').querySelector('header').getBoundingClientRect().bottom-100;
    const z=clamp(Math.min(w/(right-left),h/((top-bottom)*1.2)),min,105);
    centre({lon:(left+right)/2+Math.min(68,cam.w*.07)/z,lat:(top+bottom)/2},z,m.id);
  }
  function start(){
    routeId=-1;focusSite=null;resize();let s=getState();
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
  // Keep just one screen of relief. A convoy, muster or change of control
  // only invalidates the cheaper political and road overlays.
  const reliefFrame=document.createElement('canvas');
  let viewKey='';
  function background(){
    const {w,h,zoom,lon,lat}=cam;
    const key=[lon,lat,zoom,w,h,cy,dpr,!!loaded(land),!!loaded(plains),!!loaded(relief),!!loaded(sutlej),!!loaded(tarim)].join('/');
    if(viewKey!==key){
      if(reliefFrame.width!==floor.width)reliefFrame.width=floor.width;
      if(reliefFrame.height!==floor.height)reliefFrame.height=floor.height;
      const surface=reliefFrame.getContext('2d');
      surface.setTransform(floor.width/w,0,0,floor.height/h,0,0);
      terrain(surface);viewKey=key;
    }
    bg.save();
    if(layer==='powers')bg.filter='grayscale(55%) contrast(110%)';
    bg.drawImage(reliefFrame,0,0,w,h);bg.restore();
    bg.save();trace(bg,proj);bg.clip();
    bg.fillStyle=layer==='powers'?'#0e222655':'#182b2844';bg.fillRect(0,0,w,h);
    const s=getState();
    provinces(bg,s,proj,{w,h,political:layer==='powers',zoom,selected:sel});
    bg.restore();
    world(mini,s,cam,false);
  }
  function terrain(bg){
    const {w,h,zoom:z}=cam;
    bg.fillStyle='#11444a';bg.fillRect(0,0,w,h);
    const ocean=bg.createLinearGradient(0,0,w,h);
    ocean.addColorStop(0,'#306968');ocean.addColorStop(1,'#103c49');bg.fillStyle=ocean;bg.fillRect(0,0,w,h);
    bg.strokeStyle='#bdccab18';bg.lineWidth=.8;bg.beginPath();
    for(let j=0;j<h;j+=9)for(let i=(j%2)*19;i<w;i+=38){bg.moveTo(i,j);bg.quadraticCurveTo(i+9,j-4,i+19,j);bg.quadraticCurveTo(i+29,j+4,i+38,j)}
    bg.stroke();
    // At world zoom the viewport can be taller than the campaign. Frame the
    // limits of the painted map instead of inventing a coast beyond them.
    const nw=proj(68,57),mw=z*82,mh=z*1.2*47;
    bg.save();bg.beginPath();bg.rect(nw.x,nw.y,mw,mh);bg.clip();
    trace(bg,proj);bg.lineJoin='round';
    for(const [col,n] of [['#8bc6ad28',14],['#bdd1aa59',6],['#ebd29a',2.6]]){bg.strokeStyle=col;bg.lineWidth=n;bg.stroke()}
    bg.clip();bg.fillStyle='#95975e';bg.fillRect(0,0,w,h);
    if(loaded(land)){
      bg.drawImage(land,nw.x,nw.y,mw,mh)
    }
    detail(bg,cam,proj,cy);
    bg.restore();
    bg.lineWidth=1.25;bg.strokeStyle='#dcc186';bg.strokeRect(nw.x,nw.y,mw,mh)
  }
  function road(a,b,id){
    const A=at(a),B=at(b);
    // A road curves the same way for both armies, regardless of travel direction.
    const curve=(id%2===0?1:-1)*(a.id>b.id?-1:1)*.095;
    const via=a.via?.[b.name];
    const points=via?[A,...via.map(at),B]:[A,B];
    const bend=via?null:{x:(A.x+B.x)/2+(B.y-A.y)*curve,y:(A.y+B.y)/2-(B.x-A.x)*curve};
    return {points,bend};
  }
  function curveLine(k,{points,bend}){
    const [a,b]=points;
    k.beginPath();k.moveTo(a.x,a.y);
    if(bend)k.quadraticCurveTo(bend.x,bend.y,b.x,b.y);
    else for(const p of points.slice(1))k.lineTo(p.x,p.y)
  }
  function position({points,bend},t){
    const [a,b]=points,k=1-t;
    if(bend)return {x:a.x*k*k+2*t*k*bend.x+b.x*t*t,y:a.y*k*k+2*t*k*bend.y+b.y*t*t};
    // Arc length on a multi-stage route keeps opposing columns together.
    const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
    let distance=t*lengths.reduce((n,x)=>n+x,0);
    for(const [i,len] of lengths.entries()){
      if(distance<=len){
        const a=points[i],b=points[i+1],p=distance/len;
        return {x:a.x+(b.x-a.x)*p,y:a.y+(b.y-a.y)*p}
      }
      distance-=len;
    }
    return points.at(-1);
  }
  function forcePath(s,u){
    const i=s.links.findIndex(([a,b])=>(a===u.from&&b===u.to)||(b===u.from&&a===u.to));
    return road(s.cities[u.from],s.cities[u.to],i);
  }
  function track(u){
    const p=position(forcePath(getState(),u),u.progress);
    centre({lon:cam.lon+(p.x-cam.w/2)/cam.zoom,lat:cam.lat+(cy-p.y)/(cam.zoom*1.2)},90);
  }
  function routes(s){
    const z=cam.zoom;
    if(z<15||layer==='powers')return;
    for(let i=0;i<s.links.length;i++){
      const [ia,ib]=s.links[i],a=s.cities[ia],b=s.cities[ib];
      if(!a||!b)continue;
      const path=road(a,b,i);
      const bound=path.bend?[...path.points,path.bend]:path.points;
      if(bound.every(p=>p.x<-30)||bound.every(p=>p.x>cam.w+30)||bound.every(p=>p.y<-30)||bound.every(p=>p.y>cam.h+30))continue;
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
    if(f.sigil.length===2){
      label(k,10.5,7.3,f.sigil[0],'#fff4c6',13);
      label(k,10.5,20.3,f.sigil[1],'#fff4c6',13);
    }else label(k,10.5,14,f.sigil,'#fff4c6',19);
    k.restore()
  }
  // The anchors are permanent. Reserve their footprints first, then try
  // several positions for each name, in priority order.
  function placeName(pin,boxes,title,fs,plaque){
    const {x,y,body}=pin;
    bg.font='bold '+fs+'px Georgia, serif';
    const w=bg.measureText(title).width/2+(plaque?13:5),h=plaque?fs*.8:fs*.68;
    const dx=body.w+w+5,below=body.y+body.h+h+3,above=body.y-body.h-h-4;
    const side=body.y+body.h*.25;
    for(const [a,b] of [[x,below],[x+dx,side],[x-dx,side],[x,above],
      [x+dx,below],[x-dx,below],[x+dx,above],[x-dx,above]]){
      if(a-w<3||a+w>cam.w-3||b-h<0||b+h>cam.h)continue;
      if(boxes.some(o=>Math.abs(o.x-a)<w+o.w+2&&Math.abs(o.y-b)<h+o.h+2))continue;
      pin.box={x:a,y:b,w,h};boxes.push(pin.box);
      return true;
    }
    return false;
  }
  function nameplate(pin,title,fs,plaque){
    const {box:{x,y,w,h},active,main,mission}=pin;
    const color=active||main?'#ffe393':mission!=null?'#aef9df':'#fff7df';
    bg.save();bg.translate(x,y);
    bg.shadowColor='#050f15c7';bg.shadowBlur=4;bg.shadowOffsetY=2;
    if(plaque){
      bg.beginPath();bg.moveTo(-w+5,-h);bg.lineTo(w-5,-h);bg.lineTo(w,-h+5);
      bg.lineTo(w,h-5);bg.lineTo(w-5,h);bg.lineTo(-w+5,h);bg.lineTo(-w,h-5);
      bg.lineTo(-w,-h+5);bg.closePath();
      bg.fillStyle=active?'#722d1a':mission!=null?'#0c3535f5':'#101b1cf2';bg.fill();
      bg.lineWidth=active?1.7:1;bg.strokeStyle=active||main?'#ffdb7a':mission!=null?'#92d7bb':'#c7af76';bg.stroke();
    }else{
      bg.lineJoin='round';bg.textAlign='center';bg.textBaseline='middle';
      bg.lineWidth=3.8;bg.strokeStyle='#0e1a1fdf';bg.strokeText(title,0,.6);
    }
    bg.shadowBlur=bg.shadowOffsetY=0;
    label(bg,0,.6,title,color,fs);
    bg.restore();
  }
  function disc(x,y,r,fill,line,width=1.4){
    bg.beginPath();bg.arc(x,y,r,0,Math.PI*2);
    bg.fillStyle=fill;bg.fill();bg.lineWidth=width;bg.strokeStyle=line;bg.stroke()
  }
  function seal({x,y,w,main,active,f,mission,stage}){
    const r=w/2,gold=active||main?'#ffdf85':'#ffefc7';
    bg.save();
    if(active)disc(x,y,r+5,'#ffd36344','#ffea98',1.8);
    bg.shadowColor='#000b';bg.shadowOffsetY=2;bg.shadowBlur=3;
    disc(x,y,r+1.6,'#0c191e','#0f1e26',1);
    bg.shadowBlur=bg.shadowOffsetY=0;
    disc(x,y,r,f.color,mission!=null?'#a7f1da':gold,r>8?1.7:1);
    if((main||mission!=null)&&r>=8)label(bg,x,y+.8,f.sigil,'#fff7d4',r*(f.sigil.length===2?.79:1.26));
    else if(!stage&&r>5){
      // Crenellated gate on a seal in the ruling power's colour.
      bg.translate(x,y);bg.scale(r/10,r/10);
      bg.fillStyle=gold;
      bg.fillRect(-5.8,-2.5,11.6,7.3);
      for(const x of [-5.8,-1.3,3.2])bg.fillRect(x,-5,2.6,3);
      bg.fillStyle='#12232c';bg.fillRect(-1.8,1,3.6,4);
      bg.beginPath();bg.arc(0,1,1.8,Math.PI,2*Math.PI);bg.fill();
    }else disc(x,y,r*.45,gold,gold,.5);
    bg.restore()
  }
  function settlement(pin){
    const {x,y,w,main,c,active,f}=pin;
    if(!loaded(sprite))return seal({...pin,w:Math.min(26,w)});
    bg.save();bg.translate(x,y);
    if(active){
      const g=bg.createRadialGradient(0,0,w*.22,0,0,w*.81);
      g.addColorStop(0,'#ffdd70cc');g.addColorStop(1,'#ffde7900');
      bg.fillStyle=g;bg.fillRect(-w,-w,w*2,w*2);
      bg.beginPath();bg.ellipse(0,0,w*.59,w*.28,0,0,7);
      bg.lineWidth=2;bg.strokeStyle='#ffe899';bg.stroke()
    }
    bg.beginPath();bg.ellipse(0,1,w*.51,w*.20,0,0,7);
    bg.fillStyle='#161710a6';bg.fill();
    const i=main?0:c.terrain==='mountain'?2:['coast','river'].includes(c.terrain)?3:1;
    // Trim each design's transparent padding to the painted town bounds.
    const [sx,sy,sw,sh]=[[4,54,379,286],[392,100,369,239],[7,438,370,261],[388,454,369,242]][i];
    bg.shadowColor='#10130cbd';bg.shadowBlur=clamp(w*.055,1,4);bg.shadowOffsetY=2;
    bg.drawImage(sprite,sx,sy,sw,sh,-w*.5,-w*.59,w,w*.60);
    bg.shadowBlur=bg.shadowOffsetY=0;
    if(w>=36)banner(bg,w*.15,-w*.78,f,clamp(w/77,.55,1.15));
    else {
      // A pennant keeps the faction visible at atlas scale.
      bg.fillStyle=f.color;bg.strokeStyle='#ffe6a7';bg.lineWidth=.85;
      bg.fillRect(w*.12,-w*.81,w*.39,w*.33);bg.strokeRect(w*.12,-w*.81,w*.39,w*.33);
    }
    if(f.camp===c.id&&f.objective>=0&&w>=32){
      bg.translate(-w*.34,-w*.27);
      const scale=Math.min(1,w/64);bg.scale(scale,scale);
      bg.beginPath();bg.moveTo(-11,5);bg.lineTo(0,-12);bg.lineTo(11,5);bg.closePath();
      bg.fillStyle=f.color;bg.fill();bg.strokeStyle='#ffe29f';bg.lineWidth=1.7;bg.stroke();
      bg.beginPath();bg.moveTo(-5,5);bg.lineTo(0,-5);bg.lineTo(5,5);bg.fillStyle='#fff1c4';bg.fill()
    }
    bg.restore()
  }
  function cities(s){
    const z=cam.zoom,political=layer==='powers',boxes=[];
    const activeRoute=routeId>=0?routeId:s.voyages?.active?.id;
    const origin=activeRoute!=null?HanVoyages.list(s)[activeRoute].origin:-1;
    const stops=new Map();
    for(const {m,stops:route} of HanVoyages.corridors(s))for(const p of route){
      if(p.id!=null)continue;
      const destination=m.sites.includes(p);
      const priority=(m.id===activeRoute?4:0)+(destination?2:0)+(m.id===5?1:0);
      if(!stops.has(p)||priority>stops.get(p).priority)stops.set(p,{mission:m.id,destination,priority});
    }
    hits=[];
    for(const c of [...s.cities,...stops.keys()]){
      const {x,y}=at(c);
      if(x<-115||x>cam.w+115||y<-100||y>cam.h+115)continue;
      const trade=stops.get(c),main=capital(s,c),active=c===focusSite||c.id===sel;
      const departure=c.id===origin;
      const f=trade?{color:'#11615e',sigil:'旅'}:s.factions[c.owner];
      const stage=trade&&c.kind!=='market';
      const rank=(active?200:0)+(departure?100:0)+(main?80:0)+(trade?.destination?60:0)+
        (trade&&trade.mission===activeRoute?45:0)+(stage?-12:0)+(c.owner===s.player?5:0)+
        (s.forces.some(u=>u.phase==='battle'&&u.to===c.id)?90:0);
      hits.push({x,y,c,f,main,active,departure,stage,rank,mission:trade?.mission,destination:trade?.destination});
    }
    hits.sort((a,b)=>b.rank-a.rank);
    for(const p of hits){
      const {x,y,stage}=p;
      if(stage||political){
        p.w=stage?clamp(z*.32,5,p.destination?24:13):symbolWidth();
        p.body={x,y,w:p.w/2+2,h:p.w/2+2};
      }else{
        // Zoom alone sets a city's size. Keep selection and court rank in
        // the halo, banner and roof design, even at crowded crossings.
        p.w=symbolWidth();
        p.body={x,y:y-p.w*.29,w:p.w*.53,h:p.w*.51};
      }
      boxes.push(p.body)
    }
    for(const p of [...hits].reverse()){
      if(p.stage||political)seal(p);else settlement(p)
    }
    // Keep text clear of the controls and of every symbol, including those
    // with lower label priority. The whole symbol remains a tap target.
    for(const el of document.querySelectorAll('header,#atlas,#atlas span,#tools,#report,#bar,#strategy b')){
      const r=el.getBoundingClientRect();
      if(r.width)boxes.push({x:r.left+r.width/2,y:r.top+r.height/2,w:r.width/2+3,h:r.height/2+3})
    }
    for(const p of hits){
      const {c,f,main,active,mission,stage,destination}=p;
      if(p.x<0||p.x>cam.w||p.y<0||p.y>cam.h)continue;
      const highlighted=activeRoute!=null&&activeRoute>=0&&mission===activeRoute;
      if(!active&&!p.departure&&!(highlighted&&(!stage||destination))&&
        z<(main||destination?14:stage?28:mission!=null?17:political?45:37))continue;
      const fs=clamp((cam.w>=760?16:15)*Math.pow(z/95,.18),14,18);
      const plaque=!stage&&(!political&&(z>=55||active||main)||political&&main&&z>=36);
      let title=c.name;
      if(mission==null){
        if(layer==='arms')title+='  '+(c.troops/1000).toFixed(1)+'k';
        if(layer==='stores')title+=HanEngine.dailyGrain(c)?'  '+HanEngine.rationDays(c)+'d':'  —';
      }
      const full=political&&main&&z>=30?title+' · '+f.ruler:title;
      if(placeName(p,boxes,full,fs,plaque))nameplate(p,full,fs,plaque);
      else if(full!==title&&placeName(p,boxes,title,fs,plaque))nameplate(p,title,fs,plaque);
    }
  }
  // Distinct silhouettes let players tell a relief column from a supply cart
  // or a travelling official before opening the order.
  const ink='#261e17',brass='#ffd789';
  function stroke(color,width,...points){
    ctx.beginPath();ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function oval(x,y,w,h,color,line=ink){
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    if(line){ctx.strokeStyle=line;ctx.lineWidth=1.3;ctx.stroke()}
  }
  function flag(color,t){
    const tail=Math.sin(t)*2;
    stroke(ink,3,0,-1,0,-23);stroke(brass,1,0,-1,0,-23);
    ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(-16,-22+tail);
    ctx.lineTo(-12,-17+tail);ctx.lineTo(-16,-12+tail);ctx.lineTo(0,-12);ctx.closePath();
    ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=brass;ctx.lineWidth=1.1;ctx.stroke()
  }
  function guard(x,y,t,color,charge=false){
    ctx.save();ctx.translate(x,y);
    const stride=Math.sin(t)*2.3;
    stroke(ink,3,-3+stride,7,0,1,3-stride,7);
    ctx.translate(0,-Math.abs(stride)*.56);
    oval(0,-1,4.8,5.5,color,brass);
    oval(1,-6.9,3.8,3.8,'#bc8758');
    stroke(ink,4,-2,-9,4,-9);stroke(brass,1.25,-3,-8,5,-8);
    stroke('#a22a20',2.7,0,-10,-3,-13);
    const sx=charge?17:8,sy=charge?-9:-17;
    stroke(ink,3,charge?-6:3,6,sx,sy);stroke(brass,1.1,charge?-6:3,6,sx,sy);
    stroke('#fcf9e2',2.7,sx,sy,sx+1.8,sy-2.5);
    oval(-1,0,4.6,4.5,color,brass);oval(-1,0,1.5,1.5,brass,null);
    ctx.restore()
  }
  function column(color,t,charge){
    ctx.save();ctx.translate(-5,0);flag(color,t);ctx.restore();
    guard(-8,-1,t+2,color,charge);guard(4,-2,t,color,charge);guard(-1,4,t+1,color,charge)
  }
  function horse(color,t){
    flag(color,t);
    const step=Math.sin(t)*4;
    for(const x of [-7,6]){
      stroke(ink,3,x+step,10,x,2,x-step,10)
    }
    oval(0,1,11,5,'#af7040');stroke(ink,4,-9,0,-15,5);
    stroke(ink,9,7,0,10,-7,15,-5);stroke('#bc8651',6.4,7,0,10,-7,15,-5);
    stroke(brass,1.6,1,-5,12,-4,13,-8);
    guard(-2,-6,t,color)
  }
  function cart(u,color,t){
    ctx.save();ctx.translate(-10,1);flag(color,t);ctx.restore();
    for(const x of [-8,8]){
      oval(x,7,5.4,5.4,'#6d4025',brass);
      for(const a of [t,t+1.57])stroke(brass,1.4,x+4*Math.cos(a),7+4*Math.sin(a),x-4*Math.cos(a),7-4*Math.sin(a))
    }
    ctx.translate(0,-Math.abs(Math.sin(t))*.85);
    stroke(ink,5,-13,2,11,2,18,-2);stroke(brass,2,-13,2,11,2,18,-2);
    if(u.food>0)for(const x of [-7,1,8]){
      oval(x,-5,5.4,6.4,'#d6a053');stroke('#fff0b4',2,x-1,-11,x+1,-11)
    }
    if(u.gold>0){
      const x=u.food>0?4:0;
      ctx.fillStyle='#733c20';ctx.fillRect(x-7,-13,14,11);
      ctx.lineWidth=1.7;ctx.strokeStyle='#ffdc67';ctx.strokeRect(x-7,-13,14,11);
      stroke('#ffe15f',1.8,x-7,-9,x+7,-9);stroke('#ffe15f',3,x,-9,x,-7)
    }
    stroke(ink,5,-12,0,11,0);stroke(color,3,-12,0,11,0)
  }
  function impact(left,right,time){
    const p=(time%950)/950,hit=1-Math.pow(p,.42),gap=10+13*(1-hit);
    const wash=ctx.createRadialGradient(0,0,2,0,0,42);
    wash.addColorStop(0,'#ff7614e6');wash.addColorStop(.55,'#ae291ca2');wash.addColorStop(1,'#84251000');
    ctx.fillStyle=wash;ctx.fillRect(-42,-42,84,84);
    ctx.beginPath();ctx.arc(0,0,12+30*p,0,7);
    ctx.strokeStyle='rgba(255,217,141,'+(1-p)+')';ctx.lineWidth=2.5;ctx.stroke();
    for(const sign of [-1,1]){
      ctx.save();ctx.scale(-sign,1);ctx.translate(-gap,1);column(sign<0?left:right,time/90,true);ctx.restore()
    }
    // The two lines charge, weapons meet and sparks scatter with gravity.
    for(let i=0;i<16;i++){
      const a=i*2.4,r=(25+i%5*6)*p;
      const x=Math.cos(a)*r,y=Math.sin(a)*r-13*p+32*p*p;
      stroke('rgba(255,240,156,'+(1-p)+')',2,x,y,x+5*Math.cos(a),y+5*Math.sin(a))
    }
    for(const sign of [-1,1]){
      const dx=sign*(1-hit)*5;
      stroke(ink,6,dx+sign*11,10,dx-sign*9,-12);
      stroke('#fff6d8',3.3,dx+sign*6,5,dx-sign*9,-12);stroke(brass,2.4,dx+sign*3,9,dx+sign*11,1)
    }
    if(hit>.2)oval(0,-1,11*hit,11*hit,'#fffac7',null)
  }
  const fighting=u=>u.phase==='battle'||u.phase==='clash';
  function units(s,time){
    unitHits=[];
    const z=cam.zoom;
    // Paint contacts last so a passing column never hides the front.
    for(const u of [...s.forces].sort((a,b)=>fighting(a)-fighting(b))){
      const battle=fighting(u),field=u.phase==='clash';
      if(field&&u.id>u.rival)continue;
      const path=forcePath(s,u);
      let {x,y}=position(path,field?(u.contact??u.progress):u.progress);
      if(battle&&!field)y-=clamp(z*.5,6,48);
      if(x<-60||x>cam.w+60||y<-60||y>cam.h+60)continue;
      const color=s.factions[u.owner].color;
      if(!battle&&z<23){
        ctx.save();ctx.translate(x,y);ctx.scale(.46,.46);flag(color,time/95);ctx.restore();
        unitHits.unshift({x,y,id:u.id});continue
      }
      ctx.save();ctx.lineCap=ctx.lineJoin='round';
      if(!battle&&z>=32){
        // Animated orders travel behind both city plaques and province labels.
        ctx.save();ctx.beginPath();ctx.rect(0,0,cam.w,cam.h);
        for(const h of hits){
          for(const b of [h.body,h.box])if(b)ctx.rect(b.x-b.w,b.y-b.h,b.w*2,b.h*2)
        }
        ctx.clip('evenodd');
        curveLine(ctx,path);ctx.strokeStyle='#0e171a92';ctx.lineWidth=4;ctx.stroke();
        ctx.setLineDash([6,9]);ctx.lineDashOffset=-time/60;ctx.lineWidth=2.5;
        ctx.strokeStyle=u.kind==='retreat'?'#c4bbb2':u.kind==='supply'?'#fdce62':'#fff1c1';ctx.stroke();ctx.restore()
      }
      ctx.translate(x,y);
      const scale=clamp(z/66,battle?.42:.58,1.15);
      ctx.scale(scale,scale);
      if(battle)impact(color,s.factions[u.enemy]?.color||'#963528',time);
      else{
        const clock=time/95+u.id;
        if(path.points.at(-1).x<path.points[0].x)ctx.scale(-1,1);
        oval(0,9,19,6,'#09151882',null);
        if(u.kind==='supply')cart(u,color,clock);
        else if(u.kind==='commission')horse(color,clock);
        else column(color,clock,false)
      }
      ctx.restore();
      unitHits.unshift({x,y,id:u.id});
    }
  }
  function paint(time,force=false){
    let s=getState();if(!s||!cam.w)return;
    if(!force&&!dirty&&time-lastDraw<45)return;
    const sig=(s.voyages?.active?.id??-1)+'|'+s.cities.map(c=>c.owner).join(',')+'|'+s.factions.map(f=>[f.capital,f.camp,f.objective].join(',')).join('/')+'|'+s.forces.filter(fighting).map(u=>u.id).join(',')+'|'+Math.floor(s.day/(['terrain','powers'].includes(layer)?12:2));
    if(dirty||signature!==sig){
      signature=sig;dirty=false;layout(s);background();routes(s);
      tradeLines(bg,s,proj,routeId>=0?routeId:s.voyages?.active?.id,clamp(cam.zoom/36,.75,1),false,road,at);
      cities(s)
    }else if(!s.forces.length&&!unitHits.length&&!force)return;
    lastDraw=time;
    ctx.clearRect(0,0,cam.w,cam.h);units(s,time)
  }
  function pick(p){
    const u=unitHits.find(a=>dist(a,p)<22);
    if(u)return act('force',u.id);
    const inside=b=>b&&Math.abs(p.x-b.x)<=b.w&&Math.abs(p.y-b.y)<=b.h;
    let match=hits.find(h=>inside(h.box)) || hits.filter(h=>inside(h.body)||dist(p,h)<15)
      .sort((a,b)=>dist(a,p)-dist(b,p))[0];
    if(!match&&layer==='powers'){
      const c=districtAt(getState(),cam.lon+(p.x-cam.w/2)/cam.zoom,cam.lat+(cy-p.y)/(cam.zoom*1.2));
      if(c)match={c}
    }
    if(match){
      if(match.mission!=null)return act('voyage',match.mission);
      focusSite=null;routeId=-1;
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
  for(const im of [land,plains,sprite,relief,sutlej,tarim])im.onload=()=>{dirty=true;paint(performance.now(),true)};
  addEventListener('resize',()=>{resize();paint(performance.now(),true)});
  function overview(canvas){
    const s=getState();world(canvas,s,cam,true);
    canvas.onclick=e=>{
      const b=canvas.getBoundingClientRect(),x=(e.clientX-b.x)/b.width,y=(e.clientY-b.y)/b.height;
      const distance=p=>Math.hypot((x-p.x)*b.width,(y-p.y)*b.height);
      const nearest=[...s.cities].sort((a,b)=>distance(a)-distance(b))[0];
      const near=distance(nearest)<23;
      const stops=HanVoyages.corridors(s).flatMap(({m,stops})=>stops.filter(p=>p.id==null)
        .map(p=>({p,m,d:distance(p),key:m.sites.includes(p)})));
      const hit=stops.sort((a,b)=>a.d-b.d||b.key-a.key||b.m.id-a.m.id)[0];
      if(hit&&hit.d<(hit.key?17:9)&&hit.d<distance(nearest))return act('voyage',hit.m.id);
      centre(near?nearest:{lon:76+x*70,lat:55-y*41},near?z0:Math.max(42,z0*.6));act('close')
    }
  }
  return {start,paint,overview,centre,track,zoom,showRoute,get layer(){return layer},set layer(v){layer=v;dirty=true;paint(performance.now(),true)},refresh(){dirty=true;paint(performance.now(),true)}};
};
})();
