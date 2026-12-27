import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {campaignFor} from './search.mjs';
import {bestClaim, issue, plans} from './policy.mjs';
import {compare,Campaign, songFounder} from './session.mjs';
import {play} from './engine.mjs';

test('a small bridge can open a better route, unless another realm takes it', () => {
  const cells = [
    {area:9,links:[1]}, {area:1,links:[0,2]}, {area:60,links:[1]},
  ];
  const world = {cells,settlementFrontier:()=>[0,1]};
  assert.equal(bestClaim(world,{},false).id,0);
  assert.deepEqual(bestClaim(world,{},true),{id:1,goal:2,steps:2});
  cells[2].owner=5;
  assert.equal(bestClaim(world,{},true).id,0);
});

test('historical Song keeps its identity and uses ordinary court actions', () => {
  const game = campaignFor('passes');
  const {world:w,player:p} = game;
  assert.equal(w.options.years,1000);
  assert.equal(w.options.seed,'first-age');
  assert.equal(w.ranking.length,117);
  assert.equal(p.key,'song');
  assert.equal(p.name,'North Song');
  assert.equal(p.capital,'Bianjing');
  assert.equal(p.leader.name,'Emperor Zhenzong');
  assert.equal(p.cells.length,38);
  assert.equal(w.allegiance.id,p.id);
  assert.equal(w.playerId,p.id);
  const order = game.next;
  assert.equal(w.cells[order.id].name,'Xizang');
  assert.equal(w.cells[order.goal].name,'Nunavut');
  assert.equal(w.canSettle(p,w.cells[order.id]),true);
  assert.throws(()=>issue(w,p,{type:'claim',id:p.capitalCell}),/unavailable/);
  assert.equal(game.result(),null);
  game.step(()=>w.spawns.splice(0));
  assert.equal(p.cells.length,39);
  assert.equal(p.focus,'military');
  assert.equal(p.posture,'defend');
  assert.equal(p.settlementAfter,1);
  assert.equal(w.elapsed,1);
  assert.equal(game.orders.length,1);
  assert.throws(()=>songFounder(w),/historical/);
  w.tick();
  assert.throws(()=>game.step(()=>{}),/outside the optimiser/);
});

test('Dynamic previews use the live position without reading the seed or drawing randomness', () => {
  const game=campaignFor();
  const {world:w,player:p}=game;
  assert.equal(game.plan,'dynamic');
  const before=JSON.stringify([p,w.elapsed,w.wars,w.history.length]);
  Object.defineProperty(w.options,'seed',{get:()=>assert.fail('seed lookup')});
  w.random=()=>assert.fail('random draw in planning');
  const first=game.next;
  assert.equal(first.type,'claim');
  assert.equal(first.focus,'military');
  assert(first.steps>1 && first.candidates>1);
  assert.deepEqual(game.next,first);
  assert.equal(JSON.stringify([p,w.elapsed,w.wars,w.history.length]),before);
  assert.equal(game.orders.length,0);
  assert.equal(game.reviews.length,0);
  w.elapsed=w.options.years*12-1;
  assert.equal(game.next.steps,1);
});

test('funding, population and a blocked frontier change the decision on the same date', () => {
  const game=campaignFor();
  const {world:w,player:p}=game;
  assert.equal(game.next.focus,'military');
  const population=p.population;
  p.population=w.populationCapacity(p);
  assert.equal(game.next.focus,'farming');
  p.population=population;
  p.settlementAfter=1;
  const target=game.next;
  assert.equal(target.type,'war');
  assert(w.canDeclare(p,w.countries.get(target.id)));
  assert(target.odds>0 && target.odds<=1 && target.eta>0);
  w.truces.set(w.truceKey(p.id,target.id),20);
  assert.notEqual(game.next.id,target.id);
  p.treasury=0;
  p.happiness=0;
  const request=game.next;
  assert.equal(request.focus,'economy');
  assert.equal(request.type,'tribute');
  assert(w.canOfferVassalage(p,w.countries.get(request.id)));
  game.step(()=>w.spawns.splice(0));
  assert.equal(game.counts.tribute,1);
  assert.equal(typeof game.orders[0].accepted,'boolean');
  assert.equal(game.reviews[0].focus,'economy');
});

test('past territory losses can prompt recovery while North Song is still ahead', () => {
  const game=campaignFor();
  const {world:w,player:p}=game;
  w.elapsed=60;
  p.settlementAfter=61;
  p.stability=200;
  p.landArea*=1.2;
  w.borderAlliance={target:p.id,members:new Set(w.neighbors(p).keys())};
  const latest=game.sample();
  game.samples=Array.from({length:6},(_,i)=>({...latest,month:i*12}));
  const protectedLead=game.next;
  assert.equal(protectedLead.goal,'Protect the lead');
  game.samples[0].share+=3;
  const recovery=game.next;
  assert.equal(recovery.lead,protectedLead.lead);
  assert.equal(recovery.projected,protectedLead.projected);
  assert.equal(recovery.goal,'Recover territory');
  assert.equal(recovery.type,'war');
});

test('the court can support a third front and stops when its strength is committed', () => {
  const game=campaignFor();
  const {world:w,player:p}=game;
  p.settlementAfter=20;
  for (const key of ['early-le','dali']) {
    assert(w.declare(p,w.ranking.find(c=>c.key===key)));
  }
  assert.equal(w.activeWars(p.id).length,2);
  const attack=game.next;
  assert.equal(attack.type,'war');
  issue(w,p,attack);
  assert.equal(w.activeWars(p.id).length,3);
  assert.equal(game.next.goal,'Reinforce existing fronts');
});

test('a stalled attack, an incoming attack and a critical revolt each change orders', () => {
  const game=campaignFor();
  const {world:w,player:p}=game;
  p.settlementAfter=50;
  const enemy=w.countries.get(game.next.id);
  assert(w.declare(p,enemy));
  assert.notEqual(game.next.type,'peace');
  w.elapsed=25;
  assert.equal(game.next.type,'peace');
  assert.match(game.next.why,/stalled/);
  w.activeWar(p.id).lastOffers=new Map([[p.id,25]]);
  w.revolts.set(p.id,{critical:true,origin:p.capitalCell,provinces:new Set([p.capitalCell])});
  assert.equal(game.next.goal,'Contain the revolt');
  const defensive=campaignFor();
  const {world:other,player:song}=defensive;
  assert(other.declare(other.countries.get(enemy.id),song));
  assert.equal(defensive.next.type,'peace');
  assert.equal(defensive.next.id,enemy.id);
  // Force only this first negotiation to succeed. Let the game run the tick.
  const random=other.random;
  other.random=()=>{other.random=random; return 0;};
  defensive.step(()=>other.spawns.splice(0));
  assert.equal(defensive.orders[0].accepted,true);
  assert.equal(defensive.orders[1].type,'claim');
  assert.equal(defensive.orders[1].month,0);
});

test('the land margin, changing standings and deadline determine whether to risk a war', () => {
  const game=campaignFor('dynamic','first-age',25);
  const {world:w,player:p}=game;
  p.settlementAfter=300;
  const target=game.next;
  assert.equal(target.type,'war');
  w.elapsed=288;
  assert.equal(game.next.goal,'Protect the lead');
  const previous={month:264,share:6,rivalShare:1};
  game.samples.push(previous,{...previous,month:276},{...previous,month:288});
  assert(game.next.projected<0);
  assert.equal(game.next.type,'war');
  game.samples.length=1;
  w.countries.get(target.id).landArea=p.landArea*1.25;
  assert.equal(game.next.goal,'Overtake the leader');
  assert.equal(game.next.id,target.id);
  p.settlementAfter=0;
  assert.equal(game.next.type,'claim');
  const small=w.settlementFrontier(p).find(id=>w.cells[id].name==='Islands');
  assert(w.canSettle(p,w.cells[small]));
  w.settlementFrontier=()=>[small];
  assert.equal(game.next.goal,'Close the land gap');
  assert.equal(game.next.type,'war');
  w.elapsed=299;
  assert.equal(game.next.type,'claim');
  p.settlementAfter=300;
  assert.equal(game.next.type,'wait');
});

test('a different allegiance cannot run North Song orders', () => {
  const {world:w} = campaignFor('frontier');
  w.takeControl(null);
  assert.throws(()=>new Campaign(w,'passes'),/Song Dynasty/);
});

test('a win beats a larger lead and the largest winning lead wins the search', () => {
  const outcomes = [
    {plan:'a',status:'eliminated',share:0,rivalShare:10},
    {plan:'b',status:'won',share:15,rivalShare:10},
    {plan:'c',status:'won',share:14,rivalShare:5},
  ];
  assert.equal(outcomes.sort(compare)[0].plan,'c');
  const win = outcomes[0];
  assert(compare({...win,plan:'passes'},{...win,plan:'reserve'}) < 0);
  assert.throws(()=>campaignFor('unknown'),/Unknown/);
  assert.throws(()=>campaignFor('passes','',25),/seed/);
});

test('a changed seed gives a new campaign and identical inputs replay exactly', () => {
  const run = () => {
    const game=campaignFor('frontier','first-age-02',2);
    const result=play(game);
    assert.equal(result.month,24);
    assert.equal(result.winner.id,game.world.ranking[0].id);
    assert.throws(()=>game.step(()=>{}),/ended/);
    return [result,game.orders];
  };
  assert.deepEqual(run(),run());
});

test('native verdict and action counts for the 25-year replay', () => {
  const game = campaignFor('dynamic','first-age',25);
  const result = play(game);
  assert.equal(result.winner.id,game.player.id);
  assert.equal(result.winner.name,'North Song');
  assert.equal(result.winner.year,1025);
  assert.equal(result.status,'won');
  assert.equal(result.provinces,195);
  assert.equal(result.share.toFixed(6),'13.747089');
  assert.equal(result.rivalShare.toFixed(6),'12.072255');
  assert.equal(game.samples.length,26);
  assert.deepEqual(result.counts,{claim:92,war:26,peace:45,accepted:11,tribute:0});
  assert.equal(game.orders.length,163);
});

const results = JSON.parse(readFileSync(new URL('results.json',import.meta.url),'utf8')).runs;

test('saved verdicts match the game and a shorter deadline changes late orders', () => {
  for (const result of results) {
    assert(Object.hasOwn(plans,result.plan));
    assert.equal(result.samples.at(-1).month,result.month);
    assert.equal(result.status==='won',result.playerId===result.winner?.id);
    if (result.winner) {
      assert.equal(result.winner.year,1000+result.years);
      assert.equal(result.month,result.years*12);
      assert.equal(result.winner.condition,'years');
      if (result.status==='won') assert(Math.abs(result.share-result.winner.share)<.00051);
    }
  }
  for (const plan of Object.keys(plans)) {
    const rows = results.filter(r => r.plan===plan && r.seed==='first-age');
    const short = rows.find(r=>r.years===25);
    const century = rows.find(r=>r.years===100);
    assert(short && century);
    // Opponents now adapt to the deadline even when the player follows a fixed plan.
    assert.deepEqual(short.samples.slice(0,21),century.samples.slice(0,21));
    assert.notDeepEqual(short.samples.at(-1),century.samples[25]);
  }
});

if (process.env.CHECK_REPLAYS) {
  for (const saved of results) {
    if (process.env.CHECK_REPLAYS!=='all' && Number(process.env.CHECK_REPLAYS)!==saved.years) continue;
    test('replay '+plans[saved.plan].name+' · '+saved.seed+' · '+saved.years+' years', () => {
      const game=campaignFor(saved.plan,saved.seed,saved.years);
      const result=play(game);
      for (const key of ['rank','month','status','provinces','rival']) assert.equal(result[key],saved[key]);
      assert.equal(result.winner?.id,saved.winner?.id);
      if (saved.counts) assert.deepEqual(result.counts,saved.counts);
      const standings=game.standings();
      assert.equal(standings.length,saved.samples.length);
      for (const [i,row] of standings.entries()) {
        const sample=saved.samples[i];
        for (const key of ['month','rank','rival','provinces']) assert.equal(row[key],sample[key]);
        for (const key of ['share','rivalShare']) assert(Math.abs(row[key]-sample[key])<.00051);
      }
      for (const key of ['share','rivalShare']) assert(Math.abs(result[key]-saved[key])<.00051);
    });
  }
}
