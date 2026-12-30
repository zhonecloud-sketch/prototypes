// Read one immutable set of assets per build. Each run gets its own world,
// random stream, roster, placement and campaign state.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const digest=s=>createHash('sha256').update(s).digest('hex');
export const seedOf=trial=>digest('attk2-land-dominance-v1/'+trial).slice(0,16);

export async function loadGame(folder) {
  const read=file=>readFileSync(resolve(folder,file),'utf8');
  const load=file=>import(pathToFileURL(resolve(folder,file)).href);
  const {Simulation,historicalScenario,validateConfig}=await load('assets/simulation.mjs');
  const {makeMap}=await load('assets/geography.mjs');
  const yaml=(await load('assets/js-yaml.js')).default;
  const files=['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
  const atlas={...JSON.parse(read('assets/earth-provinces.json')),historical:JSON.parse(read('assets/earth-historical.json'))};
  const config=validateConfig(Object.assign({},...files.map(f=>yaml.load(read('attributes/'+f+'.yaml')))),
    new Set(atlas.provinces.map(([id])=>id)),atlas.historical);
  const {campaigns,compare}=await load('optimiser/session.mjs');
  const {createCampaign}=await load('optimiser/engine.mjs');
  const {plans}=await load('optimiser/policy.mjs');
  return {Simulation,historicalScenario,makeMap,atlas,config,campaigns,compare,createCampaign,plans};
}

// A court's ID survives changes of ruler and historical period. The old
// releases also assigned arbitrary names when their dated records ended.
// Keep the founding title, and omit changing display strings from the data.
export function spectatorRecord({winner,checkpoints,...row}) {
  const {name,...id}=winner??{};
  return {...row,winner:winner?id:null,
    checkpoints:checkpoints.map(({leader,...frame})=>frame)};
}

export function controllerRecord({rival,winner,...row}) {
  const {name,...id}=winner??{};
  return {...row,winner:winner?id:null};
}
