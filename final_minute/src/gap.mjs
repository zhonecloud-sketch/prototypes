// A single play in field time. The broadcast revisits the strike from two angles.
import {sample, mix, clamp, ease, KICK, GOAL, HIT, radius} from './play.mjs'
export const LOW=.36, REF=7.86, CLOSE=14.59
export const strike=4.31, otherStrike=12.10, goalTime=6.75
export const standardShot={target:3.02,height:2.036,bend:.54}
export const cuts=[LOW,REF,CLOSE]
const slow=[[LOW,4.485],[.5,4.54],[1.86,5.04],[3.55,5.70],[strike,KICK],
  [4.465,6.051],[5.06,6.329],[5.48,6.543],[5.74,6.635],[5.94,6.705],[6.04,6.731],
  [6.14,6.748],[6.34,6.793],[goalTime,GOAL],[7.04,HIT],[REF,7.232]]
export function timeAt(p){
  if(p<LOW)return 8.29+.54*p
  if(p<REF)return sample(slow,p,true)[0]
  if(p<CLOSE)return KICK+p-otherStrike
  return 9.08+(p-CLOSE)*.366
}
export const action=p=>p<LOW?'Goal':p<strike?'Approach':p<goalTime?'Strike':p<REF?'Net':
  p<8.7?'Pass':p<otherStrike?'Referee view':p<13?'Strike':p<CLOSE?'Goal':'Celebration'

const carry=[
 [1,43.86,-1.08],[2.1,42.07,-1.79],[2.54,40.61,-3.29],
 [3.04,38.21,-5.04],[3.54,35.15,-5.83],[4.04,31.94,-6.28],
 [4.54,28.63,-6.52],[4.81,26.85,-6.424],[5.04,25.46,-6.077],
 [5.48,22.98,-5.024],[5.78,21.35,-4.324],[6,20.31,-3.87],
 [6.28,19.232,-3.56],[6.48,18.423,-3.573],[6.9,17.11,-3.45],[7.45,15.67,-3.35],
 [7.83,14.61,-3.67],[8.32,13.155,-4.82],[8.7,12.5,-6.73],[9.41,11.81,-10.73],[10.2,11.46,-15.41]
]
function follow(points,t){
  const [x,z]=sample(points,t)
  const [a,b]=sample(points,t-.036),[c,d]=sample(points,t+.036)
  return {x,z,yaw:Math.atan2(c-a,d-b),speed:Math.hypot(c-a,d-b)/.072}
}
export const runner=t=>follow(carry,t)
export const touchTimes=[2.54,3.04,3.54,4.04,4.54,5.04,KICK]
function contact(t) {
  const {x,z,yaw}=runner(t)
  const reach=t===2.54?.445:t===KICK?.486:.643, side=t===2.54?-.055:t===KICK?.135:.115
  return [t,x+reach*Math.sin(yaw)+side*Math.cos(yaw),z+reach*Math.cos(yaw)-side*Math.sin(yaw)]
}
const dribble=[[1.70,50.237,-1.07],[2.11,48.927,-1.465],...touchTimes.map(contact)]
const [,startX,startZ]=dribble.at(-1)
export const DEFLECT=6.051
// The boot takes a little pace off the shot and changes the lateral velocity.
// Solve from the selected point on the plane of the goal in every replay.
function fly(t,{target,height,bend}) {
  const dt=t-KICK, dtHit=DEFLECT-KICK, dtGoal=GOAL-KICK
  const age=Math.max(0,t-DEFLECT), remaining=dtGoal-dtHit
  const f=age/remaining, u=dt/dtGoal
  // The glancing touch flattens the arc slightly. Preserve the contact
  // and the chosen goal height while changing the clearance at the gloves.
  const lift=.534*age*(remaining-age)
  const y=radius+(height-radius)*u+4.905*dt*(dtGoal-dt)+.63*(age-u*remaining)-lift
  const x=startX*(1-u)+1.74*(age-u*remaining)
  const z=startZ+4.02*Math.min(dt,dtHit)+(-target-startZ-4.02*dtHit)*f+4*bend*f*(1-f)
  return [x,y,t>GOAL?Math.max(-3.54,z):z]
}
export function ballAt(t,shot=standardShot){
  if(t<KICK){
    let i=0
    while(dribble[i+1][0]<t)i++
    const [a,x,z]=dribble[i], [b,u,v]=dribble[i+1], dt=Math.max(0,t-a)
    const q=clamp(dt/(b-a)), k=q+(a===5.04?.40:.176)*q*(1-q)
    const airtime=a===2.11?.32:.16
    const h=4.905*dt*Math.max(0,airtime-dt)
    return [mix(x,u,k),radius+h,mix(z,v,k)]
  }
  if(t<HIT)return fly(t,shot)
  const [x0,y0,z0]=fly(HIT,shot), dt=t-HIT
  const dx=(1-Math.exp(-34*dt))*Math.exp(-9*dt)
  const bounce=(Math.sqrt(1.81**2+19.62*(y0-radius))-1.81)/9.81
  let y=y0-1.81*dt-4.905*dt*dt
  if(dt>bounce) {
    let v=(1.81+9.81*bounce)*.403, d=dt-bounce
    while(v>.08 && d>2*v/9.81){d-=2*v/9.81;v*=.44}
    y=radius+Math.max(0,v*d-4.905*d*d)
  }
  return [x0-1.14*dx+1.19*(1-Math.exp(-1.63*dt)),y,z0+5.31*(1-Math.exp(-1.239*dt))]
}
export function ballSpin(t) {
  return t<KICK?(ballAt(t)[0]-startX)/radius:29*(Math.min(t,HIT)-KICK)+3.9*(1-Math.exp(-4*Math.max(0,t-HIT)))
}
// The referee follows left of the ball before the shot. His eye position is
// shared between the sideline lens and the wide camera on the return pass.
const routes={
  ref:[[1.54,44.18,2.37],[2.13,43.79,1.95],[2.64,42.72,.59],
    [3.25,39.48,-1.44],[4.04,34.31,-3.15],[4.54,31.52,-3.67],
    [4.88,29.94,-3.565],[5.085,29.01,-3.65],[5.35,27.81,-3.478],
    [5.52,27.04,-3.432],[5.69,26.23,-3.764],[6,24.93,-3.554],
    [6.8,21.93,-2.964],[7.48,20.315,-2.39],[8.6,18.71,-1.162],[10,18.36,-1.036]],
  chase:[[1,32,-14.6],[3.1,30,-13],[4.04,29.84,-10.45],[4.54,28.51,-9.23],
    [5.04,26.26,-7.29],[5.5,23.93,-5.63],[6,21.01,-4.655],[6.32,19.32,-4.414],
    [6.88,17.99,-4.83],[7.76,17.40,-5.22],[9.7,17.31,-5.28]],
  block:[[1,33.52,2.89],[2.51,30.28,2.51],[3.74,24.65,.99],[4.93,20.08,.018],
    [5.52,18.27,-.97],[5.84,18.045,-1.888],[6,18.10,-2.377],
    [6.051,18.194,-2.557],[6.29,18.53,-2.715],[6.6,18.71,-2.78],[10,18.71,-2.78]],
  passer:[[1,52.86,-.075],[1.76,50.65,-.88],[2.12,49.467,-1.254],[3.11,46.7,.21],[6,33.96,1.46],[9.5,18.3,3.2]],
  press:[[1.5,45.79,.85],[1.95,46.41,.25],[2.26,47.20,-1.64],[3.09,46.87,-5.34],[5.3,34.37,-7.1],[9.6,23,-7]],
  nine:[[1.5,52.07,-5.19],[2.42,50.79,-6.74],[4.7,41,-10.84],[7.73,27,-9.21],[9.4,23,-8]],
  centre:[[1,40.6,7],[3,32.4,8.6],[4.53,24.09,6.53],[5.23,20.67,5.11],[6,16.45,3.76],
    [6.88,12.11,3.34],[7.84,9.21,3.17],[9.3,8.84,3.09]],
  wing:[[1,45,9.54],[3.2,31.1,11.51],[4.9,21.63,8.27],[6.1,15.4,6.19],[7.1,10.56,5.76],
    [8.55,8.37,5.27],[9.5,7.78,4.42]],
  support:[[1,49.6,10.46],[2.5,44.4,9.46],[4.4,34.74,5.95],[6,25.65,1.88],
    [6.74,22.5,1.4],[7.57,18.79,.27],[8.42,15.86,-2.22],[9.45,13,-6.5]],
  far:[[1,33.72,-19.1],[3.36,28.1,-17.58],[6.1,16.88,-13],[7.55,13.38,-11.32],[9.3,10.5,-10.29]],
  outside:[[1,36.35,-22.3],[3.2,28.8,-21.47],[6.51,12.84,-16.27],[7.54,10.67,-13.22],[8.32,10.06,-10.47],[9.45,11.27,-7.46]]
}
export function other(t,role){
  const p=follow(routes[role],t)
  if(role==='block')p.yaw=mix(-1.74,-4.12,ease(4.23,5.826,t))+.57*ease(6.27,7.1,t)
  if(role==='ref')p.yaw=mix(1.97,4.19,ease(1.97,2.94,t))+.60*ease(3.36,4.54,t)-.199*ease(5.24,5.67,t)+.271*ease(5.69,6.287,t)+.346*ease(6.92,7.669,t)-.401*ease(7.92,8.668,t)
  if(role==='chase')p.yaw=mix(1.02,-1.16,ease(3.66,4.95,t))+1.33*ease(7,8,t)
  if(role==='centre')p.yaw=mix(p.yaw,2.49,ease(5.51,6.14,t))-3.96*ease(6.19,7.38,t)
  return p
}
