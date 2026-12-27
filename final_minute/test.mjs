import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene, Vector3} from '../lib/three/build/three.module.js'
import {animateKeeper, animateRunner, makeSquads} from './src/player.mjs'
import model from './src/player.json' with {type:'json'}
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
import {clipStart,clipTime,videoTime,length as clipLength,sourceFrame,stepTime} from './src/reference.mjs'

// Both passes through the kick occur at field time 6. Use broadcast time
// to keep each one on its own source frame.
assert.equal(clipLength,17)
for(let n=0;n<510;n++){
  assert.equal(sourceFrame(n/30),n)
  assert.equal(sourceFrame(stepTime(n/30,1)),Math.min(509,n+1))
  assert.equal(sourceFrame(stepTime(n/30,-1)),Math.max(0,n-1))
}
assert.equal(sourceFrame(stepTime(17,-1)),508)
assert.equal(clipStart(600),163)
assert.equal(clipStart(17),0)
assert.equal(clipStart(12),null)
assert.equal(clipStart(NaN),null)
for(const [p,source] of [[0,163],[gap.strike,167.31],[4.465,167.465],[6.14,169.14],
                        [gap.REF,170.9],[gap.otherStrike,175.10],[gap.CLOSE,177.6],[17,180]]){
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

// Use zero-based frame numbers in the 30 fps, 854 × 480 local video.
// These measurements stay independent of the interpolated lens keys.
const ref=second.roles.ref, keeper=second.goalie
const joint=(a,name)=>a.rig[name].getWorldPosition(new Vector3())
function broadcastFrame(p){
  const t=gap.timeAt(p)
  second.update(t)
  directGap(camera,p,t,0,null,gap.standardShot,second.main,ref)
  camera.updateMatrixWorld()
}
function screenMark(v,x,y,tolerance){
  v.project(camera)
  const u=(v.x+1)*427, w=(1-v.y)*240
  assert.ok(Math.hypot(u-x,w-y)<tolerance, `Expected (${x}, ${y}), saw (${u}, ${w})`)
}
for(const [n,x,y] of [
  [20,291,405],[35,350,407],[75,536,404],[90,534,401],[105,431,385],[115,365,379],
  [129,291,366],[133,324,319],[139,388,241],[145,421,185],[155,434,136],[170,449,134],
  [185,494,147],[190,488,137],[240,472,276],[252,423,268],[260,479,276],[262,580,297],
  [266,439,289],[270,435,282],[280,584,302],[330,656,310],[345,537,356],[360,521,385],
  [363,523,393]
]){
  broadcastFrame(n/30)
  screenMark(new Vector3(...gap.ballAt(gap.timeAt(n/30))),x,y,9)
}
for(const [n,x] of [[19,672],[28,656],[43,609],[55,573],[76,456],[100,193]]){
  broadcastFrame(n/30)
  const u=(joint(ref,'pelvis').project(camera).x+1)*427
  assert.ok(Math.abs(u-x)<17,`Referee outside the tracking shot at frame ${n}`)
}
for(const [n,x,y] of [[180,591,264],[184,535,258],[202,314,240],[217,184,255],[232,113,291]]){
  broadcastFrame(n/30)
  screenMark(joint(keeper,'pelvis'),x,y,14)
}
broadcastFrame(5.64)
const facing=()=>keeper.rig.chest.getWorldDirection(new Vector3()).dot(new Vector3(-.56,0,-.83))
assert.ok(facing()<-.35 && joint(keeper,'foot.L').y<.095)
broadcastFrame(6.14)
assert.ok(joint(keeper,'hand.R').y>1.89 && joint(keeper,'hand.L').y>1.85)
assert.ok(joint(keeper,'hand.L').distanceTo(joint(keeper,'hand.R'))<.23)
screenMark(new Vector3(...gap.ballAt(gap.timeAt(6.14))),493,149,6)
broadcastFrame(6.74)
assert.ok(facing()>.6 && joint(keeper,'hand.R').y<joint(keeper,'head').y)
broadcastFrame(7.74)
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
for(let i=Math.round(gap.REF*60);i<Math.round(gap.CLOSE*60);i++){
  const p=i/60, t=gap.timeAt(p)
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

// Check the approach, both challenges, the return pass and the recovery.
const {block,chase,centre}=second.roles
for(const [n,actor,bone,x,y,tolerance] of [
  [78,chase,'pelvis',62,218,16],[100,chase,'pelvis',45,225,20],
  [120,chase,'foot.L',97,342,15],[120,block,'foot.L',692,377,13],
  [123,second.main,'foot.L',171,308,16],[123,chase,'foot.L',150,328,18],
  [121,block,'pelvis',758,248,15],[129,block,'pelvis',624,251,14],
  [129,chase,'foot.L',235,274,23],[133,block,'foot.L',377,326,16],
  [139,block,'foot.L',277,347,17],[145,block,'pelvis',287,271,14],
  [151,centre,'pelvis',703,234,20],[164,centre,'pelvis',428,237,25],
  [151,block,'pelvis',196,272,16],[165,block,'pelvis',64,292,21],
  [172,centre,'pelvis',334,241,17],[184,centre,'pelvis',227,241,24],
  [248,second.roles.press,'pelvis',278,342,18],[266,second.main,'pelvis',202,236,16],
  [268,second.main,'pelvis',299,226,18],[274,second.main,'pelvis',494,226,17],
  [306,block,'pelvis',204,146,20],[313,block,'pelvis',293,146,18],
  [335,block,'pelvis',291,214,20],[356,block,'pelvis',423,295,19],
  [363,block,'pelvis',474,325,35],[363,chase,'pelvis',656,334,16],
  [368,block,'foot.L',550,405,30],[375,block,'pelvis',551,448,20]
]){
  broadcastFrame(n/30)
  screenMark(joint(actor,bone),x,y,tolerance)
}
// Check the same camera framing against a fixed point on the head rig.
for(const [n,x,y] of [[445,707,215],[455,749,243],[470,795,193],[490,722,191],[500,636,225],[505,584,214]]){
  broadcastFrame(n/30)
  screenMark(second.main.rig.head.localToWorld(new Vector3(0,.089,.148)),x,y,16)
}
// No. 10 keeps the exported face, beard and hair in both kits.
let offset=0
const palette=Object.values(model.palette)
for(const [name,encoded] of model.parts){
  const vertices=new Int16Array(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer)
  if(/^(Portrait|Beard|Hair)/.test(name)){
    for(const actor of [main,second.main]){
      const {position,color}=actor.mesh.geometry.attributes
      for(let i=0;i<vertices.length;i+=7){
        const index=offset+i/7
        const rgb=palette[vertices[i+3]]
        for(let j=0;j<3;j++){
          assert.equal(position.array[3*index+j],Math.fround(vertices[i+j]/16000),name)
          assert.equal(color.array[3*index+j],Math.fround(rgb[j]),name)
        }
      }
    }
  }
  offset+=vertices.length/7
}
console.log('Passed the local ball, player and close-up landmarks.')
checkPitch(chase,'High block',5,7,t=>onField(chase,t,'chase',1))
checkPitch(centre,'Cover',5,7,t=>onField(centre,t,'centre',6))
// A negative angle shows the left profile. At zero he faces the low camera.
// Check the lead-in as well as the direction after the ball clears his boot.
for(const [n,expected] of [[122,-90],[129,-69],[133,-55],[139,-34],[145,-11],[148,1],[155,24]]){
  broadcastFrame(n/30)
  const sight=block.rig.head.getWorldDirection(point)
  const toward=camera.position.clone().sub(joint(block,'head'))
  const yaw=Math.atan2(sight.x*toward.z-sight.z*toward.x,
    sight.x*toward.x+sight.z*toward.z)*180/Math.PI
  assert.ok(Math.abs(yaw-expected)<7,`No. 2 faces ${yaw}° at frame ${n}`)
}
second.update(gap.DEFLECT)
assert.ok(joint(chase,'foot.L').y>gap.ballAt(gap.DEFLECT)[1]+.21)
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
// The hand is still above the grass on frame 153. It takes his weight on
// frame 156. Check the airborne phase separately from the planted palm.
const braceTime=gap.timeAt(156/30)
second.update(gap.timeAt(153/30))
assert.ok(joint(block,'hand.L').y>.14)
second.update(braceTime)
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
    if(t>=braceTime&&t<6.85)assert.ok(joint(block,'hand.L').distanceTo(palm)<.002)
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
