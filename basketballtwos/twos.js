// Rotate through the complete repertoire before reusing a type of play.
// Tap/Space can replace the planned finish at the next controlled touch.
function matchEngine(h, opening = null) {
  const { clip, lineup, V, H, dist, stateAt, blend, reposition } = h
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
  function shuffle(list) {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  const handles = ['dribble', 'cross', ...shuffle([...h.exchanges, 'shuffle'])]
  const finishes = ['dunk', ...shuffle(['layup', 'shot', 'free', 'block', 'steal', 'rebound'])]
  const queue = [],
    score = [0, 0]
  let side = opening ? Math.sign(opening.pts[opening.owner].x) : pick([-1, 1])
  let state = opening || lineup(pick([0, 1, 2, 3]), side)
  let clock = 14,
    round = 0,
    upcoming = null,
    order = null
  const over = () => Math.max(...score) >= 11
  function plan(after = 'check') {
    clock = 14
    if (!handles.length) handles.push(...shuffle(['dribble', 'cross', 'shuffle', ...h.exchanges]))
    if (!finishes.length)
      finishes.push(...shuffle(['shot', 'layup', 'dunk', 'shot', 'rebound', 'steal', 'free', 'block']))
    const a = state.owner,
      p = state.pts[a]
    if (after === 'clear') {
      queue.push(['dribble', { dest: V((p.x < 0 ? -1 : 1) * 3.301, 0, 3.014), long: true, clear: true }])
    }
    if (after === 'second' && dist(p, H) < 3.8) {
      queue.push([pick(['layup', 'dunk', 'shot']), { miss: Math.random() < 0.136 }])
      return
    }
    const finish = finishes.shift()
    queue.push([handles.shift()])
    if (round < 2 || (finish !== 'steal' && Math.random() < 0.663))
      queue.push([round % 2 ? 'bounce' : 'pass'])
    if (finish === 'dunk' || finish === 'layup') queue.push(['dribble', { attack: finish }])
    else if (finish === 'shot' && Math.random() < 0.56) queue.push(['cross'])
    const miss = (finish === 'shot' && Math.random() < 0.26) || (finish === 'layup' && Math.random() < 0.131)
    queue.push([finish, { miss, offensive: Math.random() < 0.266 }])
    round++
  }
  plan()
  function read() {
    const [id, opt = {}] = queue.shift()
    if (opt.attack) {
      const p = state.pts[state.owner],
        rim = V(0, 0, H.z)
      const away = p.clone().sub(rim).normalize()
      const radius = opt.attack === 'dunk' ? 1.868 : 3.189
      opt.dest = rim.addScaledVector(away, radius)
    }
    const c = clip(state, id, opt)
    c.clock = clock
    c.clear = opt.clear
    return c
  }
  function bridge(old, c) {
    const sample = c.at
    c.at = (t) => {
      const f = sample(t)
      if (t < 0.184) {
        const u = Math.max(0, t / 0.184),
          w = 1 - u * u * (3 - 2 * u)
        for (const p of f.actors) {
          const previous = old.actors[p.id]
          blend(p, previous, w, false)
          const diff = previous.yaw - p.yaw
          p.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * w
        }
        f.ball.lerp(old.ball, w)
      }
      f.spin += old.spin
      return f
    }
    return c
  }
  function next(c) {
    if (c.dead) {
      const play = upcoming
      upcoming = null
      return bridge(c.at(c.time), play)
    }
    const old = c.at(c.time)
    state = c.next
    clock -= c.time
    let free = false
    if (c.score) {
      side = -side
      const opp = c.owner ^ 2
      const nextOwner = dist(old.actors[opp], old.ball) < dist(old.actors[opp ^ 1], old.ball) ? opp : opp ^ 1
      state = lineup(nextOwner, side)
      queue.length = 0
      plan()
    } else if (!queue.length) {
      plan(state.owner >> 1 === c.team ? 'second' : 'clear')
    }
    if (queue[0][0] === 'free') {
      const a = state.owner
      state = lineup(a, side)
      const q = state.pts
      q[a] = V(0, 0, 0.44)
      q[a ^ 1] = V(-2.93, 0, -2.29)
      q[a ^ 2] = V(2.94, 0, -2.717)
      q[a ^ 3] = V(-2.92, 0, -3.693)
      state.yaws[a] = Math.PI
      state.yaws[a ^ 1] = 1.523
      state.yaws[a ^ 2] = -1.49
      state.yaws[a ^ 3] = 1.52
      state.hand = c.next.hand
      free = true
      clock = 14
    }
    if (c.score || free) {
      upcoming = read()
      const walk = reposition(old, upcoming.at(0), { loose: !!c.score, free, hand: state.hand })
      walk.free = free
      walk.terminal = over()
      walk.next = state
      return walk
    }
    return bridge(old, read())
  }
  function update(c, t) {
    if (c.score && t >= c.arrive && !c.awarded) {
      score[c.team] += c.score
      c.awarded = true
    }
  }
  const shotType = (p) => (dist(p, H) < 2.32 ? 'dunk' : dist(p, H) < 4.18 ? 'layup' : 'shot')
  function preview(c, t, frame) {
    if (c.terminal || over()) return 'Final'
    if (order) return 'Queued'
    if (c.dead) return c.free ? 'Free throw' : 'Inbound'
    if (c.manual && t < c.release) return 'Shooting'
    if (c.id === 'free') return 'Free throw'
    if (c.clear && dist((frame || c.at(t)).actors[c.owner], H) < 6.3) return 'Clear first'
    if (c.shot && t >= c.release) return t < c.arrive ? 'In flight' : c.score ? 'Scored' : 'Rebound'
    const f = frame || c.at(t),
      i = (c.id === 'pass' || c.id === 'bounce') && t > c.release ? c.next.owner : f.focus
    return h.moves[shotType(f.actors[i])].name
  }
  function request(c, t) {
    if (order || over() || c.terminal || c.manual) return
    if (c.dead || c.clear || (c.id === 'steal' && t > 0.419)) {
      order = { wait: c, at: c.time }
      return
    }
    if (c.shot) {
      if (t >= c.release) return
      if (c.id === 'free' || t >= c.release - 0.465) {
        c.manual = true
        return
      }
    }
    // A pass already in the air belongs to the receiver. A dribble must
    // come back into the hand before the shooter can gather it.
    const pass = c.id === 'pass' || c.id === 'bounce'
    let at = t
    if (pass && t > c.release - 0.16) at = Math.max(t, c.time - 0.05)
    else if (!pass) {
      while (at < c.time - 0.01) {
        const f = c.at(at),
          p = f.actors[c.owner]
        const b = f.ball
          .clone()
          .sub(V(p.x, p.jump, p.z))
          .applyAxisAngle(V(0, 1, 0), -p.yaw)
        if (b.y > 0.913 && b.z > 0.236 && b.y < 1.44) break
        at += 1 / 90
      }
    }
    order = { at: Math.min(c.time, at), wait: c }
  }
  function perform(c, t) {
    if (!order) return
    if (c !== order.wait) {
      if (c.dead || c.clear) {
        order = { wait: c, at: c.time }
        return
      }
      order = null
      if (c.id === 'free') {
        c.manual = true
        return
      }
      request(c, 0)
    }
    if (!order || t < order.at || c.dead) return
    const at = order.at
    if (c.clear && at < c.time) return
    if (c.id === 'steal' && at > 0.42) return
    order = null
    const f = c.at(at),
      p = f.actors[f.focus]
    const hand = (f.ball.x - p.x) * Math.cos(p.yaw) - (f.ball.z - p.z) * Math.sin(p.yaw) < 0 ? -1 : 1
    const s = stateAt(f, p.id, hand),
      id = shotType(p),
      r = dist(p, H)
    const chance = id === 'dunk' ? 0.946 : id === 'layup' ? 0.805 : r > 6.3 ? 0.52 : 0.687
    queue.length = 0
    clock = Math.max(1, clock - at)
    const shot = clip(s, id, { miss: Math.random() > chance, offensive: Math.random() < 0.25 })
    shot.manual = true
    shot.clock = clock
    return bridge(f, shot)
  }
  return { read, next, update, score, over, request, perform, preview, shotType }
}
function startTwos(T) {
  const $ = (id) => document.getElementById(id),
    all = (s) => Array.from(document.querySelectorAll(s))
  const lab = document.body.classList.contains('lab')
  const h = createHoops(T),
    scene = createCourt(T, $('court'), lab)
  const paths = {
    prev: 'M5 5v14m14-14L9 12l10 7Z',
    next: 'M19 5v14M5 5l10 7-10 7Z',
    pause: 'M8 5v14m8-14v14',
    play: 'M6 4l14 8-14 8Z',
    restart: 'M3 11a9 9 0 1 1 2.1 7M3 4v7h7',
    sound: 'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    mute: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
    camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    in: 'M5 12h14M12 5v14',
    out: 'M5 12h14',
    fit: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M9 12h6m-3-3v6',
    loop: 'M4 12V9a3 3 0 0 1 3-3h13l-3-3m0 6 3-3M20 12v3a3 3 0 0 1-3 3H4l3 3m0-6-3 3',
    lab: 'M3 4h18v16H3zM9.5 8.5 15 12l-5.5 3.5z',
    back: 'M20 12H4m6-6-6 6 6 6',
    trail: 'M2 18C6 1 17 2 18 15m-3 2a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
    joints: 'M14.5 4.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M4 9l8 1 8-1m-8 1v5l-5 6m5-6 5 6',
    pin: 'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    flare: 'M12 2c1 6-8 7-8 13a8 8 0 0 0 16 0c0-2-1-5-3-7 0 3-1 4-2 4 1-4-1-8-3-10Z',
    tide: 'M2 16q3-1 5-6c3-8 13-7 15 1-5-5-9 0-6 3q2 3 6 2M2 20q3 1 6-1t7 0q4 2 7 0',
  }
  const icon = (id) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[id] + '"/></svg>'
  function draw(id, sign, txt = '') {
    $(id).innerHTML = icon(sign) + txt
    $(id).setAttribute('aria-label', txt || $(id).title)
  }
  function show(id, val) {
    if ($(id).textContent !== String(val)) $(id).textContent = val
  }
  function bind(id, fn) {
    $(id).onclick = fn
  }
  const names = scene.cast.map((c) => c.name.split(' ')[0])
  const query = new URLSearchParams(location.search)
  let running = true,
    sound = false,
    loop = true,
    joints = false,
    trail = false
  let speed = lab ? 0.5 : 1,
    t = 0,
    now = 0,
    current = null,
    match,
    person = 0,
    hand = -1,
    ended = false,
    mode = 0,
    context
  let motion = 'dribble'
  draw('other', lab ? 'back' : 'lab', lab ? 'Game' : 'Motion Lab')
  $('other').href = lab ? 'index.html' : 'inspect.html'
  for (const id of ['prev', 'next', 'restart', 'in', 'out', 'fit', 'loop']) draw(id, id)
  draw('sound', 'mute')
  draw('trail', 'trail', 'Ball path')
  draw('joints', 'joints', 'Joints')
  all('.badge').forEach((v, i) => (v.innerHTML = icon(i ? 'tide' : 'flare')))
  $('shotIcon').innerHTML = icon('flare')
  function audio(kind) {
    if (!sound || !context) return
    const [f, end, vol, duration] = {
      floor: [148, 52, 0.21, 0.118],
      tip: [230, 98, 0.121, 0.072],
      net: [750, 1450, 0.082, 0.183],
      rim: [464, 247, 0.14, 0.14],
      release: [280, 380, 0.043, 0.083],
    }[kind]
    const t = context.currentTime,
      src = context.createOscillator(),
      gain = context.createGain()
    src.type = kind === 'net' ? 'sine' : 'triangle'
    src.frequency.setValueAtTime(f, t)
    src.frequency.exponentialRampToValueAtTime(end, t + duration)
    gain.gain.setValueAtTime(vol, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(gain)
    gain.connect(context.destination)
    src.start()
    src.stop(t + duration)
  }
  bind('sound', () => {
    context ??= new AudioContext()
    context.resume()
    sound = !sound
    $('sound').title = 'Turn sound ' + (sound ? 'off' : 'on')
    draw('sound', sound ? 'sound' : 'mute')
    audio('floor')
  })
  function refresh() {
    $('play').title = (running ? 'Pause' : 'Play') + (lab ? ' (space)' : ' (P)')
    draw('play', running ? 'pause' : 'play')
    show('status', ended ? 'Final' : running ? 'Live' : 'Paused')
    show('speed', speed + '×')
    document.body.classList.toggle('paused', !running)
  }
  function start(replay = false) {
    ended = false
    $('end').hidden = true
    match = matchEngine(h, replay && current?.terminal ? current.next : null)
    current = match.read()
    now = 0
    t = 0
    running = true
    scene.resetHair()
    refresh()
  }
  function finish() {
    ended = true
    running = false
    show('winner', match.score[0] > match.score[1] ? 'Flare wins!' : 'Tide wins!')
    show('result', match.score.join('   –   '))
    $('end').hidden = false
    refresh()
  }
  function toggle() {
    if (ended) {
      start(true)
      return
    }
    running = !running
    if (lab && t >= current.time) t = 0
    refresh()
  }
  function seek(sec) {
    running = false
    t = Math.max(0, Math.min(current.time, sec))
    now = t
    scene.resetHair()
    refresh()
  }
  function setView(a = 'auto') {
    scene.home(current, mode)
    if (lab) {
      all('#angles button').forEach((v) => v.classList.toggle('selected', v.dataset.view === a))
      const p = current.at(0.001).actors[person]
      if (a === 'front') scene.turn(p.yaw)
      if (a === 'side') scene.turn(p.yaw - Math.PI / 2)
      if (a === 'top') scene.overhead()
      if (a === 'track') scene.track()
    } else draw('camera', 'camera', ['Court', 'Sideline', 'Follow'][mode])
  }
  function select(id, keep = false) {
    const fraction = keep ? t / current.time : 0
    motion = id
    current = h.study(id, person, hand)
    t = now = fraction * current.time
    if (!keep) running = true
    $('choose').value = id
    $('person').value = person
    $('hand').textContent = hand < 0 ? 'Right hand' : 'Left hand'
    $('hand').disabled = ['cheer', 'recover', 'rebound', 'shuffle'].includes(id)
    show('name', h.moves[id].name)
    show('hint', h.moves[id].hint)
    show('group', h.library.find(([_, ...m]) => m.some(([k]) => k === id))[0])
    all('#list button').forEach((el) => {
      el.classList.toggle('selected', el.dataset.move === id)
      el.setAttribute('aria-pressed', el.dataset.move === id)
    })
    const chosen = document.querySelector('#list .selected')
    if (chosen) chosen.scrollIntoView({ block: 'nearest' })
    const marks = $('marks')
    marks.replaceChildren()
    for (const [time, name] of current.marks) {
      const tick = document.createElement('button')
      tick.textContent = name
      tick.title = name + ' · ' + time.toFixed(2) + ' s'
      tick.style.left = (100 * time) / current.time + '%'
      tick.onclick = () => seek(time)
      marks.append(tick)
    }
    function fitLabels() {
      marks.classList.remove('compact')
      const list = [...marks.children]
      if (list.some((b, i) => i && b.offsetLeft - list[i - 1].offsetLeft < list[i - 1].offsetWidth + 3))
        marks.classList.add('compact')
    }
    fitLabels()
    show('total', current.time.toFixed(2) + ' s')
    $('trail').disabled = ['cheer', 'recover'].includes(id)
    scene.path(current, trail)
    scene.resetHair()
    if (!keep) setView()
    else scene.changePlay(current)
    refresh()
    try {
      history.replaceState(null, '', '?move=' + id)
    } catch {}
  }
  if (lab) {
    show('count', Object.keys(h.moves).length)
    const markObserver = new ResizeObserver(() => {
      const list = [...$('marks').children]
      $('marks').classList.remove('compact')
      if (list.some((b, i) => i && b.offsetLeft - list[i - 1].offsetLeft < list[i - 1].offsetWidth + 3))
        $('marks').classList.add('compact')
    })
    markObserver.observe($('scrub'))
    let n = 0
    for (const [group, ...moves] of h.library) {
      let title = document.createElement('h2')
      title.textContent = group
      $('list').append(title)
      const options = document.createElement('optgroup')
      options.label = group
      for (const [id, name] of moves) {
        const button = document.createElement('button')
        button.innerHTML = '<span>' + String(++n).padStart(2, '0') + '</span>' + name
        button.dataset.move = id
        button.onclick = () => select(id)
        $('list').append(button)
        options.append(new Option(name, id))
      }
      $('choose').append(options)
    }
    names.forEach((name, j) => $('person').append(new Option(name + '  ·  #' + scene.cast[j].number, j)))
    $('choose').onchange = (e) => select(e.target.value)
    $('person').onchange = (e) => {
      person = +e.target.value
      select(motion, true)
    }
    bind('hand', () => {
      hand = -hand
      select(motion, true)
    })
    bind('joints', () => {
      $('joints').setAttribute('aria-pressed', (joints = !joints))
    })
    bind('trail', () => {
      $('trail').setAttribute('aria-pressed', (trail = !trail))
      scene.path(current, trail)
    })
    bind('loop', () => {
      $('loop').setAttribute('aria-pressed', (loop = !loop))
    })
    bind('prev', () => seek(t - 1 / 60))
    bind('next', () => seek(t + 1 / 60))
    $('scrub').oninput = (e) => seek((e.target.value / 10000) * current.time)
    all('#angles button').forEach((el) => (el.onclick = () => setView(el.dataset.view)))
    select(Object.hasOwn(h.moves, query.get('move')) ? query.get('move') : 'dribble')
  } else {
    start()
    setView()
    bind('again', () => start(true))
    function shoot() {
      if (ended) return
      if (!running) {
        running = true
        refresh()
      }
      match.request(current, t)
    }
    bind('shoot', shoot)
    // A tap shoots. Dragging and two-finger zooming keep their camera roles.
    const pad = $('court')
    let tap = null
    pad.addEventListener('pointerdown', (e) => {
      tap =
        e.isPrimary && e.button === 0
          ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }
          : null
    })
    pad.addEventListener('pointermove', (e) => {
      if (tap && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 10) tap = null
    })
    pad.addEventListener('pointercancel', () => (tap = null))
    pad.addEventListener('pointerup', (e) => {
      if (
        tap &&
        tap.id === e.pointerId &&
        e.timeStamp - tap.at < 425 &&
        Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 11
      )
        shoot()
      tap = null
    })
    window.addEventListener('keydown', (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return
      if (ev.code === 'Space') {
        ev.preventDefault()
        if (!ev.repeat) shoot()
      }
      if (ev.code === 'KeyP' && !ev.repeat) {
        ev.preventDefault()
        toggle()
      }
    })
    bind('camera', () => {
      mode = (mode + 1) % 3
      setView()
    })
  }
  bind('play', toggle)
  bind('restart', () => {
    if (lab) {
      t = 0
      now = 0
      running = true
      refresh()
    } else start()
  })
  bind('speed', () => {
    const list = lab ? [0.25, 0.5, 0.75, 1, 1.5, 2] : [0.5, 1, 1.5, 2]
    speed = list[(list.indexOf(speed) + 1) % list.length]
    refresh()
  })
  bind('in', () => scene.magnify(1.18))
  bind('out', () => scene.magnify(0.844))
  bind('fit', () => {
    mode = 0
    setView()
  })
  window.addEventListener('keydown', (ev) => {
    if (ev.target.tagName === 'SELECT' || ev.altKey || ev.ctrlKey || ev.metaKey) return
    if (lab && ev.code === 'Space') {
      ev.preventDefault()
      if (!ev.repeat) toggle()
    }
    if (lab && ['ArrowRight', 'ArrowLeft'].includes(ev.code)) {
      ev.preventDefault()
      seek(t + (ev.code === 'ArrowRight' ? 1 : -1) / 60)
    }
  })
  function ui(frame) {
    if (lab) {
      const f = t / current.time
      $('scrub').value = Math.round(f * 10000)
      $('scrub').style.setProperty('--fill', f * 100 + '%')
      const phase = current.marks.filter(([sec]) => sec <= t + 0.0001).length - 1
      show('phase', current.marks[Math.max(0, phase)][1])
      Array.from($('marks').children).forEach((el, j) => el.classList.toggle('active', j === phase))
      show('elapsed', t.toFixed(2))
      show('frame', 'Frame ' + Math.round(t * 60) + ' / ' + Math.round(current.time * 60))
    } else {
      const focus =
        frame.label === 'Recovery'
          ? current.owner ^ 2
          : current.id === 'shuffle'
            ? current.subject
            : current.id === 'block' && t >= current.arrive && t - current.arrive < 0.33
              ? current.subject
              : frame.focus
      const team = focus >> 1
      show('s0', match.score[0])
      show('s1', match.score[1])
      const preview = match.preview(current, t, frame)
      show('type', preview)
      $('shoot').classList.toggle('queued', preview === 'Queued')
      $('shoot').disabled =
        ended || current.terminal || current.manual || (current.shot && t >= current.release) || match.over()
      show(
        'clock',
        current.dead
          ? '–'
          : current.id === 'free'
            ? 'FT'
            : Math.max(0, Math.ceil(current.clock - (current.shot ? Math.min(t, current.arrive) : t)))
      )
      show('player', names[focus] + '  #' + scene.cast[focus].number)
      show(
        'action',
        current.manual && !frame.basket && frame.label !== 'Recovery' && t < current.arrive
          ? 'You · ' + frame.label
          : current.clear
            ? 'Clear the arc'
            : current.id === 'free' && t < 0.712
              ? 'Foul · One shot'
              : frame.label
      )
      $('live').classList.toggle('tide', team === 1)
      all('.team').forEach((el, j) => el.classList.toggle('on', j === frame.focus >> 1))
    }
  }
  let then = performance.now()
  function animate(ms) {
    const dt = Math.min(0.065, (ms - then) / 1000)
    then = ms
    if (running) {
      const prev = t
      t += dt * speed
      now += dt * speed
      for (let [sec, s] of current.events) if (prev < sec && t >= sec) audio(s)
      if (!lab) {
        const shot = match.perform(current, t)
        if (shot) {
          current = shot
          t = 0
        }
        match.update(current, t)
      }
      if (t >= current.time) {
        if (lab) {
          if (loop) {
            t %= current.time
          } else seek(current.time)
        } else if (current.terminal) {
          t = current.time
          finish()
        } else {
          t -= current.time
          current = match.next(current)
        }
      }
    }
    const frame = current.at(t)
    scene.render(frame, now, dt, joints)
    ui(frame)
    requestAnimationFrame(animate)
  }
  refresh()
  requestAnimationFrame(animate)
}
