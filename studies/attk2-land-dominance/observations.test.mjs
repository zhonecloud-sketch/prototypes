// Verify the published records without having to rerun centuries of play.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seedOf} from './game.mjs';
import {controlledRates,realms,sides,standings,summarize} from './stats.mjs';

const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const pairs=read('./pairs.json');
const controls=read('./autoplay.json');
const ids={byzantium:10,song:47};

function checkWin(row) {
  const w=row.winner;
  if(!w) return;
  assert.equal(w.condition,'dominance');
  assert(w.share+1e-10>=20);
  assert.equal(row.month,12*(w.year-1000)+w.month);
  assert(!Object.hasOwn(w,'name'));
}

test('Each spectator world has one matched opening and an outcome for each strategy',()=>{
  assert.equal(pairs.length,235);
  assert.equal(new Set(pairs.map(p=>p.opening)).size,pairs.length);
  for(const [index,pair] of pairs.entries()) {
    assert.equal(pair.trial,index+1);
    assert.equal(pair.seed,seedOf(pair.trial));
    assert.match(pair.opening,/^[0-9a-f]{64}$/);
    for(const side of sides) {
      const row=pair[side];
      assert.equal(row.limitYears,1000);
      assert.equal(!!pair.followup?.[side],row.outcome==='ongoing');
      assert(row.month<=12000);
      if(row.winner) assert.equal(row.winner.founder===null,row.winner.id>117);
      if(row.outcome==='both-eliminated') assert(!row.byzantium.alive && !row.song.alive && !row.winner);
      if(row.outcome==='ongoing') assert.equal(row.month,12000);
      for(const branch of [row,pair.followup?.[side]].filter(Boolean)) {
        checkWin(branch);
        for(const key of Object.keys(realms)) {
          assert.equal(branch[key].id,ids[key]);
          assert.equal(branch.outcome===key,branch.winner?.id===ids[key]);
          assert.equal(branch[key].alive,branch[key].eliminated===null);
          assert.equal(branch[key].opening,pair.before[key].opening);
        }
        assert(branch.checkpoints.every(frame=>!Object.hasOwn(frame,'leader')));
      }
    }
  }
});

test('The standings and the two court estimates count the same victories at each date',()=>{
  for(const limit of [1200,3600,6000,12000]){
    const {ranked,open,rebels,fallen}=standings(pairs,limit);
    for(const side of sides) {
      assert.equal(ranked.reduce((n,r)=>n+r[side],0)+open[side]+rebels[side]+fallen[side],pairs.length);
      for(const [key,name] of Object.entries(realms)) {
        const tally=summarize(pairs,key,limit);
        const observed=ranked.find(r=>r.name===name)?.[side]??0;
        assert.equal(tally[side].wins,observed);
        assert.equal(tally[side].rate,observed/pairs.length);
      }
    }
  }
});

test('A dynasty can win long after its historical records end under the same identity',()=>{
  const find=(i,side)=>pairs[i-1][side];
  const oldSong=find(223,'before');
  assert.equal(oldSong.outcome,'song');
  assert.equal(oldSong.month,11555);
  assert.equal(oldSong.winner.founder,'Song Dynasty');
  const byzantine=find(181,'after'),song=find(43,'after');
  assert.equal(byzantine.outcome,'byzantium');
  assert.equal(byzantine.winner.founder,realms.byzantium);
  assert.equal(byzantine.month,3565);
  assert.equal(song.outcome,'song');
  assert.equal(song.winner.founder,realms.song);
  assert.equal(song.month,821);
});

test('The single-court experiments use the same worlds and their own player orders',()=>{
  assert.equal(controls.length,107);
  for(const [i,pair] of controls.entries()) {
    assert.equal(pair.trial,i+1);
    assert.equal(pair.seed,pairs[i].seed);
    for(const key of Object.keys(realms))for(const side of sides) {
      const row=pair[key][side];
      assert(row.month<=1200);
      if(row.status==='ongoing')assert.equal(row.month,1200);
      assert.match(row.trace,/^[0-9a-f]{64}$/);
      assert.equal(row.playerId,ids[key]);
      assert.equal(row.plan,'dynamic');
      assert.equal(row.status==='won',row.winner?.id===ids[key]);
      assert(!Object.hasOwn(row,'rival'));
      checkWin(row);
    }
  }
  for(const key of Object.keys(realms))for(const side of sides) {
    const observed=controls.filter(pair=>pair[key][side].status==='won').length;
    assert.equal(controlledRates(controls,key)[side].wins,observed);
  }
});
