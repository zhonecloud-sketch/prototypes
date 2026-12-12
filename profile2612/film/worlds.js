import {
  T, TAU, V, scene, group, mesh, disc, box, bead, path, torus, glow, paint,
  lit, rand, amber, accent, dark, brass, silver, aim
} from './models/set.js';
import { portrait } from './models/optics.js';
import { bench } from './models/workshop.js';
import { LANDMASK } from './landmask.js';
import { ramp } from './edit.js';

export async function likeness() {
  const root=group(scene);
  const signal=glow(root,0xffc174,0,.03,1.11,1.8,1.8);
  const heart=bead(root,lit(0xfff7ca),0,0,1.11,.043);
  const chip=group(root,0,-.64,.36);
  for(let i=-6;i<=6;i++){
    const x=i*.171;
    box(chip,dark,x,0,0,.145,.195,1.24);
    path(chip,i===0?accent:brass,[[x,.117,.68],[x,.117,.1],[x+.23,.117,-.07],[x+.23,.117,-.63]],.012);
    for(let j=0;j<4;j++) box(chip,silver,x,.128,.18+j*.13,.054,.038,.043);
  }
  let cloud;
  const state={value:0}, print={value:0};
  try {
    const photo=await portrait('C');
    cloud=photo.cloud;
    root.add(photo.root);
    const geo=cloud.geometry, count=geo.attributes.position.count;
    const seed=new Float32Array(count*3);
    for(let i=0;i<count;i++) {
      seed[i*3]=rand();
      seed[i*3+1]=rand();
      seed[i*3+2]=rand();
    }
    geo.setAttribute('seed',new T.BufferAttribute(seed,3));
    cloud.material.onBeforeCompile=shader=>{
      shader.uniforms.form=state;
      shader.uniforms.fingerprint=print;
      shader.vertexShader='attribute vec3 seed; uniform float form, fingerprint;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          float r=.16+floor(seed.y*22.)*.101;
          float a=seed.x*6.283185;
          vec3 ridge=vec3(r*.83*cos(a),r*sin(a)-.55+.25*sin(2.*a),seed.z*.3);
          float phase=smoothstep(.0,.66,form-seed.z*.34);
          vec3 origin=vec3(0.,-1.4,0.);
          vec3 transformed=mix(origin,mix(position,ridge,fingerprint),phase);
          transformed+=sin(phase*3.14159)*(seed-.5)*vec3(5.,4.,3.);`);
    };
  } catch { /* The signal and the name are independent of the photograph. */ }
  return {root,pose(t,fold,yaw) {
    const u=t>60?t-72:t;
    state.value=u<0?1-ramp(-1.52,-.18,u):ramp(.1,2.19,u);
    print.value=u<0?1-ramp(-3.86,-2.97,u):0;
    if(cloud) cloud.visible=state.value>.01;
    const intensity=1-state.value;
    const scale=.77+intensity*1.43;
    signal.scale.setScalar(scale);
    signal.position.set(state.value*.48,state.value*.92,1.09);
    signal.material.opacity=.15+intensity*.81;
    heart.position.copy(signal.position);
    heart.visible=state.value<.99;
    root.rotation.y=yaw+.12*Math.sin(u*1.21);
    root.rotation.x=fold*.41;
    chip.position.y=-.61-state.value*.56;
    chip.rotation.y=u*.32;
    chip.scale.setScalar(1-.59*state.value+fold*.66);
    aim(.68*Math.sin(u),.92+intensity*.6,12.8-4.5*intensity,0,0,0,30);
  }};
}

const dummy=new T.Object3D();
function instances(parent,shape,material,n) {
  const items=new T.InstancedMesh(shape,material,n);
  items.frustumCulled=false;
  items.instanceMatrix.setUsage(T.DynamicDrawUsage);
  parent.add(items);
  return items;
}
function place(set,i,x,y,z,r,s=1) {
  dummy.position.set(x,y,z);
  dummy.rotation.set(r,0,0);
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  set.setMatrixAt(i,dummy.matrix);
}
export function tests() {
  const root=group(scene);
  const units=instances(root,new T.BoxGeometry(.221,.168,.094),paint(0x234050,.6),85);
  const lamps=instances(root,new T.BoxGeometry(.162,.074,.022),lit(0xffffff),85);
  const off=new T.Color(0x6f6881),active=new T.Color(0xffbf69),ready=new T.Color(0x80ffed);
  const traces=group(root);
  for(let i=-2;i<=2;i++)
    path(traces,brass,[[i*.32,-2.1,0],[i*.47,-1.71,0],[i*.47,1.76,0],[i*.32,2.1,0]],.016);
  return {root,pose(t,fold,yaw){
    const u=t-37;
    const arranged=Math.max(ramp(1.16,4.4,u),fold);
    traces.scale.y=.02+.98*arranged;
    for(let k=0;k<85;k++){
      const i=k%5,j=Math.floor(k/5);
      const f=Math.max(ramp(1.15+j*.064,3.66+j*.045,u),fold);
      const angle=k*.38-u*.69;
      const x=T.MathUtils.lerp(1.49*Math.cos(angle),(i-2)*.47,f);
      const y=T.MathUtils.lerp((42-k)*.044,(8-j)*.228,f);
      const z=T.MathUtils.lerp(1.47*Math.sin(angle),.04,f);
      const tilt=(1-f)*.63;
      place(units,k,x,y,z,tilt);
      place(lamps,k,x,y-.06*Math.sin(tilt),z+.063,tilt);
      const done=u>2.07+j*.159+i*.133;
      lamps.setColorAt(k,done?ready:Math.abs(k-u*7)<1.16?active:off);
    }
    units.instanceMatrix.needsUpdate=true; lamps.instanceMatrix.needsUpdate=true;
    lamps.instanceColor.needsUpdate=true;
    root.rotation.y=yaw+(1-fold)*(.66-.095*u);
    root.rotation.z=(1-arranged)*-.25;
    aim(0,2.55-1.92*arranged,11,0,-.15,0,31);
  }};
}

export function quality() {
  const root=group(scene);
  const sparks=instances(root,new T.IcosahedronGeometry(.077,1),lit(0xff8657),144);
  const shells=instances(root,new T.TorusGeometry(.146,.013,6,24),brass,144);
  const points=Array.from({length:144},()=>V((rand()-.5)*3.9,(rand()-.5)*4.3,(rand()-.5)*3));
  const ring=torus(root,silver,0,0,0,1.67,.023);
  return {root,pose(t,fold,yaw) {
    const weekly=t>=49, u=t-(weekly?49:44);
    const n=weekly?12:144, keep=weekly?4:5;
    sparks.count=shells.count=n;
    const f=Math.max(ramp(.64,3.56,u),fold);
    ring.material=weekly?accent:amber;
    ring.rotation.x=.61*(1-f);
    ring.scale.setScalar(.72+.26*f);
    for(let k=0;k<n;k++) {
      const a=TAU*k/keep+.5*Math.PI;
      const start=weekly?V((k%4-1.5)*.79,(1-Math.floor(k/4))*.94,0):points[k];
      const p=start.clone().lerp(V(1.29*Math.cos(a),1.29*Math.sin(a),.11),f);
      const s=k<keep?.87+.93*f:1-ramp((k-keep)/n*.72,.27+(k-keep)/n*.72,f);
      place(sparks,k,p.x,p.y,p.z,0,s);
      place(shells,k,p.x,p.y,p.z,0,s);
    }
    sparks.instanceMatrix.needsUpdate=shells.instanceMatrix.needsUpdate=true;
    root.rotation.y=yaw+.81*(1-f);
    root.rotation.z=(weekly?-.14:.23)*(1-f);
    aim(0,1.4,11.91+1.34*(1-f),0,0,0,28);
  }};
}

export function workshop(batch) {
  const marker=scene.children.length;
  bench('C');
  const actors=scene.children.slice(marker);
  const root=group(scene);
  root.add(...actors);
  const mentor=root.getObjectByName('mentor'), learner=root.getObjectByName('engineer');
  const next=mentor.clone();
  next.scale.multiplyScalar(.86);
  root.add(next);
  const people=[mentor,learner,next].map(body=>{
    const head=body.getObjectByName('head'), arm=body.getObjectByName('reach');
    batch(head);batch(arm);batch(body,[head,arm]);
    return {body,head,arm};
  });
  batch(root,[mentor,learner,next]);
  const handover=glow(root,0xffcf79,0,1.58,.62,1.27,.84);
  return {root,pose(t,fold,yaw) {
    const u=t-54, pass=ramp(2.35,5.24,u), teach=ramp(6.11,8.52,u);
    const motion=Math.sin(u*2.7);
    people.forEach(({body,head,arm},i)=>{
      const ownership=i===0?1-pass:i===1?pass:teach;
      head.rotation.z=-.22+.137*ownership+.064*Math.sin(i+u*2);
      head.rotation.y=-.39+.29*Math.cos(i*2+u*1.46);
      arm.rotation.z=.086*motion*ownership+.19*(1-ownership);
      arm.rotation.y=.17*Math.sin(u*2.22+i)*ownership;
      body.rotation.y=i===0?-.15-pass*.37:i===1?.3+.63*teach:-.85;
    });
    mentor.position.set(-1.04-.39*pass-.38*fold,0,-.28-.74*pass);
    learner.position.x=1.04+fold*.39-.115*teach;
    next.visible=teach>0;
    next.position.set(-.83,.02,-3.1+3.86*teach);
    next.scale.setScalar(.89*teach);
    handover.position.x=-.28+.7*pass-.57*teach;
    handover.material.opacity=.46+.22*motion;
    root.rotation.y=yaw-.38+.089*u;
    const zoom=ramp(.02,2.7,u)-ramp(5.45,9.12,u);
    aim(1.48-2.1*pass,4.33-zoom,11.75-3.45*zoom,-.23*pass,1.27+.62*zoom,0,30);
  }};
}

function spherePoint(lat,lon,r=1.61) {
  const a=(lon-100.27)*Math.PI/180,b=lat*Math.PI/180;
  return V(r*Math.cos(b)*Math.sin(a),r*Math.sin(b),r*Math.cos(b)*Math.cos(a));
}
export function globe() {
  const root=group(scene);
  const bytes=atob(LANDMASK.data), xyz=[];
  for(let i=0;i<180;i++) for(let j=0;j<360;j++) {
    const k=i*360+j;
    if(bytes.charCodeAt(k>>3)&(1<<(k&7))) xyz.push(...spherePoint(89.5-i,j-179.5).toArray());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  root.add(new T.Points(geo,new T.PointsMaterial({size:.024,color:0x88cfda})));
  bead(root,paint(0x171e52,.24,.46),0,0,0,1.584,1.584,1.584,64);
  const p=spherePoint(5.42,100.27);
  glow(root,0xffc169,...p.toArray(),1.32,1.32);
  const links=[[52.15,9.95],[-41.29,174.78],[3.14,101.69],
    [35.68,139.69],[28.61,77.21],[-37.81,144.96],[37.57,126.98]];
  const dots=links.map(([lat,lon],i)=>{
    const q=spherePoint(lat,lon);
    const curve=new T.QuadraticBezierCurve3(p,p.clone().lerp(q,.5).normalize().multiplyScalar(2.87),q);
    const mat=i<3?amber:accent;
    const arc=mesh(root,new T.TubeGeometry(curve,46,.01,5),mat);
    arc.castShadow=false;
    if(i<3) bead(root,mat,...q.toArray(),.049);
    else torus(root,mat,...q.toArray(),.07,.017).lookAt(q.clone().multiplyScalar(2));
    return {curve,point:bead(root,lit(0xfffee4),0,0,0,.035)};
  });
  return {root,pose(t,fold,yaw) {
    root.rotation.y=yaw+.65*Math.cos((t-64)*1.33);
    root.rotation.x=.23+fold*.54;
    root.scale.setScalar(1-.75*ramp(67,68.1,t));
    dots.forEach(({point,curve},i)=>curve.getPoint(((t-64)*.68+i/7)%1,point.position));
    aim(0,1.54,10.21,0,0,0,29);
  }};
}
