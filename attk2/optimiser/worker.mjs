import {compare} from './session.mjs';
import {createCampaign} from './engine.mjs';
import {plans} from './policy.mjs';

// Each plan starts from a new Simulation. The browser copies the atlas and
// rules into this worker, so search never touches the campaign on the map.
self.onmessage = ({data:{atlas,config,seed,years}}) => {
  try {
    const results = [];
    for (const plan of Object.keys(plans)) {
      const trial = createCampaign(atlas,config,plan,seed,years);
      const consume = () => trial.world.spawns.splice(0);
      while (!trial.done) {
        trial.step(consume);
        if (trial.month % 24 === 0) self.postMessage({plan,month:trial.month,results});
      }
      results.push({...trial.result(),samples:trial.standings()});
    }
    self.postMessage({done:true,results:results.sort(compare)});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
