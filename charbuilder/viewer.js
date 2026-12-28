import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);
const v3 = (...args) => new THREE.Vector3(...args);
const setPressed = (el,on) => el.setAttribute('aria-pressed',String(on));
export const directions = new Map([[0,'Front'],[90,'Right'],[180,'Back'],[-90,'Left'],[45,'Right ¾'],[-45,'Left ¾']]);
export const passes = value => value>=.95;
export const pct = value => !passes(value)&&value>=.9495?'<95%':(value*100).toFixed(1)+'%';
export const humanSize = n => n<1000000 ? Math.round(n/1000)+' KB' : (n/1000000).toFixed(1)+' MB';
const stage = $('stage'), box = $('viewport'), floor = $('floor');
const photo = $('photo-layer'), outline = $('outline'), controlsEl = $('overlay-controls');
const loader = new GLTFLoader();
let scene,camera,controls,renderer,asset,doc,raw,refs,mode='solid',viewIndex=0;
let parts=[],selected=-1,solo=-1,modified=false,bounds,centre,extent;
let frame=0,spinning=false,engaged=false,sizes,calibration,loadId=0,noticeTimer;
let lastTick=0;
const wire = new THREE.MeshBasicMaterial({color:0x5244be,wireframe:true,transparent:true,opacity:.50});
const edgeFill = new THREE.MeshBasicMaterial({color:0xdedbfa,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});

export function notify(message) {
  const el=$('notice');
  el.textContent=message;
  el.hidden=false;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{el.hidden=true;},3900);
}
export function range(input) {
  input.style.setProperty('--fill',100*(input.value-input.min)/(input.max-input.min)+'%');
  const output=$(input.id+'-value');
  if(output) output.value=input.value+'%';
}
export function metadata(buffer) {
  const d=new DataView(buffer);
  if(d.byteLength<32||d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==buffer.byteLength) throw Error('The model file is damaged.');
  const obj=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,d.getUint32(12,true))));
  if(!obj.asset?.extras?.parts||obj.buffers.length!==1||obj.buffers.some(x=>x.uri)||obj.images?.some(x=>x.uri)) throw Error('Expected a self-contained Charbuilder GLB.');
  return obj;
}

function lighting(){
  // A compact studio gives polished surfaces a broad soft reflection.
  const rig=new THREE.Scene();
  rig.background=new THREE.Color(0xa7abc8);
  const cards=[];
  function softbox(x,y,z,w,h,power,color) {
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color}));
    m.material.color.multiplyScalar(power);
    m.position.set(x,y,z);m.lookAt(0,0,0);rig.add(m);cards.push(m);
  }
  softbox(-3,4,2,4,3,5,0xfff6ef);
  softbox(3,2,3,2,4,3,0xe5ebff);
  softbox(2,3,-2,5,1,4,0xffffff);
  softbox(-1,-2.5,1,5,4,.3,0xdad7ed);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const env=pmrem.fromScene(rig,.065,.1,15,{size:128});
  scene.environment=env.texture;
  pmrem.dispose();
  cards.forEach(c=>{c.geometry.dispose();c.material.dispose()});
  const hemi=new THREE.HemisphereLight(0xfffdfa,0xafaed9,1.24);
  const key=new THREE.DirectionalLight(0xfff1dd,2.17);
  const rim=new THREE.DirectionalLight(0xfffbf3,2.18);
  const fill=new THREE.DirectionalLight(0xd9e6ff,.73);
  key.position.set(-4,6,5);rim.position.set(2,4,-3);fill.position.set(4,2,3);
  scene.add(hemi,key,fill,rim);
  return sample=>{
    scene.environmentIntensity=sample?.57:.16;
    key.intensity=sample?2.08:1.22;
    hemi.intensity=sample?1.28:2.12;
    rim.intensity=sample?2.08:1.02;
    fill.intensity=sample?.7:.54;
  };
}
let setLights;
function setup(){
  scene=new THREE.Scene();
  camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,90);
  camera.position.set(0,0,5);
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0xffffff,0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2.35));
  renderer.domElement.setAttribute('aria-hidden','true');
  box.prepend(renderer.domElement);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=.14;
  controls.rotateSpeed=.85;
  controls.zoomSpeed=.82;
  controls.autoRotateSpeed=1.65;
  controls.minZoom=.38;
  controls.maxZoom=12;
  controls.addEventListener('change',requestRender);
  controls.addEventListener('start',()=>{
    if(!engaged){stage.classList.add('engaged');engaged=true}
    spin(false);
  });
  setLights=lighting();
  new ResizeObserver(()=>{if(asset) reset(true)}).observe(box);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();notify('Reopening the 3D preview…')});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{requestRender()});
}
function requestRender(){
  if(!frame) frame=requestAnimationFrame(render);
}
function render(time){
  frame=0;
  if(!asset||!sizes)return;
  const dt=Math.min(.05,(time-lastTick)/1000||.016);
  lastTick=time;
  controls.update(dt);
  camera.updateMatrixWorld();
  if(mode==='wire'){
    renderer.autoClear=true;scene.overrideMaterial=edgeFill;renderer.render(scene,camera);
    renderer.autoClear=false;scene.overrideMaterial=wire;renderer.render(scene,camera);
    renderer.autoClear=true;scene.overrideMaterial=null;
  } else renderer.render(scene,camera);
  const {w,h}=sizes;
  const scale=h*camera.zoom/(camera.top-camera.bottom);
  if(mode==='overlay'){
    const {origin,span}=calibration;
    const screen=origin.clone().project(camera);
    const px=span*scale;
    photo.style.width=photo.style.height=px+'px';
    photo.style.left=((1+screen.x)*w-px)*.5+'px';
    photo.style.top=((1-screen.y)*h-px)*.5+'px';
  }else{
    const p=v3(centre.x,bounds.min.y,centre.z).project(camera);
    const width=Math.min(w*1.5,scale*Math.max(extent.y*.83,extent.x*1.24));
    floor.style.top=((1-p.y)*h*.5-scale*extent.y*.006)+'px';
    floor.style.left=(1+p.x)*w*.5+'px';
    floor.style.width=width+'px';
    floor.style.height=width*.188+'px';
    const elevation=camera.position.clone().sub(controls.target).normalize().y;
    floor.style.opacity=Math.max(0,Math.min(1,(.56-Math.abs(elevation-.08))/.36));
  }
  if(spinning)requestRender();
}
function viewPose(o){
  if(o.matrix){
    const right=v3(...o.matrix[0].slice(0,3));
    const down=v3(...o.matrix[1].slice(0,3));
    const scale=right.length();
    const origin=right.normalize().multiplyScalar((319.5-o.matrix[0][3])/scale)
      .addScaledVector(down.clone().normalize(),(319.5-o.matrix[1][3])/scale);
    return {origin,span:640/scale,up:down.normalize().negate(),direction:v3(...o.matrix[2].slice(0,3)).normalize()};
  }
  const a=o.angle*Math.PI/180;
  return {origin:v3(),span:1,up:v3(0,1,0),direction:v3(Math.sin(a),0,Math.cos(a))};
}
function focusPart(pose,ratio,width,height){
  const angle=info().views[viewIndex].angle;
  const match=info().parts[selected]?.views?.find(v=>v.angle===angle);
  if(!match||modified)return;
  const bounds=new THREE.Box2();
  for(const lines of [match.target,match.before,match.after]){
    for(const line of lines)for(let i=0;i<line.length;i+=2){
      bounds.expandByPoint({x:line[i],y:line[i+1]});
    }
  }
  if(bounds.isEmpty())return;
  const mid=bounds.getCenter(new THREE.Vector2()),size=bounds.getSize(new THREE.Vector2());
  const unit=pose.span/640;
  const right=v3().crossVectors(pose.up,pose.direction).normalize();
  controls.target.addScaledVector(right,(mid.x-319.5)*unit);
  controls.target.addScaledVector(pose.up,(319.5-mid.y)*unit);
  camera.zoom=THREE.MathUtils.clamp(.67*Math.min(width/(size.x+1),height/(size.y+1))/(unit*ratio),1,48);
}
function reset(preserve=false){
  if(!asset)return;
  const w=Math.max(1,box.clientWidth),h=Math.max(1,box.clientHeight);
  const compact=w<610||h<540;
  const overlay=mode==='overlay';
  const pose=overlay?viewPose(info().views[viewIndex]):null;
  calibration=pose;
  const top=compact?51:85;
  const bottom=overlay?controlsEl.offsetHeight+(compact?23:50):compact?61:108;
  const safeHeight=Math.max(overlay?48:h*.43,h-top-bottom);
  const safeWidth=Math.max(w*.6,w-(compact?80:128));
  const ratio=overlay?Math.min(safeHeight,safeWidth)/pose.span:
    Math.min(h*(compact?.70:.692)/extent.y,safeHeight*.97/extent.y,safeWidth/(Math.max(extent.x,extent.z)*1.08));
  const span=h/ratio;
  const position=controls.target.clone();
  const saved=camera.position.clone().sub(position);
  sizes={w,h};
  renderer.setSize(w,h,false);
  camera.left=-span*w/(2*h);camera.right=-camera.left;
  camera.top=span/2;camera.bottom=-camera.top;
  controls.enabled=true;controls.enableRotate=!overlay;
  controls.mouseButtons.LEFT=overlay?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE;
  controls.touches.ONE=overlay?THREE.TOUCH.PAN:THREE.TOUCH.ROTATE;
  controls.enableDamping=false;
  controls.update();
  const source=info().method==='source';
  const angle=source?.23:info().method==='portrait'?-.11:.18;
  const direction=overlay?pose.direction:v3(Math.sin(angle),source?.065:.09,Math.cos(angle)).normalize();
  camera.up.copy(overlay?pose.up:v3(0,1,0));
  controls.target.copy(overlay?pose.origin:centre);
  controls.maxZoom=overlay?64:12;
  if(overlay||!preserve)camera.zoom=1;
  if(overlay)focusPart(pose,ratio,safeWidth,safeHeight);
  const shift=overlay?(top-bottom)/2:compact?-2:-17;
  controls.target.addScaledVector(camera.up,shift/(overlay?ratio*camera.zoom:ratio));
  if(preserve&&!overlay)camera.position.copy(controls.target).add(saved);
  else{
    camera.position.copy(controls.target).addScaledVector(direction,5);
  }
  camera.updateProjectionMatrix();
  camera.lookAt(controls.target);
  controls.update();controls.enableDamping=true;
  requestRender();
}
function spin(enabled){
  spinning=enabled&&mode!=='overlay';
  if(controls)controls.autoRotate=spinning;
  setPressed($('spin'),spinning);
  requestRender();
}
function zoom(amount){
  if(!asset)return;
  camera.zoom=THREE.MathUtils.clamp(camera.zoom*amount,controls.minZoom,controls.maxZoom);
  camera.updateProjectionMatrix();requestRender();
}
function expanded(value){
  stage.classList.toggle('expanded',value);
  setPressed($('expand'),value);
  $('expand').innerHTML=icon(value?'shrink':'expand');
  $('expand').ariaLabel=$('expand').title=value?'Exit expanded preview':'Expand preview';
  if(!value) $('expand').focus({preventScroll:true});
}
export function changeMode(value){
  if(!asset)return;
  const previous=mode;
  mode=value;
  const overlay=mode==='overlay';
  stage.classList.toggle('overlay',overlay);
  photo.hidden=controlsEl.hidden=!overlay;
  document.querySelectorAll('[data-view]').forEach(b=>setPressed(b,b.dataset.view===mode));
  if(overlay){
    spin(false);drawOverlay();reset();
  }else if(previous==='overlay')reset();
  requestRender();
}
function drawOverlay(){
  if(!asset)return;
  const part=info().parts[selected];
  const angles=part?.views?.map(v=>v.angle);
  if(angles&&!angles.includes(info().views[viewIndex].angle)){
    viewIndex=info().views.findIndex(v=>v.angle===angles[0]);
  }
  const o=info().views[viewIndex],source=refs.find(x=>x.angle===o.angle);
  const img=$('overlay-image');
  if(source&&img.getAttribute('src')!==source.url)img.src=source.url;
  img.alt=(directions.get(o.angle)||'Reference')+' image';
  for(const [prop,val] of [['width',o.width],['height',o.height],['left',o.x],['top',o.y]]){
    img.style[prop]=(val/o.size*100)+'%';
  }
  img.style.opacity=$('blend').value/100;
  const tabs=$('overlay-angles');
  tabs.replaceChildren();
  tabs.hidden=(angles||info().views).length<2;
  for(const [i,angle] of info().views.entries()){
    if(angles&&!angles.includes(angle.angle))continue;
    const button=document.createElement('button');
    button.textContent=directions.get(angle.angle);
    const score=part?.views?.find(v=>v.angle===angle.angle);
    if(score&&!modified){
      button.title=button.ariaLabel=button.textContent+' · '+pct(score.fit);
      button.classList.toggle('miss',!passes(score.fit));
    }
    setPressed(button,i===viewIndex);
    button.onclick=()=>{viewIndex=i;drawOverlay();reset()};
    tabs.append(button);
  }
  const features=faceParts(),index=features.indexOf(selected);
  $('review-face').hidden=modified||!features.length||index>=0;
  $('face-nav').hidden=modified||index<0;
  if(index>=0){
    $('feature-name').textContent=part.name+' · '+(index+1)+' / '+features.length;
    $('face-prev').disabled=$('face-next').disabled=features.length===1;
  }
  const match=part?.views?.find(s=>s.angle===o.angle);
  const record=match||info().silhouettes?.find(s=>s.angle===o.angle);
  outline.replaceChildren();
  $('trace-row').hidden=!record;
  if(!record)return;
  const imageFit=record.fit;
  const calibrated=o.role==='depth';
  $('initial').hidden=modified||!record.before;
  $('before-fit').textContent=match?pct(match.initialFit):'';
  $('corrected').hidden=modified||calibrated;
  $('overlap').textContent=modified?'Edited':calibrated?o.landmarkError.toFixed(1)+' px median':pct(imageFit)+(match?'':' overall');
  $('overlap').classList.toggle('fail',modified||(!calibrated&&!passes(imageFit)));
  $('overlap').title=modified?'The fit report describes the original build':calibrated?'Median landmark reprojection error':match?part.name:'Whole visible silhouette';
  if(modified||calibrated)return;
  function paths(curves,color,width,dash){
    if(!curves?.length)return;
    const p=document.createElementNS('http://www.w3.org/2000/svg','path');
    p.setAttribute('d',curves.filter(c=>c.length>=4).map(c=>'M '+c.join(' ')+' Z').join(' '));
    p.setAttribute('stroke',color);p.setAttribute('stroke-width',width);
    if(dash)p.setAttribute('stroke-dasharray',dash);
    outline.append(p);
  }
  paths(record.target,'#fff',2.6);
  if($('corrected').ariaPressed==='true')paths(record.after,'#00a781',1.7);
  if($('initial').ariaPressed==='true')paths(record.before,'#ef6a28',2.1,'6 3');
}
function dispose(obj){
  if(!obj)return;
  const textures=new Set();
  obj.traverse(m=>{
    if(!m.isMesh)return;
    m.geometry.dispose();
    if(m.material.map)textures.add(m.material.map);
    m.material.dispose();
  });
  for(const t of textures){t.source?.data?.close?.();t.dispose()}
}
export const info=()=>doc?.asset.extras;
export const faceParts=()=>info().parts.flatMap((p,i)=>p.category==='Face'&&p.views?.length?[i]:[]);
export const state=()=>({parts,selected,solo,modified,mode});
const defaults=()=>({visible:true,tint:'#ffffff',size:100,roughness:null,metallic:null});
function appearance(){
  for(const [index,p] of parts.entries()){
    const opts=p.options;
    p.node.visible=solo===-1?opts.visible:solo===index;
    p.node.scale.setScalar(opts.size/100);
    const tint=new THREE.Color(opts.tint);
    for(const item of p.surfaces){
      const {m} = item;
      m.color.copy(item.color).multiply(tint);
      m.emissive.copy(item.emission).multiply(tint);
      m.roughness=opts.roughness==null?item.roughness:opts.roughness/100;
      m.metalness=opts.metallic==null?item.metallic:opts.metallic/100;
    }
  }
  modified=parts.some(({options:o})=>!o.visible||o.tint!=='#ffffff'||o.size!==100||o.roughness!==null||o.metallic!==null);
  const tag=$('tag'),data=info();
  tag.textContent=modified?'Edited':data.method==='source'?'Sample':passes(data.fit)?'Passed':'Review';
  tag.className='tag'+(data.method==='source'||modified?'':passes(data.fit)?' pass':' warn');
  $('download').disabled=parts.every(p=>!p.options.visible);
  if(mode==='overlay')drawOverlay();
  requestRender();
}
export function selectPart(i){
  selected=i;
  const views=info().parts[i]?.views;
  if(views?.length&&!passes(info().parts[i].fit)){
    const worst=views.reduce((a,b)=>a.fit<=b.fit?a:b);
    viewIndex=info().views.findIndex(v=>v.angle===worst.angle);
  }
  if(solo!==-1)solo=i;
  appearance();
  if(mode==='overlay')reset();
}
export function modify(index,changes){
  const p=parts[index];
  if(!p)return;
  if(!changes)p.options=defaults();
  else Object.assign(p.options,changes);
  appearance();
}
export function isolate(){
  solo=solo===selected?-1:selected;
  appearance();
}
export function resetAll(){
  for(const p of parts)p.options=defaults();
  solo=-1;selectPart(-1);
}
export async function show(data,sources,name){
  const token=++loadId;
  const parsed=metadata(data);
  if(!renderer)setup();
  const model=await loader.parseAsync(data,'');
  if(token!==loadId){dispose(model.scene);return false}
  const entries=parsed.asset.extras.parts.map((item,index)=>{
    const node=model.scene.children.find(n=>n.userData.partIndex===index)||model.scene.children[index];
    const surfaces=[];
    node.traverse(m=>{
      if(!m.isMesh)return;
      const material=m.material;
      // Preserve small features where a curved texture is viewed obliquely.
      if(material.map)material.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      surfaces.push({m:material,color:material.color.clone(),emission:material.emissive.clone(),roughness:material.roughness,metallic:material.metalness});
    });
    return {name:item.name,node,surfaces,options:defaults()};
  });
  if(asset){scene.remove(asset);dispose(asset)}
  raw=data;doc=parsed;asset=model.scene;refs=sources;parts=entries;
  scene.add(asset);
  setLights(info().method==='source');
  bounds=new THREE.Box3().setFromObject(asset,true);
  centre=bounds.getCenter(v3());
  extent=bounds.getSize(v3());
  viewIndex=0;modified=false;selected=-1;solo=-1;
  spin(false);changeMode('solid');
  $('model-name').textContent=name;
  $('model-name').title=name;
  $('stats').textContent=new Intl.NumberFormat('en-US').format(info().triangles)+' triangles · '+humanSize(data.byteLength);
  $('parts-badge').textContent=$('part-count').textContent=parts.length;
  $('parts').hidden=info().method==='source';
  $('loading').hidden=true;
  engaged=false;stage.classList.remove('engaged');
  appearance();reset();
  return true;
}
function packed(){
  if(!modified)return raw;
  const out=structuredClone(doc);
  out.scenes[0].nodes=[];
  for(const [index,p] of parts.entries()){
    const node=out.nodes[index];
    const {size,visible,tint,roughness,metallic}=p.options;
    if(visible)out.scenes[0].nodes.push(index);
    node.scale=Array(3).fill(size/100);
    const rgb=new THREE.Color(tint).toArray();
    for(const prim of out.meshes[node.mesh].primitives){
      const mat=out.materials[prim.material],pbr=mat.pbrMetallicRoughness;
      const base=pbr.baseColorFactor||[1,1,1,1];
      pbr.baseColorFactor=base.map((v,i)=>v*(rgb[i]??1));
      if(mat.emissiveFactor)mat.emissiveFactor=mat.emissiveFactor.map((v,i)=>v*rgb[i]);
      if(roughness!==null)pbr.roughnessFactor=roughness/100;
      if(metallic!==null)pbr.metallicFactor=metallic/100;
    }
  }
  out.asset.extras.edited=true;
  out.asset.extras.scoreScope='original build';
  const header=new TextEncoder().encode(JSON.stringify(out));
  const pad=(4-header.length%4)%4;
  const start=20+new DataView(raw).getUint32(12,true);
  const bytes=new Uint8Array(20+header.length+pad+raw.byteLength-start);
  bytes.set(new Uint8Array(raw,0,20));
  const d=new DataView(bytes.buffer);
  d.setUint32(8,bytes.length,true);
  d.setUint32(12,header.length+pad,true);
  bytes.set(header,20);
  bytes.fill(32,20+header.length,20+header.length+pad);
  bytes.set(new Uint8Array(raw,start),20+header.length+pad);
  return bytes.buffer;
}
function download(){
  if(!asset)return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([packed()],{type:'model/gltf-binary'}));
  link.download=($('model-name').textContent.normalize().replace(/[^\p{L}\d_-]+/gu,'-').slice(0,65)||'model')+'-'+(info().engine||'sample')+(modified?'-edited':'')+'.glb';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
$('download').onclick=download;
$('expand').onclick=()=>expanded(!stage.classList.contains('expanded'));
$('plus').onclick=()=>zoom(1.25);
$('minus').onclick=()=>zoom(.8);
$('fit').onclick=()=>{spin(false);reset()};
$('spin').onclick=()=>spin(!spinning);
$('blend').oninput=()=>{range($('blend'));$('overlay-image').style.opacity=$('blend').value/100};
for(const id of ['initial','corrected'])$(id).onclick=()=>{setPressed($(id),$(id).ariaPressed!=='true');drawOverlay()};
for(const btn of document.querySelectorAll('[data-view]'))btn.onclick=()=>changeMode(btn.dataset.view);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&stage.classList.contains('expanded')&&!$('dialog').open)expanded(false);
});
box.addEventListener('keydown',e=>{
  if(!asset)return;
  if(e.key==='0')reset();
  else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.82:1.22);
  else if(e.key.startsWith('Arrow')&&mode!=='overlay'){
    const off=camera.position.clone().sub(controls.target);
    const spherical=new THREE.Spherical().setFromVector3(off);
    spherical.theta+=({ArrowRight:-.18,ArrowLeft:.18}[e.key]||0);
    spherical.phi+=({ArrowDown:.16,ArrowUp:-.16}[e.key]||0);
    spherical.makeSafe();
    camera.position.copy(controls.target).add(off.setFromSpherical(spherical));controls.update();
  }else return;
  e.preventDefault();
});
