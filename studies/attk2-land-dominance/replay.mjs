// Re-run published trials using the game folders prepared in README.md.
import assert from 'node:assert/strict';
import {spectatorRecord,controllerRecord} from './game.mjs';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const [side='after',game='attk2',selection='1',workers='1',mode,period]=process.argv.slice(2);
const followup=mode==='followup'||period==='followup';
const court=mode==='followup'?undefined:mode;
const pairs=JSON.parse(readFileSync(new URL(court?'./autoplay.json':'./pairs.json',import.meta.url),'utf8'));
const source=pair=>court?pair[court]:pair;
const selected=pairs.filter(p=>(selection==='all'||String(p.trial)===selection) && (!followup||source(p)?.followup?.[side]));
if (!['before','after'].includes(side) || !selected.length || !Number.isInteger(+workers) || +workers<1 || +workers>8 ||
    (court!==undefined && !['song','byzantium'].includes(court)) || (period && period!=='followup')) {
  throw Error('Use node replay.mjs before|after GAME_DIRECTORY TRIAL_NUMBER|all [1–8 workers] [byzantium|song] [followup]');
}
const trial=fileURLToPath(new URL(court?'./optimiser.mjs':'./trial.mjs',import.meta.url));
const execute=promisify(execFile);
let cursor=0;
async function run() {
  while(cursor<selected.length) {
    const pair=selected[cursor++];
    const row=followup?source(pair).followup[side]:source(pair)[side];
    const args=court?[trial,game,court,'--world='+pair.trial]:[trial,game,String(pair.trial),String(row.limitYears)];
    const {stdout}=await execute(process.execPath,args);
    const expected=court?
      {trial:pair.trial,seed:pair.seed,court,opening:pair[court].opening,initial:pair[court].initial,...row}:
      {trial:String(pair.trial),seed:pair.seed,opening:pair.opening,...row};
    const record=court?controllerRecord:spectatorRecord;
    assert.deepEqual(record(JSON.parse(stdout)),expected,'Replay mismatch in '+side+' trial '+pair.trial);
    console.log(side,pair.trial,pair.seed,row.outcome??row.status,row.month,'months');
  }
}
await Promise.all(Array.from({length:Math.min(+workers,selected.length)},run));
console.log('Verified',selected.length,'of',pairs.length,side,'campaigns.');
