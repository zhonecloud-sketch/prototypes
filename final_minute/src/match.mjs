import * as T from '../../lib/three/build/three.module.js'
import * as first from './play.mjs'
import {TAU, clamp, ease, mix, GOAL,HIT,KICK,radius} from './play.mjs'
import {surface, randomStream} from './stadium.mjs'
const V=T.Vector3
function post(parent,a,b,r=.056,mat=null){
  const delta=b.clone().sub(a)
  const m=new T.Mesh(new T.CylinderGeometry(r,r,delta.length(),12),mat||new T.MeshLambertMaterial({color:0xfffdf8}))
  m.position.lerpVectors(a,b,.5)
  m.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize())
  m.castShadow=true; parent.add(m);return m
}
export function goal(scene,far=false,ballAt=first.ballAt,hex=false){
  const frame=new T.Group();scene.add(frame)
  if(far){frame.position.x=105;frame.rotation.y=Math.PI}
  for(let z of [-3.66,3.66]){
    post(frame,new V(0,0,z),new V(0,2.5,z))
    post(frame,new V(0,.04,z),new V(-2,.04,z),.034)
    post(frame,new V(-1.53,2.44,z),new V(-2,.04,z),.023)
    post(frame,new V(0,2.44,z),new V(-1.53,2.44,z),.025)
  }
  post(frame,new V(0,2.46,-3.68),new V(0,2.46,3.68))
  const pts=[],ix=[]
  function grid(n,m,point) {
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const k=pts.length/3
      pts.push(...point(i/n,j/m))
      if(i)ix.push(k-1,k)
      if(j)ix.push(k-n-1,k)
    }
  }
  function honeycomb(n,m,point){
    // Each point has two vertical neighbours and one alternating cross tie.
    const start=pts.length/3
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const index=start+j*(n+1)+i
      const shift=i===0||i===n?0:((i+j)%2?.18:-.18)
      pts.push(...point((i+shift)/n,j/m))
      if(j)ix.push(index-n-1,index)
      if(i&&((i+j)%2===0||j===0||j===m))ix.push(index-1,index)
    }
  }
  const netting=hex?honeycomb:grid
  netting(54,hex?24:18,(s,u)=>[-2+.47*u,2.44*u,7.32*s-3.66])
  netting(54,hex?16:12,(s,u)=>[-1.53*u,2.44,7.32*s-3.66])
  for(let z of [-3.66,3.66])netting(12,hex?24:18,(s,u)=>[(-2+.47*u)*s,2.44*u,z])
  const geo=new T.BufferGeometry()
  const p=new T.Float32BufferAttribute(pts,3)
  geo.setIndex(ix);geo.setAttribute('position',p)
  const net=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xfffaff,transparent:true,opacity:.8,depthWrite:false}))
  frame.add(net)
  let still=true
  return (t,shot)=>{
    const dt=t-HIT
    const moving=dt>-.014&&dt<1.45
    if(!moving&&still)return
    still=!moving
    const [,y,z]=ballAt(HIT,shot)
    for(let i=0;i<pts.length;i+=3){
      const [a,b,c]=[pts[i],pts[i+1],pts[i+2]]
      const r=Math.hypot(b-y,c-z,.83*(a+1.63))
      const lag=dt-.097*r+.014, pin=clamp(-a*1.7)*clamp(b*3.5)
      let dx=0
      if(lag>0&&moving) dx=pin*((hex?1.26:.97)*Math.exp(-r*r*1.48)*(1-Math.exp(-34*lag))*Math.exp(-8*lag)+.16*Math.sin(35*lag)*Math.exp(-4.3*lag-r*.92))
      p.setXYZ(i/3,a-dx,b+dx*.27*(y-b),c+dx*.27*(z-c))
    }
    p.needsUpdate=true
  }
}
// Truncate an icosahedron. Each red pentagon and ivory hexagon has a rim.
function makeBall(alt){
  let patchIndex=0
  const base=new T.IcosahedronGeometry(1,0).attributes.position
  const rings=new Map(), coords=[],colors=[],indices=[]
  const raw=(i)=>new V().fromBufferAttribute(base,i).normalize()
  const corner=(v,w)=>v.clone().lerp(w,1/3).normalize()
  function patch(pts,colour){
    const n=coords.length/3
    const axis=pts.reduce((a,v)=>a.add(v),new V()).normalize()
    const add=(v,c)=>{coords.push(...v.toArray());colors.push(...c.toArray())}
    const c=new T.Color(colour)
    add(axis,c)
    for(const p of pts){
      add(p.clone().lerp(axis,.025).normalize().multiplyScalar(.967),c.clone().multiplyScalar(.73))
      add(p.clone().lerp(axis,.42).normalize().multiplyScalar(.997),c)
    }
    for(let j=0;j<pts.length;j++){
      const a=n+1+j*2,b=n+1+((j+1)%pts.length)*2
      indices.push(n,a+1,b+1,a,b+1,a+1,a,b,b+1)
    }
  }
  for(let i=0;i<base.count;i+=3){
    const tri=[raw(i),raw(i+1),raw(i+2)],ps=[]
    for(let j=0;j<3;j++){
      const a=tri[j], b=tri[(j+1)%3],key=a.toArray().join('/')
      ps.push(corner(a,b),corner(b,a))
      if(!rings.has(key))rings.set(key,[a,[]])
      rings.get(key)[1].push(corner(a,b))
    }
    patch(ps,0xfff8e6)
  }
  for(const [axis,pts] of rings.values()){
    const u=pts[0].clone().projectOnPlane(axis).normalize(), v=axis.clone().cross(u)
    const angle=p=>Math.atan2(p.dot(v),p.dot(u))
    patch(pts.sort((a,b)=>angle(a)-angle(b)),alt?[0x09275d,0x177756,0xf8422d][patchIndex++%3]:0xe23724)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(coords,3))
  geo.setIndex(indices)
  const b=new T.Mesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  b.add(new T.Mesh(new T.SphereGeometry(.965,24,20),new T.MeshLambertMaterial({color:0x968675})))
  b.scale.setScalar(radius)
  b.castShadow=true;return b
}
function trail(scene,color,offset,ballAt){
  const n=32, vs=new T.BufferAttribute(new Float32Array(n*2*3),3)
  const geo=new T.BufferGeometry(),ix=[],col=[]
  for(let i=0;i<n;i++){
    if(i)ix.push(2*i-2,2*i-1,2*i,2*i,2*i-1,2*i+1)
    for(let side of [-1,1])col.push(...new T.Color(color).toArray(),.88*(1-i/n)**.69)
  }
  geo.setIndex(ix);geo.setAttribute('position',vs);geo.setAttribute('color',new T.Float32BufferAttribute(col,4))
  const ribbon=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}))
  ribbon.frustumCulled=false;scene.add(ribbon)
  return (t,shot,camera,on)=>{
    ribbon.visible=on&&t>KICK&&t<HIT+.09
    if(!ribbon.visible)return
    const alpha=1-ease(GOAL,HIT+.09,t)
    const eye=camera.getWorldDirection(new V())
    const tangent=new V().fromArray(ballAt(Math.min(t,HIT)-.01,shot)).sub(new V().fromArray(ballAt(Math.min(t,HIT),shot)))
    const lateral=new V().crossVectors(tangent,eye).normalize()
    const z=new V(0,.14,1).lerp(lateral,ease(.04,.24,new V().crossVectors(tangent.normalize(),eye).length())).normalize()
    for(let i=0;i<n;i++){
      const u=i/(n-1), pt=new V().fromArray(ballAt(Math.max(KICK,Math.min(t,HIT)-u*.119),shot))
      for(let j=0;j<2;j++){
        const w=(offset*.054+.027*(2*j-1))*(1-.68*u)+.006*Math.sin(t*62+u*12)
        const v=pt.clone().addScaledVector(z,w).addScaledVector(eye,.118)
        vs.setXYZ(2*i+j,v.x,v.y,v.z)
      }
    }
    vs.needsUpdate=true;ribbon.material.opacity=alpha
  }
}
// Turf is thrown off the studs on push-off, with a larger spray on each slide.
// Event times and velocities are seeded so a backwards scrub reverses every chip.
function divots(scene,runner,alt){
  const rng=randomStream(796), seeds=[]
  function spray(t,x,z,n,ax,az,strength){
    for(let i=0;i<n;i++) seeds.push([t+.047*rng(),x+rng()*.106-.053,z+rng()*.106-.053,
      ax+rng()-.5,az+rng()-.5,(.53+rng()*1.08)*strength,.007+.014*rng()])
  }
  for(let i=alt?9:0;i<37;i++){
    const t=.179+i*.25
    if(t>1.1&&t<1.82)continue
    const {x,z,yaw}=runner(t)
    spray(t,x-.199*Math.sin(yaw),z-.199*Math.cos(yaw)+(i%2?-.1:.1),5,-Math.sin(yaw),-Math.cos(yaw),.82)
  }
  if(!alt)for(let i=0;i<19;i++){
    spray(1.01+i*.044,46.61+i*.082,6.62,4,1.1,-.29,1.21)
    const t=9.706+i*.039,{x,z}=runner(t)
    for(let s of [1,-1])spray(t,x+s*.16,z,4,s*.46,.71,1.07)
  }
  if(alt){
    spray(6,20.29,-3.97,15,1.55,-.4,1.34)
    for(let i=0;i<12;i++)spray(6.041+i*.028,18.12+.036*i,-2.47-.029*i,4,.95,-.53,.913)
  }else spray(6,21.1,3.94,14,1.6,-.21,1.39)
  const geo=new T.OctahedronGeometry(1,0)
  const chips=new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:false}),seeds.length)
  chips.frustumCulled=false;scene.add(chips)
  const m=new T.Object3D()
  for(let i=0;i<seeds.length;i++)chips.setColorAt(i,new T.Color([0x5f6634,0x426d2b,0xa6b444,0x526421][i%4]))
  return t=>{
    let i=0
    for(const [start,x,z,vx,vz,vy,r] of seeds){
      const d=t-start
      if(d<0||d>vy/4.905)continue
      m.position.set(x+vx*d,.018+d*(vy-4.905*d),z+vz*d)
      m.scale.set(r,r*.48,r*.77)
      m.rotation.set(15*d,vx*23,d*9)
      m.updateMatrix();chips.setMatrixAt(i++,m.matrix)
    }
    chips.count=i;chips.instanceMatrix.needsUpdate=true
  }
}
function celebration(scene){
  const count=1040, rnd=randomStream(42)
  const flecks=new T.InstancedMesh(new T.PlaneGeometry(.068,.136),new T.MeshBasicMaterial({side:T.DoubleSide}),count)
  flecks.frustumCulled=false
  const m=new T.Object3D(), data=[]
  for(let i=0;i<count;i++){
    flecks.setColorAt(i,new T.Color([0xffcd39,0xffffff,0x3a87ff,0xfff9d9][i%4]))
    data.push([rnd()*25-4,3.7+rnd()*9,rnd()*34-9,rnd()*TAU,.76+rnd()*1.18])
  }
  scene.add(flecks)
  return t=>{
    flecks.visible=t>7.2
    if(!flecks.visible)return
    for(let i=0;i<count;i++){
      const [x,y,z,a,s]=data[i], u=t-7.18
      m.position.set(x+Math.cos(2*u+a)*.67+u*.4,y-s*u+.18*Math.sin(3*u+a),z+Math.sin(u+a))
      m.rotation.set(a+5*s*u,6*u+a,2.9*u*s+a);m.updateMatrix()
      flecks.setMatrixAt(i,m.matrix)
    }
    flecks.instanceMatrix.needsUpdate=true
  }
}
export function matchProps(scene,squad,play=first){
  const {runner,ballAt,ballSpin}=play,alt=play!==first
  const b=makeBall(alt);scene.add(b)
  const net=goal(scene,false,ballAt,alt), confetti=alt?()=>{}:celebration(scene), dirt=divots(scene,runner,alt)
  goal(scene,true)
  const streaks=[trail(scene,0x2673ed,-1,ballAt),trail(scene,0xfffef3,0,ballAt),trail(scene,0xffbd23,1,ballAt)]
  const shade=surface(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#031320cd');g.addColorStop(.45,'#09201769');g.addColorStop(1,'#13281000')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  function shadow(){
    const obj=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shade,depthWrite:false,transparent:true}))
    obj.rotation.x=-Math.PI/2;scene.add(obj);return obj
  }
  const contacts=[...squad.all.flatMap(p=>[p.rig.pelvis,...p.limbs.map(l=>l.foot)]),b].map(p=>[p,shadow()])
  const temp=new V()
  return (t,shot,camera,show)=>{
    b.position.fromArray(ballAt(t,shot))
    b.rotation.set(.13*Math.sin(t*6),-.4+Math.max(0,Math.min(.98,t-KICK))*11,-ballSpin(t),'YZX')
    net(t,shot);confetti(t);dirt(t)
    for(const update of streaks)update(t,shot,camera,show)
    for(const [p,m] of contacts){
      p.getWorldPosition(temp)
      const core=p.name==='pelvis', r=core?1.31:p===b?.38:.38
      m.position.set(temp.x,.011,temp.z)
      m.scale.set(r*(1+temp.y*.23),r*(.79+temp.y*.08),1)
      m.material.opacity=core?.29*(1-ease(.8,1.32,temp.y)):.8*(1-ease(.1,.73,temp.y))
    }
  }
}
