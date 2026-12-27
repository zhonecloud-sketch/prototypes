// SkySim • zhone. Run with Node.js after preparing the game package.
'use strict';
const assert = require('node:assert/strict');
const P = require('./policy.js');
const Session = require('./session.js');
const examples = require('./examples.js');
const lib = require('./game-lib.cjs')(process.argv[2]);
const rules = lib.GAME_RULES;
const game = lib.GAKernel(rules).api;
assert.equal(examples.length,6);
assert(!P.valid(0) && !P.valid(100001) && !P.valid(1.5) && !P.valid('1'));
assert(P.valid(100000) && P.valid(1));
assert(!P.validChoice({temp:'same',sky:'wrong'}));
assert.throws(()=>P.calendar(lib,-1));
const pairs = Object.keys(P.temperature).flatMap(temp=>Object.keys(P.weather).map(sky=>({temp,sky})));
for (const big of [false,true]) for (const actual of pairs) for (const trust of [1,6,23,24,41,58,59,60]) {
  const best = P.best(trust,actual,big);
  assert.deepEqual(best,actual);
  assert.deepEqual(P.best(trust,actual,big,true),{sky:actual.sky,temp:'same'});
  for (const choice of pairs) {
    const weather = rules.skyScore(choice.sky,actual.sky);
    const temperature = rules.tempScore(choice.temp,actual.temp);
    const halve = rules.klass(choice.sky) !== rules.klass(actual.sky);
    const subtotal = Math.max(0,Math.min(60,trust+(weather+temperature)*(big?2:1)));
    const s = P.score(trust,choice,actual,big);
    assert.equal(s.after,halve?Math.floor(subtotal/2):subtotal);
    assert.equal(s.halve,halve);
    assert(s.after<=P.score(trust,best,actual,big).after);
  }
}

const seeds = [1,2,3,4,5,6,7,17,123,1001,9918,41821,99999,100000];
const summary = {};
function test(seed,days,strategy,edits) {
  const plan = P.plan(days,strategy,edits);
  game.reset(seed);
  const session = new Session(game,rules,seed,plan);
  while (!session.end) {
    const before = game.state();
    session.step();
    assert.equal(game.state().turn,before.turn+1);
    assert.equal(session.count,game.state().turn);
    if (before.stage === 'temp') assert.equal(game.state().stage,'sky');
    assert(session.count <= 32);
  }
  assert.throws(()=>session.step(),/finished/);
  assert.equal(session.end.status,game.status());
  assert.equal(session.end.temps,plan.temps);
  assert.equal(session.end.flags,plan.flags);
  assert.equal(session.history.length,plan.rows.length);
  assert.equal(session.end.trust,game.state().trust);
  assert.equal(session.end.trust,plan.trust);
  assert.deepEqual(session.history.map(r=>r.trust),plan.rows.map(r=>r.after));
  return session.end;
}
for (const seed of seeds) {
  const days = P.calendar(lib,seed);
  if (seed<=6) assert.deepEqual(days,examples[seed-1]);
  for (const strategy of Object.keys(P.strategies)) {
    const result = test(seed,days,strategy);
    const s = summary[strategy] ??= {played:0,wins:0,trust:[],flags:0};
    s.played++;
    s.wins += result.status === 'won';
    s.trust.push(result.trust);
    s.flags += result.flags;
    if (strategy==='max') {
      assert.equal(result.trust,60);
      assert.equal(result.flags,16);
      assert.equal(result.temps,16);
    }
    if (strategy==='steady') assert(result.trust>=44 && result.flags===16);
  }
}
assert.equal(summary.steady.trust[0],48);
assert.deepEqual(summary.max.trust.slice(0,6),[60,60,60,60,60,60]);
const miss = test(3,examples[2],'steady',{14:{temp:'same',sky:'storm'}});
assert.equal(miss.trust,25);
assert.equal(miss.flags,15);
const loss = test(1,examples[0],'max',{1:{temp:'cooler',sky:'rain'},2:{temp:'cooler',sky:'rain'}});
assert.equal(loss.status,'lost');
assert.equal(loss.count,4);
assert.equal(loss.trust,0);
game.reset(1);
const changed = new Session(game,rules,1,P.plan(examples[0],'max'));
game.step('temp-warmer');
assert.throws(()=>changed.step(),/changed outside/);
assert.equal(game.state().turn,1);
game.reset(1);
const blocked = new Session({...game,legalActions:()=>[]},rules,1,P.plan(examples[0],'max'));
assert.throws(()=>blocked.step(),/unavailable/);
assert.equal(game.state().turn,0);
console.log(JSON.stringify({seeds,summary},null,2));
console.log('All 42 plan runs, two edited games, score checks and stop conditions passed.');
