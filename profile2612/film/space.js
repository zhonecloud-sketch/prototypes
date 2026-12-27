import {
  T, TAU, group, mesh, scene, view, gpu, dark, brass, silver, paint, glow,
  amber, box, torus, setup, aim
} from './models/set.js';
import { islands } from './models/islands.js';
import { camera } from './models/optics.js';
import { likeness, tests, quality, workshop, globe } from './worlds.js';
import { coupe } from './models/road.js';
import { mergeGeometries } from '../../lib/three/addons/utils/BufferGeometryUtils.js';
import { inspection } from './inspect.js';
import { chapter, ramp } from './edit.js';

// Batch the immobile parts of each moving assembly, retaining its local pivot.
function batch(root,keep=[]) {
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert(), bins=new Map();
  function walk(o) {
    if(keep.includes(o)) return;
    if(o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) &&
       !o.material.transparent && o.geometry.index && !o.children.length) {
      const list=bins.get(o.material)||[];
      list.push(o);
      bins.set(o.material,list);
    } else for(const child of o.children) walk(child);
  }
  walk(root);
  for(const [material,objects] of bins) {
    if(objects.length<2) continue;
    const geometries=objects.map(o=>{
      const m=inverse.clone().multiply(o.matrixWorld);
      const g=o.geometry.clone().applyMatrix4(m);
      if(m.determinant()<0) {
        const ix=g.index.array;
        for(let j=0;j<ix.length;j+=3) [ix[j],ix[j+1]]=[ix[j+1],ix[j]];
      }
      o.removeFromParent();
      o.geometry.dispose();
      return g;
    });
    mesh(root,mergeGeometries(geometries),material);
  }
}

// A common skyline keeps the visual horizon continuous through a change of scale.
function world() {
  const {sky,stage,town}=islands(1);
  batch(sky);
  batch(town);
  const platform=group(scene);
  const strata=[dark,brass,paint(0x664365,.32),paint(0x3b3662),amber];
  for(let i=0;i<5;i++){
    const r=1.48-i*.117;
    mesh(platform,new T.CylinderGeometry(r,r-.09,i===4?.031:.178,24),
      strata[i],0,-i*.18,0);
  }
  for(let i=0;i<33;i++){
    const phi=i/33*TAU, r=1.21;
    mesh(platform,new T.ConeGeometry(.22,.5+.44*Math.sin(i*5)**2,5),
      strata[3],Math.cos(phi)*r,-.475,Math.sin(phi)*r).rotation.x=Math.PI;
  }
  torus(platform,amber,0,-.19,0,1.489,.016).rotation.x=TAU/4;
  torus(platform,amber,0,-.57,0,1.83,.007).rotation.set(1.34,-.18,.27);
  batch(platform);
  return {stage,sky,town,platform};
}

function optics() {
  const {mount,top,sensor}=camera('C',false);
  const parts=[...top.children], layers=[];
  for(const part of parts) {
    const y=part.position.y;
    const i=y<-.8?0:y<-.39?1:y<-.11?2:y<.3?3:y<.72?4:y<.91?5:6;
    layers[i]??=group(top);
    layers[i].add(part);
  }
  layers.forEach(part=>batch(part));
  batch(sensor);
  const pulse=glow(mount,0xffcd71,0,0,0,1.41,.76,.96);
  return {root:mount,pose(t,fold,yaw) {
    const build=t>28;
    const u=build?t-29:t-5;
    const open=build?1-ramp(3.65,6.14,u):ramp(.12,1.94,u)*(1-ramp(4.32,5.95,u));
    const separate=.34+.64*open+.16*fold;
    mount.rotation.set(.09*Math.sin(u),yaw+.38+.47*Math.sin(u*.79)+(build?-.6:0),
      .17*Math.cos(u*.7)*(1-fold));
    mount.position.y=.46;
    top.position.y=-.49-.42*(1-open)+.5*fold;
    layers.forEach((layer,i)=>{
      layer.position.y=(i-3)*.38*(separate-1)+fold*(i-2)*.091;
      layer.rotation.y=u*(i%2?.53:-.49);
      layer.position.x=(i%2?1:-1)*(fold*.6+(build?.74*(1-ramp(.2+i*.47,1.7+i*.47,u)):0));
    });
    sensor.position.set(.35*fold,-1.99+.39*(1-open),fold*1.51);
    sensor.rotation.set(1.08*fold,-mount.rotation.y*fold,.16*fold);
    sensor.scale.setScalar(1+fold*.39);
    pulse.position.y=2.79-(u*1.41%1)*4.57;
    pulse.material.opacity=.32+.48*open;
    aim(2.6*Math.sin(.71*u),5.95+Math.cos(u*.88),11.83,0,.07,0,27.4);
  }};
}

function road() {
  const car=coupe();
  const tires=car.getObjectsByProperty('name','wheel');
  for(const o of tires) batch(o);
  batch(car,tires);
  car.scale.setScalar(.76);
  const bridge=group(scene);
  const paving=paint(0x58405a,.22,.44), stone=paint(0xc67672,.22,.57);
  box(bridge,paving,0,.17,0,28,.26,2.72,.035);
  box(bridge,amber,0,.156,1.37,28,.024,.035);
  for(let i=-7;i<=7;i++) {
    const x=i*1.94;
    torus(bridge,stone,x,-.87,1,.957,.103,Math.PI);
    box(bridge,dark,x+.96,-1.29,1,.251,2.68,.269);
    box(bridge,silver,x,.31,-1.08,1.26,.013,.079);
    box(bridge,brass,x,.31,1.184,1.1,.013,.04);
    box(bridge,dark,x,.69,-1.32,.048,.74,.048);
    box(bridge,amber,x,.997,-1.32,.076,.166,.075);
  }
  batch(bridge);
  const root=group(scene);
  root.add(bridge,car);
  const scan=inspection();
  return {root,pose(t,fold,yaw) {
    const u=t-11;
    const distance=2.74*u+1.82*Math.sin(u*.88);
    aim(3.8+Math.sin(u*.52)*1.42+yaw*3,3.01+.54*Math.cos(.41*u),
      9.77,0,.78,0,30.7);
    bridge.position.x=-(distance%1.94);
    car.position.y=.341+.009*Math.sin(distance*8);
    const x=.12*Math.sin(u*1.51);
    return ()=>scan(t,dx=>{
      car.position.x=x+dx;
      for(const wheel of tires) wheel.rotation.z=-(distance+dx)/.296;
    },fold);
  }};
}

export async function universe(host,redraw) {
  host.replaceChildren(gpu.domElement);
  setup('C',false);
  const {stage,sky,town,platform}=world();
  const intro=await likeness();
  const lens=optics(), car=road(), people=workshop(batch), worldMap=globe();
  const sets=[intro,lens,car,car,lens,tests(),quality(),people,worldMap];
  const all=new Set(sets);
  // Cross the edge of a world, then arrive on the next one from the right.
  const cuts=[5,11,29,37,44,54,64,67.61];
  const crossing=document.createElement('div');
  crossing.id='crossing';
  crossing.innerHTML='<svg viewBox="0 0 400 420"><g fill="none" stroke="#ffdb9d" stroke-width="1"><ellipse rx="201" ry="65"/><ellipse rx="222" ry="81"/><ellipse rx="249" ry="105"/></g><path fill="#ffefcc" d="M0 -22Q1 -2 22 0Q2 1 0 22Q-2 1 -22 0Q-1 -2 0 -22Z"/></svg>';
  host.after(crossing);
  const portal=glow(scene,0xffb452,0,0,0,2.51,2.51);
  let density=Math.min(1.68,devicePixelRatio), width=0,height=0;
  function size() {
    width=host.clientWidth;
    height=host.clientHeight;
    gpu.setSize(Math.round(width*density),Math.round(height*density),false);
    view.aspect=width/height;
  }
  size();
  new ResizeObserver(()=>{size();redraw()}).observe(host);
  return {
    draw(t,fold,yaw) {
      const i=chapter(t), set=t>=67.61?intro:sets[i];
      for(const item of all) item.root.visible=item===set;
      town.visible=set===intro;
      town.rotation.y=t*TAU/12;
      town.position.y=-1.31-.71*fold;
      town.scale.set(1.49,1.01,1.49);
      platform.visible=set!==car&&set!==intro&&set!==worldMap;
      platform.position.set(0,(set===people?-.09:set===lens?-1.917:-2.21)-fold*.78,0);
      platform.rotation.y=.2*t+yaw;
      platform.scale.setScalar(set===people?1.42:1);
      const render=set.pose(t,fold,yaw);
      const cut=cuts.find(b=>Math.abs(t-b)<.68);
      const flight=cut?1-ramp(0,.68,Math.abs(t-cut)):0;
      const beforeCut=t<cut, hand=beforeCut?-1:1;
      const style=cuts.indexOf(cut)%4;
      const cover=cut?1-ramp(.018,.31,Math.abs(t-cut)):0;
      host.style.opacity=1-cover;
      crossing.hidden=!cut;
      if(cut) {
        const u=t-cut, dir=style%2===0?1:-1;
        crossing.style.opacity=flight*(1-fold);
        crossing.style.transform=`translate(-50%,-50%) translate(${dir*u*90}%,${-u*58}%) rotate(${dir*22+u*38}deg) scale(${.74+flight*.48})`;
      }
      const spin=Math.sin(t*TAU/72);
      stage.rotation.y=Math.atan2(view.position.x,view.position.z)+.084*spin;
      sky.position.y=1.45-6.11*view.position.y/view.position.length()+.134*Math.sin(t*TAU/18)+(set===people?1.65:0);
      sky.position.x=-.46*spin;
      sky.position.z=-3.73;
      sky.rotation.z=.026*Math.sin(t*TAU/24);
      view.fov+=fold*5.6+flight*2.8;
      view.position.x+=1.48*fold;
      view.position.y+=fold*1.54;
      view.position.z+=fold*.75;
      view.rotateY(.12*fold);
      view.updateProjectionMatrix();
      portal.position.set(0,0,3.22);
      portal.material.opacity=.53*flight;
      portal.scale.setScalar(2+flight*13);
      const root=set.root;
      const before=root.position.clone(), scale=root.scale.clone();
      if(style===0) {
        root.scale.multiplyScalar(1+flight*(beforeCut?1.6:-.86));
        root.position.y-=flight*.67;
      } else if(style===1) {
        root.position.y+=hand*flight*2.15;
        root.position.z+=flight*1.5;
      } else if(style===2) {
        root.position.x+=hand*flight*2.33;
        root.scale.multiplyScalar(1-.28*flight);
      } else if(style===3) {
        root.scale.multiplyScalar(1-.87*flight);
      }
      if(cut) {
        platform.position.y-=flight*1.2;
        town.position.y-=flight;
      }
      if(render) render();
      else gpu.render(scene,view);
      root.position.copy(before);
      root.scale.copy(scale);
    },
    reduce() {
      if(density>1) {density=1;gpu.shadowMap.enabled=false;size()}
    }
  };
}
