// A single play in field time. The broadcast revisits the strike from two angles.
import {sample, mix, clamp, ease, KICK, GOAL, HIT, radius} from './play.mjs'
export const LOW=18/30, REF=237/30, CLOSE=438/30
export const strike=4.31, otherStrike=12.10, goalTime=6.75
export const standardShot={target:3.02,height:2.036,bend:.54}
export const cuts=[LOW,REF,CLOSE]
// The opening view and both replays overlap for a few source frames.
// Map their clocks separately so that a seek can reproduce the same blend.
export const fades=[[16,18,19],[233,237,241],[436,438,440]]
const slow=[[16/30,4.507],[19/30,4.54],[1.91,5.04],[3.55,5.70],[strike,KICK],
  [4.465,6.051],[5.06,6.329],[5.48,6.517],[5.64,6.571],[5.74,6.606],[5.94,6.687],[6.04,6.722],
  [6.14,6.748],[6.34,6.793],[goalTime,GOAL],[7.04,HIT],[REF,7.232],[241/30,7.25]]
const pass=[[233,2.067],[240,2.15],[252,2.286],[260,2.386],[263,2.432],[266,2.493],[268,2.528],[269,2.54],
  [283,3.04],[298,3.54],[311,4.04],[321,4.54],[333,5.04],[353,5.7],[363,KICK]]
export function shotTime(p,view){
  if(view===0)return 8.29+.54*p
  if(view===1)return sample(slow,p,true)[0]
  if(view===2)return p<otherStrike?sample(pass,p*30)[0]:KICK+p-otherStrike
  return 9.08+(p-CLOSE)*.366
}
export const shotIndex=p=>p<LOW?0:p<REF?1:p<CLOSE?2:3
export function timeAt(p){
  return shotTime(p,shotIndex(p))
}
export const action=p=>p<LOW?'Goal':p<strike?'Approach':p<goalTime?'Strike':p<REF?'Net':
  p<8.7?'Pass':p<otherStrike?'Referee view':p<13?'Strike':p<CLOSE?'Goal':'Celebration'

const carry=[
 [1,43.86,-1.08],[2.1,41.87,-1.81],[2.38,40.79,-2.19],[2.54,40.61,-3.29],
 [2.80,39.16,-4.15],[3.04,38.21,-5.04],[3.54,35.15,-5.83],[4.04,31.94,-6.28],
 [4.54,28.63,-6.52],[4.704,27.55,-6.30],[4.86,26.58,-6.29],[5.04,25.46,-6.077],
 [5.25,24.21,-5.73],[5.48,22.98,-5.17],[5.7,21.77,-4.63],[5.88,20.91,-4.225],[6,20.31,-3.87],
 [6.28,19.232,-3.54],[6.48,18.423,-3.192],[6.9,17.11,-2.92],[7.45,15.67,-3.35],
 [7.83,15.46,-3.86],[8.29,14.59,-5.69],[8.7,13.64,-8.33],[9.41,11.81,-10.73],[10.2,11.46,-15.41]
]
function follow(points,t){
  const [x,z]=sample(points,t)
  const [a,b]=sample(points,t-.036),[c,d]=sample(points,t+.036)
  return {x,z,yaw:Math.atan2(c-a,d-b),speed:Math.hypot(c-a,d-b)/.072}
}
export function runner(t){
  const p=follow(carry,t)
  // Show the inside of the left foot to the incoming pass, then pivot
  // back towards goal. Unwrap the heading across the negative z axis.
  if(t>2.13&&t<3.04)p.yaw=mix(p.yaw,sample([[2.17,-2.39],[2.36,-3.29],
    [2.465,-3.738],[2.54,-3.974],[2.68,-3.65],[2.89,-2.48],[3.04,-2.06]],t)[0],
    ease(2.13,2.31,t)*(1-ease(2.84,3.04,t)))
  // The shoulders turn into the cut before the hips change direction.
  if(t>4.33&&t<6.3)p.yaw=mix(p.yaw,sample([[4.54,-1.85],[4.79,-1.49],[5.04,-1.095],
    [5.29,-1.012],[5.54,-1.02],[5.79,-1.126],[6,-1.21458],[6.23,-1.33]],t)[0],
    ease(4.33,4.54,t)*(1-ease(6.05,6.3,t)))
  return p
}
export const touchTimes=[2.54,3.04,3.54,4.04,4.54,5.04,KICK]
function contact(t) {
  const {x,z,yaw}=runner(t)
  const reach=t===2.54?.445:t===KICK?.486:.643, side=t===2.54?-.055:t===KICK?.135:.115
  return [t,x+reach*Math.sin(yaw)+side*Math.cos(yaw),z+reach*Math.cos(yaw)-side*Math.sin(yaw)]
}
const dribble=[[1.70,56.237,-5.02],[2.11,54.927,-5.415],...touchTimes.map(contact)]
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
    const q=clamp(dt/(b-a)), k=q+(a===5.04?.40:a===2.11?.25:.176)*q*(1-q)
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
  ref:[[1.54,44.18,2.37],[2.13,43.79,1.95],[2.64,42.82,.63],
    [3.25,40.88,-.94],[3.84,38.19,-1.53],[4.485,35.13,-2.84],
    [4.55,34.8,-3.17],[4.694,34.07,-2.995],[4.88,33.24,-2.915],[5.04,32.64,-2.67],
    [5.31,31.41,-2.85],[5.49,30.72,-2.72],[5.62,30.30,-2.74],[5.8,29.6,-2.04],
    [6,28.85,-1.91],[6.39,27.34,-1.73],[6.8,25.87,-1.9],[7.48,23.81,-2.48],[8.6,21.39,-1.68],[10,20.7,-1.51]],
  // No. 21 closes from the near side, already goal-side of the shot.
  chase:[[1,40.68,-15.31],[2.54,39.24,-14.17],[2.91,36.53,-12.71],[3.33,33.5,-10.27],[3.64,31.83,-9.19],[3.95,29.89,-9.03],[4.46,27.13,-8.76],
    [4.95,24.37,-8.44],[5.15,23.26,-7.67],[5.337,22.25,-7.095],[5.5,21.35,-6.81],
    [5.7,20.25,-5.99],[5.897,19.16,-5.56],[6,18.6,-5.337],[6.081,18.19,-4.954],[6.165,17.84,-4.816],
    [6.33,17.23,-4.686],[6.59,16.46,-3.948],[6.94,14.98,-3.34],
    [7.44,12.91,-2.61],[8.15,12.29,-1.89],[9.7,12.24,-1.73]],
  // No. 2 backpedals to the box, then lunges across the line of flight.
  block:[[1,33.52,2.89],[2.51,30.28,1.58],[3.29,27.71,-.32],[3.66,25.89,-.95],[4.08,23.76,-1.89],[4.39,22.21,-1.96],[4.78,20.62,-1.31],
    [5.06,19.72,-1.62],[5.46,18.56,-1.89],[5.62,18.18,-2.07],[5.8,17.96,-2.475],[5.898,17.996,-2.516],[5.93,18.006,-2.51],
    [6,18.10,-2.51],[DEFLECT,18.194,-2.557],[6.195,18.29,-2.286],
    [6.38,18.36,-2.15],[6.58,18.36,-2.067],[6.87,18.36,-2.067],[7.63,17.14,-1.826],[8.167,16.77,-1.72],[10,16.77,-1.72]],
  passer:[[1,58.86,-4.025],[1.76,56.65,-4.83],[2.12,55.467,-5.204],[3.11,52.7,-3.74],[4.46,41.01,4.83],[6,33.96,8.21],[9.5,18.3,9.53]],
  press:[[1.5,46.49,2.94],[2.11,45.48,-.23],[2.21,45.31,-.86],[2.3,45.11,-1.73],[2.37,45.15,-2.52],[2.46,45.31,-3.47],
    [2.68,43.059,-3.922],[3.09,42.57,-4.348],[3.54,42.17,-4.81],[5.3,36.67,-7.1],[10.3,23,-7]],
  nine:[[1.5,51.3,-2.89],[2.42,50.79,-3.18],[4.7,41,-10.84],[7.73,27,-9.21],[9.4,23,-8]],
  centre:[[1,40.6,7],[3,32.4,6.04],[4.53,24.09,1.98],[5.06,21.53,1.72],
    [5.46,19.26,1.45],[5.83,16.99,1.32],[6.12,15.48,1.44],[6.33,14.76,1.54],
    [6.54,14.19,1.6],[6.665,13.82,1.76],[6.79,13.04,2.8],[6.95,12.71,3.36],[7.48,12.08,3.99],[8.46,9.64,4.21],[10.2,9.52,3.83]],
  wing:[[1,45,9.54],[3.2,32.38,4.28],[4.46,25.54,1.24],[4.9,23.37,2.61],
    [5.7,18.89,3.74],[6,17.55,4.1],[6.2,16.67,5.64],[6.44,16.04,6.48],
    [6.68,15.34,6.48],[6.92,14.41,6.37],[7.1,13.55,6.45],[7.4,12.36,5.93],
    [8.55,9.51,5.27],[9.5,7.78,4.42]],
  support:[[1,49.6,10.46],[2.5,44.4,9.46],[4.4,34.74,3.12],[5.52,29.15,1.08],[6,26.77,.35],
    [6.4,25.38,.629],[6.74,23.93,1.04],[7.57,19.42,2.18],[8.32,16.25,.11],[8.97,14.79,-3.88],[9.45,13.87,-7.73],[10.25,12.72,-13.46]],
  far:[[1,33.72,-19.1],[3.36,28.1,-17.58],[6.1,16.88,-13],[7.55,13.38,-11.76],[8.48,12.17,-11.32],[8.85,11.57,-10.14],[9.12,10.91,-8.64],[9.51,10.53,-7.81]],
  outside:[[1,36.35,-22.3],[3.2,28.8,-21.47],[6.51,12.84,-16.27],[7.54,10.67,-13.22],[8.32,10.06,-10.14],[9.2,9.95,-11.62],[9.55,9.73,-11.91],[9.95,9.57,-12.68]]
}
// Unwrapped headings keep the players on the same shoulder as the ball
// moves behind them. A velocity heading would spin at each change of foot.
const headings={
  block:[[1,-1.74],[4.16,-1.74],[4.51,-2.04],[5.04,-2.76],[5.46,-3.45],
    [5.74,-3.68],[5.91,-3.93],[DEFLECT,-4.12],[6.24,-4.015],[6.54,-3.914],[10,-3.87]],
  chase:[[1,1.02],[3.29,1.09],[4.54,.31],[5.04,-.59],[5.34,-.942],[5.74,-.83],
    [5.94,-.42],[6.064,-.468],[6.24,-.63],[6.51,-.999],[6.89,-1.49],[7.31,-1.24],[7.96,.74],[9.71,1.59]],
  centre:[[1,-1.57],[4.75,-1.85],[5.41,-2.28],[5.84,-2.75],[6.27,-3.04],
    [6.51,-2.95],[6.95,-2.38],[7.5,-1.67],[8.95,-1.58]]
}
export function other(t,role){
  const p=follow(routes[role],t)
  if(headings[role])p.yaw=sample(headings[role],t)[0]
  if(role==='ref')p.yaw=mix(1.97,4.19,ease(1.97,2.94,t))+.60*ease(3.36,4.54,t)-.199*ease(5.24,5.67,t)+.271*ease(5.69,6.287,t)+.346*ease(6.92,7.669,t)-.401*ease(7.92,8.668,t)
  return p
}
