// One pass through 100 independent campaigns. Run with Node from this folder.
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const game = path.dirname(__dirname);
const count = 100;
const files = {engine:path.join(game,'engine.js'), council:path.join(game,'council.js'), world:path.join(game,'world.js'),
  policy:path.join(__dirname,'policy.js'), campaign:path.join(__dirname,'campaign.js'),
  benchmark:__filename};
const hashes = () => Object.fromEntries(Object.entries(files).map(([key, file]) =>
  [key, crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));

function sample() {
  const ids = new Set();
  while (ids.size < count) ids.add(crypto.randomInt(0x100000000));
  return Array.from(ids);
}

function main(folder, repeat) {
  const sha256 = hashes();
  const E = require(files.engine), W = require(files.world);
  const {Campaign, LIU, SUCCESSION} = require(files.campaign);
  const previous = repeat && JSON.parse(fs.readFileSync(repeat, 'utf8'));
  if (previous) assert.deepEqual(previous.sha256, sha256, 'Code has changed since this test.');
  const seeds = previous ? previous.seeds : sample();
  assert.equal(seeds.length, count);
  assert.equal(new Set(seeds).size, count);
  fs.mkdirSync(folder);
  const save = (file, data) => fs.writeFileSync(path.join(folder, file), JSON.stringify(data, null, 2) + '\n');
  save('manifest.json', {scenario:'Before Red Cliffs', ruler:'Liu Bei', lastDay:SUCCESSION-1,
    sample:previous ? 'repeat' : 'Uniform 32-bit game numbers, sampled without replacement',
    started:new Date().toISOString(), node:process.version, sha256, seeds});
  const csv = path.join(folder,'games.csv');
  const result = {win:0, deadline:0, eliminated:0, rival:0};
  const holdings = [];
  for (const [index, seed] of seeds.entries()) {
    const actions = {order:0, battle:0, offer:0};
    const run = new Campaign(E, W, seed, (_, type) => { actions[type]++; });
    while (!run.done) run.step();
    const s = run.s, f = s.factions[LIU];
    assert.equal(s.player, LIU);
    assert.equal(f.ruler, 'Liu Bei');
    assert(s.day < SUCCESSION);
    if (!s.result) assert.equal(s.day, SUCCESSION-1);
    const outcome = run.won ? 'win' : !s.result ? 'deadline' :
      s.result.reason === 'eliminated' ? 'eliminated' : 'rival';
    if (run.won) assert(f.holdDays>=90 || E.unification(s).complete || f.cities===s.cities.length);
    result[outcome]++;
    holdings.push(f.cities);
    const row = {game:index+1, seed, outcome, end_reason:s.result?.reason || 'succession_cutoff',
      day:s.day, districts:f.cities, consecutive_days:f.holdDays, traditional:E.unification(s).held,
      orders:actions.order, battles:actions.battle, offers:actions.offer};
    if (index === 0) fs.writeFileSync(csv, Object.keys(row).join(',')+'\n');
    fs.appendFileSync(csv, Object.values(row).join(',')+'\n');
    if ((index+1)%10===0) console.log((index+1)+' of '+count+' games complete, '+result.win+' wins');
  }
  assert.deepEqual(hashes(), sha256);
  holdings.sort((a,b)=>a-b);
  const summary = {games:holdings.length, ...result, winRatePercent:100*result.win/count,
    districts:{min:holdings[0],median:(holdings[49]+holdings[50])/2, max:holdings.at(-1),
      mean:holdings.reduce((sum,n)=>sum+n,0)/count}};
  save('summary.json', summary);
  console.log(summary);
}
main(process.argv[2] || path.join(__dirname, 'results', 'test-'+Date.now()), process.argv[3]);
