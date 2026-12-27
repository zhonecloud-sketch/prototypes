// Run with Node. Exercises the Classic rules and the same adapter as the board.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const E = require('../engine.js');
const W = require('../world.js');
const {Campaign, observe, LIU, SUCCESSION} = require('./campaign.js');
const {Commander, battle, diplomacy} = require('./policy.js');

const read = file => fs.readFileSync(require.resolve(file));
const manifest = require('./results/replay.json');
const archived = require('./results/manifest.json');
assert.equal(crypto.createHash('sha256').update(read('./results/manifest.json')).digest('hex'),manifest.source);
assert.deepEqual(manifest.seeds,archived.seeds);
assert.equal(manifest.sha256.policy,archived.sha256.policy);
const summary = require('./results/summary.json');
const rows = read('./results/games.csv').toString().trim().split('\n');
const keys = rows.shift().split(',');
const games = rows.map(line => Object.fromEntries(line.split(',').map((v,i) => [keys[i], v])));
for (const [key, file] of Object.entries({engine:'../engine.js',
  council:'../council.js', world:'../world.js', policy:'./policy.js', campaign:'./campaign.js',
  benchmark:'./benchmark.cjs'})) {
  assert.equal(crypto.createHash('sha256').update(read(file)).digest('hex'), manifest.sha256[key], file);
}
assert.equal(games.length, 100);
assert.equal(summary.games, games.length);
assert.equal(new Set(manifest.seeds).size, games.length);
assert.deepEqual(games.map(row => Number(row.seed)), manifest.seeds);
for (const key of ['win','deadline','eliminated','rival']) {
  assert.equal(games.filter(row => row.outcome === key).length, summary[key]);
}
assert.equal(summary.winRatePercent, 100 * summary.win / games.length);
for (const row of games) {
  assert(+row.day < SUCCESSION);
  if (row.outcome === 'deadline') assert.equal(+row.day, SUCCESSION - 1);
  if (row.outcome === 'win') assert(+row.traditional === 41 ||
    (+row.consecutive_days >= 90 && +row.districts >= 66) || +row.districts === 98);
}

// Same day, different visible conditions. No play-through between the cases.
const v = observe(E.create(W, 0, LIU, 42), E);
const strong = {...v, day:1000, cities:10, low:false, troops:20000, farmers:130000};
const decide = patch => new Commander().decide({...strong, ...patch});
assert(decide({}).orders.some(o => o.patch.stance === 'war'));
assert(!decide({low:true}).orders.some(o => o.patch.stance === 'war'));
assert(decide({cities:66}).orders.some(o => o.patch.posture === 'hold'));
const gate = {attacking:true, road:false, needed:3000, relief:true, mine:3000};
assert.equal(battle(gate).order, 'rush');
assert.equal(battle({...gate, mine:1000}).order, 'withdraw');
assert.equal(battle({...gate, mine:1000, ambush:{chance:68, decisive:true}}).order, 'ambush');
assert.equal(diplomacy({kind:'accord', ceding:true}).yes, false);
assert.equal(diplomacy({kind:'accord', ceding:false}).yes, true);

// Only an actual game action can access the engine's hidden state. The adapter,
// all previews, and the policy see a guard that fails on a hidden read or write.
// Every action has to use the one live game. No trial states are permitted.
function replay(row) {
  let raw, guarded;
  const api = {...E, create(...args) {
    assert(!raw);
    raw = E.create(...args);
    guarded = new Proxy(raw, {
      get(s, k) {
        assert.notEqual(k, 'seed', 'Read of the game generator outside the engine');
        return Reflect.get(s,k);
      },
      set(s, k, value) {
        assert(['autoBattle','autoDiplomacy'].includes(k) && !s.day);
        return Reflect.set(s,k,value);
      }
    });
    return guarded;
  }};
  for (const action of ['log','step','set','resolveBattle','resolveOffer','resumeReport']) {
    api[action] = (s,...args) => {
      assert(s === guarded, 'Action attempted outside the current campaign');
      if (action === 'step') assert(args[0] > 0 && args[0] <= 5);
      return E[action](raw,...args);
    };
  }
  const actions = {order:0, battle:0, offer:0};
  const run = new Campaign(api, W, Number(row.seed), (s,type,data) => {
    assert(s === guarded && data.reason);
    actions[type]++;
  });
  assert.equal(run.s.ai, 'classic');
  assert.equal(run.s.legacySuccession,true);
  assert(!('seed' in observe(run.s, api)));
  while (!run.done) run.step();
  assert.equal(run.won, row.outcome === 'win');
  assert.equal(run.s.day, +row.day);
  assert.equal(run.s.factions[LIU].cities, +row.districts);
  assert.deepEqual(actions, {order:+row.orders, battle:+row.battles, offer:+row.offers});
  assert.equal(run.s.factions[LIU].holdDays, +row.consecutive_days);
  assert.equal(E.unification(run.s).held, +row.traditional);
  assert.equal(run.s.result?.reason || 'succession_cutoff', row.end_reason);
  if (!process.argv.includes('--all') || Number(row.game) % 10 === 0) {
    console.log('Verified game', row.game, row.outcome, 'on day', row.day);
  }
}
if (process.argv.includes('--all')) {
  for (const row of games) replay(row);
} else for (const outcome of ['win', 'deadline']) {
  const row = games.find(g => g.outcome === outcome);
  if (row) replay(row);
}
console.log('Verified context changes, guarded engine access and all 100 result rows.');
