'use strict';
// Run with node attk3/tests/campaign.cjs. No packages or browser required.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const E=require('../engine.js'), W=require('../world.js'), V=require('../voyages.js');
const city=(s,name)=>s.cities.find(c=>c.name===name);
const copy=s=>JSON.parse(JSON.stringify(s));

function openings(){
  assert.deepEqual(W.scenarios.map(o=>o.year),[208,200,211,216,222,228]);
  const faces=new Set();
  for (const [index,opening] of W.scenarios.entries()){
    const s=E.create(W,index,0,208);
    assert.equal(s.year,opening.year);
    assert.equal(s.cities.filter(c=>c.core).length,41);
    assert.equal(s.cities.length,98);
    const names=new Set();
    for(const f of s.factions){
      assert.equal(s.cities[f.capital].owner,f.id);
      assert.equal(f.officers[0].name,f.ruler);
      for(const o of f.officers){
        assert(!names.has(o.name),o.name);
        names.add(o.name);
        assert.equal(s.cities[o.city].owner,f.id,o.name);
        assert(W.portraits.has(o.name),o.name);
        faces.add(o.name);
      }
    }
    const ruler=name=>s.factions[city(s,name).owner].ruler;
    const patron=name=>s.factions.find(f=>f.officers.some(o=>o.name===name)).ruler;
    switch (s.year) {
      case 200:
        assert.equal(ruler('Ye'),'Yuan Shao');
        assert.equal(patron('Liu Bei'),'Yuan Shao');
        assert.equal(patron('Guan Yu'),'Cao Cao');
        assert.equal(ruler('Wu'),'Sun Ce');
        assert.equal(E.unification(s,1).name,'Wu');
        break;
      case 211:
        assert.equal(ruler('Huaili'),'Ma Chao');
        assert.equal(ruler('Chengdu'),'Liu Zhang');
        assert.equal(ruler('Jiangling'),'Liu Bei');
        break;
      case 216:
        assert.equal(ruler('Nanzheng'),'Cao Cao');
        assert.equal(ruler('Chengdu'),'Liu Bei');
        assert.equal(ruler('Linxiang'),'Sun Quan');
        break;
      case 222:
        assert.equal(ruler('Luoyang'),'Cao Pi');
        assert.equal(ruler('Nanzheng'),'Liu Bei');
        assert.equal(ruler('Yiling'),'Sun Quan');
        break;
      case 228:
        assert.equal(patron('Jiang Wei'),'Cao Rui');
        assert.equal(patron('Zhuge Liang'),'Liu Shan');
        assert.equal(ruler('Longbian'),'Sun Quan');
        break;
    }
    const routes=V.corridors(s);
    for(const id of [1,5]){
      const [a,b]=routes[id].stops;
      assert.deepEqual([a.name,b.name],['Jicheng','Yunwu']);
      assert(a.near.includes(b.id)&&b.near.includes(a.id));
    }
    E.step(s,83);
    const saved=copy(s);
    E.restoreRelations(saved);
    E.step(saved,300);
    E.step(s,300);
    assert.deepEqual(copy(saved),copy(s));
  }
  for (const name of ['Cao Fang','Sun Liang','Gongsun Yuan'])assert(W.portraits.has(name));
  assert.equal(W.portraits.size,200);
  assert.deepEqual([...W.portraits.values()].sort((a,b)=>a-b),Array.from({length:200},(_,i)=>i));
  for(const asset of ['unification',...Array.from({length:8},(_,i)=>'portraits/officers-'+i)]){
    const bytes=fs.readFileSync(path.join(__dirname,'..',asset+'.webp'));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
  }
  for(const count of [62,74]){
    const legacy=copy(W.cities.slice(0,count));
    W.markHeartland(legacy);
    assert.equal(legacy.filter(c=>c.core).length,41);
  }
  console.log('Six openings, save replay, routes and portraits passed for '+faces.size+' opening characters.');
}

// Rebuild the visible food, population and garrison figures. Unknown leadership,
// policies and enemy strengths are deliberately favourable to both offensives.
function lateEmpire(){
  const s=E.create(W,0,0,14), f=s.factions[0], get=name=>city(s,name);
  s.day=13701;s.mandate=0;s.required=98;
  for(const c of s.cities){
    if((c.id<=76 && c.name!=='Jicheng') || c.name==='Orkhon valley') {
      Object.assign(c,{owner:0,troops:2100,farmers:60000,children:0,farmland:60000,
        food:40000,gold:2800,training:87,weapons:2100});
    }
  }
  get('Jicheng').owner=10;
  f.levels={roads:3,agriculture:3,arms:3};
  f.ruler=f.officers[0].name='Cao Fang';
  const a=get('Chaoxian'),b=get('Huaili');
  Object.assign(a,{food:14593,gold:563,loyalty:47,troops:26160,farmers:17726,children:250,farmland:8417,weapons:23099});
  Object.assign(b,{food:64700,gold:1050,loyalty:89,troops:21075,farmers:134949,children:9042,farmland:65000,weapons:18313});
  get('Guya').troops=6000;get('Jicheng').troops=3600;
  const ages=(total,n)=>Array.from({length:n},(_,i)=>Math.floor(total/n)+(i<total%n?1:0));
  for(const c of s.cities){
    c.ages=[...ages(c.children,10),...ages(c.farmers,40)];
    c.service=ages(c.troops,32);
    c.population=c.farmers+c.children+c.troops;
  }
  for(const g of s.factions) {
    g.next=s.day+5000;
    const capital=s.cities.find(c=>c.owner===g.id);
    if(g.id!==0) for(const o of g.officers)o.city=capital?.id??-1;
    g.allies=[];g.pacts=[];g.wars=[];g.relations.fill(0);
  }
  f.officers[5].city=a.id;f.officers[6].city=b.id;
  E.tally(s);
  E.set(s,{rival:16,stance:'war',target:16});
  E.set(s,{rival:10,stance:'war'});
  Object.assign(f,{next:s.day+1,camp:a.id,objective:get('Guya').id,opponent:16,reviewDay:s.day+136,readyDay:s.day});
  E.refreshDeployment(s);
  assert.equal(f.cities,77);
  assert.deepEqual([a.role,b.role],['Muster','Watch']);
  assert.deepEqual([E.rationDays(a),E.rationDays(b)],[83,139]);
  const before=copy(s);
  assert.match(E.readiness(s,a).reason,/121 days/);
  assert(E.readiness(s,b).ready);
  assert.deepEqual(copy(s),before,'Opening a report must never issue orders or consume randomness');
  const stock=b.food;
  b.food=120*E.dailyGrain(b);
  assert.equal(E.readiness(s,b).ready,false);
  b.food=121*E.dailyGrain(b);
  assert(E.readiness(s,b).ready);
  b.food=stock;
  E.step(s,1);
  const train=s.forces.find(u=>u.destination===a.id && u.kind==='supply');
  assert(train&&train.food>0);
  assert(a.food<14593,'Cargo must travel before it can be spent');
  assert(!s.forces.some(u=>u.from===a.id&&u.troops));
  assert(s.forces.some(u=>u.from===b.id&&u.kind==='attack'&&u.to===get('Jicheng').id));
  E.step(s,train.arrival-s.day);
  assert(E.rationDays(a)>120);
  E.step(s,8);
  assert(s.forces.some(u=>u.from===a.id&&u.kind==='attack'&&u.to===get('Guya').id));
  console.log('Chaoxian resupply and Huaili independent march passed.');
}

function siege(){
  const s=E.create(W,0,-1,208);
  s.historical=false;
  for(const f of s.factions)f.next=10000;
  for(const c of s.cities)c.lastSupply=1000;
  const a=city(s,'Chaisang'),b=city(s,'Xiakou'),men=16000;
  const sources=[a,city(s,'Nanchang')];
  for (const c of sources) {
    Object.assign(c,{troops:1000,weapons:1000,gold:3000,quota:1000,lastSupply:-45});
    c.food=E.dailyGrain(c)*91+9000;
  }
  Object.assign(b,{troops:10000,weapons:10000,fort:50});
  b.food=180*E.dailyGrain(b);
  const u={id:++s.serial,owner:a.owner,enemy:b.owner,from:a.id,to:b.id,kind:'attack',phase:'march',
    troops:men,origin:men,weapons:men,food:men*(1+1.35*68)/200,gold:120,training:90,started:0,duration:1,
    progress:0,leader:'Field captain',command:96,morale:90,expedition:true};
  s.forces.push(u);
  E.step(s,1);
  const trains=s.forces.filter(x=>x.campId===u.id);
  assert.equal(trains.length,2);
  for(const c of sources){
    const train=trains.find(t=>t.from===c.id);
    assert(train.food>0 && train.food<=9000);
    assert(Math.abs(c.food+train.food-9000-90*E.dailyGrain(c))<1e-6);
  }
  const atGate=u.food;
  const days=Math.max(...trains.map(t=>t.arrival))-s.day;
  E.step(s,days);
  assert.equal(s.forces.filter(x=>x.campId===u.id).length,0);
  assert.equal(s.events.filter(e=>e.text.includes('reach the siege camp at Xiakou')).length,2);
  assert(Math.abs(u.food-(atGate+trains[0].food+trains[1].food-days*E.dailyGrain(u)))<1e-6);
  console.log('Two real siege convoys and their grain balances passed.');
}

function supplyAtGates(){
  // The same 14-day road can reach a rushing army with 18 days of food,
  // but cannot provision a siege party with only 13 days remaining.
  for(const plan of ['rush','reserve','siege']){
    const s=E.create(W,0,-1,208);
    s.historical=false;
    for(const f of s.factions)f.next=900;
    for(const c of s.cities)c.lastSupply=1000;
    const a=city(s,'Chaisang'),b=city(s,'Xiakou'),men=24000;
    Object.assign(a,{troops:700,weapons:700,gold:3000,lastSupply:-50,food:90000});
    Object.assign(b,{troops:20000,weapons:20000,food:30000,fort:85});
    const u={id:++s.serial,owner:a.owner,enemy:b.owner,from:a.id,to:b.id,kind:'attack',phase:'battle',
      troops:men,origin:men,weapons:men,food:men*19/200,gold:150,training:85,started:0,duration:1,
      progress:1,leader:'Captain',command:80,morale:90,expedition:true,plan,counter:'reserve',
      began:0,entryDay:4,resolve:70,loss:0,inflicted:0,wallLimit:265};
    s.forces.push(u);
    E.step(s,1);
    const train=s.forces.find(x=>x.campId===u.id);
    assert.equal(!!train,plan!=='siege');
    if(train)assert(train.arrival-s.day<E.rationDays(u));
  }
  console.log('Gate supplies respect the time left on the army’s rations.');
}

function sortie(seed,chance){
  const s=E.create(W,0,6,seed);
  s.historical=false;
  for(const f of s.factions)f.next=9000;
  s.autoBattle=false;
  s.forces.push({id:++s.serial,kind:'attack',owner:2,enemy:6,from:city(s,'Chaisang').id,to:city(s,'Xiakou').id,
    phase:'battle',plan:'rush',counter:'rush',sortie:chance,began:0,wallLimit:265,resolve:70,duration:1,
    started:0,origin:10000,troops:10000,weapons:10000,food:12000,gold:100,training:80,command:80,
    morale:90,leader:'Captain',progress:1,loss:0,inflicted:0});
  s.seed=seed;
  E.step(s,1);
  return s;
}
function stories(){
  const seen=new Set();
  for(const [side,odds,seeds] of [['defender',71,[1900,1902,1904,1910,1920]],['attacker',29,[0,1,2,4,5]]]){
    const boundary=sortie(seeds[0],side==='attacker'?30:70);
    assert(!boundary.events[0].upset);
    assert.equal(boundary.seed,sortie(seeds[0],odds).seed,'Story choice must not consume a game roll');
    for(const seed of seeds){
      const s=sortie(seed,odds),e=s.events[0];
      assert.equal(e.upset.side,side);
      assert.equal(e.upset.chance,71);
      assert(e.text.includes(e.upset.story)&&s.pending.lines.includes(e.text));
      seen.add(e.upset.story);
    }
  }
  assert.equal(seen.size,10);
  console.log('All ten stories and the strict 70% boundary passed.');
}

function victory(){
  const s=E.create(W,0,3,45);
  s.historical=false;
  for(const f of s.factions)f.next=10000;
  const seats=s.cities.filter(c=>c.core), extra=s.cities.filter(c=>!c.core);
  for(const c of s.cities)c.owner=c.core?3:0;
  seats[0].owner=0;
  extra[0].owner=3;
  E.tally(s);
  assert.equal(s.factions[3].cities,41);
  assert.equal(E.unification(s).held,40);
  assert(!E.finishCampaign(s));
  assert.deepEqual([0,1,2,3].map(i=>E.unification(s,i).name),['Wei','Shu Han','Wu','Jin dynasty']);
  assert.equal(E.unification(s).seal,'晋朝');
  seats[0].owner=3;
  extra[0].owner=0;
  E.tally(s);
  E.step(s,1);
  assert.equal(s.result?.reason,'heartland');
  assert.equal(E.unification(s).extra,0);
  const saved=copy(s);
  assert(E.finishCampaign(saved));
  assert.equal(saved.result.reason,'celebrated');
  const other=copy(s);
  assert(E.switchRuler(other,0));
  assert(!other.result);
  assert(!E.finishCampaign(other));
  assert(E.continueCampaign(s));
  for(const c of extra.slice(0,10))c.owner=3;
  E.tally(s);
  E.step(s,10);
  assert(!s.result);
  assert.equal(E.unification(s).extra,10);
  assert(E.finishCampaign(s));
  const end=s.day;
  E.step(s,10);
  assert.equal(s.day,end);
  console.log('Traditional seats, continuation, dynasty and final victory passed.');
}

openings();
lateEmpire();
siege();
supplyAtGates();
stories();
victory();
