import {Vector3, Quaternion} from '../../lib/three/build/three.module.js'
import {ease, mix, sample, clamp} from './play.mjs'
import {REF, CLOSE, runner, other, ballAt, shotIndex} from './gap.mjs'
import {refereePhase} from './officials.mjs'
const V=Vector3
const norm=16/9
const forward=new V(0,0,-1)
const d=Math.PI/180

// Aim a real camera from an eye position, specifying where a subject should
// project within the broadcast gate. Preserve the gate on narrow displays.
function frame(camera,eye,subject,angle,u=.5,v=.5,roll=0){
  camera.position.fromArray(eye)
  camera.lookAt(...subject)
  const f=Math.tan(.5*d*angle)
  const ray=new V(2*(u-.5)*norm*f,2*(.5-v)*f,-1).normalize()
  camera.rotateZ(roll*d)
  camera.quaternion.multiply(new Quaternion().setFromUnitVectors(ray,forward))
  camera.fov=Math.min(125,2*Math.atan(f*Math.max(1,norm/camera.aspect))/d)
  camera.updateProjectionMatrix()
  return {x:subject[0],z:subject[2]}
}
// Frame numbers and marks in the 854 × 480 broadcast. A mark controls the
// orientation of the lens only. It never changes a player's 3D joint length.
const approach=[
  // frame, ball centre in pixels, vertical field of view
  [17,291,410,3.42],[21,291,410,3.42],[25,296,414,3.43],[31,329,414,3.46],
  [35,351,413,3.57],[41,371,411,3.69],[47,386,413,3.81],[52,398,417,3.86],
  [57,409,417,3.92],[60,432,417,3.94],[65,475,415,3.99],[70,511,412,4.02],
  [75,536,411,4.03],[80,549,410,4.08],[85,550,407,4.19],[90,534,405,4.32],
  [95,505,400,4.44],[100,471,393,4.56],[105,431,389,4.71],[110,395,388,4.82],
  [115,365,383,5.05],[120,339,379,5.19],[125,315,374,5.45],
  [129,291,368,5.65],[130,289,364,5.71],[131,300,351,5.79],[133,325,321,5.97],
  [136,361,277,6.4],[139,388,242,7.03],[142,406,211,7.94],[145,421,186,8.94],
  [148,426,168,10.14],[151,431,155,11.44],[155,434,138,13.25],[160,438,130,16.12],
  [165,441,132,18.72],[170,449,136,20.57],[175,462,144,21.6],[180,481,149,22.08],
  [185,494,149,22.29],[190,488,138,22.38],[195,490,129,22.42],[200,500,124,22.45],
  [205,521,123,22.51],[210,557,127,22.54],[218,609,145,22.57],[240,614,200,22.6]
]
const postTrack=[
  [178,833,214],[180,802,214],[185,733,221],[191,675,222],[197,615,226],
  [203,557,228],[209,507,228],[215,470,226],[222,445,224],[228,434,222],[235,427,227],[240,422,231]
]
function low(camera,p,b){
  const eye=[-3.96,1.143,-13.46],n=p*30
  const [u,v,angle]=sample(approach,n)
  const focus=frame(camera,eye,b,angle,u/854,v/480)
  // Let the ball run into the net while the operator settles on the upright.
  const park=ease(184,201,n)
  if(park){
    const follow=camera.quaternion.clone()
    const [x,y]=sample(postTrack,n)
    frame(camera,eye,[0,1.22,-3.66],angle,x/854,y/480)
    camera.quaternion.slerp(follow,1-park)
  }
  return focus
}

// The wide lens pans sharply as No. 14 stretches across the pass. These
// marks include the actual roll of the camera on the official's head.
const refereeKeys=[
  [233,496,284,55,5],[237,485,280,54,5.4],[240,472,276,53.5,5.8],
  [244,432,269,52,6.1],[248,420,268,50.2,6],[252,424,270,48.1,4.8],
  [254,433,262,44.8,3.2],[256,445,257,44.5,1.4],[258,457,265,44.3,-1.9],
  [260,479,278,44.1,-5],[261,532,290,44,-6.9],[262,580,297,43.9,-6.7],
  [263,534,301,43.8,-7.3],[264,498,298,43.6,-7.8],[266,439,289,43.2,-8.9],
  [268,395,292,42.9,-8],[269,402,289,42.7,-7.7],[270,435,282,42.5,-7.6],
  [272,489,284,42.1,-7.4],[275,541,290,41.5,-6.9],[280,584,302,40.4,-5.5],
  [284,594,306,39.5,-4.5],[288,604,285,38.9,-3.4],[290,625,279,38.5,-2.5],
  [295,684,268,38.1,-1.1],[300,716,270,38,.8],[305,717,255,37.9,2.2],
  [310,738,260,37.8,3.4],[315,743,265,37.8,4.7],[320,727,276,37.9,5.6],
  [325,703,296,38,6.7],[330,656,310,38.1,7.5],[335,597,327,38,7.9],
  [340,562,342,37.8,8.3],[345,537,356,37.6,8.5],[350,525,364,37.3,8.3],
  [355,521,378,37.1,8.1],[360,521,385,37,7.6],[363,529,396,36.9,7.3],
  [365,532,378,36.8,7.2],[370,542,341,36.7,7],[375,556,338,36.6,6.7],
  [380,595,349,36.3,6.5],[385,623,377,36.1,6.4],[390,615,403,35.9,6.3]
]
// After the strike the operator looks up. Use the centre of the crossbar
// as the fixed reference, including during the rebound and the dissolve.
const barTrack=[
  [364,437,245,36.9,7],[369,463,267,36.8,6.9],[372,478,286,36.6,6.8],
  [375,493,303,36.2,6.7],[378,510,322,35.8,6.5],[381,523,336,35.5,6.4],
  [384,529,348,35.1,6.3],[390,522,370,34.5,6.2],[396,514,378,34.2,6.4],
  [402,491,371,34.1,6.6],[408,449,370,34,6.8],[414,401,355,33.9,7],
  [420,366,350,33.8,7.2],[426,343,339,33.7,7.4],[432,319,327,33.6,7.6],
  [440,300,316,33.5,7.7]
]
export function refEye(t,official){
  if(official)return official.rig.head.localToWorld(new V(0,.179,.13)).toArray()
  const r=other(t,'ref')
  const phase=refereePhase(t)
  return [r.x+.19*Math.sin(r.yaw),1.725-.029*Math.cos(2*phase),r.z+.19*Math.cos(r.yaw)]
}
function referee(camera,p,t,b,official){
  const eye=refEye(t,official),n=p*30
  const [x,y,fov,roll]=sample(refereeKeys,n)
  const focus=frame(camera,eye,b,fov,x/854,y/480,roll)
  const lock=ease(364,379,n)
  if(lock){
    const follow=camera.quaternion.clone()
    const [u,v,angle,bank]=sample(barTrack,n)
    frame(camera,eye,[0,2.44,0],angle,u/854,v/480,bank)
    camera.quaternion.slerp(follow,1-lock)
    camera.fov=mix(fov,angle,lock)
    camera.fov=Math.min(125,2*Math.atan(Math.tan(.5*d*camera.fov)*Math.max(1,norm/camera.aspect))/d)
    camera.updateProjectionMatrix()
  }
  return focus
}
const profile=[
  // Centre of the visible ear. The face rotates independently of this mark.
  [436,583,165],[441,611,190],[445,625,204],[450,648,222],[455,664,221],
  [460,680,199],[465,689,174],[470,698,173],[475,701,186],[480,683,193],
  [485,665,179],[490,627,171],[495,585,184],[500,540,208],[505,490,197],[510,446,157]
]
function close(camera,p,t,h,actor){
  const ear=new V(-.094,.111,.001)
  if(actor)actor.rig.head.localToWorld(ear)
  else ear.set(h.x,1.595,h.z-.31)
  const [u,v]=sample(profile,p*30)
  const eye=[22.48,.931,-14.23]
  const dist=ear.distanceTo(new V(...eye))
  const focus=frame(camera,eye,ear.toArray(),4.09*10/dist,u/854,v/480)
  focus.depth=dist
  return focus
}
export function directGap(camera,p,t,mode,orbit,shot,actor,official,view=shotIndex(p)){
  const h=runner(t), b=ballAt(t,shot)
  if(mode===0){
    if(view===0)return frame(camera,[51,15.53,-13.9],[0,1.22,0],14.49-1.13*p,.502-.093*p,.425+.066*p,-3.23)
    if(view===1)return low(camera,p,b)
    if(view===2)return referee(camera,p,t,b,official)
    return close(camera,p,t,h,actor)
  }
  const follow=ease(6,6.37,t)*(1-ease(7.52,8.03,t))
  const x=mix(h.x,b[0],follow), z=mix(h.z,b[2],follow)
  const j=ease(6.051,6.87,t)*(1-ease(7.44,8.15,t))
  if(mode===1){
    // Keep the landing in frame as the ball rebounds off the side net.
    const hold=ease(6.67,6.948,t)*(1-ease(7.648,8.368,t))
    const cx=mix(x,(b[0]+3.46)/2+.42,hold), cz=mix(z,-2.46,hold)
    const wide=Math.max(follow,hold)
    return frame(camera,[cx-.96,1.49+1.28*wide,cz-7.07-6.05*wide],[cx-.52,1.02+.22*wide,cz],31)
  }
  if(mode===2)return frame(camera,[h.x-4.64*Math.sin(h.yaw),2.18+j*1.73,h.z-4.64*Math.cos(h.yaw)+1.17],
    [mix(h.x+1.59*Math.sin(h.yaw),0,j),.88+.29*j,mix(h.z+2.1*Math.cos(h.yaw),-2.13,j)],44-26*j)
  if(mode===3)return frame(camera,[x-5,23,z-15],[x-4.65,0,z],50-8*follow)
  if(mode===5){
    if(p>=REF&&p<CLOSE)return referee(camera,p,t,b,official)
    const k=clamp(ease(6.1,6.84,t)*(1-ease(7.52,8.1,t)))
    return frame(camera,refEye(t,official),[mix(h.x,0,k),.978+.36*k,mix(h.z,-1.19,k)],42-10*k,.53,.535,1.7*Math.sin(refereePhase(t)))
  }
  const target=orbit.ball?b:[h.x,.91,h.z]
  const r=orbit.r*Math.cos(orbit.el)
  return frame(camera,[target[0]+r*Math.sin(orbit.az),Math.max(.19,target[1]+orbit.r*Math.sin(orbit.el)),target[2]+r*Math.cos(orbit.az)],target,39)
}
