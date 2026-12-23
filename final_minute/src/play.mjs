// All coordinates are metres. The attack runs towards x = 0. +z is the left wing.
export const TAU = 2 * Math.PI
export const clamp = (v,lo=0,hi=1) => Math.max(lo, Math.min(hi,v))
export const mix = (a,b,k) => a+(b-a)*k
export function ease(a,b,t) { const u=clamp((t-a)/(b-a)); return u*u*(3-2*u) }
export function pulse(t,a,b,c,d) { return ease(a,b,t)*(1-ease(c,d,t)) }
export function sample(keys,t,linear=false) {
  const n=keys.length-1
  if (t<=keys[0][0]) return keys[0].slice(1)
  if (t>=keys[n][0]) return keys[n].slice(1)
  let i=0
  while(t>keys[i+1][0]) i++
  const p=keys[Math.max(i-1,0)], a=keys[i], b=keys[i+1], q=keys[Math.min(i+2,n)]
  const d=b[0]-a[0], u=(t-a[0])/d, out=[]
  for(let j=1;j<a.length;j++){
    if(linear) out.push(mix(a[j],b[j],u))
    else{
      const v0=b[j]===a[j]?0:d*(b[j]-p[j])/(b[0]-p[0]), v1=b[j]===a[j]?0:d*(q[j]-a[j])/(q[0]-a[0])
      out.push(mix(a[j],b[j],u*u*(3-2*u))+u*(1-u)*(v0*(1-u)-v1*u))
    }
  }
  return out
}
// The same field simulation is sampled by both the broadcast and the replay.
// Extra screen time during the hurdle and the shot keeps the contact frames legible.
export const live = [[0,0],[.95,.95],[1.4,1.19],[2.75,1.69],[3.23,2.03],
  [6.91,5.71],[7.62,6],[7.98,6.16],[9.42,6.9],[9.85,7.2],[15,12.35]]
export const replay = [[15,.46],[16.45,1.04],[17.6,1.41],[18.6,1.84],
  [19.9,2.69],[20.85,3.25],[22.96,5.14],[23.95,5.74],[24.96,6],
  [25.8,6.22],[27.5,6.9],[28.18,7.1],[30,8.25]]
export const timeAt = p => sample(p<15?live:replay,p,true)[0]
export const KICK=6, GOAL=6.9, HIT=6.966
const line = [
  [-1,60.7,6.45],[0,55.1,6.5],[1.04,49.25,6.28],[1.8,45.12,6.06],
  [2.52,40.85,6.05],[2.9,38.82,6.37],[3.15,37.68,6.31],[3.43,36.38,5.38],
  [3.94,33.17,4.36],[4.32,30.88,4.23],[4.85,27.65,4.97],
  [5.36,24.55,4.76],[5.78,22.17,4.31],[6,21.13,4.11],
  [6.26,20.18,3.82],[6.75,18.16,3.79],[7.25,16.19,4.43],
  [7.95,13.48,7.26],[8.66,11.68,11.19],[9.4,10.5,15.1],
  [10,9.8,18.1],[10.6,9.51,19.57],[11.04,9.47,19.8],[13,9.47,19.8]
]
export function runner(t) {
  const [x,z]=sample(line,t)
  const [xa,za]=sample(line,Math.min(10.72,t)-.09),[xb,zb]=sample(line,Math.min(10.72,t)+.09)
  return { x,z, yaw:Math.atan2(xb-xa,zb-za), speed:Math.hypot(xb-xa,zb-za)/.18 }
}
export const touchTimes=[-.46,.04,.54,1.04,2.04,2.54,3.04,3.54,4.04,4.54,5.04,5.54,6]
function touch(t){
  const {x,z,yaw}=runner(t), forward=t===6?.486:.643, side=t===6?.135:.115
  return [t,x+forward*Math.sin(yaw)+side*Math.cos(yaw),z+forward*Math.cos(yaw)-side*Math.sin(yaw)]
}
export const touches=touchTimes.map(touch)
const [,sx,sz]=touches.at(-1)
export const radius=.112
export const standardShot={target:3.04, height:2.085, bend:1.24}
export function ballAt(t, shot=standardShot){
  if(t<KICK){
    let i=0
    while(touches[i+1][0]<t) i++
    const [a,x,z]=touches[i], [b,x2,z2]=touches[i+1], u=clamp((t-a)/(b-a))
    let h=0
    if(a===1.04){
      // The scoop clears the outstretched leg. The next two bounces lose height.
      const dt=t-a, flight=.82
      h=dt<=flight?4.905*dt*(flight-dt):4.905*(dt-flight)*(.18-dt+flight)
    }else{
      const dt=t-a, dur=i%3===2?.255:.18
      h=dt<dur?4.905*dt*(dur-dt):.008*Math.abs(Math.sin((dt-dur)*25))*Math.max(0,1-(dt-dur)*4)
    }
    const f=u+.21*u*(1-u)
    return [mix(x,x2,f),radius+h,mix(z,z2,f)]
  }
  const {target,height,bend}=shot
  if(t<HIT){
    const u=(t-KICK)/(GOAL-KICK)
    return [sx*(1-u),radius+(height-radius)*u+4.905*.9*.9*u*(1-u),
      sz+(target-sz)*u+4*bend*u*(1-u)]
  }
  const dt=t-HIT, depth=1.513
  const edge=target-(bend*4+sz-target)*.073333-4*bend*.073333**2
  const top=height+(height-radius)*.073333-4.905*.9*.9*.073333*1.073333
  const wave=(1-Math.exp(-34*dt))*Math.exp(-9*dt)
  const bounce=(Math.sqrt(1.9**2+19.62*(top-radius))-1.9)/9.81
  let y=top-1.9*dt-4.905*dt*dt
  if (dt>bounce) {
    let v=(1.9+9.81*bounce)*.49, d=dt-bounce
    while(v>.08 && d>2*v/9.81){d-=2*v/9.81;v*=.47}
    y=radius+Math.max(0,v*d-4.905*d*d)
  }
  return [-depth-1.02*wave+.97*(1-Math.exp(-1.9*dt)),y,edge-.64*(1-Math.exp(-4*dt))]
}
export function ballSpin(t) {
  if(t<=KICK) return (ballAt(t)[0]-sx)/radius
  const dt=Math.min(HIT-KICK,t-KICK)
  return 31*dt+Math.max(0,1-Math.exp(-3*(t-HIT)))*3.75
}
// Position paths for the other runners. The first fullback shadows the striker.
export const routes={
  chase:[[-1,61.82,5.97],[0,56.647,6.06],[1.45,49.765,5.02],[2.4,44.97,4.8],
    [3.2,40.05,5.07],[4.8,30.15,3.1],[6.05,23.6,2.82],[7.4,18.77,1.89],[8.1,18.02,1.79],[13,18.02,1.79]],
  slide:[[-1,39.7,8.98],[.52,44.45,7.85],[.88,45.52,7.43],[1.25,46.41,6.96],
    [1.53,46.99,6.72],[1.99,47.46,6.63],[2.28,47.52,6.6],[13,47.52,6.6]],
  block:[[-1,31.7,4.8],[1.7,33.3,5.42],[2.55,34.67,5.9],[3.22,35.8,6.61],
    [3.65,36.18,7.1],[4.15,35.1,7.0],[6,25.78,5.69],[7.4,21.5,5.6],[8,21.3,5.6],[13,21.3,5.6]],
  centre:[[-1,24,-1.9],[2,25.5,.27],[3.6,26.7,2.41],[4.77,26.61,3.57],
    [5.42,24.92,3.32],[6.6,19.56,1.76],[7.4,18.6,1.5],[13,18.6,1.5]],
  last:[[-1,20,-1],[3.8,17.95,-1.75],[5.7,15.2,.06],[6.4,14.21,1.78],[7.1,13.1,1.95],[7.8,12.67,1.85],[13,12.67,1.85]],
  wide:[[-1,50,-6.6],[3,27,-6.37],[6,10.45,-5.62],[7.7,8.1,-2.09],[10,9,8.4],[12.7,10.42,18.28]],
  mark:[[-1,48.1,-7.74],[3,25.9,-7.3],[6.31,9.99,-6.69],[7.64,7.34,-4.72],[8,7.12,-4.44],[13,7.12,-4.44]],
  mid:[[-1,57,-11.86],[2,40,-10.3],[6.6,15.7,-8.84],[8.1,12.8,-5.76],[12.7,7.65,17.9]],
  far:[[-1,34,-14.15],[3,20,-12],[6.3,8,-10.45],[7.6,5.7,-8],[13,5.7,-8]]
}
export function other(t,name) {
  const path=routes[name], [x,z]=sample(path,t)
  const [x0,z0]=sample(path,t-.07), [x1,z1]=sample(path,t+.07)
  let yaw=Math.atan2(x1-x0,z1-z0)
  const speed=Math.hypot(x1-x0,z1-z0)/.14
  const h=runner(t), facing=Math.atan2(h.x-x,h.z-z)
  if(name==='slide') yaw=mix(1.95,2.26,ease(.55,1.41,t))
  else if(name==='block') yaw=mix(1.74,4.83,ease(3.11,4.1,t))
  else if(name==='centre') yaw=mix(1.29,-1.41,ease(4.12,5.18,t))
  else if(name==='last') yaw=mix(1.31,-1.24,ease(5.8,6.72,t))
  else if(speed<.5) yaw=t>6?-1.65:facing
  // The centre back brakes inside, leaving a lane for the pursuing fullback.
  return {x,z: name==='centre'?z-.97*ease(6.68,7.5,t):z,yaw,speed}
}
