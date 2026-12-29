import {makeMap} from '../assets/geography.mjs';
import {Simulation, historicalScenario} from '../assets/simulation.mjs';
import {Campaign, campaigns, founder, defaultSeed} from './session.mjs';

export function createCampaign(earth,config,plan='dynamic',seed=defaultSeed,years=1000,realm='song') {
  if (!Object.hasOwn(campaigns,realm)) throw Error('Unknown campaign.');
  const {opening,name} = campaigns[realm];
  const scenario = historicalScenario(config,opening.year);
  if (!Number.isInteger(years) || years < 1 || years > 10000 || !seed.trim() || seed.length > 50) {
    throw Error('Use 1–10000 years and a seed of 1–50 characters.');
  }
  const options = {...opening,seed:seed.trim(),years,count:0};
  const world = new Simulation(makeMap('earth',options.seed,earth,scenario.year),config,options);
  // The app consumes these notification IDs when presenting the new realms.
  world.spawns.splice(0);
  if (!world.takeControl(founder(world,realm).id,name)) throw Error('Cannot select '+name+'.');
  world.start();
  return new Campaign(world,plan,realm);
}

export function play(campaign,progress) {
  const consume = () => campaign.world.spawns.splice(0);
  while (!campaign.done) {
    campaign.step(consume);
    if (campaign.month % 1200 === 0) progress?.(campaign.samples.at(-1));
  }
  return campaign.result();
}
