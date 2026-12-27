import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene, Vector3} from '../lib/three/build/three.module.js'
import {animateKeeper, animateRunner, makeSquads} from './src/player.mjs'
import {angles, direct} from './src/director.mjs'
import {ballAt, GOAL, KICK, radius, standardShot, timeAt, touchTimes} from './src/play.mjs'

const squad = makeSquads(new Scene())
const point = new Vector3()
const camera = new PerspectiveCamera(38, 16 / 9, .05, 290)

// Check the deformed left boot, including the player's world transform.
const {main, goalie} = squad
const {mesh} = main
const {skinIndex} = mesh.geometry.attributes
const boot = []
for (let i = 0; i < skinIndex.count; ++i) {
  if (mesh.skeleton.bones[skinIndex.getX(i)].name === 'foot.L') boot.push(i)
}
const contacts = touchTimes.filter(t => t >= 0)
assert.equal(contacts.length, 12)
assert.equal(contacts.at(-1), KICK)
for (const t of contacts) {
  animateRunner(main, t, 'hero', 0)
  main.root.updateMatrixWorld()
  const ball = new Vector3(...ballAt(t))
  let nearest = Infinity
  for (const i of boot) {
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    nearest = Math.min(nearest, point.distanceTo(ball))
  }
  assert.ok(Math.abs(nearest - radius) < .005, `Boot misses ball at ${t}s by ${nearest - radius} m`)
}

// Check the pitch plane through the jump, slide, dive and celebration.
function checkPitch(actor, name, start, end, pose) {
  const {mesh} = actor
  for (let frame = start * 120; frame <= end * 120; ++frame) {
    const t = frame / 120
    pose(t)
    actor.root.updateMatrixWorld()
    let lowest = Infinity
    for (let i = 0; i < mesh.geometry.attributes.position.count; ++i) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
      lowest = Math.min(lowest, point.y)
    }
    assert.ok(lowest >= -.005, `${name} below pitch at ${t}s by ${-lowest} m`)
  }
}
checkPitch(main, 'No. 10', 0, 12.35, t => animateRunner(main, t, 'hero', 0))
checkPitch(goalie, 'Keeper', 6, 9, t => animateKeeper(goalie, t))
const slider = squad.all[3]
checkPitch(slider, 'Defender', 0, 3, t => animateRunner(slider, t, 'slide', 1))

for (const p of [7.62, 24.96]) assert.equal(timeAt(p), KICK)
for (const p of [9.42, 27.5]) assert.equal(timeAt(p), GOAL)
const shots = [standardShot]
for (const target of [2.85, 3.42]) {
  for (const height of [1.88, 2.27]) {
    for (const bend of [.25, 1.9]) shots.push({target, height, bend})
  }
}
for (const shot of shots) {
  const [x, y, z] = ballAt(GOAL, shot)
  assert.equal(x, 0)
  assert.ok(Math.abs(y - shot.height) < 1e-6 && y + radius < 2.44)
  assert.ok(Math.abs(z - shot.target) < 1e-6 && Math.abs(z) + radius < 3.66)
  for (let frame = 0; frame <= 30 * 60; ++frame) {
    const p = frame / 60, t = timeAt(p)
    const ball = ballAt(t, shot)
    assert.ok(ball[1] >= radius - 1e-6, `Ball below pitch at ${p}s`)
    // The live cameras leave the net to follow the celebration.
    if (p < 15 && t > 7.69) continue
    for (let mode = 0; mode < 4; ++mode) {
      direct(camera, p, t, mode, null, shot)
      camera.updateMatrixWorld()
      point.fromArray(ball).project(camera)
      assert.ok(Math.abs(point.x) < .94 && Math.abs(point.y) < .81 && Math.abs(point.z) < 1,
        `${angles[mode]} lost the ball at ${p}s for ${JSON.stringify(shot)}`)
    }
  }
}
console.log('Passed 12 boot contacts, pitch clearance, replay timing, 9 shots and 4 tracking cameras.')

// Goal two. Both camera passes must sample identical poses and trajectories.
import * as gap from './src/gap.mjs'
import {makeGapSquads, onField, stopShot} from './src/gap-poses.mjs'
import {directGap} from './src/gap-director.mjs'
import {clipStart,clipTime,videoTime,length as clipLength} from './src/reference.mjs'

// Both passes through the kick occur at field time 6. Use broadcast time
// to keep each one on its own source frame.
assert.equal(clipLength,17)
assert.equal(clipStart(600),163)
assert.equal(clipStart(17),0)
assert.equal(clipStart(12),null)
assert.equal(clipStart(NaN),null)
for(const [p,source] of [[0,163],[gap.strike,167.31],[4.465,167.465],[6.14,169.14],
                        [gap.REF,170.86],[gap.otherStrike,175.10],[gap.CLOSE,177.59],[17,180]]){
  assert.equal(videoTime(p,clipStart(600)),source)
  assert.equal(videoTime(p,clipStart(17)),p)
  assert.ok(Math.abs(clipTime(source,163)-p)<1e-9)
  assert.equal(clipTime(p,0),p)
}
assert.equal(clipTime(162.99,163),0)
assert.equal(clipTime(180.12,163),17)
assert.equal(videoTime(-.3,163),163)
assert.equal(videoTime(17.31,163),180)
console.log('Passed the 2:43–3:00 video range, both strikes and the trimmed clip.')

const second = makeGapSquads(new Scene())
function checkTouch(actor, bone, t) {
  second.update(t)
  actor.root.updateMatrixWorld()
  const {mesh} = actor
  const {skinIndex} = mesh.geometry.attributes
  const centre = new Vector3(...gap.ballAt(t))
  let nearest = Infinity
  for (let i = 0; i < skinIndex.count; ++i) {
    if (mesh.skeleton.bones[skinIndex.getX(i)].name !== bone) continue
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    nearest = Math.min(nearest, point.distanceTo(centre))
  }
  assert.ok(Math.abs(nearest - radius) < .005, `Contact at ${t}s off by ${nearest - radius} m`)
}
checkTouch(second.roles.passer, 'foot.R', 2.11)
for (const t of gap.touchTimes) checkTouch(second.main, 'foot.L', t)
checkTouch(second.roles.block, 'foot.L', gap.DEFLECT)
checkPitch(second.main, 'Second run', 1.75, 10, t => onField(second.main, t, 'hero'))
checkPitch(second.goalie, 'Second dive', 5.85, 10, t => stopShot(second.goalie, t))
checkPitch(second.roles.block, 'Block', 5.5, 8.5, t => onField(second.roles.block, t, 'block', 2))
for (const p of [gap.strike, gap.otherStrike]) assert.ok(Math.abs(gap.timeAt(p) - KICK) < 1e-8)
for (const p of [gap.goalTime, 13]) assert.ok(Math.abs(gap.timeAt(p) - GOAL) < 1e-8)
for (const shot of [gap.standardShot, ...shots.slice(1)]) {
  const [x, y, z] = gap.ballAt(GOAL, shot)
  assert.ok(Math.abs(x) < 1e-6 && Math.abs(y - shot.height) < 1e-6 && Math.abs(z + shot.target) < 1e-6)
  for (let i = 0; i <= 17 * 60; ++i) {
    const p = i / 60, t = gap.timeAt(p)
    const ball = gap.ballAt(t, shot)
    assert.ok(ball.every(Number.isFinite) && ball[1] >= radius - 1e-6)
    if (t >= GOAL) assert.ok(Math.abs(ball[2]) + radius < 3.66)
    if (t > 7.12) continue
    for (const mode of [0, 1, 2, 3, 5]) {
      if (t < gap.touchTimes[0] && mode !== 0 && mode !== 5) continue
      directGap(camera, p, t, mode, null, shot)
      camera.updateMatrixWorld()
      point.fromArray(ball).project(camera)
      assert.ok(Math.abs(point.x) < .95 && Math.abs(point.y) < .95 && Math.abs(point.z) < 1,
        `Camera ${mode} missed the ball at ${p}s`)
    }
  }
}
for (let i = 0; i <= 144; ++i) {
  const p = gap.CLOSE + i / 60, t = gap.timeAt(p)
  onField(second.main, t, 'hero')
  directGap(camera, p, t, 0, null, gap.standardShot, second.main)
  camera.updateMatrixWorld()
  second.main.rig.head.localToWorld(point.set(0, .159, .035)).project(camera)
  assert.ok(Math.abs(point.x) < .8 && Math.abs(point.y) < .65, `Head out of view at ${p}s`)
}
console.log('Passed the pass, 7 touches, deflection, dive, 9 shot paths, 5 cameras and final close-up.')

// Compare the low camera to sampled positions in the 873 by 491 replay.
const ref=second.roles.ref, keeper=second.goalie
const joint=(a,name)=>a.rig[name].getWorldPosition(new Vector3())
function lowFrame(p){
  const t=gap.timeAt(p)
  second.update(t)
  directGap(camera,p,t,0,null,gap.standardShot,second.main,ref)
  camera.updateMatrixWorld()
}
function screenMark(v,x,y,tolerance){
  v.project(camera)
  const u=(v.x+1)*436.5, w=(1-v.y)*245.5
  assert.ok(Math.hypot(u-x,w-y)<tolerance, `Expected (${x}, ${y}), saw (${u}, ${w})`)
}
for(const [p,x] of [[.62,710],[.94,698],[1.43,648],[1.85,598],[2.55,477],[3.025,331],[3.34,199]]){
  lowFrame(p)
  const u=(joint(ref,'pelvis').project(camera).x+1)*436.5
  assert.ok(Math.abs(u-x)<17,`Referee at ${p}s is outside the tracking shot`)
}
for(const [p,x,y] of [[5.64,820,304],[6.14,543,273],[6.74,314,264],[7.24,178,277],[7.74,109,321]]){
  lowFrame(p)
  screenMark(joint(keeper,'pelvis'),x,y,14)
}
lowFrame(5.64)
const facing=()=>keeper.rig.chest.getWorldDirection(new Vector3()).dot(new Vector3(-.56,0,-.83))
assert.ok(facing()<-.35 && joint(keeper,'foot.L').y<.095)
lowFrame(6.14)
assert.ok(joint(keeper,'hand.R').y>1.89 && joint(keeper,'hand.L').y>1.85)
assert.ok(joint(keeper,'hand.L').distanceTo(joint(keeper,'hand.R'))<.23)
screenMark(new Vector3(...gap.ballAt(gap.timeAt(6.14))),512,155,8)
lowFrame(6.74)
assert.ok(facing()>.6 && joint(keeper,'hand.R').y<joint(keeper,'head').y)
lowFrame(7.74)
assert.ok(joint(keeper,'foot.L').y>joint(keeper,'pelvis').y)
assert.ok(joint(keeper,'foot.L').distanceTo(joint(keeper,'foot.R'))>1.24)
assert.ok(joint(keeper,'hand.L').y<.3 && joint(keeper,'hand.R').y<.56)

// Check the full glove surface and make sure the boots pass at different
// depths even when they overlap in the tracking shot.
const gloves=[]
const keepMesh=keeper.mesh
for(let i=0;i<keepMesh.geometry.attributes.skinIndex.count;i++){
  const index=keepMesh.geometry.attributes.skinIndex.getX(i)
  if(/^(hand|thumb|index|middle|ring|little)/.test(keepMesh.skeleton.bones[index].name))gloves.push(i)
}
let clearance=Infinity
for(let i=0;i<=120;i++){
  const t=6.6+i/360
  stopShot(keeper,t)
  keeper.root.updateMatrixWorld()
  const centre=new Vector3(...gap.ballAt(t))
  for(const index of gloves){
    keepMesh.getVertexPosition(index,point).applyMatrix4(keepMesh.matrixWorld)
    clearance=Math.min(clearance,point.distanceTo(centre)-radius)
  }
  for(const bone of ['foot','shin']){
    const span=joint(keeper,bone+'.R').distanceTo(joint(keeper,bone+'.L'))
    assert.ok(span>.15,`Keeper's ${bone} bones cross at ${t}s`)
  }
}
assert.ok(clearance>.012 && clearance<.095,`Glove clearance is ${clearance} m`)
stopShot(keeper,gap.timeAt(gap.REF-.001))
keeper.root.updateMatrixWorld()
for(let i=0;i<keepMesh.geometry.attributes.position.count;i++){
  keepMesh.getVertexPosition(i,point).applyMatrix4(keepMesh.matrixWorld)
  assert.ok(point.y>.012,'Keeper lands before the camera cuts away')
}
stopShot(keeper,gap.timeAt(14.45))
for(const leg of keeper.limbs)assert.ok(leg.shin.getWorldPosition(point).y<.075)

// A supporting boot stays still while the opposite knee swings through.
checkPitch(ref,'Referee',1.75,8.5,t=>onField(ref,t,'ref'))
for(const [i,t] of [4.778,5.115,5.478,5.857].entries()){
  const name=i%2?'foot.R':'foot.L'
  onField(ref,t,'ref')
  const plant=joint(ref,name)
  assert.ok(plant.y<.096)
  for(const dt of [-.033,.033]){
    onField(ref,t+dt,'ref')
    assert.ok(joint(ref,name).distanceTo(plant)<.002,`Referee slides at ${t+dt}s`)
  }
}
for(let i=0;i<403;i++){
  const p=gap.REF+i/60, t=gap.timeAt(p)
  onField(ref,t,'ref')
  directGap(camera,p,t,0,null,gap.standardShot,second.main,ref)
  camera.updateMatrixWorld()
  const eye=ref.rig.head.localToWorld(new Vector3(0,.179,.13))
  assert.ok(eye.distanceTo(camera.position)<1e-5)
  const block=gap.other(t,'block')
  assert.ok(Math.hypot(eye.x-block.x,eye.z-block.z)>.8)
  if(t<7.12){
    point.fromArray(gap.ballAt(t)).project(camera)
    assert.ok(Math.abs(point.x)<.95 && Math.abs(point.y)<.95 && Math.abs(point.z)<1)
  }
}
console.log(`Passed the keeper turn, split and landing, ${(clearance*100).toFixed(1)} cm glove clearance, referee foot plants and eye camera.`)
for(let i=0;i<=64;i++){
  const t=6.7+i/60
  stopShot(keeper,t)
  directGap(camera,t+6.1,t,1,null,gap.standardShot)
  camera.updateMatrixWorld()
  for(const name of ['head','foot.L','foot.R','hand.L','hand.R']){
    const pt=joint(keeper,name).project(camera)
    assert.ok(Math.abs(pt.x)<.93 && Math.abs(pt.y)<.93, `Touchline lost ${name} at ${t}s`)
  }
}

// Both angles use the same field trajectories. Compare landmarks in the
// 873 by 491 reference at the approach, the challenge and the recovery.
const {block,chase,centre}=second.roles
for(const [p,actor,bone,x,y,tolerance] of [
  [2.62,chase,'pelvis',68,247,20],[3.34,chase,'pelvis',54,250,20],
  [4.05,block,'pelvis',750,269,32],[4.31,block,'pelvis',620,275,22],
  [4.31,chase,'foot.L',227,298,32],[4.465,chase,'foot.L',222,285,33],
  [4.62,block,'foot.L',274,367,21],[4.84,block,'pelvis',272,299,24],
  [5.06,centre,'pelvis',687,253,30],[5.48,centre,'pelvis',425,256,25],
  [5.48,block,'pelvis',62,308,22],[5.74,block,'pelvis',40,300,31],
  [5.74,centre,'pelvis',330,258,20],[6.14,centre,'pelvis',226,265,22],
  [8.28,second.roles.press,'pelvis',270,349,26],[9.94,block,'pelvis',135,167,32],
  [11.16,block,'pelvis',305,219,20],[11.89,block,'pelvis',450,315,24],
  [12.1,block,'pelvis',502,346,24],[12.1,chase,'pelvis',690,350,24],
  [12.28,block,'pelvis',541,393,18],[12.5,block,'pelvis',570,478,19]
]){
  lowFrame(p)
  screenMark(joint(actor,bone),x,y,tolerance)
}
checkPitch(chase,'High block',5,7,t=>onField(chase,t,'chase',1))
checkPitch(centre,'Cover',5,7,t=>onField(centre,t,'centre',6))
second.update(gap.DEFLECT)
assert.ok(joint(chase,'foot.L').y>gap.ballAt(gap.DEFLECT)[1]+.21)
assert.ok(block.rig.head.getWorldDirection(point).x>.65)
// No. 2 turns past the low camera to follow the shot over his shoulder.
let facingX=block.rig.head.getWorldDirection(point).x
for(let i=1;i<=30;i++){
  second.update(gap.DEFLECT+i/120)
  const nextX=block.rig.head.getWorldDirection(point).x
  assert.ok(nextX<=facingX+.005 && nextX>facingX-.15,'Head turn reversed or snapped')
  facingX=nextX
}
assert.ok(facingX<-.95)
second.update(6.32)
const plant=joint(chase,'foot.L')
for(const t of [6.296,6.35]){
  second.update(t)
  assert.ok(joint(chase,'foot.L').distanceTo(plant)<.002)
}
second.update(6.4)
const palm=joint(block,'hand.L')
assert.ok(palm.y<.1)
for(const shot of [gap.standardShot,...shots.slice(1)]){
  for(let i=0;i<=70;i++){
    const t=6.34+i/120
    second.update(t,shot)
    const ball=new Vector3(...gap.ballAt(t,shot))
    for(const a of [block,chase,centre]){
      const eyes=a.rig.head.localToWorld(new Vector3(0,.15,.04))
      const sight=ball.clone().sub(eyes).normalize()
      assert.ok(a.rig.head.getWorldDirection(point).dot(sight)>.99,`Lost the shot at ${t}s`)
    }
    if(t<6.85)assert.ok(joint(block,'hand.L').distanceTo(palm)<.002)
  }
}
console.log('Passed both challenges, the supporting hand and foot, and three defenders tracking nine shots.')

// Check local rotation, including the transition off planted feet. Fixed
// segment lengths alone cannot detect an inverted hip or a flipping knee.
const rad=Math.PI/180
let previous
for(let i=0;i<=8*240;i++){
  const t=1.75+i/240
  stopShot(keeper,t)
  const pelvis=keeper.rig.pelvis.quaternion
  assert.ok(2*Math.acos(Math.abs(pelvis.w))<44*rad)
  const joints=[pelvis]
  for(const {s,thigh,shin} of keeper.limbs){
    const {x,y,z}=thigh.rotation
    assert.ok(x>=-92*rad && x<=23*rad && Math.abs(y)<=38*rad)
    assert.ok(z*s>=-10*rad && z*s<=47*rad)
    assert.ok(shin.rotation.x>=5*rad && shin.rotation.x<=115*rad)
    assert.equal(shin.rotation.y,0)
    assert.equal(shin.rotation.z,0)
    joints.push(thigh.quaternion,shin.quaternion)
  }
  if(previous)joints.forEach((q,j)=>{
    assert.ok(q.angleTo(previous[j])<5*rad,`Keeper joint ${j} snapped at ${t}s`)
  })
  previous=joints.map(q=>q.clone())
}
console.log('Passed keeper pelvis, hip and knee limits at 240 samples per second.')
