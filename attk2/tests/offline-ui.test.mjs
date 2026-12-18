import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import yaml from '../assets/js-yaml.js';
import {landAreaInView, outline} from '../assets/geography.mjs';
import {exportStoryText, readStoryScene, RealmNovel} from '../assets/story.mjs';
import {auditStory} from '../tools/check-story.mjs';

const read = path => readFileSync(new URL(path,import.meta.url),'utf8');

// This is a startup and control-flow harness. Layout, pointer input, and browser
// security behavior are covered by the browser checklist in the documentation.
class Element {
  constructor(tag = '', id = '') {
    this.tag = tag;
    this.id = id;
    this.children = [];
    this.attributes = new Map();
    this.styles = new Set();
    this.dataset = {};
    this.style = {setProperty: (name,value) => { this.style[name] = value; }};
    this.events = {};
    this.value = '';
    this.classList = {
      add: name => this.styles.add(name),
      remove: name => this.styles.delete(name),
      toggle: (name, enabled) => enabled ? this.styles.add(name) : this.styles.delete(name),
    };
  }
  get lastElementChild() { return this.children.at(-1); }
  setAttribute(key,value) {
    this.attributes.set(key,value);
    if (key.startsWith('data-')) this.dataset[key.slice(5)] = value;
  }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  hasAttribute(key) { return this.attributes.has(key); }
  removeAttribute(key) { this.attributes.delete(key); }
  toggleAttribute(key,enabled) {
    if (enabled) this.setAttribute(key,'');
    else this.attributes.delete(key);
  }
  append(...items) {
    for (const child of items.flatMap(item => item.tag === 'fragment' ? item.children : [item])) {
      if (child.parent) child.parent.children = child.parent.children.filter(other => other !== child);
      child.parent = this;
      this.children.push(child);
    }
  }
  replaceChildren(...items) { this.children = []; this.append(...items); }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
  }
  addEventListener(name,listener) { this.events[name] = listener; }
  send(name,target = this) { this.events[name]?.({target,currentTarget:this,preventDefault() { this.prevented = true; }}); }
  contains() { return false; }
  checkValidity() { return true; }
  getBoundingClientRect() { return this.viewport ?? {width:320,height:390}; }
  show() { this.open = true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  getContext() { return null; }
  scrollIntoView(options) { this.scrollOptions = options; }
  focus() { this.focused = true; }
}

function launch(fields,{edits, viewport} = {}) {
  const elements = new Map();
  const get = (id) => {
    if (!elements.has(id)) elements.set(id,new Element('',id));
    return elements.get(id);
  };
  const document = Object.assign(new Element('document'), {
    activeElement:null, getElementById:get,
    createElementNS:(_,tag) => new Element(tag),
    createDocumentFragment:() => new Element('fragment'),
    body:new Element('body'),
  });
  const downloads = [], downloadUrls = new Map();
  let downloadId = 0;
  document.createElement = tag => {
    const element = new Element(tag);
    if (tag === 'a') element.click = () => downloads.push({name:element.download,blob:downloadUrls.get(element.href)});
    return element;
  };
  let timerId = 0;
  const timeouts = new Map(), intervals = [], frames = [];
  let now = 0, resized;
  const context = {
    document, window:{jsyaml:yaml}, location:{protocol:'file:'},
    Blob,
    URL:{createObjectURL:blob => {
      const url = `blob:test/${++downloadId}`;
      downloadUrls.set(url,blob);
      return url;
    }, revokeObjectURL:url => { downloadUrls.delete(url); }},
    DOMPoint:class {
      constructor(x,y) { this.x = x; this.y = y; }
      matrixTransform({scale,left,top}) { return {x:left+this.x/scale,y:top+this.y/scale}; }
    },
    ResizeObserver:class { constructor(callback) { resized = callback; } observe() {} },
    FormData:class { get(key) { return key === 'seed' ? get('seed').value : fields[key] ?? null; } },
    matchMedia:() => ({matches:false}),
    performance:{now:() => now},
    requestAnimationFrame: callback => frames.push(callback),
    setTimeout: (callback,delay) => { timeouts.set(++timerId,{callback,delay}); return timerId; },
    clearTimeout: id => timeouts.delete(id),
    setInterval: callback => intervals.push(callback),
  };
  const html = read('../index.html');
  const allIds = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(allIds).size,allIds.length,'HTML IDs are unique');
  const map = get('map');
  const resizeMap = ({width,height}) => {
    map.viewport = {width,height,left:0,top:0,right:width,bottom:height};
    resized?.([{contentRect:map.viewport}]);
  };
  resizeMap(viewport ?? {width:320,height:390});
  map.setPointerCapture = () => {};
  map.getScreenCTM = () => ({inverse:() => {
    const [left,top,width] = map.attributes.get('viewBox').split(' ').map(Number);
    return {left,top,scale:map.viewport.width/width};
  }});
  get('seed').value = fields.seed ?? '';
  get('presentation').hidden = true;
  get('campaign-panel').open = false;
  get('event-filter').value = 'all';
  map.querySelector = selector => selector === 'defs' ? get('map-defs') : get(selector.slice(1));
  get('phase').append(new Element('span'));
  document.head = new Element('head');
  document.head.append = script => {
    assert.equal(script.src,'./assets/offline.js');
    const source = read('../assets/offline.js').replace(/\r?\n\}\)\(\);\r?\n$/, '\nwindow.testWorld = () => world;\n})();\n');
    runInNewContext(source,context,{filename:'offline.js'});
  };
  get('speed').value = '120';
  const requested = [];
  let ready;
  if (edits) {
    context.fetch = async url => {
      requested.push(url);
      return {
        ok:true, json:async () => JSON.parse(read(`../${url.slice(2)}`)),
        text:async () => {
          const text = read(`../${url.slice(2)}`);
          const rewrite = edits[url.split('/').at(-1)];
          return rewrite ? rewrite(text) : text;
        },
      };
    };
    const source = read('../assets/offline.js').replace(/^load\(.*\);$/m,'return load();')
      .replace(/;\n$/, '\n');
    ready = runInNewContext(source,context,{filename:'app-live.mjs'});
  } else runInNewContext(read('../assets/boot.js'),context,{filename:'boot.js'});
  return {get, timeouts, intervals, ready, requested, frames, resizeMap, downloads, currentWorld:() => context.window.testWorld(),
    setClock: clock => { context.performance.now = clock; }};
}

const conquest = {map:'earth',settlement:'divided',count:'1',year:'1000',seed:'first-age',condition:'conquest'};
const timed = {map:'generated',count:'2',year:'1500',seed:'ember',condition:'years',years:'1'};

function selectRealm(get,id = 1) {
  const button = {dataset:{realm:String(id)},closest:() => button};
  get('rankings').send('click',button);
}

function readMapBounds(get) {
  return readViewBox(get('map'));
}

function readViewBox(svg) {
  const [left,top,width,height] = svg.attributes.get('viewBox').split(' ').map(Number);
  return [left,top,left+width,top+height];
}

function tapTerritory(get,id,point) {
  const map = get('map');
  const territory = get('territories').children.find(path => path.attributes.get('data-country') === id);
  assert.ok(territory);
  const [left,top,right] = readMapBounds(get);
  const scale = map.viewport.width/(right-left);
  const target = {closest:selector => selector === '[data-country]' ? territory : null};
  const event = {target,button:0,pointerId:1,clientX:(point.x-left)*scale,clientY:(point.y-top)*scale};
  map.events.pointerdown(event);
  map.events.pointerup({...event,target:map});
}

test('a checked focus box restored by the browser follows a country selected on the map', () => {
  const {get,frames,currentWorld} = launch({...timed,settlement:'divided',years:'1000'});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const sim = currentWorld(), country = sim.countries.get(1);
  const before = readMapBounds(get);
  get('follow-country').checked = true;
  tapTerritory(get,country.id,sim.cells[country.capitalCell]);
  while (frames.length) frames.shift()();
  assert.ok(get('court-title').innerHTML.includes(country.name));
  const [left,,right] = readMapBounds(get);
  assert.notEqual(right-left,before[2]-before[0]);
  assert.equal(get('zoom-in').disabled,true);
});

test('map focus follows the painted territory when the pointer lookup lands across its border', () => {
  const {get,frames,currentWorld} = launch({...timed,settlement:'divided',years:'1000'});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const sim = currentWorld(), west = sim.countries.get(1), east = sim.countries.get(2);
  get('follow-country').checked = true;
  get('follow-country').send('change');
  selectRealm(get,west.id);
  while (frames.length) frames.shift()();
  const before = readMapBounds(get);
  tapTerritory(get,east.id,sim.cells[west.capitalCell]);
  while (frames.length) frames.shift()();
  assert.ok(get('court-title').innerHTML.includes(east.name));
  assert.notDeepEqual(readMapBounds(get),before);
});

test('map clicks highlight the nation by default and one province in Province mode', () => {
  const {get,currentWorld} = launch({...timed,settlement:'divided'});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const sim = currentWorld(), country = sim.countries.get(1);
  const [first,second] = country.cells;
  const territory = get('territories').children.find(path => path.getAttribute('data-country') === country.id);
  const selection = get('map-selection'), toggle = get('selection-mode');
  tapTerritory(get,country.id,first);
  assert.equal(selection.getAttribute('d'),territory.getAttribute('d'));
  assert.equal(selection.hasAttribute('hidden'),false);
  assert.match(get('court-profile').innerHTML,/Military might [^<]+<\/p>\s*<p>Economic might /);

  toggle.send('click');
  assert.equal(toggle.textContent,'Province');
  assert.equal(selection.getAttribute('d'),outline([first],() => false,true));
  tapTerritory(get,country.id,second);
  assert.equal(selection.getAttribute('d'),outline([second],() => false,true));

  toggle.send('click');
  assert.equal(toggle.textContent,'Nation');
  assert.equal(selection.getAttribute('d'),territory.getAttribute('d'));
});

test('the siege overlay follows every active revolt province and clears without a border change', () => {
  const {get,currentWorld} = launch({...timed,settlement:'divided'});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const sim = currentWorld(), country = sim.countries.get(1), overlay = get('rebel-sieges');
  assert.equal(overlay.getAttribute('d'),'');

  assert.ok(sim.revolt(country));
  const revolt = sim.revolts.get(country.id), revision = sim.revision;
  selectRealm(get,country.id);
  assert.ok(revolt.provinces.size > 1);
  assert.equal(overlay.getAttribute('d'),[...revolt.provinces]
    .map(id => outline([sim.cells[id]],() => false,true)).join(''));
  get('army-view').send('click');
  assert.ok(overlay.getAttribute('d'));

  sim.clearRevolt(country,revolt);
  selectRealm(get,country.id);
  assert.equal(sim.revision,revision);
  assert.equal(overlay.getAttribute('d'),'');
});

test('uniform capital circles stay sparse on the overview and reveal nearby capitals when zoomed in', () => {
  const {get,frames,currentWorld} = launch({...timed,count:'60',settlement:'divided'});
  const layer = get('capitals');
  assert.equal(layer.children.length,0);
  selectRealm(get);
  assert.equal(layer.children.length,1);
  assert.equal(layer.children[0].attributes.get('data-capital-realm'),1);

  for (let i = 0; i < 4; i++) get('zoom-in').send('click');
  frames.shift()();
  assert.ok(layer.children.length > 1 && layer.children.length <= 16);
  const world = currentWorld();
  const radius = layer.children[0].getAttribute('r');
  for (const marker of layer.children) {
    assert.equal(marker.tag,'circle');
    assert.equal(marker.getAttribute('r'),radius);
    const country = world.countries.get(marker.getAttribute('data-capital-realm'));
    const {x,y} = world.cells[country.capitalCell];
    assert.equal(marker.getAttribute('cx'),x);
    assert.equal(marker.getAttribute('cy'),y);
  }
  assert.ok(radius > 0 && world.cells.every(({area}) => Math.PI*radius**2 < area));
  get('home-view').send('click');
  assert.equal(layer.children.length,1);
});

test('Earth capital circles stay smaller than the smallest provinces', () => {
  const {get,currentWorld} = launch(conquest,{viewport:{width:1200,height:680}});
  selectRealm(get);
  const [marker] = get('capitals').children;
  assert.equal(marker.tag,'circle');
  const radius = marker.getAttribute('r');
  assert.ok(radius > 0);
  for (const {area,bounds:[left,top,right,bottom]} of currentWorld().cells) {
    assert.ok(Math.PI*radius**2 < area);
    assert.ok(2*radius < Math.min(right-left,bottom-top));
  }
});

test('mobile Earth launch and reset frame at most 90 percent of playable land', () => {
  const {get,frames,resizeMap,currentWorld} = launch(conquest,{viewport:{width:360,height:580}});
  const world = currentWorld();
  const original = readMapBounds(get);
  const landShare = () => landAreaInView(world.cells,readMapBounds(get))/world.map.landArea;
  assert.ok(landShare() <= .90);
  get('zoom-in').send('click');
  frames.shift()();
  assert.notDeepEqual(readMapBounds(get),original);
  get('home-view').send('click');
  assert.deepEqual(readMapBounds(get),original);
  resizeMap({width:620,height:300});
  assert.ok(landShare() <= .90);
});

test('focus follows selection, all territory and immediate neighbors as ownership and the viewport change', () => {
  const {get,frames,resizeMap,currentWorld} = launch({...timed,years:'1000'});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const sim = currentWorld();
  const country = sim.countries.get(1), other = sim.countries.get(2);
  const flushCamera = () => { while (frames.length) frames.shift()(); };
  const checkTerritory = (realm, width, height) => {
    const [x,y,right,bottom] = readMapBounds(get);
    const scale = width/(right-x);
    for (const cell of realm.cells) {
      for (const id of [cell.id,...cell.links]) {
        const [west,north,east,south] = sim.cells[id].bounds;
        assert.ok(west >= x && north >= y && east <= right && south <= bottom,sim.cells[id].key);
        if (width === 320) assert.ok((south-y)*scale < height-100,'territory stays above the open details panel');
      }
    }
  };
  get('campaign-panel').tagName = 'DIALOG';
  get('campaign-panel').viewport = {top:290,bottom:390,left:0,right:320,width:320,height:100};
  const checkbox = get('follow-country');
  checkbox.checked = true;
  checkbox.send('change');
  selectRealm(get,country.id);
  flushCamera();
  assert.equal(get('zoom-in').disabled,true);
  checkTerritory(country,320,390);
  const before = readMapBounds(get);

  const remote = sim.cells.filter(cell => !cell.owner && cell.landmass !== sim.cells[country.capitalCell].landmass).at(-1);
  assert.ok(remote);
  remote.owner = country.id;
  sim.refreshTerritory();
  get('play').send('click');
  flushCamera();
  assert.notDeepEqual(readMapBounds(get),before);
  checkTerritory(country,320,390);

  resizeMap({width:660,height:360});
  flushCamera();
  checkTerritory(country,660,360);
  selectRealm(get,other.id);
  flushCamera();
  checkTerritory(other,660,360);
  checkbox.checked = false;
  checkbox.send('change');
  flushCamera();
  assert.equal(get('zoom-in').disabled,false);
});

test('Song focus stays on a single regional map as its frontier grows north and across the map seam', () => {
  const width = 1600, height = 680;
  const {get,frames,resizeMap,currentWorld} = launch({...conquest,count:'24',year:'1023',settlement:'isolated'}, {viewport:{width,height}});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const sim = currentWorld();
  const song = sim.ranking.find(country => country.key === 'song');
  assert.ok(song);
  const sakha = sim.byProvinceId.get('E-RU-3217');
  const krasnoyarsk = sim.byProvinceId.get('E-RU-3355');
  const chukotka = sim.byProvinceId.get('E-RU-1262');
  const alaska = sim.byProvinceId.get('E-US-26');
  assert.ok(sakha.near.includes(krasnoyarsk.id) && krasnoyarsk.bounds[1] < sakha.bounds[1]);
  assert.ok(sakha.near.includes(chukotka.id));
  assert.ok(chukotka.sea.includes(alaska.id));
  const frontier = [sim.cells[song.capitalCell],...['E-CN-3078','E-CN-4458','E-RU-7784'].map(id => sim.byProvinceId.get(id)),sakha];
  for (let i = 1; i < frontier.length; i++) {
    assert.ok(frontier[i-1].near.includes(frontier[i].id));
    frontier[i].owner = song.id;
  }
  sim.refreshTerritory();

  const panel = get('campaign-panel');
  panel.tagName = 'DIALOG';
  panel.viewport = {left:1280,top:0,right:width,bottom:height};
  const focus = get('follow-country');
  assert.doesNotMatch(read('../index.html'), /id="focus-insets"/);
  focus.checked = true;
  selectRealm(get,song.id);

  const verifyFocus = () => {
    while (frames.length) frames.shift()();
    const [left,top,right,bottom] = readMapBounds(get);
    assert.ok(right-left < (sim.map.bounds[2]-sim.map.bounds[0])/2,'Song is framed at a regional scale');
    const scale = get('map').viewport.width/(right-left);
    const contains = ([west,north,east,south],[x,y]) => x >= west && x <= east && y >= north && y <= south;
    const panelBounds = [panel.viewport.left,panel.viewport.top,panel.viewport.right,panel.viewport.bottom];
    const visible = ([x,y]) => contains([left,top,right,bottom],[x,y]) &&
      !contains(panelBounds,[(x-left)*scale,(y-top)*scale]);
    for (const cell of [...frontier,krasnoyarsk]) {
      assert.ok(cell.rings.every(ring => ring.every(visible)),cell.key);
    }
    const chukotkaAtAsia = chukotka.rings.filter(ring => ring[0][0] >= 600);
    assert.ok(chukotkaAtAsia.length && chukotkaAtAsia.every(ring => ring.every(visible)));
    assert.ok(!visible([alaska.x,alaska.y]),'the camera stays in East Asia after Alaska changes hands');
  };
  verifyFocus();
  for (const captured of [chukotka,alaska]) {
    captured.owner = song.id;
    sim.refreshTerritory();
    get('play').send('click');
    verifyFocus();
  }
  panel.viewport = {left:0,top:430,right:390,bottom:640};
  resizeMap({width:390,height:640});
  verifyFocus();
  focus.checked = false;
  focus.send('change');
  while (frames.length) frames.shift()();
  assert.equal(get('zoom-in').disabled,false);
});

test('New campaign previews can be closed without losing the current campaign', () => {
  const {get} = launch(timed);
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  get('play').send('click');
  get('step').send('click');
  assert.equal(get('date').textContent,'Feb 1500');
  selectRealm(get);
  assert.match(get('court-profile').innerHTML,/Army deployment/);
  get('campaign-button').send('click');
  assert.equal(get('setup').hidden,false);
  assert.equal(get('court').hidden,true);
  get('campaign-close').send('click');
  assert.equal(get('date').textContent,'Feb 1500');
  get('step').send('click');
  assert.equal(get('date').textContent,'Mar 1500');
});

test('regenerating a procedural map changes its seed and the campaign uses the displayed preview', () => {
  const {get} = launch({...timed,seed:''});
  const first = get('seed').placeholder;
  const firstCoast = get('coast').attributes.get('d');
  assert.ok(first && first !== 'first-age');
  assert.equal(get('regenerate-map').hidden,false);
  get('regenerate-map').send('click');
  const next = get('seed').placeholder;
  const nextCoast = get('coast').attributes.get('d');
  assert.notEqual(next,first);
  assert.notEqual(nextCoast,firstCoast);
  get('settings').send('submit');
  assert.equal(get('coast').attributes.get('d'),nextCoast);
});

test('Historical starts launches the Earth roster and resets to Isolated starts on a generated map', () => {
  const fields = {...conquest,settlement:'historical',condition:'years'};
  const {get,currentWorld,timeouts} = launch(fields);
  assert.equal(get('historical-starts').hidden,false);
  assert.equal(get('realm-count').disabled,true);
  const preview = currentWorld().ranking.map(country => country.key);
  assert.ok(preview.includes('byzantium') && preview.includes('song'));
  get('settings').send('submit');
  assert.match(get('court').innerHTML,/Choose your role/);
  assert.deepEqual(currentWorld().ranking.map(country => country.key),preview);
  get('court').send('submit',get('choose-role'));
  get('campaign-button').send('click');
  fields.map = 'generated';
  get('settings').send('change');
  assert.equal(get('historical-starts').disabled,true);
  assert.equal(get('historical-starts').hidden,true);
  assert.equal(get('realm-count').disabled,false);
  assert.equal(get('settlement').value,'isolated');
  [...timeouts.values()].at(-1).callback();
  assert.equal(currentWorld().options.settlement,'isolated');
});

test('Historical starts explains years with no data and leaves founding disabled', () => {
  const {get,currentWorld} = launch({...conquest,settlement:'historical',year:'9999'});
  assert.equal(get('found').disabled,true);
  assert.match(get('setup-note').textContent,/No historical territories/);
  assert.equal(currentWorld().countries.size,0);
});

test('the BCE historical opening loads the reviewed territories in the offline UI', () => {
  const {get,currentWorld} = launch({...conquest,settlement:'historical','calendar-era':'bce'});
  assert.equal(get('date').textContent,'Jan 1000 BCE');
  const territory = currentWorld().byProvinceId.get('E-B1000-Wei');
  assert.equal(currentWorld().countries.get(territory.owner).name,'Western Zhou');
  get('settings').send('submit');
  assert.match(get('court').innerHTML,/Western Zhou/);
  assert.match(get('court').innerHTML,/Tanite Egypt/);
});

test('spectators see army markers before any battle and can toggle the layer', () => {
  const {get} = launch(timed);
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const layer = get('army-deployments');
  assert.ok(layer.lastElementChild.children.some(marker => marker.attributes.get('data-role') === 'reserve'));
  assert.equal(get('battle-effects').children.length,0);
  get('army-view').send('click');
  assert.equal(layer.hasAttribute('hidden'),true);
  get('army-view').send('click');
  assert.equal(layer.hasAttribute('hidden'),false);
  selectRealm(get);
  assert.match(get('court-profile').innerHTML,/Army deployment/);
  assert.match(get('court-profile').innerHTML,/Monthly revolt risk/);
});

function withPresentation(presentation, eventOverrides = {}) {
  return () => yaml.dump({durationSeconds:5, presentation,eventOverrides});
}

test('direct-file mode opens role selection immediately and keeps victory in the map chronicle', () => {
  const {get,timeouts} = launch(conquest,{viewport:{width:1000,height:505}});
  assert.equal(get('found').disabled,false);
  assert.equal(get('world-count').textContent,1);
  assert.equal(get('terrain').attributes.get('href'),'./assets/earth-terrain.webp');
  assert.equal(get('relief').attributes.get('href'),'./assets/earth-hillshade.webp');
  assert.ok(get('territories').children[0].attributes.get('d').startsWith('M'));
  assert.equal(get('labels').children[0].children[0].tag,'textPath');
  assert.ok(Number(get('map').attributes.get('viewBox').split(' ')[2]) < 1210);

  get('campaign-button').send('click');
  assert.equal(get('campaign-panel').open,true);
  get('settings').send('submit');
  assert.equal(get('presentation').hidden,true);
  assert.equal(timeouts.size,0);
  assert.match(get('court').innerHTML,/Choose your role/);
  get('take-realm').value = '1';
  get('court').send('change',get('take-realm'));
  assert.equal(get('rename').disabled,false);
  get('rename').value = 'House of Amber';
  get('court').send('submit',get('choose-role'));
  assert.equal(get('campaign-panel').open,false);
  assert.equal(get('presentation').hidden,true);
  assert.equal(get('progress-label').textContent,'Victory · House of Amber');
  assert.match(get('chronicle-preview-entries').innerHTML,/House of Amber wins/);
  assert.equal(get('play').disabled,true);

  get('chronicle-down').send('click');
  assert.deepEqual({...get('chronicle-page').scrollOptions},{block:'start',behavior:'smooth'});
  assert.match(get('chronicle-entries').innerHTML,/House of Amber wins/);
  get('event-filter').value = 'research';
  get('event-filter').send('change');
  assert.match(get('chronicle-entries').innerHTML,/No matching entries yet/);
  get('chronicle-up').send('click');
  assert.equal(get('world-page').scrollOptions.behavior,'smooth');
});

test('spectator mode starts without introductions and ends at the time limit', () => {
  const {get,timeouts,intervals} = launch(timed);
  get('settings').send('submit');
  assert.equal(get('story-button').hidden,true);
  assert.equal(timeouts.size,0);
  assert.equal(get('presentation').hidden,true);
  get('court').send('submit',get('choose-role'));
  intervals[0]();
  assert.equal(get('story-button').hidden,true);
  assert.equal(get('date').textContent,'Jan 1501');
  assert.match(get('progress-label').textContent,/Victory/);
  selectRealm(get);
  assert.match(get('court-title').innerHTML,/REALM DETAILS/);
});

test('the offline reader downloads a complete, nonrepeating chronicle after a fall', async () => {
  const {get,intervals,currentWorld,downloads} = launch({...timed,settlement:'divided',years:'1000'});
  const button = get('story-button');
  get('settings').send('submit');
  assert.equal(button.hidden,true);
  get('take-realm').value = '1';
  get('rename').value = '<House of Amber>';
  get('court').send('submit',get('choose-role'));
  get('play').send('click');
  assert.equal(button.hidden,true);
  get('step').send('click');
  assert.equal(button.hidden,false);
  get('play').send('click');
  assert.equal(button.hidden,true);
  get('play').send('click');
  button.send('click');
  assert.equal(get('realm-story').open,true);
  assert.equal(get('story-title').textContent,'<House of Amber>');
  assert.match(get('story-pages').innerHTML,/data-event-id="\d+"/);
  assert.match(get('story-pages').innerHTML,/Chronicle entry/);
  assert.match(get('story-pages').innerHTML,/&lt;House of Amber&gt;/);
  assert.doesNotMatch(get('story-pages').innerHTML,/<House of Amber>/);

  const world = currentWorld();
  const elapsed = world.elapsed;
  intervals[0]();
  assert.equal(world.elapsed,elapsed);
  get('realm-story').close();
  get('realm-story').send('close');
  assert.equal(button.focused,true);

  const realm = world.countries.get(1), rival = world.countries.get(2);
  const declaration = `${rival.name} declares war on ${realm.name}.`;
  world.log('war',declaration,{eventId:'war-declared',realmIds:[rival.id,realm.id],attacker:rival.id});
  const warEvent = world.lastEventId;
  for (let i = 0; i < 1200; i++) world.log('research','Research elsewhere.',{countryId:rival.id});
  get('chronicle-down').send('click');
  get('event-filter').value = 'war';
  get('event-filter').send('change');
  assert.equal(get('chronicle-scope').value,'realm');
  assert.match(get('chronicle-entries').innerHTML,/declares war on &lt;House of Amber&gt;/);
  get('chronicle-scope').value = 'world';
  get('chronicle-scope').send('change');
  assert.doesNotMatch(get('chronicle-entries').innerHTML,/declares war on/);
  get('chronicle-up').send('click');

  assert.equal(world.takeControl(realm.id,'Later House'),true);
  world.succession(realm,false);
  for (const cell of realm.cells) cell.owner = rival.id;
  world.refreshTerritory();
  assert.equal(world.playerId,null);
  button.send('click');
  get('story-search').value = rival.name + ' war';
  get('story-search').send('input');
  assert.match(get('story-pages').innerHTML,new RegExp(`data-story-jump="${warEvent}"`));
  const result = {dataset:{storyJump:String(warEvent)},hasAttribute:() => false,closest:() => result};
  get('story-pages').send('click',result);
  assert.ok(get(`story-event-${warEvent}`).focused);
  assert.equal(get('story-search').value,'');
  assert.match(get('story-pages').innerHTML,/A private letter from/);
  get('story-style').value = 'court';
  get('story-style').send('change');
  assert.match(get('story-pages').innerHTML,/From the private papers of/);
  get('story-style').value = 'witness';
  get('story-style').send('change');
  assert.match(get('story-pages').innerHTML,/As recalled by/);
  get('story-next').send('click');
  assert.match(get('story-status').textContent,/realm has fallen/);
  assert.match(get('story-pages').innerHTML,/Later House falls to/);
  assert.match(get('story-pages').innerHTML,/Reign epitaph/);
  assert.equal(get('story-next').disabled,true);
  get('story-cast').send('click');
  assert.match(get('story-pages').innerHTML,/Cast of Characters/);
  assert.match(get('story-pages').innerHTML,/Court dissolved/);
  get('story-index').send('click');
  assert.match(get('story-pages').innerHTML,/Chronicle index/);
  get('story-export').send('click');
  assert.equal(downloads.length,1);
  const [{name,blob}] = downloads;
  assert.equal(name,'House_of_Amber_story.txt');
  assert.equal(blob.type,'text/plain;charset=utf-8');
  const exported = await blob.text();
  assert.match(exported,/^\*\*HOUSE OF AMBER\*\*\n/);
  assert.match(exported,/^\*\*Chapter 1 The Price of a Crown\*\*$/m);
  assert.match(exported,/^\*\*As recalled by [\p{L} ]+\*\*$/mu);
  assert.match(exported,/^\*\*Reign epitaph\*\*$/m);
  assert.match(exported,/took the last of Later House at [^.]+\./);
  assert.match(exported,/wouldn't|I'd|I’d|people's|people’s/);
  assert.ok(exported.endsWith('**End of chronicle**\n'));
  const audit = auditStory(exported);
  assert.deepEqual(audit.counts,{},JSON.stringify(audit.examples));
  get('story-chapter').value = '0';
  get('story-chapter').send('change');
  assert.equal(get('story-prev').disabled,true);
});

test('the direct-file reader displays every passage and downloads the complete Byzantine chronicle', async () => {
  const {get,currentWorld,downloads} = launch({...timed,settlement:'divided',years:'1000'});
  get('settings').send('submit');
  get('take-realm').value = '1';
  get('court').send('submit',get('choose-role'));
  get('play').send('click');
  get('step').send('click');

  const fixture = readFileSync(new URL('./fixtures/byzantine-review.json.gz',import.meta.url));
  const {archive,seed} = JSON.parse(gunzipSync(fixture));
  const world = currentWorld();
  world.allegiance = archive;
  world.options.seed = seed;
  get('story-style').value = 'novel';
  get('story-button').send('click');
  assert.equal(get('realm-story').open,true);

  const {story} = yaml.load(read('../attributes/story.yaml'));
  const replay = new RealmNovel(archive,seed,story);
  replay.update();
  const contents = get('story-pages');
  const decode = html => html.replace(/&(amp|lt|gt|quot|#39);/g,(_,key) =>
    ({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[key]);
  const sentinels = new Set([36758,232521]);
  for (const style of ['novel','chronicle','court','witness']) {
    get('story-style').value = style;
    get('story-chapter').value = '0';
    get('story-chapter').send('change');
    const pages = style === 'novel' ? replay.readingPages : replay.pages;
    for (const [index,page] of pages.entries()) {
      assert.ok(page.scenes.length);
      const html = contents.innerHTML;
      const articles = [...html.matchAll(/<article\b[^>]*data-event-id="(\d+)"[^>]*>([\s\S]*?)<\/article>/g)];
      assert.deepEqual(articles.map(m => Number(m[1])),page.scenes.map(scene => scene.entry.id),`${style} page ${index + 1}`);
      if (page.part === 1 && page.epigraph) {
        assert.ok(decode(html).includes(page.epigraph));
        assert.ok(decode(html).includes(page.attribution));
      }
      for (const [offset,scene] of page.scenes.entries()) {
        const article = articles[offset][2];
        const body = article.split(/<(?:aside|details)\b/)[0];
        const displayed = [...body.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => decode(m[1]));
        assert.deepEqual(displayed,readStoryScene(scene,style,story),`${style} event ${scene.entry.id}`);
        if (scene.interlude) assert.ok(decode(article).includes(scene.interlude.text),scene.interlude.heading);
        for (const line of scene.epitaph ?? []) assert.ok(decode(article).includes(line),line);
        if (style === 'novel') {
          for (const line of scene.postscript) assert.ok(decode(article).includes(line));
          assert.ok(displayed.length || scene.interlude || scene.epitaph || scene.bridge);
        } else if (style === 'chronicle') sentinels.delete(scene.entry.id);
      }
      if (index < pages.length - 1) {
        assert.match(html,/<button\b[^>]+data-story-continue/,`${style} page ${index + 1} has further passages`);
        const continuation = {dataset:{storyContinue:''},hasAttribute:name => name === 'data-story-continue'};
        contents.send('click',{closest:() => continuation});
      } else {
        assert.match(html,/End of chronicle/);
        assert.equal(get('story-next').disabled,true);
      }
    }
  }
  assert.equal(sentinels.size,0);
  get('story-style').value = 'novel';
  get('story-export').send('click');
  const expected = exportStoryText(replay);
  assert.equal(downloads.length,1);
  const [{name,blob}] = downloads;
  assert.equal(name,expected.filename);
  assert.equal(blob.size,Buffer.byteLength(expected.text));
  const actual = await blob.text();
  assert.equal(actual,expected.text);
  assert.match(actual,/Aug 1138 CE[\s\S]+Nov 1149 CE[\s\S]+May 1729 CE[\s\S]+\*\*End of chronicle\*\*\n$/);
  const condensed = replay.scenes.find(s => s.entry.details.eventId === 'truce-expired' && !s.reading.length && !s.bridge);
  get('story-index').send('click');
  const hit = {dataset:{storyJump:String(condensed.entry.id)},hasAttribute:() => false,closest:() => hit};
  contents.send('click',hit);
  assert.equal(get('story-style').value,'chronicle');
  assert.ok(get(`story-event-${condensed.entry.id}`).focused);
});

test('the BCE setup and chronicle roll over to CE without displaying year zero', () => {
  const {get,intervals} = launch({...timed,year:'1','calendar-era':'bce'});
  assert.equal(get('date').textContent,'Jan 1 BCE');
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  assert.match(get('chronicle-preview-entries').innerHTML,/1 BCE/);
  intervals[0]();
  assert.equal(get('date').textContent,'Jan 1');
  assert.match(get('chronicle-preview-entries').innerHTML,/Jan 1<\/time>/);
});

test('accelerated simulation yields between frames and discards the batch when paused', () => {
  const {get,intervals,frames,setClock} = launch(timed);
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  let clock = 0;
  setClock(() => clock += 8);
  intervals[0]();
  intervals[0]();
  assert.equal(frames.length,1);
  get('play').send('click');
  assert.equal(get('date').textContent,'Feb 1500');
  frames.shift()();
  assert.equal(frames.length,0);
  get('step').send('click');
  assert.equal(get('date').textContent,'Mar 1500');
  get('play').send('click');
  intervals[0]();
  for (let i = 0; i < 12 && frames.length; i++) frames.shift()();
  assert.equal(get('date').textContent,'Jan 1501');
  assert.match(get('progress-label').textContent,/Victory/);
});

test('the HTTP loader reads the YAML files and uses edited eras and presentation settings', async () => {
  const {get,ready,requested,timeouts} = launch(conquest,{edits:{
    'eras.yaml':text => text.replace('population: 16400','population: 400'),
    'presentation.yaml':withPresentation({spawn:{display:true,pause:true,seconds:2.5}}),
  }});
  await ready;
  assert.equal(get('found').disabled,false);
  assert.deepEqual(requested,[
    './assets/earth-provinces.json','./assets/earth-historical.json','./attributes/countries.yaml','./attributes/leaders.yaml',
    './attributes/provinces.yaml','./attributes/territories.yaml','./attributes/scenarios.yaml','./attributes/eras.yaml','./attributes/events.yaml',
    './attributes/presentation.yaml','./attributes/story.yaml',
  ]);
  get('settings').send('submit');
  assert.equal(get('presentation').hidden,false);
  assert.match(get('presentation-content').innerHTML,/Simulation paused/);
  const population = get('presentation-content').innerHTML.match(/Population<\/dt><dd>([^<]+)/)[1];
  assert.ok(Number(population.replace(/\D/g,'')) < 2200000);
  assert.equal(get('campaign-panel').open,false);
  const timer = [...timeouts.values()].at(-1);
  assert.equal(timer.delay,2500);
  timer.callback();
  assert.match(get('court').innerHTML,/Choose your role/);
});

test('the HTTP reader renders edited YAML narration and style copy', async () => {
  const {get,ready} = launch({...timed,settlement:'divided'},{edits:{
    'story.yaml':text => {
      const data = yaml.load(text);
      data.story.scenes['campaign-start'].variants[0][0] = 'Review version for {{realm}}.';
      data.story.styles.court.heading = 'Edited memoir by {{keeper}}.';
      return yaml.dump(data);
    },
  }});
  await ready;
  get('settings').send('submit');
  get('take-realm').value = '1';
  get('rename').value = 'House of Amber';
  get('court').send('submit',get('choose-role'));
  get('play').send('click');
  get('step').send('click');
  get('story-button').send('click');
  assert.match(get('story-pages').innerHTML,/Review version for House of Amber/);
  get('story-style').value = 'court';
  get('story-style').send('change');
  assert.match(get('story-pages').innerHTML,/Edited memoir by/);
  assert.match(get('story-pages').innerHTML,/Chronicle entry/);
});

test('display-only founding cards leave gameplay running and pause-only cards stay hidden', async () => {
  const showing = launch(timed,{edits:{
    'presentation.yaml':withPresentation({spawn:{display:true,pause:false}}),
  }});
  await showing.ready;
  showing.get('settings').send('submit');
  assert.equal(showing.get('presentation').hidden,false);
  assert.doesNotMatch(showing.get('presentation-content').innerHTML,/Simulation paused/);
  showing.get('court').send('submit',showing.get('choose-role'));
  showing.intervals[0]();
  assert.equal(showing.get('date').textContent,'Jan 1501');

  const pausing = launch(timed,{edits:{
    'presentation.yaml':withPresentation({spawn:{display:false,pause:true,seconds:1}}),
  }});
  await pausing.ready;
  pausing.get('settings').send('submit');
  assert.equal(pausing.get('presentation').hidden,true);
  assert.equal(pausing.get('campaign-panel').open,false);
  [...pausing.timeouts.values()].at(-1).callback();
  assert.equal(pausing.get('campaign-panel').open,false);
  [...pausing.timeouts.values()].at(-1).callback();
  assert.equal(pausing.get('campaign-panel').open,true);
});

test('a live battle adds moving armies, a clash, and ownership fade layers without opening a card', () => {
  const {get,intervals} = launch({...timed,settlement:'divided',year:'1000',years:'1000'});
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  const coast = get('coast').attributes.get('d');
  const territory = new Set(get('territories').children);
  assert.ok(coast.startsWith('M'));
  const encountered = () => get('battle-effects').children.length && get('territory-fades').children.length;
  for (let i = 0; i < 20 && !encountered(); i++) intervals[0]();
  assert.equal(get('presentation').hidden,true);
  const [effect] = get('battle-effects').children.at(-1).children;
  assert.equal(effect.children.filter(node => node.attributes.get('class') === 'battle-army').length,2);
  assert.ok(effect.children.some(node => node.attributes.get('class') === 'battle-clash'));
  const transitions = get('territory-fades').children.filter(node => node.styles.has('transfer-life'));
  assert.ok(transitions.length);
  for (const transition of transitions) {
    assert.equal(transition.children.length,1);
    assert.doesNotMatch(transition.children[0].attributes.get('fill'),/url\(/);
  }
  assert.equal(get('coast').attributes.get('d'),coast);
  assert.ok(get('territories').children.some(shape => territory.has(shape)));
  assert.equal(get('map-effects').attributes.get('viewBox'),get('map').attributes.get('viewBox'));
  effect.send('animationend');
  assert.ok(get('battle-effects').children.every(node => !node.children.includes(effect)));
});

test('an event-ID override pauses on the event month even at accelerated speed', async () => {
  const {get,ready,intervals,timeouts} = launch({...conquest,condition:'years',count:'12',years:'2'},{edits:{
    'events.yaml':() => yaml.dump({
      monthlyChance:0, random:[],
      historical:[{id:'buried-archive',title:'A buried archive',country:'byzantium',year:1000,month:2,
        effect:'technology',field:'economy',amount:1}],
    }),
    'presentation.yaml':withPresentation({}, {'buried-archive':{display:true,pause:true,seconds:1.5}}),
  }});
  await ready;
  get('settings').send('submit');
  get('court').send('submit',get('choose-role'));
  intervals[0]();
  assert.equal(get('date').textContent,'Feb 1000');
  assert.match(get('presentation-content').innerHTML,/A buried archive/);
  assert.equal(get('play').disabled,true);
  intervals[0]();
  assert.equal(get('date').textContent,'Feb 1000');
  const timer = [...timeouts.values()].at(-1);
  assert.equal(timer.delay,1500);
  timer.callback();
  assert.equal(get('presentation').hidden,true);
  assert.equal(get('play').disabled,false);
  intervals[0]();
  assert.equal(get('date').textContent,'Jan 1002');
});

test('the offline court can propose vassalage and show its income terms', () => {
  const {get,currentWorld} = launch({...timed,years:'1000'});
  get('settings').send('submit');
  get('take-realm').value = '1';
  get('court').send('submit',get('choose-role'));
  const world = currentWorld(), liege = world.countries.get(1), vassal = world.countries.get(2);
  liege.forces[0].size = 6000;
  vassal.forces[0].size = 1000;
  liege.tech.military = vassal.tech.military = 0;
  world.random = () => 0;
  selectRealm(get,2);
  assert.equal(get('vassal-field').hidden,false);
  assert.match(get('vassal-target').innerHTML,/Request tribute/);
  get('vassal-target').value = '2';
  const button = {id:'vassal-offer',closest:() => button};
  get('court').send('click',button);
  assert.equal(vassal.liegeId,liege.id);
  assert.match(get('court-notice').textContent,/accepted/);
  assert.match(get('court-profile').innerHTML,/20% tribute/);
});

test('isolated players can inspect and claim a frontier province by ID from the court', () => {
  const {get} = launch({...timed,years:'1000'});
  get('settings').send('submit');
  get('take-realm').value = '1';
  get('court').send('submit',get('choose-role'));
  const unclaimed = Number(get('free-provinces').textContent.replace(/\D/g,''));
  assert.ok(unclaimed > 100);
  selectRealm(get);
  const choice = get('claim-target').innerHTML.match(/<option value="(\d+)">([^<]+) · (P-[^<]+)<\/option>/);
  assert.ok(choice);
  get('claim-target').value = choice[1];
  get('court').send('change',get('claim-target'));
  assert.equal(get('claim-from-list').disabled,false);
  const button = {id:'claim-from-list',closest:() => button};
  get('court').send('click',button);
  assert.equal(Number(get('free-provinces').textContent.replace(/\D/g,'')),unclaimed-1);
  assert.match(get('court-profile').innerHTML,new RegExp(choice[3]));
});
