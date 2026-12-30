// Verify and package the separate, player-controlled comparison.
import assert from 'node:assert/strict';
import {controllerRecord} from './game.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {controlledRates,percent,realms,sides} from './stats.mjs';

const [directory]=process.argv.slice(2);
const local=name=>new URL('./'+name,import.meta.url);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const worlds=read(local('pairs.json'));
const count=Number(process.env.CONTROLS??128);
assert(Number.isInteger(count) && count>0 && count<=128);
const pairs=[];
const columns=['trial','seed','court','version','preset','opening_sha256','trace_sha256',
  'limit_years','status','elapsed_months','initial_pct','final_pct','winning_id',
  'winning_pct','claims','wars','peace_offers'];
const csv=[columns.join(',')];
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';

function validate(row,playerId,limit) {
  assert.equal(row.plan,'dynamic');
  assert.equal(row.dominance,20);
  assert.equal(row.playerId,playerId);
  assert.match(row.trace,/^[a-f0-9]{64}$/);
  assert(Number.isInteger(row.month) && row.month>0 && row.month<=limit);
  assert(['won','lost','eliminated','ongoing'].includes(row.status));
  const w=row.winner;
  assert.equal(row.status==='won',w?.id===row.playerId);
  if(w) {
    assert.equal(w.condition,'dominance');
    assert(w.share+1e-10>=20);
    assert.equal(row.month,12*(w.year-1000)+w.month);
  }
  if(row.status==='ongoing') {
    assert.equal(row.month,limit);
    assert.equal(w,null);
  }
  if(row.status==='lost') assert(w);
  if(row.status==='eliminated') assert.equal(row.provinces,0);
}

for(let i=1;i<=count;i++) {
  const world=worlds[i-1];
  assert.equal(world.trial,i);
  const pair={trial:i,seed:world.seed};
  for(const key of Object.keys(realms)) {
    for(const side of sides) {
      const data=controllerRecord(read(join(directory,key,side,i+'.json')));
      const {trial,seed,court,initial,opening,...row}=data;
      assert.equal(trial,i);
      assert.equal(seed,pair.seed);
      assert.equal(court,key);
      assert.equal(+initial.toFixed(6),world[side][key].opening);
      assert.match(opening,/^[a-f0-9]{64}$/);
      validate(row,world[side][key].id,1200);
      const w=row.winner;
      if(side==='before') pair[key]={initial,opening};
      assert.equal(pair[key].opening,opening,'Controller opening changed for '+key+' on '+seed);
      assert.equal(pair[key].initial,initial);
      pair[key][side]=row;
      const preset=key==='song' && side==='before'?'reconstructed':'released';
      const values=[i,seed,key,side,preset,opening,row.trace,100,row.status,row.month,initial,
        row.share,w?.id,w?.share,row.counts.claim,row.counts.war,row.counts.peace];
      assert.equal(values.length,columns.length);
      csv.push(values.map(quote).join(','));
    }
  }
  pairs.push(pair);
}
for(const key of Object.keys(realms)) {
  const years=100;
  const s=controlledRates(pairs,key,years);
  const show=r=>[r.wins,percent(r.rate),r.interval.map(percent).join('–'),r.undecided+' open'].join(' ');
  console.log(years,key,show(s.before),'→',show(s.after),s.gained,'gained',s.lost,'lost');
}
writeFileSync(local('autoplay.csv'),csv.join('\n')+'\n');
writeFileSync(local('autoplay.json'),'[\n'+pairs.map(p=>JSON.stringify(p)).join(',\n')+'\n]\n');
