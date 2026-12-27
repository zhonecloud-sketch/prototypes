// Engine, save, and decision boundary checks. Run with Node.js.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const AI=require('../council.js'), E=require('../engine.js'), W=require('../world.js');
const plain=value=>JSON.parse(JSON.stringify(value));
const aiSource=fs.readFileSync(require.resolve('../council.js'),'utf8');
assert(!/\bseed\b|Math\.random|structuredClone|HanEngine|\brequire\s*\(|\.step\s*\(/.test(aiSource));
const calls={};
for (const method of ['review','tactics','reply','canMarch','approach','join','divide']) {
  const original=AI[method];
  calls[method]=0;
  AI[method]=(...args)=>{
    // No state object, scheduled review day, random generator or game identifier.
    if (calls[method]++<100) assert(!/"(seed|next|random|gameNumber|factions|forces|events)"\s*:/.test(JSON.stringify(args)));
    return original(...args);
  };
}
const allNames=new Set(['Liu Cong','Yuan Shang','Gongsun Yuan','Cao Fang','Sun Liang']);
for (const [i,scenario] of W.scenarios.entries()) {
  const s=E.create(W,i,-1,1357);
  assert.equal(s.ai,'dynamic');
  const alive=s.factions.filter(f=>f.cities);
  const histories=alive.map(f=>f.council.history);
  assert.equal(new Set(histories).size,alive.length);
  for (const f of alive) allNames.add(f.ruler);
  E.step(s,365);
  assert(!s.pending && s.day===365);
  const restored=plain(s);
  E.restoreRelations(restored);
  E.step(s,180); E.step(restored,180);
  assert.deepEqual(plain(s),plain(restored),scenario.name+' changed across a save');
  assert.equal(s.factions.reduce((n,g)=>n+g.cities,0),98);
  for (const f of s.factions.filter(g=>g.cities)) {
    assert.equal(f.council.ruler,f.ruler);
    assert(f.council.changes>0);
  }
}
assert.equal(new Set([...allNames].map(k=>AI.profile(k).style)).size,allNames.size);
assert([...allNames].every(k=>AI.profile(k).style!=='Pragmatist'));
assert(['review','tactics','reply','canMarch'].every(k=>calls[k]>0));
console.log('Checked all six scenarios, '+allNames.size+' profiles and saved campaigns.',calls);

const legacy=E.create(W,0,-1,208,{ai:'classic'});
delete legacy.ai;
E.restoreRelations(legacy);
assert.equal(legacy.ai,'classic');
assert(legacy.factions.every(g=>!g.council));
assert.throws(()=>E.create(W,0,-1,208,{ai:99}),RangeError);

const human=E.create(W,0,2,208);
human.autoBattle=false;
human.autoDiplomacy=false;
assert(E.set(human,{policy:'prosperity',research:'roads',doctrine:'reserve'}));
let answered=0,fought=0;
while (!human.result && human.day<540) {
  E.step(human,Math.min(30,540-human.day));
  while (human.pending) {
    const q=human.pending;
    if (q.kind==='report') assert(E.resumeReport(human));
    else if (q.kind==='battle') {
      assert(!E.switchRuler(human,-1));
      assert(q.options.includes(q.recommended));
      assert(E.resolveBattle(human,q.recommended));fought++;
    } else {assert(E.resolveOffer(human,q.recommended));answered++;}
  }
}
assert(answered && fought);
assert(!human.factions[2].council);
assert.equal(human.factions[2].policy,'prosperity');
assert.equal(human.factions[2].doctrine,'reserve');
assert(E.switchRuler(human,-1));
E.step(human,10);
assert(human.factions[2].council);
assert(E.switchRuler(human,2));
assert(!E.dynamic(human,human.factions[2]));

const duel=E.create(W,0,-1,208,{ai:1});
assert.deepEqual(duel.factions.filter(g=>g.council).map(g=>g.id),[1]);
E.step(duel,5489);
const m=duel.factions[1].council;
assert.equal(m.ruler,'Liu Bei');assert(Object.keys(m.history).length);
E.step(duel,1);
assert.equal(duel.factions[1].council.ruler,'Liu Shan');
assert.equal(m.history,duel.factions[1].council.history);
assert.notEqual(AI.profile(m.ruler),AI.profile('Liu Shan'));
console.log('Checked human orders, prompts, control changes, legacy saves, mixed mode and succession.');

// Simulate an exposed border. A recent defeat should divert the next muster.
// After the cooldown, the same strong approach becomes attractive again.
const edge={men:8000,guard:1200,food:190,gold:100,loyalty:82,commander:true,fort:65,support:2};
const rival={cities:5,troops:18000,relation:-40,stance:'auto',edges:[edge]};
const view={day:1200,ruler:'Ma Teng',required:66,cities:1,troops:12000,farmers:80000,
  levels:{agriculture:1,roads:0,arms:0},rivals:[{...rival,id:0},{...rival,id:1,edges:[{...edge,guard:3400}]}]};
const brain=AI.memory(view.ruler,view.day);
assert.equal(AI.review(view,brain).target,0);
AI.record(brain,view.day,0,'retreat',5);
assert.equal(AI.review({...view,day:1205},brain).target,1);
assert.equal(AI.review({...view,day:1500},brain).target,0);
assert.equal(AI.review({...view,lean:true},brain).policy,'prosperity');
assert.equal(AI.review({...view,cities:66},brain).posture,'hold');
assert.equal(AI.tactics({ruler:'Liu Bei',attacking:true,mine:2100,needed:2000}),'rush');
assert.equal(AI.tactics({ruler:'Liu Bei',attacking:true,mine:900,needed:2000,relief:true}),'withdraw');
console.log('Checked small courts, memory, recovery, supply shortages, victories and battle responses.');

// The same general is less likely to stay loyal when a weaker heir inherits.
// The succession loss uses ability, personal ties and conditions at the post.
const rated=(name,ability)=>({name,command:ability,governance:ability,loyalty:90});
const general=rated('Officer',84), average=rated('Founder',70), weak=rated('Child',45);
const loss=(heir,o=general)=>E.successionLoss(average,heir,o,{},70,12);
assert(loss(weak)>loss(rated('Peer',70)));
assert(loss(rated('Peer',70))>0);
assert(loss(weak)>loss(weak,{...general,name:'Child sibling'}));
const proposal={ruler:'Sun Quan',cities:15,troops:50000,enemyTroops:85000,partnerTroops:47000,
  enemyCities:48,required:66,allies:true};
assert(AI.join(proposal));
for (const veto of ['short','truce','partnerWar','alliedEnemy','betrayed','unsafe'])
  assert(!AI.join({...proposal,[veto]:true}));
const assignments=AI.divide([{to:1,value:6},{to:2,value:4}],[{to:1,value:5}]);
assert.equal(assignments.left,2);
assert.equal(assignments.right,1);
assert(!AI.divide([{to:1,value:5}],[{to:1,value:5}]));
const columns=AI.fronts([{from:1,to:7,enemy:2,score:10,viable:true},
  {from:1,to:8,enemy:3,score:9,viable:true},{from:2,to:7,enemy:2,score:9,viable:true},
  {from:2,to:8,enemy:2,score:8,viable:true},{from:3,to:9,enemy:3,score:4,viable:true}],2);
assert.deepEqual(columns.map(v=>v.to),[7,9]);
const challenger=AI.review({...view,cities:30,rivals:[{...rival,id:0},
  {...rival,id:1,cities:66,streak:60,edges:[{...edge,guard:3800}]}]},AI.memory(view.ruler,0));
assert.equal(challenger.target,1);
console.log('Checked succession risk, coalition vetoes, independent bases and interruption of a mandate.');

// The same post changes hands twice. Returning to the old high does not
// count as progress. A fresh district or a major loss resets the goal.
const deadlock=AI.memory(view.ruler,1200);
const flank={...view,cities:20,troops:65000,farmers:340000,rivals:[
  {...rival,id:0,cities:18,troops:51000,war:true,outgoing:true},
  {...rival,id:1,cities:5,edges:[{...edge,guard:3400}]}]};
assert.equal(AI.review({...flank},deadlock).target,0);
AI.record(deadlock,1400,0,'loss',7);
AI.review({...flank,cities:19,day:1400},deadlock);
AI.record(deadlock,1500,0,'capture',7);
assert.equal(deadlock.posts[7].exchanges,2);
assert.equal(AI.review({...flank,day:1500},deadlock).target,0);
assert.equal(deadlock.progress,1200);
assert.equal(AI.review({...flank,day:1561},deadlock).target,1);
AI.review({...flank,cities:21,day:1600},deadlock);
assert.equal(deadlock.progress,1600);
AI.review({...flank,cities:12,day:1605},deadlock);
assert.equal(deadlock.best,12);
assert.equal(deadlock.progress,1605);
const post={day:510,post:{day:500,exchanges:3},guard:500,men:3600,travel:25,hostile:7000,
  support:1,reinforce:false,relief:false,ready:true,urgent:false};
assert(AI.approach(post)<AI.approach({...post,post:null}));
assert(AI.approach(post)<AI.approach({...post,reinforce:true}));
assert.equal(AI.approach({...post,urgent:true}),AI.approach({...post,post:null}));
const siege={ruler:'Liu Bei',men:9000,guard:4100,fort:70,cityDays:300,gap:10,capacity:27000,
  exposed:true,relief:false};
assert(!AI.canMarch(siege));
assert(AI.canMarch({...siege,urgent:true}));
assert.equal(AI.divide([{to:1,value:6,travel:8},{to:2,value:6,travel:38}],
  [{to:3,value:7,travel:40}]).left,2);
console.log('Checked recaptures, weak flanks, supply routes, siege risk and urgent attacks.');

// Check the planned routes at signing, before a district can change hands.
const exercise=E.create(W,0,-1,77), counts={};
E.watch(exercise,(k,i,n)=>{
  counts[k]=(counts[k]||0)+n;
  if (k!=='plans') return;
  const first=exercise.factions[i], second=exercise.factions[first.joint.partner];
  const travel=[first,second].map(g=>{
    const j=g.joint, a=exercise.cities[j.from], b=exercise.cities[j.objective];
    assert.equal(a.owner,g.id);
    assert.equal(b.owner,j.enemy);
    assert(a.near.includes(b.id));
    return E.duration(g,a,b);
  });
  const urgent=exercise.factions[first.joint.enemy].holdDays>0;
  for (const [index,{joint:j}] of [first,second].entries()) {
    assert.equal(j.start,j.day+(urgent?0:14+Math.min(25,Math.max(...travel)-travel[index])));
    assert.equal(j.until,j.day+(urgent?89:119));
  }
});
let savedAlliance=false;
while(!exercise.result && exercise.day<10800 && !(savedAlliance && counts.combined && counts.separate)) {
  E.step(exercise,30);
  const pair=exercise.factions.find(f=>E.jointOrder(exercise,f));
  if (pair && !savedAlliance) {
    const j=pair.joint,partner=exercise.factions[j.partner];
    assert.equal(partner.joint.enemy,j.enemy);
    assert.notEqual(partner.joint.objective,j.objective);
    assert(pair.pacts.includes(partner.id) || pair.allies.includes(partner.id));
    const changed=plain(exercise);
    E.restoreRelations(changed);
    assert.deepEqual(E.jointOrder(changed,changed.factions[pair.id]),j);
    assert(E.switchRuler(changed,pair.id));
    assert(!E.jointOrder(changed,changed.factions[partner.id]));
    savedAlliance=true;
  }
}
assert(savedAlliance && counts.plans && counts.combined && counts.separate);
assert(Object.values(calls).every(n=>n>0));

// Hold the board still to isolate dispatch gates on an actual pair of
// routes. A readiness check must not spend supplies or advance the game.
{
  const board=E.create(W,0,-1,123);
  E.step(board,1470);
  const first=board.factions.find(f=>E.jointOrder(board,f));
  assert(first);
  const j=first.joint, partner=board.factions[j.partner];
  const base=board.cities[j.from], other=board.cities[partner.joint.from];
  assert.equal(first.camp,j.from);
  assert(j.start<partner.joint.start);
  const check=()=>{
    const before=JSON.stringify(board);
    const result=E.readiness(board,base);
    assert.equal(JSON.stringify(board),before);
    assert.equal(result.target.id,j.objective);
    return result;
  };
  assert.match(check().reason,/allied muster/);
  board.day=j.start;
  assert(check().ready);
  const oldSave=plain(board);
  for (const g of oldSave.factions) {
    if (g.joint) delete g.joint.from;
    if (!g.council) continue;
    delete g.council.posts;
    delete g.council.progress;
    delete g.council.best;
  }
  E.restoreRelations(oldSave);
  E.step(oldSave,10);
  assert(Number.isFinite(oldSave.factions[first.id].council.best));
  other.food=0;
  assert.match(check().reason,/allied army/);
  board.day=j.day+49;
  assert(!check().ready);
  board.day++;
  assert(check().ready);
  board.day=j.until+1;
  assert(!E.jointOrder(board,first));
}
console.log('Checked the allied supply gate, its deadline and earlier joint campaign saves.');

// Exercise succession in a separate campaign with an independent court.
const province=E.create(W,0,-1,88);
let savedRebel=false;
while(!province.result && province.day<10800 && !savedRebel) {
  E.step(province,30);
  if (province.day===180) {
    const f=province.factions[6];
    assert.equal(f.succession.heir,'Liu Cong');
    assert.equal(f.officers[0].loyalty,100);
    assert(f.succession.losses.length>5 && f.succession.losses.every(r=>r.lost>0));
  }
  const rebel=province.factions.find(f=>f.parent!=null && f.cities);
  if (rebel && !savedRebel) {
    assert.equal(rebel.officers[0].name,rebel.ruler);
    assert.equal(province.cities[rebel.capital].owner,rebel.id);
    assert(!province.factions[rebel.parent].officers.some(o=>o.name===rebel.ruler));
    for(const g of province.factions) {
      assert.equal(g.relations.length,province.factions.length);
      assert.equal(g.stances.length,province.factions.length);
    }
    const restored=plain(province);
    E.restoreRelations(restored);
    assert.equal(restored.factions[rebel.id].council.ruler,rebel.ruler);
    assert(E.switchRuler(restored,rebel.id));
    E.step(restored,20);
    assert.equal(restored.player,rebel.id);
    assert.equal(restored.factions.reduce((n,g)=>n+g.cities,0),98);
    savedRebel=true;
  }
}
assert(savedRebel);
console.log('Checked joint attacks, overlapping campaigns against different rivals and control of an independent court.');

// In the 228 scenario, the same hostile minister can be sent to the
// front or remain at the palace. Only the latter can seize the throne.
for (const campaign of [3,6]) {
  const state=E.create(W,5,-1,campaign), f=state.factions[0];
  const minister=f.officers.find(o=>o.name==='Sima Yi');
  for (const o of f.officers) o.loyalty=100;
  minister.city=f.capital;
  minister.loyalty=5;
  state.cities[f.capital].rewardLimit=0;
  state.day=(239-state.year)*360-61;
  // Keep the minister at the seat on the day of succession. The new
  // ruler can commission officers again during the 30-day review.
  for (const c of state.cities) if (c.owner===f.id && c.id!==f.capital) c.role='Guard';
  f.next=state.day+60;
  E.step(state,1);
  assert.equal(minister.city,f.capital);
  assert.equal(f.ruler,'Cao Fang');
  assert.equal(f.succession.outcome,'pending');
  assert(minister.loyalty<5);
  const saved=plain(state);
  E.restoreRelations(saved);
  E.step(state,30); E.step(saved,30);
  assert.deepEqual(plain(state),plain(saved));
  assert.equal(state.day,f.succession.review);
  if (campaign===3) {
    assert.notEqual(minister.force,null);
    assert.notEqual(f.usurper,'Sima Yi');
    assert.equal(f.ruler,'Cao Fang');
    continue;
  }
  assert.equal(minister.city,f.capital);
  assert.equal(f.usurper,'Sima Yi');
  assert.equal(f.officers[0].name,f.usurper);
  assert.equal(f.officers[0].loyalty,100);
  assert.equal(f.ruler,f.council.ruler);
  assert(!f.officers.some(o=>o.name==='Cao Fang'));
  assert.equal(f.succession.outcome,'coup');
}
console.log('Checked a contested succession, save during review and change of dynasty.');

if (process.argv[2]) {
  const original=require(path.resolve(process.argv[2]));
  for (const [i,player,n] of [[0,-1,5489],[1,-1,800],[3,2,720]]) {
    const before=original.create(W,i,player,208,{ai:'classic'});
    const after=E.create(W,i,player,208,{ai:'classic',legacySuccession:!original.successionLoss});
    original.step(before,n);E.step(after,n);delete before.ai;delete after.ai;delete after.legacySuccession;
    assert.deepEqual(plain(after),plain(before),'Classic outcome differs from reference');
  }
  console.log('Classic matches the supplied reference engine in three reference games.');
}
