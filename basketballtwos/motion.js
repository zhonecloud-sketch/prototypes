// Times are in seconds. Y is up and the basket is at the negative Z end.
// One continuous, seekable pose function drives both the game and the lab.
function createHoops(T) {
  const { sin, cos, atan2, PI, hypot, floor, min, max, abs, sqrt } = Math,
    TAU = 2 * PI
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
    R = 0.165,
    H = V(0, 3.05, -3.8),
    Y = V(0, 1, 0)
  const clamp = (t, a = 0, b = 1) => min(b, max(a, t)),
    mix = (a, b, t) => a + (b - a) * t
  const s = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    ramp = (t, a, b) => s((t - a) / (b - a))
  const envelope = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d))
  const arc = (t) => 4 * clamp(t) * (1 - clamp(t))
  const face = (p, q) => atan2(q.x - p.x, q.z - p.z),
    delta = (a, b) => atan2(sin(b - a), cos(b - a))
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z)
  const point = (p, x, y, z) =>
    V(x, y, z)
      .applyAxisAngle(Y, p.yaw)
      .add(V(p.x, p.jump, p.z))
  const local = (p, v) =>
    v
      .clone()
      .sub(V(p.x, p.jump, p.z))
      .applyAxisAngle(Y, -p.yaw)
  function flight(a, b, u, duration) {
    return a
      .clone()
      .lerp(b, clamp(u))
      .addScaledVector(Y, 4.905 * duration ** 2 * clamp(u) * (1 - clamp(u)))
  }
  const library = [
    [
      'Ball handling',
      ['dribble', 'Dribble', 'Push through the top of the ball. Keep the free arm out and the knees soft.'],
      ['cross', 'Crossover', 'Plant wide, drop the hips and push the ball across the body below the knees.'],
    ],
    [
      'Hand changes',
      [
        'behind',
        'Behind the back',
        'Take the ball around the hip. Meet it behind the waist with the opposite hand and bring it forward.',
      ],
      [
        'wrap',
        'Back dribble',
        'Push down behind the hips. Receive the bounce with the opposite hand, shielding the ball with the body.',
      ],
      [
        'through',
        'Front to back',
        'Plant wide and bend at the hips. Bounce through the legs from the front to the opposite hand behind you.',
      ],
      [
        'reverse',
        'Back to front',
        'Reach around the outside hip. Bounce from behind through the legs to the opposite hand in front.',
      ],
    ],
    [
      'Passing & catching',
      [
        'pass',
        'Chest pass',
        'Step through and extend both elbows. The receiver meets the ball with two hands.',
      ],
      ['bounce', 'Bounce pass', 'Aim for the floor about two thirds of the way to the receiver.'],
      ['catch', 'Catch', 'Show both palms, absorb the pass and tuck the ball into a ready position.'],
    ],
    [
      'Shooting',
      ['shot', 'Jump shot', 'Sink into the gather, extend through the legs and snap the wrist near the top.'],
      ['free', 'Free throw', 'Set the feet at the stripe. Extend the knees without leaving the floor.'],
    ],
    [
      'Finishing',
      ['layup', 'Layup', 'Take two steps, lift the inside knee and guide the ball up to the glass.'],
      ['dunk', 'Slam dunk', 'Load on the last step, reach over the rim and drive the ball down.'],
    ],
    [
      'Defense',
      [
        'shuffle',
        'Defensive shuffle',
        'Stay low. Lead with the outside foot, then slide the other foot in without crossing.',
      ],
      ['block', 'Block', 'Time the jump to the release. Reach across the flight path and deflect the ball.'],
    ],
    [
      'Contesting possession',
      [
        'rebound',
        'Rebound',
        'Box out, track the miss and meet the ball high with both hands. Land wide and secure it.',
      ],
      [
        'steal',
        'Steal',
        'Attack the exposed dribble, tip the ball forward and accelerate into the recovery.',
      ],
    ],
    [
      'After the play',
      ['cheer', 'Celebration', 'Spring from both feet, punch the air and settle back into balance.'],
      [
        'recover',
        'Recovery',
        'Absorb the landing through the hips and knees. Widen the feet and reset the hands.',
      ],
    ],
  ]
  const moves = Object.fromEntries(
    library.flatMap(([_, ...list]) => list.map(([id, name, hint]) => [id, { id, name, hint }]))
  )
  function lineup(owner = 0, sign = 1, inside = false) {
    const pts = []
    const a = owner,
      b = a ^ 1,
      d = a ^ 2,
      e = d ^ 1
    pts[a] = V(sign * 2.65, 0, inside ? 0.36 : 3.24)
    pts[b] = V(-sign * 4.5, 0, 0.75)
    pts[d] = V(sign * 2.12, 0, inside ? -0.98 : 1.73)
    pts[e] = V(-sign * 3.36, 0, -0.15)
    return {
      pts,
      yaws: pts.map((p, i) => face(p, i === d ? pts[a] : i === e ? pts[b] : H)),
      owner,
      hand: -sign,
      beat: 0,
    }
  }
  function motion(id, pos, yaw, beat, run, def, dx, dz) {
    const wave = sin(beat),
      pace = cos(beat)
    const p = {
      id,
      x: pos.x,
      z: pos.z,
      jump: 0,
      yaw,
      hip: 0.863 - 0.09 * def + sin(beat * 0.52 + id) * 0.014 + 0.045 * run * abs(wave),
      tilt: 0.12 + 0.12 * def + run * 0.105,
      twist: 0.13 * wave * run,
      lean: 0,
      look: 0,
      nod: 0,
      hands: [],
      feet: [],
      pitch: [],
      turn: [],
    }
    const lateral = dx * cos(yaw) - dz * sin(yaw),
      along = dx * sin(yaw) + dz * cos(yaw)
    for (const k of [-1, 1]) {
      const swing = k * wave * run
      const rise = max(0, k * pace) * run
      const spread = def ? 0.335 : 0.223
      p.feet.push(
        V(
          k * spread + lateral * swing * (def ? 0.15 : 0.205),
          0.211 + rise * (def ? 0.085 : 0.18),
          k * 0.069 + along * swing * 0.365 - rise * 0.09
        )
      )
      p.pitch.push(rise * 0.58)
      p.turn.push(k * (def ? 0.24 : 0.13))
      p.hands.push(
        def
          ? V(k * (0.803 + 0.075 * wave), 1.22 + 0.18 * k * pace, 0.35)
          : V(k * 0.405, 1.02 + 0.135 * run - 0.135 * swing, 0.335 - 0.32 * along * swing)
      )
    }
    return p
  }
  function hand(p, k, v, w = 1) {
    p.hands[k > 0 ? 1 : 0].lerp(v, clamp(w))
  }
  function settle(p, f) {
    p.hip -= 0.154 * f
    p.tilt += 0.21 * f
    p.feet.forEach((v, i) => (v.x += (i ? 1 : -1) * 0.055 * f))
  }
  function tuck(p, k) {
    return V(k * 0.438, 1.07, 0.442)
  }
  function grip(p, v, w = 1, shoot = 0) {
    for (const k of [-1, 1]) {
      const dominant = k === shoot
      hand(p, k, v.clone().add(dominant ? V(0.034 * k, -0.124, -0.088) : V(0.147 * k, -0.02, -0.038)), w)
    }
  }
  function hold(p, k, wt = 1) {
    hand(p, k, tuck(p, k).add(V(k * 0.036, 0.14, -0.04)), wt)
    hand(p, -k, V(-k * 0.49, 1.17, 0.44), wt)
  }
  function hops(p, t, start, end, height, k = 0) {
    const f = arc((t - start) / (end - start))
    p.jump = f * height
    p.hip += 0.052 * f
    p.tilt -= 0.14 * f
    p.feet.forEach((v, i) => {
      const raised = (i ? 1 : -1) === k
      v.lerp(V((i ? 1 : -1) * 0.19, raised ? 0.72 : 0.315, raised ? 0.34 : k ? -0.36 : -0.155), f)
      p.pitch[i] += f * (raised ? 0.24 : 0.58)
    })
  }
  function bounce(p, k, u, change = false, low = 0) {
    const h = abs(2 * u - 1),
      side = change ? mix(k, -k, ramp(u, 0.03, 0.97)) : k
    const ball = V(
      side * mix(0.455, 0.56, h),
      mix(R, 1.07, 1 - (1 - h) ** 2) - low * 0.15 * h * (1 - h) * 3,
      0.442 + (change ? 0.25 : 0.105) * (1 - h)
    )
    if (change) ball.x = side * 0.5
    ball.x = mix(ball.x, side * 0.438, ramp(h, 0.55, 1))
    const push = s((0.4 - min(u, 1 - u)) / 0.4)
    const f = change ? ramp(u, 0.29, 0.71) : 0
    for (const a of [-1, 1]) {
      const w = a === k ? 1 - f : f
      const lift = clamp((ball.y - 0.56) / 0.49)
      const raised = V(a * (0.46 + 0.08 * h), 1.07 + 0.15 * push, 0.54).lerp(
        V(a * 0.49, 1.17, 0.44),
        ramp(h, 0.64, 1)
      )
      const track = V(
        mix(a * 0.28, ball.x + 0.035 * a, lift),
        max(0.825 - low * 0.12, ball.y + 0.134),
        ball.z - 0.045
      )
      hand(p, a, raised.lerp(track, w))
    }
    return point(p, ball.x, ball.y, ball.z)
  }
  function liftArms(p, w, spread = 0.39) {
    for (const k of [-1, 1]) hand(p, k, V(k * spread, 2.225, 0.32), w)
  }
  function celebrate(p, t) {
    const up = envelope(t, 0, 0.36, 1.31, 1.78)
    settle(p, envelope(t, 0, 0.14, 0.16, 0.31) + envelope(t, 0.76, 0.88, 0.91, 1.1))
    hops(p, t, 0.18, 0.83, 0.52)
    p.twist += 0.23 * sin(7 * t) * up
    p.lean += 0.11 * sin(6 * t) * up
    p.nod = -0.25 * up
    for (const k of [-1, 1])
      hand(p, k, V(k * (0.54 + 0.12 * sin(t * 8)), 2.02 + k * 0.25 * sin(9 * t), 0.25), up)
  }
  function absorb(p, t, amount = 1) {
    const bend = envelope(t, 0.19, 0.47, 0.62, 1.37) * amount
    settle(p, bend * 1.47)
    p.nod = 0.27 * bend
    for (const k of [-1, 1]) hand(p, k, V(k * 0.36, 0.635, 0.438), bend)
  }
  function recover(p, t, contest = false) {
    if (!contest) hops(p, t, -0.31, 0.37, 0.62)
    absorb(p, t, contest ? 0.741 : 1)
    if (!contest) liftArms(p, 1 - ramp(t, 0.01, 0.36))
  }
  const exchanges = ['behind', 'wrap', 'through', 'reverse']
  // Ball and palms use the same local trajectory. Keep both shoes planted
  // outside the flight lane while the bounce crosses below the hips.
  function exchange(p, k, id, u) {
    const wrap = id === 'wrap',
      behind = wrap || id === 'behind',
      direction = id === 'reverse' ? -1 : 1
    const crouch = envelope(u, 0.035, 0.334, 0.697, 0.982)
    const change = ramp(u, 0.25, 0.75)
    settle(p, crouch * (behind ? 0.48 : 1.027))
    p.tilt -= crouch * (behind ? 0.16 : 0.094)
    p.twist += k * 0.405 * (1 - 2 * change) * crouch * (behind ? 1 : -direction)
    p.lean += k * 0.159 * crouch * (2 * change - 1)
    p.nod += crouch * (behind ? -0.054 : 0.162)
    for (const s of [-1, 1]) {
      const j = s === 1 ? 1 : 0
      p.feet[j].lerp(
        V(s * (behind ? 0.292 : 0.461), 0.211, s * k * direction * (behind ? 0.125 : -0.175)),
        crouch
      )
      p.turn[j] += s * 0.123 * crouch
    }
    const out = tuck(p, k),
      end = tuck(p, -k)
    let v
    if (id === 'behind') {
      // A direct wrap, with two palms cupping the ball at the small of the back.
      const a = PI * ramp(u, 0.144, 0.856)
      v = V(k * 0.53 * cos(a), 0.971 - 0.071 * sin(a), 0.075 - 0.484 * sin(a))
      v.lerp(out, 1 - ramp(u, 0, 0.165))
      v.lerp(end, ramp(u, 0.835, 1))
      for (const s of [-1, 1]) {
        const carry = s === k ? 1 - ramp(u, 0.504, 0.761) : ramp(u, 0.239, 0.496)
        const reach = envelope(u, 0.105, 0.404, 0.596, 0.895)
        const idle = V(s * 0.52, 1.127, 0.42).lerp(V(s * 0.515, 1.068, -0.229), reach)
        const palm = v.clone().add(V(0.149 * s, 0.021, 0.008))
        palm.lerp(tuck(p, s).add(V(0.036 * s, 0.14, -0.04)), 1 - crouch)
        hand(p, s, idle.lerp(palm, carry))
      }
    } else {
      const pre = behind ? -0.341 : 0.479 * direction
      const post = behind ? -0.341 : -0.479 * direction
      const depart = V(k * (behind ? 0.575 : 0.296), 0.909, pre)
      const receive = V(-k * (behind ? 0.575 : 0.296), 0.909, post)
      const floor = V(0, R, behind ? -0.473 : 0)
      const travel = (j, vec, z, w) => {
        if (z > 0) return tuck(p, j).lerp(vec, w)
        // Swing well around the outside hip before the low pass.
        return V(j * 0.582, 1.011, 0.036).lerp(
          w < 0.45 ? tuck(p, j) : vec,
          w < 0.45 ? 1 - ramp(w, 0, 0.45) : ramp(w, 0.45, 1)
        )
      }
      v =
        u < 0.265
          ? travel(k, depart, pre, u / 0.265)
          : u < 0.5
            ? flight(depart, floor, (u - 0.265) / 0.235, 0.305)
            : u < 0.735
              ? flight(floor, receive, (u - 0.5) / 0.235, 0.305)
              : travel(-k, receive, post, (1 - u) / 0.265)
      for (const s of [-1, 1]) {
        const send = s === k
        const weight = send ? 1 - ramp(u, 0.287, 0.485) : ramp(u, 0.515, 0.713)
        const wait = (send ? depart : receive).clone().add(V(s * 0.078, 0.08, 0))
        const rest = V(s * 0.49, 1.17, 0.44).lerp(wait, crouch)
        const target = v.clone().add(V(s * 0.036, 0.139, mix(0.047, -0.04, ramp(v.z, -0.13, 0.13))))
        target.y = max(0.704, target.y)
        hand(p, s, rest.lerp(target, weight))
      }
    }
    return point(p, v.x, v.y, v.z)
  }

  function clip(S, id, opt = {}) {
    const swap = exchanges.includes(id)
    const a = S.owner,
      b = a ^ 1,
      d = a ^ 2,
      e = d ^ 1,
      k = S.hand
    const from = S.pts,
      to = from.map((p) => p.clone()),
      startYaw = S.yaws.slice(),
      endYaw = S.yaws.slice()
    const pass = ['pass', 'bounce', 'catch'].includes(id),
      bank = id === 'layup',
      jam = id === 'dunk',
      finish = bank || jam,
      free = id === 'free'
    const shot = finish || free || ['shot', 'block', 'rebound'].includes(id)
    const block = id === 'block',
      miss = block || id === 'rebound' || opt.miss,
      solo = ['cheer', 'recover'].includes(id),
      steal = id === 'steal'
    const board = opt.offensive ? b : e
    const subject = id === 'catch' ? b : block || steal || id === 'shuffle' ? d : id === 'rebound' ? board : a
    const sign = from[a].x > 0 ? 1 : -1
    const axis = V().subVectors(from[a], H).setY(0).normalize()
    const side = V(-axis.z, 0, axis.x)
    const lane = (n, h = 0) => V(0, 0, H.z).addScaledVector(axis, n).addScaledVector(side, h)
    let time = 1.8,
      owner = a,
      last = k,
      marks = [],
      events = [],
      release = 0,
      reach = 0,
      arrive = 0,
      land = 0,
      flightTime = 0,
      ground = 0,
      leap = 0,
      cycles = 3
    let releaseBall, target, carom, contest, glance
    const pts = !finish && !free && dist(from[a], H) > 6.3 ? 2 : 1
    function mark(...pairs) {
      marks = pairs
    }
    if (pass) {
      owner = b
      last = -k
      release = 0.505
      flightTime = clamp(dist(from[a], from[b]) / (id === 'bounce' ? 8.8 : 11.2), 0.4, 1)
      arrive = release + flightTime
      time = arrive + 0.61
      endYaw[a] = face(from[a], from[b])
      endYaw[b] = face(from[b], from[a])
      mark([0, 'Gather'], [0.26, 'Step'], [release, 'Release'], [arrive, 'Catch'], [arrive + 0.23, 'Tuck'])
      if (id === 'bounce') {
        ground = release + flightTime * 0.61
        marks.splice(3, 0, [ground, 'Bounce'])
      }
      if (!opt.lab) {
        to[d].lerp(from[a], 0.16)
        to[e].lerp(from[b], 0.18)
      }
    } else if (shot) {
      const runup = finish ? clamp((dist(from[a], H) - 1.86) / 4.55, 0.55, 1.55) : 0
      leap = finish ? runup + 0.3 : free ? 1.02 : 0.51
      release = leap + (free ? 0.08 : jam ? 0.414 : bank ? 0.354 : 0.305)
      land = leap + (finish ? 0.89 : 0.715)
      if (finish) to[a] = lane(jam ? 0.388 : 0.78, -k * 0.228)
      const power = jam ? 1.389 : bank ? 0.884 : free ? 0 : 0.638
      const drive = (t) =>
        finish ? mix(0, 1, 1 - (1 - clamp(t / (leap + (jam ? 0.637 : 0.721)))) ** 1.49) : 0
      const firePos = from[a]
        .clone()
        .lerp(to[a], drive(release))
        .addScaledVector(side, 0.849 * sign * sin(PI * drive(release)) ** 2)
      endYaw[a] = face(firePos, H)
      const ballHeight = jam ? 1.981 : bank ? 2.11 : 2.219
      const releaseY = free ? 0 : power * arc((release - leap) / (land - leap))
      releaseBall = point(
        { ...firePos, yaw: endYaw[a], jump: releaseY },
        jam ? 0 : k * (bank ? 0.281 : 0.177),
        ballHeight,
        jam ? dist(firePos, H) : bank ? 0.66 : 0.502
      )
      flightTime = jam ? 0.175 : bank ? 0.62 : clamp(0.56 + dist(firePos, H) * 0.114, 0.8, 1.42)
      if (block) flightTime = 0.162
      arrive = release + flightTime
      target = H.clone()
      if (miss && !block) target.addScaledVector(axis, 0.277).addScaledVector(Y, 0.118)
      if (bank) glance = V(sign * 0.18, 3.47, H.z - 0.245)
      if (block) {
        target.copy(releaseBall).addScaledVector(axis, -0.68).addScaledVector(Y, 0.379)
        to[d] = target
          .clone()
          .setY(0)
          .addScaledVector(axis, -0.442)
          .addScaledVector(side, -k * 0.231)
      } else if (finish) to[d] = lane(1.17, -sign * 1.49)
      else if (!free) to[d] = lane(max(0.94, dist(from[a], H) - 1.31), -0.42 * k)
      if (!free) {
        const offset = block ? max(2.32, dist(from[a], H) - 0.6) : 1.59
        const drift = block ? sign * 1.52 : sign * 1.28
        to[board] = lane(offset, drift)
        to[board].x = clamp(to[board].x, -6.38, 6.38)
        to[board].z = max(-4.59, to[board].z)
        to[board ^ 2] = lane(2.56, sign * 2.37)
      }
      endYaw[d] = face(to[d], from[a])
      for (const j of [b, e]) endYaw[j] = face(to[j], block ? target : H)
      reach = arrive + (block ? 0.58 : 0.815)
      contest = block ? arrive : release + 0.126
      const catcher = to[board]
      carom = point({ ...catcher, yaw: endYaw[board], jump: 0.76 }, 0, 2.105, 0.48)
      owner = miss ? board : d
      last = -k
      time = miss ? reach + 0.695 : arrive + 1.46
      ground = arrive + 0.704
      mark(
        [0, finish ? 'Approach' : free ? 'Set feet' : 'Gather'],
        [free ? 0.513 : max(0.215, leap - 0.27), finish ? 'Two steps' : 'Load'],
        [free ? leap - 0.17 : leap, free ? 'Extend' : 'Takeoff'],
        [release, jam ? 'Slam' : 'Release'],
        [arrive, block ? 'Block' : miss ? 'Rim' : 'Basket']
      )
      if (miss) marks.push([reach, 'Rebound'], [reach + 0.437, 'Land'])
      else marks.push([max(arrive + 0.24, land + 0.08), 'Reset'])
      cycles = max(1, Math.round((leap - 0.388) / 0.48))
      opt.drive = drive
      opt.power = power
    } else if (solo) {
      time = id === 'recover' ? 2.26 : 1.85
      mark(
        ...(id === 'cheer'
          ? [
              [0, 'Load'],
              [0.18, 'Jump'],
              [0.51, 'Fist pump'],
              [0.86, 'Land'],
              [1.4, 'Settle'],
            ]
          : [
              [0, 'Load'],
              [0.512, 'Descend'],
              [0.882, 'Land'],
              [1.068, 'Absorb'],
              [1.66, 'Reset'],
            ])
      )
    } else if (steal) {
      time = 1.61
      owner = d
      last = k
      to[a] = from[a].clone().addScaledVector(axis, -0.74)
      to[d] = from[a]
        .clone()
        .addScaledVector(axis, 0.45)
        .addScaledVector(side, k * 1.03)
      endYaw[a] = face(from[a], H)
      endYaw[d] = endYaw[a] + PI
      mark([0, 'Read'], [0.344, 'Lunge'], [0.659, 'Tip'], [0.94, 'Bounce'], [1.215, 'Collect'])
    } else {
      if (swap) {
        time = id === 'behind' ? 1.48 : 1.36
        last = -k
        mark(
          [0, 'Ready'],
          [time * 0.265, 'Reach'],
          [time * 0.5, id === 'behind' ? 'Transfer' : 'Bounce'],
          [time * 0.735, 'Receive']
        )
        if (!opt.lab) to[a].addScaledVector(axis, -0.48).addScaledVector(side, -k * 0.391)
      } else if (id === 'cross') {
        time = 1.254
        last = -k
        cycles = 2
        to[a].addScaledVector(side, -k * 1.49).addScaledVector(axis, -0.674)
        mark([0, 'Set up'], [0.455, 'Plant'], [0.814, 'Switch'], [1.073, 'Drive'])
      } else {
        cycles = opt.long ? 5 : opt.lab ? 4 : 3
        time = 0.568 * cycles
        if (id === 'shuffle') {
          mark([0, 'Load'], [time * 0.23, 'Slide'], [time * 0.52, 'Reverse'], [time * 0.8, 'Close'])
        } else {
          if (!opt.lab) to[a].addScaledVector(axis, -1.53)
          mark(
            ...Array.from({ length: cycles }, (_, j) => [((j + 0.5) * time) / cycles, 'Bounce ' + (j + 1)])
          )
          marks.unshift([0, 'Push'])
        }
      }
      if (opt.dest) to[a].copy(opt.dest)
      to[a].x = clamp(to[a].x, -6.61, 6.61)
      to[a].z = clamp(to[a].z, -4.63, 4.89)
      if (!opt.lab) {
        const n = to[a]
          .clone()
          .sub(V(0, 0, H.z))
          .normalize()
        to[d] = to[a]
          .clone()
          .addScaledVector(n, -1.52)
          .addScaledVector(side, k * 0.48)
        const cut = V(-sign * (abs(from[b].x) > 3.9 ? 2.93 : 4.42), 0, from[b].z > 1.31 ? -0.4 : 1.74)
        if (dist(cut, to[a]) > 2) to[b].copy(cut)
        to[e] = to[b]
          .clone()
          .lerp(V(0, 0, H.z), 0.274)
          .addScaledVector(side, -sign * 0.51)
      }
      endYaw[a] = opt.lab ? startYaw[a] : face(to[a], H)
      endYaw[b] = face(to[b], to[a])
      endYaw[d] = face(to[d], to[a])
      endYaw[e] = face(to[e], to[b])
    }
    function desired(i, q) {
      const p = from[i].clone()
      let f = shot
        ? i === a
          ? finish
            ? opt.drive(q)
            : 0
          : ramp(q, 0, i === d ? contest - 0.227 : reach - 0.433)
        : ramp(q, 0, time)
      if (steal) f = i === d ? ramp(q, 0.08, 1.046) : ramp(q, 0, 0.83)
      if (id === 'cross' && i === a) f = ramp(q, 0.489, time)
      if (swap && i === a) f = ramp(q, time * 0.616, time)
      if (opt.lab && id === 'dribble') p.addScaledVector(axis, -0.614 * sin(PI * clamp(q / time)) ** 2)
      p.lerp(to[i], f)
      if (shot && finish && i === a) p.addScaledVector(side, 0.849 * sign * sin(PI * f) ** 2)
      if (id === 'shuffle' && (i === d || i === a))
        p.addScaledVector(side, (i === d ? 1.215 : 1.391) * sin(TAU * clamp(q / time)) ** 3)
      if (id === 'cross' && i === a)
        p.addScaledVector(opt.lab ? V(-1, 0, 0) : side, k * 0.37 * envelope(q, 0.02, 0.496, 0.518, 0.929))
      if (pass && i === a)
        p.addScaledVector(
          from[b].clone().sub(from[a]).normalize(),
          0.149 * envelope(q, 0.1, 0.49, 0.78, time)
        )
      if (steal && i === d) {
        const anchor = from[a]
          .clone()
          .addScaledVector(axis, -1.733)
          .addScaledVector(side, k * 1.095)
        p.lerp(anchor, envelope(q, 0.084, 0.592, 0.667, 1.1))
      }
      return p
    }
    // Give each player floor space without moving the ball, the receiving
    // hands, or the point of a block. Relax adjacent samples together so each
    // route bends around other players instead of jumping on contact.
    const steps = Math.ceil(time * 24)
    const lanes = Array.from({ length: steps + 1 }, (_, n) =>
      from.map((_, i) => desired(i, (n * time) / steps))
    )
    const fixed = (i, q) =>
      i === a ||
      (pass && i === b) ||
      (steal && i === d) ||
      (shot && ((i === board && q >= reach - 0.445) || (block && i === d && q >= contest - 0.182)))
    const pairings = [
      [a, d],
      [a, e],
      [a, b],
      [d, e],
      [b, e],
      [b, d],
    ]
    if (!opt.lab)
      for (let rep = 0; rep < 22; rep++) {
        for (let n = 1; n <= steps; n++) {
          const path = lanes[n],
            q = (time * n) / steps
          if (n < steps && rep < 19)
            for (let j = 0; j < 4; j++) {
              if (fixed(j, q)) continue
              const p = path[j]
              p.lerp(lanes[n - 1][j].clone().lerp(lanes[n + 1][j], 0.5), 0.569)
            }
          for (const [i, j] of pairings) {
            const a = path[i],
              b = path[j],
              length = dist(a, b)
            const gap = (rep < 17 ? 1.02 : 0.978) - length
            if (gap <= 0) continue
            const f = fixed(i, q),
              g = fixed(j, q)
            if (f && g) continue
            let v = V().subVectors(a, b)
            if (length < 0.001) v.set(1, 0, 0)
            v.setLength(gap / (f || g ? 1 : 2))
            if (!f) a.add(v)
            if (!g) b.sub(v)
          }
        }
      }
    function path(i, q) {
      if (opt.lab || fixed(i, q)) return desired(i, q)
      const x = clamp(q / time) * steps,
        l = min(steps - 1, Math.floor(x))
      return lanes[l][i].clone().lerp(lanes[l + 1][i], x - l)
    }
    const at = (t) => {
      t = clamp(t, 0, time)
      const u = t / time
      function figure(i, q) {
        const pos = path(i, q),
          vel = path(i, q + 0.009)
            .sub(path(i, q - 0.009))
            .multiplyScalar(1 / 0.018)
        const speed = vel.length(),
          unit = vel.normalize(),
          def = i >> 1 !== a >> 1
        let yaw = startYaw[i] + delta(startYaw[i], endYaw[i]) * ramp(q, 0, pass ? 0.332 : 0.414)
        let stride = clamp(speed / 2.55),
          beat = S.beat + q * 4 + dist(pos, from[i]) * 3.43
        if (shot && i === a && finish) beat = PI * 0.49 + (q - leap) * 12.33
        if (
          !opt.lab &&
          !def &&
          !steal &&
          !(shot && i === a) &&
          !pass &&
          speed > 1.3 &&
          id !== 'shuffle' &&
          id !== 'cross'
        ) {
          let dir = atan2(unit.x, unit.z)
          yaw += 1.083 * sin(dir - yaw) * ramp(speed, 1.3, 3.8)
        }
        const p = motion(i, pos, yaw, beat, stride, def && !free && !solo, unit.x, unit.z)
        if (free && i !== a) {
          p.hip += 0.018
          p.tilt += 0.04
        }
        return p
      }
      const actors = from.map((_, i) => figure(i, t)),
        A = actors[a],
        B = actors[b],
        D = actors[d],
        E = actors[e],
        C = actors[board]
      let ball = null,
        focus = a,
        basket = 0,
        label = moves[id].name
      if (pass) {
        const recv = figure(b, arrive),
          fire = figure(a, release)
        const start = point(fire, 0, 1.37, 0.872),
          end = point(recv, 0, 1.37, 0.797)
        const q = ramp(t, 0.025, 0.258),
          w = ramp(t, 0.258, release)
        A.twist -= k * 0.12 * w
        const v = tuck(A, k)
          .lerp(V(0, 1.317, 0.564), q)
          .lerp(V(0, 1.37, 0.872), w)
        hold(A, k)
        grip(A, v, q * (1 - ramp(t, release + 0.091, release + 0.419)))
        for (const h of [-1, 1])
          hand(B, h, V(h * 0.147, 1.35, 0.759), envelope(t, 0.02, release, arrive, arrive + 0.31))
        if (t <= release) ball = point(A, v.x, v.y, v.z)
        else if (t < arrive) {
          if (id === 'bounce') {
            const floor = start.clone().lerp(end, 0.615).setY(R)
            ball =
              t < ground
                ? flight(start, floor, (t - release) / (ground - release), ground - release)
                : flight(floor, end, (t - ground) / (arrive - ground), arrive - ground)
          } else ball = flight(start, end, (t - release) / flightTime, flightTime * 0.66)
        } else {
          focus = b
          label = 'Catch'
          const pull = ramp(t, arrive, arrive + 0.242),
            ready = ramp(t, arrive + 0.19, time)
          const holdAt = V(0, 1.37, 0.797)
            .lerp(V(0, 1.182, 0.516), pull)
            .lerp(tuck(B, last), ready)
          settle(B, 0.52 * envelope(t, arrive, arrive + 0.226, arrive + 0.245, time))
          grip(B, holdAt)
          hold(B, last, ready)
          ball = point(B, holdAt.x, holdAt.y, holdAt.z)
        }
      } else if (solo) {
        if (id === 'cheer') celebrate(A, t)
        else {
          settle(A, envelope(t, 0, 0.113, 0.154, 0.233))
          recover(A, t - 0.512)
          if (t < 0.202) {
            const r = ramp(t, 0, 0.202)
            for (let j = 0; j < 2; j++) A.hands[j].lerp(V(j ? 0.405 : -0.405, 1.02, 0.335), 1 - r)
          }
        }
      } else if (steal) {
        const swipe = figure(a, 0.659),
          pick = figure(d, 1.215)
        const tip = point(swipe, k * 0.524, 0.899, 0.567)
        const floor = point(pick, k * 0.356, R, -0.16)
        const take = point(pick, k * 0.438, 1.07, 0.442)
        if (t < 0.659) {
          ball = bounce(A, k, t / 0.806)
          ball.lerp(tip, ramp(t, 0.546, 0.659))
        } else {
          focus = d
          ball =
            t < 0.94
              ? flight(tip, floor, (t - 0.659) / 0.281, 0.281)
              : t < 1.215
                ? flight(floor, take, (t - 0.94) / 0.275, 0.275)
                : point(D, k * 0.438, 1.07, 0.442)
          const recoil = ramp(t, 0.659, 0.961)
          if (t < 0.961) {
            const frozen = figure(a, 0.659)
            bounce(frozen, k, 0.659 / 0.806)
            for (let j = 0; j < 2; j++) A.hands[j].lerp(frozen.hands[j], 1 - recoil)
          }
          hand(A, k, V(k * 0.61, 0.796, 0.562), envelope(t, 0.659, 0.82, 0.925, 1.145))
        }
        settle(D, 1.16 * envelope(t, 0.214, 0.576, 0.796, 1.235))
        settle(A, envelope(t, 0.578, 0.936, 1.032, 1.37))
        D.lean = -0.284 * k * envelope(t, 0.164, 0.61, 0.68, 1.095)
        hand(D, k, local(D, tip).add(V(k * -0.037, 0.071, -0.135)), envelope(t, 0.308, 0.64, 0.698, 0.962))
        hold(D, k, ramp(t, 0.918, 1.215))
      } else if (shot) {
        const gather = leap - (finish ? 0.388 : free ? 0.519 : 0.51)
        const lift = ramp(t, gather + 0.105, leap + 0.14)
        const stretch = ramp(t, leap - 0.043, release)
        const load = envelope(t, gather, leap - 0.158, leap - 0.114, leap + 0.094)
        settle(
          A,
          load + (free ? 0 : 0.925 * envelope(t, land - 0.127, land + 0.083, land + 0.092, land + 0.39))
        )
        if (!free) hops(A, t, leap, land, opt.power, finish ? k : 0)
        A.nod = -0.29 * envelope(t, gather, leap, arrive, arrive + 0.45)
        A.tilt += lift * (1 - ramp(t, release, land)) * (jam ? 0.114 : -0.087)
        if (t < gather) {
          ball = bounce(A, k, ((t / gather) * cycles) % 1)
        } else {
          const v = tuck(A, k)
            .lerp(V(k * 0.162, 1.018, 0.587), ramp(t, gather, gather + 0.129))
            .lerp(V(k * (finish ? 0.417 : 0.21), finish ? 1.719 : 1.911, 0.614), lift)
            .lerp(
              V(
                jam ? 0 : k * (bank ? 0.281 : 0.177),
                jam ? 1.981 : bank ? 2.11 : 2.219,
                jam ? dist(A, H) : bank ? 0.66 : 0.502
              ),
              stretch
            )
          hold(A, k)
          const follow = ramp(t, release, release + 0.194)
          const reachWeight = 1 - ramp(t, release + 0.186, release + 0.62)
          grip(A, v, ramp(t, gather, gather + 0.146) * reachWeight, k)
          if (jam) {
            // Roll the wrist over the top of the ball before driving it down.
            const palm = v.clone().add(V(k * 0.033, 0.078, -0.142))
            hand(A, k, palm, stretch * reachWeight)
          }
          hand(A, k, V(k * 0.22, jam ? 1.67 : 2.078, jam ? 0.658 : 0.645), follow * reachWeight)
          hand(A, -k, V(-k * 0.635, finish ? 1.38 : 1.791, 0.368), stretch * reachWeight)
          if (t <= release) ball = point(A, v.x, v.y, v.z)
          else if (t <= arrive) {
            const f = (t - release) / flightTime
            ball =
              bank && !miss
                ? f < 0.706
                  ? flight(releaseBall, glance, f / 0.706, flightTime * 0.706)
                  : flight(glance, H, (f - 0.706) / 0.294, flightTime * 0.294)
                : flight(releaseBall, target, f, flightTime)
          }
        }
        if (!free) {
          const up = envelope(t, contest - 0.421, contest - 0.106, contest + 0.063, contest + 0.396)
          const ht = block ? max(0.41, target.y - 2.094) : finish ? 0.365 : 0.523
          hops(D, t, contest - 0.396, contest + 0.396, ht)
          settle(D, 0.82 * envelope(t, contest - 0.65, contest - 0.481, contest - 0.462, contest - 0.33))
          recover(D, t - contest - 0.026, true)
          liftArms(D, up, 0.489)
          if (block) hand(D, -k, local(D, target).add(V(0, 0, -0.146)), up)
          D.nod = -0.26 * up
          for (const j of [b, e])
            actors[j].nod = -0.31 * envelope(t, release - 0.21, release + 0.163, arrive, reach)
        }
        if (miss) {
          const up = envelope(t, reach - 0.425, reach - 0.112, reach, reach + 0.324)
          const landAt = reach + 0.401
          hops(C, t, reach - 0.393, landAt, 0.76)
          settle(
            C,
            0.989 *
              (envelope(t, reach - 0.62, reach - 0.49, reach - 0.452, reach - 0.301) +
                envelope(t, landAt - 0.147, landAt + 0.031, landAt + 0.043, time))
          )
          liftArms(C, up)
          const v = V(0, 2.105, 0.48)
            .lerp(V(0, 1.259, 0.59), ramp(t, reach + 0.01, reach + 0.331))
            .lerp(tuck(C, last), ramp(t, reach + 0.36, time))
          grip(C, v, ramp(t, reach - 0.202, reach))
          hold(C, last, ramp(t, reach + 0.409, time))
          if (t > arrive) {
            focus = block && t < arrive + 0.332 ? d : board
            label = focus === d ? 'Blocked!' : 'Rebound'
            ball =
              t < reach
                ? flight(target, carom, (t - arrive) / (reach - arrive), reach - arrive)
                : point(C, v.x, v.y, v.z)
          }
        } else if (t > arrive) {
          basket = 1
          label = '+' + (free ? 1 : pts) + '  ·  ' + moves[id].name
          const dt = t - arrive,
            drift = V(0.865 * sign, 0, 0.501)
          ball = H.clone().addScaledVector(drift, dt * dt * 0.834)
          ball.y =
            dt < 0.704
              ? mix(H.y, R, dt / 0.704) + 0.6078 * arc(dt / 0.704)
              : dt < 1.227
                ? R + 0.618 * arc((dt - 0.704) / 0.523)
                : R + 0.213 * arc((dt - 1.227) / 0.292)
          if (!opt.lab) {
            celebrate(B, dt * 1.19)
            const after = max(0.283, land - arrive + 0.243)
            if (dt >= after) celebrate(A, ((dt - after) * 1.824) / (1.46 - after))
          }
        }
      } else if (swap) {
        ball = exchange(A, k, id, u)
      } else {
        const crossing = id === 'cross' && t > 0.418
        const q = id === 'cross' ? (crossing ? (t - 0.418) / (time - 0.418) : t / 0.418) : (u * cycles) % 1
        const dip = id === 'cross' ? envelope(t, 0.178, 0.493, 0.876, 1.233) : 0.36
        settle(A, dip)
        A.lean = -k * (id === 'cross' ? 0.264 * dip * (1 - 2 * ramp(t, 0.445, 1.01)) : 0.081)
        A.twist += k * 0.129 * sin(TAU * q)
        ball = bounce(A, k, q, crossing, dip)
        if (id === 'shuffle') {
          D.lean = 0.176 * sin(TAU * u)
          D.hip -= 0.054
        }
      }
      if (ball) {
        for (const p of actors) {
          const r = dist(p, ball)
          const following = ramp(r, 0.68, 1.82)
          const sight = delta(p.yaw, face(p, ball))
          p.look += clamp(sight, -0.56, 0.56) * following * (1 - ramp(abs(sight), 1.75, PI))
          p.nod += clamp(atan2(1.72 + p.jump - ball.y, r), -0.28, 0.24) * following * 0.61
        }
      }
      if (!opt.lab) {
        if ((block || id === 'rebound') && t < arrive) label = 'Jump shot'
        if (steal && t < 0.603) label = 'Dribble'

        if (shot && !free && t > contest + 0.382 && t < min(contest + 0.787, arrive)) label = 'Recovery'
        if (t > arrive && basket && t > arrive + 0.78) label = 'Celebration'
      }
      return {
        actors,
        ball,
        basket,
        focus,
        label,
        subject,
        spin: t * (pass ? 6 : shot ? 8 : 10),
        net: basket ? sin((t - arrive) * 17) * Math.exp(-4 * (t - arrive)) : 0,
      }
    }
    const end = at(time)
    const next = {
      owner,
      hand: last,
      beat: S.beat + time * 4,
      pts: end.actors.map((p) => V(p.x, 0, p.z)),
      yaws: end.actors.map((p) => p.yaw),
    }
    if (free) events.push([(leap - 0.519) / 2, 'floor'])
    if (shot)
      events.push(
        [release, 'release'],
        [arrive, block ? 'tip' : miss ? 'rim' : 'net'],
        [miss ? reach : ground, miss ? 'tip' : 'floor']
      )
    if (pass) events.push([release, 'tip'], [arrive, 'tip'])
    if (id === 'bounce') events.push([ground, 'floor'])
    if (steal) events.push([0.403, 'floor'], [0.659, 'tip'], [0.94, 'floor'])
    if (swap) events.push([time * 0.5, id === 'behind' ? 'tip' : 'floor'])
    else if (id === 'cross') events.push([0.209, 'floor'], [0.836, 'floor'])
    else if (!shot && !solo && !pass && !steal)
      for (let j = 0; j < cycles; j++) events.push([((j + 0.5) / cycles) * time, 'floor'])
    if (finish) for (let j = 0; j < cycles; j++) events.push([((j + 0.5) / cycles) * (leap - 0.388), 'floor'])
    return {
      id,
      time,
      at,
      marks,
      next,
      events,
      subject,
      arrive,
      release,
      reach,
      miss,
      shot,
      hand: k,
      score: shot && !miss ? (free ? 1 : pts) : 0,
      team: a >> 1,
      owner: a,
    }
  }
  // Use short angular paths for both footwork and pose-to-pose transitions.
  function blend(p, q, f, roots = true) {
    if (!f) return p
    if (roots) {
      p.x = mix(p.x, q.x, f)
      p.z = mix(p.z, q.z, f)
      p.yaw += delta(p.yaw, q.yaw) * f
    }
    for (const key of ['jump', 'hip', 'tilt', 'lean', 'twist', 'nod', 'look']) p[key] = mix(p[key], q[key], f)
    for (const i of [0, 1]) {
      p.feet[i].lerp(q.feet[i], f)
      p.hands[i].lerp(q.hands[i], f)
      p.turn[i] = mix(p.turn[i], q.turn[i], f)
      p.pitch[i] = mix(p.pitch[i], q.pitch[i], f)
    }
    return p
  }
  function stateAt(f, owner, hand) {
    return {
      pts: f.actors.map((p) => V(p.x, 0, p.z)),
      yaws: f.actors.map((p) => p.yaw),
      owner,
      hand,
      beat: 0,
    }
  }
  // Walk from a real end pose to a real start pose. After a basket, run to
  // the loose ball, bend down to collect it, then dribble it back to the arc.
  function reposition(
    from,
    to,
    {
      loose = false,
      free = false,
      lab = false,
      hand: k = -1,
      solo = false,
      toss = false,
      visible = [0, 1, 2, 3],
    } = {}
  ) {
    const a = to.focus,
      g = loose ? a : from.focus
    const old = from.actors,
      goal = to.actors
    const start = old.map((p) => V(p.x, 0, p.z)),
      end = goal.map((p) => V(p.x, 0, p.z))
    const transfer = g !== a && !toss
    const settleBall = loose ? from.ball.clone().setY(R) : null
    const near = loose ? start[g].clone().sub(settleBall).setY(0) : V(0, 0, 1)
    if (near.lengthSq() < 0.01) near.z = 1
    near.normalize()
    const pickup = loose ? settleBall.clone().setY(0).addScaledVector(near, 0.546) : start[g]
    pickup.z = max(-4.87, pickup.z)
    const approach = loose ? max(0.586, dist(start[g], pickup) / 3.78 + 0.286) : 0
    const depart = loose ? approach + 0.615 : 0
    const length = max(...visible.map((i) => dist(start[i], end[i])))
    const walk = max(0.85, depart + dist(pickup, end[g]) / 3.97 + 0.488, length / 3.962 + 0.491)
    const send = walk + 0.242,
      passTime = clamp(dist(end[g], end[a]) / 8.4, 0.35, 0.97)
    const catchAt = send + passTime
    const time = transfer ? catchAt + 0.458 : toss ? send + 0.818 : walk + 0.213
    const bounces = loose ? max(1, Math.round((walk - depart) / 0.515)) : 0
    const pickupYaw = loose ? face(pickup, settleBall) : 0
    const direction = (p, q, fallback) => (dist(p, q) > 0.083 ? face(p, q) : fallback)
    const toBall = dist(start[g], pickup) < 0.674 ? pickupYaw : direction(start[g], pickup, pickupYaw)
    const route = old.map((p, i) => direction(i === g ? pickup : start[i], end[i], goal[i].yaw))
    const stepCount = Math.ceil(time * 28)
    const routes = Array.from({ length: stepCount + 1 }, (_, j) => {
      const t = (j * time) / stepCount
      return start.map((p, i) => {
        if (i === g && loose) {
          if (t < depart) return p.clone().lerp(pickup, ramp(t, 0, approach))
          return pickup.clone().lerp(end[i], ramp(t, depart, walk))
        }
        const f = ramp(t, 0, walk)
        return p.clone().lerp(end[i], f)
      })
    })
    // Keep the carrier's route fixed. Smooth the remaining paths around it.
    for (let pass = 0; pass < 18; pass++)
      for (let n = 1; n < stepCount; n++) {
        const t = (n * time) / stepCount
        if (t >= walk) break
        const row = routes[n]
        if (pass < 15)
          for (const i of visible)
            if (i !== g) row[i].lerp(routes[n - 1][i].clone().lerp(routes[n + 1][i], 0.5), 0.67)
        for (let j = 0; j < visible.length; j++)
          for (let l = j + 1; l < visible.length; l++) {
            const i = visible[j],
              k = visible[l],
              p = row[i],
              q = row[k],
              r = dist(p, q)
            if (r >= 1.019) continue
            const gap = 1.019 - r,
              d = V().subVectors(p, q)
            if (r < 0.001) d.x = 1
            d.setLength(gap * (i === g || k === g ? 1 : 0.5))
            if (i !== g) p.add(d)
            if (k !== g) q.sub(d)
          }
      }
    function path(i, t) {
      const u = stepCount * clamp(t / time),
        j = min(stepCount - 1, floor(u))
      return routes[j][i].clone().lerp(routes[j + 1][i], u - j)
    }
    function pose(i, t) {
      const p = path(i, t),
        v = path(i, t + 0.014)
          .sub(path(i, t - 0.014))
          .divideScalar(0.028)
      const speed = v.length()
      v.normalize()
      let yaw = old[i].yaw
      let ref = yaw
      const turn = (dir, f) => {
        const arc = delta(ref, dir)
        yaw += arc * f
        ref += arc
      }
      if (i === g && loose) {
        turn(toBall, ramp(t, 0, min(0.543, approach * 0.899)))
        turn(pickupYaw, ramp(t, approach * 0.64, approach))
        turn(route[i], ramp(t, depart - 0.246, depart + 0.392))
      } else turn(route[i], ramp(t, 0, min(walk * 0.48, 0.59)))
      const passPose = transfer && (i === g || i === a)
      const target = passPose ? face(end[i], end[i === g ? a : g]) : goal[i].yaw
      turn(target, ramp(t, walk - min(0.526, walk * 0.48), walk + 0.094))
      if (passPose) turn(goal[i].yaw, ramp(t, catchAt + 0.01, time))
      const q = motion(i, p, yaw, t * 3.41 + dist(start[i], p) * 3.62, clamp(speed / 2.89), false, v.x, v.z)
      blend(q, old[i], 1 - ramp(t, 0, 0.234), false)
      blend(q, goal[i], ramp(t, time - 0.325, time), false)
      return q
    }
    const at = (t) => {
      t = clamp(t, 0, time)
      const actors = old.map((_, i) => pose(i, t)),
        P = actors[g],
        A = actors[a]
      const carry = (p, j) => point(p, 0.438 * j, 1.07, 0.442)
      let ball = from.ball.clone(),
        focus = g
      const fade = ramp(t, time - 0.185, time)
      if (loose) {
        const dt = min(t, 0.082)
        ball.y = mix(from.ball.y, R, dt / 0.082)
        const bend = envelope(t, approach - 0.23, approach + 0.156, approach + 0.23, depart)
        P.hip = mix(P.hip, 0.471, bend)
        P.tilt = mix(P.tilt, 0.92, bend)
        P.nod = mix(P.nod, 0.186, bend)
        if (t <= depart) {
          const lift = ramp(t, approach + 0.18, depart)
          const low = local(P, ball)
          const target = low.lerp(tuck(P, k), lift)
          if (lift > 0) ball = point(P, target.x, target.y, target.z)
          grip(P, target, ramp(t, approach - 0.196, approach + 0.146))
          hold(P, k, ramp(t, depart - 0.136, depart))
        } else {
          const u = clamp((t - depart) / (walk - depart)) * bounces
          ball = bounce(P, k, u % 1)
        }
      } else {
        const j = local(old[g], from.ball).x < 0 ? -1 : 1
        ball.lerp(carry(P, j), ramp(t, 0, 0.195))
        hold(P, j, ramp(t, 0, 0.195))
        if (transfer) {
          const v = tuck(P, j)
            .lerp(V(0, 1.25, 0.531), ramp(t, walk - 0.246, walk))
            .lerp(V(0, 1.35, 0.812), ramp(t, walk, send))
          grip(P, v, ramp(t, walk - 0.246, walk))
          const start = point(pose(g, send), 0, 1.35, 0.812)
          const finish = point(pose(a, catchAt), 0, 1.35, 0.752)
          const receive = V(0, 1.35, 0.752).lerp(tuck(A, k), ramp(t, catchAt, time))
          grip(A, receive, ramp(t, walk - 0.115, send + 0.082))
          if (t >= walk - 0.246) ball = point(P, v.x, v.y, v.z)
          if (t >= send) ball = flight(start, finish, (t - send) / passTime, passTime * 0.677)
          if (t >= catchAt) {
            ball = point(A, receive.x, receive.y, receive.z)
            focus = a
          }
          blend(P, goal[g], ramp(t, send + 0.092, time), false)
        } else if (toss) {
          const v = tuck(P, j)
            .lerp(V(0, 1.38, 0.522), ramp(t, walk - 0.218, walk))
            .lerp(V(0, 1.83, 0.594), ramp(t, walk, send))
          grip(P, v, ramp(t, walk - 0.218, walk))
          if (t >= walk - 0.218) ball = point(P, v.x, v.y, v.z)
          if (t >= send)
            ball = flight(point(pose(g, send), 0, 1.83, 0.594), to.ball, (t - send) / 0.818, 0.818)
          blend(P, goal[g], ramp(t, send + 0.12, time), false)
        } else {
          ball.lerp(carry(P, k), ramp(t, 0, 0.162))
          hold(P, k, ramp(t, 0, 0.16))
        }
      }
      for (const i of [g, a]) blend(actors[i], goal[i], fade, false)
      if (!toss) ball.lerp(to.ball, fade)
      return {
        actors,
        ball,
        focus,
        subject: to.subject,
        spin: from.spin + t * 6,
        basket: 0,
        net: (from.net || 0) * (1 - ramp(t, 0, 0.149)),
        label: free ? 'To the line' : loose && t < depart ? 'Collect ball' : 'Back to position',
      }
    }
    const events = []
    for (let i = 0; i < bounces; i++) events.push([depart + ((i + 0.5) * (walk - depart)) / bounces, 'floor'])
    if (transfer) events.push([send, 'tip'], [catchAt, 'tip'])
    return {
      at,
      time,
      id: 'return',
      owner: a,
      events,
      team: a >> 1,
      clock: 14,
      score: 0,
      check: true,
      dead: true,
      walk,
      depart,
      send,
    }
  }
  // Assemble forward-only cycles. Return passes, mirrored hand changes,
  // retrieval and a short self-toss bring the subjects back into position.
  function cycle(play, visible, S) {
    const { id, time: main, at: perform, subject } = play
    const start = perform(0),
      end = perform(main)
    let tail
    if (id === 'cross' || exchanges.includes(id)) {
      tail = clip(play.next, id, { lab: true, dest: S.pts[S.owner] })
    } else if (['pass', 'bounce', 'catch'].includes(id)) {
      tail = clip(play.next, id === 'bounce' ? 'bounce' : 'pass', { lab: true })
    } else if (play.shot || id === 'steal') {
      const toss = id === 'rebound'
      if (toss) start.focus = subject
      tail = reposition(end, start, { loose: !!play.score, lab: true, visible, hand: S.hand, toss })
    }
    const total = main + (tail?.time || 0),
      revs = max(1, Math.round(total * (play.shot ? 1.115 : 1.48)))
    const marks = play.marks.slice(),
      events = play.events.slice()
    if (tail) {
      const paired = id === 'cross' || exchanges.includes(id)
      const name = paired
        ? 'Other hand'
        : play.score
          ? 'Retrieve'
          : id === 'rebound'
            ? 'Toss setup'
            : 'Return'
      marks.push([main, name])
      if (id === 'rebound') marks.push([main + tail.send, 'Toss'])
      events.push(...tail.events.map(([t, n]) => [main + t, n]))
    }
    const at = (sec) => {
      const t = clamp(sec, 0, total)
      let f
      if (t <= main) f = perform(t)
      else {
        f = tail.at(t - main)
        const w = 1 - ramp(t, main, main + 0.157)
        if (w) for (const p of f.actors) blend(p, end.actors[p.id], w, false)
      }
      f.subject = subject
      if (id === 'rebound') f.focus = subject
      const w = ramp(t, total - 0.182, total)
      if (w) {
        for (const p of f.actors) blend(p, start.actors[p.id], w)
        if (f.ball && id !== 'rebound') f.ball.lerp(start.ball, w)
        f.net *= 1 - w
      }
      f.spin = (TAU * revs * t) / total
      return f
    }
    return { ...play, time: total, main, at, marks, events }
  }

  function study(id, player, hand) {
    let a =
      id === 'catch'
        ? player ^ 1
        : id === 'rebound'
          ? player ^ 3
          : ['shuffle', 'steal', 'block'].includes(id)
            ? player ^ 2
            : player
    const b = a ^ 1,
      d = a ^ 2,
      e = d ^ 1,
      S = lineup(a, -1)
    const P = S.pts
    S.hand = id === 'catch' || id === 'block' ? -hand : hand
    let visible = [a],
      angle = 2.38,
      radius = 4.21,
      center = V(0, 1.08, 0)
    if (id === 'pass' || id === 'bounce' || id === 'catch') {
      P[a] = V(-2.43, 0, 0)
      P[b] = V(2.43, 0, 0)
      visible.push(b)
      angle = 0.206
      radius = 5.38
      center.y = 1.05
      S.yaws[a] = face(P[a], P[b])
      S.yaws[b] = face(P[b], P[a])
    } else {
      P[a] = V(0, 0, 0.61)
      if (id === 'free') P[a].z = 0.412
      if (id === 'shot' || id === 'block') P[a].z = 0.83
      if (id === 'cheer' || id === 'recover') P[a].z = 0
      P[d] = V(0, 0, P[a].z - 1.54)
      P[e] = V(-2.21, 0, -1.135)
      P[b] = V(2.29, 0, -1.1)
      S.yaws = [0, 0, 0, 0]
      S.yaws[a] = PI
      S.yaws[d] = 0
      S.yaws[e] = face(P[e], H)
      S.yaws[b] = face(P[b], H)
      if (id === 'rebound') {
        visible = [e]
        angle = -1.02
        radius = 6.23
        center = V(-0.425, 1.915, -2.73)
      }
      if (['layup', 'dunk', 'shot', 'free', 'block'].includes(id)) {
        angle = id === 'block' ? 1.146 : -hand * 1.814
        radius = 6.86
        center = V(0, 1.89, -1.643)
      }
      if (id === 'block' || id === 'steal' || id === 'shuffle') visible.push(d)
      if (id === 'block') {
        visible.push(e)
        P[e] = V(2.02, 0, 0.36)
        S.yaws[e] = face(P[e], P[a])
      }
      if (id === 'steal' || id === 'shuffle') {
        angle = id === 'steal' ? -hand * 0.885 : 0.68
        radius = id === 'steal' ? 4.64 : 5
        center.y = 1.03
        if (id === 'steal') center.x = -hand * 0.488
      }
      if (id === 'cross') {
        center.x = hand * 0.565
        center.z = 0.33
      }
      if (exchanges.includes(id)) {
        center.z = 0.61
        angle = id === 'behind' || id === 'wrap' ? -hand * 0.417 : -hand * 2.058
      }
      if (id === 'cheer' || id === 'recover') {
        center.y = 1.35
        angle = 2.843
      }
    }
    const play = clip(S, id, { lab: true })
    if (id === 'rebound') {
      const pre = play.arrive,
        at = play.at
      play.time -= pre
      play.at = (t) => at(t + pre)
      play.marks = [
        [0, 'Rim'],
        [0.422, 'Takeoff'],
        [0.815, 'Catch'],
        [1.216, 'Land'],
      ]
      play.events = play.events.filter(([t]) => t >= pre).map(([t, n]) => [t - pre, n])
    }
    return Object.assign(cycle(play, visible, S), { visible, angle, radius, center })
  }
  return { library, moves, clip, lineup, study, H, R, dist, V, exchanges, reposition, stateAt, blend }
}
