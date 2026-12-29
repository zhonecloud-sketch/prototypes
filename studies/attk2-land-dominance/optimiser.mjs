// Separate check for the single-court Dynamic controller. Never used by trial.mjs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [folder='attk2',court='byzantium',input='first-age',plan='dynamic',mode]=process.argv.slice(2);
assert(['byzantium','song'].includes(court));
const digest=s=>createHash('sha256').update(s).digest('hex');
const trial=Number(/^--world=([1-9][0-9]*)$/.exec(input)?.[1]);
const seed=trial?digest('attk2-land-dominance-v1/'+trial).slice(0,16):input;
if(trial) assert.equal(plan,'dynamic');
if(mode!==undefined) assert(trial && mode==='followup');
const read=file=>readFileSync(resolve(folder,file),'utf8');
const load=file=>import(pathToFileURL(resolve(folder,file)).href);
const {validateConfig}=await load('assets/simulation.mjs');
const yaml=(await load('assets/js-yaml.js')).default;
const {campaigns,compare}=await load('optimiser/session.mjs');
const {createCampaign}=await load('optimiser/engine.mjs');
const {plans}=await load('optimiser/policy.mjs');
const files=['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
const atlas={...JSON.parse(read('assets/earth-provinces.json')),historical:JSON.parse(read('assets/earth-historical.json'))};
const config=validateConfig(Object.assign({},...files.map(file=>yaml.load(read('attributes/'+file+'.yaml')))),
  new Set(atlas.provinces.map(([id])=>id)),atlas.historical);

let realm=court;
if(court==='song') {
  if(campaigns['song-dominance']) realm='song-dominance';
  else {
    // The old menu offered only timed Song. For this counterfactual, give
    // that entry the existing Byzantine land objective in this process only.
    // The old founder() selects by the key "song". No AI or orders change.
    campaigns.song={...campaigns.byzantium,name:'Song Dynasty'};
  }
}
assert.equal(campaigns[realm].opening.dominance,20);
assert.equal(campaigns[realm].searchYears,100);
assert(plan==='all' || Object.hasOwn(plans,plan));
const results=[];
for(const name of plan==='all'?Object.keys(plans):[plan]) {
  const game=createCampaign(atlas,config,name,seed,1000,realm);
  const {world,player}=game;
  assert.equal(player.key,court);
  assert.equal(world.allegiance.id,player.id);
  assert.equal(world.options.condition,'dominance');
  assert.equal(player.cells.length,court==='song'?38:114);
  const opening=trial && digest(JSON.stringify([
    world.cells.map(c=>[c.id,c.owner,c.area,c.population]),
    world.ranking.map(c=>[c.id,c.key,c.name,c.leader,c.tech,c.army,c.treasury]),
  ]));
  const consume=()=>world.spawns.splice(0);
  while(!game.done && game.month<1200) game.step(consume);
  let previousTrace;
  if(mode==='followup') {
    assert(!game.done,'A completed search needs no follow-up');
    previousTrace=digest(JSON.stringify([game.standings(),game.orders]));
    while(!game.done && game.month<12000) game.step(consume);
  }
  const row={...game.result(true),samples:game.standings()};
  assert.equal(row.status==='won',row.winner?.id===player.id);
  if(row.status==='ongoing') assert.equal(row.month,previousTrace?12000:1200);
  if(row.winner) assert(row.winner.condition==='dominance' && row.winner.share+1e-10>=20);
  if(trial) {
    // Compact record of a numbered run. The digest also checks every
    // annual sample and player order when replaying it with the CLI.
    const {samples,seed:recordedSeed,...summary}=row;
    assert.equal(recordedSeed,seed);
    const trace=digest(JSON.stringify([samples,game.orders]));
    results.push({trial,seed,court,opening,initial:samples[0].share,...summary,trace,previousTrace});
  } else results.push(row);
}
console.log(JSON.stringify(trial ? results[0] : results.sort(compare)));
