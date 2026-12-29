// Run from the repository root with Node 24.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Simulation,validateConfig} from '../../attk2/assets/simulation.mjs';
import {RealmStrategy,canAddFront,dominanceFront,dominancePeace,dominanceRoute} from '../../attk2/assets/strategy.mjs';
import {makeMap} from '../../attk2/assets/geography.mjs';
import {createCampaign} from '../../attk2/optimiser/engine.mjs';
import {compare} from '../../attk2/optimiser/session.mjs';
import yaml from '../../attk2/assets/js-yaml.js';

const read=path=>readFileSync(new URL('../../attk2/'+path,import.meta.url),'utf8');
const atlas={...JSON.parse(read('assets/earth-provinces.json')),historical:JSON.parse(read('assets/earth-historical.json'))};
const sheets=['countries','leaders','provinces','territories','scenarios','eras','events','presentation','story'];
const config=validateConfig(Object.assign({},...sheets.map(k=>yaml.load(read('attributes/'+k+'.yaml')))),
  new Set(atlas.provinces.map(([id])=>id)),atlas.historical);

// A real game with a small, known border. The middle realm has five provinces.
function lineWorld() {
  const cells=Array.from({length:7},(_,id)=>{
    const links=[id-1,id+1].filter(i=>i>=0&&i<7);
    return {id,key:'test-'+id,x:id*8,y:315,area:1,near:links,links,sea:[],landmass:0,edges:[{neighbor:-1}]};
  });
  const w=new Simulation({kind:'generated',cells,landArea:7},{...config,monthlyChance:0,historical:[]},
    {seed:'test-border',year:1000,count:3,settlement:'divided',condition:'dominance',dominance:100,years:1});
  w.spawns.length=0;
  w.start();
  const [middle,west,east]=w.ranking;
  middle.capitalCell=2;west.capitalCell=0;east.capitalCell=6;
  for(const cell of cells)cell.owner=(cell.id===0?west:cell.id===6?east:middle).id;
  for(const c of [middle,west,east])c.forces=[];
  w.refreshTerritory();
  for(const c of w.ranking)w.financeFounding(c);
  return {w,middle,west,east};
}

test('Both 1000 CE courts can play dominance. Timed Song is still the default.',()=>{
  const timed=createCampaign(atlas,config);
  assert.equal(timed.player.name,'North Song');
  assert.equal(timed.world.options.condition,'years');
  assert.equal(timed.next.remaining,12000);
  for(const [id,key,capital,provinces] of [['byzantium','byzantium','Constantinople',114],['song-dominance','song','Bianjing',38]]) {
    const game=createCampaign(atlas,config,'dynamic','first-age',25,id);
    const {world:w,player:p}=game;
    assert.equal(p.key,key);
    assert.equal(p.capital,capital);
    assert.equal(p.cells.length,provinces);
    assert.equal(w.options.dominance,20);
    assert.equal(w.options.condition,'dominance');
    assert.equal(w.playerId,p.id);
    assert.equal(game.next.remaining,undefined);
    assert.equal(game.next.type,'claim');
    assert.equal(game.next.id,w.strategy.claim(p,w.ranking).cell.id);
    assert.equal(game.next.focus,w.strategy.research(p));
    game.step(()=>w.spawns.splice(0));
    const result=game.result(true);
    assert.equal(result.realm,id);
    assert.equal(result.status,'ongoing');
    assert.equal(result.winner,null);
    assert(!Object.hasOwn(result,'years'));
    assert.equal(game.result(),null);
    assert(compare({...result,status:'won',month:3},{...result,status:'won',month:5})<0);
  }
});

test('Saved land campaigns belong to this release, with distinct courts and accurate verdicts',()=>{
  const saved=JSON.parse(read('optimiser/results.json'));
  const {version}=JSON.parse(read('optimiser/runtime.json'));
  assert.equal(saved.version,version);
  assert.equal(saved.dominanceRecordedVersion,version);
  assert(saved.runs.every(r=>r.years && !r.dominance));
  const seeds=[];
  for(const [realm,id,provinces] of [['byzantium',10,114],['song-dominance',47,38]]) {
    const rows=saved.dominanceRuns.filter(r=>r.realm===realm);
    const defaults=rows.filter(r=>r.seed==='first-age');
    assert.equal(new Set(defaults.map(r=>r.plan)).size,4);
    const dynamic=rows.filter(r=>r.plan==='dynamic');
    const names=new Set(dynamic.map(r=>r.seed));
    assert.equal(names.size,dynamic.length);
    assert.equal(names.size,20);
    seeds.push(names);
    for(const r of rows) {
      assert.equal(r.dominance,20);
      assert.equal(r.playerId,id);
      assert.equal(r.samples[0].provinces,provinces);
      assert.equal(r.samples.at(-1).month,r.month);
      assert.equal(r.samples.at(-1).share,r.share);
      assert.equal(r.status==='won',r.winner?.id===id);
      if(r.winner) assert(r.winner.condition==='dominance' && r.winner.share+1e-10>=20);
      if(r.status==='ongoing') {
        assert.equal(r.month,1200);
        assert.equal(r.winner,null);
      }
    }
    const demo=dynamic.find(r=>r.seed==='first-age-03');
    assert.equal(demo.status,'won');
    assert.equal(demo.month,realm==='byzantium'?966:545);
    assert.equal(demo.share.toFixed(2),realm==='byzantium'?'20.39':'20.09');
  }
  assert.deepEqual(seeds[0],seeds[1]);
});

test('Every 1000 CE founding court uses the shared land decisions when eligible',()=>{
  const seed='all-founders';
  const w=new Simulation(makeMap('earth',seed,atlas,1000),config,
    {seed,year:1000,map:'earth',settlement:'historical',condition:'dominance',dominance:20,count:0,years:1000});
  const ranked=w.ranking;
  assert.equal(ranked.length,117);
  assert.equal(w.playerId,null);
  const considered=new Set();
  const plan=w.strategy.dominanceIntent.bind(w.strategy);
  w.strategy.dominanceIntent=(c,others)=>{
    considered.add(c.id);
    return plan(c,others);
  };
  for(const court of ranked) {
    const rival=ranked.find(c=>c!==court);
    assert.equal(w.strategy.claim(court,ranked)?.cell.id,dominanceRoute(w,court,rival)?.id,court.name);
    const attack={defender:court.id,attacker:rival.id,contactAt:w.elapsed};
    assert.equal(w.strategy.peace(court,ranked,[attack]),attack,court.name);
    w.strategy.intent(court,ranked);
    const eligible=w.neighbors(court).size>0 && !(court.truceUntil>w.elapsed);
    assert.equal(considered.has(court.id),eligible,court.name);
  }
  assert(considered.size>0);
  w.strategy.dominanceIntent=()=>assert.fail('The land policy ran for another victory condition');
  for(const condition of ['years','conquest']) {
    w.options.condition=condition;
    for(const court of ranked) w.strategy.intent(court,ranked);
  }
});

test('All courts look through a small claim but take an immediate victory first',()=>{
  const cells=[{id:0,area:1,links:[2]},{id:1,area:6,links:[]},{id:2,area:100,links:[0]}];
  const w={cells,map:{landArea:500},options:{condition:'dominance',dominance:30},settlementFrontier:()=>[0,1],
    wartimeBudget:()=>({readiness:1,cover:2}),activeWars:()=>[],revolts:new Map(),elapsed:12};
  const strategy=new RealmStrategy(w);
  const c={id:1,landArea:94,stability:100,happiness:75,leader:{intelligence:80},posture:'balanced'};
  const ranked=[c,{id:2,landArea:52}];
  for(const key of ['byzantium','song','other',undefined]) {
    c.key=key;
    w.options.dominance=30;
    assert.equal(strategy.claim(c,ranked).cell.id,0);
    w.options.dominance=20;
    assert.equal(strategy.claim(c,ranked).cell.id,1);
    assert(dominanceRoute(w,c,ranked[1]).finishes);
  }
});

// The largest border cell is not always where the armies can meet.
function contest() {
  const c={id:1,key:'other',landArea:60,cells:[],leader:{people:65,warmongering:50},happiness:80,stability:180};
  const cells=Array.from({length:9},(_,id)=>({id,owner:id+2,area:id===8?40:5,links:[]}));
  const enemies=cells.map(cell=>({id:cell.owner,landArea:cell.id===8?40:75,cells:[cell,{area:70}]}));
  const neighbors=new Map(cells.map(cell=>[cell.owner,new Set([cell.id])]));
  const w={cells,map:{landArea:500},options:{condition:'dominance',dominance:20},elapsed:60,unclaimed:0,
    countries:new Map(enemies.map(e=>[e.id,e])),revolts:new Map(),neighbors:()=>neighbors,
    random:()=>assert.fail('Planning rolled a battle'),activeWars:()=>[],combatPower:()=>100,permitsWar:()=>true,
    attackChance:()=>.8,wartimeBudget:()=>({cover:2,readiness:1}),
    military:{proposal:(_,enemy)=>({edge:{defenderPost:enemy.cells[0].id},target:{size:500}}),
      plan:()=>new Map(),contactMonths:()=>3}};
  w.strategy=new RealmStrategy(w);
  return {w,c,enemies,ranked:[...enemies,c].sort((a,b)=>b.landArea-a.landArea)};
}

test('Winning crossings outrank six larger wars. An unreachable win or illegal war never counts.',()=>{
  const {w,c,enemies,ranked}=contest();
  const best=dominanceFront(w,c,ranked);
  assert.equal(best.enemy,enemies[8]);
  assert(best.finishes && best.candidates<=6);
  w.military.contactMonths=(_,e)=>e===enemies[8]?Infinity:2;
  assert(!dominanceFront(w,c,ranked).finishes);
  w.military.contactMonths=()=>2;
  w.permitsWar=(_,e)=>e!==enemies[8];
  assert(!dominanceFront(w,c,ranked).finishes);
  w.permitsWar=()=>false;
  assert.equal(w.strategy.intent(c,ranked),undefined);
});

test('A safer crossing can replace a poor first choice. A recovering court still sees a win.',()=>{
  const {w,c,enemies,ranked}=contest();
  w.permitsWar=(_,e)=>e!==enemies[8];
  w.attackChance=(_,size,e)=>e===enemies[1] ? .8 : .1;
  assert.equal(w.strategy.intent(c,ranked),enemies[1]);
  w.attackChance=()=>.1;
  assert.equal(w.strategy.intent(c,ranked),undefined);
  w.permitsWar=()=>true;
  w.wartimeBudget=()=>({readiness:.35,cover:.3});
  assert.equal(w.strategy.intent(c,ranked),enemies[8]);
  c.truceUntil=61;
  assert.equal(w.strategy.intent(c,ranked),undefined);
});

test('A ruler’s risk threshold, review delay and urgency apply without a faction preference',()=>{
  for(const key of ['song','byzantium','another',undefined]) {
    const {w,c,enemies,ranked}=contest();
    c.key=key;
    w.permitsWar=(_,e)=>e===enemies[0];
    w.attackChance=()=>.5;
    c.leader.warmongering=0;
    assert.equal(w.strategy.intent(c,ranked),undefined);
    w.attackChance=()=>.9;
    w.elapsed+=11;
    assert.equal(w.strategy.intent(c,ranked),undefined);
    w.elapsed++;
    assert.equal(w.strategy.intent(c,ranked),enemies[0]);
    w.attackChance=()=>.5;
    c.leader.warmongering=100;
    assert.equal(w.strategy.intent(c,ranked),enemies[0]);
    c.leader.warmongering=0;
    assert.equal(w.strategy.intent(c,ranked),undefined);
    w.elapsed++;
    ranked[0].landArea=90;
    assert.equal(w.strategy.intent(c,ranked),enemies[0]);
    c.happiness=30;
    c.stability=120;
    assert.equal(w.strategy.intent(c,ranked),undefined);
  }
});

test('A winning crossing can interrupt a review delay but cannot bypass a truce',()=>{
  const {w,c,enemies,ranked}=contest();
  w.permitsWar=(_,e)=>e!==enemies[8];
  w.attackChance=()=>.1;
  assert.equal(w.strategy.intent(c,ranked),undefined);
  w.elapsed++;
  w.permitsWar=()=>true;
  assert.equal(w.strategy.intent(c,ranked),enemies[8]);
  c.truceUntil=w.elapsed+1;
  assert.equal(w.strategy.intent(c,ranked),undefined);
  w.elapsed++;
  assert.equal(w.strategy.intent(c,ranked),enemies[8]);
});

test('Leaders still pursue land and reserve troops on a threatened or underfunded front',()=>{
  const {w,c,enemies}=contest();
  const ranked=[c,...enemies];
  c.landArea=80;
  w.permitsWar=(_,e)=>e!==enemies[8];
  assert(w.strategy.intent(c,ranked));
  w.unclaimed=1;w.settlementFrontier=()=>[1];
  assert.equal(w.strategy.intent(c,ranked),undefined);
  w.unclaimed=0;
  const war={attacker:c.id,defender:2};
  assert(!canAddFront(c,[war],{cover:.5,readiness:1}));
  assert(!canAddFront(c,[war],{cover:1,readiness:.6}));
  assert(canAddFront(c,[war],{cover:1,readiness:.9}));
  w.activeWars=()=>[{attacker:2,defender:c.id}];
  assert.equal(w.strategy.intent(c,ranked),undefined);
});

test('A breakaway realm has the same land policy from its first turn, including after renaming',()=>{
  const {w,middle}=lineWorld();
  assert(w.revolt(middle));
  w.foundRevolt(middle,w.revolts.get(middle.id));
  const rebel=w.countries.get(w.spawns.pop());
  const war={attacker:middle.id,defender:rebel.id,defenderPost:rebel.capitalCell};
  w.random=()=>assert.fail('Wrong peace policy');
  for (const label of [rebel.name,'Successor']) {
    rebel.name=label;
    assert.equal(w.strategy.peace(rebel,w.ranking,[war]),war);
  }
  assert.equal(w.canDeclare(rebel,middle),false);
});

test('Defend the capital, protect a fragile succession and leave a stalled offensive',()=>{
  const {w,middle:m,west}=lineWorld();
  w.elapsed=40;m.leader.deathAt=41;m.leader.charm=70;m.stability=100;
  const defend={attacker:west.id,defender:m.id,defenderPost:1};
  assert.equal(dominancePeace(w,m,[defend]),undefined);
  defend.defenderPost=m.capitalCell;
  assert.equal(dominancePeace(w,m,[defend]),defend);
  const attack={attacker:m.id,defender:west.id,defenderPost:0,started:10,balance:0,battles:0};
  assert.equal(dominancePeace(w,m,[attack]),attack);
  attack.battles=3;attack.balance=-3;attack.contactAt=41;
  assert.equal(dominancePeace(w,m,[attack]),undefined);
  w.revolts.set(m.id,{critical:true});
  assert.equal(dominancePeace(w,m,[attack]),attack);
});

test('Cached supply geography tracks live soldiers and population and expires after a transfer',()=>{
  const {w,middle:m,west}=lineWorld();
  const military=w.military;
  const region=military.supply(m).byCell.get(3);
  const force={at:1,size:400};
  const estimate=()=>military.supplyExposure(region,3,{size:force.size,forces:[force]});
  for(const c of m.cells)c.population=1000;
  assert.equal(estimate(),200);
  const split=military.splitAt(region,3);
  force.size=300;
  assert.equal(estimate(),100);
  w.cells[1].population=5000;
  assert.equal(estimate(),0);
  force.at=5;
  assert.equal(estimate(),100);
  assert.equal(military.splitAt(region,3),split);
  w.cells[1].owner=west.id;
  w.refreshTerritory();
  assert.notEqual(military.supply(m).byCell.get(3),region);
});
