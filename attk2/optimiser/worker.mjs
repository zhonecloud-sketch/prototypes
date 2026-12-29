import {campaigns,compare} from './session.mjs';
import {createCampaign} from './engine.mjs';
import {plans} from './policy.mjs';

// Each plan starts from a new Simulation. The browser copies the atlas and
// rules into this worker, so search never touches the campaign on the map.
self.onmessage = ({data:{atlas,config,seed,years,realm='song'}}) => {
  try {
    const results = [];
    // Dominance has no deadline. Bound only the comparison, never autoplay
    // or the simulation's verdict. A trial can finish the search still open.
    const limit = 12*(campaigns[realm].searchYears ?? years);
    for (const plan of Object.keys(plans)) {
      const trial = createCampaign(atlas,config,plan,seed,years,realm);
      const consume = () => trial.world.spawns.splice(0);
      while (!trial.done && trial.month < limit) {
        trial.step(consume);
        if (trial.month % 24 === 0) self.postMessage({plan,month:trial.month,limit,results});
      }
      results.push({...trial.result(true),samples:trial.standings()});
    }
    self.postMessage({done:true,results:results.sort(compare)});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
