// Evaluate one completed GLB locally. Never send the registered surface,
// camera calibration or photo to a remote service.
const fs=require('node:fs'), path=require('node:path');
const dir=path.resolve(process.argv[2],"benchmark");
const geometry=require(path.join(dir,"geometry.js"));
const source=fs.readFileSync(path.join(dir,"ava/data.js"),"utf8");
const {cases,triangles:topology}=JSON.parse(source.slice(source.indexOf('const Ava256=')+13).replace(/;\s*$/,''));
const sample=cases.find(s=>s.name===process.argv[3]);
if (!sample) throw new Error('Unknown subject');
const raw=fs.readFileSync(process.argv[4]);
const length=raw.readUInt32LE(12);
const doc=JSON.parse(raw.subarray(20,20+length).toString());

const info=doc.asset.extras;
const registration=info.overlay;
const get=i=>{
  const a=doc.accessors[i];
  const v=doc.bufferViews[a.bufferView];
  const offset=28+length+v.byteOffset;
  const bytes=raw.buffer.slice(raw.byteOffset+offset,raw.byteOffset+offset+v.byteLength);
  const ArrayType={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType];
  return new ArrayType(bytes);
};
const vertices=[],triangles=[];
for(const node of doc.nodes) {
  const part=info.parts?.[node.mesh];
  if(part && part.name!=="Face" && part.category!=="Face") continue;
  const [x,y,z]=node.translation??[0,0,0];
  for(const primitive of doc.meshes[node.mesh].primitives){
    const p=get(primitive.attributes.POSITION),index=get(primitive.indices);
    const first=vertices.length;
    for(let i=0;i<p.length;i+=3)vertices.push([p[i]+x,p[i+1]+y,p[i+2]+z]);
    for(let i=0;i<index.length;i+=3)triangles.push([first+index[i],first+index[i+1],first+index[i+2]]);
  }
}
// Use the seven 2D points Portrait Lab measured on the crop. Intersect
// the corresponding orthographic rays with the exported front triangles.
const landmarks=[33,133,362,263,1,61,291].map(id=>{
  const [a,b]=sample.views[0].points[id];
  const x=(registration.x+(256+3*a)*registration.width/512)/registration.size-.5;
  const y=.5-(registration.y+(256+3*b)*registration.height/512)/registration.size;
  let z=-Infinity;
  for (const [i,j,k] of triangles) {
    const [ax,ay,az]=vertices[i],[bx,by,bz]=vertices[j],[cx,cy,cz]=vertices[k];
    const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(Math.abs(det)<1e-12)continue;
    const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det;
    const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det;
    if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)z=Math.max(z,u*az+v*bz+(1-u-v)*cz);
  }
  if(!Number.isFinite(z))throw new Error('Landmark '+id+' lies outside the predicted front surface');
  return [x,y,z];
});
const {metrics,regions,scale}=geometry.score({vertices,triangles,landmarks},sample,topology);
console.log(JSON.stringify({protocol:geometry.protocol,subject:sample.name,camera:sample.images[0].camera,
  views:info.views?.length||1,engine:info.engine,initialIoU:info.initialFit,finalIoU:info.fit,faces:triangles.length,scale,metrics,regions},null,2));
