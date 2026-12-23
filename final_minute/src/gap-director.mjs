import {Vector3, Quaternion} from '../../lib/three.module.js'
import {ease, mix, sample, clamp} from './play.mjs'
import {LOW, REF, CLOSE, runner, other, ballAt} from './gap.mjs'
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
// The long lens stays outside the end line. It opens up as the ball
// approaches the camera. The final keys settle the near post just off centre.
const lowKeys=[
  // seconds, vertical angle, striker screen x/y
  [LOW,3.68,.302,.503],[.53,3.685,.312,.504],[1.24,3.99,.30,.51],
  [1.86,4.25,.369,.523],[2.47,4.67,.395,.509],[3.14,5.01,.314,.501],
  [3.55,5.43,.264,.514],[4.05,5.96,.22,.519],[4.31,6.37,.187,.516],[4.6,6.98,.106,.51]
]
const flightKeys=[
  [4.25,6.23,.338,.79],[4.34,6.43,.382,.763],[4.47,6.94,.406,.635],
  [4.84,8.82,.518,.333],[5.45,15.96,.519,.292],[6.04,21.22,.581,.314],
  [6.31,22.39,.592,.322],[6.75,22.77,.625,.269],[7.16,22.62,.742,.305],
  [7.5,22.26,.831,.365],[REF,21.92,.837,.42]
]
function low(camera,p,h,b){
  const eye=[-3.96,1.143,-13.46]
  const a=sample(lowKeys,p), q=sample(flightKeys,p)
  const handoff=ease(4.25,4.397,p), park=ease(6.07,7.405,p)
  const [x,y,z]=b
  const subject=[mix(h.x,x,handoff),mix(.861,y,handoff),mix(h.z,z,handoff)]
  const u=mix(a[1],q[1],handoff),v=mix(a[2],q[2],handoff)
  const angle=mix(a[0],q[0],handoff)
  const focus=frame(camera,eye,subject,angle,u,v)
  if(park>0){
    const follow=camera.quaternion.clone()
    const post=sample([[6,.851],[6.42,.793],[6.73,.719],[6.964,.6],[7.182,.552],[7.49,.517],[REF,.509]],p)[0]
    frame(camera,eye,[0,1.22,-3.66],angle,post,.496+.03*Math.exp(-((p-6.71)**2)/.103))
    camera.quaternion.slerp(follow,1-park)
  }
  return focus
}

const refereeKeys=[
  // Time, vertical angle, anchor x/y, clockwise roll and anchor height.
  [REF,48,.546,.587,5.1,.54],[8.19,45,.511,.58,7.1,.46],
  [8.484,44,.556,.65,-3.66,.36],[8.75,41,.536,.605,-8.1,.45],
  [8.88,39.9,.544,.559,-6.6,.424],[9.22,39,.632,.632,-3.41,.43],
  [9.56,38.1,.744,.57,-.64,.404],[9.98,37.1,.842,.583,2.1,.368],
  [10.2,36.4,.851,.555,3.11,.288],[10.76,35.7,.811,.636,6.82,.267],
  [11.45,35.24,.638,.746,7.22,.194],[11.89,34.7,.611,.777,7.73,.159],
  [12.14,34.4,.645,.838,6.84,.18],[12.33,34.17,.682,.728,6.81,.696],
  [12.73,33.68,.705,.787,6.59,1.68],[13.34,33.6,.569,.882,5.8,1.45],
  [13.93,33.6,.425,.844,7.04,1.39],[CLOSE,33.6,.358,.755,7.58,1.26]
]
export function refEye(t,official){
  if(official)return official.rig.head.localToWorld(new V(0,.179,.13)).toArray()
  const r=other(t,'ref')
  const phase=refereePhase(t)
  return [r.x+.19*Math.sin(r.yaw),1.725-.029*Math.cos(2*phase),r.z+.19*Math.cos(r.yaw)]
}
function referee(camera,p,t,b,official){
  const eye=refEye(t,official)
  const [fov,u,v,roll,h]=sample(refereeKeys,p)
  const s=ease(12.083,12.96,p), x=mix(b[0],0,s),z=mix(b[2],0,s)
  const step=refereePhase(t), bob=.66*Math.sin(step)+.24*Math.sin(2*step-.26)
  return frame(camera,eye,[x,h,z],fov,u+.008*Math.sin(step-.36),v+-.012*Math.cos(2*step),roll+bob)
}
function close(camera,p,t,h,actor){
  const head=new V(0,.159,.035)
  if(actor)actor.rig.head.localToWorld(head)
  else head.set(h.x,1.595,h.z-.31)
  const [u,v,angle]=sample([[CLOSE,.695,.378,4.66],[15.21,.793,.414,4.58],[15.82,.839,.412,4.72],
    [16.42,.709,.388,4.65],[17,.485,.297,4.68]],p)
  const eye=[22.48,1.475,-14.23]
  const dist=head.distanceTo(new V(...eye))
  const focus=frame(camera,eye,head.toArray(),angle*10/dist,u,v+.021*Math.sin(t*13))
  focus.depth=dist
  return focus
}
export function directGap(camera,p,t,mode,orbit,shot,actor,official){
  const h=runner(t), b=ballAt(t,shot)
  if(mode===0){
    if(p<LOW)return frame(camera,[51,15.9,1.95],[0,.50,0],15.24-.79*p,.514-.093*p,.489+.056*p,.88)
    if(p<REF)return low(camera,p,h,b)
    if(p<CLOSE)return referee(camera,p,t,b,official)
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
