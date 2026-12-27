import * as T from '../../lib/three/build/three.module.js'
import {ease, mix, TAU, GOAL} from './play.mjs'
export function randomStream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
export function surface(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
  return t
}
function sheet(scene,geo,mat,x,y,z){
  const m=new T.Mesh(geo,mat)
  m.position.set(x,y,z);scene.add(m)
  return m
}
function ground(scene,alt) {
  const rand=randomStream(514)
  const turf=surface(1024,1024,(c,w,h)=>{
    c.fillStyle=alt?'#739044':'#82b04d'; c.fillRect(0,0,w,h)
    for(let i=0;i<60000;i++){
      const x=rand()*w,y=rand()*h
      c.fillStyle=rand()<.5?'rgba(37,103,47,0.13)':'rgba(227,225,118,0.15)'
      c.fillRect(x,y,1+rand()*6,1+rand()*3)
    }
    for(let i=0;i<225;i++){
      const x=rand()*w, y=rand()*h, s=2+rand()*8
      c.fillStyle=rand()>.5?'rgba(250,244,162,.31)':'rgba(36,94,31,.24)'
      c.beginPath();c.moveTo(x,y);c.lineTo(x+s*.45,y-s*.45);c.lineTo(x+s*1.3,y);c.lineTo(x+s*.52,y+s*.47);c.fill()
    }
  })
  turf.wrapS=turf.wrapT=T.RepeatWrapping
  turf.repeat.set(14,10)
  const mat=new T.MeshLambertMaterial({map:turf})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 p=vMapUv*vec2(10.0);
      float stripe=smoothstep(-.03,.03,sin(3.14159265*(p.x-17.5)/5.8333333));
      float fade=smoothstep(13.0,38.0,abs(p.y-50.0));
      float variation=.018*sin(3.4*p.y+cos(p.x))+.012*sin(9.0*p.x+cos(p.y*2.8));
      float edgeShade = 1.-.19*smoothstep(27.,40.,abs(p.y-50.))-.11*smoothstep(46.,61.,abs(p.x-70.));
      diffuseColor.rgb*=vec3(.9,1.,1.)*(.9+.128*stripe+variation)*edgeShade;
    `)
  }
  const pitch=sheet(scene,new T.PlaneGeometry(140,100),mat,52.5,0,0)
  pitch.rotation.x=-Math.PI/2;pitch.receiveShadow=true
  const lines=[]
  function trace(x,z,u,v,width=.108) {
    const f=width/2/Math.hypot(u-x,v-z), dx=(v-z)*f, dz=(x-u)*f
    lines.push(x-dx,.007,z-dz,x+dx,.007,z+dz,u+dx,.007,v+dz,
      x-dx,.007,z-dz,u+dx,.007,v+dz,u-dx,.007,v-dz)
  }
  function arc(x,z,r,a,b,w=.11) {
    let count=Math.ceil(128*(b-a)/TAU)
    for(let i=0;i<count;i++){
      const m=mix(a,b,i/count), n=mix(a,b,(i+1)/count)
      trace(x+r*Math.cos(m),z+r*Math.sin(m),x+r*Math.cos(n),z+r*Math.sin(n),w)
    }
  }
  for(let sign of [-1,1]){
    const x=sign===1?0:105
    trace(0,34*sign,105,34*sign);trace(x,-34,x,34)
    for(let [len,width] of [[16.5,20.16],[5.5,9.16]]){
      trace(x+sign*len,-width,x+sign*len,width)
      for(const w of [-width,width])trace(x,w,x+sign*len,w)
    }
    const start=sign===1?0:Math.PI, end=Math.acos(5.5/9.15)
    arc(x+11*sign,0,9.15,start-end,start+end)
    arc(x+11*sign,0,.066,0,TAU,.135)
    for(let z of [-34,34]){
      const a=start+(sign*z<0?0:-Math.PI/2)
      arc(x,z,1,a,a+Math.PI/2)
      sheet(scene,new T.CylinderGeometry(.024,.024,1.55,6),new T.MeshBasicMaterial({color:0xffefca}),x,.775,z)
      sheet(scene,new T.BoxGeometry(.02,.254,.397),new T.MeshBasicMaterial({color:0xff9d13}),x,1.415,z+.195*Math.sign(z))
    }
  }
  trace(52.5,-34,52.5,34);arc(52.5,0,9.15,0,TAU);arc(52.5,0,.07,0,TAU,.14)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  sheet(scene,g,new T.MeshBasicMaterial({color:0xfff9d9,side:T.DoubleSide}),0,0,0)
}
function supporters(){
  const rng=randomStream(1984)
  const atlas=surface(2048,1024,(c,w,h)=>{
    const skin=['#83452f','#da8756','#ffba84','#f7a979','#613626','#ffca94','#bd7850']
    const kit=['#f3f4eb','#f9f3db','#fffcec','#69acfa','#4184ed','#e44533','#f3c048','#1b4176','#215aba','#deedfb']
    const hair=['#131f35','#452928','#f0b44b','#291d23','#78432c','#181c32']
    for(let i=0;i<64;i++){
      const colour=kit[i%10], tone=skin[Math.floor(rng()*skin.length)]
      const head=hair[Math.floor(rng()*hair.length)], style=rng()
      const box=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)}
      const shape=(points,col)=>{
        c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));c.closePath()
        c.fillStyle=col;c.fill()
      }
      for(let up=0;up<=1;up++){
        c.save();c.translate(128*(i%8)+1024*up,128*Math.floor(i/8))
        box(45,106,38,21,'#1b3461')
        for(let s of [-1,1]){
          c.save(); c.translate(64,68); c.scale(s,1)
          if(up){
            shape([[11,0],[28,-19],[40,-50],[47,-47],[39,-12],[21,9]],tone)
            box(39,-54,10,12,tone)
            shape([[8,-2],[21,-13],[33,-2],[21,13]],colour)
          }else{
            shape([[17,-2],[28,8],[31,33],[23,37],[17,17]],tone)
            box(16,0,11,15,colour)
          }
          c.restore()
        }
        shape([[41,111],[42,69],[53,62],[75,62],[86,69],[88,111]],colour)
        if(i%10<3){box(49,64,7,46,'#2068c0');box(63,66,7,45,'#2068c0');box(77,65,6,45,'#2068c0')}
        if(i%10===9)shape([[44,68],[50,63],[88,94],[88,102]],'#cb463e')
        box(60,58,8,9,tone)
        shape([[51,41],[55,36],[73,36],[77,41],[76,55],[69,62],[59,62],[52,55]],tone)
        if(style>.07)shape([[50,50],[49,38],[55,32],[73,32],[79,39],[78,49],[73,43],[57,42],[54,49]],head)
        if(style>.68){box(49,36,28,5,colour);box(48,41,33,3,colour)}
        box(57,49,2.5,3,'#171f39');box(68,49,2.5,3,'#171f39')
        box(61,55,6,up?4:1,'#713628')
        if(up&&i%4===0){box(19,12,90,10,colour);for(let x=21;x<104;x+=19)box(x,12,6,10,'#3263bd')}
        c.restore()
      }
    }
  })
  atlas.anisotropy=2
  return atlas
}
// Rounded rectangular seating bowl. The same perimeter parameter is used
// for the tiers, advertising boards, tunnels, fascia and canopy.
function ring(d){
  const r=11+d, a=47.5, b=29, corner=Math.PI*r/2, length=4*(a+b+corner)
  return {length, at(u){
    let q=u*length
    for(let i=0;i<4;i++){
      const l=[2*a,2*b,2*a,2*b][i],theta=(i-1)*Math.PI/2
      if(q<=l)return [[5+q,-b-r],[52.5+a+r,-b+q],[100-q,b+r],[52.5-a-r,b-q]][i]
      q-=l
      if(q<=corner||i===3){
        const ang=theta+q/r
        return [52.5+(i<2?a:-a)+r*Math.cos(ang),(i===0||i===3?-b:b)+r*Math.sin(ang)]
      }
      q-=corner
    }
  }}
}
function band(scene,d0,y0,d1,y1,col,map=null,repeat=1){
  const a=ring(d0),b=ring(d1),verts=[],uv=[],indices=[]
  for(let i=0;i<=256;i++){
    const t=i/256,[x,z]=a.at(t),[u,v]=b.at(t)
    verts.push(x,y0,z,u,y1,v);uv.push(t*repeat,0,t*repeat,1)
    const m=i*2
    if(i)indices.push(m-2,m-1,m,m,m-1,m+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices)
  if(map)map.wrapS=T.RepeatWrapping
  return sheet(scene,geo,new T.MeshBasicMaterial({color:col,map,side:T.DoubleSide}),0,0,0)
}
function boards(dark){
  return surface(4096,128,(c,w,h)=>{
    c.fillStyle=dark?'#103778':'#fffae4'; c.fillRect(0,0,w,h)
    c.textBaseline='middle';c.font='italic 1000 82px Arial, sans-serif';c.textAlign='center'
    for(let i=0;i<4;i++){
      const o=i*1024
      c.fillStyle=dark?'#e7efff':'#1a4594'
      c.fillText((dark?['VAMOS','LA FINAL','VAMOS','LA FINAL']:['AZUL','FÚTBOL','AZUL','FÚTBOL'])[i],o+264,68)
      for(let j=0;j<4;j++){
        const x=o+582+j*116
        c.fillStyle=['#2872d2','#f5b12d','#ee4e34','#4891ee'][j]
        c.beginPath();c.moveTo(x-48,64);c.lineTo(x,28);c.lineTo(x+48,64);c.lineTo(x,100);c.fill()
      }
    }
  })
}
function stands(scene,alt) {
  const setback=alt?-1.09:-2.74
  band(scene,setback,.03,setback,.975,0xffffff,alt?pitchBoards():boards(false),12)
  band(scene,setback+.005,.98,setback+.005,1.035,0x173b70)
  band(scene,-.4,0,-.4,alt?1.84:1.05,0x1e4372)
  if(alt){
    band(scene,-.43,1.82,-.43,1.88,0xb3c5d2)
    band(scene,-.435,1.88,-.435,2.33,0xffffff,rail(),106)
  }
  const random=randomStream(196)
  const positions=[],uv=[],opts=[],indices=[]
  for(let tier=0;tier<2;tier++) {
    const y0=tier?10.38:1.06, d0=tier?13.45:0, rows=tier?14:17
    const dh=tier?.571:.47
    band(scene,d0-.04,y0-.14,d0+rows*.69,y0+rows*dh-.14, tier?0x122b58:0x244472)
    for(let j=0;j<rows;j++){
      const y=y0+dh*j,d=d0+j*.69
      const row=ring(d),count=Math.floor(row.length/.6)
      for(let k=0;k<count;k++){
        const f=(k+.5+.34*(j%2))/count
        const gap=((f*24)%1)
        if(gap<.039||gap>.96 || random()<.013)continue
        const [x,z]=row.at(f),[nx,nz]=row.at(f+.0001)
        const dir=Math.atan2(nz-z,nx-x)
        const w=.647, h=1.36+random()*.19, n=positions.length/3
        const type=Math.floor(random()*64), a=(type%8)*.0625, b=1-Math.floor(type/8)*.125
        const phase=random()*TAU, intensity=(tier?.66:.86)*(.7+random()*.4)
        for(const [s,up] of [[-1,0],[1,0],[1,1],[-1,1]]){
          positions.push(x+s*w*Math.cos(dir),y-.24+up*h,z+s*w*Math.sin(dir))
          uv.push(a+(s>0?.062:.0005),b+(up?-.001:-.124))
          opts.push(phase,intensity,up)
        }
        indices.push(n,n+1,n+2,n,n+2,n+3)
      }
    }
  }
  const geo=new T.BufferGeometry()
  for(const [k,a,m] of [['position',positions,3],['uv',uv,2],['traits',opts,3]])geo.setAttribute(k,new T.Float32BufferAttribute(a,m))
  geo.setIndex(indices)
  const crowdMat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock:{value:0},fans:{value:supporters()}},
    vertexShader:`
      uniform float clock;
      attribute vec3 traits;
      varying vec2 st; varying float lum; varying float dist;
      void main(){
        vec3 p=position;
        float wave=smoothstep(6.9,7.18,clock-traits.x*.04);
        float cheer=step(0.966,0.5+0.5*sin(traits.x*135.31+floor(clock*.6)*.34)+wave*.985);
        p.y+=.021*sin(5.*clock+traits.x)+wave*(.17+.065*sin(17.*clock+traits.x));
        p.x+=traits.z*.056*sin(clock*2.+traits.x);
        st=uv+vec2(.5*cheer,0.);
        lum=traits.y;
        dist=length(cameraPosition-p);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D fans;varying vec2 st;varying float lum;varying float dist;
      void main(){
        vec4 c=texture2D(fans,st);
        if(c.a<.37)discard;
        gl_FragColor=vec4(mix(c.rgb*lum,vec3(.16,.31,.617),.14+smoothstep(12.,90.,dist)*.28),1.);
        #include <colorspace_fragment>
      }`})
  sheet(scene,geo,crowdMat,0,0,0)
  band(scene,11.28,8.78,11.27,9.1,0x091c41)
  band(scene,11.25,9.1,11.24,10.14,0xffffff,boards(true),15)
  band(scene,11.28,10.14,11.28,10.3,0x99bdf9)
  band(scene,22.5,17.88,22.52,19.3,0x13376e)
  band(scene,22.45,19.29,10.4,18.35,0x244d93)
  band(scene,10.4,18.35,10.39,18.69,0x9dbee3)
  band(scene,10.39,18.69,10.37,19.066,0xfffbec)
  band(scene,10.39,19.066,10.4,19.26,0x143d8a)
  const frame=ring(10.39), beams=new T.InstancedMesh(new T.BoxGeometry(.086,.94,.086),new T.MeshBasicMaterial({color:0x8eaad2}),188)
  for(let i=0;i<188;i++){
    const [x,z]=frame.at(i/188)
    beams.setMatrixAt(i,new T.Matrix4().makeTranslation(x,17.9,z))
  }
  scene.add(beams)
  band(scene,10.39,17.425,10.39,17.53,0x84a8db)
  return t=>{crowdMat.uniforms.clock.value=t}
}
export function stadium(scene,alt=false) {
  const sky=new T.Mesh(new T.SphereGeometry(199,36,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;void main(){float h=normalize(p).y;
    vec3 col=mix(vec3(.26,.563,1.),vec3(.034,.152,.615),smoothstep(0.,.56,h));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    }`}))
  sky.position.x=52.5;scene.add(sky)
  scene.fog=new T.FogExp2(0x8db9ee,alt?.0045:.0083)
  ground(scene,alt)
  const fans=stands(scene,alt)
  const updateBoard=alt?scoreBoard(scene):null
  scene.add(new T.HemisphereLight(0xfffaff,0xcddfc2,alt?2.07:2.04))
  const sun=new T.DirectionalLight(0xffefce,alt?1.31:2.05)
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:65})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.018;sun.shadow.bias=-.00017;sun.shadow.radius=2.75
  scene.add(sun,sun.target)
  return (t,x,z)=>{
    fans(t)
    if(updateBoard)updateBoard(t)
    const xx=Math.round(x*3)/3,zz=Math.round(z*3)/3
    sun.position.set(xx-10,25,zz+11);sun.target.position.set(xx,0,zz)
  }
}
function pitchBoards(){
  return surface(4096,128,(c,w,h)=>{
    c.textAlign='center';c.textBaseline='middle'
    for(let i=0;i<4;i++){
      c.fillStyle=['#152032','#ec3526','#fdc448','#12388f'][i]
      c.fillRect(1024*i,0,1024,h)
      c.fillStyle=i===2?'#102d6b':'#fffef8'
      c.font='italic 900 82px Arial'
      c.fillText(['FÚTBOL   ››','VAMOS   VAMOS','COPA  AZUL','Z10   SPORT'][i],512+1024*i,68)
    }
  })
}
function rail(){
  return surface(256,36,c=>{
    c.fillStyle='#334967';c.fillRect(0,0,256,36)
    c.fillStyle='#f4f7ff'
    for(let i=0;i<256;i+=8)c.fillRect(i,0,2,36)
    c.fillRect(0,0,256,2)
    c.fillStyle='#549fee';c.fillRect(26,0,106,31)
    c.fillStyle='#fffcf6';c.fillRect(26,8,106,14)
    c.textAlign='center';c.font='bold 13px Arial';c.fillStyle='#163b68';c.fillText('VAMOS',79,20)
  })
}
// The oval display comes into the referee's field of view as the lens tilts up.
function scoreBoard(scene){
  const bg=new T.MeshBasicMaterial({color:0x11244b})
  for(const z of [-1.1,2.3,5.7,9.1])sheet(scene,new T.BoxGeometry(.43,4.6,.44),bg,-15.6,19.32,z)
  const disk=sheet(scene,new T.CylinderGeometry(1,1,.73,80),bg,-15.36,19.25,4)
  disk.rotation.z=-Math.PI/2;disk.scale.set(3.56,1,8.43)
  const board=surface(768,288,c=>{})
  const screen=sheet(scene,new T.CircleGeometry(1,80),new T.MeshBasicMaterial({map:board}),-14.95,19.25,4)
  screen.rotation.y=Math.PI*.5;screen.scale.set(8.31,3.39,1)
  let last
  return t=>{
    const frame=Math.floor(t*15)+(t>=GOAL?1000:0)
    if(last===frame)return
    last=frame
    const c=board.image.getContext('2d')
    c.fillStyle='#0e1e3c';c.fillRect(0,0,768,288)
    c.fillStyle='#1d72c9';c.fillRect(0,40,146,207)
    c.fillStyle='#087054';c.fillRect(622,40,146,207)
    c.fillStyle='#ffffff';c.font='900 28px Arial';c.textAlign='center'
    c.fillText('AZU',91,117);c.fillText('VER',677,117)
    c.font='900 65px Arial';c.fillText(t>=GOAL?'1':'0',91,187);c.fillText('0',677,187)
    c.font='bold 20px Arial';c.fillText('Z10   •   COPA  AZUL',384,34)
    c.fillStyle='#79a54e';c.fillRect(150,47,468,196)
    for(let i=0;i<9;i+=2){c.fillStyle='#6d9b47';c.fillRect(150+52*i,47,52,196)}
    c.lineWidth=3;c.strokeStyle='white';c.strokeRect(168,56,432,176);c.strokeRect(520,89,80,107)
    c.strokeRect(565,123,35,45)
    for(let i=0;i<12;i++){
      c.fillStyle=i%2?'#eef1ff':'#065944'
      c.beginPath();c.arc(213+(i*103%267)+22*(t-5),71+(i*77%139),4,0,TAU);c.fill()
    }
    c.fillStyle='#fff';c.beginPath();c.arc(mix(403,603,ease(5.34,6.92,t)),138,3,0,TAU);c.fill()
    board.needsUpdate=true
  }
}
