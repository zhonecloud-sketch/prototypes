import {ease,clamp,runner,mix,sample,ballAt} from './play.mjs'
const track=[
 // time, eye offset from player (x, y, z), focus offset (x, y, z), vertical lens angle
 [0,-1.59,1.045,3.935,-.66,.975,.04,46],
 [.45,-1.93,1.13,4.45,-.68,.96,0,45],
 [1.06,-1.15,1.44,5.36,-.74,.94,0,40.5],
 [1.46,-.3,1.31,5.08,-.49,1.13,0,39],
 [1.95,.86,1.235,4.68,-.69,.927,0,40],
 [2.75,.92,1.24,5.23,-.91,.89,0,39.5],
 [3.4,-1.45,1.62,5.58,-.57,.93,0,41.5],
 [4.16,-2.7,1.14,3.68,-.53,.97,0,39.7],
 [4.9,-1.74,.943,4.24,-.27,.934,0,40],
 [5.48,1.54,.995,4.32,-.37,.89,0,39.8],
 [5.9,2.77,.847,3.92,-.53,.95,0,37.4],
 [6.21,2.96,.875,4.1,-1.2,1.02,0,37.9]
]
const slow=[
 [0,-4.65,1.36,2.915,-.27,.91,0,40],
 [.84,-4.05,1.05,2.37,-.38,.93,0,38],
 [1.2,-2.98,.94,2.916,-.36,.94,0,39],
 [1.48,-2.266,.78,3.59,-.31,1.14,0,43],
 [1.95,-1.445,.964,4.22,-.58,.91,0,39],
 [2.63,-2.28,1.213,4.65,-.622,.86,0,39],
 [3.34,-1.29,1.411,5.35,-.69,.88,0,37],
 [4.22,-2.78,1.36,4.05,-.51,.9,0,37],
 [4.995,-2.55,1.12,3.98,-.407,.89,0,38],
 [5.635,-.977,.771,3.42,-.29,.875,0,40.5],
 [5.983,.5,.676,3.42,-.33,.846,0,41.5],
 [6.21,.679,.638,3.789,-1.31,.893,0,46.5]
]
function follow(data,h) {
  const [ex,ey,ez,tx,ty,tz,fov]=data
  return [h.x+ex,ey,h.z+ez,h.x+tx,ty,h.z+tz,fov]
}
function fly(t,b,r){
  const f=ease(6.18,6.93,t), g=ease(6.91,7.67,t)
  if(r){
    // Follow the moving ball until the camera can fit the goal and keeper.
    const cut=ease(6.635,6.985,t)
    return [mix(2.25,5.01,f)+1.1*g,1.35,10.95-.83*f,
      mix(b[0],.56,cut),mix(b[1]*.72+.18,1.3-.34*g,cut),
      mix(b[2],2.14,cut),mix(41,32,f)+2*g]
  }
  // A smooth maximum maintains a safe trailing distance as the lens
  // hands the ball off to a stationary view of the goalmouth.
  const d=b[0]+3.56-9.63
  const x=9.63+(d+Math.hypot(d,1.75))*.5+1.37*g
  const settle=ease(6.73,6.943,t)
  return [x,mix(b[1]+.42,1.55,f)+g*.38,mix(b[2]+.46,1.97,ease(6.31,6.901,t)),
    mix(b[0],.04,settle),mix(b[1]-.048,1.392-.41*g,settle),
    mix(b[2]-(x-b[0])*(.103+.068*f),1.67-.52*g,settle),mix(38,25.8,f)+g*1.12]
}
export const angles=['Broadcast','Touchline','Chase','Tactical','Orbit']
export function direct(camera,p,t,angle,orbit,shot){
  const h=runner(t), b=ballAt(t,shot), replay=p>=15
  const centre=ease(5.94,6.35,t)*(replay?1:1-ease(7.705,8.39,t))
  let view
  if(angle===0){
    if(t<(replay?6.097:6.128)) view=follow(sample(replay?slow:track,t),h)
    else if(t<(replay?9:7.72))view=fly(t,b,replay)
    else view=follow(sample([
      [7.68,-3.66,1.334,4.218,-.189,.97,.158,35.4],
      [8.77,-2.265,1.052,4.383,-.113,.885,.084,35.6],
      [9.45,-.6,.927,4.653,0,.98,.27,35.1],
      [9.978,1.256,.67,4.15,0,.733,.13,31.5],
      [11.18,1.39,.65,3.602,0,.85,.08,29.2],
      [12.4,.65,.81,3.39,0,.854,.069,29.3]
    ],t),h)
  }else if(angle===1){
    const x=mix(h.x-.61,b[0],centre)
    const z=mix(h.z,b[2],centre)
    view=[x+1.805,1.44+centre*1.2,z+6.76+centre*6.02,x,.958+.178*centre,z,29.85]
  }else if(angle===2){
    const focus=ease(6.035,6.87,t)*(replay?1:1-ease(7.42,8.45,t))
    const focusX=mix(h.x+Math.sin(h.yaw)*1.7,0,focus)
    view=[h.x-4.3*Math.sin(h.yaw)+focus*2.8,2.39+focus*1.18,
      h.z-Math.cos(h.yaw)*4.3-1.21,focusX,.85+focus*.374,
      mix(h.z+Math.cos(h.yaw)*2.59,2.38,focus),43-28.1*focus]
  }else if(angle===3){
    const x=mix(Math.max(7.4,h.x-6),4.49,centre), z=mix(h.z,0,centre)
    view=[x+1,23,z+16,x,0,z,49-15*centre]
  }else{
    const target=orbit.ball?{x:b[0],z:b[2]}:h
    const {x,z}=target, y=orbit.ball?Math.max(.42,b[1]):.92-.22*ease(9.5,9.8,t)
    const r=orbit.r*Math.cos(orbit.el)
    view=[x+r*Math.sin(orbit.az),Math.max(.19,y+orbit.r*Math.sin(orbit.el)),z+r*Math.cos(orbit.az),x,y,z,39]
  }
  let [x,y,z,tx,ty,tz,fov]=view
  const shake=angle===0?(t>6.06&&t<6.22?.016:.004):0
  camera.position.set(x,y+shake*Math.sin(p*11),z)
  camera.lookAt(tx+shake*Math.cos(p*7),ty+shake*Math.sin(p*9),tz)
  const portrait=Math.max(1,1.49/camera.aspect)
  camera.fov=Math.min(122,2*Math.atan(Math.tan(fov*Math.PI/360)*portrait)*180/Math.PI)
  camera.updateProjectionMatrix()
  return {x:tx,z:tz}
}
