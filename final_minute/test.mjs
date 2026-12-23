import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene, Vector3} from '../lib/three.module.js'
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
