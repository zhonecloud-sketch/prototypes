import {initializeRustKernel} from '../rust-kernel.mjs';
import {compareStrategies} from './comparison.mjs';

self.onmessage = async ({data}) => {
  try {
    await initializeRustKernel();
    const report = compareStrategies(data, progress => self.postMessage({progress}));
    self.postMessage({report});
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
