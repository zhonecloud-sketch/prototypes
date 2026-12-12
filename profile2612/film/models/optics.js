import {
  T, TAU, scene, group, box, disc, bead, mesh, put, path, ring, torus, texture,
  dark, brass, silver, ivory, paint, lit, glow, light, rand, aim, accent, amber
} from './set.js';

const graphite=paint(0x363e45,.86,.31);
const red=paint(0xff3d0d,.45,.25);
const ink=paint(0x090f18,.42,.24);

export function scale(p,r,y,count,m,w) {
  for (let i=0;i<count;i++) {
    const t=i/count*TAU, l=i%5?w:w*2;
    box(p,i%20===0?red:m,Math.sin(t)*(r-l/2),y,Math.cos(t)*(r-l/2),
      i%5?.009:.018,.008,l).rotation.y=t;
  }
}

function ridges(p,r,y,h,n,m) {
  for (let i=0;i<n;i++) {
    const t=i/n*TAU;
    box(p,m,Math.sin(t)*r,y,Math.cos(t)*r,r*2.85/n,h,.025).rotation.y=t;
  }
}

export function aperture(p,kind) {
  const face=kind==='B'?ivory:dark;
  ring(p,graphite,-.18,2.36,1.75,.44,.04);
  ridges(p,2.355,-.21,.33,190,dark);
  ring(p,face,.042,2.31,1.86,.08);
  ring(p,brass,.03,2.38,2.34,.07);
  ring(p,dark,.045,2.035,1.72,.21);
  ring(p,silver,.16,2,1.968,.04);
  ring(p,red,.13,1.84,1.78,.076);
  scale(p,2.29,.086,160,graphite,.125);
  scale(p,1.95,.155,100,silver,.042);
  for (let i=0;i<8;i++) {
    const a=TAU*i/8;
    const v=group(p,Math.cos(a)*2.11,.085,Math.sin(a)*2.11);
    disc(v,dark,0,0,0,.045,.015);
    box(v,silver,0,.011,0,.07,.006,.009).rotation.y=a;
  }
}

// Glass elements with a thin-film coating viewed at grazing incidence.
function glass(p,y,r) {
  const m = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`
      varying vec3 vN, vP;
      void main() {
        vec4 pos=modelViewMatrix*vec4(position,1.);
        vN=normalMatrix*normal;
        vP=-pos.xyz;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      varying vec3 vN, vP;
      void main() {
        vec3 n=normalize(vN), eye=normalize(vP), q=reflect(-eye,n);
        float f=1.-max(0.,dot(n,eye));
        vec3 color=mix(vec3(.004,.018,.046),vec3(.024,.21,.30),f);
        color+=vec3(.045,.27,.29)*pow(f,3.);
        float b=.5+.5*cos(11.*q.y+3.*q.x);
        color+=pow(b,4.)*vec3(.017,.078,.1);
        color+=vec3(.35,.16,.56)*smoothstep(.69,1.,q.x)*b;
        color+=vec3(.56,.95,1.)*smoothstep(.84,.86,q.y)*(1.-smoothstep(.91,.93,q.y));
        color+=vec3(1.,.36,.14)*pow(max(0.,dot(q,normalize(vec3(-.54,.2,.75)))),36.);
        color+=vec3(.6,1.,1.)*pow(f,9.);
        gl_FragColor=vec4(color,.72+.25*f);
        #include <colorspace_fragment>
      }`
  });
  bead(p,m,0,y,0,r,.245*r,r,80);
  ring(p,silver,y,r+.019,r-.025,.055,.006);
}

export function board(p,kind) {
  const base=paint(kind==='B'?0x263741:0x08323a,.42,.52);
  const traces=paint(0x6d9585,.73,.52);
  box(p,base,0,0,0,2.58,.095,2.48,.036);
  box(p,brass,0,-.008,0,2.59,.012,2.49);
  for(let k=0;k<4;k++) {
    const edge=group(p);
    edge.rotation.y=k*TAU/4;
    for(let i=0;i<18;i++) {
      const x=(i-8.5)*.069;
      path(edge,traces,[[x,.054,.77],[x,.054,.89],[x*1.4,.054,1.04],[x*1.4,.054,1.165]],.006);
      box(edge,brass,x,.087,.795,.04,.02,.12);
      box(edge,brass,x*1.4,.057,1.166,.044,.018,.075);
      if(i%3===0) {
        box(edge,dark,x,.1,1,.15,.084,.078);
        box(edge,silver,x,.103,1,.085,.086,.085);
      }
    }
    disc(edge,silver,1.065,.063,1,.128,.032);
    disc(edge,ink,1.065,.082,1,.077,.015);
    box(edge,dark,-.92,.103,.55,.19,.11,.51);
    for(let i=0;i<8;i++) box(edge,silver,-.92,.106,.36+i*.054,.25,.052,.021);
  }
  box(p,graphite,0,.13,0,1.58,.17,1.55,.045);
  box(p,brass,0,.21,0,1.395,.025,1.29);
  box(p,ink,0,.23,0,1.35,.052,1.23);
  const film=texture(512,512,c=>{
    const g=c.createLinearGradient(0,0,480,360);
    ['#021421','#166088','#56f6ef','#367cb3','#854d98','#262d54','#0a354c']
      .forEach((v,i)=>g.addColorStop(i/6,v));
    c.fillStyle=g;
    c.fillRect(0,0,512,512);
    c.fillStyle='#05101e66';
    for(let i=0;i<512;i+=6) {
      c.fillRect(i,0,1,512);
      c.fillRect(0,i,512,1);
    }
  });
  const chip=mesh(p,new T.PlaneGeometry(1.25,1.125),new T.MeshBasicMaterial({map:film}),0,.26,0);
  chip.rotation.x=-Math.PI/2;
  for (let i=0;i<16;i++) box(p,brass,(i-7.5)*.065,-.13,1,.038,.18,.15);
  box(p,ivory,0,-.206,1,1.21,.22,.36,.03);
}

export function camera(kind, opening) {
  const b=kind==='B', c=kind==='C';
  const mount=group(scene,0,opening?.79:0,0);
  mount.rotation.z=opening?.39:b?-.06:c?.18:-.36;
  mount.rotation.y=b?-.4:.52;
  const sensor=group(mount,0,opening?-1.45:-2.08,opening?1:0);
  sensor.rotation.x=opening?.7:0;
  board(sensor,kind);
  const top=group(mount,0,opening?.8:c?-.35:0,0);
  if(c) top.scale.setScalar(.91);
  ring(top,dark,-1.045,1.18,.73,.32,.045);
  ring(top,brass,-1.2,1.15,1.025,.07);
  ring(top,silver,-.887,1.14,.8,.055);
  scale(top,1.105,-.851,80,dark,.068);
  ridges(top,1.18,-1.033,.126,128,graphite);
  glass(top,-.63,.785);
  ring(top,brass,-.24,.91,.783,.09);
  ring(top,dark,-.21,.814,.7,.11);
  glass(top,.077,.864);
  ring(top,silver,.478,.94,.79,.106);
  ring(top,dark,.495,.855,.68,.14);
  glass(top,.797,.867);
  ring(top,b?ivory:graphite,1.49,1.186,.88,.91,.06);
  ring(top,b?red:brass,1.165,1.207,1.146,.068);
  for(let j=0;j<4;j++) ring(top,dark,1.305+j*.046,1.193,1.18,.022,.004);
  ridges(top,1.18,1.68,.365,160,b?silver:dark);
  ring(top,silver,1.929,1.174,.86,.093);
  ring(top,ink,1.981,1.105,.795,.104);
  ring(top,b?red:brass,2.027,1.118,1.09,.037,.004);
  scale(top,1.068,2.039,100,ivory,.068);
  glass(top,1.993,.797);
  for(let j=0;j<3;j++) ring(top,graphite,1.04-j*.045,1.097,.84,.038,.006);
  if(!opening) {
    const laser=b?lit(0xff4311):accent;
    for(let i=0;i<7;i++) {
      const a=i/7*TAU;
      path(mount,laser,[[Math.cos(a)*.42,2,Math.sin(a)*.42],
        [Math.cos(a)*.36,.6,Math.sin(a)*.36],[0,-1.8,0]],.004);
    }
    path(mount,laser,[[0,3.7,0],[0,-1.8,0]],.014);
    glow(mount,0x22eaff,0,-1.77,0,1.86);
    light(mount,0x23cfff,1.73,0,-1.45,0);
    glow(top,0x91edff,0,2.21,0,1,.25,.95);
  }
  if(b) {
    const frame=group(scene,0,0,-2.1);
    frame.rotation.x=1.15;
    frame.rotation.z=-.24;
    frame.scale.setScalar(1.14);
    aperture(frame,kind);
  }
  if(c) {
    mount.scale.setScalar(.81);
    mount.position.y=opening?1:.6;
  }
  aim(0,6.2,12.3,0,0,0,opening?30:27);
  return {mount,sensor,top};
}

export function tracks(kind) {
  const p=group(scene,0,-1.84,.3);
  p.rotation.y=-.6;
  const boardMat=paint(0x0a2636,.37,.53);
  const layer=paint(0x0e3446,.23,.62);
  scene.fog=new T.FogExp2(0x051827,.031);
  const lines=paint(0x568599,.9,.32);
  const strip=kind==='C'?amber:accent;
  box(p,dark,0,-.12,0,24,.18,22);
  for(let j=-12;j<=12;j++) {
    const x=j*.55;
    for(let k=-7;k<=6;k++) {
      const h=rand()**2*.42;
      const z=k*.84;
      if(Math.abs(x)>.9 && k%4!==0) {
        box(p,boardMat,x,h/2,z,.46,h,.725);
        box(p,rand()>.93?brass:layer,x,h+.01,z,.43,.022,.69);
        for(let i=0;i<5;i++) box(p,lines,x+.22,h*.55,z+i*.1-.2,.07,h,.039);
      }
    }
    path(p,Math.abs(j)===2?strip:lines,[[x+.261,.024,-8],[x+.261,.024,7]],.012);
  }
  for(let j=-5;j<=5;j++) {
    const x=j*.134;
    const z=1.02+j*.09;
    const col=j===0?strip:j===-2?amber:brass;
    path(p,col,[[x,.09,6],[x,.09,z+1],[x+.63,.09,z+.37],
      [x+.63,.09,z-2.4],[x-.1,.09,z-3.1],[x-.1,.09,-8]],j===0?.022:.009);
  }
  light(p,0x00fcff,2,.63,.35,.22);
  glow(p,0x15deff,.63,.16,.2,2.8,.84);
  bead(p,lit(0xfaffff),.63,.15,.2,.058);
}

export async function portrait(kind) {
  const photo=new Image();
  photo.src=new URL('../../assets/cbc.jpg',import.meta.url);
  await photo.decode();
  const root=group(scene,0,kind==='A'?-.08:.1,0);
  if(kind==='B') {
    const housing=group(root);
    housing.rotation.x=1.32;
    housing.rotation.z=-.13;
    aperture(housing,kind);
    const mat=texture(1024,1024,c=>{
      c.filter='grayscale(1) contrast(1.12)';
      c.drawImage(photo,37,155,690,690,0,0,1024,1024);
    });
    const face=mesh(housing,new T.CircleGeometry(1.745,128),
      new T.MeshBasicMaterial({map:mat,toneMapped:false}),0,.085,0);
    face.rotation.x=-Math.PI/2;
    ring(housing,silver,-.36,2.67,2.52,.25);
    ring(housing,red,-.32,2.52,2.46,.08);
    aim(0,0,12.82);
    return;
  }
  // Assemble the likeness from samples of the supplied portrait.
  const plane=document.createElement('canvas');
  plane.width=765; plane.height=1020;
  const ctx=plane.getContext('2d');
  ctx.drawImage(photo,0,0);
  const data=ctx.getImageData(0,0,765,1020).data;
  const contour=new Path2D('M 39 811 L 119 668 Q 131 645 180 618 Q 151 589 166 487 Q 123 349 237 288 Q 321 230 442 249 Q 528 250 560 435 L 564 472 L 616 492 L 606 554 L 571 560 L 566 672 L 623 673 L 711 700 L 765 760 L 760 971 L 30 971 Z');
  const xyz=[], rgb=[];
  const cold=kind==='A';
  const step=cold?2.05:1.8;
  for (let y=227;y<947;y+=step) for(let x=33;x<756;x+=step) {
    if(!ctx.isPointInPath(contour,x,y)) continue;
    const t=4*(Math.floor(x)+765*Math.floor(y));
    const l=(data[t]*.36+data[t+1]*.55+data[t+2]*.09)/255;
    const edge=Math.max(0,(281-x)/153,(y-723)/197,(303-y)/118);
    const f=Math.max(0,Math.min(1,edge*rand()))**2;
    if(f>.12 && rand()<.34) continue;
    const glow=Math.max(0,.74-l)*f;
    const val=l**1.95;
    const rim=Math.pow(Math.max(0,(x-420)/226),3);
    xyz.push((x-390)/139-f*rand()*2.1,(542-y)/139+f*(rand()-.5)*4,
      .11*val+f*2.6+rand()*.018);
    if(cold) rgb.push(val*(.58+rim)+glow*.22,val*.96+glow*.84,val*1.13+glow*1.5);
    else rgb.push(val*1.33+glow*1.3,val*.77+glow*.64,.064+val*.55+glow*.29);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const cloud=new T.Points(geo,new T.PointsMaterial({
    vertexColors:true,size:cold?.066:.054,toneMapped:false
  }));
  put(root,cloud,0,cold?.23:.31,0);
  if (!cold) {
    root.scale.setScalar(.706);
    root.position.set(-.09,.75,0);
  }
  aim(0,.65,12.8);
  if(cold) tracks(kind);
  return {root,cloud};
}
