// Run from this directory with Node.js. No browser, network or third-party installation.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import yaml from '../assets/js-yaml.js';
import {validateConfig} from '../assets/simulation.mjs';
import {compare,defaultSeed} from './session.mjs';
import {plans} from './policy.mjs';
import {createCampaign,play} from './engine.mjs';

const root = new URL('../',import.meta.url);
const read = path => readFileSync(new URL(path,root),'utf8');
const earth = JSON.parse(read('assets/earth-provinces.json'));
earth.historical = JSON.parse(read('assets/earth-historical.json'));
const files = ['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
const config = validateConfig(Object.assign({},...files.map(name => yaml.load(read('attributes/'+name+'.yaml')))),
  new Set(earth.provinces.map(([id])=>id)),earth.historical);
export const campaignFor = (plan='dynamic',seed,years) => createCampaign(earth,config,plan,seed,years);

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const {values} = parseArgs({options:{
    seed:{type:'string',default:defaultSeed}, years:{type:'string',default:'1000'},
    plan:{type:'string',default:'dynamic'}, log:{type:'boolean'}, help:{type:'boolean'},
  }});
  if (values.help) {
    console.log('node search.mjs [--seed first-age] [--years 1000] [--plan all|'+Object.keys(plans).join('|')+'] [--log]');
    process.exit(0);
  }
  const trials = values.plan === 'all' ? Object.keys(plans) : [values.plan];
  const results = [];
  for (const plan of trials) {
    const campaign = campaignFor(plan,values.seed,Number(values.years));
    const result = play(campaign,s => console.error(plans[plan].name,s.month/12,'years · rank',s.rank,'·',s.share.toFixed(2)+'%'));
    if (values.log) Object.assign(result,{samples:campaign.samples,orders:campaign.orders,reviews:campaign.reviews});
    results.push(result);
  }
  console.log(JSON.stringify(results.sort(compare),null,2));
}
