import {
  T, TAU, V, scene, group, box, mesh, torus, path, bead, disc, paint, lit,
  brass, silver, dark, glow, light, aim, rand, accent, amber, view, gpu
} from './set.js';

export function coupe() {
  const car=group(scene);
  const enamel=paint(0xff9817,.48,.205);
  const rubber=paint(0x10111a,.1,.64);
  const glass=paint(0x173044,.72,.1);
  const white=lit('#f5ffff');
  const trim=paint(0x272834,.57,.36);
  const lamp=lit('#ff3822');

  // Longitudinal stations along the fastback. X, waist, roof, half width,
  // roof width and the upper sill of the side glass.
  const stations=[
    [-2.03,.59,.685,.75,.56,.63],[-1.96,.70,.756,.858,.61,.727],
    [-1.68,.756,.823,.927,.65,.77],[-1.34,.78,.938,.939,.655,.805],
    [-.93,.807,1.133,.9,.641,.835],[-.59,.825,1.235,.869,.628,.847],
    [-.31,.828,1.267,.86,.622,.85],[.13,.804,1.25,.87,.621,.83],
    [.29,.79,1.213,.88,.62,.816],[.55,.77,1.056,.897,.636,.805],
    [.89,.763,.829,.926,.68,.786],[1.14,.771,.80,.946,.68,.765],
    [1.44,.74,.739,.95,.676,.742],[1.77,.652,.674,.923,.665,.661],
    [1.96,.58,.60,.883,.66,.59],[2.04,.51,.54,.802,.61,.53]
  ];
  const stations3=stations.map(([x,y,h,w,t,s])=>[
    [x,.168,w*.877],[x,.214,w*.973],[x,.323,w*.979],[x,y-.12,w*1.012],
    [x,y-.038,w*1.007],[x,y,w*.983],[x,s,w*.916],
    [x,h*.27+s*.73,(t*.34+w*.61)],[x,h-.033,t+.059],[x,h-.008,t],
    [x,h+.008,t*.82],[x,h+.027,0]
  ]);
  for (const side of [-1,1]) {
    const p=group(car);
    p.scale.z=side;
    const positions=stations3.flat(2);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    const indices=[];
    for(let j=0;j<stations.length-1;j++) for (let k=0;k<11;k++) {
      const a=12*j+k;
      const i=indices.length;
      indices.push(a,a+12,a+1,a+12,a+13,a+1);
      const isWindow=k>=6&&k<=7&&j>=3&&j<10;
      const windscreen=k>=9&&((j>=8&&j<10)||(j>=2&&j<5));
      const materialIndex=isWindow||windscreen?1:k===0?2:0;
      const last=g.groups.at(-1);
      if(last?.materialIndex===materialIndex) last.count+=6;
      else g.addGroup(i,6,materialIndex);
    }
    g.setIndex(indices);
    g.computeVertexNormals();
    mesh(p,g,[enamel,glass,trim]);
    const edge=(a,b,k)=>stations3.slice(a,b).map(r=>r[k]);
    path(p,dark,edge(3,11,6),.016,true);
    path(p,enamel,edge(3,11,8),.021,true);
    path(p,trim,[stations3[5][6],stations3[6][8]],.036);
    path(p,enamel,[stations3[10][6],stations3[8][8]],.025);
    path(p,trim,[[-.59,.837,.812],[-.78,.605,.917],[-.704,.24,.876],
      [.643,.24,.877],[.795,.61,.918],[.88,.78,.878]],.007);
    path(p,trim,[[-1.03,.259,.91],[-.6,.204,.925],[1.12,.204,.924]],.042);
    box(p,dark,-.48,.708,.886,.21,.027,.036,.012);
    bead(p,enamel,.687,.855,.922,.117,.046,.098);
    box(p,trim,.696,.818,.879,.054,.044,.156);
    for(const x of [-1.314,1.333]) {
      const tire=group(p,x,.391,.923);
      torus(tire,rubber,0,0,-.03,.326,.094);
      torus(tire,trim,0,0,.062,.305,.024);
      torus(tire,silver,0,0,.082,.274,.012);
      torus(tire,dark,0,0,.012,.195,.062);
      tire.name='wheel';
      if(side===1) torus(p,enamel,x,.391,.978,.425,.022,Math.PI);
      disc(tire,trim,0,0,.099,.096,.07).rotation.x=Math.PI/2;
      disc(tire,brass,0,0,.146,.044,.02).rotation.x=Math.PI/2;
      for(let j=0;j<10;j++) {
        const s=group(tire);
        s.rotation.z=j/10*TAU;
        box(s,silver,.154,.029,.127,.225,.027,.016).rotation.z=.39;
        box(s,trim,.146,.032,.11,.174,.032,.013).rotation.z=.16;
      }
    }
    path(p,dark,[[1.82,.639,.871],[1.992,.58,.753],[2.025,.551,.431]],.051);
    path(p,white,[[1.827,.656,.906],[2.004,.596,.773],[2.058,.563,.429]],.021);
    path(p,white,[[1.966,.549,.851],[2.041,.51,.763],[2.067,.491,.521]],.009);
    glow(p,0xbdefff,2.066,.557,.639,.96,.23,.6);
    path(p,lamp,[[-1.846,.697,.872],[-2.055,.65,.73],[-2.074,.645,.133]],.031);
    box(p,dark,1.984,.309,.648,.1,.185,.286,.046);
    path(p,enamel,[[1.773,.187,.901],[2.079,.157,.74],[2.11,.17,0]],.024);
  }
  box(car,enamel,1.93,.356,0,.236,.349,1.633,.095);
  box(car,enamel,-1.938,.416,0,.2,.505,1.57,.094);
  box(car,dark,2.06,.297,0,.033,.206,.848,.016);
  for(let i=0;i<4;i++) box(car,trim,2.087,.226+i*.043,0,.041,.01,.833);
  box(car,dark,2.01,.148,0,.214,.047,1.598,.02);
  box(car,brass,2.056,.46,0,.012,.04,.109);
  box(car,dark,0,.175,0,3.93,.165,1.62);
  return car;
}

function colonnade(kind) {
  const b=kind==='B';
  const concrete=paint(b?0xeeeae2:0x203845,.29,.46);
  const road=paint(b?0xa7adb3:0x14202c,.18,.415);
  const lamps=b?lit(0xfc4920):accent;
  const frame=group(scene);
  box(frame,road,0,-.155,0,52,.265,14);
  for(const z of [-2.9,1.78]){
    box(frame,silver,0,0,z,56,.021,.077);
    for(let i=-10;i<8;i++) box(frame,ivoryLine,i*3,0,z+.27,1.77,.012,.052);
  }
  for (let i=-16;i<=7;i++) {
    const x=i*1.69;
    if(b) {
      const portal=group(frame,x*1.45,1.36,0);
      portal.rotation.y=Math.PI/2;
      portal.rotation.z=-.76;
      torus(portal,i%4?concrete:brass,0,0,0,4.2,.217,2.48);
      torus(portal,i%4?silver:lamps,0,0,0,3.955,.034,2.48);
    } else {
      box(frame,concrete,x,2.3,-4.2,.39,7.2,.68,.028).rotation.z=-.36;
      box(frame,lamps,x+.282,2.4,-3.84,.042,7,.031).rotation.z=-.36;
      box(frame,dark,x,5.02,-1.3,.4,.39,6.26).rotation.y=.24;
      box(frame,lamps,x,4.72,-1.3,.068,.017,6).rotation.y=.24;
    }
    box(frame,concrete,x*1.5,2.1,-8.1,2.23,6+5*rand(),2);
    box(frame,dark,x,-.18,-3.27,1.689,1,.6);
    box(frame,i%5===0?amber:lamps,x,.308,-2.927,1.65,.032,.032);
  }
  box(frame,lamps,0,1.54,-5.2,55,.05,.08);
  box(frame,concrete,0,4.85,-7.35,56,.344,.58);
  light(frame,b?0xffb882:0x31d4ff,13,0,2.5,-2.2);
  light(frame,0xff9229,3,-2,.9,1.9);
  scene.fog=new T.FogExp2(b?0xe8e4df:0x0b3042,b?.026:.035);
}
const ivoryLine=lit('#d1dae0');

export function drive(kind) {
  const car=coupe();
  if(kind!=='C') colonnade(kind);
  const c=kind==='C', b=kind==='B';
  if(c) {
    car.scale.setScalar(.72);
    car.position.y=.34;
    box(scene,paint(0x463752),0,.17,0,19,.26,2.72,.035);
    box(scene,amber,0,.156,1.37,19,.024,.035);
    for(let i=-6;i<7;i++) {
      const x=i*1.94;
      torus(scene,paint(0xb66b68),x,-.87,1,.957,.103,Math.PI);
      box(scene,dark,x+.96,-1.29,1,.251,2.68,.269);
      box(scene,silver,x,.329,-1.08,1.26,.009,.069);
    }
  }
  aim(b?6.45:c?4.28:5.36,c?3.38:b?2.2:2.27,10.2,0,c?.81:.689,0,c?30:31);
  return (dt=0)=>{
    car.position.x=dt;
    gpu.render(scene,view);
  };
}
