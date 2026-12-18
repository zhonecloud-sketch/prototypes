import './rust-preload.mjs';
import assert from 'node:assert/strict';
import scenarios from '../config/scenarios.json' with {type:'json'};
import terrains from '../config/province-terrain.json' with {type:'json'};
import ai from '../config/ai-config.json' with {type:'json'};
import {Game,createCampaign,validateSave} from '../mjs/strategy.mjs';
import {addFrontiers,passes,expeditions,expeditionRoutes,tradePartners,HAN_COUNT,powerCount,
 invasionBlock,cityCount} from '../mjs/frontiers.mjs';
import {campaignReports} from '../mjs/realm/reports.mjs';
import {campaignPalette} from '../mjs/realm/powers.mjs';
import {provinceDirection} from '../mjs/geography.mjs';
import {placementCells} from '../mjs/battle.mjs';
import {aiGovernance} from '../mjs/ai-governance.mjs';
import {createCustomRuler} from '../mjs/campaign-completion.mjs';

const load=s=>validateSave(JSON.parse(JSON.stringify(s)),scenarios,terrains);
function start(scenario=scenarios[0],id=5){
 const s=addFrontiers(createCampaign(scenario,[id]));
 s.settings.battleView='all';
 const g=new Game(s,{ai},terrains);
 g.normalize();
 s.monthlyReview=null;
 return g;
}
// Compare the actual swatches in CIELAB (sRGB, D65). Reserve wider
// separation for courts with a shared border at the start of any scenario.
function lab(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255)
  .map(v=>v<.04045?v/12.92:((v+.055)/1.055)**2.4);
 const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
 const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047);
 const y=f(.2126729*r+.7151522*g+.072175*b);
 const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
 return [116*y-16,500*(x-y),200*(y-z)];
}
const colours=campaignPalette.map(lab);
const delta=(i,j)=>Math.hypot(...colours[i].map((n,k)=>n-colours[j][k]));
assert.equal(colours.length,powerCount);
for(let i=0;i<powerCount;i++)for(let j=0;j<i;j++)assert(delta(i,j)>30);
assert.equal(cityCount,53);
for(const scenario of scenarios){
 const g=start(scenario,scenario.provinces.find(p=>p.owner!==255).owner);
 assert.equal(scenario.provinces.length,HAN_COUNT);
 assert.equal(g.s.provinces.length,cityCount);
 assert.equal(expeditions(g.s).length,6);
 const s=load(g.s);
 assert.equal(addFrontiers(s).officers.length,g.s.officers.length);
 for(const p of s.provinces){
  assert.equal(p.neighbors.length,new Set(p.neighbors).size);
  for(const id of p.neighbors){
   const q=s.provinces[id-1];
   assert(q.neighbors.includes(p.id));
   if(q.owner!==p.owner&&![p.owner,q.owner].includes(255))assert(delta(p.owner,q.owner)>40);
  }
 }
}
{
 const scenario=structuredClone(scenarios[0]);
 const province=scenario.provinces.find(p=>p.owner===255).id;
 const id=createCustomRuler(scenario,{province,name:'Aster',follower:'Jun',age:30,
  sex:'female',int:85,war:70,charm:85});
 const old=load(new Game(createCampaign(scenario,[id]),{},terrains).s);
 const s=load(addFrontiers(old));
 assert.deepEqual(s.officers.slice(255,258).map(o=>o.name),['Aster','Jun','An Rui']);
 assert.equal(s.provinces[41].governor,257);
 s.frontiers.offset=-1;
 assert.throws(()=>load(s),/frontier/);
}
console.log('PASS six expanded scenarios, reciprocal links, power colours and legacy custom saves');

{
 const g=start();
 for(const [a,b] of passes.flatMap(([a,b])=>[[a,b],[b,a]])){
  const from=g.province(a),to=g.province(b);
  const battle={target:b,terrain:g.terrains[b-1],entryDirection:provinceDirection(to,from),
   units:[],fire:{}};
  assert(placementCells(battle,'attack').length>=5,a+' to '+b+' attacker zone');
  assert(placementCells(battle,'defend').length>=10,a+' to '+b+' defender zone');
 }
 const routes=expeditionRoutes(g.s);
 assert.deepEqual(routes.get(43).map(p=>p.id),[14,43]);
 assert.equal(routes.get(42).length,3);
 assert.equal(routes.size,cityCount);
 const args={province:14,target:43,officer:69,food:5000};
 assert.throws(()=>g.invade({...args,province:15,target:42}));
 assert.throws(()=>g.invade({...args,target:42}),/adjacent/);
 g.province(14).neighbors.push(42);
 assert.throws(()=>g.invade({...args,target:42}),/adjacent/);
 assert(!tradePartners(g,g.province(14)).some(p=>p.id===42));
 g.province(42).neighbors.push(14);
 g.s=load(g.s);
 assert(!g.province(14).neighbors.includes(42));
 g.ruler().alliances.push(16);
 assert.throws(()=>g.invade(args),/alliance/);
 g.ruler().alliances=[];
 assert.equal(invasionBlock(g,g.province(14),g.province(43)),null);
 g.invade(args);
 assert.equal(load(g.s).battle.target,43);
 g.s.battle.outcome={winner:'attack',reason:'victory'};
 g.resolveBattle();
 assert.equal(load(g.s).provinces[42].owner,5);
 assert.equal(expeditions(g.s)[0].held,1);
 assert.deepEqual(expeditionRoutes(g.s).get(42).map(p=>p.id),[43,42]);
 assert.equal(expeditions(g.s)[0].complete,false);
}
console.log('PASS both directions of every pass, invasion restrictions, capture and battle reload');

{
 const g=start(),p=g.province(14),q=g.province(43);
 const gold=p.gold+q.gold,food=p.food+q.food,relation=g.ruler().relations[q.owner];
 const args={province:14,target:43,officer:69};
 assert.throws(()=>g.execute('caravan',{...args,target:42}),/linked/);
 g.execute('caravan',args);
 assert.equal(p.gold+q.gold,gold);
 assert.equal(p.food+q.food,food);
 assert.equal(q.food,20000);
 assert.equal(q.gold,490);
 assert(g.officer(69).acted);
 assert.equal(g.ruler().relations[q.owner],relation-3);
 assert.equal(g.ruler(q.owner).relations[p.owner],relation-3);
 assert.equal(load(g.s).provinces[13].lastCaravan,g.s.turn);
 assert.throws(()=>g.execute('caravan',{...args,officer:84}),/linked/);
 const location=campaignReports(g).find(r=>r.text.startsWith('Dong Zhuo took'));
 assert.equal(location.province,10);
 assert.equal(g.province(location.province).name,'Luoyang');
 assert.equal(campaignReports(g).filter(r=>r.text.includes('bought 1,000 rice')).length,1);
}
{
 const g=start();
 g.s.player=17;
 assert(aiGovernance(g));
 assert.equal(g.province(45).lastCaravan,g.s.turn);
 assert.equal(g.province(46).food,43000);
}
for(const seed of [189,190]){
 const g=start();
 g.s.player=18;
 g.s.ai={intelligence:90,aggression:100};
 g.s.seed=seed;
 for(const p of g.s.provinces)p.lastCaravan=g.s.turn;
 for(const id of g.province(45).officers)g.officer(id).soldiers=200;
 assert(aiGovernance(g));
 if(seed===189){
  assert.equal(g.s.journey.args.target,17);
  assert.equal(g.s.journey.args.mode,'alliance');
 }else{
  assert.equal(g.s.battle.source,46);
  assert.equal(g.s.battle.target,45);
 }
 load(g.s);
}
console.log('PASS local trade, report locations, AI shipments, alliance missions and war');

{
 const g=start();
 g.s.seed=190;
 // Resolve two controlled victories, with an officer left behind in Yixun.
 for(const [province,target,officers] of [[14,43,[69,84]],[43,42,[84]]]){
  for(const id of officers)g.officer(id).acted=false;
  g.execute('attack',{province,target,officers,food:3500,gold:150});
  g.s.battle.outcome={winner:'attack',reason:'victory'};
  g.resolveBattle();
  g.acknowledgeTriumph();
  for(const c of [...g.s.captiveDecisions])g.decideCaptive(c.officer,'free');
  if(g.s.spoils.length)g.decideSpoils('protect',g.province(target).governor);
  g.s=load(g.s);
  assert.equal(g.province(target).owner,5);
  assert.equal(expeditions(g.s)[0].complete,target===42);
 }
 assert(campaignReports(g).some(r=>r.event.title==='Shanshan secured'));
 // Exercise the end conditions independently of further battles.
 assert(!g.s.campaignEnded);
 g.province(43).owner=16;
 g.reconcileControl();
 assert(expeditions(g.s)[0].complete);
 assert.equal(g.s.frontiers.completed.length,1);
 for(const p of g.s.provinces.slice(0,HAN_COUNT))p.owner=5;
 g.reconcileControl();
 assert.equal(g.s.victor,5);
 assert(g.s.campaignEnded);
}
console.log('PASS optional expedition recorded once and 41-province victory preserved');
