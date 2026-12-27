import * as T from '../../lib/three/build/three.module.js'
import model from './player.json' with { type:'json' }
import {portrait} from './portrait.mjs'
import {clamp, mix, sample, TAU, ease, pulse, runner, other, GOAL} from './play.mjs'

const V=T.Vector3, Q=T.Quaternion
const PI=Math.PI, sin=Math.sin, cos=Math.cos
const quat=(pitch=0,yaw=0,roll=0)=>new Q().setFromEuler(new T.Euler(pitch,yaw,roll,'YZX'))
const Z=v=>quat(0,0,v)
const boneIndex=Object.fromEntries(model.joints.map(([name],i)=>[name,i]))
const paint=Object.entries(model.palette)
function unpack(s,Type) { return new Type(Uint8Array.from(atob(s), c=>c.charCodeAt(0)).buffer) }
const parts=model.parts.map(([name,v,i])=>[name,unpack(v,Int16Array),unpack(i,Uint16Array)])
const ink=0x101d34, paper=0xfff4de, red=0xe3372a, gold=0xffb421, blue=0x185ac4
const faces=[0xf88e50,0x854329,0xffb178,0xb76736,0xf29b5d,0x65342a]
const hair=[0x231d20,0x2c1c1a,0xffc54c,0x381d16,0xbb4521,0x20191b]
const byteColor=h=>new T.Color(h).toArray()
const meshMat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.96})
// Both versions of No. 10 use the original head from the rig export.
// Only the supporting players listed below use a separate portrait.
function geometry(role,face,number){
  const cup=role==='cupkeeper', home=role==='home'||role==='striped', keep=role==='keeper'||cup, hero=role==='hero'||role==='captain'
  const pos=[], rgb=[], skin=[], weights=[], idx=[]
  const green=role==='green', referee=role==='ref', dark=0x111723
  const argentina=role==='striped'||role==='captain'
  const sculpted=green&&(number===2||number===21)||role==='striped'&&(number===11||number===24)
  const complexion=hero?0xe29669:argentina?0xd3885b:number===2?0xba7448:0xbf7d51
  const base=keep?gold:home?paper:green?0x087258:referee?dark:red, trim=keep?ink:home?blue:paper
  const tint=faces[face], top=hair[face]
  function vertex(x,y,z,c,b,b2=b,w=1){
    pos.push(x,y,z); rgb.push(...c);skin.push(b,b2,0,0); weights.push(w,1-w,0,0)
  }
  for (const [name,vs,fs] of parts){
    const head=name==='Portrait'||name==='Beard'||name.startsWith('Hair')
    if(sculpted&&head)continue
    if(referee && (name.startsWith('Hair') || name==='Beard') || cup && name==='Beard')continue
    if(!hero && (name==='Beard' && face!==1 && !keep || name==='Hair | Fringe' && face!==2 && face!==4))continue
    const start=pos.length/3
    for(let i=0; i<vs.length;i+=7){
      let x=vs[i]/16000,y=vs[i+1]/16000,z=vs[i+2]/16000
      const [m,source]=paint[vs[i+3]]
      let c
      if(hero){
        if(!head&&m==='Tangerine')c=complexion
        if(argentina&&(name.startsWith('Shirt')||name==='Collar and neck')){
          if(m==='Cobalt')c=0x76c9f0
          if(m==='Ultramarine')c=0x4995cd
          if(m==='Ivory'||m==='Bone')c=0xf5fbff
          if(name.startsWith('Shirt | Sleeve')&&m==='Cobalt')c=ink
        }
        if(argentina){
          if(name==='Forearm.R'&&m!=='Tangerine')c=m==='Graphite'?0x685451:0x92715f
          if(name.startsWith('Leg')&&m==='Vermilion')c=complexion
        }
      }else{
        if(m==='Tangerine'||m==='Sunburn'||m==='Graphite'||m==='Cacao') c=sculpted?complexion:tint
        if(name.startsWith('Hair')||name==='Beard') c=m==='Carbon'?ink:top
        if(name==='Portrait'&&m==='Jet') c=top
        if(name==='Portrait'&&m==='Vermilion' && (face===1||face===5)) c=0x903821
        if(name==='Shirt') c=keep?(y<1.14?ink:gold):home?(m==='Cobalt'||m==='Ultramarine'?blue:paper):red
        if(name.startsWith('Shirt |'))c=(['Ink','Ultramarine','Cobalt'].includes(m))?trim:base
        if(name==='Collar and neck' && m!=='Tangerine') c=trim
        if(name.startsWith('Shorts')) c=m==='Ivory'||m==='Bone'?(keep?gold:home?paper:red):keep||home?ink:paper
        if(name.startsWith('Stocking') && m!=='Tangerine') c=m==='Cobalt'?trim:base
        if(name.startsWith('Leg')&&m==='Vermilion') c=tint
        if(name.startsWith('Arm')||name.startsWith('Forearm'))c=keep?gold:m==='Ivory'?trim:c??tint
        if(name.startsWith('Hand') && keep) {
          c=paper
          const s=name.endsWith('L')?1:-1
          x+=(x-s*.3977)*.21; y+=(y-.92)*.12; z*=1.5
        }
        if(name.startsWith('Boot')) c=m==='Cobalt'||m==='Ivory'?paper:keep?red:ink
        if(cup){
          if(name.startsWith('Shirt')||name.startsWith('Shorts')||name.startsWith('Arm')||name.startsWith('Forearm'))c=0xffcf28
          if(name.startsWith('Stocking')&&m!=='Tangerine')c=m==='Cobalt'?0xffac1b:0xffda32
          if(name.startsWith('Hand'))c=0xff502b
          if(name.startsWith('Boot'))c=m==='Ivory'||m==='Cobalt'?paper:0xff4522
        }
        if(green||referee){
          const shorts=green?0x063f38:dark
          if(referee && name.startsWith('Forearm') && m!=='Tangerine')c=dark
          if(name==='Shirt') c=base
          if(name.startsWith('Shorts')) c=m==='Ivory'||m==='Bone'?shorts:base
          if(name.startsWith('Stocking')&&m!=='Tangerine') c=m==='Cobalt'?paper:shorts
          if(name==='Shirt | Sleeve.L'&&m==='Ink')c=number===2?0xffa620:base
          if(name.startsWith('Boot'))c=referee?(m==='Ivory'?paper:dark):
            number===2?(m==='Ivory'?0xd8dc60:0xf6f8e1):0xfd545e
          if(name==='Collar and neck'&&m!=='Tangerine') c=green?0xf24c36:dark
        }
      }
      if(argentina){
        if(name==='Shirt'&&!hero)c=m==='Cobalt'||m==='Ultramarine'?0x76c9f0:0xf5fbff
        if(name.startsWith('Shorts'))c=m==='Ivory'||m==='Bone'?ink:0xf2f5fa
        if(name.startsWith('Stocking')&&m!=='Tangerine')c=m==='Cobalt'?0x76c9f0:0xf5fbff
        if(!hero&&name.startsWith('Boot'))c=m==='Cobalt'?paper:0xff595c
      }
      vertex(x,y,z,c?byteColor(c):source,vs[i+4],vs[i+5],vs[i+6]/10000)
    }
    for(let i=0;i<fs.length;i+=3){
      if(!hero&&name==='Shirt'&&paint[vs[fs[i]*7+3]][0]==='Carbon')continue
      idx.push(start+fs[i],start+fs[i+1],start+fs[i+2])
    }
  }
  // Give teammates and opponents individual silhouettes and squad numbers.
  function oval(bone,colour,at,size,seg=12){
    const geo=new T.SphereGeometry(1,seg,7), a=geo.attributes.position, n=pos.length/3
    const col=byteColor(colour)
    for(let i=0;i<a.count;i++)vertex(at[0]+a.getX(i)*size[0],at[1]+a.getY(i)*size[1],at[2]+a.getZ(i)*size[2],col,boneIndex[bone])
    for(const j of geo.index.array)idx.push(n+j)
    geo.dispose()
  }
  if(!hero){
    if(referee){
      // The earpiece and the boom turn with the head on the reverse angle.
      oval('head',dark,[-.125,1.632,-.004],[.024,.033,.029])
      for(let i=0;i<=10;i++){
        const u=i/10
        oval('head',dark,[-.132+.084*u*u,1.623-.048*u,.013+.119*u],[.006,.006,.009],6)
      }
      oval('head',dark,[-.041,1.576,.133],[.018,.01,.012],8)
      oval('fore.L',0x252e38,[.419,.974,.003],[.017,.026,.023],8)
      oval('fore.L',paper,[.434,.974,.004],[.004,.015,.016],8)
    }
    if(face===0&&!referee&&!green&&!argentina){
      oval('head',top,[0,1.777,-.063],[.072,.071,.071])
      oval('head',paper,[0,1.67,0],[.128,.029,.14])
    }
    if(face===1||face===5)for(let i=0;i<13;i++){
      const a=i*TAU/13
      oval('head',top,[.09*sin(a),1.72+.016*sin(4*a),.084*cos(a)],[.069,.073,.069],8)
    }
    if(!sculpted&&(face===2||face===4))oval('head',top,[.015,1.733,.036],[.113,.07,.123])
    const mask=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
    const segs={a:[0,2,3,1],b:[1,1,1,2],c:[1,-1,1,2],d:[0,-2,3,1],e:[-1,-1,1,2],f:[-1,1,1,2],g:[0,0,3,1]}
    if(!referee)for(const s of [1,-1]){
      const digits=String(number), unit=s>0?.021:.032
      for(let i=0;i<digits.length;i++)for(const code of mask[+digits[i]]){
        const [x,y,w,h]=segs[code], k=pos.length/3
        for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const xx=s*unit*(x+dx*w/2+(i-(digits.length-1)/2)*3.6)
          const yy=1.238+(y+dy*h/2)*unit
          vertex(xx,yy,s*(.129-.19*Math.max(0,Math.abs(xx)-.043)),byteColor(keep||home?ink:paper),boneIndex.spine)
        }
        idx.push(k,k+1,k+2,k,k+2,k+3)
      }
    }
  }
  const g=new T.BufferGeometry()
  if(sculpted){
    portrait((x,y,z,color)=>{
      const i=pos.length/3
      vertex(x,y,z,color,boneIndex.head)
      return i
    },idx,complexion)
  }
  g.setIndex(idx)
  for(const [n,a,dim] of [['position',pos,3],['color',rgb,3],['skinIndex',skin,4],['skinWeight',weights,4]])
    g.setAttribute(n,n==='skinIndex'?new T.Uint16BufferAttribute(a,dim):new T.Float32BufferAttribute(a,dim))
  g.computeVertexNormals()
  return g
}

const pivot=model.joints.map(b=>new V(...b.slice(2)))
export function player(scene,role,face,number,scale=1){
  const mesh=new T.SkinnedMesh(geometry(role,face,number),meshMat)
  const bones=model.joints.map(([name],i)=>{
    const b=new T.Bone(); b.name=name; b.position.copy(pivot[i]);return b
  })
  model.joints.forEach(([,id],i)=>{
    if(id<0) mesh.add(bones[i])
    else {bones[i].position.sub(pivot[id]);bones[id].add(bones[i])}
  })
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled=false
  mesh.castShadow=true
  mesh.receiveShadow=true
  const root=new T.Group()
  root.scale.setScalar(scale);root.add(mesh);scene.add(root)
  const rig=Object.fromEntries(bones.map(b=>[b.name,b]))
  const limbs=[-1,1].map(s=>{
    const suffix=s===1?'.L':'.R'
    const [upper,fore,hand,thigh,shin,foot]=['upper','fore','hand','thigh','shin','foot'].map(k=>rig[k+suffix])
    const fingers=bones.filter(b=>b.name.endsWith(suffix)&&/\d/.test(b.name))
    return {s,upper,fore,hand,thigh,shin,foot,fingers}
  })
  return {rig,limbs,mesh,root,scale}
}
const down=new V(0,-1,0)
// Solve hip, knee, ankle in the player's local plane. Do not stretch the shin
// when a reach target is outside the boot's working radius.
function leg(limb,hipQ,hipHeight,[out,y,z,pitch,twist=0],softness=0){
  const {s,thigh,shin,foot}=limb
  // Envelope of the cleats and the toe box, measured from the ankle.
  y=Math.max(y,.088*cos(pitch)+.133*sin(pitch),.076*cos(pitch)+.174*sin(pitch),.087*cos(pitch)-.039*sin(pitch))
  const hip=thigh.position.clone().applyQuaternion(hipQ)
  const direction=new V(s*out,y-hipHeight,z).sub(hip)
  // Ease into full extension during a block. A hard cutoff here snaps
  // the knee straight when a boot crosses the edge of its reach.
  const length=direction.length(), limit=.8068
  const d=softness && length>limit-softness
    ?limit-softness*Math.exp((limit-length)/softness-1)
    :clamp(length,.105,limit)
  direction.normalize()
  const along=(.404**2-.403**2+d*d)/(2*d)
  const lateral=Math.sqrt(Math.max(0,.404**2-along*along))
  const pole=new V(s*.13+sin(twist)*.46,0,1)
  pole.addScaledVector(direction,-pole.dot(direction)).normalize()
  const knee=direction.clone().multiplyScalar(along).addScaledVector(pole,lateral)
  const lower=direction.multiplyScalar(d).sub(knee)
  const q1=new Q().setFromUnitVectors(down,knee.normalize())
  const q2=new Q().setFromUnitVectors(down,lower.normalize())
  thigh.quaternion.copy(hipQ).invert().multiply(q1)
  shin.quaternion.copy(q1).invert().multiply(q2)
  foot.quaternion.copy(q2).invert().multiply(quat(pitch,twist))
}
const rest=24*PI/180
function arm(limb,chestQ,[drive,spread,flex,yaw,curl,wrist=0]){
  const {s,upper,fore,hand,fingers}=limb
  const q=quat(drive,yaw,spread*s)
  upper.quaternion.copy(chestQ).invert().multiply(q).multiply(Z(-s*rest))
  fore.quaternion.copy(Z(s*rest)).multiply(quat(-flex)).multiply(Z(-s*rest))
  hand.rotation.set(wrist,.13*s,-.075*s)
  for(const b of fingers) b.rotation.z=-s*curl*(b.name.startsWith('thumb')?.37:b.name.includes('2')?1.21:.83)
}
// Place a two-bone limb without changing the bind lengths. Use a common
// hinge axis for both segments so the boot and wrist can turn independently.
export function hinge(start,end,tip,parent,dir,pole,isArm,s){
  const a=end.position.length(), b=tip.position.length()
  const d=clamp(dir.length(),Math.abs(a-b)+.007,a+b-.00018)
  dir.normalize()
  const along=(a*a-b*b+d*d)/(2*d)
  pole.addScaledVector(dir,-dir.dot(pole)).normalize()
  const radius=Math.sqrt(Math.max(0,a*a-along*along))
  const upper=dir.clone().multiplyScalar(along).addScaledVector(pole,radius)
  const lower=dir.clone().multiplyScalar(d).sub(upper)
  const axis=dir.cross(pole).multiplyScalar(isArm?1:-1)
  function orient(v){
    const y=v.normalize().negate()
    const q=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,y,axis.clone().cross(y)))
    if(isArm)q.multiply(quat(0,0,-s*rest))
    return q
  }
  const first=orient(upper), second=orient(lower)
  start.quaternion.copy(parent).invert().multiply(first)
  end.quaternion.copy(first).invert().multiply(second)
  return second
}

function body(a,hip,twist,pitch,roll,turn,look,chin){
  const b=a.rig
  b.pelvis.position.y=hip
  b.pelvis.quaternion.copy(quat(0,twist,roll*.12))
  const waist=quat(.47*pitch,mix(twist,turn,.35),roll*.42)
  const spine=quat(.8*pitch,mix(twist,turn,.76),roll*.76)
  const chest=quat(pitch,turn,roll)
  const neck=quat(mix(pitch,chin,.48),mix(turn,look,.47),roll*.67)
  b.waist.quaternion.copy(b.pelvis.quaternion).invert().multiply(waist)
  b.spine.quaternion.copy(waist).invert().multiply(spine)
  b.chest.quaternion.copy(spine).invert().multiply(chest)
  b.neck.quaternion.copy(chest).invert().multiply(neck)
  b.head.quaternion.copy(neck).invert().multiply(quat(chin,look,roll*.38))
  return chest
}
function blend(a,b,k){return a.map((v,i)=>mix(v,b[i]??0,k))}
// One same-foot gait cycle. The stance section travels backwards at ground
// speed. The heel then folds towards the seat before the knee drives through.
const gait=[
 [0,.088,0,0],[.068,.094,-.19,.035],[.125,.175,-.357,.545],[.196,.298,-.498,1.06],
 [.30,.518,-.523,1.39],[.40,.589,-.37,1.33],[.516,.47,-.133,1.07],
 [.62,.33,.09,.68],[.71,.245,.29,.31],[.79,.165,.395,.055],
 [.846,.128,.375,-.07],[.90,.098,.271,-.042],[.947,.088,.145,0],[1,.088,0,0]
]
// Right foot bears the weight as the left leg folds, drives, locks, then wraps across.
const strikeL=[
 [5.63,.13,.091,-.02,0,0],[5.72,.145,.19,-.382,.79,.08],[5.81,.175,.471,-.616,1.48,.15],
 [5.875,.21,.556,-.63,1.62,.22],[5.93,.198,.318,-.479,1.34,.34],
 [5.97,.162,.176,-.158,.61,.31],[6,.128,.133,.234,.245,.1],
 [6.045,.106,.289,.566,.29,-.14],[6.109,.032,.589,.708,.42,-.31],
 [6.175,-.023,.697,.671,.63,-.37],[6.248,.015,.514,.434,.53,-.28],
 [6.34,.108,.199,.253,.085,-.11],[6.402,.124,.088,.057,0,0],[6.498,.128,.164,-.305,.51,0]]
const strikeR=[
 [5.66,.126,.468,-.19,1.05,0],[5.755,.117,.263,.215,.43,0],[5.865,.121,.149,.386,-.081,-.02],
 [5.936,.143,.088,.286,0,-.06],[6,.145,.088,.004,0,-.063],
 [6.084,.167,.13,-.296,.259,-.12],[6.176,.176,.265,-.491,.935,-.19],
 [6.29,.188,.455,-.441,1.26,-.19],[6.418,.17,.406,-.137,1.08,-.09],[6.57,.115,.188,.29,.123,0]]
const strikeBody=[
 [5.72,.825,.13,.29,0,-.22,.15],[5.87,.859,.26,.139,-.013,-.43,.29],
 [5.951,.779,.16,.144,.147,-.275,.365],[6,.758,-.024,.226,.229,-.106,.424],
 [6.108,.799,-.295,.385,.213,.282,.278],[6.22,.872,-.334,.42,.14,.334,.08],
 [6.368,.793,-.109,.313,.062,.248,.012],[6.56,.823,.094,.253,.024,-.15,0]]
const hurdle=[
 [1.025,.792,.116,.34,.067,.13,-.45,1.01],
 [1.105,.806,.205,.5,-.047,.212,-.458,1.17],
 [1.20,1.035,.643,.475,-.139,.369,-.508,1.27],
 [1.336,1.253,.947,.408,.08,.677,-.38,1.23],
 [1.445,1.298,.968,.344,.188,.794,-.326,1.24],
 [1.56,1.22,.837,.136,.376,.728,-.092,.86],
 [1.687,.998,.508,-.173,.883,.34,.277,.21],
 [1.769,.81,.37,-.414,1.21,.109,.307,-.03],
 [1.84,.743,.435,-.391,1.36,.089,-.064,.032],
 [1.996,.86,.164,.352,.055,.33,-.515,1.12]]
export function animateRunner(a,t,role,seed){
  const main=role==='hero', chasing=role==='chase', sliding=role==='slide'
  const home=role==='mid'||role==='wide'
  const p=main?runner(t):other(t,role)
  const fast=clamp(p.speed/5.5)
  const dash=ease(.23,3.5,p.speed)
  const phase=main?(t-.12)*2:t*(1.77+seed*.018)+seed*.194
  const cycle=TAU*phase, wave=-sin(cycle+.14), step=cos(2*cycle)
  const jumping=main?pulse(t,1.01,1.084,1.84,1.995):0
  const shooting=main?pulse(t,5.655,5.777,6.36,6.56):0
  const leap=sample(hurdle,t), hit=sample(strikeBody,t)
  const turn=main?-.27*pulse(t,2.55,2.88,3,3.26)+.375*pulse(t,2.99,3.25,3.38,3.79)-.24*pulse(t,4,4.27,4.61,4.91)+.155*pulse(t,4.59,4.98,5.26,5.6):0
  const crouch=!main&&!home&&!chasing&&!sliding?pulse(t,1,2.1,4.65,5.68)*(1-dash*.83):0
  const slide=sliding?ease(.57,1.25,t):0
  const loss=!main&&!home&&!sliding?ease(7.13+seed*.075,8.43+seed*.103,t):0
  const win=(main||home)?ease(7.08+seed*.056,7.9+seed*.104,t):0
  const knees=main?ease(9.35,9.83,t):0
  const pump=main?pulse(t,10.21,10.6,11.16,11.59)+.81*ease(11.6,11.94,t):0
  let hip=mix(.868,.818-.039*step,dash)-Math.abs(turn)*.149-crouch*.124-loss*.038
  let pitch=.091+dash*(.155+fast*.075+.031*step+(main?.215:.075))+Math.abs(turn)*.205+crouch*.27
  let twist=-.151*wave*dash, shoulders=.227*wave*dash+turn*.369
  let roll=dash*.053*sin(cycle+.6)+turn
  let chin=.09+(main?.32:.19)*dash+.031*step*dash
  let look=main?-.081+.103*sin(t*3.7):.18*sin(t*2+seed)
  if(main){
    hip=mix(mix(hip,leap[0],jumping),hit[0],shooting)
    twist=mix(mix(twist,-.159,jumping),hit[1],shooting)
    shoulders=mix(mix(shoulders,.227,jumping),hit[4],shooting)
    pitch=mix(mix(pitch,.205+.12*cos(8*t),jumping),hit[2],shooting)
    roll=mix(mix(roll,.046,jumping),hit[3],shooting)
    chin=mix(chin,hit[5],shooting)-.195*ease(6,6.5,t)
    look+=.29*pulse(t,2.52,2.84,3,3.33)-.27*pulse(t,3,3.31,3.56,3.89)
  }
  if(win){
    hip=mix(hip,.474+.015*sin(t*6),knees)
    pitch=mix(pitch,.07-.25*knees+.29*pump,win)
    chin=mix(chin,-.127-.23*knees+.33*pump,win)
    look=mix(look,.34*sin(4*t)-.14,win)
    shoulders=mix(shoulders,.108*sin(5*t)+.27*pump,win)
    roll=mix(roll,-.097+.07*sin(5*t),win)
  }
  if(slide){
    hip=mix(hip,.146,slide);pitch=mix(pitch,-1.094+.17*ease(1.69,2.26,t),slide)
    roll=mix(roll,-.243,slide);chin=mix(chin,-.315,slide)
    look=mix(look,1.05*ease(1.39,2.05,t),slide); twist*=1-slide;shoulders*=1-slide
  }
  if(loss){pitch=mix(pitch,seed%2?.65:1.04,loss);chin=mix(chin,seed%2?.97:1.34,loss)}
  a.root.position.set(p.x,0,p.z)
  a.root.rotation.set(0,p.yaw+.17*knees,0)
  const chestQ=body(a,hip,twist,pitch,roll,shoulders,look,chin)
  for(const l of a.limbs){
    const s=l.s, left=s===1, phi=((phase+(left?0:.5))%1+1)%1
    const [y,z,f]=sample(gait,phi)
    let foot=blend([.143+.086*crouch,.088,.08*s,0,.185*s],[.116+.026*Math.abs(turn),y,z*clamp(p.speed/5.5,.5,1.08),f,.029*s],dash)
    const reach=s*wave
    let hand=[.155+dash*(.123+.866*reach),.168+dash*(.134+.096*reach)+crouch*.427, .29+dash*(.964-.244*reach),-s*(.13-.126*reach),.128+dash*(.348-.277*reach),.053*reach]
    if(jumping){
      foot=blend(foot,[.143,...leap.slice(left?1:4,left?4:7),.085*s],jumping)
      hand=blend(hand,left?[.879,.756,.58,-.22,.043,.12]:[-.69,.379,1.049,.15,.793,.03],jumping)
    }
    if(turn) {
      const extended=s*turn>0
      foot[0]+=Math.abs(turn)*(extended?.39:.12)
      hand[1]+=Math.abs(turn)*(extended?1.32:.57)
      hand[4]*=1-Math.abs(turn)*1.8
    }
    if(main&&left&&t<5.629) {
      const contact=Math.round((t-.04)*2)*.5+.04
      if(contact!==1.54){
        const dt=t-contact
        const reach=pulse(dt,-.061,0,0,.082)
        foot=blend(foot,[.115,.133-dt*.47,dt<0?.36+dt*.82:.36-dt*1.29,-.027,.023],reach)
      }
    }
    if(shooting){
      foot=blend(foot,sample(left?strikeL:strikeR,t),shooting)
      const cross=ease(5.94,6.275,t)
      hand=blend(hand,left?[mix(.962,-.62,cross),mix(.494,.333,cross),.896,-.28,.176,.09]:
        [mix(-.45,.82,cross),1.095-.37*cross,.38,.153,.061,.144],shooting)
    }
    if(win){
      foot=blend(foot,[.155,.185,-.395,1.43,.1*s],knees)
      hand=blend(hand,[-.25*win,1.596+.165*cos(t*7+s+seed)+(home?.387*seed%1.11:0)-.399*pump,.22+1.11*pump,-.124*s,.085+.695*pump,-.131],win)
    }
    if(slide){
      foot=blend(foot,left?[.346,.099,.729,-.13,.646]:[.188,.126,.57,-.25,-.16],slide)
      hand=blend(hand,left?[-.65,.743,.171,-.4,.04,.21]:[.367,.693,.185,.35,.05,-.57],slide)
    }
    if(loss)hand=blend(hand,[-.198,.14,.16,-s*.08,.12,.24],loss)
    leg(l,a.rig.pelvis.quaternion,hip,foot)
    arm(l,chestQ,hand)
  }
}

// Hands rise at different rates. The trailing knee stays bent as the keeper
// lands on the outside of his hip, then turns his eyes back towards the net.
const divePos=[
 [0,1.51,.722,.14,0],[3.5,1.87,.717,.388,0],[5.72,1.94,.703,.596,.011],
 [6.18,1.916,.697,.61,.026],[6.323,1.895,.567,.713,.204],
 [6.454,1.863,.802,.961,.592],[6.63,1.744,1.199,1.369,.936],
 [6.808,1.656,1.374,1.928,1.107],[6.945,1.582,1.281,2.217,1.213],
 [7.107,1.506,.867,2.402,1.316],[7.309,1.431,.258,2.515,1.427],
 [7.425,1.367,.217,2.563,1.474],[7.9,1.32,.2,2.61,1.438],[13,1.32,.2,2.61,1.438]]
export function animateKeeper(a,t){
  const [x,y,z,bank]=sample(divePos,t)
  const launch=ease(6.327,6.69,t), land=ease(7.1,7.39,t), recover=ease(7.47,8.3,t)
  a.root.position.set(x,y,z)
  a.root.quaternion.copy(quat(0,PI*.5+.108*launch,bank))
  a.mesh.position.y=-.895
  const chestQ=body(a,.895,0,mix(.49,.092,launch)+.269*recover,-.105*land,-.049,-.35-.68*recover,.069-.244*launch)
  for(const l of a.limbs){
    const s=l.s
    const plant=[.298+s*.091,.895+(.102-y-s*(.298+s*.091)*sin(bank))/Math.max(.42,cos(bank)),.034*s,.01,s*.29]
    const extended=s<0?[.132,.11,.042,.54,.1]:[.26,.21,-.25,.71,.08]
    const ankle=blend(blend(plant,extended,ease(6.324,6.53,t)),[s<0?.038:.154,.182,s*.31,.192,-s*.17],land)
    ankle[1]+=.116*pulse(t,6.325,6.398,6.48,6.557)
    leg(l,a.rig.pelvis.quaternion,.895,ankle)
    const hands=blend([-.097,.61,.756,-.14*s,.08,.04],
      [s<0?-.11:-.362,s<0?3.206:3.163,.107,.03,.023,-.108],ease(6.21,6.647,t))
    arm(l,chestQ,blend(hands,[-.165,s<0?3.32:3.4,.308,.065*s,.071,.25],recover))
  }
}
export function makeSquads(scene) {
  const main=player(scene,'hero',0,10), goalie=player(scene,'keeper',4,1)
  const squad=[
    ['chase',0,6,1.024],['slide',1,5,1.061],['block',2,3,1.03],
    ['centre',5,4,1.064],['last',4,2,1.055],['mark',3,8,1.055],
    ['wide',4,7,1.01],['mid',5,9,1.07],['far',2,11,1.04]
  ].map(([name,face,n,s])=>[name,player(scene,['wide','mid'].includes(name)?'home':'away',face,n,s)])
  return {
    all:[main,goalie,...squad.map(v=>v[1])],main,goalie,
    update(t){
      animateRunner(main,t,'hero',0); animateKeeper(goalie,t)
      squad.forEach(([name,p],i)=>animateRunner(p,t,name,i))
    }
  }
}

export {leg, arm, body, blend, quat, gait, strikeL, strikeR, strikeBody}
