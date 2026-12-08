import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import yaml from '../assets/js-yaml.js';
import {cellAt, equalEarth, makeMap, nearestCell, outline, seededRandom, territorialLabel} from '../assets/geography.mjs';
import {eventSettings, validatePresentation} from '../assets/event-display.mjs';
import {readStoryScene, RealmNovel, storyEraAt, storySeason, validateStoryCatalog} from '../assets/story.mjs';
import {historicalScenario, Simulation, validateConfig, workforce, researchMonths,
  resourceCount, periodContains, normal, revoltChance} from '../assets/simulation.mjs';

const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const earth = JSON.parse(read('../assets/earth-provinces.json'));
earth.historical = JSON.parse(read('../assets/earth-historical.json'));
const config = validateConfig(Object.assign({},...['countries','leaders','provinces','territories','scenarios','eras','events'].map(file =>
  yaml.load(read(`../attributes/${file}.yaml`)))),new Set(earth.provinces.map(([id]) => id)),earth.historical);
const settings = {settlement:'divided',seed:'first-age', year:1000, count:12, condition:'years', years:1000, dominance:65};
const fresh = (map = 'earth', options = {}, rules = config) => {
  const selected = {...settings,...options};
  const scenario = selected.settlement === 'historical' && historicalScenario(rules,selected.year);
  return new Simulation(makeMap(map,selected.seed,earth,scenario?.year),rules,selected);
};
const start = sim => {
  sim.spawns.length = 0;
  sim.start();
  return sim;
};
const quietRules = {...config,monthlyChance:0,historical:[]};
const story = validateStoryCatalog(yaml.load(read('../attributes/story.yaml')).story);

function lineMap(xs, kind = 'generated') {
  const cells = xs.map((x,id) => {
    const links = [id-1,id+1].filter(other => other >= 0 && other < xs.length);
    return {id,key:`E-test-${id}`,x,y:315,area:1,near:links,links,sea:[],landmass:0,edges:[{neighbor:-1}]};
  });
  return {kind,cells,landArea:cells.length};
}

function borderCampaign(map = lineMap([0,8,48,90,130,138])) {
  const sim = start(new Simulation(map,quietRules,{...settings,count:3}));
  const [middle,west,east] = [...sim.countries.values()];
  middle.capitalCell = 1;
  west.capitalCell = 0;
  east.capitalCell = map.cells.at(-1).id;
  for (const cell of sim.cells) cell.owner = cell.id === 0 ? west.id : cell.id === east.capitalCell ? east.id : middle.id;
  for (const country of [middle,west,east]) country.forces = [];
  sim.refreshTerritory();
  for (const country of [middle,west,east]) sim.financeFounding(country);
  return {sim,middle,west,east};
}

function diplomacyCampaign() {
  const map = lineMap([0,8,16,24]);
  map.cells[0].links.push(2);
  map.cells[2].links.push(0);
  const sim = new Simulation(map,quietRules,{...settings,count:4});
  const [west,leader,east,remote] = map.cells.map(cell => sim.countries.get(cell.owner));
  const army = Math.min(...sim.ranking.map(country => country.army));
  for (const country of sim.ranking) {
    country.forces[0].size = army;
    country.leader.intelligence = country.stability = 50;
    country.tech.military = 0;
    country.posture = 'defend';
  }
  start(sim);
  return {sim,west,leader,east,remote};
}

test('Equal Earth matches the PROJ example and preserves symmetry', () => {
  const [x,y] = equalEarth(122,47);
  assert.equal(((x - 600) / 195).toFixed(2),'1.55');
  assert.equal(((315 - y) / 195).toFixed(2),'0.89');
  const [left,south] = equalEarth(-122,-47);
  assert.ok(Math.abs(x + left - 1200) < 1e-9);
  assert.ok(Math.abs(y + south - 630) < 1e-9);
});

test('Earth armies measure a short crossing across the antimeridian', () => {
  const map = lineMap([equalEarth(179,0)[0],equalEarth(-179,0)[0]],'earth');
  const rules = {...quietRules,countries:[],provinces:[]};
  const sim = new Simulation(map,rules,{...settings,count:2});
  assert.ok(Math.abs(sim.military.distance(...sim.cells)-222.39) < .01);
  assert.ok(sim.military.travelTimes[0].get(1) < 1);
});

test('every playable province is connected by land or sea and owned at 100 founders', () => {
  for (const kind of ['earth','generated']) {
    const sim = fresh(kind,{count:100});
    assert.equal(sim.ranking.length,100);
    assert.equal(sim.spawns.length,100);
    assert.equal(new Set(sim.ranking.map(c => c.capitalCell)).size,100);
    assert.equal(sim.ranking.reduce((s,c) => s + c.cells.length,0),sim.cells.length);
    const seen = new Set([0]), queue = [0];
    for (let i = 0; i < queue.length; i++) {
      for (const id of sim.cells[queue[i]].links) {
        if (!seen.has(id)) { seen.add(id); queue.push(id); }
      }
    }
    assert.equal(seen.size,sim.cells.length);
    assert.ok(sim.cells.every(c => c.owner > 0 && c.population > 0));
  }
});

test('Earth display geometry stays compact and shared borders still coincide', () => {
  const map = makeMap('earth','first-age',earth);
  assert.ok(map.displayCoast.length < map.coast.length/2);
  const unmatched = new Map();
  for (const cell of map.cells) {
    for (const [i,edge] of cell.display.entries()) {
      if (edge.neighbor < 0) continue;
      const reverse = `${edge.neighbor}/${cell.id}/${edge.to}/${edge.from}`;
      const other = unmatched.get(reverse);
      if (other) {
        assert.deepEqual(edge.points,[...other.edge.points].reverse());
        unmatched.delete(reverse);
      } else unmatched.set(`${cell.id}/${edge.neighbor}/${edge.from}/${edge.to}`,{cell,i,edge});
    }
  }
  for (const {cell,i,edge} of unmatched.values()) assert.equal(edge.middle,cell.chains[i].middle);
});

test('the same seed reproduces continents and founders, and another seed changes them', () => {
  const a = fresh('generated'), b = fresh('generated'), c = fresh('generated',{seed:'ember'});
  assert.equal(a.map.coast,b.map.coast);
  assert.notEqual(a.map.coast,c.map.coast);
  const roster = sim => sim.ranking.map(({id, name, capitalCell, leader}) => [id,name,capitalCell,leader]);
  assert.deepEqual(roster(a),roster(b));
  const chain = sim => {
    start(sim);
    for (let i = 0; i < 360; i++) {
      sim.spawns.length = 0;
      sim.tick();
    }
    return sim.cells.map(cell => [cell.owner,cell.population]);
  };
  assert.deepEqual(chain(a),chain(b));
});

test('territory geometry and label path update after a border moves', () => {
  const sim = fresh();
  const country = sim.ranking[0];
  const initial = outline(country.cells,id => sim.cells[id].owner === country.id);
  const fit = territorialLabel(country.cells,sim.cells,country.name.length);
  assert.ok(initial.startsWith('M') && initial.endsWith('Z'));
  assert.ok(fit.size > 4);
  for (const realm of sim.ranking) {
    const label = territorialLabel(realm.cells,sim.cells,realm.name.length);
    const points = label.path.match(/-?[\d.]+,-?[\d.]+/g).map(pair => pair.split(',').map(Number));
    assert.equal(points[0][1],points.at(-1)[1],'label endpoints must share a baseline');
    assert.ok(points[0][0] < points.at(-1)[0],'label reads from left to right');
  }
  const border = country.cells.filter(cell => cell.near.some(id => sim.cells[id].owner !== country.id));
  const edge = border.sort((a,b) => Math.abs(a.y-fit.center[1])-Math.abs(b.y-fit.center[1])).slice(0,12);
  for (const cell of edge) cell.owner = sim.cells[cell.near.find(id => sim.cells[id].owner !== country.id)].owner;
  sim.refreshTerritory();
  assert.notEqual(outline(country.cells,id => sim.cells[id].owner === country.id),initial);
  assert.notDeepEqual(territorialLabel(country.cells,sim.cells,country.name.length),fit);
});

test('the drawn coastline follows every playable coastal edge and clicks stay on land', () => {
  for (const kind of ['earth','generated']) {
    const sim = fresh(kind,{seed:'shore-check'});
    const addEdge = (edges,from,to) => {
      const direction = from < to ? 1 : -1;
      const key = direction === 1 ? `${from}/${to}` : `${to}/${from}`;
      const balance = (edges.get(key) ?? 0) + direction;
      if (balance) edges.set(key,balance);
      else edges.delete(key);
    };
    const drawnEdges = new Map();
    for (const [,ring] of sim.map.coast.matchAll(/M([^Z]+)Z/g)) {
      const vertices = ring.split('L');
      for (const [i,from] of vertices.entries()) {
        addEdge(drawnEdges,from,vertices[(i + 1) % vertices.length]);
      }
    }
    const cellEdges = new Map();
    for (const cell of sim.cells) {
      assert.ok(cell.owner > 0);
      if (cell.id % 13 === 0) assert.equal(cellAt(sim.cells,cell.x,cell.y),cell);
      for (const [index,{from,to,neighbor}] of cell.edges.entries()) {
        if (neighbor !== -1) continue;
        addEdge(cellEdges,from,to);
        const [ax,ay] = from.split(',').map(Number), [bx,by] = to.split(',').map(Number);
        const x = (ax + bx) / 2, y = (ay + by) / 2;
        const length = Math.hypot(bx - ax,by - ay);
        if (kind === 'earth' || cell.id % 17 || index % 3 || length < 1.5) continue;
        const dx = (ay - by) / length * .05, dy = (bx - ax) / length * .05;
        assert.equal(cellAt(sim.cells,x + dx,y + dy),cell);
        assert.equal(cellAt(sim.cells,x - dx,y - dy),undefined);
      }
    }
    assert.ok(cellEdges.size > 0);
    assert.equal(drawnEdges.size,cellEdges.size);
    for (const [edge,direction] of cellEdges) assert.equal(drawnEdges.get(edge),direction,edge);
  }
});

test('Earth uses dated country, province, and leader rows with procedural fallback', () => {
  const sim = fresh();
  const byzantium = sim.ranking.find(c => c.key === 'byzantium');
  assert.equal(byzantium.name,'Byzantine Empire');
  assert.equal(byzantium.capital,'Constantinople');
  assert.equal(byzantium.leader.name,'Basil II');
  assert.equal(byzantium.leader.deathYear,1025);
  const wessex = cellAt(sim.cells,...equalEarth(-1.32,51.06));
  assert.equal(wessex.name,'Wessex');
  assert.deepEqual(wessex.resources,['Wool','Clay']);
  sim.year = 1067;
  sim.dateProvince(wessex);
  assert.equal(wessex.name,'Hampshire');
  sim.year = 100;
  sim.dateProvince(wessex);
  assert.equal(wessex.name,wessex.randomName);
  assert.deepEqual(wessex.resources,wessex.randomResources);
  assert.ok(periodContains('1000-1005',1005));
  assert.ok(!periodContains('1000-1005',1006));
  const generated = fresh('generated');
  assert.ok(generated.ranking.every(country => !country.key && country.leader.name !== 'Basil II'));
  assert.equal(generated.cells.find(cell => cell.key === 'P-30jc8tep-3-36').name,'Stormwatch');
});

test('era YAML controls starting tech, population and normal workforce shares', () => {
  const medieval = fresh('generated'), modern = fresh('generated',{year:2000});
  const early = medieval.ranking[0], late = modern.ranking[0];
  assert.deepEqual(early.tech,{economy:2,military:2,farming:2});
  assert.equal(late.tech.economy,27);
  assert.equal(workforce(early).army,10);
  assert.equal(workforce(early).farmers,80);
  assert.deepEqual([workforce(early).craftsmen,workforce(early).businessmen],[5,5]);
  assert.equal(early.army,Math.floor(early.population/10));
  assert.equal(late.army,Math.round(late.population*.05));
  assert.ok(late.population > early.population * 10);
  early.tech.military += 10;
  early.tech.farming += 10;
  const shares = workforce(early);
  assert.equal(shares.army,10);
  assert.ok(shares.farmers < 80);
  assert.ok(Math.abs(Object.values(shares).reduce((a,b) => a+b) - 100) < 1e-9);
});

test('random traits and resource bounds match the configured distributions', () => {
  const random = seededRandom('statistics');
  const n = Array.from({length:10000},() => normal(random,60,17,0,100));
  const mean = n.reduce((sum,v) => sum+v,0) / n.length;
  assert.ok(mean > 59 && mean < 61);
  assert.ok(n.filter(v => v >= 43 && v <= 77).length > 6500);
  const counts = [0,0,0,0];
  for (let i = 0; i < 10000; i++) counts[resourceCount(config.resourceWeights,random()) - 1]++;
  assert.ok(counts[0] + counts[1] > 9300);
  assert.ok(counts[3] > 0 && counts[3] < 25);
  const sim = fresh('generated',{count:100});
  const warmongers = sim.ranking.map(c => c.leader.warmongering);
  assert.ok(Math.min(...warmongers) < 12 && Math.max(...warmongers) > 88);
});

test('intelligence speeds research and people orientation reduces development speed', () => {
  assert.equal(researchMonths(config.technology,{intelligence:100,people:0},0),24);
  assert.equal(researchMonths(config.technology,{intelligence:0,people:0},0),44);
  assert.ok(researchMonths(config.technology,{intelligence:100,people:100},0) > 24);
  const sim = fresh(), country = sim.ranking[0];
  country.focus = 'economy';
  country.treasury = 0;
  sim.research(country);
  assert.equal(country.research,null);
  country.treasury = country.population;
  sim.research(country);
  assert.ok(country.research.price > 0 && country.treasury < country.population);
  const oldLevel = country.tech.economy;
  for (let i = country.research.remaining; i > 0; i--) sim.research(country);
  assert.equal(country.tech.economy,oldLevel+1);
  assert.equal(sim.economyMight(country),country.population*(1+country.tech.economy/100));
});

test('technology scales might linearly, funds wartime troops and research, and raises farm capacity', () => {
  const poor = borderCampaign(), rich = borderCampaign();
  for (const [campaign,level] of [[poor,0],[rich,100]]) {
    const {sim,middle,west} = campaign;
    assert.ok(sim.declare(middle,west));
    middle.treasury = 0;
    middle.focus = 'military';
    middle.tech.economy = level;
    for (const [military,expected] of [[0,100],[1,101],[2,102],[100,200]]) {
      middle.tech.military = military;
      assert.equal(sim.militaryMight(middle,100),expected);
    }
    middle.tech.military = 2;
    for (const [economy,expected] of [[0,100],[1,101],[2,102],[100,200]]) {
      middle.tech.economy = economy;
      assert.equal(sim.economyMight(middle,100),expected);
    }
    middle.tech.economy = level;
    sim.updateEconomy(middle);
  }
  assert.ok(poor.middle.army < rich.middle.army);
  assert.ok(rich.middle.troopBudget >= rich.sim.armyCapacity(rich.middle));
  assert.ok(poor.middle.treasury >= 0);
  for (let month = 0; month < 15; month++) {
    for (const {sim,middle} of [poor,rich]) sim.updateEconomy(middle);
  }
  assert.equal(poor.middle.research,null);
  assert.equal(rich.middle.research?.field,'military');

  const {sim,middle} = poor;
  const cell = middle.cells[0];
  const capacity = sim.populationCapacity(middle);
  cell.population = cell.farmingBase * (1+middle.tech.farming/100);
  const atLimit = cell.population;
  sim.updateEconomy(middle);
  assert.equal(cell.population,atLimit);
  sim.advance(middle,'farming');
  assert.ok(sim.populationCapacity(middle) > capacity);
  sim.updateEconomy(middle);
  assert.ok(cell.population > atLimit);
});

test('peaceful succession deducts the previous ruler’s charm for scheduled and sudden deaths', () => {
  const sim = fresh('generated'), [a,b] = sim.ranking;
  a.leader.charm = b.leader.charm = 80;
  a.leader.intelligence = 100;
  b.leader.intelligence = 0;
  a.stability = 170;
  b.stability = 67;
  sim.succession(a,false);
  sim.succession(b,true);
  assert.equal(a.stability,90);
  assert.equal(b.stability,0);
  assert.equal(revoltChance(0),1/12);
  assert.equal(revoltChance(70),.025);
  assert.ok(revoltChance(20) > revoltChance(80));
  for (const stability of [100,125,200]) assert.equal(revoltChance(stability),0);
});

test('a defending ruler can die without a stability penalty while an attacking ruler loses their charm', () => {
  const {sim,middle,west} = borderCampaign();
  assert.ok(sim.declare(middle,west));
  middle.leader.charm = west.leader.charm = 80;
  west.stability = middle.stability = 150;
  sim.succession(west,false);
  sim.succession(west,true);
  sim.succession(middle,true);
  assert.equal(west.stability,150);
  assert.equal(middle.stability,70);
});

test('stability accumulates from people focus and prior happiness, capped at 200', () => {
  const {sim,middle:realm} = borderCampaign();
  for (const country of sim.ranking) country.posture = 'defend';
  sim.random = () => .99;
  Object.assign(realm.leader,{people:62,charm:74});
  Object.assign(realm,{stability:195,happiness:62});
  assert.ok(sim.tick());
  assert.equal(realm.stability,197);
  assert.equal(realm.happiness,64);
  assert.ok(sim.tick());
  assert.ok(Math.abs(realm.stability-(197+1+14/12)) < 1e-10);
  assert.equal(realm.happiness,66);
  assert.ok(sim.tick());
  assert.equal(realm.stability,200);
});

test('happiness subtracts war casualties as population percentage points and clamps once', () => {
  const {sim,middle:realm} = borderCampaign();
  realm.leader.charm = 74;
  realm.happiness = 99;
  sim.warCasualties.set(realm.id,300);
  sim.updateHappiness(realm,10000);
  assert.equal(realm.happiness,98);
  realm.happiness = 0;
  sim.updateHappiness(realm,10000);
  assert.equal(realm.happiness,0);
});

test('peacetime vassalage transfers exactly one fifth of gross income once per month', () => {
  const realm = tribute => {
    const {sim,middle:liege,west:vassal,east} = borderCampaign();
    for (const country of sim.ranking) {
      country.posture = 'defend';
      country.tech.military = 0;
      country.treasury = 0;
    }
    liege.forces[0].size = 4999;
    vassal.forces[0].size = 1000;
    assert.equal(sim.canOfferVassalage(liege,vassal),false);
    liege.forces[0].size = 5000;
    sim.random = () => 0;
    assert.equal(sim.canOfferVassalage(liege,vassal),true);
    const ownership = sim.cells.map(cell => cell.owner);
    const ruler = vassal.leader;
    if (tribute) assert.ok(sim.offerVassalage(liege,vassal));
    sim.random = () => .99;
    sim.economyFunding = country => country === vassal ? 2500 : 5000;
    sim.research = () => {};
    assert.ok(sim.tick());
    assert.deepEqual(sim.cells.map(cell => cell.owner),ownership);
    assert.equal(vassal.leader,ruler);
    return {sim,liege,vassal,east};
  };
  const paid = realm(true), unpaid = realm(false);
  assert.equal(paid.vassal.liegeId,paid.liege.id);
  assert.equal(paid.vassal.tributePaid,500);
  assert.equal(paid.liege.tributeReceived,500);
  assert.equal(paid.liege.treasury-unpaid.liege.treasury,500);
  assert.equal(unpaid.vassal.treasury-paid.vassal.treasury,500);
  assert.ok(paid.sim.declare(paid.liege,paid.vassal));
  assert.equal(paid.vassal.liegeId,null);
  assert.equal(paid.sim.canOfferVassalage(paid.liege,paid.vassal),false);

  const defeated = realm(true);
  for (const cell of defeated.liege.cells) cell.owner = defeated.east.id;
  defeated.sim.refreshTerritory();
  assert.equal(defeated.vassal.liegeId,null);
  assert.ok(defeated.sim.tick());
  assert.equal(defeated.liege.tributeReceived,0);
  assert.equal(defeated.vassal.tributePaid,0);
});

test('uncontained revolts declare independence at the six- and twelve-month deadlines', () => {
  for (const [roll,months] of [[0,6],[.999,12]]) {
    const {sim,middle:parent} = borderCampaign(lineMap([0,200,400,600,800,1000]));
    for (const country of sim.ranking) country.posture = 'defend';
    sim.random = () => roll;
    const owned = parent.cells.length, realmCount = sim.ranking.length;
    assert.ok(sim.revolt(parent));
    const revolt = sim.revolts.get(parent.id);
    assert.equal(revolt.deadline,months);
    const province = sim.cells[revolt.origin];
    parent.stability = parent.happiness = parent.leader.people = parent.leader.charm = 50;
    province.population = 100000;
    while (sim.elapsed < revolt.deadline-1) {
      assert.ok(sim.tick());
      assert.equal(sim.ranking.length,realmCount);
      assert.equal(province.owner,parent.id);
      assert.equal(sim.spawns.length,0);
    }
    assert.ok(sim.tick());
    assert.equal(sim.revolts.size,0);
    assert.equal(sim.spawns.length,1);
    const rebel = sim.countries.get(sim.spawns[0]);
    assert.equal(rebel.id,province.owner);
    assert.equal(parent.cells.length + rebel.cells.length,owned);
    assert.equal(rebel.army,sim.armyCapacity(rebel));
    assert.equal(sim.tick(),false);
    sim.spawns.shift();
    assert.ok(sim.tick());
  }
});

test('troops arriving before the deadline can contain a revolt or lose to it in battle', () => {
  for (const contained of [true,false]) {
    const {sim,middle:parent} = borderCampaign(lineMap([0,1,2,3,4,5]));
    for (const country of sim.ranking) country.posture = 'defend';
    sim.random = () => 0;
    assert.ok(sim.revolt(parent));
    const revolt = sim.revolts.get(parent.id);
    parent.stability = 50;
    sim.cells[revolt.origin].population = 25000;
    parent.forces = [{at:revolt.origin,size:3000,enemy:revolt.orderId}];
    sim.random = () => contained ? 0 : .999;
    assert.ok(sim.tick());
    assert.equal(sim.revolts.size,0);
    assert.ok(sim.elapsed < revolt.deadline);
    const engagement = sim.history.find(event => event.details?.eventId === 'revolt-battle');
    assert.equal(engagement.details.contained,contained);
    assert.ok(engagement.details.attackSize > 0 && engagement.details.defenseSize > 0);
    assert.equal(sim.cells[revolt.origin].owner === parent.id,contained);
    assert.equal(sim.spawns.length,contained ? 0 : 1);
    assert.ok(parent.forces.every(force => force.enemy !== revolt.orderId));
  }
});

test('rebel strength scales with current stability and the population of all revolt provinces', () => {
  const sim = fresh('generated');
  for (const [stability,expected] of [[200,0],[100,0],[99,10],[50,500],[0,1000]]) {
    const provinces = [{population:5000},{population:5000}];
    assert.equal(sim.military.revoltStrength(provinces,stability),expected);
  }
});

test('999 rebels disperse at the deadline and 1,000 can take ownership', () => {
  for (const army of [999,1000]) {
    const {sim,middle:parent} = borderCampaign();
    parent.stability = 50;
    sim.random = () => 0;
    assert.ok(sim.revolt(parent));
    const revolt = sim.revolts.get(parent.id);
    sim.cells[revolt.origin].population = army*20;
    parent.forces = [];
    sim.elapsed = revolt.deadline;
    sim.resolveRevolts();
    assert.equal(sim.revolts.size,0);
    assert.equal(sim.cells[revolt.origin].owner === parent.id,army === 999);
    assert.equal(sim.spawns.length,army === 999 ? 0 : 1);
  }
});

test('an understrength relief detachment waits for support until the revolt deadline', () => {
  const {sim,middle:parent} = borderCampaign();
  parent.stability = 50;
  sim.random = () => 0;
  assert.ok(sim.revolt(parent));
  const revolt = sim.revolts.get(parent.id);
  sim.cells[revolt.origin].population = 20000;
  parent.forces = [{at:revolt.origin,size:500,enemy:revolt.orderId}];
  sim.resolveRevolts();
  assert.ok(sim.revolts.has(parent.id));
  assert.ok(!sim.history.some(row => row.details?.eventId === 'revolt-battle'));
  parent.forces.push({at:revolt.origin,size:500,enemy:revolt.orderId});
  sim.resolveRevolts();
  assert.equal(sim.revolts.size,0);
  assert.equal(sim.cells[revolt.origin].owner,parent.id);
  assert.ok(sim.history.some(row => row.details?.eventId === 'revolt-battle' && row.details.attackSize === 1000));
});

test('a critical revolt redirects the local offensive force and cuts supply on independence', () => {
  const {sim,middle:parent,west,east} = borderCampaign(lineMap([0,200,400,600,800,1000]));
  for (const country of sim.ranking) country.posture = 'defend';
  for (const cell of sim.cells) cell.population = 1000;
  parent.forces = [{at:1,size:350,enemy:0}];
  sim.refreshTerritory();
  sim.takeControl(parent.id);
  assert.ok(sim.declare(parent,west));
  assert.ok(parent.forces.some(force => force.enemy === west.id));
  sim.random = () => 0;
  assert.ok(sim.revolt(parent));
  const revolt = sim.revolts.get(parent.id);
  assert.equal(revolt.origin,2);
  assert.equal(revolt.critical,true);
  assert.equal(sim.canDeclare(parent,east),false);
  assert.ok(parent.forces.every(force => force.enemy === revolt.orderId));
  assert.equal(sim.military.supply(parent).regions.length,1);
  sim.cells[revolt.origin].population = 100000;
  parent.stability = parent.happiness = parent.leader.people = parent.leader.charm = 50;
  while (sim.elapsed < revolt.deadline-1) assert.ok(sim.tick());
  assert.ok(sim.activeWar(parent.id));
  assert.equal(sim.military.supply(parent).regions.length,1);
  assert.ok(sim.tick());
  assert.equal(sim.military.supply(parent).regions.length,2);
  assert.equal(sim.cells[revolt.origin].owner === parent.id,false);
});

test('a friendly sea bypass keeps a revolt from overriding the front', () => {
  const map = lineMap([0,1,2,3,4,5]);
  for (const [a,b] of [[1,3],[3,1]]) {
    map.cells[a].links = [...map.cells[a].links,b];
    map.cells[a].sea.push(b);
  }
  const {sim,middle:parent,west} = borderCampaign(map);
  assert.ok(sim.declare(parent,west));
  sim.random = () => 0;
  assert.ok(sim.revolt(parent));
  assert.equal(sim.revolts.get(parent.id).critical,false);
  assert.ok(parent.forces.some(force => force.enemy === west.id));
});

test('Earth revolts choose unused historical founders and correct the realm name in YAML order', () => {
  const sim = start(fresh('earth',{count:1},{...quietRules,countries:[],leaders:[]}));
  const parent = sim.ranking[0];
  const origin = parent.cells.find(cell => cell.id !== parent.capitalCell && cell.edges.some(edge => edge.neighbor < 0));
  const remote = parent.cells.find(cell => cell !== origin && cell.landmass !== origin.landmass);
  const record = (id,name,seat = origin,period = '1001-1030') => ({
    id,name,period,lon:0,lat:0,foundingProvinces:[seat.key],
  });
  const ruler = (id,country,period = '0980-1040') => ({
    id,name:id,country,period,lifespan:60,charm:63,intelligence:59,warmongering:50,people:52,
  });
  sim.year = 1001;
  sim.elapsed = 12;
  sim.random = () => 0;
  sim.config.countries.push(record('early','Expired name',origin,'0900-1000'),record('used','Used Realm'),
    record('alias','Retired banner'),record('remote','Distant Realm',remote),
    record('first','Provisional Realm'),record('second','Preferred Realm'),record('third','Later Realm'));
  sim.config.leaders.push(ruler('Expired leader','first','0940-1000'),ruler('Used leader','first'),
    ruler('Distant leader','remote'),{...ruler('First eligible leader','first'),
      preferredCountryName:'Preferred Realm'},ruler('Second eligible leader','third'));
  sim.usedCountryIds.set('used',99);
  sim.usedCountryNames.set('used realm',99);
  sim.usedCountryNames.set('retired banner',99);
  sim.usedLeaders.add('Used leader');

  assert.ok(sim.revolt(parent));
  sim.elapsed = sim.revolts.get(parent.id).deadline;
  for (const id of sim.revolts.get(parent.id).provinces) sim.cells[id].population = 1000000;
  sim.resolveRevolts();
  const rebel = sim.countries.get(sim.spawns[0]);
  assert.equal(rebel.leader.name,'First eligible leader');
  assert.equal(rebel.name,'Preferred Realm');
  assert.equal(rebel.key,'second');
  assert.equal(rebel.capitalCell,origin.id);
  assert.equal(origin.owner,rebel.id);
  const founding = sim.history.filter(row => row.details?.countryId === rebel.id && ['rename','revolt'].includes(row.type));
  assert.deepEqual(founding.map(row => row.type),['rename','revolt']);
  assert.equal(founding[0].details.previousName,'Provisional Realm');
  assert.equal(sim.usedCountryIds.get('first'),rebel.id);
  assert.equal(sim.usedCountryIds.get('second'),rebel.id);
  assert.ok(sim.usedLeaders.has(rebel.leader.id));
  assert.deepEqual(sim.availableFoundings([origin]).map(({record}) => record.id),['third','used','alias']);
});

test('campaign founders use matching dated province IDs and keep active names unique', () => {
  const row = (id,name,index,period = '1000-1100') => ({id,name,period,lon:0,lat:0,foundingProvinces:[`E-test-${index}`]});
  const map = lineMap([0,100,200,300],'earth');
  const countries = [row('former','Expired Realm',3,'0900-0999'),row('unmapped','Unmapped Realm',10),
    row('west','Shared Banner',0),row('east','Shared Banner',1),row('reserve','Second Banner',1)];
  const sim = start(new Simulation(map,{...quietRules,countries,leaders:[],provinces:[]},{...settings,count:4}));
  const [west,east,other,expired] = sim.cells.map(cell => sim.countries.get(cell.owner));
  assert.ok([west,east].some(country => country.name === 'Shared Banner'));
  assert.equal(new Set(sim.ranking.map(country => country.name.toLowerCase())).size,4);
  assert.ok(!other.key && !expired.key);
  assert.equal(sim.takeControl(other.id,'shared banner'),false);

  const original = west.name === 'Shared Banner' ? west : east;
  const heldSeat = sim.cells[original.capitalCell];
  assert.ok(!sim.availableFoundings([heldSeat]).some(({record}) => record.name === 'Shared Banner'));
  heldSeat.owner = other.id;
  sim.refreshTerritory();
  assert.equal(original.alive,false);
  assert.equal(sim.availableFoundings([heldSeat]).find(({record}) => record.name === 'Shared Banner').reused,true);
});

test('Historical starts uses dated province holdings and the historical rulers for 1000 CE', () => {
  const historical = {settlement:'historical',count:1};
  const sim = fresh('earth',historical,quietRules);
  const get = key => sim.ranking.find(country => country.key === key);
  const song = get('song'), liao = get('liao'), byzantium = get('byzantium'), england = get('england');
  assert.ok(sim.ranking.length > 50);
  assert.equal(song.leader.name,'Emperor Zhenzong');
  assert.equal(byzantium.leader.name,'Basil II');
  assert.equal(england.capital,'Winchester');
  assert.equal(sim.byProvinceId.get('E-CN-8052').owner,song.id);
  assert.equal(sim.byProvinceId.get('E-CN-4458').owner,liao.id);
  assert.equal(sim.byProvinceId.get('E-TR-5854').owner,byzantium.id);
  assert.ok(song.cells.length > 10 && byzantium.cells.length > 10);
  assert.ok(sim.unclaimed > 0);
  const other = fresh('earth',{...historical,count:100,seed:'other'},quietRules);
  assert.deepEqual(other.cells.map(cell => cell.owner),sim.cells.map(cell => cell.owner));
});

test('1000 CE places the frontier towns and Silk Road states in separate playable territories', () => {
  const sim = fresh('earth',{settlement:'historical'},quietRules);
  const positions = [
    ['Beijing',116.4,39.9,'liao'], ['Datong',113.3,40.08,'liao'], ['Zhuozhou',115.97,39.48,'liao'],
    ['Baoding',115.48,38.87,'song'], ['Taiyuan',112.55,37.87,'song'], ['Lingzhou',106.35,38.1,'song'],
    ['Xiazhou',108.858,37.986,'western-xia'], ['Dunhuang',94.66,40.14,'guiyi-cao'],
    ['Zhangye',100.45,38.93,'q1000124'], ['Turpan',89.2,42.95,'q2662180'], ['Khotan',79.92,37.11,'khotan'],
    ['Kashgar',75.99,39.47,'q494354'], ['Tholing',79.8,31.48,'guge'], ['Tsongkha',101.77,36.62,'tsongkha'],
    ['Dali',100.16,25.69,'dali'], ['Sinuiju',124.41,40.10,'goryeo'], ['Rason',130.33,42.24,undefined],
    ['Shikoku',133.53,33.56,'heian'], ['Jeju',126.52,33.50,'q28057'], ['Hoa Lư',105.90,20.29,'early-le'],
    ['Vijaya',109.11,13.88,'champa'], ['Minusinsk',91.69,53.71,'q83142'],
  ];
  for (const [place,lon,lat,realm] of positions) {
    const cell = cellAt(sim.cells,...equalEarth(lon,lat));
    assert.ok(cell,place);
    assert.equal(sim.countries.get(cell.owner)?.key,realm,place);
  }
  assert.equal(sim.ranking.find(country => country.key === 'early-le').leader.name,'Lê Hoàn');
  assert.equal(sim.ranking.find(country => country.key === 'champa').capital,'Vijaya');
});

test('1000 BCE depicts regional Zhou states and the corrected Bronze and Iron Age centers', () => {
  const sim = fresh('earth',{settlement:'historical',year:1-1000},quietRules);
  const zhou = sim.ranking.find(country => country.key === 'q35216');
  assert.equal(zhou.name,'Western Zhou');
  assert.equal(zhou.capital,'Haojing');
  for (const key of ['q1055713','q837855','q736936','q912043']) {
    assert.equal(sim.ranking.find(country => country.key === key)?.liegeId,zhou.id,key);
  }
  const positions = [
    ['Haojing',108.75,34.2,'q35216'], ['Luoyi',112.45,34.62,'q35216'], ['Liulihe',116.1,39.59,'q1055713'],
    ['Qufu',116.99,35.59,'q736936'], ['Linzi',118.31,36.84,'q837855'], ['Tianma',111.54,35.63,'q912043'],
    ['Jinsha',104.01,30.68,'early-shu'], ['Tanis',31.88,30.97,'egypt-tanis'], ['Thebes',32.64,25.72,'egypt-thebes'],
    ['Kerma',30.41,19.6,'early-nubia'], ['Ashur',43.26,35.46,'q41137'], ['Nineveh',43.15,36.36,'q41137'],
    ['Susa',48.26,32.19,'q128904'], ['Ashkelon',34.55,31.66,'q7185566'],
    ['Byblos coastal plain',35.67,34.123,'iron-age-byblos'], ['Sidon',35.369,33.562,'iron-age-sidon'],
    ['Carchemish',38.013,36.829,'iron-age-carchemish'], ['Aleppo',37.16,36.20,'palistin'],
    ['Kurukshetra',76.83,29.97,'early-kuru'], ['San Lorenzo',-94.784,17.757,'san-lorenzo'],
  ];
  for (const [place,lon,lat,realm] of positions) {
    const cell = cellAt(sim.cells,...equalEarth(lon,lat));
    assert.ok(cell,place);
    assert.equal(sim.countries.get(cell.owner)?.key,realm,place);
  }
  assert.ok(!sim.ranking.some(country => ['New Kingdom of Egypt','Greek Dark Ages','Kingdom of Kush'].includes(country.name)));
});

test('reviewed subdivisions conserve land and share playable frontiers', () => {
  const base = makeMap('earth','geometry',earth);
  for (const {year,divisions} of config.historicalScenarios) {
    const refined = makeMap('earth','geometry',earth,year);
    assert.equal(refined.cells.length,base.cells.length+divisions.length);
    assert.ok(Math.abs(refined.landArea-base.landArea) < .05);
    for (const {id,parent} of divisions) {
      const cell = refined.cells.find(cell => cell.key === id);
      assert.ok(cell.area > 0 && cell.near.length > 0,id);
      assert.ok(cell.near.some(other => refined.cells[other].key === parent) ||
        cell.near.some(other => divisions.some(division => division.parent === parent && division.id === refined.cells[other].key)),id);
      assert.ok(cell.near.every(other => refined.cells[other].near.includes(cell.id)),id);
    }
  }
  assert.equal(fresh('earth',{settlement:'isolated'}).cells.length,base.cells.length);
  assert.equal(fresh('earth',{settlement:'historical',year:1001}).cells.length,base.cells.length);
});

test('historical Qin owns multiple provinces in 221 BCE and is absent a century later', () => {
  const options = {year:1-221,settlement:'historical'};
  const sim = fresh('earth',options,quietRules);
  const qin = sim.ranking.find(country => country.key === 'qin');
  assert.equal(qin.leader.name,'Qin Shi Huang');
  assert.equal(qin.capital,'Xianyang');
  assert.ok(qin.cells.length > 10);
  const han = fresh('earth',{...options,year:1-121},quietRules);
  assert.ok(!han.ranking.some(country => country.key === 'qin'));
  assert.ok(han.ranking.some(country => country.key === 'western-han'));
});

test('China historical starts assign documented centers across dynastic transitions', () => {
  const sites = {
    Erlitou:[112.69,34.70], Zhengzhou:[113.63,34.75], Anyang:[114.31,36.12],
    Luoyang:[112.45,34.62], Handan:[114.49,36.61], Xinzheng:[113.72,34.41],
    Linzi:[118.34,36.86], Ying:[112.17,30.42], Pingcheng:[113.30,40.08],
    Kaifeng:[114.31,34.80], XiAn:[108.94,34.27], Chengdu:[104.07,30.67],
    Nanjing:[118.80,32.06], Hangzhou:[120.15,30.27], Guangzhou:[113.26,23.13],
    Lingzhou:[106.35,38.10], Xingqing:[106.23,38.49], Yingtian:[115.66,34.43],
    Beijing:[116.41,39.90], Mukden:[123.43,41.80], Fuzhou:[119.30,26.08],
    Chongqing:[106.55,29.56], Dali:[100.16,25.69], Tainan:[120.22,23.00],
  };
  const openings = [
    [-1851,{Erlitou:undefined}], [-1850,{Erlitou:'xia'}], [-1600,{Zhengzhou:'shang'}],
    [-1250,{Anyang:'shang'}], [-1046,{Luoyang:'q35216'}],
    [-350,{Luoyang:'q35216',Handan:'q197430',Kaifeng:'q912052',Xinzheng:'q1574130',
      Beijing:'q1055713',XiAn:'q34756',Linzi:'q837855',Ying:'q504759'}],
    [-221,{Kaifeng:'qin'}], [-112,{Guangzhou:'q827040'}], [-111,{Guangzhou:'western-han'}],
    [8,{XiAn:'western-han'}], [9,{XiAn:'xin'}], [24,{XiAn:'gengshi-han'}],
    [25,{Luoyang:'eastern-han',XiAn:'red-eyebrows'}],
    [220,{Luoyang:'cao-wei'}], [221,{Chengdu:'shu-han',Nanjing:'sun-clan'}],
    [222,{Chengdu:'shu-han',Nanjing:'eastern-wu',Guangzhou:'eastern-wu'}],
    [265,{Luoyang:'western-jin',Nanjing:'eastern-wu'}], [280,{Nanjing:'western-jin'}],
    [313,{XiAn:'western-jin'}], [317,{Nanjing:'eastern-jin'}], [398,{Pingcheng:'northern-wei'}],
    [420,{Nanjing:'liu-song'}], [479,{Nanjing:'southern-qi'}],
    [494,{Luoyang:'northern-wei'}], [502,{Nanjing:'liang'}],
    [535,{XiAn:'q1143164',Handan:'q307069'}], [550,{Handan:'northern-qi'}],
    [557,{XiAn:'northern-zhou',Nanjing:'chen'}],
    [581,{XiAn:'sui',Nanjing:'chen'}], [589,{Nanjing:'sui'}], [618,{XiAn:'tang'}],
    [690,{Luoyang:'wu-zhou'}], [705,{XiAn:'tang'}], [756,{Beijing:'yan-rebellion'}],
    [907,{Kaifeng:'later-liang'}],
    [923,{Luoyang:'later-tang'}], [936,{XiAn:'later-jin'}],
    [947,{Kaifeng:'later-han',Nanjing:'q1326742'}], [951,{Kaifeng:'later-zhou'}],
    [960,{Kaifeng:'song',Nanjing:'q1326742',Hangzhou:'q1193822',Guangzhou:'q1198071'}],
    [965,{Chengdu:'song'}], [971,{Guangzhou:'song'}], [975,{Nanjing:'q1326742'}],
    [976,{Nanjing:'song'}], [978,{Hangzhou:'song'}],
    [1002,{Lingzhou:'western-xia'}], [1038,{Xingqing:'western-xia',Dali:'dali'}],
    [1127,{Kaifeng:'jin-jurchen',Yingtian:'song',Hangzhou:'song'}],
    [1226,{Xingqing:'western-xia'}], [1227,{Xingqing:'mongol'}],
    [1271,{Beijing:'yuan',Hangzhou:'song'}], [1276,{Hangzhou:'yuan',Guangzhou:'song'}],
    [1279,{Guangzhou:'yuan'}], [1368,{Beijing:'ming',Dali:'yuan-yunnan',Chongqing:'ming-xia'}],
    [1369,{Beijing:'ming',XiAn:'ming',Nanjing:'ming',Chongqing:'ming-xia'}],
    [1371,{Chongqing:'ming',Beijing:'ming',Dali:'yuan-yunnan'}], [1382,{Dali:'ming'}],
    [1636,{Mukden:'qing',Beijing:'ming'}],
    [1644,{Beijing:'qing',Nanjing:'q1198163',XiAn:'shun',Chengdu:'great-xi'}],
    [1645,{Nanjing:'qing',Fuzhou:'q1198163'}], [1662,{Tainan:'tungning'}],
    [1683,{Tainan:'qing'}], [1912,{Beijing:'q13426199'}],
  ];
  for (const [date,positions] of openings) {
    const sim = fresh('earth',{year:date < 0 ? date+1 : date,settlement:'historical'},quietRules);
    for (const [site,realm] of Object.entries(positions)) {
      const cell = cellAt(sim.cells,...equalEarth(...sites[site]));
      assert.ok(cell,`${date} ${site} is on the map`);
      assert.equal(sim.countries.get(cell.owner)?.key,realm,`${date} ${site}`);
    }
  }
  const southernSong = year => fresh('earth',{year,settlement:'historical'},quietRules)
    .ranking.find(country => country.key === 'song').capital;
  assert.equal(southernSong(1127),'Yingtian');
  assert.equal(southernSong(1138),"Lin'an");
});

test('European historical starts follow documented capitals and territorial handovers', () => {
  const places = {
    Rome:'E-IT-6018', Ravenna:'E-IT-5993', Pavia:'E-IT-7037', Athens:'E-GR-3401',
    Constantinople:'E-TR-5854', Nicaea:'E-TR-5967', Paris:'E-FR-7083',
    Aachen:'E-DE-4642', Frankfurt:'E-DE-8038', Cordoba:'E-ES-1195', Seville:'E-ES-6036',
    Granada:'E-ES-6035', GranadanVega:'E-Historical-Granada',
    London:'E-GB-6749', Edinburgh:'E-GB-5859', Dublin:'E-IE-5828',
    Florence:'E-IT-1156', Venice:'E-IT-3413', Berlin:'E-DE-7844', Vienna:'E-AT-8060',
    Budapest:'E-HU-1113', Prague:'E-CZ-8124', Warsaw:'E-PL-6870', Kyiv:'E-UA-8126', Moscow:'E-RU-1333',
  };
  const openings = [
    [-509,{Rome:'q17167'}], [-431,{Athens:'athens-classical'}],
    [-31,{Rome:'q17167',Athens:'q17167'}], [-27,{Rome:'rome'}],
    [395,{Rome:'western-rome',Constantinople:'byzantium'}], [410,{Rome:'western-rome'}],
    [476,{Rome:'odoacer',Ravenna:'odoacer'}], [493,{Ravenna:'ostrogoths'}],
    [554,{Rome:'byzantium',Ravenna:'byzantium'}], [572,{Pavia:'lombards'}],
    [711,{Cordoba:'umayyad'}], [751,{Ravenna:'lombards'}],
    [756,{Ravenna:'q170174',Cordoba:'cordoba-emirate'}], [774,{Pavia:'franks'}],
    [800,{Aachen:'carolingian',Paris:'carolingian'}],
    [843,{Aachen:'middle-francia',Ravenna:'middle-francia',Paris:'q46370',Frankfurt:'q153080'}],
    [855,{Aachen:'lotharingia',Ravenna:'italy-carolingian'}], [927,{London:'england'}],
    [987,{Paris:'france'}], [1031,{Cordoba:'cordoba-taifa'}],
    [1204,{Constantinople:'q178897',Nicaea:'q181254'}], [1260,{Constantinople:'q178897'}],
    [1261,{Constantinople:'byzantium'}], [1236,{Cordoba:'q217196'}],
    [1248,{Seville:'q217196'}], [1491,{GranadanVega:'q238445'}], [1492,{Granada:'q217196'}],
    [1707,{Edinburgh:'q161885',London:'q161885',Dublin:'q215530'}],
    [1801,{London:'q174193',Dublin:'q174193'}], [1804,{Paris:'first-french-empire'}],
    [1834,{Athens:'q209065'}], [1865,{Florence:'italy-kingdom'}],
    [1866,{Venice:'italy-kingdom'}], [1867,{Berlin:'q150981',Vienna:'q28513',Budapest:'q28513'}],
    [1870,{Rome:'italy-kingdom',Paris:'q70802'}], [1871,{Berlin:'german-empire',Paris:'q70802'}],
    [1918,{Berlin:'q41304',Vienna:'clio-republicofaustria',Warsaw:'q207272',Prague:'q33946'}],
    [1922,{Dublin:'q31747'}], [1923,{Constantinople:'q43'}], [1944,{Paris:'french-provisional'}],
    [1945,{Paris:'french-provisional',Berlin:'allied-berlin',Vienna:'clio-secondrepublicofaustria',
      Budapest:'q28',Prague:'q33946',Warsaw:'q36'}], [1946,{Paris:'clio-frenchfourthrepublic'}],
    [1990,{Berlin:'clio-federatedrepublicofgermany'}], [1991,{Kyiv:'clio-ukraine',Moscow:'clio-russianfederation'}],
  ];
  for (const [date,positions] of openings) {
    const sim = fresh('earth',{year:date < 0 ? date+1 : date,settlement:'historical'},quietRules);
    for (const [place,realm] of Object.entries(positions)) {
      const cell = sim.byProvinceId.get(places[place]);
      assert.equal(sim.countries.get(cell.owner)?.key,realm,`${date} ${place}`);
    }
  }
});

test('American historical starts distinguish Indigenous centers, colonies and successor states', () => {
  const places = {
    LaVenta:'E-MX-5264', Teotihuacan:'E-MX-6898', Tikal:'E-GT-5261', Palenque:'E-MX-415',
    Tiwanaku:'E-BO-4408', Wari:'E-PE-8028', Chaco:'E-US-5258', Cahokia:'E-US-8121', Yucatan:'E-MX-7453',
    Vinland:'E-1021-Vinland', Tenochtitlan:'E-MX-6908', Tlaxcala:'E-MX-6907', ChanChan:'E-PE-5517',
    Cusco:'E-PE-8027', Vilcabamba:'E-Historical-Vilcabamba', Lima:'E-PE-5514',
    Quebec:'E-Historical-Quebec', NewYorkColony:'E-Historical-Hudson-Colony',
    NewYorkTerritory:'E-US-18', BritishNewYork:'E-Historical-New-York-Occupation',
    Montreal:'E-CA-1736', Ottawa:'E-CA-5246', Victoria:'E-CA-16', Virginia:'E-US-534',
    NewOrleans:'E-US-45', Texas:'E-US-1240', Florida:'E-US-55', California:'E-US-1777',
    Alaska:'E-US-26', PortAuPrince:'E-HT-1511', CapHaitien:'E-HT-6122', SantoDomingo:'E-DO-6129',
    Havana:'E-CU-6240', Panama:'E-PA-2458', Bogota:'E-CO-6637', Quito:'E-EC-6624',
    Caracas:'E-VE-6297', Sucre:'E-BO-5283', Rio:'E-BR-2173', Brasilia:'E-BR-8056',
  };
  const openings = [
    [-850,{LaVenta:'olmec-la-venta'}], [200,{Teotihuacan:'teotihuacan',Tikal:'tikal'}],
    [700,{Palenque:'palenque',Tikal:'tikal',Tiwanaku:'tia',Wari:'q923516'}],
    [1021,{Vinland:'norse-vinland',Yucatan:'chichen-itza',Chaco:'clio-puebloanschacoregionalsystem'}],
    [1050,{Cahokia:'cahokia'}], [1250,{Yucatan:'mayapan',ChanChan:'chimor'}],
    [1428,{Tenochtitlan:'aztec',Tlaxcala:'tlaxcala'}], [1438,{Cusco:'inca'}],
    [1470,{ChanChan:'inca'}], [1521,{Tenochtitlan:'q80702',Tlaxcala:'tlaxcala'}],
    [1533,{Cusco:'spanish-peru'}], [1535,{Lima:'spanish-peru'}],
    [1542,{Lima:'spanish-peru',Cusco:'spanish-peru',Vilcabamba:'vilcabamba'}],
    [1572,{Cusco:'spanish-peru'}], [1607,{Virginia:'virginia'}], [1608,{Quebec:'q170604'}],
    [1624,{NewYorkColony:'q382593',NewYorkTerritory:'clio-haudenosaunee',Quebec:'q170604'}],
    [1629,{Quebec:'quebec-english'}], [1632,{Quebec:'q170604'}],
    [1664,{NewYorkColony:'clio-englishcolonialempire'}], [1673,{NewYorkColony:'q382593'}],
    [1696,{Tikal:'q18387824'}], [1697,{Tikal:'q80702'}],
    [1761,{NewOrleans:'q658054'}], [1763,{Montreal:'q8680',NewOrleans:'spanish-louisiana'}],
    [1776,{BritishNewYork:'q8680',NewYorkTerritory:'q30'}], [1783,{NewYorkTerritory:'q30'}],
    [1803,{NewOrleans:'q30'}], [1804,{PortAuPrince:'haiti',SantoDomingo:'french-santo-domingo'}],
    [1811,{PortAuPrince:'q790',CapHaitien:'haiti-north'}], [1819,{Bogota:'gran-colombia'}],
    [1821,{Lima:'q419',Cusco:'spanish-peru',Tenochtitlan:'mexico-first',Florida:'q30'}],
    [1822,{Rio:'brazil-empire',SantoDomingo:'q790'}], [1825,{Sucre:'q750'}],
    [1830,{Caracas:'q717',Quito:'q736'}], [1831,{Bogota:'q630882'}],
    [1836,{Texas:'q170588'}], [1844,{SantoDomingo:'q786'}], [1846,{Texas:'q30'}],
    [1848,{California:'q30'}], [1862,{NewOrleans:'q30'}],
    [1867,{Ottawa:'q16',Victoria:'q8680',Alaska:'q30',Tenochtitlan:'q96'}],
    [1871,{Victoria:'q16'}], [1889,{Rio:'brazil-republic'}], [1902,{Havana:'q241'}],
    [1903,{Panama:'q804'}], [1960,{Brasilia:'brazil-republic'}],
  ];
  for (const [date,positions] of openings) {
    const sim = fresh('earth',{year:date < 0 ? date+1 : date,settlement:'historical'},quietRules);
    for (const [place,realm] of Object.entries(positions)) {
      const cell = sim.byProvinceId.get(places[place]);
      assert.equal(sim.countries.get(cell.owner)?.key,realm,`${date} ${place}`);
    }
  }
});

test('the Morea remains distinct after Constantinople falls and changes hands in 1460', () => {
  const options = {settlement:'historical'};
  const aftermath = fresh('earth',{...options,year:1453},quietRules);
  const owner = (sim,key) => sim.countries.get(sim.byProvinceId.get(key).owner);
  assert.equal(owner(aftermath,'E-TR-5854').key,'ottoman');
  assert.equal(owner(aftermath,'E-GR-3409').key,'morea');
  assert.ok(!aftermath.ranking.some(country => country.key === 'byzantium'));
  assert.equal(owner(fresh('earth',{...options,year:1460},quietRules),'E-GR-3409').key,'ottoman');
});

test('only revolts can add a realm after setup, regardless of the legacy neutral founding setting', () => {
  for (const [map,settlement] of [['earth','isolated'],['earth','divided'],['earth','historical'],
    ['generated','isolated'],['generated','divided']]) {
    const sim = fresh(map,{settlement,count:1},{...quietRules,neutralFoundingChance:1});
    const initial = sim.countries.size, provinces = sim.unclaimed;
    assert.ok(initial);
    start(sim);
    assert.equal(sim.countries.size,initial);
    if (settlement === 'isolated') sim.takeControl(sim.ranking[0].id);
    for (let i = 0; i < 12; i++) {
      for (const country of sim.ranking) country.stability = 200;
      assert.ok(sim.tick());
      assert.equal(sim.countries.size,initial);
      assert.deepEqual(sim.spawns,[]);
    }
    if (settlement === 'isolated') assert.equal(sim.unclaimed,provinces);
  }
});

test('historical territory data rejects unknown provinces and overlapping dates', () => {
  const territories = [{id:'test',name:'Test',period:'-0010-0001',provinces:['E-test-0']}];
  const keys = new Set(['E-test-0']);
  const rules = {...quietRules,historicalScenarios:[],historicalTerritories:territories};
  assert.doesNotThrow(() => validateConfig(rules,keys));
  assert.throws(() => validateConfig(rules,new Set()),/Unknown historical province/);
  const overlap = {...territories[0],id:'second',period:'0001-0002'};
  assert.throws(() => validateConfig({...rules,historicalTerritories:[...territories,overlap]},keys),/Overlapping historical claims/);
});

test('a revolt reuses a fallen historical name on its founding province', () => {
  const map = lineMap([0,100,200,300],'earth');
  const record = {id:'banner',name:'Old Banner',period:'1000-1100',lon:0,lat:0,foundingProvinces:[map.cells[0].key]};
  const sim = start(new Simulation(map,{...quietRules,countries:[record],leaders:[],provinces:[]},{...settings,count:2}));
  const fallen = sim.countries.get(map.cells[0].owner);
  const parent = sim.ranking.find(country => country !== fallen);
  assert.equal(fallen.name,record.name);
  for (const cell of map.cells) cell.owner = parent.id;
  sim.refreshTerritory();
  sim.random = () => 0;
  assert.ok(sim.revolt(parent));
  sim.elapsed = sim.revolts.get(parent.id).deadline;
  sim.cells[sim.revolts.get(parent.id).origin].population = 1000000;
  sim.resolveRevolts();
  const restored = sim.countries.get(sim.spawns[0]);
  assert.equal(restored.name,record.name);
  assert.equal(restored.capitalCell,0);
  assert.ok(restored.id !== fallen.id);
  assert.equal(sim.usedCountryNames.get(record.name.toLowerCase()),restored.id);
});

test('ordinary instability can trigger revolt and the cooldown suppresses repeat rolls', () => {
  const sim = start(fresh('generated',{count:1},quietRules));
  const [parent] = sim.ranking;
  parent.stability = 70;
  parent.leader.people = parent.happiness = 50;
  sim.random = () => .024;
  assert.equal(sim.monthlyRevoltRisk(parent),.025);
  assert.ok(sim.tick());
  const revolt = sim.revolts.get(parent.id);
  assert.ok(revolt);
  assert.equal(sim.spawns.length,0);
  assert.equal(sim.monthlyRevoltRisk(parent),0);
  parent.stability = 0;
  assert.equal(sim.monthlyRevoltRisk(parent),0);
  sim.clearRevolt(parent,revolt);
  assert.equal(sim.monthlyRevoltRisk(parent),1/12);
});

test('historical founding provinces exist and revised American periods have dated boundaries', () => {
  const provinceIds = new Set(earth.provinces.map(([id]) => id));
  for (const record of config.countries) {
    assert.ok(record.foundingProvinces.every(id => provinceIds.has(id)),record.id);
  }
  const copan = config.countries.find(row => row.id === 'copan');
  assert.equal(copan.period,'0426-0822');
  assert.ok(config.leaders.some(row => row.country === copan.id && row.founder && periodContains(row.period,426)));
  assert.equal(config.countries.find(row => row.id === 'q923516').foundingProvinces[0],'E-PE-8028');
  assert.equal(config.countries.find(row => row.id === 'q170604').foundingProvinces[0],'E-CA-1736');
  assert.ok(periodContains(config.countries.find(row => row.id === 'clio-haudenosaunee').period,2000));
});

test('an Earth campaign can found Qin in 221 BCE using its dated leader and province', () => {
  const record = config.countries.find(row => row.id === 'qin');
  const sim = fresh('earth',{year:1-221,count:1},{...quietRules,countries:[record]});
  const [qin] = sim.ranking;
  assert.equal(qin.name,'Qin Dynasty');
  assert.equal(qin.leader.name,'Qin Shi Huang');
  assert.equal(qin.leader.born,1-259);
  assert.equal(sim.cells[qin.capitalCell].key,record.foundingProvinces[0]);
  assert.equal(periodContains('-0001-0001',0),true);
  assert.equal(periodContains('-0001-0001',1),true);
});

test('event targeting supports multiple countries, multiple leaders and local dated events', () => {
  const sim = fresh('earth',{},quietRules);
  const leaders = sim.ranking.map(country => country.leader);
  const charms = leaders.map(leader => leader.charm);
  assert.ok(sim.applyEvent({title:'Scandal',scope:'severalLeaders',count:3,effect:'charm',amount:-1}));
  assert.equal(leaders.filter((leader,i) => leader.charm !== charms[i]).length,3);
  const totals = sim.ranking.map(country => [country,country.population]);
  assert.ok(sim.applyEvent({title:'Epidemic',scope:'severalCountries',count:4,effect:'epidemic',factor:.92}));
  assert.equal(totals.filter(([country,before]) => country.population < before).length,4);
  const historical = {id:'test',title:'Local scholars',country:'byzantium',year:1000,month:1,effect:'technology',field:'economy',amount:3};
  const rules = {...quietRules,historical:[historical]};
  const real = start(fresh('earth',{},rules));
  assert.equal(real.ranking.find(country => country.key === 'byzantium').tech.economy,5);
  const generated = start(fresh('generated',{},rules));
  assert.ok(generated.ranking.every(c => c.tech.economy === 2));
});

test('combat changes ownership and intelligence improves outcomes under equal conditions', () => {
  const {sim,west:a,middle:b,east} = borderCampaign();
  assert.equal(sim.declare(a,east),false);
  assert.equal(sim.declare(a,b),true);
  assert.equal(sim.declare(a,b),false);
  const prior = a.leader.intelligence;
  a.leader.intelligence = 0;
  const low = sim.combatPower(a);
  a.leader.intelligence = 100;
  assert.ok(sim.combatPower(a) > low);
  a.leader.intelligence = prior;
  const before = a.cells.length;
  sim.random = () => .085;
  for (const country of sim.ranking) country.posture = 'defend';
  for (let i = 0; i < 100 && !sim.history.some(row => row.type === 'battle'); i++) {
    sim.spawns.length = 0;
    sim.tick();
  }
  assert.ok(a.cells.length > before);
  const battle = sim.history.find(row => row.type === 'battle');
  const {origin,destination,winner,loser} = battle.details;
  assert.ok(sim.cells[origin].links.includes(destination));
  assert.equal(winner,a.id);
  assert.equal(loser,b.id);
  assert.equal(sim.cells[destination].owner,a.id);
  sim.random = () => 0;
  assert.ok(sim.negotiate(a));
  assert.equal(sim.activeWar(a.id),undefined);
  assert.equal(sim.canDeclare(a,b),false);
});

test('a second offensive front requires enough troops after setting aside border garrisons', () => {
  const {sim,middle,west,east} = borderCampaign();
  const {military} = sim;
  const total = middle.army;
  assert.ok(sim.declare(middle,west));
  assert.equal(middle.army,total);
  const [war] = sim.activeWars(middle.id);
  const guard = military.plan(middle,[war]).get(east.id);
  assert.equal(guard.post,4);
  assert.ok(guard.size > 0);
  const deployment = military.deployment(middle);
  assert.equal(deployment.reduce((sum,unit) => sum+unit.size,0),middle.army);
  assert.ok(deployment.some(unit => unit.role === 'Attack' && unit.objective === war.defenderPost));
  assert.ok(deployment.some(unit => unit.role === 'Garrison' && unit.post === guard.post && unit.reliefMonths > 6));
  assert.ok(military.deployment(west).some(unit => unit.role === 'Defend' && unit.post === war.defenderPost));
  assert.ok(military.routes(middle,guard.post).get(war.attackerPost).distance > 6);
  const forces = middle.forces;
  middle.forces = [{at:middle.capitalCell,size:Math.floor(total*.45),enemy:0}];
  assert.equal(sim.canDeclare(middle,east),false);
  middle.forces = forces;
  assert.ok(sim.declare(middle,east));
  assert.equal(sim.activeWars(middle.id).length,2);
  assert.equal(middle.army,total);
  for (const opponent of [west,east]) assert.ok(middle.forces.some(force => force.enemy === opponent.id));
  assert.equal(military.plan(west,sim.activeWars(west.id)).get(middle.id).size,west.army);
  sim.random = () => 0;
  assert.ok(sim.negotiate(middle,east.id));
  assert.deepEqual(sim.activeWars(middle.id),[war]);
  assert.equal(middle.army,total);
});

test('AI diplomacy limits fronts and can free troops to suppress a revolt', () => {
  const {sim,middle,west,east} = borderCampaign(lineMap([0,1,2,3,4,5]));
  middle.capitalCell = 2;
  middle.leader.warmongering = 20;
  assert.ok(sim.canOpenAiFront(middle));
  assert.ok(sim.declare(middle,west));
  assert.equal(sim.canOpenAiFront(middle),false);
  middle.leader.warmongering = 90;
  assert.ok(sim.canOpenAiFront(middle));
  assert.ok(sim.declare(middle,east));
  const war = sim.activeWars(middle.id)[0];
  west.leader.warmongering = 80;
  middle.leader.charm = 20;
  const lowCharm = sim.peaceChance(middle,war);
  middle.leader.charm = 90;
  assert.ok(sim.peaceChance(middle,war) > lowCharm);
  const waryOpponent = sim.peaceChance(middle,war);
  west.leader.warmongering = 10;
  assert.ok(sim.peaceChance(middle,war) > waryOpponent);

  sim.random = () => 0;
  assert.ok(sim.revolt(middle));
  const revolt = sim.revolts.get(middle.id);
  assert.equal(revolt.critical,false);
  assert.equal(sim.canOpenAiFront(middle),false);
  assert.ok(sim.tick());
  assert.equal(sim.activeWars(middle.id).length,1);
  assert.equal(sim.canDeclare(middle,west),false);
  assert.ok(sim.history.some(row => row.type === 'truce' && row.text.includes('negotiated peace')));
  assert.ok(sim.history.some(row => row.details?.eventId === 'revolt-battle' && row.details.contained) ||
    middle.forces.some(force => force.enemy === revolt.orderId));
});

test('a territorial cut preserves formations briefly and only sheds excess troops', () => {
  const {sim,middle,west,east} = borderCampaign();
  for (const cell of sim.cells) cell.population = 1000;
  const western = {at:1,size:110,enemy:west.id};
  const retreating = {at:3,to:4,remaining:.25,size:60,enemy:east.id};
  const stationed = {at:4,size:80,enemy:east.id};
  middle.forces = [western,retreating,stationed];
  sim.refreshTerritory();
  sim.cells[3].owner = east.id;
  sim.refreshTerritory();
  assert.deepEqual(middle.forces,[western,retreating,stationed]);
  assert.equal(middle.army,250);
  assert.equal(sim.armyCapacity(middle,4),100);

  sim.elapsed++;
  sim.refreshPopulation(middle,.11);
  const troopsInPocket = () => middle.forces.filter(force => (force.to ?? force.at) === 4).reduce((sum,force) => sum+force.size,0);
  assert.equal(troopsInPocket(),126);
  assert.ok(middle.forces.includes(stationed));
  assert.equal(stationed.enemy,east.id);
  sim.refreshTerritory();
  assert.equal(troopsInPocket(),126);
  sim.elapsed += 2;
  sim.refreshPopulation(middle,.11);
  assert.equal(troopsInPocket(),100);
  assert.ok(middle.forces.includes(retreating));
  assert.equal(sim.history.filter(row => row.details?.eventId === 'supply-loss').length,2);
});

test('friendly sea links can keep an army supplied at the exact 10 percent limit', () => {
  const map = lineMap([0,8,48,90,130,138]);
  for (const [origin,destination] of [[2,4],[4,2]]) {
    const cell = map.cells[origin];
    cell.links = [...cell.links,destination];
    cell.sea.push(destination);
  }
  const {sim,middle,east} = borderCampaign(map);
  for (const cell of sim.cells) cell.population = 1000;
  const army = {at:4,size:300,enemy:0};
  middle.forces = [army];
  sim.refreshTerritory();
  sim.cells[3].owner = east.id;
  sim.refreshTerritory();
  assert.equal(sim.armyCapacity(middle,4),300);
  assert.equal(middle.forces[0],army);
  assert.equal(middle.army,300);
});

test('border garrisons favor provinces whose loss would cut the supply network', () => {
  const run = bypass => {
    const map = lineMap([0,8,16,24,32,40,48,56]);
    for (const [a,b] of [[3,7],...(bypass ? [[2,4]] : [])]) {
      map.cells[a].links.push(b);
      map.cells[b].links.push(a);
    }
    const {sim,middle,west,east} = borderCampaign(map);
    assert.ok(sim.declare(middle,west));
    return sim.military.plan(middle,sim.activeWars(middle.id)).get(east.id);
  };
  const exposed = run(false), bypass = run(true);
  assert.equal(exposed.post,3);
  assert.equal(bypass.post,6);
  assert.ok(exposed.size > bypass.size);
});

test('supply exposure depends on where troops are stationed, even when the map is identical', () => {
  const {sim,middle} = borderCampaign();
  for (const cell of middle.cells) cell.population = 10000;
  const military = sim.military;
  middle.forces = [{at:4,size:2500,enemy:0}];
  sim.refreshTerritory();
  const region = military.supply(middle).byCell.get(3);
  assert.equal(military.supplyExposure(region,3,military.localArmies(middle).get(region)),1500);
  middle.forces = [{at:2,size:2000,enemy:0},{at:4,size:500,enemy:0}];
  assert.equal(military.supplyExposure(region,3,military.localArmies(middle).get(region)),0);
});

test('a critical revolt leaves an active defensive force in place while relief assembles', () => {
  const {sim,middle,west} = borderCampaign();
  assert.ok(sim.declare(west,middle));
  middle.stability = 50;
  sim.random = () => 0;
  assert.ok(sim.revolt(middle));
  const revolt = sim.revolts.get(middle.id);
  assert.equal(revolt.critical,true);
  const orders = sim.military.plan(middle,sim.activeWars(middle.id));
  assert.ok(orders.get(west.id).size >= orders.get(west.id).minimum);
  assert.ok(orders.get(revolt.orderId).size > 0);
});

test('the border alliance has a strict formation threshold and lasts until its target loses first place', () => {
  const {sim,west,leader,east,remote} = diplomacyCampaign();
  leader.tech.military = 100;
  assert.equal(sim.militaryMight(leader),2*sim.militaryMight(east));
  sim.updateBorderAlliance();
  assert.equal(sim.borderAlliance,null);
  assert.ok(sim.declare(west,east));

  leader.tech.military = 101;
  sim.updateBorderAlliance();
  assert.equal(sim.borderAlliance.target,leader.id);
  assert.deepEqual(sim.borderAlliance.members,new Set([west.id,east.id]));
  assert.ok(!sim.borderAlliance.members.has(remote.id));
  assert.equal(sim.activeWar(west.id),undefined);
  sim.elapsed += 13;
  assert.equal(sim.canDeclare(west,east),false);

  leader.tech.military = 50;
  sim.updateBorderAlliance();
  assert.equal(sim.borderAlliance.target,leader.id);
  east.tech.military = 70;
  sim.updateBorderAlliance();
  assert.equal(sim.borderAlliance,null);
  assert.ok(sim.canDeclare(west,east));
  assert.ok(sim.history.some(row => row.text.includes('dissolves')));
});

test('eligible AI allies answer an attack by the target, and a player can choose whether to join', () => {
  for (const player of [false,true]) {
    const {sim,west,leader,east,remote} = diplomacyCampaign();
    leader.tech.military = 200;
    sim.updateBorderAlliance();
    assert.ok(sim.declare(leader,west));
    if (player) sim.takeControl(east.id);
    assert.ok(sim.tick());
    assert.equal(sim.activeWar(remote.id),undefined);
    assert.equal(sim.activeWars(east.id).some(war => war.defender === leader.id),!player);
    if (player) assert.ok(sim.canDeclare(east,leader));
  }
});

test('distant relief takes several months, and one battle only debits soldiers at its front', () => {
  const {sim,middle,west,east} = borderCampaign();
  const {military} = sim;
  assert.ok(sim.declare(middle,west));
  const westWar = sim.activeWar(west.id);
  const guard = military.plan(middle,[westWar]).get(east.id);
  const march = () => {
    sim.elapsed++;
    for (const country of sim.ranking) military.march(country,military.deploy(country));
  };
  march();
  assert.equal(military.ready(middle,east.id,guard.post).length,0);
  assert.ok(middle.forces.some(force => force.enemy === east.id && force.to === 2));
  sim.battle(westWar);
  assert.equal(westWar.contactAt,undefined);
  const guardArrival = Math.ceil(military.routes(middle,guard.post).get(westWar.attackerPost).distance);
  while (sim.elapsed < guardArrival) march();
  assert.ok(military.ready(middle,east.id,guard.post).length);

  assert.ok(sim.declare(east,middle));
  const eastWar = sim.activeWar(east.id);
  const guarded = military.ready(middle,east.id,eastWar.defenderPost).reduce((sum,force) => sum+force.size,0);
  assert.equal(guarded,guard.size);
  march();
  assert.equal(military.ready(middle,east.id,eastWar.defenderPost).reduce((sum,force) => sum+force.size,0),guarded);
  const total = middle.army;
  const eastern = middle.forces.filter(force => force.enemy === east.id).reduce((sum,force) => sum+force.size,0);
  sim.random = () => .999;
  sim.battle(westWar);
  assert.equal(westWar.battles,0);
  while (sim.elapsed < westWar.contactAt) march();
  sim.battle(westWar);
  const details = sim.history.find(row => row.type === 'battle').details;
  assert.equal(details.winner,west.id);
  assert.ok(details.attackSize < total);
  assert.equal(middle.army,total-Math.round(details.attackSize*.10));
  assert.equal(sim.warCasualties.get(middle.id),total-middle.army);
  assert.equal(details.loserCasualties,sim.warCasualties.get(middle.id));
  assert.equal(details.winnerCasualties,sim.warCasualties.get(west.id));
  assert.equal(middle.forces.filter(force => force.enemy === east.id).reduce((sum,force) => sum+force.size,0),eastern);
});

test('role selection renames only the selected country and supports spectators', () => {
  const sim = fresh();
  const [a,b] = sim.ranking, original = b.name;
  sim.takeControl(a.id,'  House of Amber  ');
  assert.equal(sim.playerId,a.id);
  assert.equal(a.name,'House of Amber');
  assert.equal(b.name,original);
  sim.takeControl(0,'Ignored');
  assert.equal(sim.playerId,null);
  assert.equal(a.name,'House of Amber');
});

test('story catalog validation points to missing copy and misspelled placeholders', () => {
  const invalid = structuredClone(story);
  invalid.scenes['war-ended'].decisions.negotiated = '{{proposerRuler}} offered peace.';
  assert.throws(() => validateStoryCatalog(invalid),/scenes\.war-ended\.decisions\.negotiated.*Unknown placeholder.*proposerRuler/);
  delete invalid.scenes['war-ended'].decisions.negotiated;
  assert.throws(() => validateStoryCatalog(invalid),/scenes\.war-ended\.decisions\.negotiated.*nonempty string/);
  const omission = structuredClone(story);
  omission.scenes['war-declared'].variants[2] = omission.scenes['war-declared'].variants[2].map(
    paragraph => paragraph.replace('{{reflection}}',''));
  assert.throws(() => validateStoryCatalog(omission),/scenes\.war-declared\.variants\[3\].*Missing .*reflection/);
  const duplicate = structuredClone(story);
  duplicate.scenes.battle.aftermath.win.fill(duplicate.scenes.battle.aftermath.win[0]);
  assert.throws(() => validateStoryCatalog(duplicate),/scenes\.battle\.aftermath\.win.*distinct alternatives/);
});

test('Allegiance separates chapters by wars and narrates every variant of an oath-breaking declaration', () => {
  const sim = fresh('generated',{year:1500,count:3},quietRules);
  const [realm,rival,neighbor] = sim.ranking;
  sim.takeControl(realm.id);
  start(sim);
  const book = new RealmNovel(sim.allegiance,sim.options.seed,story);
  for (const outgoing of [true,false]) {
    for (let i = 0; i < 4; i++) {
      const opponent = i % 2 ? neighbor : rival;
      sim.log('war','War is declared and an oath is broken.',{
        eventId:'war-declared',realmIds:[opponent.id,realm.id],attacker:outgoing ? realm.id : opponent.id,
        warId:i + (outgoing ? 1 : 5),brokenOath:true,
      });
    }
  }
  book.update();
  const declarations = book.scenes.filter(scene => scene.entry.type === 'war');
  assert.equal(new Set(declarations.map(scene => scene.paragraphs[0])).size,8);
  assert.ok(declarations.every(scene => scene.paragraphs.join(' ').includes('An oath of allegiance between the two realms broke with it.')));
  assert.ok(declarations.some(scene => scene.paragraphs.join(' ').includes('I want the person who breaks it standing beside me')));
  assert.ok(declarations.some(scene => scene.paragraphs.join(' ').includes('asked for the witness')));
  assert.ok(declarations.every(scene => scene.interlude?.text.includes('The oath is broken')));
  assert.equal(new Set(declarations.map(scene => scene.interlude.text.split('. ').slice(1).join('. '))).size,8);
  assert.ok(declarations.every(scene => book.pages[scene.pageIndex].title.includes(scene.entry.details.realmIds[0] === rival.id ? rival.name : neighbor.name)));
  assert.equal(new Set(declarations.map(scene => book.pages[scene.pageIndex].title)).size,8);
  assert.ok(book.pages.every(page => page.epigraph && page.attribution));
  assert.ok(new Set(book.pages.map(page => page.attribution)).size > 4);
  const cast = book.people.filter(person => !['ruler','family'].includes(person.role));
  assert.equal(new Set(cast.map(person => person.name.split(' ')[0])).size,cast.length);
  assert.equal(storySeason(0,51),'winter');
  assert.equal(storySeason(0,-51),'summer');
  assert.equal(storySeason(0,5),'tropical');
  assert.equal(storySeason(0,undefined),'unknown');
});

test('Allegiance rotates repeated scenes, embedded passages, and alternate voices after their pools wrap', () => {
  const build = (type, text, details, succession = false) => {
    const events = Array.from({length:10},(_,index) => ({
      entry:{id:index + 1, year:1500, month:4, type, text, details:{realmIds:[1,2],...details}},
      realm:'Northreach', other:'Southreach', capital:'Highgate', place:'Alder Bridge',
      ruler:'Ruler of Northreach', otherRuler:'Ruler of Southreach', reign:succession ? index + 2 : 1,
    }));
    const novel = new RealmNovel({id:1,events},'repeated-events',story);
    novel.update();
    assert.deepEqual(novel.scenes.map(scene => scene.entry),events.map(event => event.entry));
    for (const style of ['novel','court','witness']) {
      const passages = novel.scenes.map(scene => readStoryScene(scene,style,story).join('\n'));
      assert.equal(new Set(passages).size,10,`${type} ${details.effect ?? details.eventId ?? ''} in ${style}`);
      if (style === 'novel') continue;
      const reflections = story.styles.subjects[novel.scenes[0].subject][style];
      const used = passages.map(passage => reflections.findIndex(reflection => passage.endsWith(reflection)));
      assert.deepEqual(used,events.map((_,index) => index % reflections.length));
    }
    return novel;
  };
  const scenes = [
    ['war','The front shifts.',{eventId:'front-moved',originName:'River Road'},/shifted to River Road and Alder Bridge/],
    ['war','The war ends after the fall.',{eventId:'war-ended-fall',countryId:2},/Southreach fell elsewhere/],
    ['truce','The truce expires.',{eventId:'truce-expired'},/expired/],
    ['realm','Southreach falls.',{eventId:'realm-fallen',countryId:2},/fall of Southreach|Southreach fell/],
    ['court','The ruler dies and the heir succeeds.',{eventId:'succession',previousLeader:'The former ruler',sudden:true},/The former ruler/],
  ];
  for (const [type,text,details,fact] of scenes) {
    const book = build(type,text,details,details.eventId === 'succession');
    const openings = book.scenes.map(scene => scene.paragraphs[0]);
    assert.ok(openings.every(opening => fact.test(opening)),details.eventId);
    assert.equal(new Set(openings.slice(0,3)).size,3,details.eventId);
    assert.ok(openings.slice(1).every((opening,index) => opening !== openings[index]),details.eventId);
    if (details.eventId === 'succession') {
      const titles = book.pages.slice(1).map(page => page.title);
      assert.equal(new Set(titles.slice(0,3)).size,3);
      const bridges = book.scenes.slice(1).map(scene => scene.bridge);
      assert.equal(new Set(bridges.slice(0,3)).size,3);
      assert.ok(book.scenes.every(scene => scene.epitaph));
    }
  }

  const events = story.scenes['world-event'].effects;
  for (const [effect,variants] of Object.entries(events)) {
    const book = build('event','The same event occurs.',{effect,eventTitle:'News from the District',field:'irrigation',amount:-1});
    const openings = book.scenes.map(scene => scene.paragraphs[0]);
    assert.equal(new Set(openings).size,variants.length,effect);
    assert.ok(openings.slice(1).every((opening,index) => opening !== openings[index]),effect);
  }

  const assertPool = (book, pool) => {
    for (const [index,scene] of book.scenes.entries()) {
      const expected = pool[index % pool.length].replace(/\{\{(\S+?)\}\}/g,(_,path) =>
        path.split('.').reduce((value,key) => value[key],{...scene,ruler:'Ruler of Northreach'}));
      assert.ok(scene.paragraphs.join(' ').includes(expected),`${scene.entry.text} on occurrence ${index + 1}`);
    }
  };
  for (const [winner,outcome] of [[1,'win'],[2,'loss']]) {
    const book = build('battle','A battle at Alder Bridge.',{winner,attacker:1,winnerCasualties:1000,loserCasualties:1700});
    assert.ok(book.scenes.every(scene => scene.spotlight));
    const aftermath = story.scenes.battle.aftermath[outcome];
    assertPool({scenes:book.scenes.slice(0,aftermath.length)},aftermath);
    assert.ok(book.scenes.slice(aftermath.length).every(scene => !scene.paragraphs.join(' ').includes('The man’s sister stood')));
    assert.ok(book.scenes.every(scene => scene.paragraphs.join(' ').includes('dead or wounded')));
  }
  const tribute = build('court','Southreach swears allegiance.',{eventId:'vassalage',countryId:2});
  assertPool(tribute,story.scenes.diplomacy.pressure.tribute);
  assertPool(tribute,story.scenes.diplomacy.fallout.tribute);
  const rising = build('revolt','The rebels drive the army back.',{eventId:'revolt-battle',countryId:1,contained:false});
  assertPool(rising,story.scenes.revolt.fallout.rebelVictory);
  const research = build('research','Irrigation advances.',{field:'irrigation'});
  assert.ok(research.scenes.every(scene => scene.paragraphs.join(' ').includes('irrigation')));
  assert.equal(new Set(research.scenes.slice(0,4).map(scene => scene.paragraphs[0])).size,4);

  const refusals = build('court','Southreach refuses peace.',{eventId:'peace-rejected',countryId:1});
  assert.ok(refusals.scenes.slice(1).every(scene => scene.paragraphs.length === 1 && scene.paragraphs[0].includes('turned down the peace')));
  const unrest = build('revolt','A revolt begins at Alder Bridge.',{eventId:'revolt-started',countryId:1});
  assert.ok(unrest.scenes.slice(1).every(scene => scene.paragraphs.length === 1 && scene.paragraphs[0].includes('An uprising had begun.')));
  const wars = build('war','Northreach declares war on Southreach.',{eventId:'war-declared',attacker:1,brokenOath:true});
  assert.ok(wars.scenes.every(scene => scene.paragraphs.join(' ').includes('An oath of allegiance between the two realms broke with it.')));
  assert.equal(new Set(wars.scenes.map(scene => scene.interlude.text)).size,wars.scenes.length);
  const warTitles = wars.pages.slice(1).map(page => page.title);
  assert.ok(warTitles.slice(1).every((title,index) => title !== warTitles[index]));
  const treaty = build('truce','The courts accept a truce.',{eventId:'war-ended',reason:'negotiated',proposer:1,months:13,
    territoryTaken:['Alder Bridge'],sides:[{id:1,name:'Northreach',ruler:'Ruler of Northreach',balance:1,losses:12},
      {id:2,name:'Southreach',ruler:'Ruler of Southreach',balance:-1,losses:18}]});
  assert.ok(treaty.scenes.every(scene => scene.paragraphs.join(' ').includes('13 months')));
  assert.equal(new Set(treaty.scenes.map(scene => scene.truce.reasons)).size,2);
  assert.equal(new Set(treaty.pages.map(page => page.title)).size,treaty.pages.length);
});

test('the Allegiance novel keeps its original sources, rulers, and ending beyond the world chronicle limit', () => {
  const sim = fresh('generated',{year:1499,count:3},quietRules);
  const [realm,rival,bystander] = [...sim.countries.values()];
  sim.takeControl(realm.id,'House of Amber');
  start(sim);
  const founder = realm.leader.name;
  const {allegiance} = sim;
  const novel = new RealmNovel(allegiance,sim.options.seed,story);
  novel.update();
  const opening = novel.pages[0].scenes[1];
  assert.equal(opening.entry.details.eventId,'campaign-start');
  assert.equal(opening.backdrop,'Medieval world');
  assert.equal(opening.paragraphs.length,3);
  assert.ok(opening.paragraphs[2].includes(storyEraAt(1499,story).travel));
  assert.match(opening.paragraphs.join(' '),/House of Amber/);
  assert.equal(storyEraAt(0,story).name,'Ancient world');

  sim.year = 1500;
  const place = sim.cells[rival.capitalCell];
  const details = {realmIds:[rival.id,realm.id],attacker:rival.id,winner:realm.id,destination:place.id,
    winnerCasualties:0};
  const text = `${realm.name} defeats ${rival.name} at ${place.name} and holds the province.`;
  for (let index = 0; index < 1220; index++) sim.log('battle',text,details);
  sim.log('settle','A different realm claims a province.',{countryId:bystander.id});
  sim.eventTargets = () => [realm];
  sim.applyEvent({id:'heir',title:'Sudden death',effect:'death'});
  const successor = realm.leader.name;
  const successorId = sim.lastEventId - 1;
  const priorCapital = sim.cells[realm.capitalCell];
  for (const cell of realm.cells) cell.owner = rival.id;
  sim.refreshTerritory();
  const fallId = sim.lastEventId;
  sim.applyEvent({id:'guilds',title:'Guild charter',effect:'treasury',amount:.35});

  assert.equal(sim.playerId,null);
  assert.equal(sim.history.length,1200);
  assert.equal(allegiance.ended,true);
  novel.update();
  assert.strictEqual(novel.pages[0].scenes[1],opening);
  const scenes = novel.pages.flatMap(page => page.scenes);
  assert.deepEqual(scenes.map(scene => scene.entry.id),allegiance.events.map(({entry}) => entry.id));
  assert.equal(scenes.length,1225);
  const battles = scenes.filter(({entry}) => entry.type === 'battle');
  assert.equal(battles.length,1220);
  assert.ok(new Set(battles.slice(0,12).map(scene => scene.paragraphs.join('\n'))).size >= 6);
  assert.ok(battles.every(scene => !/\b(?:report \d+|\d+ turns like it)\b/.test(scene.paragraphs.join(' '))));
  assert.ok(battles.every(scene => scene.entry.text === text && scene.backdrop === 'Early modern world'));
  assert.equal(battles.filter(scene => scene.spotlight).length,1);
  assert.ok(battles.slice(1).every(scene => scene.paragraphs.length === 1));
  assert.ok(battles.every(scene => scene.paragraphs.join(' ').includes('without a wound')));
  const accession = novel.pages.find(page => page.ruler === successor);
  assert.equal(accession.scenes[0].entry.id,successorId);
  assert.ok(accession.scenes[0].paragraphs[0].includes(founder));
  assert.ok(accession.scenes[0].epitaph[0].includes(founder));
  assert.ok(accession.scenes[0].epitaph[1].includes(storyEraAt(1500,story).gathering));
  assert.ok(accession.scenes[1].paragraphs[0].includes(founder));
  const ending = scenes.at(-1);
  assert.equal(ending.entry.id,fallId);
  assert.equal(ending.entry.details.eventId,'realm-fallen');
  assert.ok(ending.paragraphs.join(' ').includes(priorCapital.name));
  assert.ok(ending.paragraphs.join(' ').includes(rival.name));
});

test('the 1000 CE Song novel accounts for each opponent and each change of ownership through the fall', () => {
  const sim = fresh('earth',{settlement:'historical'});
  const song = [...sim.countries.values()].find(country => country.key === 'song');
  const japan = [...sim.countries.values()].find(country => country.name === 'Heian Japan');
  sim.takeControl(song.id);
  start(sim);
  const opposingRealms = new Set();
  const japanLosses = new Set();
  for (let step = 0; step < 480 && song.alive; step++) {
    const owners = sim.cells.map(cell => cell.owner);
    const startIndex = sim.allegiance.events.length;
    sim.spawns.length = 0;
    sim.tick();
    const recent = sim.allegiance.events.slice(startIndex);
    const events = recent.map(({entry}) => entry);
    for (const war of sim.activeWars(song.id)) opposingRealms.add(sim.rival(war,song.id));
    const moves = events.flatMap(entry => entry.details.territoryChanges ?? []);
    for (const cell of sim.cells) {
      const prior = owners[cell.id];
      if (prior === cell.owner || prior !== song.id && cell.owner !== song.id) continue;
      const recorded = moves.filter(move => move.provinceId === cell.id);
      assert.ok(recorded.length,`Missing transfer for ${cell.name} in ${sim.year}`);
      assert.equal(recorded[0].from,prior);
      assert.equal(recorded.at(-1).to,cell.owner);
      if (prior === song.id && cell.owner === japan.id) japanLosses.add(cell.name);
    }
  }
  assert.equal(sim.allegiance.ended,true);
  assert.ok(opposingRealms.size >= 5);
  assert.ok(japanLosses.has('Fujian') && japanLosses.has('Zhejiang'));

  const novel = new RealmNovel(sim.allegiance,sim.options.seed,story);
  novel.update();
  const declarations = novel.scenes.filter(({entry}) => entry.details.eventId === 'war-declared');
  assert.deepEqual(new Set(declarations.map(({entry}) => entry.details.realmIds.find(id => id !== song.id))),opposingRealms);
  assert.ok(declarations.some(scene => !sim.history.includes(scene.entry)));
  for (const province of japanLosses) {
    const scene = novel.scenes.find(({entry}) => entry.details.territoryChanges?.some(move =>
      move.from === song.id && move.to === japan.id && move.name === province));
    assert.ok(scene?.searchText.includes('heian japan') && scene.searchText.includes('territory lost'));
    for (const style of ['novel','court','witness']) {
      const prose = readStoryScene(scene,style,story).join(' ');
      assert.ok(prose.includes(province) && prose.includes('Heian Japan'),`Missing capture in ${style} style`);
    }
  }
  assert.equal(novel.scenes.length,sim.allegiance.events.length);
  for (const scene of novel.scenes) {
    const styles = ['novel','court','witness'].map(style => readStoryScene(scene,style,story).join(' '));
    assert.equal(new Set(styles).size,3);
    assert.ok(styles.every(prose => !/\bundefined\b|\bNaN\b/.test(prose)),scene.entry.text);
  }
});

test('Allegiance connects political plots across battles, scandals, revolts and renewed wars', () => {
  const sim = fresh('generated',{year:1500,count:3},quietRules);
  const [realm, rival] = sim.ranking;
  const border = sim.cells[realm.capitalCell];
  sim.takeControl(realm.id);
  start(sim);
  const novel = new RealmNovel(sim.allegiance,sim.options.seed,story);
  novel.update();
  const opening = novel.scenes[0];
  const log = (type,text,details) => {
    sim.log(type,text,details);
    novel.update();
    return novel.scenes.at(-1);
  };
  const realmIds = [rival.id,realm.id];
  const declaration = (warId, attacker = rival.id) => log('war','A declaration reaches the other court.',{
    eventId:'war-declared',realmIds,attacker,warId,provinceId:border.id,
  });
  const battle = (won, lost = false) => log('battle','The battle ends.',{
    realmIds,attacker:rival.id,winner:won ? realm.id : rival.id,destination:border.id,warId:1,
    winnerCasualties:4,loserCasualties:24,territoryChanges:lost ? [{name:border.name,from:realm.id,to:rival.id}] : [],
  });
  const prose = scene => scene.paragraphs.join(' ');
  const war = declaration(1);
  assert.match(war.paragraphs[0],/border inspector/);
  assert.ok(war.bridge.includes(rival.name));
  assert.equal(war.marshal,opening.marshal);
  assert.equal(new Set([war.keeper,war.envoy,war.marshal,war.chancellor,war.rival,war.foreignEnvoy]).size,6);

  const defeat = battle(false,true);
  assert.match(prose(defeat),/right to appoint field officers/);
  assert.ok(prose(defeat).includes(border.name));
  const secondBattle = battle(true);
  assert.match(prose(secondBattle),/secured a supply guarantee/);
  assert.equal(secondBattle.chancellor,opening.chancellor);
  const thirdBattle = battle(false);
  assert.ok(prose(thirdBattle).includes(`dismissed ${war.marshal}`));
  assert.equal(thirdBattle.mood,'suspicious');
  const nextBattle = battle(true);
  assert.notEqual(nextBattle.marshal,war.marshal);
  assert.ok(prose(thirdBattle).includes(nextBattle.marshal));
  assert.equal(nextBattle.foreignEnvoy,war.foreignEnvoy);

  sim.eventTargets = () => [realm];
  sim.applyEvent(config.random.find(event => event.effect === 'charm'));
  novel.update();
  const scandal = novel.scenes.at(-1);
  assert.ok(prose(scandal).includes(war.rival));
  const revolt = log('revolt','The province rises against the court.',{
    eventId:'revolt-started',countryId:realm.id,provinceId:border.id,
  });
  assert.ok(prose(revolt).includes(`family driven out of ${border.name}`));
  assert.ok(prose(revolt).includes(`make ${war.rival} dangerous`));

  const peace = log('truce','The two courts accepted peace.',{
    eventId:'war-ended',realmIds,warId:1,reason:'negotiated',proposer:realm.id,months:13,battles:4,
    territoryTaken:[border.name],sides:[rival,realm].map(country => ({
      id:country.id,name:country.name,ruler:country.leader.name,otherWars:0,revolt:false,losses:28,released:100,balance:0,
    })),
  });
  assert.ok(prose(peace).includes(`contracts through ${opening.chancellor}`));
  sim.year += 3;
  const expiry = log('truce','The truce expires.',{eventId:'truce-expired',realmIds});
  assert.match(expiry.bridge,/3 years later/);
  assert.ok(prose(expiry).includes(`${war.foreignEnvoy} asked whether the two delegations would still be heard`));
  const renewal = declaration(2,realm.id);
  assert.match(renewal.paragraphs[0],/Traders from/);
  assert.match(prose(renewal),/when the truce ran out/);
  assert.equal(renewal.foreignEnvoy,war.foreignEnvoy);
  assert.equal(renewal.marshal,nextBattle.marshal);
  assert.equal(novel.people.find(person => person.name === war.marshal && person.role === 'marshal').status,'Dismissed');
  assert.ok(novel.people.find(person => person.role === 'chancellor').note);
  assert.ok(novel.people.some(person => person.role === 'family'));

  const replay = new RealmNovel(sim.allegiance,sim.options.seed,story);
  replay.update();
  assert.deepEqual(replay.scenes,novel.scenes);
});

test('accepted peace records both rulers’ circumstances, casualties, and the later expiry', () => {
  const sim = fresh('generated',{count:4},quietRules);
  const attacker = sim.ranking[0];
  sim.takeControl(attacker.id);
  start(sim);
  const defender = sim.ranking.find(country => sim.canDeclare(attacker,country));
  assert.ok(sim.declare(attacker,defender));
  const war = sim.activeWar(attacker.id);
  const disputed = sim.cells[war.defenderPost].name;
  Object.assign(war,{balance:3,battles:5,losses:[16,190],territoryTaken:[disputed]});
  sim.random = () => 0;
  assert.ok(sim.negotiate(attacker,defender.id));
  const treaty = sim.history[0];
  assert.equal(treaty.details.reason,'negotiated');
  assert.equal(treaty.details.proposer,attacker.id);
  assert.deepEqual(treaty.details.sides.map(({balance,losses}) => [balance,losses]),[[3,16],[-3,190]]);
  sim.elapsed += 12;
  sim.expireTruces();
  assert.equal(sim.history[0],treaty);
  sim.elapsed++;
  sim.expireTruces();
  assert.equal(sim.history[0].details.eventId,'truce-expired');
  const novel = new RealmNovel(sim.allegiance,sim.options.seed,story);
  novel.update();
  const scene = novel.scenes.find(({entry}) => entry === treaty);
  for (const style of ['novel','court','witness']) {
    const prose = readStoryScene(scene,style,story).join(' ');
    assert.ok(prose.includes(`${attacker.leader.name} sent the offer`));
    assert.ok(prose.includes(`${defender.leader.name} accepted it`));
    assert.ok(prose.includes(`${attacker.leader.name} could afford to stop and hold the ground`));
    assert.ok(prose.includes(`${defender.leader.name} had lost ground`));
    assert.match(prose,/dead and wounded/);
    assert.ok(prose.includes(`190 from ${defender.name}`));
    for (const side of treaty.details.sides.filter(side => side.released > 0)) {
      assert.ok(prose.includes(`${side.released.toLocaleString('en-US')} from ${side.name}`));
    }
    assert.ok(prose.includes(disputed) && prose.includes('13 months'));
  }
  assert.match(novel.scenes.at(-1).paragraphs.join(' '),/expired/);
});

test('Allegiance localizes the front and gives each side its own material record at a truce', () => {
  const sim = fresh('earth',{settlement:'historical'},quietRules);
  const realm = [...sim.countries.values()].find(country => country.key === 'byzantium');
  const rival = [...sim.countries.values()].find(country => country.name === 'First Bulgarian Empire');
  assert.ok(sim.takeControl(realm.id));
  start(sim);
  const front = sim.cells.find(cell => cell.name === 'UNDOF');
  sim.log('war','The front has shifted to UNDOF.',{eventId:'front-moved',originName:'Rif Dimashq',
    provinceId:front.id,realmIds:[realm.id,rival.id],warId:71});
  sim.log('truce','The war ends in a truce.',{eventId:'war-ended',realmIds:[realm.id,rival.id],warId:71,
    reason:'battles',battles:8,months:13,territoryTaken:['UNDOF'],sides:[
      {id:realm.id,name:realm.name,ruler:realm.leader.name,territoryDelta:3,balance:-3,losses:2052},
      {id:rival.id,name:rival.name,ruler:rival.leader.name,territoryDelta:-3,balance:3,losses:40707},
    ]});
  const book = new RealmNovel(sim.allegiance,sim.options.seed,story);
  book.update();
  const [shift,treaty] = book.scenes.slice(-2);
  assert.match(shift.entry.text,/UNDOF/);
  assert.match(shift.paragraphs[0],/the Damascus hinterland and the Golan/);
  assert.match(shift.paragraphs[0],/the Syrian caravan road/);
  assert.doesNotMatch(readStoryScene(shift,'court',story).join(' '),/UNDOF/);
  assert.match(treaty.truce.reasons,/Basil II could afford to stop and hold the ground/);
  assert.match(treaty.truce.reasons,/had lost ground and needed time/);
  assert.match(treaty.truce.reasons,/40,707 from the First Bulgarian Empire/);
});

test('a war that ends in withdrawal describes the cooldown as time before the next declaration', () => {
  const sim = fresh('generated',{count:4},quietRules);
  const realm = sim.ranking[0];
  sim.takeControl(realm.id);
  start(sim);
  const rival = sim.ranking.find(country => sim.canDeclare(realm,country));
  const novel = new RealmNovel(sim.allegiance,sim.options.seed,story);
  for (const reason of ['frontier','shortage']) {
    assert.ok(sim.declare(realm,rival));
    sim.endWar(sim.activeWar(realm.id),reason);
    novel.update();
    const scene = novel.scenes.at(-1);
    assert.equal(scene.entry.details.reason,reason);
    for (const style of ['novel','court','witness']) {
      const prose = readStoryScene(scene,style,story).join(' ');
      assert.match(prose,/withdrew/);
      assert.match(prose,/13 months before either court could send another declaration/);
      assert.doesNotMatch(prose,/signed|swore|were bound/);
    }
    sim.elapsed += 13;
    sim.expireTruces();
  }
});

test('each supported world event effect has three narrative styles with a linked source', () => {
  const sim = fresh('generated',{count:3},quietRules);
  const realm = sim.ranking[0];
  sim.takeControl(realm.id);
  start(sim);
  sim.eventTargets = () => [realm];
  const extra = [{effect:'revolt',id:'local-petition',title:'Discontent'}, {effect:'stability',id:'lost-trust',title:'Lost trust',amount:-10}];
  const events = [...config.random,...config.historical,...extra];
  for (const event of events) assert.equal(sim.applyEvent(event,Boolean(event.year)),true);
  const novel = new RealmNovel(sim.allegiance,sim.options.seed,story);
  novel.update();
  const scenes = novel.scenes.filter(({entry}) => ['event','history'].includes(entry.type));
  assert.deepEqual(scenes.map(({entry}) => entry.details.eventId),events.map(({id}) => id));
  for (const scene of scenes) {
    const styles = ['novel','court','witness'].map(style => readStoryScene(scene,style,story).join(' '));
    assert.equal(new Set(styles).size,3);
    assert.ok(styles.every(prose => !/\bundefined\b|\bNaN\b/.test(prose)),scene.entry.text);
    assert.ok(styles.slice(1).every(prose => prose.includes(scene.entry.text)));
  }
});

test('time, conquest, and dominance check exact thresholds and guard the final state', () => {
  const timed = start(fresh('earth',{years:1},quietRules));
  for (let i = 0; i < 11; i++) {
    timed.spawns.length = 0;
    timed.tick();
  }
  assert.equal(timed.winner,null);
  timed.spawns.length = 0;
  timed.tick();
  assert.equal(timed.winner.condition,'years');
  assert.equal(timed.winner.id,timed.ranking[0].id);
  assert.equal(timed.year,1001);
  assert.equal(timed.tick(),false);
  const instant = start(fresh('earth',{count:1,condition:'conquest'},quietRules));
  assert.equal(instant.winner.share,100);
  const dominant = fresh('earth',{condition:'dominance',dominance:100});
  const top = dominant.ranking[0], actual = top.landArea / dominant.map.landArea * 100;
  dominant.options.dominance = actual + .0001;
  assert.equal(dominant.assessWinner(),null);
  dominant.options.dominance = actual;
  assert.equal(dominant.assessWinner().share,actual);
});

test('a long generated campaign sustains wars and uprisings', () => {
  const sim = start(fresh('generated',{seed:'ember',condition:'conquest'}));
  for (let i = 0; i < 1200 && !sim.winner; i++) {
    sim.spawns.length = 0;
    sim.tick();
  }
  assert.ok(sim.warsFought > 10);
  assert.ok(sim.history.some(event => event.type === 'revolt'));
});

test('a decisive victory transfers only the contested province even against a 58-province realm', () => {
  for (const balance of [2,4]) {
    const map = lineMap(Array.from({length:60},(_,id) => id));
    const sim = start(new Simulation(map,quietRules,{...settings,count:2}));
    const [heian,liao] = sim.ranking;
    heian.capitalCell = 0;
    liao.capitalCell = balance === 4 ? 2 : 3;
    for (const cell of sim.cells) cell.owner = cell.id < 2 ? heian.id : liao.id;
    heian.forces = [];
    liao.forces = [];
    sim.refreshTerritory();
    const war = {attacker:heian.id,defender:liao.id,attackerPost:1,defenderPost:2,
      balance,battles:6,started:0,contactAt:sim.elapsed};
    sim.wars.push(war);
    heian.forces = [{at:1,size:10000,enemy:liao.id,crossing:sim.elapsed}];
    liao.forces = [{at:2,size:100,enemy:heian.id}];
    sim.random = () => 0;
    sim.battle(war);
    assert.equal(war.balance,balance+1);
    assert.equal(sim.cells[2].owner,heian.id);
    assert.equal(liao.cells.length,57);
    assert.equal(liao.alive,true);
    assert.equal(sim.history.find(row => row.type === 'battle').details.eliminated,null);
  }
});

test('a campaign ends when a victorious army takes the last rival territory on either map', () => {
  for (const kind of ['earth','generated']) {
    const sim = fresh(kind,{count:2,condition:'conquest'},quietRules);
    const [attacker,defender] = sim.ranking;
    const capital = sim.cells[attacker.capitalCell];
    const stronghold = capital.links.map(id => sim.cells[id]).find(cell => cell.near.length >= 4);
    const territory = new Set([stronghold.id,...stronghold.near.filter(id => id !== capital.id).slice(0,4)]);
    for (const cell of sim.cells) cell.owner = territory.has(cell.id) ? defender.id : attacker.id;
    defender.capitalCell = stronghold.id;
    attacker.forces = [];
    defender.forces = [];
    attacker.posture = defender.posture = 'defend';
    sim.refreshTerritory();
    for (const country of sim.ranking) sim.financeFounding(country);
    sim.random = () => .08;
    start(sim);
    sim.takeControl(attacker.id);
    assert.ok(sim.declare(attacker,defender));
    for (let i = 0; i < 120 && !sim.winner; i++) sim.tick();
    assert.equal(sim.winner?.id,attacker.id,kind);
    assert.equal(sim.winner?.share,100,kind);
    assert.ok(sim.history.some(event => event.type === 'battle'),kind);
  }
});

test('invalid YAML periods fail early and direct-file assets match the source', () => {
  assert.throws(() => validateConfig({...config,leaders:[{period:'1000–1025'}]}),/period/i);
  assert.throws(() => validateConfig({...config,resourceWeights:[1,1,1,1]}),/add up/);
  const script = new URL('../assets/build-offline.mjs',import.meta.url);
  execFileSync(process.execPath,[fileURLToPath(script),'--check']);
});

test('presentation categories default to off and event IDs can override display and pause independently', () => {
  const settings = yaml.load(read('../attributes/presentation.yaml'));
  validatePresentation(settings);
  for (const type of Object.keys(settings.presentation)) {
    assert.deepEqual(eventSettings(settings,type),{display:false,pause:false,seconds:5});
  }
  settings.eventOverrides.plague = {pause:true,seconds:3};
  assert.deepEqual(eventSettings(settings,'event','plague'),{display:false,pause:true,seconds:3});
  assert.deepEqual(eventSettings(settings,'event','guilds'),{display:false,pause:false,seconds:5});
  assert.throws(() => validatePresentation({...settings,durationSeconds:0}),/duration/);
});

test('isolated starts leave neutral land, then advance via adjacent claims', () => {
  const options = {...settings,condition:'conquest'};
  delete options.settlement;
  const sim = start(new Simulation(makeMap('generated',options.seed,earth),quietRules,options));
  assert.equal(sim.options.settlement,'isolated');
  assert.ok(sim.ranking.every(country => country.cells.length === 1));
  assert.ok(sim.ranking.every(country => !sim.neighbors(country).size));
  assert.equal(sim.unclaimed,sim.cells.length-sim.ranking.length);
  assert.equal(sim.winner,null);

  const player = sim.ranking[0];
  const frontier = new Set(sim.settlementFrontier(player));
  const remote = sim.cells.find(cell => !cell.owner && !frontier.has(cell.id));
  const nearby = sim.cells[[...frontier][0]];
  sim.takeControl(player.id);
  assert.equal(sim.settle(player,remote),false);
  assert.ok(sim.settle(player,nearby));
  assert.equal(nearby.owner,player.id);
  assert.equal(player.cells.length,2);
  const unclaimed = sim.unclaimed;
  sim.tick();
  assert.ok(sim.unclaimed < unclaimed);
  assert.equal(player.cells.length,2);
});

test('isolated Earth seeds mainland Australia and admits short crossings from its neighbors', () => {
  const sim = fresh('earth',{settlement:'isolated'});
  const queensland = sim.cells.find(cell => cell.geographicName === 'Queensland');
  const mainland = sim.cells.filter(cell => cell.landmass === queensland.landmass);
  const mainlandAtStart = mainland.filter(cell => cell.owner);
  assert.equal(mainlandAtStart.length,1);
  assert.ok(sim.ranking.every(country => country.cells.length === 1));
  assert.ok(sim.unclaimed > 0);
  assert.ok(queensland.sea.some(id => sim.cells[id].key.startsWith('E-PG-')));
  const northern = mainland.find(cell => cell.geographicName === 'Northern Territory');
  assert.ok(northern.sea.some(id => /^E-(ID|TL)-/.test(sim.cells[id].key)));
  start(sim);
  for (let i=0;i<120;i++) {
    sim.spawns.length = 0;
    for (const country of sim.ranking) country.posture = 'defend';
    sim.tick();
  }
  assert.ok(mainland.filter(cell => cell.owner).length >= 6);
});

test('isolated Earth reserves procedural founders in both American mainlands', () => {
  for (const [year,count] of [[1000,12],[1400,2],[1-221,12]]) {
    const sim = fresh('earth',{year,count,settlement:'isolated'});
    assert.equal(sim.ranking.length,count);
    const procedural = sim.ranking.filter(country => !country.key).map(country => sim.cells[country.capitalCell]);
    const north = procedural.find(cell => /^E-(US|CA|MX|GT|BZ|HN|SV|NI|CR|PA)-/.test(cell.key));
    const south = procedural.find(cell => /^E-(AR|BO|BR|CL|CO|EC|GY|PY|PE|SR|UY|VE)-/.test(cell.key));
    assert.ok(north && south,`Starting year ${year}`);
    assert.equal(north.landmass,south.landmass);
  }
});

test('administrative footprints stay fixed and generated province IDs join dated YAML records', () => {
  const a = fresh('earth'), b = fresh('earth',{seed:'saffron',year:2000});
  assert.equal(a.map.coast,b.map.coast);
  assert.deepEqual(a.cells.map(cell => cell.key),b.cells.map(cell => cell.key));
  assert.ok(a.cells.length > 4500);
  assert.equal(cellAt(a.cells,...equalEarth(101.50,3.2)).geographicName,'Selangor');
  const generated = fresh('generated');
  const same = fresh('generated',{year:1400,count:3,settlement:'isolated'});
  assert.deepEqual(generated.cells.map(cell => [cell.key,cell.area]),same.cells.map(cell => [cell.key,cell.area]));
  assert.ok(generated.cells.some(cell => cell.rings[0].length > 6));
  const sample = same.cells.find(cell => cell.key === 'P-30jc8tep-3-36');
  assert.equal(sample.name,'Stormwatch');
  assert.deepEqual(sample.resources,['Timber','Fish']);
});
