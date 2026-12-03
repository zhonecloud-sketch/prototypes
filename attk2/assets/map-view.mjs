import {cellAt, gridPath, HEIGHT, outline, territorialLabel, WIDTH} from './geography.mjs';
import {clamp} from './simulation.mjs';
import {makeRelief} from './relief.mjs';

const svgNS = 'http://www.w3.org/2000/svg';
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

export class MapView {
  constructor(svg, onSelect) {
    this.svg = svg;
    this.onSelect = onSelect;
    const group = id => svg.querySelector(`#${id}`);
    this.territories = group('territories');
    this.provinceLines = group('province-lines');
    this.fades = group('territory-fades');
    this.borders = group('borders');
    this.battleEffects = group('battle-effects');
    this.borderInk = svgElement('path', {class:'border-ink'});
    this.borders.append(this.borderInk);
    this.realmLabels = new Map();
    this.labelSerial = 0;
    this.labels = group('labels');
    this.capitals = group('capitals');
    this.mark = group('province-mark');
    this.frontiers = group('frontiers');
    this.baselines = svgElement('g');
    svg.querySelector('defs').append(this.baselines);
    this.water = group('water-labels');
    this.coast = group('coast');
    this.terrain = group('terrain');
    this.relief = group('relief');
    this.grid = group('graticule');
    this.pointers = new Map();
    this.zoom = 1;
    this.x = WIDTH / 2;
    this.y = HEIGHT / 2;
    this.renderedRevision = -1;
    this.renderedWars = '';
    this.selected = null;
    svg.addEventListener('pointerdown', event => this.pointerDown(event));
    svg.addEventListener('pointermove', event => this.pointerMove(event));
    svg.addEventListener('pointerup', event => this.pointerUp(event));
    svg.addEventListener('pointercancel', event => this.pointerUp(event, false));
    svg.addEventListener('wheel', event => {
      event.preventDefault();
      this.resizeBy(Math.exp(-clamp(event.deltaY, -200, 200) * .003), event.clientX, event.clientY);
    }, {passive:false});
    new ResizeObserver(() => this.camera()).observe(svg);
  }

  setWorld(world) {
    this.world = world;
    const earth = world.map.kind === 'earth';
    this.coast.setAttribute('d',world.map.coast);
    this.svg.classList.toggle('earth-map',earth);
    this.provinceLines.removeAttribute('d');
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
    this.lastBattleEvent = world.lastEventId;
    this.lastOwnership = null;
    this.lastBorders = null;
    this.borders.replaceChildren(this.borderInk);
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
    if (changed) {
      this.drawTerritories();
      this.drawHandover();
      this.renderedRevision = this.world.revision;
      this.camera();
    }
    const signature = this.world.wars.map(war => `${war.attacker}:${war.defender}`).join('/');
    if (changed || signature !== this.renderedWars) {
      this.drawWars();
      this.renderedWars = signature;
    }
    if (this.world.lastEventId !== this.lastBattleEvent) {
      const recent = [];
      for (const row of this.world.history) {
        if (row.id <= this.lastBattleEvent || recent.length === 6) break;
        if (row.type === 'battle' && row.details) recent.push(row.details);
      }
      this.lastBattleEvent = this.world.lastEventId;
      for (const [index,battle] of recent.reverse().entries()) this.drawBattle(battle,index*75);
    }
  }

  drawTerritories() {
    const land = document.createDocumentFragment(), pins = document.createDocumentFragment();
    const active = new Set();
    this.countryPaths = new Map();
    for (const country of this.world.ranking) {
      active.add(country.id);
      const path = outline(country.cells, id => this.world.cells[id].owner === country.id);
      const shape = svgElement('path', {
        d:path, fill:country.color, class:'territory', 'data-country':country.id,
      });
      this.countryPaths.set(country.id,shape);
      const title = svgElement('title');
      title.textContent = country.name;
      shape.append(title);
      land.append(shape);
      const {x,y} = this.world.cells[country.capitalCell];
      const size = country.id === this.world.playerId ? 4.6 : 3.2;
      pins.append(svgElement('path', {class:'capital', d:`M${x},${y-size}l${size},${size}l${-size},${size}l${-size},${-size}Z`}));
      this.drawLabel(country);
    }
    for (const [id,label] of this.realmLabels) {
      if (active.has(id)) continue;
      this.removeLabel(label);
      this.realmLabels.delete(id);
    }
    this.territories.replaceChildren(land);
    this.capitals.replaceChildren(pins);
    this.highlight(this.selected, this.selectedCell);
  }

  drawLabel(country) {
    const label = country.name.toLocaleUpperCase();
    const membership = `${label}|${country.cells.map(cell => cell.id).join(',')}`;
    const previous = this.realmLabels.get(country.id);
    if (previous?.membership === membership) return;
    const fit = territorialLabel(country.cells,this.world.cells,Array.from(label).length);
    const key = `${label}|${fit.path}|${fit.size.toFixed(2)}`;
    if (previous?.key === key) {
      previous.membership = membership;
      return;
    }
    if (previous) this.removeLabel(previous);
    const id = `label-line-${++this.labelSerial}`;
    const baseline = svgElement('path', {id, d:fit.path});
    const text = svgElement('text', {class:'realm-label', 'font-size':fit.size.toFixed(2), 'data-size':fit.size});
    text.style.strokeWidth = Math.min(2.7,fit.size * .17);
    const curved = svgElement('textPath', {href:`#${id}`, startOffset:'50%'});
    curved.textContent = label;
    text.append(curved);
    this.baselines.append(baseline);
    this.labels.append(text);
    if (this.lastOwnership) text.classList.add('label-enter');
    this.realmLabels.set(country.id,{key,membership,baseline,text});
  }

  removeLabel({text,baseline}) {
    text.classList.remove('label-enter');
    oneShot(text,'label-exit',() => { text.remove(); baseline.remove(); });
  }

  drawHandover() {
    const cells = this.world.cells;
    const ownership = cells.map(cell => cell.owner);
    const before = this.lastOwnership;
    const changes = new Map(), borders = new Map();
    for (const cell of cells) {
      if (before && before[cell.id] !== cell.owner) {
        const oldOwner = before[cell.id];
        const key = `${oldOwner}:${cell.owner}`;
        if (!changes.has(key)) changes.set(key,{oldOwner, cells:[]});
        changes.get(key).cells.push(cell);
      }
      for (const edge of cell.edges) {
        if (edge.neighbor > cell.id && ownership[edge.neighbor] !== cell.owner) {
          borders.set(edge.from+' '+edge.to,`M${edge.from}L${edge.to}`);
        }
      }
    }
    for (const {oldOwner,cells:changed} of changes.values()) {
      const ids = new Set(changed.map(cell => cell.id));
      const d = outline(changed,id => ids.has(id));
      const retiring = this.world.countries.get(oldOwner);
      const overlay = svgElement('g',{class:'territory-transfer'});
      const color = retiring ? retiring.color : '#d8c58e';
      overlay.append(svgElement('path',{d,fill:color,class:retiring ? 'retiring-color' : 'claim-color'}));
      this.fades.append(overlay);
      oneShot(overlay,'transfer-life');
    }
    const previous = this.lastBorders;
    this.borderInk.setAttribute('d',[...borders].filter(([key]) =>
      !previous || previous.has(key)).map(([,d]) => d).join(''));
    if (previous) {
      const changes = [
        ['border-enter',[...borders].filter(([key]) => !previous.has(key))],
        ['border-exit',[...previous].filter(([key]) => !borders.has(key))],
      ];
      for (const [effect,segments] of changes) {
        if (!segments.length) continue;
        const ink = svgElement('path', {class:'border-ink', d:segments.map(([,d]) => d).join('')});
        this.borders.append(ink);
        if (effect === 'border-enter') {
          // Keep the entering stroke visible until the next map update.
          ink.classList.add(effect);
          ink.dataset.entering = 'true';
        } else oneShot(ink,effect);
      }
      for (const ink of Array.from(this.borders.children)) {
        if (ink.dataset.entering === 'previous') ink.remove();
        else if (ink.dataset.entering === 'true') ink.dataset.entering = 'previous';
      }
    }
    this.lastOwnership = ownership;
    this.lastBorders = borders;
  }

  drawBattle(battle, delay) {
    const {origin,destination,winner,loser,eliminated} = battle;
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
    for (const [side,countryId] of [[start,winner],[-.62,loser]]) {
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
    this.battleEffects.append(encounter);
    oneShot(effect,'battle-life',() => encounter.remove());
  }

  drawWars() {
    const enemies = new Map();
    let d = '';
    for (const {attacker,defender} of this.world.wars) {
      enemies.set(attacker,defender);
      enemies.set(defender,attacker);
    }
    for (const cell of this.world.cells) {
      const enemy = enemies.get(cell.owner);
      if (!enemy) continue;
      for (const edge of cell.edges) {
        if (edge.neighbor > cell.id && this.world.cells[edge.neighbor].owner === enemy) {
          d += `M${edge.from}L${edge.to}`;
        }
      }
      for (const id of cell.sea) {
        const other = this.world.cells[id];
        if (id > cell.id && other.owner === enemy) d += `M${cell.x},${cell.y}L${other.x},${other.y}`;
      }
    }
    this.frontiers.setAttribute('d',d);
  }

  highlight(countryId, cellId) {
    this.countryPaths?.get(this.selected)?.classList.remove('selected');
    this.selected = countryId;
    this.selectedCell = cellId;
    const path = this.countryPaths?.get(countryId);
    if (path) {
      this.territories.append(path);
      path.classList.add('selected');
    }
    const cell = this.world?.cells[cellId];
    if (cell) this.mark.setAttribute('d',cell.rings.map(ring => `M${ring.map(point => point.join(',')).join('L')}Z`).join(''));
    this.mark.toggleAttribute('hidden',!cell);
  }

  playerCountry() {
    return this.world?.countries.get(this.world.playerId);
  }

  reset() {
    const player = this.playerCountry();
    this.zoom = player ? clamp(18 / Math.sqrt(player.cells.length),1.5,5) : 1;
    const [left,top,right,bottom] = this.world?.map.bounds ?? [0,0,WIDTH,HEIGHT];
    this.x = (left+right)/2;
    this.y = (top+bottom)/2;
    this.camera();
  }

  camera() {
    const {width,height} = this.svg.getBoundingClientRect();
    if (!width || !height) return;
    const player = this.playerCountry();
    if (player && player.cells.length) {
      // Center on the player’s connected homeland, excluding distant overseas conquests.
      const capital = this.world.cells[player.capitalCell];
      const homeland = player.cells.filter(cell => cell.landmass === capital.landmass);
      this.x = homeland.reduce((sum,cell) => sum + cell.x,0) / homeland.length;
      this.y = homeland.reduce((sum,cell) => sum + cell.y,0) / homeland.length;
    }
    const [left,top,right,bottom] = this.world?.map.bounds ?? [0,0,WIDTH,HEIGHT];
    const padding = width < 480 ? 26 : 44;
    const scale = Math.min(width / (right-left+padding),height / (bottom-top+padding)) * this.zoom;
    const viewWidth = width / scale, viewHeight = height / scale;
    this.svg.setAttribute('viewBox',`${this.x - viewWidth / 2} ${this.y - viewHeight / 2} ${viewWidth} ${viewHeight}`);
    for (const label of this.labels.children) {
      label.style.visibility = label.dataset.size * scale < (width < 480 ? 5.7 : 6.1) ? 'hidden' : '';
    }
    const showProvinces = this.world && (this.world.map.kind === 'generated' || this.zoom >= 1.65);
    if (showProvinces && !this.provinceLines.hasAttribute('d')) {
      this.provinceLines.setAttribute('d',this.world.cells.flatMap(cell =>
        cell.edges.filter(edge => edge.neighbor > cell.id).map(edge => `M${edge.from}L${edge.to}`)).join(''));
    }
    this.provinceLines.toggleAttribute('hidden',!showProvinces);
    this.scale = scale;
  }

  mapPoint(x,y) {
    const matrix = this.svg.getScreenCTM();
    return matrix ? new DOMPoint(x,y).matrixTransform(matrix.inverse()) : null;
  }

  resizeBy(factor,x,y) {
    const anchored = !this.playerCountry() && Number.isFinite(x) && Number.isFinite(y);
    const old = anchored ? this.mapPoint(x,y) : null;
    this.zoom = clamp(this.zoom * factor,.8,12);
    this.camera();
    if (old) {
      const next = this.mapPoint(x,y);
      this.x = clamp(this.x + old.x - next.x,0,WIDTH);
      this.y = clamp(this.y + old.y - next.y,0,HEIGHT);
      this.camera();
    }
  }

  pointerDown(event) {
    if (event.button !== 0) return;
    if (!this.pointers.size) this.dragged = false;
    this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    this.svg.setPointerCapture(event.pointerId);
    if (this.pointers.size > 1) this.dragged = true;
  }

  pointerMove(event) {
    const old = this.pointers.get(event.pointerId);
    if (!old) return;
    const next = {x:event.clientX,y:event.clientY};
    const moved = Math.hypot(next.x-old.x,next.y-old.y);
    if (this.pointers.size > 1) {
      const other = [...this.pointers.values()].find(p => p !== old);
      const from = Math.hypot(old.x-other.x,old.y-other.y);
      const to = Math.hypot(next.x-other.x,next.y-other.y);
      if (from > 5 && to > 5) this.resizeBy(to/from,(next.x+other.x)/2,(next.y+other.y)/2);
    } else if (!this.playerCountry() && (this.dragged || moved > 3)) {
      this.dragged = true;
      this.svg.classList.add('grabbed');
      this.x = clamp(this.x - (next.x-old.x)/this.scale,0,WIDTH);
      this.y = clamp(this.y - (next.y-old.y)/this.scale,0,HEIGHT);
      this.camera();
    } else if (moved > 6) this.dragged = true;
    this.pointers.set(event.pointerId,next);
  }

  pointerUp(event, select = true) {
    if (!this.pointers.delete(event.pointerId)) return;
    if (!this.pointers.size) this.svg.classList.remove('grabbed');
    if (this.dragged || !select || !this.world) return;
    const point = this.mapPoint(event.clientX,event.clientY);
    if (!point) return;
    const cell = cellAt(this.world.cells,point.x,point.y);
    if (cell) this.onSelect(cell.owner,cell.id);
  }
}
