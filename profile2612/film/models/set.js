// Shared geometry and photographic lighting for the film and its studies.
import * as T from '../../../lib/three/build/three.module.js';

export { T };
export const TAU = 2 * Math.PI;
export const V = (...xyz) => new T.Vector3(...xyz);
export const scene = new T.Scene();
export const view = new T.PerspectiveCamera(30, 390 / 480, .06, 140);
export const gpu = new T.WebGLRenderer({
  antialias: true, alpha: true, preserveDrawingBuffer: !document.querySelector('#stage'),
});
if (!document.querySelector('#stage')) gpu.setSize(1170, 1440, false);
gpu.shadowMap.enabled = true;
gpu.shadowMap.type = T.PCFShadowMap;
gpu.toneMapping = T.ACESFilmicToneMapping;
gpu.toneMappingExposure = 1.06;

let seed = 712;
export const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;

export function put(parent, obj, x = 0, y = 0, z = 0) {
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
export const group = (p, ...xyz) => put(p, new T.Group(), ...xyz);
export const paint = (color, metalness = 0, roughness = .42) =>
  new T.MeshStandardMaterial({color, metalness, roughness});
export const lit = color => new T.MeshBasicMaterial({color, toneMapped: false});
export const dark = paint(0x161d26, .78, .32);
export const brass = paint(0xe99a4b, .83, .22);
export const silver = paint(0xbac5ca, .87, .25);
export const ivory = paint(0xf3ead5, .12, .32);
export const accent = lit('#71fbfa');
export const amber = lit('#ffac52');

export function mesh(p, geo, mat, ...xyz) {
  const o = put(p, new T.Mesh(geo, mat), ...xyz);
  o.castShadow = !mat.transparent && !mat.isMeshBasicMaterial;
  o.receiveShadow = true;
  return o;
}

export function box(p, m, x, y, z, w, h, d, bevel = 0) {
  if (!bevel) return mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
  const r = Math.min(bevel, w * .48, h * .48, d * .48);
  const geo = new T.BoxGeometry(w, h, d, 6, 6, 6);
  const {position, normal} = geo.attributes;
  // Move the four inner subdivisions to the tangent points of each round.
  const axes = [w, h, d];
  for (let i = 0; i < position.count; i++) {
    const a = V().fromBufferAttribute(position, i).toArray();
    const c = a.map((v, k) => Math.sign(v) * (axes[k] / 2 - r));
    const n = V(...a.map((v, k) => Math.sign(v) *
      Math.max(0, Math.round(Math.abs(v) / axes[k] * 6) - 1))).normalize();
    position.setXYZ(i, ...V(...c).addScaledVector(n, r).toArray());
    normal.setXYZ(i, ...n.toArray());
  }
  return mesh(p, geo, m, x, y, z);
}
export function disc(p, m, x, y, z, r, h, bottom = r, n = 96) {
  return mesh(p, new T.CylinderGeometry(r, bottom, h, Math.min(n,r<.2?12:48)), m, x, y, z);
}
export function bead(p, m, x, y, z, w, h = w, d = w, n = 32) {
  n=Math.min(n,w<.17?12:36);
  const o = mesh(p, new T.SphereGeometry(1, n, Math.max(n / 2, 6)), m, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
export const tube = (p, m, a, b, r, end = r, n = 12) => {
  const u = V(...a), v = V(...b), diff = v.clone().sub(u);
  const o = disc(p, m, ...u.lerp(v, .5).toArray(), end, diff.length(), r, n);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), diff.normalize());
  return o;
};
export function path(p, m, points, r = .01, curve = false) {
  const line = new T.CatmullRomCurve3(points.map(a => V(...a)));
  if (!curve) {
    line.curveType = 'catmullrom';
    line.tension = 0;
  }
  return mesh(p, new T.TubeGeometry(line, points.length * (curve?5:2), r, 5), m);
}
export function torus(p, m, x, y, z, r, thick, arc = TAU) {
  return mesh(p, new T.TorusGeometry(r, thick, 7, r<.5?36:72, arc), m, x, y, z);
}
export function ring(p, m, y, r, inner, h, bevel = .012) {
  const pts = [[r-bevel,-h/2],[r,-h/2+bevel],[r,h/2-bevel],
    [r-bevel,h/2],[inner+bevel,h/2],[inner,h/2-bevel],
    [inner,-h/2+bevel],[inner+bevel,-h/2],[r-bevel,-h/2]];
  return mesh(p, new T.LatheGeometry(pts.map(a => new T.Vector2(...a)), 72), m, 0, y, 0);
}
export function texture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const haze = texture(128,128, c => {
  const g = c.createRadialGradient(64,64,0,64,64,64);
  [1,.66,.38,.18,.09,.04,.012,0].forEach((v,i) =>
    g.addColorStop(i/7,'rgba(255,255,255,'+v+')'));
  c.fillStyle = g;
  c.fillRect(0,0,128,128);
});

export function glow(p, color, x, y, z, w, h = w, opacity = .6) {
  const o = put(p, new T.Sprite(new T.SpriteMaterial({
    map:haze, color, transparent:true, opacity, blending:T.AdditiveBlending,
    depthWrite:false, toneMapped:false
  })), x,y,z);
  o.scale.set(w,h,1);
  return o;
}
export function light(p, color, power, x,y,z) {
  return put(p, new T.PointLight(color, power), x,y,z);
}

export function setup(kind, people) {
  const warm = people || kind === 'C';
  const day = kind === 'B';
  // Studio strip lights. Their shapes appear in polished metal and glass.
  const w=512, h=256, rgb=new Float32Array(w*h*4);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const v=j/h, u=i/w, a=(j*w+i)*4;
    const strip=(cx,cy,bx,by) => Math.exp(-(((u-cx)/bx)**8+((v-cy)/by)**8));
    const b=.011+(day?.46:.05)*v+strip(.26,.62,.048,.175)*4+
      strip(.56,.84,.14,.034)*5+strip(.48,.62,.02,.16)*2.8+
      strip(.75,.68,.085,.026)*4;
    const l=strip(.063,.59,.015,.19)*8+strip(.91,.65,.07,.035)*4;
    const r=strip(.65,.54,.015,.2)*4.5;
    rgb.set([b+l*(warm?1:.09)+r,b+l*.62+r*.42,b+l*(warm?.25:1)+r*.12,1],a);
  }
  const tex=new T.DataTexture(rgb,w,h,T.RGBAFormat,T.FloatType);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.needsUpdate=true;
  scene.environment=tex;
  scene.environmentIntensity= day ? .82 : warm ? .48 : .57;
  const key=put(scene,new T.DirectionalLight(warm?0xffdbad:0xf2fbff,day?2.12:1.7),-3,7,4);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-6,right:6,bottom:-6,top:6,far:30});
  key.shadow.mapSize.set(1024,1024);
  key.shadow.normalBias=.009;
  key.shadow.bias=-.00015;
  key.shadow.radius=5;
  put(scene,new T.DirectionalLight(warm?0xff9158:0x79d8ff,day?1:2.5),4,2,-4);
  put(scene,new T.DirectionalLight(warm?0xaebfff:0x5bafff,day?.45:.52),-6,0,-2);
}

export function aim(x,y,z,tx=0,ty=0,tz=0,fov=30) {
  view.position.set(x,y,z);
  view.lookAt(tx,ty,tz);
  view.fov=fov;
  view.updateProjectionMatrix();
}
