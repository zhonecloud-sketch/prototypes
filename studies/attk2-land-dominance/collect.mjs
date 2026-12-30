// Rebuild all observations. Start with two game folders that use the same
// naming rules. Separate workers share no random draws or campaign state.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads';
import {loadGame,digest} from './game.mjs';
import {spectate} from './trial.mjs';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const execute=promisify(execFile);
const optimiser=fileURLToPath(new URL('./optimiser.mjs',import.meta.url));

const sides=['before','after'];
const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n');
function save(dir,name,content) {
  mkdirSync(dir,{recursive:true});
  const file=join(dir,name);
  writeFileSync(file+'.tmp',content);
  renameSync(file+'.tmp',file);
}
function version(dir) {
  const files=['simulation.mjs','strategy.mjs','geography.mjs','military.mjs','js-yaml.js',
    'earth-provinces.json','earth-historical.json'].map(f=>'assets/'+f);
  for(const name of ['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story']) {
    files.push('attributes/'+name+'.yaml');
  }
  for(const name of ['policy','dynamic','session','engine']) files.push('optimiser/'+name+'.mjs');
  return digest(files.map(file=>read(join(dir,file))).join(''));
}

if(isMainThread) {
  const [before,after,out,workers='2',start='1',end='256']=process.argv.slice(2);
  assert(before && after && out && [+workers,+start,+end].every(Number.isInteger) &&
    +workers>=1 && +workers<=8 && +start>=1 && +end<=256 && +start<=+end,
    'Use node collect.mjs BEFORE AFTER OUTPUT [workers] [first] [last]');
  const builds={before,after};
  const worlds=Number(process.env.WORLDS??256), controls=Number(process.env.CONTROLS??128);
  assert(Number.isInteger(worlds)&&worlds>0&&worlds<=256);
  assert(Number.isInteger(controls)&&controls>0&&controls<=128);
  for(const file of ['assets/simulation.mjs','attributes/countries.yaml']) {
    assert(read(join(before,file))===read(join(after,file)),'Use the same naming rules in both games. See README.md.');
  }
  const manifest={before:version(before),after:version(after)};
  const path=join(out,'versions.json');
  const expected=JSON.parse(read(new URL('./versions.json',import.meta.url)));
  assert.deepEqual(manifest,expected,'Use the two measured releases listed in README.md.');
  if(existsSync(path)) assert.deepEqual(JSON.parse(read(path)),manifest,'Game version changed. Choose a new output directory.');
  else save(out,'versions.json',JSON.stringify(manifest)+'\n');
  const queue=[];
  for(let i=+start;i<=+end;i++) {
    if(i>worlds)break;
    for(const court of (i<=controls?['spectator','byzantium','song']:['spectator'])) {
      for(const side of sides) {
        const dir=court==='spectator'?join(out,side):join(out,'solo',court,side);
        if(!existsSync(join(dir,i+'.json'))) queue.push({side,i,court,dir});
      }
    }
  }
  console.log(queue.length,'campaigns to simulate');
  const size=Math.min(+workers,queue.length);
  for(let j=0;j<size;j++) {
    const worker=new Worker(new URL(import.meta.url),{workerData:{builds,out}});
    const next=()=>worker.postMessage(queue.shift()??null);
    worker.on('message',info=>{console.log(new Date().toISOString(),info);next()});
    worker.on('exit',code=>assert.equal(code,0));
    next();
  }
} else {
  const {builds,out}=workerData;
  const versions={};
  parentPort.on('message',async job=>{
    if(!job) {parentPort.close();return}
    const {side,i,court,dir}=job;
    let result;
    if(court==='spectator') {
      const game=versions[side]??=await loadGame(builds[side]);
      const run=spectate(game,String(i),{extend:true});
      result=run.result;
      if(run.later) save(join(out,'later',side),i+'.json',JSON.stringify(run.later)+'\n');
    } else {
      const {stdout}=await execute(process.execPath,[optimiser,builds[side],court,'--world='+i]);
      result=JSON.parse(stdout);
    }
    save(dir,i+'.json',JSON.stringify(result)+'\n');
    parentPort.postMessage([side,court,i,result.outcome??result.status,result.month].join(' '));
  });
}
