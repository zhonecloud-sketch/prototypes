// Monetary 0.1.1, standard 12-meeting game. Run with Node and the AGX offline ZIP.
// node fedsim/games/monetary/test-strategies.cjs path/to/monetary.zip [--search]
// The ZIP supplies the original rules. This script does not load the UI or assets.
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {compileFunction} = require('node:vm');
const assert = require('node:assert/strict');
if (!process.argv[2]) throw Error('Supply the AGX offline ZIP as the first argument.');
const archive = resolve(process.argv[2]);
const game = {};
for (const [file, expected] of [
  ['ga-kernel.js', '5a5fbd7ddd8ea551e76cac09febad6cab7be17b4986b8186a37783b2c83068e9'],
  ['rules.js', '1313c234c7ecae85912241a5ef3af7b3c6c612883984d243035018d38859053d']
]) {
  const source = execFileSync('unzip', ['-p', archive, 'game/' + file]);
  assert.equal(createHash('sha256').update(source).digest('hex'), expected, 'Different version of ' + file);
  compileFunction(source.toString(), ['window'])(game);
}
const rules = game.GAME_RULES;
const engine = game.GAKernel(rules);
const moves = Object.fromEntries(Object.entries({C:'cut-50', c:'cut-25', h:'hold', r:'hike-25', R:'hike-50'})
  .map(([key,id]) => [key, {id}]));
const say = {c:{id:'say-ease'}, h:{id:'say-steady'}, r:{id:'say-tighten'}, n:{id:'no-comment'}};
const display = v => Math.round(10 * v) / 10;

// Each letter covers one rate decision. Announce the next move at the press conference.
function play(state, code, style, from = 0) {
  let last = 'h';
  for (let i = from; i < 12 && !state.outcome; i++) {
    let rate = code[i] || 'h';
    let press = (code[i + 1] || 'h').toLowerCase();
    const x = display(state.headline), u = display(state.unemp);
    if (style === 'silent') press = 'n';
    if (style === 'chase') rate = press = x > 2.5 ? 'r' : x < 1.5 ? 'c' : 'h';
    if (style === 'jobs' && i === 9) press = u >= 4.5 ? 'c' : 'r';
    if (style === 'prices' && i === 10) press = x <= 2.4 ? 'c' : x >= 3 ? 'r' : 'h';
    if (style === 'guard' && i === 10) press = x <= 2 && u >= 5.1 ? 'c' : 'h';
    if (style === 'final' && i === 11) press = x >= 2 ? 'r' : 'h';
    if ((style === 'jobs' && i === 10) || (['prices','guard'].includes(style) && i === 11)) rate = last;
    rules.apply(state, moves[rate]);
    rules.apply(state, say[press]);
    last = press;
  }
  return state;
}

const original = {
  'Hold':[''], 'Raise 1, 2, 3':['rrr'], 'Hold · no comment':['','silent'],
  'Raise 1':['r'], 'Cut 8':['hhhhhhhc'], 'Cut 9':['hhhhhhhhc'], 'Cut 10':['hhhhhhhhhc'],
  'Raise 1 · cut 5, 8':['rhhhchhc'], 'Cut 1':['c'], 'Cut 8, 9':['hhhhhhhcc'],
  'Raise ½ at 5':['hhhhR'], 'Raise 1 · cut 5':['rhhhc']
};
const records = readFileSync(resolve(__dirname,'100-games.md'),'utf8').split('| Game | Replay |').pop().trim().split(/\r?\n/).slice(2);
assert.equal(records.length, 100);
for (const row of records) {
  const [num, seed, plan, pi, jobs, trust, result] = row.split('|').slice(1,-1).map(v => v.trim());
  const [code, style] = original[plan] || ['', plan.startsWith('Inflation') ? 'prices' : plan.startsWith('Jobs') ? 'jobs' : 'chase'];
  engine.api.reset(+seed);
  const s = play(engine.S,code,style);
  assert.deepEqual([display(s.headline), display(s.unemp), s.cred, s.outcome === 'won', s.month],
    [parseFloat(pi), parseFloat(jobs), +trust, result === 'Soft landing', ({21:9,93:10})[num] || 12], 'Game ' + num);
}
console.log('All 100 browser outcomes and final gauges match.');

// The script reuses the identical first five months. Each path has its own history.
function test(code, style = '', search = false) {
  return {code:code.padEnd(12,'h'), style, search, wins:0, pi:0, jobs:0, avgPi:0, avgJobs:0, miss:0, better:0};
}
const plans = [test(''), test('', 'guard'), test('', 'prices'), test('hhhhhhhhc'),
  test('hhhhhhhChhrr'), test('hhhhhhhChhrr','final'), test('hhhhhhhCrrrc'), test('hhhhhhchhhhr')];
function enumerate(code, changes, net) {
  if (changes > 3) return;
  if (code.length === 12) {
    if (net === 0) plans.push(test(code, '', true));
    return;
  }
  for (const [letter,move] of Object.entries(moves)) {
    enumerate(code + letter, changes + (letter !== 'h'), net + rules.MOVES[move.id]);
  }
}
if (process.argv.includes('--search')) enumerate('hhhhhh',0,0);
const failures = [];
const n = 100000;
for (let seed = 1; seed <= n; seed++) {
  engine.api.reset(seed);
  const initial = engine.S;
  for (let i=0; i<5; i++) {
    rules.apply(initial, moves.h);
    rules.apply(initial, say.h);
  }
  let refPi, refJobs;
  for (const p of plans) {
    if (p.rejected) continue;
    const s = play({...initial, lines:{...initial.lines}, history:initial.history.slice()}, p.code, p.style, 5);
    if (p.search && s.outcome !== 'won') {p.rejected = true; continue;}
    assert.equal(s.history.length,13);
    let annualPi = 0, annualJobs = 0;
    for (let m=1; m<=12; m++) {
      annualPi += Math.round(s.history[m].headline*100);
      annualJobs += Math.round(s.history[m].unemployment*100);
    }
    if (p === plans[0]) {
      refPi = s.headline; refJobs = annualJobs;
      if (s.outcome !== 'won') failures.push({seed, cause:s.cause, pi:s.headline, forecast:s.outlook.headline});
    }
    p.wins += s.outcome === 'won';
    p.pi += s.headline;
    p.jobs += s.unemp;
    p.miss += Math.abs(s.headline - 2);
    p.avgPi += annualPi/1200;
    p.avgJobs += annualJobs/1200;
    p.better += s.headline < refPi && annualJobs < refJobs;
  }
}
const kept = plans.filter(p=>!p.rejected);
const stats = kept.map(({code,style,search,wins,pi,jobs,avgPi,avgJobs,miss,better}) =>
  [code, style || (search?'search':'fixed'), wins, ...[pi,jobs,avgPi,avgJobs,miss].map(v=>(v/n).toFixed(6)), better]);
console.table(failures);
console.log('Moves,Press rule,Wins,Final inflation,Final unemployment,Mean inflation,Mean unemployment,Mean absolute miss,Both lower');
for (const values of stats) console.log(values.join(','));
if (process.argv.includes('--search')) {
  const all = kept.filter(p=>p.search);
  const better = all.filter(p=>p.pi<plans[0].pi && p.avgJobs<plans[0].avgJobs);
  console.log('Searched',plans.filter(p=>p.search).length,'Won all years',all.length,'Lowered both averages',better.length);
  console.log('Lowest final inflation', all.slice().sort((a,b)=>a.pi-b.pi)[0].code);
  console.log('Lowest mean unemployment', all.slice().sort((a,b)=>a.avgJobs-b.avgJobs)[0].code);
}
