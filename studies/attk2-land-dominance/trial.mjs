// Spectator trial. No allegiance, player actions, training state or random draws in the harness.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [folder='attk2', trial='1', years='1000']=process.argv.slice(2);
assert(Number.isSafeInteger(+years) && +years>0 && +years<=10000);
const digest=s=>createHash('sha256').update(s).digest('hex');
const seed=/^[1-9][0-9]*$/.test(trial) ? digest('attk2-land-dominance-v1/'+trial).slice(0,16) : trial;
const read=name=>readFileSync(resolve(folder,name),'utf8');
const load=name=>import(pathToFileURL(resolve(folder,'assets',name)).href);
const {Simulation,historicalScenario,validateConfig}=await load('simulation.mjs');
const {makeMap}=await load('geography.mjs');
const yaml=(await load('js-yaml.js')).default;
const files=['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
const atlas={...JSON.parse(read('assets/earth-provinces.json')),historical:JSON.parse(read('assets/earth-historical.json'))};
const config=validateConfig(Object.assign({},...files.map(file=>yaml.load(read('attributes/'+file+'.yaml')))),
  new Set(atlas.provinces.map(([id])=>id)),atlas.historical);
const options={seed,map:'earth',year:1000,settlement:'historical',condition:'dominance',dominance:20,years:1000,count:0};
const map=makeMap('earth',seed,atlas,historicalScenario(config,options.year).year);
const world=new Simulation(map,config,options);
const initial=world.ranking;
const founders=new Map(initial.map(c=>[c.id,{key:c.key,name:c.name}]));
assert.equal(initial.length,117);
const court=key=>initial.find(c=>c.key===key);
const empire=court('byzantium'),song=court('song');
assert.equal(empire.cells.length,114);
assert.equal(song.cells.length,38);
assert.equal(world.playerId,null);
const opening=digest(JSON.stringify([world.cells.map(c=>[c.id,c.owner,c.area,c.population]),initial.map(c=>[c.id,c.key,c.name,c.leader,c.tech,c.army,c.treasury])]));
const share=c=>100*c.landArea/map.landArea;
const round=x=>+x.toFixed(6);
const summarize=c=>({id:c.id,opening:round(share(c)),peak:share(c),peakMonth:0,eliminated:null});
const byzantium=summarize(empire),dynasty=summarize(song);
const note=(c,stats)=>{
  const land=share(c);
  if(land>stats.peak){stats.peak=land;stats.peakMonth=world.elapsed}
  if(!c.alive && stats.eliminated===null)stats.eliminated=world.elapsed;
};
const checkpoints=[];
const progress=()=>{
  const lead=world.ranking[0];
  const frame={month:world.elapsed,byzantium:round(share(empire)),song:round(share(song)),
    leader:lead.name,land:round(share(lead)),realms:world.ranking.length,wars:world.wars.length};
  if([1200,3600,6000].includes(world.elapsed))checkpoints.push(frame);
  if(process.env.PROGRESS)console.error(JSON.stringify(frame));
};
world.spawns.length=0;
world.start();
while (!world.winner && (empire.alive||song.alive) && world.elapsed<12*Number(years)) {
  assert(world.tick());
  world.spawns.length=0;
  note(empire,byzantium);note(song,dynasty);
  if(world.elapsed%120===0 && (process.env.PROGRESS||world.elapsed%1200===0))progress();
}
assert.equal(world.playerId,null);
const winner=world.winner;
if(winner) {
  assert.equal(winner.condition,'dominance');assert(winner.share+1e-10>=20);
  assert.equal(world.ranking[0].id,winner.id);
  assert.equal(12*(winner.year-1000)+winner.month,world.elapsed);
}
const outcome=winner?(winner.id===empire.id?'byzantium':winner.id===song.id?'song':'other'):
  !empire.alive && !song.alive?'both-eliminated':'ongoing';
const final=(c,stat)=>({...stat,peak:round(stat.peak),land:round(share(c)),alive:c.alive});
console.log(JSON.stringify({trial,seed,opening,limitYears:+years,month:world.elapsed,outcome,
  winner:winner?{...winner,founder:founders.get(winner.id)?.name??null}:null,
  byzantium:final(empire,byzantium),song:final(song,dynasty),wars:world.warsFought,checkpoints}));
