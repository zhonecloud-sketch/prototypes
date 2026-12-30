// Package matched, independently replayable simulations. Run from the checkout root.
import assert from 'node:assert/strict';
import {spectatorRecord,seedOf} from './game.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {realms, sides, summarize, percent} from './stats.mjs';

const [before,after,followup]=process.argv.slice(2);
const count=Number(process.env.WORLDS??256);
assert(Number.isInteger(count) && count>0 && count<=256);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const local=name=>new URL('./'+name,import.meta.url);
const pairs=[];

function validate(row,years=1000) {
  const {month,winner,byzantium,song,outcome}=row;
  assert.equal(row.limitYears,years);
  assert(Number.isInteger(month) && month>0 && month<=row.limitYears*12);
  assert.notEqual(byzantium.id,song.id);
  assert.deepEqual(row.checkpoints.map(r=>r.month),[1200,3600,6000].filter(m=>m<=month));
  for(const realm of Object.keys(realms)) {
    const c=row[realm];
    assert.equal(c.alive,c.eliminated===null);
    if (!c.alive) assert(c.eliminated>0 && c.eliminated<=month && c.land===0);
    assert(c.peak>=c.land && c.peak>=c.opening && c.peakMonth<=month);
    for (const frame of row.checkpoints) assert(frame[realm]<=c.peak);
    assert.equal(outcome===realm,winner?.id===c.id);
    if(outcome===realm) {
      assert(c.alive && c.peakMonth===month);
      assert.equal(c.land,+winner.share.toFixed(6));
    }
  }
  if(winner) {
    assert.equal(winner.condition,'dominance');
    assert(winner.share+1e-10>=20);
    assert.equal(month,(winner.year-1000)*12+winner.month);
    assert.equal(outcome,winner.id===byzantium.id?'byzantium':winner.id===song.id?'song':'other');
  } else if(outcome==='both-eliminated') {
    assert(!byzantium.alive && !song.alive);
    assert.equal(month,Math.max(byzantium.eliminated,song.eliminated));
  } else {
    assert.equal(outcome,'ongoing');
    assert.equal(month,row.limitYears*12);
    assert(byzantium.alive || song.alive);
  }
}
for(let i=1;i<=count;i++) {
  const pair={trial:i,seed:seedOf(i)};
  for(const side of sides) {
    const {trial,seed,opening,...row}=spectatorRecord(read(join(side==='before'?before:after,i+'.json')));
    assert.equal(+trial,i);
    assert.equal(seed,pair.seed);
    assert.match(opening,/^[a-f0-9]{64}$/);
    if(side==='before') pair.opening=opening;
    else assert.equal(opening,pair.opening,'Starting world changed for '+seed);
    validate(row);
    pair[side]=row;
    if(followup && row.outcome==='ongoing') {
      const {trial,seed,opening,...long}=spectatorRecord(read(join(followup,side,i+'.json')));
      assert.equal(+trial,i);
      assert.equal(seed,pair.seed);
      assert.equal(opening,pair.opening);
      validate(long,3000);
      assert(long.month>row.month && long.wars>=row.wars);
      assert.deepEqual(long.checkpoints,row.checkpoints);
      for(const key of Object.keys(realms)) {
        assert.equal(long[key].id,row[key].id);
        assert(long[key].peak>=row[key].peak);
        if(!row[key].alive) assert.equal(long[key].eliminated,row[key].eliminated);
        else assert(long[key].eliminated===null || long[key].eliminated>row.month);
      }
      pair.followup??={};
      pair.followup[side]=long;
    }
  }
  for (const key of Object.keys(realms)) {
    assert.equal(pair.before[key].id,pair.after[key].id);
    assert.equal(pair.before[key].opening,pair.after[key].opening);
  }
  pairs.push(pair);
}
assert.equal(new Set(pairs.map(p=>p.seed)).size,count);
assert.equal(new Set(pairs.map(p=>p.opening)).size,count);
const limit=pairs[0].after.limitYears*12;
for(const month of [1200,3600,6000,12000,36000].filter(m=>m<=limit || followup)) {
  for(const realm of Object.keys(realms)) {
    const s=summarize(pairs,realm,month);
    const info=r=>[r.wins,percent(r.rate),r.interval.map(percent).join('–'),r.undecided+' unresolved'].join(' ');
    console.log(month/12,realm,info(s.before),'→',info(s.after),s.gained,'gained',s.lost,'lost');
  }
}
const fields=['trial','seed','opening_sha256','version','limit_years','outcome','elapsed_months',
  'winning_id','winning_founder','winning_land_pct','wars'];
for(const key of Object.keys(realms)) {
  for(const field of ['id','initial_pct','peak_pct','peak_month','final_pct','eliminated_month']) fields.push(key+'_'+field);
}
if(followup) fields.push('followup_limit_years','followup_outcome','followup_elapsed_months',
  'followup_winning_id','followup_winning_founder','followup_winning_land_pct','followup_byzantium_eliminated_month','followup_song_eliminated_month');
const csv=[fields.join(',')];
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
for(const pair of pairs) {
  for(const side of sides) {
    const r=pair[side], w=r.winner;
    const values=[pair.trial,pair.seed,pair.opening,side,r.limitYears,r.outcome,r.month,
      w?.id,w?.founder,w?.share,r.wars];
    for(const key of Object.keys(realms)) {
      const c=r[key];
      values.push(c.id,c.opening,c.peak,c.peakMonth,c.land,c.eliminated);
    }
    if(followup) {
      const late=pair.followup?.[side];
      values.push(late?.limitYears,late?.outcome,late?.month,late?.winner?.id,late?.winner?.founder,late?.winner?.share,
        late?.byzantium.eliminated,late?.song.eliminated);
    }
    assert.equal(values.length,fields.length);
    csv.push(values.map(quote).join(','));
  }
}
writeFileSync(local('campaigns.csv'),csv.join('\n')+'\n');
writeFileSync(local('pairs.json'),'[\n'+pairs.map(p=>JSON.stringify(p)).join(',\n')+'\n]\n');
