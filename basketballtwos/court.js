function createCourt(T, canvas, lab) {
  const { sin, cos, PI, hypot, sqrt, floor, min, max, abs, atan2 } = Math,
    TAU = PI * 2
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
    C = (x) => new T.Color(x),
    clamp = (x, a = 0, b = 1) => max(a, min(b, x)),
    mix = (a, b, t) => a + (b - a) * t,
    sm = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    up = V(0, 1, 0)
  const world = new T.Scene(),
    fx = new T.Group()
  world.add(fx)
  let tm = 0
  const cube = new T.BoxGeometry(),
    mats = new Map(),
    paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  function mat(c) {
    if (c.isMaterial) return c
    if (!mats.has(c)) mats.set(c, new T.MeshLambertMaterial({ color: c }))
    return mats.get(c)
  }
  function group(parent = world, x = 0, y = 0, z = 0, ry = 0) {
    let a = new T.Group()
    a.position.set(x, y, z)
    a.rotation.y = ry
    parent.add(a)
    return a
  }
  function mesh(g, geo, c, x = 0, y = 0, z = 0, shadow = true) {
    let a = new T.Mesh(geo, mat(c))
    a.castShadow = shadow
    a.receiveShadow = true
    a.position.set(x, y, z)
    g.add(a)
    return a
  }
  function box(g, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    let a = mesh(g, cube, c, x, y, z)
    a.scale.set(w, h, d)
    a.rotation.set(rx, ry, rz, 'YXZ')
    return a
  }
  function cylinder(g, c, x, y, z, r, h, n = 10, rb = r) {
    return mesh(g, new T.CylinderGeometry(r, rb, h, n), c, x, y, z)
  }
  function orb(g, c, x, y, z, r, n = 1) {
    return mesh(g, new T.IcosahedronGeometry(r, n), c, x, y, z)
  }
  function beam(g, c, a, b, r = 0.04, square = false) {
    let v = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5),
      m = square
        ? box(g, c, p.x, p.y, p.z, r * 2, v.length(), r * 2)
        : cylinder(g, c, p.x, p.y, p.z, r, v.length(), 6)
    m.quaternion.setFromUnitVectors(up, v.normalize())
    return m
  }
  // Batch the fixed scenery into a single vertex-coloured mesh.
  function geo(pos, col, norm, idx) {
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    if (col) g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    if (idx) g.setIndex(idx)
    if (norm) g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
    else g.computeVertexNormals()
    return g
  }
  function batch(root) {
    const p = [],
      n = [],
      c = [],
      i = [],
      v = V(),
      normal = new T.Matrix3(),
      color = C(0)
    root.updateMatrixWorld()
    root.traverse((m) => {
      if (!m.isMesh) return
      let g = m.geometry,
        attr = g.attributes,
        start = p.length / 3
      normal.getNormalMatrix(m.matrixWorld)
      for (let k = 0; k < attr.position.count; k++) {
        v.fromBufferAttribute(attr.position, k).applyMatrix4(m.matrixWorld).toArray(p, p.length)
        v.fromBufferAttribute(attr.normal, k).applyMatrix3(normal).normalize().toArray(n, n.length)
        if (attr.color) color.fromBufferAttribute(attr.color, k)
        else color.copy(m.material.color)
        color.toArray(c, c.length)
      }
      if (g.index) for (let k of g.index.array) i.push(k + start)
      else for (let j = 0; j < attr.position.count; j++) i.push(j + start)
    })
    root.clear()
    return mesh(root, geo(p, c, n, i), paint)
  }
  function softBox(w = 1, h = 1, d = 1, r = 0.13, n = 1) {
    let steps = 1 + 2 * n,
      geom = new T.BoxGeometry(1, 1, 1, steps, steps, steps)
    let p = geom.attributes.position,
      nm = geom.attributes.normal,
      u = V(),
      v = V(),
      sgn = Math.sign
    let half = 0.5 / steps
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      u.set(
        sgn(v.x) * Math.max(0, abs(v.x) - half),
        sgn(v.y) * Math.max(0, abs(v.y) - half),
        sgn(v.z) * Math.max(0, abs(v.z) - half)
      ).normalize()
      p.setXYZ(
        i,
        sgn(v.x) * (w * 0.5 - r) + r * u.x,
        sgn(v.y) * (h * 0.5 - r) + r * u.y,
        sgn(v.z) * (d * 0.5 - r) + r * u.z
      )
      nm.setXYZ(i, u.x, u.y, u.z)
    }
    return geom
  }
  function bakeLocal(g) {
    const m = g.matrix.clone(),
      parent = g.parent
    g.updateMatrix()
    m.copy(g.matrix)
    if (parent) parent.remove(g)
    g.position.set(0, 0, 0)
    g.rotation.set(0, 0, 0)
    g.scale.setScalar(1)
    const merged = batch(g)
    m.decompose(g.position, g.quaternion, g.scale)
    if (parent) parent.add(g)
    return merged
  }
  function canvasMap(w, h, draw) {
    let c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d'), w, h)
    let m = new T.CanvasTexture(c)
    m.colorSpace = T.SRGBColorSpace
    m.anisotropy = 2
    return m
  }
  const fuzzy = canvasMap(96, 96, (k) => {
    let g = k.createRadialGradient(48, 48, 2, 48, 48, 48)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.37, 'rgba(255,255,255,.65)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    k.fillStyle = g
    k.fillRect(0, 0, 96, 96)
  })
  function shadeSpot(g, r = 1, opacity = 0.33, c = 0x723b24) {
    let m = mesh(
      g,
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: fuzzy, color: c, transparent: true, depthWrite: false, opacity }),
      0,
      0,
      0,
      false
    )
    m.rotation.x = -PI / 2
    m.scale.set(r, r, 1)
    m.receiveShadow = false
    return m
  }
  // The turnarounds use a common 487px ground line. Model in those coordinates
  // (+Z faces the viewer), then scale once at the root of the articulated rig.
  const unit = 1 / 214,
    hipRow = 286,
    soleRow = 487,
    trim = 0xfffafb,
    shorts = 0x182c53
  const teamKits = [
    { kit: 0xff4937, edge: 0xffb936, sole: 0xff4b33 },
    { kit: 0x2362ee, edge: 0x59d7fa, sole: 0x2362ee },
  ]
  const cast = [
    { name: 'Élise Moreau', number: 7, sk: 0xffbe88, collar: 171, chin: 160 },
    {
      name: 'Maya Brooks',
      number: 1,
      sk: 0xbf7045,
      locks: 0x291b26,
      light: 0x49303a,
      collar: 168,
      chin: 159,
    },
    { name: 'Livia Marcella', number: 7, sk: 0xffb17c, collar: 159, chin: 154 },
    { name: 'Jolie Vale', number: 1, sk: 0xffb984, collar: 169, chin: 163 },
  ]
  const enamel = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x252122, shininess: 18 })
  const hairFinish = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x201a19, shininess: 12 })
  function block(parent, color, x, y, z, w, h, d, r = 3) {
    return mesh(parent, softBox(w, h, d, r, 1), color, x, -y, z)
  }
  // Join closed cross sections. Blend the face and vertex normals to keep
  // broad planes flat and the small chamfers soft in the light.
  function sections(parent, rings, color, facet = 0.55, stripe = null) {
    const p = [],
      c = [],
      n = [],
      idx = [],
      corners = rings[0].length,
      rows = rings.length
    const normals = rings.map((r) => r.map(() => V())),
      faces = []
    function panel(i, j, k, l, paint) {
      const vs = [
          [i, k],
          [i, l],
          [j, l],
          [j, k],
        ],
        a = rings[i][k],
        b = rings[i][l],
        d = rings[j][k],
        e = rings[j][l]
      const normal = V().subVectors(e, a).cross(V().subVectors(d, b)).normalize()
      for (let [u, v] of vs) normals[u][v].add(normal)
      faces.push({ vs, normal, paint })
    }
    for (let j = 1; j < rows; j++)
      for (let k = 0; k < corners; k++) {
        panel(j - 1, j, k, (k + 1) % corners, stripe && k === 0 ? stripe : color)
      }
    for (let { vs, normal, paint } of faces) {
      let off = p.length / 3
      for (let [j, k] of vs) {
        rings[j][k].toArray(p, p.length)
        normals[j][k].clone().normalize().lerp(normal, facet).normalize().toArray(n, n.length)
        ;(typeof paint === 'function' ? paint(j, k) : C(paint)).toArray(c, c.length)
      }
      idx.push(off, off + 1, off + 2, off, off + 2, off + 3)
    }
    for (let j of [0, rows - 1]) {
      let off = p.length / 3,
        r = rings[j],
        normal = V().subVectors(r[1], r[0]).cross(V().subVectors(r[2], r[0])).normalize()
      if (!j) normal.negate()
      for (let k = 0; k < corners; k++) {
        r[k].toArray(p, p.length)
        normal.toArray(n, n.length)
        ;(typeof color === 'function' ? color(j, k) : C(color)).toArray(c, c.length)
        if (k >= 2) idx.push(off, off + (j ? k - 1 : k), off + (j ? k : k - 1))
      }
    }
    return mesh(parent, geo(p, c, n, idx), paint)
  }
  // Each row gives height on the sheet, half width, front, back, corner cut
  // and an optional horizontal shift. Large changes in width sculpt the folds.
  function loft(parent, color, rows, facet = 0.58) {
    return sections(
      parent,
      rows.map(([y, w, f, b, r, x = 0]) => {
        r = min(w * 0.96, (f - b) * 0.48, r)
        return [
          [w - r, f],
          [r - w, f],
          [-w, f - r],
          [-w, b + r],
          [r - w, b],
          [w - r, b],
          [w, b + r],
          [w, f - r],
        ].map(([a, z]) => V(a + x, -y, z))
      }),
      color,
      facet
    )
  }
  // Sweep an eight-sided lock. A fixed horizontal section makes zig-zags
  // and straight bangs. Turning the section along the path gives upturned tips.
  function lock(
    parent,
    path,
    color,
    { angle = 0, turn = false, stripe = null, cut = 0.45, facet = 0.52 } = {}
  ) {
    const out = V(sin(angle), 0, cos(angle))
    const pts = path.map(([x, y, z]) => V(x, -y, z))
    const shape = [
      [cut, 1],
      [-cut, 1],
      [-1, 0.45],
      [-1, -0.45],
      [-cut, -1],
      [cut, -1],
      [1, -0.45],
      [1, 0.45],
    ]
    const rings = pts.map((center, j) => {
      const [, , , w, d = w] = path[j]
      const tangent = turn ? V().subVectors(pts[min(j + 1, pts.length - 1)], pts[max(0, j - 1)]) : V(0, -1, 0)
      const across = V().crossVectors(out, tangent).normalize()
      return shape.map(([a, b]) =>
        center
          .clone()
          .addScaledVector(across, a * w)
          .addScaledVector(out, b * d)
      )
    })
    return sections(parent, rings, color, facet, stripe)
  }
  function faceTexture(id) {
    const { sk } = cast[id],
      fair = id !== 1,
      smile = id < 2,
      livia = id === 2
    return canvasMap(576, 768, (k) => {
      k.scale(6, 6)
      k.translate(48, -40)
      k.fillStyle = '#' + sk.toString(16)
      k.fillRect(-48, 40, 96, 128)
      function oval(x, y, w, h, c) {
        k.beginPath()
        k.ellipse(x, y, w, h, 0, 0, TAU)
        k.fillStyle = c
        k.fill()
      }
      function shape(path, c) {
        k.fillStyle = c
        k.fill(new Path2D(path))
      }
      function glow(x, y, r, c) {
        let g = k.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, c)
        g.addColorStop(1, 'rgba(255,190,120,0)')
        oval(x, y, r, r, g)
      }
      glow(0, 121, 57, fair ? '#ffe4ad9e' : '#ffc78555')
      const top = [55, 76, 70, 89][id],
        shade = k.createLinearGradient(0, top - 3, 0, top + 15)
      shade.addColorStop(0, '#6228167c')
      shade.addColorStop(1, '#99360800')
      k.fillStyle = shade
      k.fillRect(-48, 40, 96, top - 25)
      const brow = '#2b1915',
        lash = '#251413'
      for (let s of [-1, 1]) {
        k.save()
        k.scale(s, 1)
        const x = [17.5, 17, 15.8, 19.4][id],
          y = [107, 110, 114.5, 115][id]
        glow(x + 4, y + 17, 12, smile ? '#f66b4380' : '#f45c4655')
        if (id === 0)
          for (let [a, b, r] of [
            [18.3, 124, 1.35],
            [22.6, 122, 1.25],
            [25.6, 126, 1.17],
            [21, 128, 1.25],
          ])
            oval(a, b, r, r, '#cc4723')
        if (livia && s < 0) oval(19.5, 125, 1.25, 1.3, '#5a3024')
        if (smile) {
          const offset = id === 1 ? 3 : 0
          k.save()
          k.translate(0, offset)
          shape('M9 85 Q10 80 16 81 Q24 81 29 89 Q21 84 16 85 Q10 86 9 85', brow)
          k.restore()
        } else if (livia) {
          shape('M7 93 L21 90 Q23 90 25 92 L29 96 L21 94 L8 97 Q6 96 7 93', brow)
        } else {
          k.beginPath()
          k.roundRect(9.5, 96, 19, 4.7, 1.4)
          k.fillStyle = brow
          k.fill()
        }
        k.translate(x, y)
        if (livia) k.rotate(-0.15)
        const eye = new Path2D(
          smile
            ? 'M-8 -6 Q0 -13 8 -6 L8 3 Q7 11 0 10 Q-7 10 -8 4 Z'
            : livia
              ? 'M-8 -2 Q-5 -8 9 -6 L8 1 Q7 8 0 7 Q-8 7 -8 -2 Z'
              : 'M-8 -6 L9 -6 L9 2 Q9 8 2 8 L-3 8 Q-8 8 -8 2 Z'
        )
        k.fillStyle = '#fff8ec'
        k.fill(eye)
        k.save()
        k.clip(eye)
        let iris = k.createLinearGradient(0, -5, 0, 10)
        iris.addColorStop(0, '#211413')
        iris.addColorStop(0.52, smile ? '#40301d' : '#37201b')
        iris.addColorStop(1, id === 0 ? '#968443' : id === 3 ? '#794524' : '#8b5542')
        oval(-1.7, -0.6, 5.5, smile ? 10.8 : 8.8, iris)
        oval(-1.6, -1.6, 3.35, smile ? 6 : 4.9, '#1c1011ac')
        oval(-1.5 - 2.6 * s, smile ? -4 : -2.8, 1.2, 1.56, '#fffef6')
        oval(-1 + 2 * s, smile ? 6 : 4, 0.55, 0.68, '#ffdda8')
        k.restore()
        shape(
          smile
            ? 'M-8 -4 Q-6 -12 5 -10 Q9 -8 13 -10 L9 -5 L8 0 Q5 -10 -8 -4'
            : livia
              ? 'M-8 -1 Q-8 -8 7 -8 L13 -8 L9 -2 Q9 0 7 1 L6 -4 Q-5 -6 -8 -1'
              : 'M-8 0 L-8 -5 Q-8 -8 -5 -8 L10 -8 L9 -4 L-6 -4 Z',
          lash
        )
        k.restore()
      }
      if (smile) {
        shape('M-11 137 Q0 143 11 137 Q4 147 -5 143 Q-10 141 -11 137', '#54211c')
        shape('M-7 139 Q0 141.5 7 139 Q0 142.8 -7 139', '#ffefe5')
        oval(0, 144.1, 4, 0.83, '#df684885')
      } else {
        k.save()
        k.translate(0, livia ? 140 : 146)
        shape('M-9 0 L-3 -2 Q-2 -2.7 0 -1 Q2 -2.7 3 -2 L9 0 L5 1 Q1 7 -5 2 Z', livia ? '#d95346' : '#bf4f3b')
        shape('M-10 0 Q-4 -.7 0 0 Q5 -1 10 0 Q0 2 -10 0', '#8d2b26')
        k.restore()
      }
    })
  }
  function makeFace(id, g, cap) {
    const { chin, sk } = cast[id],
      w = [31.3, 32, 29.5, 33.7][id],
      f = [37, 37, 43, 33][id],
      j = id === 2 ? 9 : 6
    // Curve the artwork around the brow and cheek onto the temples.
    const rings = [
      [43, w - 7, f - 15, -14],
      [54, w - 1, f - (id === 2 ? 13 : 4), -21],
      [74, w, f, -22],
      [96, w + 1, f, -22],
      [123, w, f, -21],
      [chin - 13, w - 1.8, f - 0.4, -17],
      [chin - 5, w - j + 3, f - 1, -11],
      [chin - 1, w - j, f - 3, -7],
      [chin, w - j - 3, f - 6, -4],
    ].map(([row, r, z, b]) => {
      const half = [
        [r * 0.32, z],
        [r * 0.55, z - 1.9],
        [r * 0.74, z - 7],
        [r * 0.9, z - 14.2],
        [r, z - 19],
        [r, b + 6],
        [r - 6, b],
      ]
      return [...half]
        .reverse()
        .map(([x, d]) => V(x, -row, d))
        .concat(half.map(([x, d]) => V(-x, -row, d)))
    })
    const face = sections(g, rings, sk, 0.17)
    const p = face.geometry.attributes.position,
      uv = [],
      rowSize = 4 * rings[0].length
    for (let i = 0; i < p.count; i++) {
      // The last quad closes each ring across the nape. Sample plain skin
      // there and on the end caps so the face print cannot wrap around.
      if (i % rowSize >= rowSize - 4 || i >= rowSize * (rings.length - 1)) {
        uv.push(0.98, 0.015)
        continue
      }
      const x = p.getX(i),
        z = p.getZ(i),
        u = z < f - 21 ? Math.sign(x) * 43 : x
      uv.push(0.5 + u / 96, 1 + (p.getY(i) + 40) / 128)
    }
    face.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    face.material = new T.MeshPhongMaterial({ map: faceTexture(id), specular: 0x17100e, shininess: 11 })
    if (id !== 3)
      for (let s of [-1, 1]) {
        if (id === 2 && s === 1) continue
        block(cap, sk, (w + 5) * s, 125, 9, 18, 21, 17, 4)
      }
    const y = [128, 129, 133, 135][id]
    loft(
      cap,
      id === 1 ? 0x964f33 : 0xff986c,
      [
        [y - 2, 4.4, f + 0.4, f - 1, 0.6],
        [y - 0.8, 3.2, f + 4.1, f - 2, 0.8],
        [y + 2, 1, f + 0.5, f - 1, 0.4],
      ],
      0.86
    )
  }
  function eliseHair(cap, back) {
    const copper = 0xdf6738,
      russet = 0xb74a24
    loft(back, 0x993b1d, [
      [38, 22, 12, -37, 11],
      [47, 39, 15, -50, 19],
      [98, 54, -14, -69, 21],
      [149, 60, -21, -70, 22],
      [204, 64, -23, -64, 17],
      [231, 54, -25, -59, 12],
      [244, 33, -27, -53, 10],
      [252, 21, -31, -46, 7],
    ])
    for (let s of [-1, 1]) {
      const flip = (points) => points.map(([x, ...p]) => [s * x, ...p])
      const wave = (points, col, options = {}) => lock(back, flip(points), col, { turn: true, ...options })
      // Two full ridges behind the centre part and a smaller, swept forelock.
      lock(
        cap,
        flip([
          [1, 42, -4, 8, 19],
          [12, 36, -4, 13, 23],
          [22, 37, -5, 12, 19],
          [33, 48, 1, 14, 24],
          [38, 61, 0, 11, 22],
          [39, 90, 1, 11, 19],
          [36, 109, 0, 7, 14],
          [36, 117, 0, 5, 12],
        ]),
        0xcb552c,
        { turn: true }
      )
      // Let the ends of the forelock yield to a raised arm.
      lock(
        back,
        flip([
          [0, 51, 27, 5, 9],
          [7, 46, 27, 8.5, 12],
          [17, 46, 27, 9.8, 13],
          [26, 52, 26, 11, 14],
          [31, 64, 24, 11.5, 15],
          [36, 75, 23, 12.7, 16],
          [46, 84, 21, 14, 17],
          [57, 85, 20, 14.5, 17],
          [64, 82, 19, 12.6, 15],
          [68, 78, 17, 8, 12],
          [67, 70, 15, 4.7, 8],
          [63, 65, 14, 2, 4],
        ]),
        copper,
        { turn: true, facet: 0.39 }
      )
      // Layered flicks recede from the temple towards the nape.
      for (let [x, y, z, r] of [
        [59, 123, -13, 14],
        [63, 164, -20, 14],
        [68, 202, -27, 11.7],
        [43, 240, -28, 10],
      ]) {
        wave(
          [
            [x - 30, y - 40, z - 4, r * 0.69, 14],
            [x - 24, y - 23, z, r * 0.93, 17],
            [x - 16, y - 8, z + 2, r, 19],
            [x - 4, y - 1, z + 2, r + 1, 18],
            [x + 7, y + 1, z + 1, r, 16],
            [x + 15, y - 1, z - 2, 10.5, 14],
            [x + 21, y - 6, z - 4, 7.1, 11],
            [x + 21, y - 13, z - 6, 4.2, 7],
            [x + 17, y - 17, z - 6, 2.2, 4],
          ],
          y < 185 ? 0xcf572b : 0xc04c24,
          { facet: 0.4 }
        )
      }
      // Continue the flicks round the temples and down the sides.
      for (let [x, y, z] of [
        [53, 76, -1],
        [57, 116, -18],
        [60, 157, -29],
        [61, 196, -32],
      ]) {
        lock(
          back,
          flip([
            [x - 10, y - 6, z + 12, 8, 10],
            [x, y, z, 12, 12],
            [x + 4, y + 6, z - 14, 13, 13],
            [x + 6, y + 7, z - 28, 12, 12],
            [x + 6, y + 4, z - 39, 10, 10],
            [x + 5, y - 3, z - 46, 8, 9],
            [x + 3, y - 11, z - 47, 5, 7],
            [x + 2, y - 15, z - 43, 2.3, 3],
          ]),
          y < 100 ? 0xdc6433 : 0xc6572c,
          { angle: (s * PI) / 2, turn: true, facet: 0.42 }
        )
      }
      // The profile has its own silhouette, with a wave tucked between
      // the outer flicks and the three trailing ribbons at the back.
      lock(
        back,
        flip([
          [10, 42, -10, 11, 18],
          [29, 50, -18, 18, 17],
          [37, 62, -22, 21, 18],
          [41, 82, -31, 20, 19],
          [44, 96, -28, 19, 18],
          [46, 105, -29, 20, 20],
          [49, 114, -44, 17, 24],
          [51, 132, -44, 16, 21],
          [52, 142, -51, 14, 22],
          [53, 149, -38, 15, 24],
          [54, 159, -32, 14, 24],
          [54, 176, -50, 15, 22],
          [54, 190, -52, 14, 20],
          [54, 201, -38, 12, 17],
          [52, 215, -41, 11, 15],
          [49, 225, -51, 10, 12],
          [42, 241, -47, 7, 9],
          [37, 251, -43, 4, 5],
        ]),
        0xc75529,
        { angle: (s * PI) / 2, facet: 0.53 }
      )
      wave(
        [
          [10, 41, -22, 12, 16],
          [21, 40, -25, 13, 19],
          [32, 47, -33, 15, 20],
          [36, 63, -40, 15, 22],
          [43, 75, -46, 15, 21],
          [50, 80, -50, 14, 18],
          [57, 80, -54, 13, 16],
          [62, 76, -57, 9, 13],
          [63, 73, -61, 4, 8],
          [61, 70, -63, 2, 4],
        ],
        0xdc6433,
        { facet: 0.44 }
      )
      wave(
        [
          [21, 44, -30, 15, 17],
          [33, 63, -42, 18, 23],
          [40, 82, -47, 17, 21],
          [30, 99, -60, 17, 19],
          [31, 109, -64, 17, 20],
          [52, 121, -64, 14, 17],
          [55, 137, -60, 14, 16],
          [43, 154, -63, 13, 18],
          [46, 171, -65, 15, 20],
          [57, 186, -59, 13, 17],
          [49, 201, -59, 12, 15],
          [39, 210, -58, 11, 12],
          [43, 226, -57, 11, 14],
          [55, 232, -55, 8, 10],
          [57, 224, -54, 4, 7],
        ],
        russet,
        { turn: false, angle: PI }
      )
      // Stagger the ridges so adjacent turns lap over each other.
      const rear = [
        [13, 40, -30, 12, 14],
        [22, 45, -37, 15, 15],
        [30, 61, -51, 17, 17],
        [32, 76, -52, 17, 19],
        [18, 94, -64, 18, 18],
        [19, 108, -72, 17, 18],
        [39, 124, -66, 16, 17],
        [40, 137, -58, 17, 17],
        [23, 151, -72, 16, 17],
        [19, 165, -69, 16, 18],
        [32, 180, -61, 16, 18],
        [36, 192, -72, 15, 17],
        [22, 205, -65, 13, 18],
        [21, 218, -61, 12, 16],
        [35, 233, -50, 11, 14],
        [36, 243, -45, 10, 11],
      ]
      wave(
        rear.map(([x, y, z, w, d], i) => [x, y + (s < 0 && i > 2 ? 9 : 0), z, w, d]),
        0xd65d2c,
        { angle: PI, turn: false, cut: 0.52 }
      )
      wave(
        [
          [28, 227, -47, 10, 10],
          [37, 235, -51, 11, 11],
          [37, 244, -50, 10, 11],
          [33, 251, -49, 8, 11],
          [26, 253, -49, 7, 10],
          [20, 250, -51, 5, 8],
          [21, 245, -53, 2.5, 4],
        ],
        0xc45126
      )
    }
    lock(
      back,
      [
        [0, 38, -19, 9, 13],
        [-5, 34, -27, 11, 16],
        [-11, 42, -34, 15, 20],
        [-11, 59, -49, 15, 21],
        [-2, 74, -52, 15, 21],
        [3, 88, -55, 15, 19],
        [4, 99, -71, 16, 20],
        [-10, 108, -74, 16, 20],
        [-18, 115, -74, 17, 20],
        [-18, 127, -67, 17, 20],
        [0, 141, -68, 15, 19],
        [3, 149, -74, 15, 19],
        [4, 157, -75, 15, 19],
        [-12, 168, -70, 15, 19],
        [-14, 183, -64, 15, 18],
        [-1, 197, -72, 14, 18],
        [4, 204, -72, 14, 18],
        [4, 211, -68, 13, 17],
        [-6, 223, -61, 12, 16],
        [-7, 234, -48, 12, 15],
        [2, 243, -48, 11, 15],
        [1, 250, -49, 10, 14],
      ],
      0xe36838,
      { angle: PI, cut: 0.55, facet: 0.61 }
    )
    lock(
      back,
      [
        [1, 241, -49, 11, 15],
        [1, 251, -48, 11, 15],
        [-3, 258, -46, 10, 14],
        [-11, 261, -45, 9, 13],
        [-18, 258, -47, 7, 11],
        [-20, 252, -49, 5, 8],
        [-17, 247, -51, 2.4, 4],
      ],
      0xd45a2b,
      { turn: true }
    )
    lock(
      cap,
      [
        [0, 52, 38, 2.4],
        [1, 59, 39, 2],
        [-2, 65, 39, 2],
        [-1, 69, 39, 2],
        [3, 74, 39, 1.8],
        [2, 77, 39, 1.7],
        [-1, 80, 39, 1.5],
        [0, 83, 39, 1.1],
        [3, 84, 39, 0.45],
      ],
      0xb64620,
      { turn: true }
    )
  }
  function jolieHair(cap, back) {
    const caramel = 0xe57e2d,
      brown = 0x753821
    loft(back, 0x522615, [
      [31, 22, 4, -39, 11],
      [49, 42, 14, -58, 19],
      [83, 52, 5, -72, 22],
      [119, 51, -11, -69, 19],
      [170, 53, -23, -64, 21],
      [203, 49, -23, -59, 19],
      [238, 41, -26, -56, 17],
      [265, 27, -32, -51, 8],
      [276, 11, -39, -49, 4],
    ])
    // A single facet of each chestnut wave carries its caramel streak.
    const levels = [27, 35, 45, 64, 81, 102, 121, 131, 152, 173, 184, 203, 224, 236, 256, 273, 285, 290]
    const ripple = [0, 0, 0, 0, 12, 3, 15, 15, 0, 17, 17, 1, 15, 15, 2, 5, 1, 0]
    const widths = [0.4, 0.83, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.98, 0.94, 0.88, 0.72, 0.36, 0.14]
    for (let s of [-1, 1]) {
      const wave = (kind, count, angle, col) =>
        lock(
          back,
          levels.slice(0, count).map((y, i) => {
            const t = [0, 0.23, 0.57, 0.62, 0.74, 0.84, 1][i] ?? 1,
              end = sm((y - 172) / 117),
              r = ripple[i],
              w = widths[i],
              tip = sm((i - count + 4) / 4)
            let x, z
            if (kind === 0) {
              x = mix(12, 44, t) + r * 0.86 - 12 * end
              z = mix(-14, 10, t) - sm((y - 111) / 75) * 36 - end * 10
            } else if (kind === 1) {
              x = mix(12, 40, t) + r * 0.68 - 18 * end
              z = -26 - t * 12 - r * 1.2 - 2 * end
            } else {
              x = mix(8, 26, t) + r * 0.82 - 16 * end
              z = -19 - 41 * t - r * 0.51 + 9 * end
            }
            const section = w * (1 - 0.5 * tip)
            return [x * s, y, z, (kind === 1 ? 26 : 21) * section, (kind === 0 ? 17 : 22) * section]
          }),
          col,
          {
            angle: angle * s,
            stripe: (i) => C(caramel).lerp(C(col), clamp(1 - i / 3) * 0.89),
            facet: 0.64,
            cut: 0.38,
          }
        )
      wave(0, 16, 0.64, 0x783c23)
      wave(1, 17, 1.56, 0x69321e)
      wave(2, 17, 2.56, brown)
    }
    lock(
      back,
      levels.map((y, i) => {
        let x = [0, 0, 1, 4, 10, -6, 7, 9, -6, 7, 7, -5, 7, 7, -5, 0, 1, 0][i]
        return [
          x,
          y + 2,
          -30 - 34 * sm((y - 27) / 48) - ripple[i] * 0.66 + 17 * sm((y - 184) / 100),
          25 * widths[i],
          19 * widths[i],
        ]
      }),
      0x77391f,
      { angle: PI, stripe: (i) => C(caramel).lerp(C(brown), clamp(1 - i / 4) * 0.86), cut: 0.43, facet: 0.65 }
    )
    block(cap, 0x64311c, 0, 60, -5, 65, 45, 39, 12)
    // Four curved panels with a level, slightly bevelled cut across the brow.
    for (let j of [-1.5, -0.5, 0.5, 1.5]) {
      let outer = abs(j) > 1
      const rows = [
        [38, 9, 3, 6, 5],
        [41, 13, 14, 8, 7],
        [50, 17, 24, 9, 8],
        [65, 20.5, 32, 10, 10],
        [82, 22.8, 34, outer ? 9 : 10.75, 11],
        [88, 22.8, 34.5, outer ? 9 : 10.75, 11],
        [90, 22.8, 34, outer ? 8 : 10, 10],
      ]
      lock(
        cap,
        rows.map(([y, x, z, w, d]) => [x * j, y, z - (outer ? 3 : 0), w, d]),
        j < 0 ? 0x763519 : 0x7b3c25,
        {
          cut: 0.78,
          facet: 0.63,
          stripe: (i) => C([0x8d472c, 0xa65838, 0xc36530, 0xe37b2d, 0xef872d, 0xe9802e, 0xc76323][i]),
        }
      )
    }
  }
  function liviaHair(cap, back, shoulder) {
    const walnut = 0x633a30
    // The nape and lower curls need to move clear of the shoulders.
    loft(back, 0x46251c, [
      [37, 20, 18, -41, 9],
      [49, 39, 23, -52, 15],
      [78, 49, 19, -57, 15],
      [105, 54, 5, -54, 13],
      [138, 50, -10, -47, 12],
      [156, 39, -15, -41, 9],
      [160, 25, -19, -40, 8],
    ])
    const curl = (col, x, y, z, w, h, d, r) =>
      loft(
        y >= 95 ? back : cap,
        col,
        [
          [y - h * 0.5, w * 0.35, z + d * 0.33, z - d * 0.33, r * 0.57, x + 2],
          [y - h * 0.5 + 7, w * 0.5, z + d * 0.5, z - d * 0.5, r, x],
          [y + h * 0.5 - 8, w * 0.5, z + d * 0.5, z - d * 0.5, r, x],
          [y + h * 0.5, w * 0.38, z + d * 0.39, z - d * 0.39, r * 0.75, x - 1],
        ],
        0.76
      )
    curl(0x693f33, -6, 41, -4, 62, 43, 56, 11)
    curl(0x673d32, -27, 65, 15, 30, 34, 53, 7)
    curl(0x582d23, -16, 59, 21, 21, 29, 46, 7)
    curl(0x582e23, -36, 90, 8, 21, 45, 40, 6)
    curl(0x673d32, -38, 69, -6, 46, 41, 64, 9)
    curl(0x5c362c, -51, 98, -14, 40, 46, 51, 10)
    curl(0x553126, -40, 129, -19, 35, 40, 42, 7)
    curl(0x643b31, 40, 95, -18, 51, 49, 53, 9)
    curl(0x49251d, 44, 144, -22, 45, 65, 45, 10)
    curl(0x5a2f24, 17, 70, -38, 68, 43, 38, 8)
    curl(0x512c21, -27, 89, -40, 50, 48, 40, 8)
    curl(0x48231c, -34, 115, -48, 52, 47, 39, 11)
    curl(0x4b261f, -16, 152, -43, 45, 46, 44, 9)
    // Both sections of the coil share the same bend over the left shoulder.
    loft(
      shoulder,
      0x704237,
      [
        [38, 20, 38, 2, 7, 18],
        [41, 24, 47, -4, 9, 18],
        [50, 32, 51, -8, 9, 20],
        [60, 32, 51, -7, 8, 20],
        [69, 31, 49, -6, 8, 20],
        [74, 31, 46, -3, 5, 20],
        [74.3, 13, 47, 0, 7, 39],
        [81, 13, 46, 3, 6, 40],
        [100, 13, 45, 5, 6, 39],
        [115, 17, 44, 2, 7, 59],
        [121, 16, 44, 2, 7, 60],
        [144, 16, 42, 0, 7, 60],
        [151, 15, 40, 6, 7, 54],
        [155, 10, 36, 8, 6, 47],
      ],
      0.76
    )
    loft(
      shoulder,
      0x704237,
      [
        [137, 12, 38, 6, 7, 58],
        [145, 15, 41, 4, 7, 58],
        [153, 16, 43, 6, 7, 53],
        [163, 15, 40, 2, 6, 31],
        [180, 14, 40, 2, 6, 30],
        [192, 14, 43, 1, 6, 44],
        [201, 13.5, 43, 1, 6, 44],
        [208, 13, 41, 9, 6, 41],
        [219, 12, 36, 10, 6, 26],
        [229, 12, 34, 10, 6, 26],
        [236, 9, 33, 12, 5, 33],
        [245, 9, 32, 13, 5, 33],
        [249, 6, 30, 16, 4, 30],
      ],
      0.76
    )
    loft(
      back,
      walnut,
      [
        [85, 16, -19, -55, 9, 35],
        [94, 25, -21, -66, 10, 33],
        [110, 24, -27, -69, 9, 34],
        [119, 22, -29, -65, 8, 29],
        [132, 17, -29, -63, 8, 4],
        [157, 17, -28, -67, 8, 4],
        [166, 17, -25, -61, 8, 11],
        [178, 14, -20, -57, 7, 34],
        [195, 14, -18, -47, 7, 34],
        [205, 13, -16, -42, 7, 29],
        [215, 12, -15, -39, 7, 15],
        [225, 12, -14, -36, 6, 15],
        [234, 10, -15, -35, 5, 25],
        [244, 10, -16, -34, 5, 25],
        [249, 6, -19, -31, 4, 20],
      ],
      0.78
    )
  }
  function mayaHair(cap, back) {
    const { locks, light } = cast[1]
    block(cap, locks, 0, 80, -7, 86, 103, 75, 17)
    block(cap, locks, 0, 57, 17, 77, 33, 47, 12)
    for (let i = 0; i < 9; i++) {
      let a = (i * TAU) / 9
      orb(back, i % 2 ? locks : light, 5 + 26 * cos(a), -40 + 20 * sin(a), -34, 21, 1)
    }
    orb(back, locks, 6, -38, -33, 29, 1)
    block(cap, trim, 0, 79, 41, 93, 8, 43, 4).rotation.x = 0.13
    for (let s of [-1, 1])
      lock(
        cap,
        [
          [32 * s, 77, 21, 7],
          [39 * s, 96, 23, 8],
          [35 * s, 110, 22, 7],
          [42 * s, 130, 21, 6],
          [39 * s, 143, 20, 2],
        ],
        light
      )
  }
  function makeKit(id, parent, { kit, edge }) {
    const { sk, number, collar: top, chin } = cast[id],
      shirt = group(parent)
    const rows = [
      [top, 26, 16, -18, 6],
      [top + 2, 31, 19, -21, 6],
      [top + 11, 33, 21, -23, 6],
      [201, 36.5, 29, -24, 7],
      [210, 36, 28, -24, 7],
      [231, 30, 23, -22, 6],
      [249, 34, 24, -24, 6],
      [254, 34, 24, -24, 6],
    ]
    loft(shirt, kit, rows, 0.48)
    block(shirt, sk, 0, (chin + top) / 2, 3, 24, top - chin + 17, 25, 3)
    // Conform the piping and printed number to the sloping chest panels.
    function printPanel(color, lines) {
      const p = [],
        idx = []
      for (let j = 1; j < lines.length; j++) {
        const [a, l, r] = lines[j - 1],
          [b, u, v] = lines[j]
        const steps = [a, ...rows.map((row) => row[0]).filter((y) => y > a && y < b), b]
        for (let i = 0; i < steps.length; i++) {
          const y = steps[i],
            k = max(
              1,
              rows.findIndex((row) => row[0] >= y)
            ),
            lo = rows[k - 1],
            hi = rows[k]
          const z = mix(lo[2], hi[2], (y - lo[0]) / (hi[0] - lo[0])) + 0.35,
            t = (y - a) / (b - a)
          const o = p.length / 3
          if (i) idx.push(o - 2, o, o - 1, o, o + 1, o - 1)
          p.push(mix(l, u, t), -y, z, mix(r, v, t), -y, z)
        }
      }
      mesh(shirt, geo(p, null, null, idx), color)
    }
    printPanel(sk, [
      [top, -14, 14],
      [top + 4, -14, 14],
      [top + 15, 0, 0],
    ])
    for (let s of [-1, 1]) {
      const inset = [
        [top, 14, 19],
        [top + 4, 14, 19],
        [top + 6.5, 11, 19],
        [top + 15, 0, 8],
        [top + 21, 0, 0],
      ]
      printPanel(trim, s > 0 ? inset : inset.map(([y, l, r]) => [y, -r, -l]))
      block(shirt, trim, s * 32, top + 16, -1, 6.4, 31, 43, 3).rotation.z = 0.1 * s
    }
    const y = top + 27
    if (number === 7) {
      printPanel(trim, [
        [y, -14, 14],
        [y + 7, -14, 14],
      ])
      printPanel(trim, [
        [y + 7, -14, -6],
        [y + 11, -14, -6],
      ])
      printPanel(trim, [
        [y + 7, 5, 14],
        [y + 34, -7, 2],
      ])
    } else {
      printPanel(trim, [
        [y, -1, 6],
        [y + 5, -11, 6],
        [y + 11, -8, 6],
      ])
      printPanel(trim, [
        [y + 11, -2, 6],
        [y + 34, -2, 6],
      ])
    }
    printPanel(0x87a89b, [
      [top + 14, 18, 24],
      [top + 18, 18, 24],
    ])
    const waist = id === 3 ? 252 : id === 2 ? 249 : 250
    loft(shirt, edge, [
      [waist, 36, 25, -25, 3],
      [waist + 2, 39, 28, -27, 4],
      [waist + 13, 41, 28, -27, 4],
      [waist + 16, 39, 27, -26, 3],
    ])
    bakeLocal(shirt).material = enamel
    shirt.position.y = hipRow
    if (id === 2) shirt.scale.x = 1.045
    return shirt
  }
  // Secondary motion follows Livia's cloth technique. Solve a small Verlet
  // lattice in the moving torso frame, then fit the whole sculpt to its surface.
  // Keep the constraint stiffness independent of the display frame rate.
  const hairStep = 1 / 120
  function armSegment(a, d, clearance) {
    return { a, d, clearance, invXY: 1 / max(0.001, d.x * d.x + d.y * d.y) }
  }
  // Sweep a curved surface behind each arm in torso space. Minimize its
  // depth along the segment so even an elbow pointing backward stays clear.
  function armDepth(p, arms, width) {
    let back = Infinity
    for (const { a, d, clearance, invXY } of arms) {
      const dx = p.x - a.x,
        dy = p.y - a.y
      const t = clamp((dx * d.x + dy * d.y - width * d.z) * invXY)
      const x = dx - t * d.x,
        y = dy - t * d.y
      back = min(back, a.z + t * d.z - clearance + (x * x + y * y) / (2 * width))
    }
    return back
  }
  class HairPanel {
    constructor(parent, kind, id) {
      const strand = bakeLocal(parent)
      this.mesh = strand
      strand.material = hairFinish
      strand.matrixAutoUpdate = false
      strand.frustumCulled = false
      const pos = (this.pos = strand.geometry.attributes.position)
      pos.setUsage(T.DynamicDrawUsage)
      this.rest = pos.array.slice()
      this.kind = kind
      this.id = id
      this.first = kind === 'curl' ? 138 : id === 1 ? 15 : 92
      this.last = kind === 'curl' ? 249 : [266, 68, 249, 292][id]
      this.rows = id === 1 ? 3 : 8
      this.nodes = []
      this.links = []
      const root = kind === 'curl' ? 58 : 0
      for (let j = 0; j < this.rows; j++) {
        const t = j / (this.rows - 1)
        for (let i = 0; i < 3; i++) {
          const free = sm((t - 0.054) / 0.89)
          const rest = V(
            kind === 'curl' ? root + (i - 1) * 12 : (i - 1) * 52,
            hipRow - mix(this.first, this.last, t),
            kind === 'curl' ? 16 : -49
          )
          const n = {
            rest,
            p: rest.clone(),
            old: rest.clone(),
            goal: rest.clone(),
            mass: free,
            limit: free * (id === 1 ? 6 : kind === 'curl' ? 19 : 42),
          }
          const m = this.nodes.length
          for (const k of [j ? m - 3 : -1, i ? m - 1 : -1, i && j ? m - 4 : -1])
            if (k >= 0) this.links.push([n, this.nodes[k], rest.distanceTo(this.nodes[k].rest)])
          this.nodes.push(n)
        }
      }
      // Precompute guide and contact weights for every vertex.
      this.influence = new Float32Array(pos.count * 6)
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = -pos.getY(i)
        const across = clamp((x - root) / (kind === 'curl' ? 12 : 52), -1, 1) + 1
        const down = clamp((y - this.first) / (this.last - this.first)) * (this.rows - 1)
        const row = min(this.rows - 2, floor(down)),
          col = min(1, floor(across))
        const w = id === 1 ? 0 : kind === 'curl' ? sm((y - 140) / 39) : sm((y - 113) / 74)
        const guard = kind === 'curl' ? sm((y - 96) / 48) : sm((y - 123) / 36)
        // The long styles can bend at the sides and nape. Pin the crown and brow.
        const arm = id !== 1 && kind === 'back' ? max(sm((y - 100) / 36), sm((abs(x) - 32) / 13)) : 0
        this.influence.set([row * 3 + col, across - col, down - row, w, guard, arm], 6 * i)
      }
    }
    simulate(steps, fresh, force, tilt, body) {
      if (!steps && !fresh) return
      const dv = V(),
        h = hairStep,
        damping = Math.exp(-12 * h)
      for (const n of this.nodes) {
        n.goal.copy(n.rest)
        if (this.id !== 1) n.goal.z -= n.mass * (this.kind === 'curl' ? 3 : 8 + 18 * max(0, tilt))
        if (fresh || !n.mass) {
          n.p.copy(n.goal)
          n.old.copy(n.p)
        }
      }
      for (let k = 0; k < steps; k++) {
        for (const n of this.nodes) {
          if (!n.mass) continue
          const { old, p, mass, goal } = n
          dv.subVectors(p, old).multiplyScalar(damping).clampLength(0, 390 * h)
          old.copy(p)
          p.add(dv).addScaledVector(force, mass * h * h)
          p.lerp(goal, 1 - Math.exp(-mix(410, 119, mass) * h * h))
        }
        for (let pass = 0; pass < 4; pass++) {
          for (const [a, b, len] of this.links) {
            const m = a.mass + b.mass
            if (!m) continue
            dv.subVectors(b.p, a.p)
            const d = max(0.0001, dv.length())
            dv.multiplyScalar((0.69 * (d - len)) / d / m)
            a.p.addScaledVector(dv, a.mass)
            b.p.addScaledVector(dv, -b.mass)
          }
          for (const n of this.nodes) {
            if (!n.mass) continue
            const p = n.p
            dv.subVectors(p, n.goal).clampLength(0, n.limit)
            p.copy(n.goal).add(dv)
            if (this.id === 1) continue
            if (this.kind === 'curl') {
              p.x = max(49, p.x)
              p.z = clamp(p.z, -9, 25)
            } else {
              const w = sm((121 - p.y) / 67)
              // Shoulder and upper-arm contacts always displace the panel backward.
              for (const c of body) {
                dv.subVectors(p, c.a)
                const f = clamp(dv.dot(c.d) * c.inv)
                dv.addScaledVector(c.d, -f)
                const radius = c.r + 13,
                  r2 = radius * radius - dv.x * dv.x - dv.y * dv.y
                if (r2 > 0 && dv.z < radius && dv.z > -radius) p.z -= max(0, sqrt(r2) + dv.z) * w * 0.42
              }
              p.z = clamp(p.z, n.goal.z - n.limit, -46)
            }
          }
        }
        // A fast arm crossing a strand must not fling a guide to the far
        // side of its contact volume in one simulation step.
        for (const n of this.nodes)
          if (n.mass) {
            dv.subVectors(n.p, n.old).clampLength(0, 382 * h)
            n.p.copy(n.old).add(dv)
          }
      }
    }
    fit(neckInSpine, spineInNeck, alpha, arms) {
      this.mesh.matrix.copy(spineInNeck)
      this.mesh.matrixWorldNeedsUpdate = true
      const val = this.pos.array,
        rest = this.rest,
        p = V(),
        a = V(),
        b = V()
      const data = this.influence,
        ns = this.nodes
      for (const n of ns) {
        n.offset ??= V()
        n.offset.lerpVectors(n.old, n.p, alpha).sub(n.rest)
      }
      for (let i = 0, k = 0; i < val.length; i += 3, k += 6) {
        const base = data[k],
          fx = data[k + 1],
          fy = data[k + 2],
          w = data[k + 3],
          guard = data[k + 4],
          arm = data[k + 5]
        p.fromArray(rest, i).applyMatrix4(neckInSpine)
        if (w) {
          p.x = mix(p.x, rest[i], w)
          p.y = mix(p.y, hipRow + rest[i + 1], w)
          p.z = mix(p.z, rest[i + 2], w)
        }
        a.copy(ns[base].offset).lerp(ns[base + 1].offset, fx)
        b.copy(ns[base + 3].offset).lerp(ns[base + 4].offset, fx)
        p.add(a.lerp(b, fy))
        if (this.id !== 1 && guard) {
          if (this.kind === 'curl') {
            // Drape the curl down the jersey, in front of the upper arm.
            p.x = mix(p.x, 13 + rest[i] * 0.76 + a.x * 0.55, guard)
            p.z = mix(p.z, 32 + (rest[i + 2] + a.z) * 0.57, guard)
            if (w) {
              // Seen from the side, the inside of the arm bounds the curl's swing.
              const inside = armDepth(b.set(p.z, p.y, p.x), arms, 24)
              p.x = mix(p.x, min(p.x, max(19, inside)), w)
            }
          } else {
            const side = sm((abs(p.x) - 42) / 24)
            const back = -34 + side * 23
            p.z = mix(p.z, min(p.z, back), guard)
          }
        }
        if (arm) {
          // Spread contact across the wide lower faces and keep the layers
          // of a curl apart when the arm presses against it.
          const back = armDepth(p, arms, this.id === 2 ? 48 : 26 + 46 * guard)
          const layer = min(0, rest[i + 2] + 16) * 0.6
          p.z = mix(p.z, min(p.z, back + layer), arm)
        }
        p.toArray(val, i)
      }
      this.pos.needsUpdate = true
    }
  }
  class HairMotion {
    constructor(id, back, curl) {
      this.panels = [new HairPanel(back, 'back', id)]
      if (curl) this.panels.push(new HairPanel(curl, 'curl', id))
      this.innerArm = curl ? [] : null
      this.center = V()
      this.speed = V()
      this.force = V()
      this.spine = new T.Matrix4()
      this.inverse = new T.Matrix4()
      this.neck = new T.Matrix4()
      this.reset()
    }
    reset() {
      this.time = null
      this.turn = 0
      this.speed.set(0, 0, 0)
    }
    begin(spine) {
      this.spine.copy(spine)
      this.inverse.copy(spine).invert()
      this.body = []
      this.arms = []
      if (this.innerArm) this.innerArm.length = 0
      this.body.push({ a: V(0, 0, 0), d: V(0, 116, 0), inv: 1 / (116 * 116), r: 32 })
    }
    add(a, b, r, clearance = 0) {
      a = a.clone().applyMatrix4(this.inverse)
      const d = b.clone().applyMatrix4(this.inverse).sub(a)
      this.body.push({ a, d, r, inv: 1 / max(0.001, d.lengthSq()) })
      if (clearance) {
        this.arms.push(armSegment(a, d, clearance))
        // Swap X and Z to use the same contact calculation along the left arm.
        if (this.innerArm && a.x > 0)
          this.innerArm.push(armSegment(V(a.z, a.y, a.x), V(d.z, d.y, d.x), clearance))
      }
    }
    update(p, root, neck) {
      const fresh = this.time === null || tm - this.time > 0.17 || tm < this.time
      const dt = fresh ? 0 : tm - this.time
      this.time = tm
      const center = V().setFromMatrixPosition(root)
      center.y += p.hip
      if (fresh) {
        this.force.set(0, 0, 0)
        this.speed.set(0, 0, 0)
        this.turn = 0
      } else if (dt > 0) {
        const v = center.clone().sub(this.center).divideScalar(dt)
        const rate = clamp(atan2(sin(p.yaw - this.yaw), cos(p.yaw - this.yaw)) / dt, -7, 7)
        this.turn = mix(this.turn, rate, 1 - Math.exp(-13 * dt))
        const accel = V()
          .subVectors(this.speed, v)
          .divideScalar(dt)
          .clampLength(0, 25)
          .applyAxisAngle(up, -p.yaw)
        this.speed.lerp(v, 1 - Math.exp(-44 * dt))
        v.applyAxisAngle(up, -p.yaw)
        accel.x += this.turn * 2.1 - 1.8 * v.x - 9 * p.lean
        accel.y -= 3.2
        accel.z -= 2.6 * v.z + 4 * abs(v.y) + 1.9
        this.force.lerp(accel.clampLength(0, 32).multiplyScalar(1 / unit), 1 - Math.exp(-27 * dt))
      }
      this.center.copy(center)
      this.yaw = p.yaw
      this.neck.multiplyMatrices(this.inverse, neck)
      const inv = this.neck.clone().invert()
      this.remainder = fresh ? 0 : this.remainder + dt
      const steps = floor(this.remainder / hairStep)
      this.remainder -= steps * hairStep
      for (const panel of this.panels) {
        panel.simulate(steps, fresh, this.force, p.tilt, this.body)
        panel.fit(this.neck, inv, this.remainder / hairStep, panel.kind === 'curl' ? this.innerArm : this.arms)
      }
    }
  }
  function makeModel(id) {
    const g = group(),
      neck = group(g),
      cap = group(neck),
      back = group(neck),
      spine = group(g),
      curl = id === 2 ? group(neck) : null
    makeFace(id, neck, cap)
    ;[eliseHair, mayaHair, liviaHair, jolieHair][id](cap, back, curl)
    bakeLocal(cap).material = hairFinish
    const hair = new HairMotion(id, back, curl)
    const visor = id === 1 ? block(neck, trim, 0, 75, 0, 95, 15, 87, 7) : null
    const shirts = teamKits.map((colors) => makeKit(id, spine, colors))
    return { g, neck, spine, hair, visor, shirts }
  }
  const models = cast.map((_, i) => makeModel(i))
  function equip(id, t) {
    const player = models[id]
    player.colors = teamKits[t]
    player.shirts.forEach((shirt, i) => (shirt.visible = i === t))
    if (player.visor) player.visor.material = mat(player.colors.kit)
  }
  const bodies = new T.InstancedMesh(
    softBox(1, 1, 1, 0.095),
    new T.MeshPhongMaterial({ specular: 0x292322, shininess: 14 }),
    490
  )
  bodies.castShadow = bodies.receiveShadow = true
  bodies.frustumCulled = false
  bodies.instanceMatrix.setUsage(T.DynamicDrawUsage)
  world.add(bodies)
  let slot = 0
  const dummy = new T.Object3D(),
    boneMatrix = new T.Matrix4(),
    rotQ = new T.Quaternion()
  const colorCache = new Map()
  function ink(c) {
    if (!colorCache.has(c)) colorCache.set(c, C(c))
    return colorCache.get(c)
  }
  function part(c, v, w, h, d, m, q = null) {
    dummy.position.copy(v)
    dummy.scale.set(w, h, d)
    if (q) dummy.quaternion.copy(q)
    else dummy.quaternion.identity()
    dummy.updateMatrix()
    bodies.setMatrixAt(slot, boneMatrix.multiplyMatrices(m, dummy.matrix))
    bodies.setColorAt(slot++, ink(c))
  }
  function syncBodies() {
    bodies.count = slot
    bodies.instanceMatrix.needsUpdate = true
    bodies.instanceColor.needsUpdate = true
  }
  function segment(m, c, a, b, w, d = w, pad = 0.005) {
    let dir = b.clone().sub(a),
      l = dir.length()
    rotQ.setFromUnitVectors(up, dir.normalize())
    part(c, a.clone().lerp(b, 0.5), w, l + pad, d, m, rotQ)
  }
  function hinge(a, b, pole, upper, lower = upper) {
    const axis = b.clone().sub(a),
      l = clamp(axis.length(), abs(upper - lower) + 0.001, upper + lower)
    axis.normalize()
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    const along = (upper * upper - lower * lower + l * l) / (2 * l)
    const end = a.clone().addScaledVector(axis, l)
    const mid = a
      .clone()
      .addScaledVector(axis, along)
      .addScaledVector(pole, sqrt(max(0, upper * upper - along * along)))
    return [mid, end]
  }
  const down = V(0, -1, 0)
  // Keep the flat faces aligned as a limb straightens. Insets leave space
  // for the narrower pegs between the bevelled blocks.
  function limb(root, c, a, b, w, d, start, end) {
    const dir = b.clone().sub(a),
      length = dir.length()
    dir.normalize()
    const center = a.clone().addScaledVector(dir, (length + start - end) * 0.5)
    part(c, center, w, length - start - end, d, root, rotQ.setFromUnitVectors(down, dir))
  }
  function trainer(root, foot, kit, sole, yaw, pitch) {
    const shoe = root
      .clone()
      .multiply(new T.Matrix4().makeTranslation(foot.x, foot.y, foot.z))
      .multiply(new T.Matrix4().makeRotationY(yaw))
      .multiply(new T.Matrix4().makeRotationX(pitch))
    const piece = (c, x, y, z, w, h, d, r = 0) =>
      part(c, V(x, y, z), w, h, d, shoe, r ? rotQ.setFromAxisAngle(V(1, 0, 0), r) : null)

    piece(trim, 0, -16, 3, 42, 35, 59)
    piece(trim, 0, -23, 26, 44, 25, 39)
    piece(0xfff4f1, 0, -4, 19, 28, 16, 17, 0.24)
    piece(trim, 0, -10, 25, 32, 6, 14, 0.24)
    for (let s of [-1, 1]) piece(kit, s * 21, -5, -1, 4.25, 16, 9)
    piece(kit, 0, -9, -16, 46, 21, 22)
    piece(kit, 0, -15, 4, 45.8, 10, 19)
    piece(sole, 0, -39.5, -12, 47, 11, 34)
    piece(sole, 0, -38, 10, 44, 8, 13)
    piece(sole, 0, -39.5, 30, 48, 11, 35)
  }

  for (let i = 0; i < 4; i++) equip(i, i >> 1)
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.setPixelRatio(min(devicePixelRatio, 1.9))
  world.background = C(lab ? 0xc8ecf4 : 0x94dffb)
  world.fog = new T.Fog(world.background, lab ? 13 : 29, lab ? 36 : 57)
  world.add(new T.HemisphereLight(0xfff9f2, 0xffdac4, 1.76))
  const sun = new T.DirectionalLight(0xfff5dd, 2.13)
  sun.position.set(-6, 12, 5)
  world.add(sun)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 0.5, far: 38 })
  sun.shadow.bias = -0.00041
  sun.shadow.normalBias = 0.015
  const sky = new T.DirectionalLight(0xb8eaff, 1.13)
  sky.position.set(1, 3, -6)
  world.add(sky)
  let seed = 8862
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const aqua = 0x158ba7,
    white = 0xfffbec,
    dark = 0x193358,
    blue = 0x13417b,
    melon = 0xff613a,
    lemon = 0xffce40
  const rounded = (g, c, x, y, z, w, h, d, r = 0.067) => mesh(g, softBox(w, h, d, r, 2), c, x, y, z)
  const vertices = (points) => new T.BufferGeometry().setFromPoints(points)
  function horizontal(g, w, h, x, y, z, material) {
    const m = mesh(g, new T.PlaneGeometry(w, h), material, x, y, z, false)
    m.rotation.x = -PI / 2
    return m
  }
  const slab = group()
  function paintSurface(ctx, w, h) {
    const scale = w / 18
    ctx.translate(w / 2, h / 2)
    ctx.scale(scale, scale)
    const fill = (color, x, y, w, h) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    }
    const path = (x, y, X, Y) => {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(X, Y)
      ctx.stroke()
    }
    const circle = (x, y, r, a = 0, b = TAU) => {
      ctx.beginPath()
      ctx.arc(x, y, r, a, b)
      ctx.stroke()
    }
    const text = (word, x, z, size, color, style = 'italic 1000') => {
      ctx.save()
      ctx.translate(x, z)
      ctx.font = style + ' ' + size * 100 + 'px DM,Arial,sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = color
      ctx.scale(0.01, 0.01)
      ctx.fillText(word, 0, 0)
      ctx.restore()
    }
    fill(lab ? '#b1dfe4' : '#176695', -9, -7.125, 18, 14.25)
    ctx.lineCap = 'round'
    ctx.lineWidth = 0.055
    if (lab) {
      ctx.strokeStyle = 'rgba(255,255,255,.33)'
      ctx.lineWidth = 0.014
      for (let i = -9; i <= 9; i++) {
        path(i, -7.2, i, 7.2)
        path(-9, i, 9, i)
      }
      ctx.lineWidth = 0.047
      ctx.strokeStyle = '#e6fdfb'
      circle(0, 0.44, 1.82)
      path(-2.45, 0.44, 2.45, 0.44)
      for (const k of [-1, 1]) path(k * 2.45, 0.44, k * 2.45, -5.5)
      path(-7.5, -5.5, 7.5, -5.5)
      circle(0, -3.8, 6.3, 0, PI)
      return
    }
    // Painted competition area, key and perimeter.
    fill('#27b7cc', -7.5, -5.55, 15, 11.1)
    ctx.beginPath()
    ctx.arc(0, -3.8, 6.3, 0, PI)
    ctx.lineTo(-6.3, -5.55)
    ctx.lineTo(6.3, -5.55)
    ctx.closePath()
    ctx.fillStyle = '#36cbbf'
    ctx.fill()
    fill('#fe9c46', -2.45, -5.55, 4.9, 5.99)
    ctx.fillStyle = '#ff8050'
    ctx.beginPath()
    ctx.arc(0, -3.8, 1.37, 0, PI)
    ctx.fill()
    fill('#ff8050', -1.37, -5.55, 2.74, 1.75)
    ctx.strokeStyle = '#ffffee'
    ctx.strokeRect(-7.5, -5.55, 15, 11.1)
    ctx.strokeRect(-2.45, -5.55, 4.9, 5.99)
    circle(0, -3.8, 6.3, 0, PI)
    circle(0, 0.44, 1.82, 0, PI)
    ctx.setLineDash([0.198, 0.164])
    circle(0, 0.44, 1.82, PI, TAU)
    ctx.setLineDash([])
    circle(0, -3.8, 1.37, 0, PI)
    for (let k of [-1, 1]) {
      path(6.3 * k, -5.55, 6.3 * k, -3.8)
      path(1.37 * k, -5.55, 1.37 * k, -3.8)
      for (let j = 0; j < 4; j++) {
        const z = -3.67 + j * 0.915
        path(2.45 * k, z, 2.67 * k, z)
      }
      for (let j = 0; j < 3; j++) {
        ctx.strokeStyle = j === 0 ? '#ffcf48' : '#56cce0'
        ctx.lineWidth = 0.092
        path(k * (7.88 + 0.238 * j), -4.76, k * (7.88 + 0.238 * j), 4.76)
      }
      ctx.lineWidth = 0.055
      ctx.strokeStyle = '#ffffee'
      path(7.2 * k, 0.54, 7.5 * k, 0.54)
      ctx.save()
      ctx.translate(k * 4.64, -6.01)
      ctx.scale(1, 0.79)
      text('H O O P   T W O S', 0, 0, 0.55, '#b1eaf6')
      ctx.restore()
    }
    // A sunrise, waves and type painted into the asphalt.
    ctx.save()
    ctx.translate(0, 4.24)
    ctx.fillStyle = '#ffda60'
    ctx.beginPath()
    ctx.arc(-1.762, -0.059, 0.58, PI, TAU)
    ctx.fill()
    ctx.strokeStyle = '#fff9d9'
    ctx.lineWidth = 0.076
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      for (let x = 0; x <= 65; x++) {
        const q = x / 65
        ctx.lineTo(-2.424 + q * 1.31, 0.062 + i * 0.157 + sin(q * TAU * 1.55) * 0.044)
      }
      ctx.stroke()
    }
    text('PALM', 0.24, -0.035, 0.873, '#f5fff1')
    text('P I E R', 0.22, 0.481, 0.516, '#f5fff1')
    ctx.restore()
    ctx.globalAlpha = 0.07
    ctx.strokeStyle = '#125b83'
    ctx.lineWidth = 0.014
    for (let x = -9; x < 9; x += 3) path(x, -7.125, x, 7.125)
    for (let z = -6; z < 7; z += 3) path(-9, z, 9, z)
    ctx.globalAlpha = 0.1
    for (let i = 0; i < 54000; i++)
      fill(
        rand() > 0.5 ? '#fff' : '#053661',
        rand() * 18 - 9,
        rand() * 14.25 - 7.125,
        0.008 + rand() * 0.019,
        0.01 + rand() * 0.012
      )
  }
  const courtMap = canvasMap(2304, 1824, paintSurface)
  courtMap.anisotropy = 8
  const ground = horizontal(slab, 18, 14.25, 0, 0, 0, new T.MeshLambertMaterial({ map: courtMap }))
  if (lab) {
    horizontal(slab, 200, 200, 0, -0.038, 0, new T.MeshLambertMaterial({ color: 0xb1dfe4 }))
  } else rounded(slab, 0x38507a, 0, -0.277, 0, 18.14, 0.52, 14.41, 0.095)
  // Hoop assembly. A close view reveals the individual diagonal cords.
  const hoop = group(),
    post = group(hoop)
  rounded(post, dark, 0, 0.148, -5.959, 1.28, 0.31, 1.38, 0.11)
  rounded(post, blue, 0, 1.241, -5.82, 0.56, 2.42, 0.63, 0.093)
  for (let j = 0; j < 3; j++)
    box(post, j === 0 ? lemon : white, 0, 1.73 - 0.215 * j, -5.5, 0.34, 0.097, 0.026, 0, 0, 0.25)
  beam(post, dark, V(0, 2.07, -5.82), V(0, 3.39, -5.39), 0.154, true)
  beam(post, dark, V(0, 3.39, -5.39), V(0, 3.39, -4.29), 0.145, true)
  beam(post, white, V(0, 2.408, -5.676), V(0, 2.962, -4.346), 0.069, true)
  for (const k of [-1, 1]) {
    box(post, white, k * 1.071, 3.543, -4.264, 0.079, 1.381, 0.102)
    box(post, white, 0, 3.543 + k * 0.658, -4.264, 2.199, 0.079, 0.108)
    box(post, white, k * 0.382, 3.313, -4.199, 0.05, 0.545, 0.04)
    box(post, white, 0, 3.313 + k * 0.263, -4.199, 0.794, 0.05, 0.04)
  }
  rounded(post, blue, 0, 2.899, -4.27, 2.286, 0.142, 0.175, 0.043)
  box(post, melon, 0, 3.022, -4.153, 0.31, 0.106, 0.265)
  const ring = mesh(hoop, new T.TorusGeometry(0.291, 0.032, 10, 56), 0xff421a, 0, 3.05, -3.8)
  ring.rotation.x = PI / 2
  const stand = batch(post)
  stand.material = paint.clone()
  const glass = mesh(
    hoop,
    new T.BoxGeometry(2.082, 1.276, 0.052),
    new T.MeshPhongMaterial({ color: 0xd0f7ff, transparent: true, opacity: 0.48, depthWrite: false }),
    0,
    3.543,
    -4.26,
    false
  )
  const net = group(hoop),
    netPoint = (i, j) =>
      V(
        (0.291 - 0.017 * j - 0.029 * sin(j * 0.64)) * cos((i * TAU) / 12),
        -0.092 * j,
        (0.291 - 0.017 * j - 0.029 * sin(j * 0.64)) * sin((i * TAU) / 12)
      )
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 5; j++)
      for (const k of [-1, 1]) {
        const x = i + j * 0.5
        beam(net, white, netPoint(x, j), netPoint(x + 0.5 * k, j + 1), 0.0093)
      }
  batch(net)
  net.position.set(0, 3.039, -3.8)
  const ball = group(),
    ballShade = shadeSpot(fx, 0.611, 0.61, 0x342537)
  mesh(
    ball,
    new T.SphereGeometry(0.165, 36, 24),
    new T.MeshPhongMaterial({ color: 0xff651c, specular: 0x55200e, shininess: 12 })
  )
  const seam = 0x341d21
  for (let i = 0; i < 4; i++) {
    let pts = []
    for (let j = 0; j < 64; j++) {
      const a = (TAU * j) / 64,
        w = (i === 2 ? 1 : -1) * (0.789 + 0.437 * cos(2 * a))
      pts.push(
        (i === 0 ? V(sin(a), cos(a), 0) : i === 1 ? V(0, cos(a), sin(a)) : V(sin(a), cos(a), w))
          .normalize()
          .multiplyScalar(0.165)
      )
    }
    mesh(ball, new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 64, 0.00565, 5, true), seam)
  }
  batch(ball)
  // A fine ring and translucent fill indicate a ball hidden by a player.
  const locator = group()
  if (!lab) {
    const fill = mesh(
      locator,
      new T.CircleGeometry(0.164, 32),
      new T.MeshBasicMaterial({
        color: 0xff7739,
        depthWrite: false,
        depthFunc: T.GreaterDepth,
        transparent: true,
        opacity: 0.75,
      }),
      0,
      0,
      0,
      false
    )
    const edge = mesh(
      locator,
      new T.RingGeometry(0.159, 0.186, 48),
      new T.MeshBasicMaterial({
        color: 0xfff9ce,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        depthTest: false,
      }),
      0,
      0,
      0,
      false
    )
    fill.renderOrder = 11
    edge.renderOrder = 12
  }
  const decor = [],
    boats = []
  if (!lab) {
    const base = group()
    horizontal(world, 170, 170, 0, -1.36, 0, new T.MeshLambertMaterial({ color: 0x49cbe3 }))
    for (let j = 0; j < 1810; j++) {
      const x = rand() * 74 - 37,
        z = rand() * 74 - 37
      if (abs(x) > 10 || abs(z) > 9)
        box(
          base,
          [0x99eff5, 0x50c2e2, 0xfff8c6, 0x77e0e8][j % 4],
          x,
          -1.33 + rand() * 0.029,
          z,
          0.1 + rand() * 0.89,
          0.014,
          0.03 + rand() * 0.07
        )
    }
    for (const k of [-1, 1]) {
      for (let i = 0; i < 45; i++)
        box(base, i % 3 ? 0xe5ac71 : 0xf0b778, k * 9.943, -0.199, i * 0.392 - 8.64, 1.802, 0.302, 0.377)
      for (let i = 0; i < 45; i++)
        box(base, i % 3 ? 0xf5ba80 : 0xfec684, i * 0.4 - 8.79, -0.198, k * 8.04, 0.385, 0.302, 1.76)
      box(base, dark, 0, -0.581, 8.95 * k, 21.78, 0.806, 0.088)
      box(base, dark, k * 10.82, -0.581, 0, 0.088, 0.806, 17.94)
      for (let i = -5; i <= 5; i++) {
        cylinder(base, 0x67404a, i * 2, -0.55, 8.98 * k, 0.144, 1.76)
        cylinder(base, white, i * 2, 0.31, 8.98 * k, 0.153, 0.084)
        cylinder(base, dark, k * 10.68, -0.6, i * 1.59, 0.144, 1.512)
      }
    }
    batch(base)
    for (let j = 0; j < 4; j++) {
      const side = group()
      const rail = group(side, 0, 0, 0, (j * PI) / 2)
      const edge = j % 2 ? 10.43 : 8.68,
        len = j % 2 ? 8.6 : 10.45
      for (let i = 0; i <= 12; i++) cylinder(rail, 0xeff5e9, (i / 6 - 1) * len, 0.474, -edge, 0.052, 1.02)
      for (let h of [0.304, 0.92]) box(rail, white, 0, h, -edge, 2 * len + 0.084, 0.073, 0.073)
      if (j !== 2) {
        for (let k of [-1, 1]) {
          const city = group(rail, k * (7 + rand() * 10), -1.38, -22 - rand() * 4)
          // A waterfront promenade separates the skyline from the bay.
          rounded(city, 0x7e9ca9, 0, 0.17, 1.49, 15.5, 0.536, 9.21, 0.209)
          rounded(city, 0xffdfad, 0, 0.479, 1.49, 15.61, 0.154, 9.259, 0.069)
          for (let i = -7; i <= 7; i++) {
            cylinder(city, 0x866449, i, 0.923, 5.62, 0.082, 0.81)
            orb(city, i % 2 ? 0x48a780 : 0x409d70, i, 1.401, 5.62, 0.514, 0)
          }
          for (let c = 0; c < 16; c++) {
            const w = 1 + rand() * 1.76,
              h = 1.4 + rand() * 4.4,
              z = rand() * 4,
              x = rand() * 12 - 6
            box(city, [0x75b6cb, 0xffe4bd, 0x76b3d9, 0xedaf9d, 0x538fb7][c % 5], x, h * 0.5, z, w, h, w)
            box(city, white, x, h, z, w + 0.08, 0.13, w + 0.09)
            for (let r = 0.63; r < h - 0.24; r += 0.65)
              box(city, 0x5491bc, x, r, z + w / 2, w * 0.624, 0.22, 0.053)
          }
        }
      }
      function palm(x, z, h) {
        const tree = group(rail, x, 0, z),
          trunk = 0xab6446
        const bend = rand() * 1.65 - 0.81
        for (let i = 0; i < 9; i++) {
          const pt = (j) => V(bend * (j / 9) ** 2, (h * j) / 9, 0)
          beam(tree, i % 3 ? trunk : 0xc57845, pt(i), pt(i + 1), 0.222 - i * 0.011)
          cylinder(tree, 0x804447, pt(i).x, pt(i).y, 0, 0.243 - i * 0.011, 0.065)
        }
        for (let i = 0; i < 13; i++) {
          const angle = i * 2.399,
            height = i % 2 ? 0.16 : 0.533,
            len = 1.63 + rand() * 0.85
          const ps = [],
            colors = [0x1c9b6a, 0x0c7860, 0x82c847, 0x44ae4c]
          for (let n = 0; n <= 8; n++) {
            const f = n / 8,
              r = f * len,
              y = h + 0.08 + sin(f * PI) * 0.61 + height * 1.4 * f - f * f * 1.18,
              w = sin(f ** 0.89 * PI) * 0.47
            ps.push(
              [V(r, y - w * 0.52, -w), V(r, y, 0), V(r, y - w * 0.52, w)].map((v) =>
                v.applyAxisAngle(up, angle).add(V(bend, 0, 0))
              )
            )
          }
          const pts = []
          for (let n = 0; n < 8; n++)
            for (let m = 0; m < 2; m++)
              for (const v of [
                ps[n][m],
                ps[n + 1][m],
                ps[n][m + 1],
                ps[n + 1][m],
                ps[n + 1][m + 1],
                ps[n][m + 1],
              ])
                pts.push(v.x, v.y, v.z)
          mesh(tree, geo(pts), colors[i % 4])
        }
        for (let i = 0; i < 3; i++)
          orb(tree, 0xe1a735, bend + 0.253 * cos(i * 2), h - 0.19, 0.288 * sin(i * 2), 0.195)
      }
      function bench(x, z) {
        for (let k of [-1, 1]) {
          box(rail, dark, x + k * 1.195, 0.255, z, 0.108, 0.48, 0.54)
          box(rail, dark, x + k * 1.195, 0.568, z - 0.279, 0.077, 0.91, 0.066)
        }
        for (let n = -1; n < 2; n++) box(rail, 0xf8a547, x, 0.479, z + n * 0.209, 2.922, 0.114, 0.186)
        for (let i = 0; i < 2; i++) box(rail, 0xffc061, x, 0.736 + i * 0.235, z - 0.284, 2.922, 0.183, 0.086)
        cylinder(rail, blue, x + 0.904, 0.716, z, 0.093, 0.366)
        cylinder(rail, white, x + 0.904, 0.921, z, 0.084, 0.063)
        rounded(rail, melon, x - 0.728, 0.726, z, 0.728, 0.404, 0.459, 0.12)
        box(rail, white, x - 0.728, 0.814, z, 0.743, 0.045, 0.467)
      }
      if (!j) {
        for (let k of [-1, 1]) {
          palm(8.578 * k, -7.74, 4.33 + rand() * 1.52)
          bench(k * 4.167, -7.95)
          const x = k * 6.41
          cylinder(rail, white, x, 1.42, -8.136, 0.047, 2.938)
          const can = group(rail, x, 2.664, -8.136)
          for (let i = 0; i < 12; i++) {
            const v = (a) => [1.27 * sin((a * PI) / 6), -0.415, 1.27 * cos((a * PI) / 6)]
            mesh(can, geo([0, 0, 0, ...v(i), ...v(i + 1)]), i % 2 ? white : k < 0 ? melon : lemon)
          }
          orb(can, white, 0, 0.041, 0, 0.108)
        }
      }
      if (j % 2) {
        bench(1, -9.654)
        palm(-5.114, -9.831, 4.942)
        for (let n = -2; n <= 2; n++) {
          const x = n * 1.184 + 3.905
          box(rail, 0x0a7092, x, 0.446, -9.08, 1.16, 0.884, 0.122)
          for (const k of [-1, 1])
            box(rail, k === 1 ? white : lemon, x + k * 0.158, 0.436, -9.01, 0.143, 0.49, 0.031, 0, 0, -0.49)
        }
      }
      if (j === 2) {
        palm(-8.82, -8.44, 4.72)
        palm(8.823, -8.444, 5.156)
      }
      batch(side)
      decor.push(side)
    }
    for (const [x, z, sz] of [
      [-5, -14, 0.81],
      [5, -16, 1.12],
      [13, -17, 0.96],
      [-13, -19, 1.46],
      [1.92, -21, 0.59],
    ]) {
      const vessel = group(),
        sail = group(vessel)
      box(sail, white, 0, 0, 0, 2, 0.39, 0.717)
      box(sail, blue, 0, -0.21, 0, 1.813, 0.21, 0.581)
      cylinder(sail, dark, 0, 1.36, 0, 0.03, 2.871)
      mesh(sail, geo([-0.106, 0.412, 0, -1.022, 0.411, 0, -0.106, 2.726, 0]), white)
      mesh(sail, geo([0.098, 0.412, 0, 1, 0.411, 0, 0.098, 2.142, 0]), x > 0 ? melon : lemon)
      batch(vessel)
      vessel.position.set(x, -1.126, z)
      vessel.scale.setScalar(sz)
      boats.push(vessel)
    }
  }
  const contact = cast.map(() => shadeSpot(fx, 1.35, 0.413, 0x27354b))
  const ringMark = mesh(
    fx,
    new T.RingGeometry(0.595, 0.652, 64),
    new T.MeshBasicMaterial({ color: white, opacity: 0.98, transparent: true }),
    0,
    0.018,
    0,
    false
  )
  ringMark.rotation.x = -PI / 2
  const bones = new T.Group()
  world.add(bones)
  const lines = new T.BufferGeometry(),
    pins = new T.BufferGeometry()
  const jointData = new Float32Array(180)
  lines.setAttribute('position', new T.BufferAttribute(jointData, 3))
  pins.setAttribute('position', lines.attributes.position)
  const stick = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({ color: 0x12234c, depthTest: false, transparent: true })
  )
  const dots = new T.Points(
    pins,
    new T.PointsMaterial({
      size: 9,
      sizeAttenuation: false,
      depthTest: false,
      transparent: true,
      color: 0xffff75,
    })
  )
  bones.add(stick, dots)
  stick.renderOrder = 48
  dots.renderOrder = 49
  stick.frustumCulled = dots.frustumCulled = false
  let count = 0
  function player(p, highlight) {
    const { id } = p,
      { sk, collar } = cast[id],
      {
        g,
        spine,
        neck,
        hair,
        colors: { kit, sole },
      } = models[id]
    const root = new T.Matrix4().makeRotationY(p.yaw).setPosition(p.x, p.jump, p.z)
    const frame = root.clone().scale(V(unit, unit, unit))
    frame.decompose(g.position, g.quaternion, g.scale)
    const hip = p.hip / unit
    const disc = contact[id]
    disc.position.set(p.x, 0.017, p.z)
    disc.scale.set(1.41, 0.898, 1)
    disc.material.opacity = 0.477 - 0.29 * clamp(p.jump)
    if (highlight) {
      ringMark.position.set(p.x, 0.019, p.z)
      ringMark.material.color.set(lab ? 0x2488bd : 0xfff9ab)
    }
    spine.position.set(0, hip, 0)
    spine.rotation.set(p.tilt, p.twist, p.lean, 'YXZ')
    spine.updateMatrix()
    neck.rotation.set(p.tilt * 0.433 + p.nod, p.look + 0.35 * p.twist, p.lean * 0.55, 'YXZ')
    // Rotate about the collar, keeping the jaw above the moving torso.
    neck.position
      .set(0, hipRow - collar, 0)
      .applyMatrix4(spine.matrix)
      .add(V(0, collar, 0).applyQuaternion(neck.quaternion))
    neck.updateMatrix()
    hair.begin(spine.matrix, hipRow - collar)
    const belt = frame.clone().multiply(spine.matrix)
    part(shorts, V(0, 9, 0), 85, 26, 56, belt)
    const bone = (a, b) => {
      if (!bones.visible || !highlight) return
      for (const end of [a, b]) {
        end
          .clone()
          .applyMatrix4(frame)
          .toArray(jointData, count * 3)
        count++
      }
    }
    const midHip = V(0, hip, 0),
      chest = V(0, hipRow - collar - 5, 0).applyMatrix4(spine.matrix)
    bone(midHip, chest)
    bone(chest, V(0, -88, 0).applyMatrix4(neck.matrix))
    for (const s of [-1, 1]) {
      const j = s > 0 ? 1 : 0,
        leg = V(s * 24, hip + 7, 0)
      const ankle = p.feet[j].clone().multiplyScalar(1 / unit)
      const [knee, foot] = hinge(leg, ankle, V(s * 0.198, 0.026, 1), 90, 75)
      const bend = sm((165 - leg.distanceTo(foot)) / 24)
      limb(frame, sk, leg, knee, 38, 46 - 7 * bend, 18, 15.5 - 10 * bend)
      limb(frame, shorts, leg, knee, 46, 56, -10 + 14 * bend, 62)
      const cuff = 14 + 7 * bend
      limb(frame, sk, knee, foot, 34, 37, 10 - 6 * bend, cuff - 2)
      const axis = V().subVectors(foot, leg).normalize()
      const pad = rotQ.setFromUnitVectors(down, axis)
      if (bend < 0.4) part(trim, knee.clone().addScaledVector(axis, -13), 37, 5, 42, frame, pad)
      part(shorts, knee, 39.5 + 3 * bend, 28 + 5 * bend, 44 + 3 * bend, frame, pad)
      limb(frame, trim, knee, foot, 38, 41, 75 - cuff, -13)
      trainer(frame, foot, kit, sole, p.turn[j], p.pitch[j])
      bone(midHip, leg)
      bone(leg, knee)
      bone(knee, foot)
      const shoulder = V(s * 43, hipRow - collar - 5, 0).applyMatrix4(spine.matrix)
      const hand = p.hands[j].clone().multiplyScalar(1 / unit)
      const high = sm((hand.y - shoulder.y - 12) / 93)
      // Guide Livia's elbow around her curls as the hand passes behind her hip.
      const reachBack = id === 2 ? sm((80 - hand.z) / 60) * sm((shoulder.y - hand.y) / 40) : 0
      const [elbow, palm] = hinge(
        shoulder,
        hand,
        V(s * (0.56 + high * 0.35 + 2 * reachBack), -0.73, -0.865 + high * 1.25),
        91,
        92
      )
      const room = sm((elbow.y - shoulder.y + 23) / 53) * (1 - sm((abs(elbow.z - shoulder.z) - 37) / 42))
      const headRoom = id === 0 ? 108 : id === 1 ? 62 : 78
      elbow.x = s * mix(s * elbow.x, max(s * elbow.x, headRoom), room)
      const forearm = elbow.distanceTo(palm)
      hair.add(leg, knee, 24)
      hair.add(shoulder, elbow, 19, 26)
      hair.add(elbow, palm, 18, 32)
      part(sk, shoulder.clone().add(V(-s * 5, -6, 0)), 18, 19, 20, frame)
      limb(frame, sk, shoulder, elbow, 28.5, 32, -0.5, 5)
      part(sk, elbow, 17, 17, 17, frame)
      limb(frame, sk, elbow, palm, 27, 31, 2.5, 22)
      limb(frame, s < 0 ? kit : trim, elbow, palm, 30, 33, forearm - 36, 17)
      limb(frame, sk, elbow, palm, 31, 34, forearm - 17, -16)
      bone(chest, shoulder)
      bone(shoulder, elbow)
      bone(elbow, palm)
    }
    hair.update(p, root, neck.matrix)
  }
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 108)
  let W,
    H,
    angle,
    tilt,
    zoom,
    view,
    cameraMode = 0,
    look = V(),
    track = false
  function resize() {
    W = canvas.clientWidth
    H = canvas.clientHeight
    if (!W || !H) return
    camera.aspect = W / H
    renderer.setSize(W, H, false)
  }
  function home(play, c = 0) {
    view = play
    cameraMode = c
    track = false
    angle = lab ? view.angle : [0.256, -0.813, 0.361][c]
    tilt = lab ? 0.218 : [0.513, 0.324, 0.366][c]
    zoom = 1
    look = V(0, 1.648, -0.239)
  }
  let pointers = new Map(),
    size = 0
  function magnify(f) {
    zoom = clamp(zoom * f, 0.51, lab ? 3.8 : 2.75)
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    size = 0
  }
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return
    const [px, py] = pointers.get(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.size === 1) {
      angle -= (e.clientX - px) * 0.007
      tilt = clamp(tilt + (e.clientY - py) * 0.005, 0.06, 1.46)
    } else {
      const [[x, y], [a, b]] = [...pointers.values()],
        d = hypot(x - a, y - b)
      if (size && d) magnify(d / size)
      size = d
    }
  }
  canvas.onlostpointercapture =
    canvas.onpointerup =
    canvas.onpointercancel =
      (e) => pointers.delete(e.pointerId)
  canvas.onwheel = (e) => {
    e.preventDefault()
    magnify(Math.exp(-e.deltaY * 0.0014))
  }
  function aim(frame, dt) {
    const focus = frame.actors[frame.focus]
    const aspect = camera.aspect
    let h, dis
    if (lab) {
      const width = view.radius
      h = max(width * 0.89, (width / max(0.58, aspect)) * 1.229)
      if (['dribble', 'cross', 'recover', 'cheer', 'through', 'reverse', 'behind', 'wrap'].includes(view.id))
        h = max(3.58, 3.09 / aspect)
      if (view.id === 'cross') h = max(h, 4.25 / aspect)
      if (view.id === 'pass' || view.id === 'bounce' || view.id === 'catch') h = max(3.985, 7.05 / aspect)
      const p = frame.actors[frame.subject]
      const close = V(p.x, 1.12 + p.jump * 0.926, p.z)
      look.copy(view.center).lerp(close, track ? 1 : sm((zoom - 1.19) / 0.89))
      if (track) h = max(3.71, 3.039 / aspect)
      dis = 10.78
    } else {
      const tight = cameraMode === 2
      h = tight
        ? max(8.827, 10.339 / aspect)
        : cameraMode === 1
          ? max(11.04, 16.6 / aspect)
          : max(12.289, (aspect < 0.83 ? 14.593 : 18.543) / aspect)
      dis = tight ? 17.355 : 24.5
      const shotLift = clamp((frame.ball.y - 2.3) / 1.7)
      const dest = tight
        ? V(focus.x * 0.618, 1.452 + 1.113 * shotLift, 0.586 * focus.z - 1.22).lerp(
            V(0, 2.29, -1.73),
            shotLift * 0.62
          )
        : V(0, 1.648 + 0.45 * shotLift, -0.239)
      if (aspect < 0.86) dest.y -= 0.53
      look.lerp(dest, 1 - Math.exp(-4.9 * dt))
      for (let j = 0; j < 4; j++) decor[j].visible = cos(angle - (j * PI) / 2) > -0.377
    }
    camera.fov = (360 / PI) * Math.atan(h / (2 * dis * zoom))
    camera.position
      .set(sin(angle) * cos(tilt), sin(tilt), cos(angle) * cos(tilt))
      .multiplyScalar(dis)
      .add(look)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
  }
  let trail = null
  function path(play, on) {
    if (trail) {
      world.remove(trail)
      trail.geometry.dispose()
      trail.material.dispose()
      trail = null
    }
    if (!on) return
    const pts = []
    for (let j = 0; j <= 156; j++) {
      let sample = play.at(((play.main || play.time) * j) / 156)
      if (sample.ball && !sample.basket) pts.push(sample.ball)
    }
    if (pts.length > 0) {
      trail = new T.Line(
        vertices(pts),
        new T.LineDashedMaterial({
          color: 0xe14c14,
          dashSize: 0.074,
          gapSize: 0.051,
          transparent: true,
          opacity: 0.796,
        })
      )
      trail.computeLineDistances()
      world.add(trail)
    }
  }
  function resetHair() {
    for (const m of models) m.hair.reset()
  }
  function render(frame, now, dt, joints = false) {
    if (now < tm) resetHair()
    tm = now
    slot = 0
    count = 0
    bones.visible = joints
    hoop.visible = !lab || ['block', 'shot', 'free', 'layup', 'dunk', 'rebound'].includes(view.id)
    for (const p of frame.actors) {
      const ok = !lab || view.visible.includes(p.id)
      models[p.id].g.visible = contact[p.id].visible = ok
      if (ok) player(p, p.id === (lab ? frame.subject : frame.focus))
    }
    syncBodies()
    if (bones.visible) {
      lines.setDrawRange(0, count)
      pins.setDrawRange(0, count)
      lines.attributes.position.needsUpdate = true
    }
    ball.visible = ballShade.visible = !!frame.ball
    if (frame.ball) {
      ball.position.copy(frame.ball)
      ball.rotation.set(-frame.spin, 0.24 + 0.36 * sin(frame.spin), 0.48)
      ballShade.position.set(frame.ball.x, 0.018, frame.ball.z)
      ballShade.material.opacity = 0.66 / (1 + frame.ball.y * 0.731)
    }
    net.scale.set(1 + 0.159 * frame.net, 1 + 0.389 * frame.net, 1 + 0.159 * frame.net)
    net.rotation.x = frame.net * 0.281
    boats.forEach((b, i) => {
      b.rotation.z = 0.063 * sin(i + tm * 1.9)
      b.position.y = -1.13 + 0.063 * cos(tm * 1.52 - i)
    })
    aim(frame, dt)
    const obstructs = cos(angle) < (lab ? -0.34 : -0.84)
    stand.material.transparent = obstructs
    stand.material.opacity = obstructs ? 0.099 : 1
    stand.material.depthWrite = !obstructs
    glass.visible = !obstructs
    if (!lab) {
      locator.position.copy(frame.ball)
      locator.quaternion.copy(camera.quaternion)
    }
    renderer.render(world, camera)
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  return {
    home,
    render,
    path,
    cast,
    magnify,
    resetHair,
    changePlay: (play) => {
      if (abs(angle - view.angle) < 0.001) angle = play.angle
      view = play
    },
    track: () => {
      track = true
    },
    turn: (a) => {
      angle = a
    },
    overhead: () => {
      tilt = 1.445
    },
  }
}
