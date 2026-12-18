import './rust-preload.mjs';
import assert from 'node:assert/strict';
import scenarios from '../config/scenarios.json' with {type:'json'};
import terrains from '../config/province-terrain.json' with {type:'json'};
import ai from '../config/ai-config.json' with {type:'json'};
import {Game, createCampaign, validateSave} from '../mjs/strategy.mjs?v=60';
import {addNote, checkPlayers, configurePlayers, stepAI, styles,
  validatePlaytest} from '../mjs/playtest/players.mjs';
import {compareStrategies, summarize} from '../mjs/playtest/comparison.mjs';

const players = [{id:1, style:'rush'}, {id:2, style:'steady'}];

function fresh(assigned = true) {
  const s = createCampaign(scenarios[0], [0], 2);
  s.seed = 189;
  delete s.monthlyAdvice;
  s.familyMode = 'expanded';
  s.ai = {intelligence:60, aggression:55};
  s.aiLevel = 'medium';
  if (assigned) configurePlayers(s, players, true);
  const game = new Game(s, {ai}, terrains);
  game.normalize();
  return game;
}

{
  const {s} = fresh();
  assert.deepEqual(s, fresh().s, 'The starting seed reproduces the opening position');
  for (const invalid of [[{id:0, style:'rush'}], [players[0], players[0]],
    [{id:65535, style:'steady'}], [{id:1, style:'toString'}], [null], 'rush']) {
    assert.throws(() => checkPlayers(s, invalid));
  }
  assert.throws(() => configurePlayers(s, players, 'true'));
  for (let i = 0; i < 33; i++) addNote(s, 'narrow phone', i + 'a'.repeat(510));
  configurePlayers(s, players.slice(1), false);
  assert.equal(s.playtest.seed, 189);
  assert.equal(s.playtest.notes.length, 30);
  assert.equal(s.playtest.notes[0].text.length, 500);
  assert.match(s.playtest.notes[0].text, /^32/);
  const loaded = validatePlaytest(validateSave(JSON.parse(JSON.stringify(s)), scenarios, terrains));
  assert.deepEqual(loaded.playtest, s.playtest);
  loaded.playtest.notes[0].text += 'x';
  assert.throws(() => validatePlaytest(loaded));
  s.playtest.players[0].id = 0;
  assert.throws(() => validatePlaytest(s));
  assert.equal(players[1].id, 2);
  console.log('PASS seeded launch, roster validation, bounded notes and save validation');
}

{
  const g = fresh(false);
  const untouched = structuredClone(g.s);
  assert.equal(stepAI(g), false);
  assert.deepEqual(g.s, untouched);
  g.finishFactionTurn();
  const baseline = new Game(structuredClone(g.s), {ai}, terrains);
  assert.equal(stepAI(g), baseline.aiStep());
  assert.deepEqual(g.s, baseline.s, 'Unassigned AI retains normal rules and RNG');
  console.log('PASS human control and unassigned AI parity');
}

{
  const g = fresh();
  const rules = g.rules.ai;
  g.finishFactionTurn();
  assert.equal(g.s.player, 1);
  const previous = {intelligence:65, aggression:25};
  g.s.aiRulers[1] = previous;
  assert(stepAI(g));
  assert.equal(g.rules.ai, rules);
  assert.deepEqual(g.s.aiRulers[1], previous);
  g.s.player = 1;
  g.aiStep = () => {
    assert.deepEqual(g.aiFor(), {intelligence:90, aggression:100});
    assert.equal(g.rules.ai.governance.attackStrengthRatio, styles.rush.governance.attackStrengthRatio);
    g.s = structuredClone(g.s);
    throw Error('Rejected order');
  };
  assert.throws(() => stepAI(g), /Rejected order/);
  assert.equal(g.rules.ai, rules);
  assert.deepEqual(g.s.aiRulers[1], previous);
  assert.equal(g.s.aiRulers[2], undefined);
  console.log('PASS per-ruler AI settings are restored after successful and rejected orders');
}

{
  const game = fresh();
  const input = {state:game.s, rules:game.rules, terrains, ruler:0, months:3, samples:1};
  const before = structuredClone(input);
  assert.throws(() => compareStrategies({...input, months:Infinity}));
  assert.throws(() => compareStrategies({...input, state:{...game.s, battle:{}}}));
  const report = compareStrategies(input);
  assert.deepEqual(input, before);
  assert.deepEqual(report, compareStrategies(input));
  assert.equal(report.rows.length, 3);
  for (const row of report.rows) {
    assert.equal(row.seed, before.state.seed);
    assert.equal(row.status, 'limit', row.error);
    assert.equal(row.elapsed, 3);
    assert(row.steps > 0);
  }
  assert(report.rows.find(r => r.style === 'rush').firstGain <
         report.rows.find(r => r.style === 'steady').firstGain);
  const results = summarize(report.rows);
  assert(results.every(r => r.wins === 0 && r.fastest === null));
  const [rush] = summarize([...report.rows,
    {style:'rush', status:'error'},
    {style:'rush', status:'win', elapsed:8, firstGain:1, provinces:41}]);
  assert.equal(rush.runs, 2);
  assert.equal(rush.wins, 1);
  assert.equal(rush.fastest, 9);
  console.log('PASS isolated deterministic comparisons, matched seeds, limits and victory metrics');
}

{
  // Exercise the actual victory check between the last conquest and the
  // next action. Ruler zero is a valid winner despite being falsy.
  const g = fresh(false);
  for (const province of g.s.provinces) {
    province.owner = 0;
    for (const id of province.officers) g.officer(id).owner = 0;
  }
  const report = compareStrategies({state:g.s,rules:g.rules,terrains,ruler:0,months:360,samples:1});
  assert(report.rows.every(row => row.status === 'win' && row.victor === 0 && row.provinces === 41));
  assert(summarize(report.rows).every(score => score.fastest === 1));
  assert(!g.s.campaignEnded);
  console.log('PASS real campaign victory recognition and month counting');
}
