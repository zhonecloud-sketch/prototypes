export const WIDTH = 1200;
export const HEIGHT = 630;
const radians = Math.PI / 180;
const scale = 195;
const round = (number) => +number.toFixed(2);
const a = 1.340264, b = -0.081106, c = 0.000893, d = 0.003796;

function equalEarthDerivative(t) {
  const t2 = t*t;
  return a + 3*b*t2 + t2**3*(7*c + 9*d*t2);
}

export function equalEarth(lon, lat) {
  const t = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * radians));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  return [
    WIDTH / 2 + scale * lon * radians * Math.cos(t) /
      (Math.sqrt(3) / 2 * equalEarthDerivative(t)),
    HEIGHT / 2 - scale * t * (a + b * t2 + t6 * (c + d * t2)),
  ];
}

export function earthUnitVector(x,y) {
  const north = (HEIGHT/2-y)/scale;
  let t = north/a;
  for (let i = 0; i < 5; i++) {
    const t2 = t*t;
    t -= (t*(a + b*t2 + t2**3*(c + d*t2))-north)/equalEarthDerivative(t);
  }
  const [sinT,cosT] = earthSinCos(t);
  const z = Math.max(-1,Math.min(1,2*sinT/Math.sqrt(3)));
  const radius = Math.sqrt(1-z*z);
  const lon = (x-WIDTH/2)/scale * Math.sqrt(3)/2 * equalEarthDerivative(t)/cosT;
  const [sinLon,cosLon] = earthSinCos(lon);
  return [radius*cosLon,radius*sinLon,z];
}

export function seededRandom(key) {
  let state = 2166136261;
  for (const char of String(key)) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function valueNoise(x,y,seed,smooth = true) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let tx = x - ix, ty = y - iy;
  if (smooth) {
    tx *= tx * (3 - 2 * tx);
    ty *= ty * (3 - 2 * ty);
  }
  const value = (a,b) => {
    const n = Math.imul(a ^ seed, 374761393) + Math.imul(b, 668265263) | 0;
    return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) / 4294967296);
  };
  const a = value(ix,iy), b = value(ix+1,iy);
  const c = value(ix,iy+1), d = value(ix+1,iy+1);
  return (a+(b-a)*tx)*(1-ty)+(c+(d-c)*tx)*ty;
}

const pointsPath = (points) => points.map(([x,y], i) => `${i ? 'L' : 'M'}${round(x)},${round(y)}`).join('');
const pointKey = ([x,y]) => `${round(x)},${round(y)}`;

function withinRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function landElevation(random) {
  const centers = [[230,227,155,119], [378,408,95,125], [620,234,150,104],
    [718,382,105,120], [952,247,153,133], [983,435,106,75],
    [118,388,40,48], [487,153,63,45], [856,480,41,42], [504,410,45,50]];
  const islands = centers.map(([x,y,w,h]) => [
    x + (random() - .5) * 110, y + (random() - .5) * 90,
    w * (.8 + random() * .46), h * (.8 + random() * .38), random() * 7,
  ]);
  return (x, y) => Math.max(...islands.map(([cx,cy,w,h,phase]) => {
    const dx = (x - cx) / w, dy = (y - cy) / h;
    const a = Math.atan2(dy, dx);
    const outline = 1 + .19 * Math.sin(3 * a + phase)
      + .12 * Math.cos(5 * a - phase) + .085 * Math.sin(9 * a + phase) + .044 * Math.cos(17 * a)
      - Math.hypot(dx,dy);
    return outline * Math.min(w,h);
  }));
}

function shorelineElevation(mainland, seed) {
  const noiseSeed = Math.floor(seededRandom(`shoreline:${seed}`)()*2**32);
  return (x,y) => {
    const margin = Math.min(x,y,WIDTH-x,HEIGHT-y);
    const elevation = mainland(x,y) - Math.max(0,40-margin)**2/17;
    if (margin <= 5 || Math.abs(elevation) > 50) return Math.min(elevation,margin-5);

    // Broad headlands set the shape. Warped, angular noise cuts smaller
    // coves and narrow inlets without following the terrain mesh.
    const u = .87*x + .5*y, v = .87*y - .5*x;
    const headlands = valueNoise(u/54,v/57,noiseSeed) - .5;
    const bays = valueNoise((u+28*headlands)/23,(v-21*headlands)/27,noiseSeed+1,false) - .5;
    const coves = valueNoise((v+16*bays)/12,(u-19*bays)/18,noiseSeed+2,false) - .5;
    const inlets = Math.abs(valueNoise((u+24*coves)/17,(v-23*coves)/11,noiseSeed+3,false)-.5) - .17;
    const coastline = elevation + 47*headlands + 40*bays + 36*coves + 22*inlets;
    return Math.min(coastline,margin-5);
  };
}

function traceRings(edges) {
  const next = new Map();
  for (const edge of edges) {
    const {from} = edge;
    if (!next.has(from)) next.set(from,[]);
    next.get(from).push(edge);
  }
  const rings = [];
  while (next.size) {
    const first = next.keys().next().value;
    const ring = [];
    let current = first, count = 0;
    while (next.has(current)) {
      const outgoing = next.get(current);
      const edge = outgoing.pop();
      if (!outgoing.length) next.delete(current);
      ring.push(edge.middle ? `${current}L${edge.middle}` : current);
      count += edge.count ?? 1;
      current = edge.to;
      if (current === first) break;
    }
    if (current !== first) { ring.push(current); count++; }
    if (count > 2) rings.push(ring);
  }
  return rings;
}

// Thin only display geometry. Keep the same endpoints on both sides of a
// shared border and simplify in the same direction so fills still meet.
function simplifyChain(points,from,to) {
  const reversed = from > to;
  if (reversed) points.reverse();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length-1] = 1;
  const spans = [[0,points.length-1]];
  while (spans.length) {
    const [first,last] = spans.pop();
    const [x,y] = points[first], [endX,endY] = points[last];
    const dx = endX-x, dy = endY-y, length = dx*dx+dy*dy;
    let furthest = first, limit = .38**2;
    for (let i = first+1; i < last; i++) {
      const [px,py] = points[i];
      const fraction = length ? Math.max(0,Math.min(1,((px-x)*dx+(py-y)*dy)/length)) : 0;
      const distance = (px-x-fraction*dx)**2+(py-y-fraction*dy)**2;
      if (distance > limit) { furthest = i; limit = distance; }
    }
    if (furthest === first) continue;
    keep[furthest] = 1;
    spans.push([first,furthest],[furthest,last]);
  }
  const simplified = points.filter((_,i) => keep[i]);
  const result = from === to && simplified.length < 4 ? points : simplified;
  return reversed ? result.reverse() : result;
}

function compactEdges(cell) {
  const chains = [], display = [];
  let offset = 0;
  for (const ring of cell.rings) {
    const length = ring.length;
    const edges = cell.edges.slice(offset,offset+length);
    const first = Math.max(0,edges.findIndex((edge,i) => edge.neighbor !== edges[(i+length-1)%length].neighbor));
    let cursor = first;
    do {
      const {from,neighbor} = edges[cursor];
      const points = [edges[cursor].a], coordinates = [];
      let edge;
      do {
        edge = edges[cursor];
        points.push(edge.b);
        coordinates.push(edge.to);
        cursor = (cursor+1)%length;
      } while (cursor !== first && edges[cursor].neighbor === neighbor);
      const to = coordinates.pop();
      chains.push({from,to,neighbor,middle:coordinates.join('L'),count:points.length-1});
      const samples = simplifyChain(points,from,to);
      display.push({from,to,neighbor,points:samples,middle:samples.slice(1,-1).map(pointKey).join('L'),count:samples.length-1});
    } while (cursor !== first);
    offset += length;
  }
  return {chains,display};
}

function keepUnpairedEdges(cells) {
  const unpaired = new Map();
  for (const cell of cells) {
    for (const [i,edge] of cell.display.entries()) {
      if (edge.neighbor < 0) continue;
      const reverse = `${edge.neighbor}/${cell.id}/${edge.to}/${edge.from}`;
      if (unpaired.delete(reverse)) continue;
      unpaired.set(`${cell.id}/${edge.neighbor}/${edge.from}/${edge.to}`,{cell,i});
    }
  }
  // Some imported junctions split the two sides into different chains.
  // Keep their source coordinates so there is no sliver between the fills.
  for (const {cell,i} of unpaired.values()) {
    const chain = cell.chains[i];
    const path = chain.middle ? `${chain.from}L${chain.middle}L${chain.to}` : `${chain.from}L${chain.to}`;
    cell.display[i] = {...chain,points:path.split('L').map(point => point.split(',').map(Number))};
  }
}

export function outline(cells, allowed, display = false) {
  const perimeter = [];
  for (const cell of cells) {
    for (const edge of (display ? cell.display : cell.chains) ?? cell.edges) {
      if (edge.neighbor < 0 || !allowed(edge.neighbor)) perimeter.push(edge);
    }
  }
  return traceRings(perimeter).map(ring => `M${ring.join('L')}Z`).join('');
}

function polygonArea(ring) {
  let twice = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    twice += ring[j][0]*ring[i][1] - ring[i][0]*ring[j][1];
  }
  return twice/2;
}

function clipRing(ring, axis, edge, sign) {
  const clipped = [];
  for (let i = 0, j = ring.length-1; i < ring.length; j = i++) {
    const from = ring[j], to = ring[i];
    const insideFrom = sign*(from[axis]-edge) >= 0, insideTo = sign*(to[axis]-edge) >= 0;
    if (insideFrom !== insideTo) {
      const fraction = (edge-from[axis])/(to[axis]-from[axis]);
      clipped.push(axis === 0 ? [edge,from[1]+fraction*(to[1]-from[1])] : [from[0]+fraction*(to[0]-from[0]),edge]);
    }
    if (insideTo) clipped.push(to);
  }
  return clipped;
}

export function landAreaInView(cells, [left,top,right,bottom]) {
  let area = 0;
  for (const cell of cells) {
    const [west,north,east,south] = cell.bounds;
    if (east <= left || west >= right || south <= top || north >= bottom) continue;
    if (west >= left && east <= right && north >= top && south <= bottom) {
      area += cell.area;
      continue;
    }
    for (let ring of cell.rings) {
      if (west < left) ring = clipRing(ring,0,left,1);
      if (east > right) ring = clipRing(ring,0,right,-1);
      if (north < top) ring = clipRing(ring,1,top,1);
      if (south > bottom) ring = clipRing(ring,1,bottom,-1);
      area += polygonArea(ring);
    }
  }
  return area;
}

function insideRings(x,y,rings) {
  let inside = false;
  for (const ring of rings) if (withinRing(x,y,ring)) inside = !inside;
  return inside;
}

function horizontalSpans(y,rings) {
  const intersections = [];
  for (const ring of rings) {
    for (let i = 0,j = ring.length-1; i < ring.length; j = i++) {
      const [ax,ay] = ring[j], [bx,by] = ring[i];
      if ((ay > y) !== (by > y)) intersections.push(ax+(bx-ax)*(y-ay)/(by-ay));
    }
  }
  intersections.sort((a,b) => a-b);
  const spans = [];
  for (let i = 1; i < intersections.length; i += 2) spans.push([intersections[i-1],intersections[i]]);
  return spans;
}

function provinceGeometry(key, geographicName, rings) {
  let area = 0, left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  let main = rings[0], biggest = -Infinity;
  for (const ring of rings) {
    const part = polygonArea(ring);
    area += part;
    if (part > biggest) { biggest = part; main = ring; }
    for (const [x,y] of ring) {
      left = Math.min(left,x); right = Math.max(right,x);
      top = Math.min(top,y); bottom = Math.max(bottom,y);
    }
  }
  const sorted = main.map(p => p[1]).sort((a,b) => a-b);
  let center = {x:main[0][0],y:main[0][1],width:-1};
  for (const fraction of [.25,.5,.75]) {
    const y = sorted[0] + (sorted.at(-1)-sorted[0])*fraction;
    for (const [a,b] of horizontalSpans(y,rings)) {
      const x = (a+b)/2;
      if (b-a > center.width && withinRing(x,y,main)) center = {x,y,width:b-a};
    }
  }
  const edges = rings.flatMap(ring => {
    const keys = ring.map(pointKey);
    return ring.map((a,i) => {
      const next = (i+1)%ring.length;
      return {from:keys[i],to:keys[next],a,b:ring[next],neighbor:-1};
    });
  });
  return {key, geographicName, rings, area, bounds:[left,top,right,bottom],
    x:center.x,y:center.y, edges, near:[], links:[], sea:[]};
}

function decodeEarthRing(encoded) {
  const ring = [];
  let x = 0,y = 0;
  for (let i=0;i<encoded.length;i+=2) {
    x += encoded[i]; y += encoded[i+1];
    ring.push([x/100,y/100]);
  }
  return ring;
}

function terrainPatch(vertices) {
  const points = [];
  for (const [i, p] of vertices.entries()) {
    const q = vertices[(i+1)%vertices.length];
    if (p.z >= 0) points.push(p);
    if ((p.z >= 0) === (q.z >= 0)) continue;
    const fraction = p.z/(p.z-q.z);
    points.push({x:p.x+(q.x-p.x)*fraction,y:p.y+(q.y-p.y)*fraction});
  }
  return points;
}

// First outline land from elevation. Then group its small, clipped surface patches
// by weighted, warped Voronoi sites. A patch is geometry, never a game province.
function generatedProvinces(seed) {
  const mainland = landElevation(seededRandom(`land:${seed}`));
  const elevation = shorelineElevation(mainland,seed);
  const random = seededRandom(`provinces:${seed}`), prefix = random().toString(36).slice(2,10);
  const warp = (x,y) => [
    x+5*Math.sin(y*.11+x*.035)+3*Math.sin(y*.067-x*.16),
    y+6*Math.sin(x*.083-y*.028)+2*Math.cos(x*.14+y*.16),
  ];
  const sites = [];
  for (let row=0;row<HEIGHT/25;row++) {
    for (let col=0;col<WIDTH/25;col++) {
      const x = (col+.16+random()*.68)*25, y = (row+.16+random()*.68)*25;
      // Anchor site IDs to the base landmass so shoreline detail doesn't reseed the provinces.
      if (mainland(x,y) <= 0) continue;
      const [u,v] = warp(x,y);
      sites.push({key:`P-${prefix}-${row}-${col}`,x:u,y:v,
        weight: .70+random()*.64, edges:new Map()});
    }
  }
  const step = 4, rows = Math.ceil(HEIGHT/step), cols = Math.ceil(WIDTH/step);
  const nodes = Array.from({length:rows+1},(_,row) => Array.from({length:cols+1},(_,col) => {
    const x = col*step+(random()-.5)*1.65, y = row*step+(random()-.5)*1.65;
    return {x,y,z:elevation(x,y)};
  }));
  for (let row=0;row<rows;row++) {
    for (let col=0;col<cols;col++) {
      const a=nodes[row][col], b=nodes[row][col+1], c=nodes[row+1][col+1], d=nodes[row+1][col];
      const square = [a,b,c,d];
      if (square.every(p => p.z < 0)) continue;
      const patches = square.every(p => p.z >= 0) ? [square]
        : [terrainPatch([a,b,c]),terrainPatch([a,c,d])];
      for (const patch of patches) {
        if (patch.length < 3) continue;
        const [x,y] = warp(patch.reduce((sum,p) => sum+p.x/patch.length,0),
          patch.reduce((sum,p) => sum+p.y/patch.length,0));
        let best = Infinity, edges;
        for (const site of sites) {
          const cost = ((x-site.x)**2 + (y-site.y)**2)*site.weight;
          if (cost < best) { best = cost; edges = site.edges; }
        }
        const vertices = patch.map(p => pointKey([p.x,p.y]));
        for (const [i,from] of vertices.entries()) {
          const to = vertices[(i+1)%vertices.length];
          if (from !== to && !edges.delete(`${to}/${from}`)) edges.set(`${from}/${to}`,{from,to});
        }
      }
    }
  }
  return sites.filter(site => site.edges.size).map(site => {
    const rings = traceRings(site.edges.values()).map(ring => ring.map(point => point.split(',').map(Number)));
    return provinceGeometry(site.key,null,rings);
  });
}

function addSeaRoute(a,b) {
  if (a.links.includes(b.id)) return;
  a.links.push(b.id);
  b.links.push(a.id);
  a.sea.push(b.id);
  b.sea.push(a.id);
}

// Province centers can be far from the water. Compare sampled shoreline
// points to find useful straits before considering long open-water routes.
function addShortCrossings(coasts) {
  const spacing = 4, reach = 20, steps = Math.ceil(reach / spacing);
  const bins = new Map();
  for (const coast of coasts) {
    for (const cell of coast) {
      for (const edge of cell.edges) {
        if (edge.neighbor >= 0) continue;
        const [x,y] = edge.from.split(',').map(Number);
        const bx = Math.floor(x/spacing), by = Math.floor(y/spacing);
        const key = bx + by*320;
        if (!bins.has(key)) bins.set(key,new Map());
        const bucket = bins.get(key);
        if (!bucket.has(cell.landmass)) bucket.set(cell.landmass,{x,y,bx,by,cell});
      }
    }
  }
  const crossings = new Map();
  for (const points of bins.values()) {
    for (const {x,y,bx,by,cell:a} of points.values()) {
      for (let dy=-steps;dy<=steps;dy++) {
        for (let dx=-steps;dx<=steps;dx++) {
          const neighbors = bins.get(bx+dx+(by+dy)*320);
          if (!neighbors) continue;
          for (const {x:u,y:v,cell:b} of neighbors.values()) {
            if (a.landmass >= b.landmass) continue;
            const distance = (x-u)**2+(y-v)**2;
            const pair = `${a.landmass}:${b.landmass}`;
            if (distance <= reach**2 && distance < (crossings.get(pair)?.distance ?? Infinity)) {
              crossings.set(pair,{a,b,distance});
            }
          }
        }
      }
    }
  }
  for (const {a,b} of crossings.values()) addSeaRoute(a,b);
}

function connectLandmasses(cells, shortCrossings) {
  const groups = [];
  for (const cell of cells) {
    if (cell.landmass !== undefined) continue;
    const group = [cell];
    cell.landmass = groups.length;
    for (let i = 0; i < group.length; i++) {
      for (const neighbor of group[i].near) {
        if (cells[neighbor].landmass !== undefined) continue;
        cells[neighbor].landmass = groups.length;
        group.push(cells[neighbor]);
      }
    }
    groups.push(group);
  }
  if (groups.length < 2) return;
  // Add a minimum spanning tree of sea lanes between coasts. Every island is reachable.
  const coasts = groups.map(group => group.filter(cell => cell.edges.some(edge => edge.neighbor < 0)));
  const connected = new Set([0]), targets = new Map();
  const consider = (index) => {
    for (let j = 0; j < groups.length; j++) {
      if (connected.has(j)) continue;
      let best = targets.get(j) ?? {distance: Infinity};
      for (const a of coasts[index]) {
        for (const b of coasts[j]) {
          const distance = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
          if (distance < best.distance) best = {a, b, distance};
        }
      }
      targets.set(j, best);
    }
  };
  consider(0);
  while (targets.size) {
    const [index, {a,b}] = [...targets.entries()].reduce((best,item) =>
      best[1].distance <= item[1].distance ? best : item);
    addSeaRoute(a,b);
    targets.delete(index);
    connected.add(index);
    consider(index);
  }
  if (shortCrossings) addShortCrossings(coasts);
}

const earthMaps = new WeakMap();
let generatedTemplate, generatedSeed;

function buildProvinceMap(kind, seed, atlas, replacements) {
  const cells = kind === 'earth'
    ? atlas.provinces.flatMap(province => replacements?.[province[0]] ?? [province]).map(([key,place,polygons]) =>
      provinceGeometry(key,place,polygons.flatMap(polygon => polygon.map(decodeEarthRing))))
    : generatedProvinces(seed);
  const edgeOwners = new Map();
  for (const [id,cell] of cells.entries()) {
    cell.id = id;
    for (const edge of cell.edges) {
      const other = edgeOwners.get(`${edge.to}/${edge.from}`);
      if (!other) {
        edgeOwners.set(`${edge.from}/${edge.to}`, {cell,edge});
        continue;
      }
      if (other.cell.id === id || other.edge.neighbor >= 0) continue;
      edge.neighbor = other.cell.id;
      other.edge.neighbor = id;
    }
  }
  for (const cell of cells) {
    cell.near = [...new Set(cell.edges.map(edge => edge.neighbor).filter(id => id >= 0))];
    cell.links.push(...cell.near);
    if (kind === 'earth') Object.assign(cell,compactEdges(cell));
  }
  if (kind === 'earth') keepUnpairedEdges(cells);
  connectLandmasses(cells,kind === 'earth');
  const bounds = cells.reduce(([left,top,right,bottom],cell) => [
    Math.min(left,cell.bounds[0]),Math.min(top,cell.bounds[1]),
    Math.max(right,cell.bounds[2]),Math.max(bottom,cell.bounds[3]),
  ],[Infinity,Infinity,-Infinity,-Infinity]);
  const coast = outline(cells,() => true);
  return {kind,cells,bounds,coast,displayCoast:kind === 'earth' ? outline(cells,() => true,true) : coast,
    landArea:cells.reduce((sum,cell) => sum+cell.area,0)};
}

export function makeMap(kind, seed, atlas, historicalYear) {
  if (kind === 'earth') {
    if (!earthMaps.has(atlas)) earthMaps.set(atlas,{});
    const maps = earthMaps.get(atlas);
    const replacements = atlas.historical?.[historicalYear];
    // Each variant decodes the whole atlas. Keep the current variant and the base map.
    if (replacements && maps.year !== historicalYear) {
      maps.historical = buildProvinceMap(kind,seed,atlas,replacements);
      maps.year = historicalYear;
    }
    const template = replacements ? maps.historical : (maps.base ??= buildProvinceMap(kind,seed,atlas));
    return {...template,cells:template.cells.map(cell => ({...cell}))};
  }
  if (kind !== 'earth' && (!generatedTemplate || generatedSeed !== seed)) {
    generatedTemplate = buildProvinceMap(kind,seed,atlas);
    generatedSeed = seed;
  }
  const template = generatedTemplate;
  return {...template,cells:template.cells.map(cell => ({...cell}))};
}

export function cellAt(cells, x, y) {
  return cells.find(({bounds:[left,top,right,bottom],rings}) =>
    x >= left && x <= right && y >= top && y <= bottom && insideRings(x,y,rings));
}

export function nearestCell(cells, x, y) {
  let nearest, best = Infinity;
  for (const cell of cells) {
    const distance = (cell.x - x) ** 2 + (cell.y - y) ** 2;
    if (distance < best) {
      best = distance;
      nearest = cell;
    }
  }
  return nearest;
}

export function gridPath(earth) {
  if (!earth) {
    return Array.from({length: 19}, (_, i) => `M${60 * (i + 1)},25v580`).join('')
      + Array.from({length: 9}, (_, i) => `M30,${60 * (i + 1)}h1140`).join('');
  }
  const meridians = Array.from({length: 13}, (_, i) =>
    pointsPath(Array.from({length: 46}, (_, j) => equalEarth(i * 30 - 180, j * 4 - 90))));
  const parallels = Array.from({length: 7}, (_, i) =>
    pointsPath([equalEarth(-180, i * 25 - 75), equalEarth(180, i * 25 - 75)]));
  return [...meridians, ...parallels].join('');
}

// Fit a left-to-right line through the largest connected part of the realm.
// A shallow arch can follow its shape. Both ends are always at the same height.
export function territorialLabel(cells, allCells, charCount, display = false) {
  if (!cells.length) return null;
  const unvisited = new Set(cells.map(cell => cell.id));
  let main = [];
  for (const seed of cells) {
    if (!unvisited.delete(seed.id)) continue;
    const part = [seed];
    for (let i = 0; i < part.length; i++) {
      for (const id of part[i].near) if (unvisited.delete(id)) part.push(allCells[id]);
    }
    if (part.length > main.length) main = part;
  }
  const low = Math.min(...main.map(cell => cell.bounds[1]));
  const high = Math.max(...main.map(cell => cell.bounds[3]));
  const cy = (low+high)/2;
  const rows = Array.from({length:19},(_,i) => ({y:low+(high-low)*(i+.5)/19,crossings:[]}));
  const step = (high-low)/rows.length;
  const boundary = [];
  const addEdge = (a,b) => {
    const [ax,ay] = a, [bx,by] = b;
    if (ay === by) return;
    boundary.push(a,b);
    const min = Math.min(ay,by), max = Math.max(ay,by);
    const start = Math.max(0,Math.floor((min-low)/step));
    for (let i = start; i < rows.length && rows[i].y < max; i++) {
      const {y,crossings} = rows[i];
      if (y >= min) crossings.push(ax+(y-ay)*(bx-ax)/(by-ay));
    }
  };
  for (const cell of main) {
    for (const edge of (display ? cell.display : null) ?? cell.edges) {
      if (edge.neighbor >= 0 && allCells[edge.neighbor].owner === cell.owner) continue;
      if (!edge.points) addEdge(edge.a,edge.b);
      else for (let i = 1; i < edge.points.length; i++) addEdge(edge.points[i-1],edge.points[i]);
    }
  }
  let best = {left:main[0].x-2,right:main[0].x+2,y:main[0].y,score:0};
  for (const {y,crossings} of rows) {
    crossings.sort((a,b) => a-b);
    for (let i = 1; i < crossings.length; i += 2) {
      const left = crossings[i-1], right = crossings[i];
      const score = right-left-Math.abs(y-cy)*.3;
      if (score > best.score) best = {left,right,y,score};
    }
  }
  const {left,right,y} = best;
  const middle = (left+right)/2, length = right-left;
  const size = Math.min(36,6+Math.sqrt(main.length)*1.65,length/(Math.max(1,charCount)*.8));
  const height = Math.min(length*.10,24,(high-low)*.16);
  const fits = at => {
    let inside = false;
    for (let i = 0; i < boundary.length; i += 2) {
      const [ax,ay] = boundary[i], [bx,by] = boundary[i+1];
      if ((ay > at) !== (by > at) && middle < ax+(at-ay)*(bx-ax)/(by-ay)) inside = !inside;
    }
    return inside;
  };
  const bend = height > 2.7 && !fits(y+height) ? -height : height;
  const baseline = y+size*.22;
  const start = pointKey([left+length*.04,baseline]), end = pointKey([right-length*.04,baseline]);
  const path = length > 70 && Math.abs(bend) > 2.7 && fits(y+bend)
    ? `M${start}Q${pointKey([middle,baseline+bend])} ${end}` : `M${start}L${end}`;
  return {path,center:[middle,y],size,length};
}

// Earth travel needs reproducible route costs. One last-bit difference from
// native trigonometry can break a tie and send an entire campaign down a
// different path. These bounded forms of fdlibm use the same operation order
// as V8 in Node 24 (deps/v8/src/base/ieee754.cc).
// The following is adapted from fdlibm (http://www.netlib.org/fdlibm).
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
//
// The original source code covered by the above license above has been
// modified significantly by Google Inc.
// Copyright 2016 the V8 project authors. All rights reserved.
/*
Copyright 2014, the V8 project authors. All rights reserved.
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above
      copyright notice, this list of conditions and the following
      disclaimer in the documentation and/or other materials provided
      with the distribution.
    * Neither the name of Google Inc. nor the names of its
      contributors may be used to endorse or promote products derived
      from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
const earthBits = new DataView(new ArrayBuffer(8));
function earthHigh(value) {
  earthBits.setFloat64(0,value);
  return earthBits.getUint32(0);
}
function earthHead(value) {
  earthBits.setFloat64(0,value);
  earthBits.setUint32(4,0);
  return earthBits.getFloat64(0);
}

// Reduce a map angle to within π/4 of the nearest axis. Keep
// the subtraction error for the sine and cosine polynomials.
function earthSinCos(angle) {
  const a = Math.abs(angle);
  if (a < 2**-27) return [angle,1];
  const high = earthHigh(a);
  const n = high <= 0x3fe921fb ? 0 : high < 0x4002d97c ? 1 : Math.floor(a*(2/Math.PI)+.5);
  let r = a - n*1.5707963267341256, w = n*6.077100506506192e-11;
  if (n && high === earthHigh(n*Math.PI/2)) {
    const initial = r, part = n*6.077100506303966e-11;
    r -= part;
    w = n*2.0222662487959506e-21 - ((initial-r)-part);
    if (n > 1 && Math.abs(r-w) < 2**-48) {
      const previous = r, fine = n*2.0222662487111665e-21;
      r -= fine;
      w = n*8.4784276603689e-32 - ((previous-r)-fine);
    }
  }
  const x = r-w, y = (r-x)-w;
  const z = x*x, v = z*x;
  const s1 = -1.6666666666666632e-1;
  const s = 8.33333333332249e-3 + z*(-1.984126982985795e-4 + z*(2.7557313707070068e-6 +
    z*(-2.5050760253406863e-8 + z*1.58969099521155e-10)));
  const c = z*(4.16666666666666e-2 + z*(-1.388888888887411e-3 + z*(2.480158728947673e-5 +
    z*(-2.7557314351390663e-7 + z*(2.087572321298175e-9 - z*1.1359647557788195e-11)))));
  const h = earthHigh(Math.abs(x));
  const q = h < 0x3fd33333 ? 0 : h > 0x3fe90000 ? .28125 : earthHead(Math.abs(x)/4);
  const sin = h < 0x3e400000 ? x : n ? x - ((z*(.5*y-v*s)-y)-v*s1) : x + v*(s1+z*s);
  const cos = (1-q) - ((.5*z-q)-(z*c-x*y));
  const sign = angle < 0 ? -1 : 1;
  switch (n & 3) {
    case 0: return [sign*sin,cos];
    case 1: return [sign*cos,-sin];
    case 2: return [-sign*sin,-cos];
    default: return [-sign*cos,sin];
  }
}

// Angle in radians between Earth unit vectors. Evaluate asin on [0,.5]
// directly and use the half-angle identity for longer journeys.
export function earthArc(u,v) {
  const x = Math.min(1,Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2])/2);
  const t = x < .5 ? x*x : (1-x)/2;
  const p = t*(.16666666666666666 + t*(-.3255658186224009 + t*(.20121253213486293 +
    t*(-.04005553450067941 + t*(.0007915349942898145 + t*.00003479331075960212)))));
  const q = 1 + t*(-2.403394911734414 + t*(2.0209457602335057 +
    t*(-.6882839716054533 + t*.07703815055590194)));
  const r = p/q;
  if (x < .5) return 2*(x + x*r);
  const s = Math.sqrt(t), tail = 6.123233995736766e-17;
  if (earthHigh(x) >= 0x3fef3333) return 2*(Math.PI/2 - (2*(s+s*r)-tail));
  const hi = earthHead(s), lo = (t-hi*hi)/(s+hi);
  return 2*(Math.PI/4 - ((2*s*r-(tail-2*lo))-(Math.PI/4-2*hi)));
}
