import {cellAt, gridPath, HEIGHT, landAreaInView, outline, territorialLabel, WIDTH} from './geography.mjs';
import {clamp} from './simulation.mjs';
import {makeRelief} from './relief.mjs';

const svgNS = 'http://www.w3.org/2000/svg';
const armyNumbers = new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1});
const mobileEarthViews = new WeakMap();

function mobileEarthScale(world,x,y,width,height,fitScale) {
  const key = `${width}:${height}`;
  const cached = mobileEarthViews.get(world.map.bounds);
  if (cached?.key === key) return cached.scale;
  const visibleArea = scale => landAreaInView(world.cells,[
    x-width/(2*scale),y-height/(2*scale),x+width/(2*scale),y+height/(2*scale),
  ]);
  const limit = world.map.landArea*.90;
  let low = fitScale*1.25, high = low;
  while (visibleArea(high) > limit) high *= 1.5;
  while (high-low > fitScale*.001) {
    const middle = (low+high)/2;
    if (visibleArea(middle) > limit) low = middle;
    else high = middle;
  }
  mobileEarthViews.set(world.map.bounds,{key,scale:high});
  return high;
}

function fitCameraArea(width,height,mapRect,obstacles,bounds,hasInsets,compact) {
  let frames = [[0,0,width,height]];
  for (const element of obstacles) {
    if (!element || element.hidden || element.tagName === 'DIALOG' && !element.open) continue;
    const rect = element.getBoundingClientRect();
    const left = rect.left-mapRect.left, top = rect.top-mapRect.top;
    const right = rect.right-mapRect.left, bottom = rect.bottom-mapRect.top;
    if (!Number.isFinite(left+top+right+bottom) || left >= right || top >= bottom) continue;
    // Keep the largest candidate rectangles on each side of the overlay.
    frames = frames.flatMap(frame => {
      const [x1,y1,x2,y2] = frame;
      if (right <= x1 || left >= x2 || bottom <= y1 || top >= y2) return [frame];
      return [[x1,y1,left,y2],[right,y1,x2,y2],[x1,y1,x2,top],[x1,bottom,x2,y2]]
        .filter(([a,b,c,d]) => c-a >= 32 && d-b >= 32);
    });
  }
  const [west,north,east,south] = bounds;
  let best;
  const fit = (left,top,right,bottom,inset) => {
    const scale = Math.min(Math.max(1,right-left-20)/Math.max(1,east-west),
      Math.max(1,bottom-top-20)/Math.max(1,south-north));
    if (!best || scale > best.scale) best = {scale,x:(left+right)/2,y:(top+bottom)/2,inset};
  };
  for (const [left,top,right,bottom] of frames.length ? frames : [[0,0,width,height]]) {
    if (!hasInsets) {
      fit(left,top,right,bottom);
      continue;
    }
    const w = right-left, h = bottom-top;
    const insetWidth = Math.min(compact ? 112 : 190,w*.32);
    const insetHeight = Math.min(compact ? 84 : 135,h*.34);
    fit(left,top,right-insetWidth-6,bottom,[right-insetWidth,top,insetWidth,Math.min(h,compact ? 112 : 270)]);
    fit(left,top,right,bottom-insetHeight-6,[left,bottom-insetHeight,Math.min(w,compact ? 136 : 380),insetHeight]);
  }
  return best;
}

function combinedBounds(parts) {
  const bounds = [Infinity,Infinity,-Infinity,-Infinity];
  for (const [left,top,right,bottom] of parts) {
    bounds[0] = Math.min(bounds[0],left);
    bounds[1] = Math.min(bounds[1],top);
    bounds[2] = Math.max(bounds[2],right);
    bounds[3] = Math.max(bounds[3],bottom);
  }
  return bounds;
}

function focusRegions(parts) {
  // A wide strip of empty map between provinces can be skipped with an inset.
  let split, separation = 1;
  for (const [axis,minGap] of [[0,WIDTH*.15],[1,HEIGHT*.24]]) {
    const sorted = [...parts].sort((a,b) => a[axis]-b[axis]);
    let end = sorted[0][axis+2];
    for (let i = 1; i < sorted.length; i++) {
      const gap = (sorted[i][axis]-end)/minGap;
      if (gap > separation) {
        split = {sorted,index:i};
        separation = gap;
      }
      end = Math.max(end,sorted[i][axis+2]);
    }
  }
  if (!split) return [combinedBounds(parts)];
  const {sorted,index} = split;
  return [...focusRegions(sorted.slice(0,index)),...focusRegions(sorted.slice(index))];
}
function svgElement(name, attributes = {}) {
  const element = document.createElementNS(svgNS, name);
  for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  return element;
}

function oneShot(node, animationClass, cleanup = () => node.remove()) {
  node.classList.add(animationClass);
  node.addEventListener('animationend', event => {
    if (event.target === node) cleanup();
  });
}

// Join the individual line segments once. Ownership changes only the provinces
// on either side, so each map update can redraw just the affected tiles.
function indexBoundaries(cells) {
  const tiles = new Map();
  const byCell = cells.map(() => new Set());
  for (const cell of cells) {
    const borders = new Map();
    for (const edge of cell.display ?? cell.edges) {
      if (edge.neighbor <= cell.id) continue;
      const path = `M${edge.from}${edge.middle ? `L${edge.middle}` : ''}L${edge.to}`;
      borders.set(edge.neighbor,(borders.get(edge.neighbor) ?? '')+path);
    }
    if (!borders.size) continue;
    const key = `${Math.floor(cell.x/120)}:${Math.floor(cell.y/90)}`;
    if (!tiles.has(key)) tiles.set(key,{pairs:[]});
    const tile = tiles.get(key);
    byCell[cell.id].add(tile);
    for (const [neighbor,path] of borders) {
      tile.pairs.push({a:cell.id,b:neighbor,path});
      byCell[neighbor].add(tile);
    }
  }
  return {tiles:[...tiles.values()],byCell};
}

export class MapView {
  constructor(svg, onSelect) {
    this.svg = svg;
    this.onSelect = onSelect;
    const group = id => svg.querySelector(`#${id}`);
    this.territories = group('territories');
    this.provinceLines = group('province-lines');
    this.fades = group('territory-fades');
    this.borders = group('borders');
    this.effectMap = document.getElementById('map-effects');
    this.focusInsets = document.getElementById('focus-insets');
    this.cameraObstacles = ['campaign-panel','presentation']
      .map(id => document.getElementById(id));
    this.battleEffects = document.getElementById('battle-effects');
    this.realmShapes = new Map();
    this.realmLabels = new Map();
    this.labelSerial = 0;
    this.labels = group('labels');
    this.capitals = group('capitals');
    this.mark = group('province-mark');
    this.frontiers = group('frontiers');
    this.armies = group('army-deployments');
    this.showArmies = true;
    this.baselines = svgElement('g');
    svg.querySelector('defs').append(this.baselines);
    this.water = group('water-labels');
    this.coast = group('coast');
    this.terrain = group('terrain');
    this.relief = group('relief');
    this.grid = group('graticule');
    this.pointers = new Map();
    this.zoom = 1;
    this.followControl = document.getElementById('follow-country');
    this.x = WIDTH / 2;
    this.y = HEIGHT / 2;
    this.renderedRevision = -1;
    this.renderedWars = '';
    this.selected = null;
    this.viewport = svg.getBoundingClientRect();
    this.coarsePointer = matchMedia('(pointer: coarse)');
    svg.addEventListener('pointerdown', event => this.pointerDown(event));
    svg.addEventListener('pointermove', event => this.pointerMove(event));
    svg.addEventListener('pointerup', event => this.pointerUp(event));
    svg.addEventListener('pointercancel', event => this.pointerUp(event, false));
    svg.addEventListener('wheel', event => {
      event.preventDefault();
      this.resizeBy(Math.exp(-clamp(event.deltaY, -200, 200) * .003), event.clientX, event.clientY);
    }, {passive:false});
    new ResizeObserver(([entry]) => {
      this.viewport = entry.contentRect;
      if (this.cameraTarget) this.queueCamera();
      else this.camera();
    }).observe(svg);
  }

  setWorld(world) {
    if (this.world?.cells[0].edges !== world.cells[0].edges) {
      this.boundaries = indexBoundaries(world.cells);
      // Keep every marker smaller than every province in area and both dimensions.
      this.capitalRadius = world.cells.reduce((radius,{area,bounds:[left,top,right,bottom]}) =>
        Math.min(radius,.8*Math.sqrt(area/Math.PI),.4*(right-left),.4*(bottom-top)),Infinity);
      this.provinceLines.removeAttribute('d');
      this.coast.setAttribute('d',world.map.displayCoast);
    }
    this.world = world;
    this.focusFrame = null;
    const earth = world.map.kind === 'earth';
    this.svg.classList.toggle('earth-map',earth);
    const reliefKey = earth ? 'earth' : `generated:${world.options.seed}`;
    if (reliefKey !== this.reliefKey) {
      const {terrain,shade} = earth
        ? {terrain:'./assets/earth-terrain.webp',shade:'./assets/earth-hillshade.webp'}
        : makeRelief(reliefKey);
      this.terrain.setAttribute('href',terrain);
      this.relief.setAttribute('href',shade);
      this.reliefKey = reliefKey;
    }
    this.grid.setAttribute('d',gridPath(earth));
    this.water.style.display = earth ? '' : 'none';
    this.renderedRevision = -1;
    this.renderedWars = null;
    this.renderedArmies = null;
    this.renderedCapitals = null;
    this.armies.replaceChildren();
    this.lastBattleEvent = world.lastEventId;
    this.lastOwnership = null;
    for (const tile of this.boundaries.tiles) tile.ink = tile.entering = tile.leaving = null;
    this.borders.replaceChildren();
    this.realmShapes.clear();
    this.territories.replaceChildren();
    this.capitals.replaceChildren();
    this.fades.replaceChildren();
    this.battleEffects.replaceChildren();
    this.realmLabels.clear();
    this.labels.replaceChildren();
    this.baselines.replaceChildren();
    this.selected = null;
    this.selectedCell = null;
    this.mark.setAttribute('hidden','');
    this.reset();
    this.update();
  }

  update() {
    if (!this.world) return;
    const changed = this.renderedRevision !== this.world.revision;
    if (changed || this.renderedPlayer !== this.world.playerId) {
      const dirty = changed ? this.drawHandover() : new Set();
      this.drawTerritories(dirty);
      this.renderedRevision = this.world.revision;
      this.renderedPlayer = this.world.playerId;
      if (this.cameraTarget) this.queueCamera();
      else this.camera();
    }
    const signature = this.world.wars.map(war => `${war.attacker}:${war.defender}`).join('/');
    if (changed || signature !== this.renderedWars) {
      this.drawWars();
      this.renderedWars = signature;
    }
    this.drawCapitals();
    this.drawArmies();
    if (this.world.lastEventId !== this.lastBattleEvent) {
      const recent = [];
      for (const row of this.world.history) {
        if (row.id <= this.lastBattleEvent || recent.length === 6) break;
        if (row.type === 'battle' && row.details && this.battleInView(row.details)) recent.push(row.details);
      }
      this.lastBattleEvent = this.world.lastEventId;
      for (const [index,battle] of recent.reverse().entries()) this.drawBattle(battle,index*75);
    }
  }

  drawCapitals() {
    const world = this.world;
    if (!world || !this.scale) return;
    const key = [world.revision,world.playerId,this.selected,this.view,this.zoom,this.scale].join('|');
    if (key === this.renderedCapitals) return;
    this.renderedCapitals = key;
    const [left,top,right,bottom] = this.viewBounds;
    const pinned = new Set([this.selected,world.playerId]);
    const markers = [], positions = [];
    const radius = Math.min(this.capitalRadius,2.5/this.scale);
    const add = country => {
      if (!country?.alive) return;
      const {x,y} = world.cells[country.capitalCell];
      if (x < left || x > right || y < top || y > bottom) return;
      if (!pinned.has(country.id) && positions.some(([a,b]) => Math.hypot(a-x,b-y)*this.scale < 28)) return;
      positions.push([x,y]);
      markers.push(svgElement('circle',{class:'capital','data-capital-realm':country.id,cx:x,cy:y,r:radius}));
    };
    for (const id of pinned) add(world.countries.get(id));
    if (this.zoom >= 2.4) {
      const limit = this.mobile ? 16 : 32;
      for (const country of world.ranking) {
        if (markers.length >= limit) break;
        if (!pinned.has(country.id)) add(country);
      }
    }
    this.capitals.replaceChildren(...markers);
  }

  setArmyVisibility(visible) {
    this.showArmies = visible;
    this.armies.toggleAttribute('hidden',!visible);
    if (visible) this.drawArmies();
  }

  drawArmies() {
    const world = this.world;
    if (!this.showArmies || !world?.started || !this.scale) return;
    const key = [world.elapsed,world.revision,world.lastEventId,this.view,this.selected].join('|');
    if (key === this.renderedArmies) return;
    this.renderedArmies = key;
    const grouped = new Map();
    const [left,top,right,bottom] = this.viewBounds;
    const zoomScale = this.scale;
    for (const country of world.countries.values()) {
      if (!country.alive || !country.forces.length) continue;
      for (const unit of world.military.deployment(country)) {
        const origin = world.cells[unit.at], next = world.cells[unit.to];
        const leg = next && world.military.travelTimes[unit.at].get(unit.to);
        const progress = leg ? clamp(1-unit.months/leg,0,1) : 0;
        const wraps = next && world.map.kind === 'earth' && Math.abs(next.x-origin.x) > WIDTH*.38;
        const x = !leg ? origin.x : wraps ? (progress < .5 ? origin.x : next.x) : origin.x+(next.x-origin.x)*progress;
        const y = !leg ? origin.y : origin.y+(next.y-origin.y)*progress;
        if (x < left || x > right || y < top || y > bottom) continue;
        const group = `${country.id}:${unit.role}:${unit.at}:${unit.to ?? ''}:${unit.enemy}`;
        const existing = grouped.get(group);
        if (existing) existing.size += unit.size;
        else grouped.set(group,{country,...unit,x,y,next:wraps ? null : next});
      }
    }
    const priority = unit => Number(unit.country.id === this.selected)*2 + Number(unit.role !== 'Reserve' || unit.to !== undefined);
    const units = [...grouped.values()].sort((a,b) => priority(b)-priority(a) || b.size-a.size);
    const occupied = new Set();
    const routes = svgElement('g',{class:'army-routes'}), markers = svgElement('g');
    const limit = this.mobile ? 24 : 56;
    for (const unit of units) {
      if (markers.children.length >= limit) break;
      const {country,x,y,next,role,size} = unit;
      const grid = `${Math.floor((x-left)*zoomScale/52)}:${Math.floor((y-top)*zoomScale/20)}`;
      if (occupied.has(grid)) continue;
      occupied.add(grid);
      if (next && Math.hypot(next.x-x,next.y-y)*zoomScale >= 9) {
        routes.append(svgElement('path',{d:`M${x},${y}L${next.x},${next.y}`,'marker-end':'url(#march-arrow)'}));
      }
      const marker = svgElement('g',{class:'army-marker', 'data-army-realm':country.id,
        'data-role':role.toLowerCase(),transform:`translate(${x} ${y}) scale(${1/zoomScale})`});
      const title = svgElement('title');
      const destination = world.cells[unit.objective];
      title.textContent = `${country.name} · ${role} · ${size.toLocaleString()} troops${destination ? ` · ${destination.name}` : ''}`;
      const symbol = svgElement('text',{class:'army-role',y:4});
      symbol.textContent = role[0];
      const label = svgElement('text',{class:'army-strength',x:11,y:4});
      label.textContent = armyNumbers.format(size);
      marker.append(title,svgElement('rect',{x:-10,y:-10,width:50,height:20,fill:'transparent'}),
        svgElement('use',{href:'#battle-shield',fill:country.color,transform:'scale(1.45)'}),symbol,label);
      markers.append(marker);
    }
    this.armies.replaceChildren(routes,markers);
  }

  drawTerritories(dirty) {
    const active = new Set();
    for (const country of this.world.ranking) {
      const {id,name} = country;
      active.add(id);
      let realm = this.realmShapes.get(id);
      const redraw = !realm || !dirty || dirty.has(id);
      if (!realm) {
        const shape = svgElement('path',{fill:country.color,class:'territory','data-country':id});
        const title = svgElement('title');
        shape.append(title);
        this.territories.append(shape);
        realm = {shape,title};
        this.realmShapes.set(id,realm);
      }
      if (redraw) realm.shape.setAttribute('d',outline(country.cells,cell => this.world.cells[cell].owner === id,true));
      if (redraw || name !== realm.name) {
        if (name !== realm.name) realm.title.textContent = realm.name = name;
        this.drawLabel(country);
      }
    }
    for (const [id,realm] of this.realmShapes) {
      if (active.has(id)) continue;
      realm.shape.remove();
      this.realmShapes.delete(id);
      this.removeLabel(this.realmLabels.get(id));
      this.realmLabels.delete(id);
    }
  }

  drawLabel(country) {
    const label = country.name.toLocaleUpperCase();
    const previous = this.realmLabels.get(country.id);
    const fit = territorialLabel(country.cells,this.world.cells,Array.from(label).length,true);
    const key = `${label}|${fit.path}|${fit.size.toFixed(2)}`;
    if (previous?.key === key) return;
    if (previous) this.removeLabel(previous);
    const id = `label-line-${++this.labelSerial}`;
    const baseline = svgElement('path', {id, d:fit.path});
    const text = svgElement('text', {class:'realm-label', 'data-size':fit.size});
    const curved = svgElement('textPath', {href:`#${id}`, startOffset:'50%'});
    curved.textContent = label;
    text.append(curved);
    this.baselines.append(baseline);
    this.labels.append(text);
    this.labelsNeedSizing = true;
    if (this.renderedRevision !== -1) text.classList.add('label-enter');
    this.realmLabels.set(country.id,{key,baseline,text});
  }

  removeLabel({text,baseline}) {
    text.classList.remove('label-enter');
    oneShot(text,'label-exit',() => { text.remove(); baseline.remove(); });
  }

  drawHandover() {
    const cells = this.world.cells;
    const before = this.lastOwnership;
    const ownership = Uint32Array.from(cells,cell => cell.owner);
    const changes = new Map(), dirty = new Set();
    const tiles = new Set();
    if (before) {
      for (const cell of cells) {
        const oldOwner = before[cell.id];
        if (oldOwner === cell.owner) continue;
        dirty.add(oldOwner);
        dirty.add(cell.owner);
        for (const tile of this.boundaries.byCell[cell.id]) tiles.add(tile);
        const key = `${oldOwner}:${cell.owner}`;
        if (!changes.has(key)) changes.set(key,{oldOwner,cells:[]});
        changes.get(key).cells.push(cell);
      }
    }
    const maxFades = this.mobile ? 10 : 20;
    const transfers = [...changes.values()].sort((a,b) => b.cells.length-a.cells.length).slice(0,maxFades);
    for (const {oldOwner,cells:changed} of transfers) {
      const ids = new Set(changed.map(cell => cell.id));
      const d = outline(changed,id => ids.has(id),true);
      const retiring = this.world.countries.get(oldOwner);
      const overlay = svgElement('g',{class:'territory-transfer'});
      const color = retiring ? retiring.color : '#d8c58e';
      overlay.append(svgElement('path',{d,fill:color,class:retiring ? 'retiring-color' : 'claim-color'}));
      if (this.fades.children.length >= maxFades) this.fades.children[0].remove();
      this.fades.append(overlay);
      oneShot(overlay,'transfer-life');
    }
    for (const tile of before ? tiles : this.boundaries.tiles) {
      this.drawBorders(tile,before,ownership);
    }
    this.lastOwnership = ownership;
    return before ? dirty : null;
  }

  drawBorders(tile,before,owners) {
    const steady = [], appearing = [], leaving = [];
    for (const {a,b,path} of tile.pairs) {
      const active = owners[a] !== owners[b];
      const former = !before || before[a] !== before[b];
      if (active) (former ? steady : appearing).push(path);
      else if (before && former) leaving.push(path);
    }
    tile.entering?.remove();
    tile.entering = null;
    const base = steady.join('');
    if (base !== tile.base || base && !tile.ink) {
      if (base && !tile.ink) {
        tile.ink = svgElement('path',{class:'border-ink'});
        this.borders.append(tile.ink);
      }
      tile.ink?.setAttribute('d',base);
      tile.base = base;
    }
    if (appearing.length) {
      tile.entering = svgElement('path',{class:'border-ink',d:appearing.join('')});
      tile.entering.classList.add('border-enter');
      this.borders.append(tile.entering);
    }
    if (leaving.length) {
      tile.leaving?.remove();
      tile.leaving = svgElement('path',{class:'border-ink',d:leaving.join('')});
      this.borders.append(tile.leaving);
      oneShot(tile.leaving,'border-exit');
    }
  }

  drawBattle(battle, delay) {
    const {origin,destination,attacker,defender,eliminated} = battle;
    const a = this.world.cells[origin], b = this.world.cells[destination];
    const encounter = svgElement('g',{transform:`translate(${b.x} ${b.y})`});
    const effect = svgElement('g', {class:'battle'});
    const radius = clamp(15 / (this.scale || 1),13,30);
    const markerScale = radius / 13;
    effect.style.setProperty('--battle-delay',`${delay}ms`);
    for (const offset of [0,110]) {
      const ring = svgElement('circle',{class:'battle-ring',r:radius});
      ring.style.setProperty('--ring-offset',`${offset}ms`);
      effect.append(ring);
    }
    const clash = svgElement('g',{class:'battle-clash'});
    clash.append(svgElement('circle',{r:radius*.52,class:'battle-disc'}),
      svgElement('use',{href:'#battle-swords',class:'battle-swords',transform:`scale(${markerScale})`}));
    effect.append(clash);
    const dx = a.x-b.x, dy = a.y-b.y;
    const norm = Math.hypot(dx,dy);
    const start = Math.min(norm+9,55)/Math.max(1,norm);
    for (const [side,countryId] of [[start,attacker],[-.62,defender]]) {
      const unit = svgElement('g',{class:'battle-army'});
      unit.style.setProperty('--army-x',`${dx*side}px`);
      unit.style.setProperty('--army-y',`${dy*side}px`);
      unit.append(svgElement('use',{href:'#battle-shield',
        transform:`scale(${markerScale})`,fill:this.world.countries.get(countryId).color}),
        svgElement('path',{class:'shield-mark',d:'M0-3l2 2-2 2-2-2z',transform:`scale(${markerScale})`}));
      effect.append(unit);
    }
    if (eliminated != null) {
      const fallen = this.world.cells[eliminated];
      const skull = svgElement('g',{transform:`translate(${fallen.x-b.x} ${fallen.y-b.y})`});
      const mark = svgElement('g',{class:'battle-fallen'});
      mark.append(svgElement('circle',{r:radius*.57,class:'battle-disc'}),
        svgElement('use',{href:'#battle-skull',transform:`scale(${markerScale})`}));
      skull.append(mark);
      effect.append(skull);
    }
    encounter.append(effect);
    const maxEffects = this.mobile ? 10 : 18;
    if (this.battleEffects.children.length >= maxEffects) this.battleEffects.children[0].remove();
    this.battleEffects.append(encounter);
    oneShot(effect,'battle-life',() => encounter.remove());
  }

  battleInView({origin,destination,eliminated}) {
    if (!this.viewBounds) return true;
    const [left,top,right,bottom] = this.viewBounds;
    return [origin,destination,eliminated].some(id => {
      const cell = this.world.cells[id];
      return cell && cell.x >= left-55 && cell.x <= right+55 && cell.y >= top-55 && cell.y <= bottom+55;
    });
  }

  drawWars() {
    const enemies = new Set();
    const paths = [];
    for (const {attacker,defender} of this.world.wars) {
      enemies.add(this.world.truceKey(attacker,defender));
    }
    if (enemies.size) {
      const cells = this.world.cells;
      for (const tile of this.boundaries.tiles) {
        for (const {a,b,path} of tile.pairs) {
          if (enemies.has(this.world.truceKey(cells[a].owner,cells[b].owner))) paths.push(path);
        }
      }
      for (const cell of cells) {
        if (!cell.owner) continue;
        for (const id of cell.sea) {
          const other = cells[id];
          if (id > cell.id && enemies.has(this.world.truceKey(cell.owner,other.owner))) paths.push(`M${cell.x},${cell.y}L${other.x},${other.y}`);
        }
      }
    }
    const d = paths.join('');
    if (d !== this.warPath) this.frontiers.setAttribute('d',d);
    this.warPath = d;
  }

  highlight(countryId, cellId) {
    if (countryId !== this.selected) {
      this.realmShapes.get(this.selected)?.shape.classList.remove('selected');
      this.selected = countryId;
      const path = this.realmShapes.get(countryId)?.shape;
      if (path) {
        this.territories.append(path);
        path.classList.add('selected');
      }
      if (this.followControl.checked) this.queueCamera();
    }
    if (cellId === this.selectedCell) return;
    this.selectedCell = cellId;
    const cell = this.world?.cells[cellId];
    if (cell) this.mark.setAttribute('d',cell.rings.map(ring => `M${ring.map(point => point.join(',')).join('L')}Z`).join(''));
    this.mark.toggleAttribute('hidden',!cell);
  }

  get cameraTarget() {
    if (!this.followControl.checked) return null;
    const country = this.world?.countries.get(this.selected);
    return country?.cells.length ? country : null;
  }

  countryFrame(country) {
    if (this.focusFrame?.id === country.id && this.focusFrame.revision === this.world.revision) return this.focusFrame;
    const earth = this.world.map.kind === 'earth';
    const provinces = new Set(country.cells.map(cell => cell.id));
    for (const cell of country.cells) for (const id of cell.links) provinces.add(id);
    const parts = [];
    for (const id of provinces) {
      const {bounds,rings} = this.world.cells[id];
      if (!earth || bounds[2]-bounds[0] <= WIDTH/2) {
        parts.push(bounds);
        continue;
      }
      // Keep fragments on opposite edges separate when the projection cuts a province.
      for (const east of [false,true]) {
        const points = rings.filter(ring => (ring[0][0] >= WIDTH/2) === east).flat();
        if (points.length) parts.push(combinedBounds(points.map(([x,y]) => [x,y,x,y])));
      }
    }
    const regions = earth ? focusRegions(parts) : [combinedBounds(parts)];
    const {x,y} = this.world.cells[country.capitalCell];
    const main = regions.find(([left,top,right,bottom]) => x >= left && x <= right && y >= top && y <= bottom) ?? regions[0];
    this.focusFrame = {id:country.id,revision:this.world.revision,main,insets:regions.filter(region => region !== main)};
    return this.focusFrame;
  }

  drawFocusInsets(regions,frame) {
    this.focusInsets.hidden = !frame;
    if (!frame) return;
    const [left,top,width,height] = frame;
    Object.assign(this.focusInsets.style,{left:`${left}px`,top:`${top}px`,width:`${width}px`,height:`${height}px`});
    const boundsKey = regions.join('|');
    if (boundsKey === this.drawnFocusInsets) return;
    this.drawnFocusInsets = boundsKey;
    this.focusInsets.replaceChildren(...regions.map(([west,north,east,south]) => {
      const padding = Math.max(1,(east-west)*.05,(south-north)*.05);
      const viewBox = `${west-padding} ${north-padding} ${east-west+padding*2} ${south-north+padding*2}`;
      const preview = svgElement('svg',{'viewBox':viewBox,'aria-hidden':'true'});
      preview.append(svgElement('use',{href:'#coast',class:'shore'}),svgElement('use',{href:'#territories'}),
        svgElement('use',{href:'#borders'}));
      return preview;
    }));
  }

  reset() {
    this.zoom = 1;
    this.overview = true;
    const [left,top,right,bottom] = this.world?.map.bounds ?? [0,0,WIDTH,HEIGHT];
    this.x = (left+right)/2;
    this.y = (top+bottom)/2;
    this.camera();
  }

  camera() {
    const {width,height} = this.viewport;
    if (!width || !height) return;
    const [left,top,right,bottom] = this.world?.map.bounds ?? [0,0,WIDTH,HEIGHT];
    const narrow = width < 480;
    this.mobile = narrow || this.coarsePointer.matches;
    const padding = narrow ? 26 : 44;
    this.fitScale = Math.min(width / (right-left+padding),height / (bottom-top+padding));
    const target = this.cameraTarget;
    if (target) {
      const {main:bounds,insets} = this.countryFrame(target);
      const frame = fitCameraArea(width,height,this.svg.getBoundingClientRect(),this.cameraObstacles,bounds,insets.length > 0,this.mobile);
      this.x = (bounds[0]+bounds[2])/2 + (width/2-frame.x)/frame.scale;
      this.y = (bounds[1]+bounds[3])/2 + (height/2-frame.y)/frame.scale;
      this.zoom = frame.scale/this.fitScale;
      this.overview = false;
      this.drawFocusInsets(insets,frame.inset);
    } else if (this.overview) {
      const mobileEarth = this.world?.map.kind === 'earth' && (width <= 760 || this.coarsePointer.matches);
      const portraitScale = width <= 600 && height > width ? height/(bottom-top+44) : 0;
      this.zoom = mobileEarth
        ? Math.max(portraitScale,mobileEarthScale(this.world,this.x,this.y,width,height,this.fitScale))/this.fitScale
        : 1;
    }
    if (!target) this.drawFocusInsets();
    const scale = this.fitScale * this.zoom;
    const viewWidth = width / scale, viewHeight = height / scale;
    const view = `${this.x - viewWidth / 2} ${this.y - viewHeight / 2} ${viewWidth} ${viewHeight}`;
    if (view !== this.view) {
      this.view = view;
      this.viewBounds = [this.x-viewWidth/2,this.y-viewHeight/2,this.x+viewWidth/2,this.y+viewHeight/2];
      this.svg.setAttribute('viewBox',view);
      this.effectMap.setAttribute('viewBox',view);
    }
    if (this.labelsNeedSizing || scale !== this.scale) {
      this.svg.style.setProperty('--map-text-scale',String(1/scale));
      for (const label of this.labels.children) {
        const available = label.dataset.size*scale;
        const visibility = available < 12 ? 'hidden' : '';
        if (label.style.visibility !== visibility) label.style.visibility = visibility;
        label.classList.toggle('realm-label-large',available >= 18);
      }
      this.labelsNeedSizing = false;
    }
    const showProvinces = this.world && (this.world.map.kind === 'generated' || this.zoom >= 1.65);
    if (showProvinces && !this.provinceLines.hasAttribute('d')) {
      this.provinceLines.setAttribute('d',this.boundaries.tiles.flatMap(tile => tile.pairs.map(pair => pair.path)).join(''));
    }
    this.provinceLines.toggleAttribute('hidden',!showProvinces);
    this.scale = scale;
    this.drawCapitals();
    this.drawArmies();
  }

  queueCamera() {
    if (this.cameraQueued) return;
    this.cameraQueued = true;
    requestAnimationFrame(() => {
      this.cameraQueued = false;
      this.camera();
    });
  }

  mapPoint(x,y) {
    const matrix = this.svg.getScreenCTM();
    return matrix ? new DOMPoint(x,y).matrixTransform(matrix.inverse()) : null;
  }

  resizeBy(factor,x,y) {
    if (this.cameraTarget) return;
    const anchored = Number.isFinite(x) && Number.isFinite(y);
    const next = clamp(this.zoom * factor,Math.min(.8,this.zoom),Math.max(12,this.zoom));
    if (this.zoom === next) return;
    if (anchored && this.fitScale) {
      const rect = this.svg.getBoundingClientRect();
      const shift = (1/this.zoom - 1/next)/this.fitScale;
      this.x = clamp(this.x + (x-rect.left-rect.width/2)*shift,0,WIDTH);
      this.y = clamp(this.y + (y-rect.top-rect.height/2)*shift,0,HEIGHT);
    }
    this.zoom = next;
    this.overview = false;
    this.queueCamera();
  }

  pointerDown(event) {
    if (event.button !== 0) return;
    if (!this.pointers.size) this.dragged = false;
    const army = event.target.closest?.('[data-army-realm]');
    const territory = event.target.closest?.('[data-country]');
    this.pointers.set(event.pointerId,{
      x:event.clientX,y:event.clientY,
      armyId:Number(army?.getAttribute('data-army-realm')),
      countryId:Number(territory?.getAttribute('data-country')),
    });
    this.svg.setPointerCapture(event.pointerId);
    if (this.pointers.size > 1) this.dragged = true;
  }

  pointerMove(event) {
    const old = this.pointers.get(event.pointerId);
    if (!old) return;
    const next = {...old,x:event.clientX,y:event.clientY};
    const moved = Math.hypot(next.x-old.x,next.y-old.y);
    if (this.pointers.size > 1) {
      const other = [...this.pointers.values()].find(p => p !== old);
      const from = Math.hypot(old.x-other.x,old.y-other.y);
      const to = Math.hypot(next.x-other.x,next.y-other.y);
      if (from > 5 && to > 5) this.resizeBy(to/from,(next.x+other.x)/2,(next.y+other.y)/2);
    } else if (!this.cameraTarget && (this.dragged || moved > 3)) {
      this.dragged = true;
      this.overview = false;
      this.svg.classList.add('grabbed');
      const scale = this.fitScale*this.zoom;
      if (scale) {
        this.x = clamp(this.x - (next.x-old.x)/scale,0,WIDTH);
        this.y = clamp(this.y - (next.y-old.y)/scale,0,HEIGHT);
        this.queueCamera();
      }
    } else if (moved > 6) this.dragged = true;
    this.pointers.set(event.pointerId,next);
  }

  pointerUp(event, select = true) {
    const pointer = this.pointers.get(event.pointerId);
    if (!this.pointers.delete(event.pointerId)) return;
    if (!this.pointers.size) this.svg.classList.remove('grabbed');
    if (this.dragged || !select || !this.world) return;
    if (this.world.countries.get(pointer.armyId)?.alive) {
      this.onSelect(pointer.armyId);
      return;
    }
    const point = this.mapPoint(event.clientX,event.clientY);
    const cell = point && cellAt(this.world.cells,point.x,point.y);
    // The painted outline can differ from the underlying province geometry.
    const country = this.world.countries.get(pointer.countryId);
    if (country?.alive) this.onSelect(country.id,cell?.owner === country.id ? cell.id : undefined);
    else if (cell) this.onSelect(cell.owner,cell.id);
  }
}
