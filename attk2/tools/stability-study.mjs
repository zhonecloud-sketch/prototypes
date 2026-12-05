import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import yaml from '../assets/js-yaml.js';
import {makeMap} from '../assets/geography.mjs';
import {Simulation,validateConfig} from '../assets/simulation.mjs';

const round = Number(process.argv[2]);
assert(Number.isInteger(round) && round >= 1 && round <= 10, 'Pass a round number from 1 to 10.');
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const earth = JSON.parse(read('../assets/earth-provinces.json'));
const files = ['countries','leaders','provinces','eras','events'];
const config = validateConfig(Object.assign({},...files.map(file => yaml.load(read(`../attributes/${file}.yaml`)))));
const seed = round === 1 ? 'first-age' : `first-age-${String(round).padStart(2,'0')}`;
const years = 25;
const branches = [
  {profile:'charming_to_mediocre',charm:80,stability:[140,150,155,160,170,180,185,190,195,200][round-1],
    happiness:64,heir:{charm:50,people:50,warmongering:50,intelligence:50}},
  {profile:'mediocre_to_extreme',charm:50,stability:105+5*round,
    happiness:52,heir:{charm:10,people:10,warmongering:95,intelligence:30}},
];

function advance(world) {
  assert(world.tick());
  world.spawns.length = 0;
}

function run(branch) {
  const {profile,charm,stability,happiness,heir} = branch;
  const world = new Simulation(makeMap('earth',seed,earth),config,
    {settlement:'isolated',seed,year:1000,count:12,condition:'years',years:1000,dominance:65});
  world.spawns.length = 0;
  world.start();
  world.spawns.length = 0;
  while (world.elapsed < 300 || world.activeWar(world.ranking[0].id) || world.revolts.has(world.ranking[0].id)) {
    assert(world.elapsed < 480,`No peaceful rank-one handover in round ${round}`);
    advance(world);
  }
  const country = world.ranking[0], handover = world.elapsed;
  const entryName = country.name;
  const inherited = new Set(country.cells.map(cell => cell.id));
  const startingArea = country.landArea;
  const write = (kind,fields={}) => console.log(JSON.stringify({round,seed,profile,kind,month:world.elapsed-handover,...fields}));
  const totals = {revolts:0,contained:0,dispersed:0,displaced:0,secessions:0,casualties:0,warLossArea:0,secessionArea:0};
  const nativeLog = world.log.bind(world), nativeSecession = world.foundRevolt.bind(world);
  world.log = (type,message,details) => {
    nativeLog(type,message,details);
    if (details?.countryId === country.id && type === 'revolt') {
      if (details.eventId === 'revolt-started') totals.revolts++;
      if (details.eventId === 'revolt-dispersed') totals.dispersed++;
      if (details.eventId === 'revolt-displaced') totals.displaced++;
      if (details.eventId === 'revolt-battle' && details.contained) totals.contained++;
      write('event',{type,message,details});
    } else if (type === 'battle' && (details.attacker === country.id || details.defender === country.id)) {
      if (details.defender === country.id && details.loser === country.id) {
        totals.warLossArea += world.cells[details.destination].area;
      }
      write('event',{type,message,details,area:world.cells[details.destination].area});
    } else if (details?.eventId === 'succession' && details.countryId === country.id) {
      write('event',{type,message,details});
    }
  };
  world.foundRevolt = (parent,revolt) => {
    if (parent === country) {
      const area = [...revolt.provinces].reduce((sum,id) => sum+world.cells[id].area,0);
      totals.secessions++;
      totals.secessionArea += area;
      write('secession',{origin:world.cells[revolt.origin].key,provinces:[...revolt.provinces].map(id => world.cells[id].key),area,
        stability:country.stability,rebels:world.rebelArmy(country,revolt)});
    }
    return nativeSecession(parent,revolt);
  };
  country.leader.charm = charm;
  country.stability = stability;
  country.happiness = happiness;
  write('handover',{realmId:country.id,realm:entryName,elapsed:handover,year:world.year,calendarMonth:world.month+1,
    inheritedProvinces:country.cells.map(cell => cell.key),provinceCount:inherited.size,startingArea,stability,happiness,charm,heir});
  world.succession(country,false);
  const successor = country.leader;
  Object.assign(successor,heir,{deathAt:handover+years*12+1});
  let firstAreaLoss = null, firstCountLoss = null, firstOriginalLoss = null;
  let minStability = country.stability, minHappiness = country.happiness, lowestArea = startingArea;
  for (let i = 0; i <= years*12; i++) {
    if (i) advance(world);
    const casualties = world.warCasualties.get(country.id) ?? 0;
    if (i) totals.casualties += casualties;
    const originalHeld = country.cells.filter(cell => inherited.has(cell.id)).length;
    minStability = Math.min(minStability,country.stability);
    minHappiness = Math.min(minHappiness,country.happiness);
    lowestArea = Math.min(lowestArea,country.landArea);
    if (firstAreaLoss === null && 3*country.landArea <= 2*startingArea) {
      firstAreaLoss = i;
      write('threshold',{area:country.landArea,grossWarLossArea:totals.warLossArea,grossSecessionArea:totals.secessionArea,
        provinces:country.cells.length,originalHeld,stability:country.stability,happiness:country.happiness,casualties:totals.casualties});
    }
    if (firstCountLoss === null && 3*country.cells.length <= 2*inherited.size) firstCountLoss = i;
    if (firstOriginalLoss === null && 3*originalHeld <= 2*inherited.size) firstOriginalLoss = i;
    write('monthly',{stability:country.stability,happiness:country.happiness,population:country.population,casualties:i ? casualties : 0,
      provinces:country.cells.length,originalHeld,area:country.landArea,rank:world.ranking.indexOf(country)+1 || null,
      opponents:world.activeWars(country.id).map(war => world.rival(war,country.id)),
      revolt:Boolean(world.revolts.get(country.id))});
    if (!country.alive || country.leader !== successor) break;
  }
  write('result',{realm:entryName,firstAreaLoss,firstCountLoss,firstOriginalLoss,minStability,minHappiness,
    lowestArea,startingArea,finalArea:country.landArea,provinceCount:country.cells.length,startingProvinceCount:inherited.size,
    sameRuler:country.leader === successor,...totals});
}

for (const branch of branches) run(branch);
