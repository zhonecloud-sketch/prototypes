// Compare court choices under the same game rules. This harness is never
// loaded by the game. Every founder plays once under each set of choices.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import yaml from '../assets/js-yaml.js';
import {makeMap} from '../assets/geography.mjs';
import {Simulation,validateConfig} from '../assets/simulation.mjs';
import {RealmStrategy} from '../assets/strategy.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const files = ['countries','leaders','provinces','eras','events'];
const rules = validateConfig(Object.assign({},...files.map(file => yaml.load(read(`../attributes/${file}.yaml`)))));
const seeds = ['first-age','saffron','ember','ross','orchard','river'];

// The previous AI picked a random land frontier, rolled for research and
// preferred weaker neighbors. Both groups use the live deployment checks.
class Comparison extends RealmStrategy {
  updated = new WeakSet();

  research(c) {
    if (this.updated.has(c)) return super.research(c);
    const {people,warmongering} = c.leader;
    const military = .13 + warmongering*.006*(.45 + (100-people)/100*.55);
    const farming = .21 + people*.0018;
    const roll = this.world.random();
    return roll < military ? 'military' : roll < military+farming ? 'farming' : 'economy';
  }

  claim(c,ranked) {
    if (this.updated.has(c)) return super.claim(c,ranked);
    const ids = this.world.settlementFrontier(c,true);
    const id = ids[Math.floor(this.world.random()*ids.length)];
    if (id !== undefined) return {cell:this.world.cells[id]};
  }

  intent(c,ranked) {
    if (this.updated.has(c)) return super.intent(c,ranked);
    const w = this.world;
    const odds = (.0015+.049*(c.leader.warmongering/100)**2)*(c.posture === 'expand' ? 1.9 : 1);
    if (w.random() >= odds) return;
    const legal = Array.from(w.neighbors(c).keys(),id => w.countries.get(id)).filter(n => w.canDeclare(c,n));
    if (!legal.length) return;
    const weaker = legal.filter(n => w.militaryMight(n) < w.militaryMight(c)*1.8);
    const choices = weaker.length ? weaker : legal;
    return choices[Math.floor(w.random()*choices.length)];
  }

  peace(c,ranked,eligible) {
    if (this.updated.has(c)) return super.peace(c,ranked,eligible);
    const w = this.world;
    const restraint = 1-c.leader.warmongering/100;
    const chance = w.activeWars(c.id).length > 1 ? .35+.35*restraint : .08+.30*restraint;
    if (!w.revolts.has(c.id) && w.random() >= chance) return;
    return eligible.reduce((best,war) => w.peaceChance(c,war) > w.peaceChance(c,best) ? war : best);
  }

  vassal(c,ranked) {
    if (this.updated.has(c)) return super.vassal(c,ranked);
    const w = this.world;
    return Array.from(w.neighbors(c).keys(),id => w.countries.get(id)).find(n => w.canOfferVassalage(c,n));
  }
}

function run(seed,settlement,swap) {
  const options = {map:'generated',settlement,seed,year:1000,count:12,condition:'years',years:25};
  const w = new Simulation(makeMap(options.map,seed),rules,options);
  const comparison = new Comparison(w);
  w.strategy = comparison;
  const founders = w.ranking;
  assert.equal(founders.length,12);
  founders.forEach((c,i) => { if ((i+swap)%2) comparison.updated.add(c); });
  // Revolt states inherit the parent's policy only. They compete separately.
  const create = w.createCountry.bind(w);
  w.createCountry = (capital,record,parent,leader) => {
    const rebel = create(capital,record,parent,leader);
    if (comparison.updated.has(parent)) comparison.updated.add(rebel);
    return rebel;
  };
  w.spawns.length = 0;
  w.start();
  while (!w.winner) {
    w.spawns.length = 0;
    assert(w.tick());
  }
  const winner = w.countries.get(w.winner.id);
  assert.equal(w.elapsed,options.years*12);
  return {seed,settlement,swap,winner:winner.name,policy:comparison.updated.has(winner) ? 'updated' : 'previous'};
}

const results = [];
for (const seed of seeds) {
  for (const settlement of ['isolated','divided']) {
    for (const swap of [0,1]) results.push(run(seed,settlement,swap));
  }
}
console.table(results);
for (const settlement of ['isolated','divided','all']) {
  const rows = results.filter(r => r.settlement === settlement || settlement === 'all');
  console.log(settlement,rows.filter(r => r.policy === 'updated').length,'of',rows.length,'won by updated rulers');
}
