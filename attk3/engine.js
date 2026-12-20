// A campaign uses a continuous clock. Dispatch, arrival and supply checks run on
// independent schedules, with deterministic dawn bookkeeping for saved games.
(function (root) {
  'use strict';
  const clamp = (a, low = 0, high = 100) => Math.min(high, Math.max(low, a));
  const policies = {
    policy: ['balanced', 'prosperity', 'fortify', 'mobilize'],
    posture: ['balanced', 'hold', 'expand'],
    diplomacy: ['trade', 'alliance', 'isolate'],
    research: ['agriculture', 'roads', 'arms']
  };
  const factions208 = [
    ['mobilize','expand','trade','roads'],
    ['fortify','balanced','alliance','arms'],
    ['balanced','expand','alliance','arms'],
    ['fortify','balanced','trade','agriculture'],
    ['balanced','balanced','isolate','roads'],
    ['prosperity','hold','isolate','agriculture'],
    ['balanced','hold','alliance','agriculture'],
    ['fortify','hold','isolate','roads'],
    ['prosperity','hold','isolate','agriculture']
  ];
  function random(s) {
    s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
    return s.seed / 4294967296;
  }
  function date(s, day = s.day) {
    const n = Math.floor(day) + 60;
    const month = Math.floor(n / 30) % 12 + 1;
    return {year:s.year + Math.floor(n / 360), month, day:n % 30 + 1,
      season:['Winter','Spring','Summer','Autumn'][Math.floor(month % 12 / 3)]};
  }
  function log(s, type, text, owner=-1, city=-1, other=-1) {
    s.events.unshift({id:++s.serial, day:Math.floor(s.day), type, text, owner, city, other});
    if (s.events.length > 220) s.events.length = 220;
  }
  function territory(s, f) { return s.cities.filter(c => c.owner === f.id); }
  function local(s, c) { return c.near.map(id => s.cities[id]); }
  function create(world, scenarioIndex=0, player=0, seed=208) {
    const setup = world.scenarios[scenarioIndex];
    const links = world.links.map(([a,b]) => [a,b]);
    const cities = world.cities.map((c,id) => ({
      ...c, id, near:[], owner:setup.owners[id], origin:setup.owners[id],
      training:c.training ?? 56, loyalty:c.loyalty ?? 70, fort:c.fort ?? 48,
      yield:c.yield ?? 1, commerce:c.commerce ?? 1, governor:'', cooldown:0,
      strain:0, damage:0, governorSkill:32, defence:36, lastSupply:-30
    }));
    for (const [a,b] of links) { cities[a].near.push(b); cities[b].near.push(a); }
    const s = {day:0, year:setup.year, scenario:scenarioIndex, player, seed:seed >>> 0,
      historical:setup.year===208 && world.factions.length===9 && world.factions[0].ruler==='Cao Cao',
      serial:0, forces:[], events:[], result:null, links, cities,
      required:Math.ceil(cities.length * 2 / 3)};
    const parallel = val => world.factions.map(() => val);
    s.factions = world.factions.map((f,id) => {
      const [policy,posture,diplomacy,research] = factions208[id] || factions208[0];
      const own = cities.filter(c => c.owner===id);
      const capital = setup.capitals?.[id] ?? own[0]?.id ?? -1;
      const officers = f.officers.map((o,i) => {
        if (typeof o === 'string') o = {name:o, command:60, governance:60};
        const base = own.find(c=> c.name===o.city || c.id===o.city);
        return {...o, city:base?.id ?? (i===0 ? capital : own[i%own.length]?.id ?? -1), force:null};
      });
      return {...f,id,capital,officers,policy,posture,diplomacy,research,
        cities:own.length, relations:parallel(0), allies:[], pacts:[], wars:[],
        target:-1, stances:parallel('auto'), holdDays:0,
        prestige:clamp(36+own.length*1.1+(officers[0]?.governance??60)*.2),
        levels:{agriculture:0,roads:0,arms:0}, progress:{agriculture:0,roads:0,arms:0},
        next:4 + Math.floor(random(s)*14), position:0};
    });
    if (s.historical && s.factions.length >= 9) {
      for (const [a,b,value] of [
        [0,1,-86],[0,6,-38],[0,2,-28],[0,7,36],[0,4,16],
        [1,6,84],[1,2,24],[2,6,-75],[3,5,-55],[2,8,12],[4,3,8]
      ]) relation(s,a,b,value,false);
    }
    for (const c of cities) govern(s,c);
    tally(s);
    const p=s.factions[player];
    log(s,'council',p ? p.ruler+' entrusts the realm to the council.' : 'The courts gather. All rulers act independently.',player,p?.capital);
    return s;
  }

  function tally(s) {
    for (const f of s.factions) {
      f.cities=f.gold=f.food=f.troops=f.population=0;
      f.command=f.officers[0]?.command ?? 45;
      f.governance=f.officers[0]?.governance ?? 45;
    }
    for (const c of s.cities) {
      const f=s.factions[c.owner];
      if (!f) continue;
      f.cities++;
      f.gold+=Math.floor(c.gold);
      f.food+=Math.floor(c.food);
      f.population+=c.population;
      f.troops+=c.troops;
    }
    for (const u of s.forces) {
      const f=s.factions[u.owner];
      f.troops+=u.troops;
      f.food+=Math.floor(u.food);
      f.gold+=Math.floor(u.gold);
    }
    for (const f of s.factions) {
      if (s.cities[f.capital]?.owner !== f.id) {
        const best = territory(s,f).sort((a,b)=>b.population-a.population)[0];
        f.capital=best?.id ?? -1;
      }
      if (f.target>=0 && !s.factions[f.target]?.cities) f.target=-1;
      for (const key of ['allies','pacts','wars']) {
        f[key]=f[key].filter(id => f.cities && s.factions[id].cities);
      }
    }
  }
  function govern(s,c) {
    const court=s.factions[c.owner];
    const staff = court?.officers.filter(o=>o.force===null && o.city===c.id) || [];
    const civil=staff.reduce((a,b)=>a && a.governance>b.governance?a:b,null);
    c.governor=civil?.name || (court?'Local magistrate':'Local elders');
    c.governorSkill=civil?.governance ?? 32;
    c.defence=staff.reduce((n,o)=>Math.max(n,o.command),36);
  }

  // Bilateral agreements are derived from a single relation, not two AI promises.
  function relation(s,a,b,value,announce=true) {
    const f=s.factions[a], g=s.factions[b];
    if (!f || !g || a===b) return;
    const prior=f.allies.includes(b)?'allies':f.pacts.includes(b)?'pacts':f.wars.includes(b)?'wars':'';
    const hostile=f.stances[b]==='war' || g.stances[a]==='war';
    value=hostile ? Math.min(-55,value) : clamp(value,-100,100);
    const status=value>=73?'allies':value>=48?'pacts':value<=-46?'wars':'';
    for (const [x,y] of [[f,b],[g,a]]) {
      x.relations[y]=value;
      if (prior!==status) {
        if (prior) x[prior]=x[prior].filter(i=>i!==y);
        if (status) x[status].push(y);
      }
    }
    if (prior!==status && announce) {
      const text = {allies:'form a defensive alliance',pacts:'agree to safe passage',wars:'are at war'};
      log(s,'treaty',f.ruler+' and '+g.ruler+' '+(text[status]|| (prior==='wars'?'cease hostilities':'break their agreement'))+'.',a,-1,b);
    }
  }
  function set(s,patch) {
    const f=s.factions[s.player];
    if (!f || s.result) return false;
    let edited=false;
    for (const [k,options] of Object.entries(policies)) {
      if (options.includes(patch[k]) && f[k]!==patch[k]) {
        f[k]=patch[k];
        edited=true;
      }
    }
    if (patch.target!==f.target && (patch.target===-1 || (Number.isInteger(patch.target) &&
        s.factions[patch.target]?.cities && patch.target!==f.id))) {
      f.target=patch.target;
      edited=true;
    }
    const r=patch.rival;
    if (Number.isInteger(r) && r!==f.id && s.factions[r]?.cities &&
        ['auto','peace','war'].includes(patch.stance) && f.stances[r]!==patch.stance) {
      f.stances[r]=patch.stance;
      if (patch.stance==='war') relation(s,f.id,r,-86);
      edited=true;
    }
    return edited;
  }
  function diplomacy(s) {
    for (const f of s.factions) {
      if (!f.cities) continue;
      for (const g of s.factions) {
        if (f.id>=g.id || !g.cities) continue;
        const a=f.id, b=g.id, before=f.relations[b];
        const talks=f.stances[b]==='peace' || g.stances[a]==='peace';
        const partners=f.diplomacy==='alliance' || g.diplomacy==='alliance';
        const closed=f.diplomacy==='isolate' || g.diplomacy==='isolate';
        const common=f.wars.some(i=>g.wars.includes(i));
        const contest=f.target===b || g.target===a;
        const diff=Math.max(f.cities,g.cities)/s.cities.length;
        const fighting=s.forces.some(u=>u.kind==='attack' &&
          ((u.owner===a && u.enemy===b) || (u.owner===b && u.enemy===a)));
        let delta = (random(s)-.5)*12 + (f.governance+g.governance-140)/26;
        if (s.historical && s.day<2380 && (a===1 && b===2) && before>=73 && !contest && !closed) delta+=8;
        if (fighting) delta-=12;
        else if (talks) delta+=closed?10:21;
        else if (contest) delta-=11;
        else if (closed) delta-=before*.14;
        else if (common) delta+=partners?12:6;
        else if (before<0) delta+=3;
        else delta+=(partners?2:1)-diff*9;
        let value=before+delta;
        if (!talks && closed) value=Math.min(value,Math.max(42,before));
        else if (!partners && !common) value=Math.min(value,Math.max(67,before));
        relation(s,a,b,Math.round(value));
      }
    }
  }

  // Labour, taxes and spoilage stay local. A rich rear city must actually
  // dispatch a convoy before its stockpile can relieve a besieged front.
  function steward(s,c) {
    const f=s.factions[c.owner];
    if (!f) return;
    const rich=f.policy==='prosperity', walls=f.policy==='fortify', levy=f.policy==='mobilize';
    const skill=(.56+c.governorSkill*.004+f.governance*.0025)*(1-c.damage*.005);
    const trade=1+(f.diplomacy==='trade'?.05:0)+
      Math.min(.32,(f.allies.length+f.pacts.length)*(f.diplomacy==='trade'?.075:.032));
    const revenue=(.62+c.population/65000)*skill*(.45+c.loyalty*.007)*trade*c.commerce;
    const month=date(s).month;
    const seasonal=month>=8 && month<=10?1.88:month<=2 || month===12?.38:.87;
    const food=c.population*.00032*skill*c.yield*(1+f.levels.agriculture*.12)*seasonal;
    const pay=c.troops/3800 + .07*f.officers.length/Math.max(f.cities,1);
    const cap=c.population*.29+2000;
    c.gold=Math.min(800+c.population*.009,c.gold+7*(revenue*(rich?1.29:1)-pay));
    c.food=Math.min(cap,c.food+7*(food*(rich?1.24:1)-c.troops/200));
    if (c.food<0 && c.gold>10) {
      const purchase=Math.min(c.gold*.7,-c.food/20+6);
      c.gold-=purchase; c.food+=20*purchase;
    }
    if (c.gold<20 && c.food>c.troops*1.15+420) {
      const sale=Math.min(420,c.food-c.troops*1.15);
      c.food-=sale;
      c.gold+=sale/(36/Math.sqrt(c.commerce));
    }
    if (c.food<0 || c.gold<0) {
      const famine=c.food<0;
      c.loyalty=clamp(c.loyalty-(famine?3.8:1.6));
      c.troops=Math.floor(c.troops*(famine?.938:.974));
      c.strain+=7;
      if (famine) c.population=Math.floor(c.population*.997);
      if (c.strain===7 && (c.lastCrisis??-180)<=s.day-180) {
        c.lastCrisis=s.day;
        log(s,'crisis',c.name+(famine?' runs out of grain. Families flee the city.':' cannot pay the garrison. Soldiers desert.'),f.id,c.id);
      }
    } else {
      c.strain=0;
      c.loyalty=clamp(c.loyalty+(rich?.77:.24)*skill+(c.loyalty<45?.95:0)-(levy?.17:0)-c.damage*.004);
      c.population+=Math.floor(c.population*.00033*(c.loyalty-44)/40);
    }
    c.food=Math.max(0,c.food);
    c.gold=Math.max(0,c.gold);
    c.damage=Math.max(0,c.damage-(rich?2:1));
    if (c.loyalty<16 && c.strain>40) {
      c.loyalty=36;
      c.troops=Math.floor(c.troops*.70);
      c.damage=60;
      c.cooldown=Math.max(c.cooldown,s.day+65);
      log(s,'crisis','A mutiny disables the garrison at '+c.name+'.',f.id,c.id);
    }
    if (c.gold<18 || c.food<12*c.troops/200 || c.loyalty<32) return;
    const frontier=c.near.some(i=>s.cities[i].owner!==f.id);
    const demand=(levy?.065:rich?.031:.049)*(frontier?1.26:.81);
    const quota=960+c.population*demand;
    // Garrison surpluses return to their homes in peacetime. A province
    // cannot accumulate a limitless army through repeated relief shipments.
    const maxMen=Math.min(39000,quota*(frontier?1.45:1.2)+5200);
    if (c.troops>maxMen) {
      const discharge=Math.ceil((c.troops-maxMen)*.11);
      c.population+=discharge; c.troops-=discharge;
    }
    const men=Math.floor(Math.min(quota-c.troops, (c.population*.00021+15)*skill*(levy?1.6:1),
      (c.gold-17)/.06, c.food/1.6, c.population*.004));
    if (men>0) {
      c.gold-=men*.06; c.food-=men*.12;
      c.troops+=men; c.population-=men;
      c.training-=Math.min(3,Math.max(0,c.training-36)*men/c.troops*.51);
    }
    const expense=Math.min(Math.max(0,c.gold-18),walls?5.5:1.8);
    const fortLimit=walls?100:76;
    if (expense && (c.fort<fortLimit || c.training<88)) {
      c.gold-=expense;
      if (c.fort<fortLimit) c.fort=clamp(c.fort+expense*.26*skill);
      c.training=clamp(c.training+expense*(.06+c.defence*.0017));
    }
  }
  function develop(s,f) {
    const c=s.cities[f.capital];
    if (!c || c.gold<85) return;
    let k=f.research;
    if (f.levels[k]>=3) {
      k=policies.research.find(x=>f.levels[x]<3);
      if (!k) return;
      f.research=k;
    }
    const civil=f.officers.filter(o=>o.force===null).reduce((n,o)=>n+o.governance/100,0);
    c.gold-=7;
    f.progress[k]+=(9+f.governance*.08+Math.sqrt(civil)*1.7)/(1+.58*f.levels[k]);
    if (f.progress[k]>=100) {
      f.levels[k]++;
      f.progress[k]=0;
      log(s,'development',f.ruler+' completes '+k+' level '+f.levels[k]+'.',f.id,c.id);
    }
  }
  function weather(s) {
    const month=date(s).month;
    const sites=s.cities.filter(c=>c.owner>=0);
    if (!sites.length) return;
    if (month===9) for (const f of s.factions) {
      if (f.cities) log(s,'harvest',f.ruler+' opens the granaries for the autumn harvest.',f.id,f.capital);
    }
    if (random(s)>.66) return;
    const c=sites[Math.floor(random(s)*sites.length)];
    const f=s.factions[c.owner];
    const wet=month>=5 && month<=9 && ['river','coast'].includes(c.terrain);
    const cold=[12,1,2].includes(month);
    const harm=(.12+.17*random(s))*(1-c.governorSkill*.004)*(f.diplomacy==='isolate'?.7:1);
    c.food=Math.floor(c.food*(1-harm));
    c.loyalty=clamp(c.loyalty-24*harm);
    c.damage=clamp(c.damage+harm*100);
    if (wet) c.fort=clamp(c.fort-40*harm);
    const cause=wet?'A flood':cold?'An early frost':'A granary fire';
    log(s,'crisis',cause+' destroys '+Math.round(100*harm)+'% of grain at '+c.name+'.',f.id,c.id);
  }

  function voyage(a,b) {
    if (a.lat && b.lat) return Math.hypot((a.lon-b.lon)*.82,a.lat-b.lat);
    return Math.hypot((a.x-b.x)*54,(a.y-b.y)*41);
  }
  function duration(f,a,b) {
    const terrain={mountain:1.38,forest:1.16,river:1.12,coast:1.08};
    return Math.ceil((7+voyage(a,b)*3.4)*(terrain[b.terrain]||1)*(1-f.levels.roads*.10));
  }
  function command(f,c) {
    return f.officers.filter(o=>o.city===c.id && o.force===null)
      .sort((a,b)=>b.command-a.command)[0];
  }
  function launch(s,f,a,b,kind,men,food,gold,o) {
    const u={id:++s.serial,owner:f.id,from:a.id,to:b.id,kind,troops:men,
      enemy:b.owner,started:s.day,progress:0,phase:'march',food,gold,
      duration:duration(f,a,b),morale:clamp(65+f.command*.2+a.training*.1),
      leader:o?.name || (kind==='supply'?'Quartermaster':'Guard captain'),
      command:o?.command??36, training:a.training, origin:men};
    a.troops-=men; a.food-=food; a.gold-=gold;
    if (o) { o.city=-1; o.force=u.id; govern(s,a); }
    s.forces.push(u);
    return u;
  }
  function logistics(s,f,land) {
    const frontline=land.filter(c=>c.near.some(i=>s.cities[i].owner!==f.id));
    const dist=new Map(frontline.map(c=>[c.id,0]));
    const queue=frontline.slice();
    for (const c of queue) for (const n of local(s,c)) {
      if (n.owner===f.id && !dist.has(n.id)) {
        dist.set(n.id,dist.get(c.id)+1);
        queue.push(n);
      }
    }
    const attacked=new Set(s.forces.filter(u=>u.kind==='attack' &&
      (u.enemy===f.id || (f.diplomacy==='alliance' && f.allies.includes(u.enemy) &&
       !f.allies.includes(u.owner) && u.owner!==f.id))).map(u=>u.to));
    for (const a of land) {
      if (a.lastSupply>s.day-38 || attacked.has(a.id)) continue;
      const choices=local(s,a).filter(c=>c.owner===f.id || (f.allies.includes(c.owner) && attacked.has(c.id)));
      const pressure=c=>(attacked.has(c.id)?8:0)-(dist.get(c.id)??0)+
        (c.food<c.troops*.42?3:0)+(c.gold<30?1:0)-c.troops/34000;
      const b=choices.sort((x,y)=>pressure(y)-pressure(x))[0];
      if (!b) continue;
      const critical=attacked.has(b.id);
      const forward=dist.get(a.id)>dist.get(b.id) || critical;
      const surplus=Math.floor(a.troops-(frontline.includes(a)?a.population*.033+1800:a.population*.014+650));
      const spare=f.officers.filter(o=>o.city===a.id).length>1;
      const relocate=b.owner===f.id && forward && !command(f,b) && spare;
      const men=forward && surplus>600 && (critical || b.troops<b.population*.09+8000) ?
        Math.floor(surplus*(critical?.67:.39)):0;
      const food=Math.max(0,Math.floor(Math.min(a.food-a.troops*.82,Math.max(0,b.troops*1.8-b.food)*.64+men*.75)));
      const gold=Math.max(0,Math.floor(Math.min(a.gold*.52,a.gold-170,
        Math.min(960,300+b.troops*.026)-b.gold)));
      if (men<200 && food<350 && gold<32 && !relocate) continue;
      if (food<men*duration(f,a,b)/185) continue;
      if (!critical && !forward && b.food>b.troops*.64 && b.gold>60) continue;
      const localOfficer=command(f,a);
      const leader=relocate || (b.owner===f.id && spare && men>800 && dist.get(a.id)>0 && localOfficer!==f.officers[0])?localOfficer:null;
      launch(s,f,a,b,men || leader?'reinforce':'supply',men,food,gold,leader);
      a.lastSupply=s.day;
    }
  }
  function naval(c) {
    return ['river','coast'].includes(c.terrain) && (c.lat??0)<33.4;
  }
  function rating(f,c,attack=false) {
    let n=(.74+c.training*.004)*(1+f.levels.arms*.08);
    if (attack) return n*(.63+c.command*.005)*(.58+c.morale*.0055);
    return n*(.7+c.defence*.004)*(1+c.fort*.0035)*(.64+c.loyalty*.0046)*
      (c.terrain==='mountain'?1.27:c.terrain==='forest'?1.1:naval(c)?1.15:1);
  }
  function march(s,f,land) {
    const hostile=f.stances.includes('war');
    if (f.posture==='hold' && !hostile) return;
    const limit=Math.min(Math.ceil(f.officers.length/3),Math.ceil(land.length/6));
    if (s.forces.filter(u=>u.owner===f.id && u.kind==='attack').length>=limit) return;
    const bold=f.posture==='expand';
    const orders=[];
    for (const a of land) {
      if (a.cooldown>s.day || a.gold<28 || a.loyalty<31 || a.troops<1250) continue;
      const leader=command(f,a);
      if (!leader) continue;
      for (const b of local(s,a)) {
        const g=s.factions[b.owner];
        if (a.owner===b.owner || f.stances[b.owner]==='peace' ||
            f.allies.includes(b.owner) || f.pacts.includes(b.owner)) continue;
        const ordered=f.stances[b.owner]==='war';
        if (!ordered && f.posture==='hold') continue;
        if (s.historical && !ordered && f.id!==s.player) {
          if (s.day<4700 && ((f.id===0 && b.owner===7) || (f.id===7 && b.owner===0))) continue;
          if (s.day<2200 && [1,2,5,8].includes(f.id) && [1,2,5,8].includes(b.owner) && !f.wars.includes(b.owner)) continue;
          if (s.day<2260 && ((f.id===0 && b.owner===3) || (f.id===3 && b.owner===0))) continue;
          if (s.day<920 && ((f.id===0 && b.owner===4) || (f.id===4 && b.owner===0))) continue;
          if (s.day<1000 && f.id===5 && !f.wars.includes(b.owner)) continue;
          if (s.day<2800 && f.id===8 && !f.wars.includes(b.owner)) continue;
        }
        if (s.historical && !ordered && f.target===-1 && s.day<330) {
          if (f.id===0 && (s.day<173 || ![1,2,6].includes(b.owner))) continue;
          if (f.id===2 && b.owner===8) continue;
        }
        if (s.forces.some(u=>u.kind==='attack' && (u.to===b.id || u.to===a.id))) continue;
        const reserve=Math.ceil(Math.max(400,a.troops*(bold?.19:.31)));
        const days=duration(f,a,b);
        // Supply limits depend on the river fleet, passes and the depth of
        // occupation. A newly acquired command cannot project a full army.
        const inland=s.historical && f.id===0 && b.lat<32.45 && b.terrain!=='plains';
        if (inland && (f.nextFleet||0)>s.day) continue;
        const shipping=inland ? 9100+850*f.levels.roads+Math.min(48000,Math.max(0,s.day-4100)*7) : Infinity;
        const men=Math.floor(Math.min(shipping,a.troops-reserve,(a.gold-15)*120,
          (a.food-reserve*.28)*185/(days+48),5200+leader.command*300));
        if (men<840) continue;
        const defender=g?rating(g,b):.82;
        const odds=men*rating(f,{...a,command:leader.command,morale:85},true)/((b.troops+180)*defender);
        const historic=s.historical && s.day<360 && ((f.id===0 && [1,6].includes(b.owner)) ||
          (f.id===2 && b.name.startsWith('Xiakou')));
        const priority=ordered || b.owner===f.target && !!g;
        if (odds<(priority?.83:historic?.82:bold?.94:1.2)) continue;
        const value=Math.min(odds,2.5)+random(s)*.85+(priority?4:0)+(historic?3:0)+
          (f.wars.includes(b.owner)?1:0)+b.population/600000;
        orders.push({value,a,b,men,leader,days});
      }
    }
    const pick=orders.sort((x,y)=>y.value-x.value)[0];
    if (!pick) return;
    const {a,b,men,leader,days}=pick;
    const cost=Math.floor(men/120);
    a.gold-=cost;
    launch(s,f,a,b,b.owner<0?'settle':'attack',men,Math.floor(men*(days+48)/185),0,leader);
    a.cooldown=s.day+94;
    if (s.historical && f.id===0 && b.lat<32.45 && b.terrain!=='plains') {
      f.nextFleet=s.day+Math.max(55,182-f.levels.roads*18-Math.max(0,s.day-3820)*.05);
    }
    relation(s,f.id,b.owner,-82,f.wars.indexOf(b.owner)<0);
    log(s,'march',leader.name+' marches from '+a.name+' to '+b.name+' with '+men.toLocaleString('en-US')+' troops.',f.id,b.id,b.owner);
  }

  function finish(s,u,c) {
    const f=s.factions[u.owner];
    const leader=f.officers.find(o=>o.force===u.id);
    if (c) {
      if (c.owner===f.id && c.troops+u.troops>0) {
        c.training=(c.training*c.troops+u.training*u.troops)/(c.troops+u.troops);
      }
      c.troops+=u.troops; c.food+=u.food; c.gold+=u.gold;
    }
    if (leader) {
      leader.force=null;
      leader.city=c?.owner===f.id?c.id:f.capital;
      if (s.cities[leader.city]) govern(s,s.cities[leader.city]);
    }
    s.forces.splice(s.forces.indexOf(u),1);
  }
  function withdraw(s,u,why) {
    const f=s.factions[u.owner], a=s.cities[u.from], b=s.cities[u.to];
    if (why) log(s,'defeat',u.leader+' withdraws from '+b.name+' after '+why+'.',f.id,b.id,b.owner);
    const refuge=a.owner===f.id?a:local(s,b).find(c=>c.owner===f.id);
    if (!refuge || u.kind==='retreat') return finish(s,u,null);
    u.from=b.id; u.to=refuge.id;
    u.started=s.day; u.progress=0; u.kind='retreat'; u.phase='march';
    u.duration=duration(f,b,refuge); u.enemy=-1;
  }
  function changeOwner(s,c,id) {
    const old=s.factions[c.owner], f=s.factions[id];
    if (old) {
      const refuge=territory(s,old).filter(n=>n.id!==c.id)
        .sort((a,b)=>voyage(a,c)-voyage(b,c))[0];
      for (const o of old.officers) if (o.city===c.id) o.city=refuge?.id ?? -1;
      if (refuge) govern(s,refuge);
      old.prestige=clamp(old.prestige-5);
    }
    c.owner=f.id;
    c.loyalty=clamp(c.loyalty*.7,30,74);
    c.cooldown=s.day+68;
    f.prestige=clamp(f.prestige+5);
    govern(s,c);
  }
  function occupy(s,u,c) {
    const id=c.owner;
    const g=s.factions[id];
    if (g) {
      c.troops=Math.floor(c.troops*.32);
      c.fort*=.7;
      c.damage=clamp(c.damage+35);
      c.food*=.78; c.gold*=.83;
    }
    changeOwner(s,c,u.owner);
    finish(s,u,c);
    log(s,'capture',u.leader+' takes '+c.name+(g?' from '+g.ruler:'')+'.',u.owner,c.id,id);
    tally(s);
    if (g && !g.cities) {
      log(s,'defeat',g.ruler+' has lost the last seat of power.',g.id,c.id,u.owner);
      for (const unit of s.forces.slice()) if (unit.owner===g.id) finish(s,unit,null);
    }
  }
  function fight(s,u,b) {
    const f=s.factions[u.owner], g=s.factions[b.owner];
    if (u.phase==='march') {
      u.phase='battle'; u.progress=1; u.began=s.day;
      const water=naval(b);
      u.crossing=water && s.historical && [0,3,4,7].includes(f.id);
      log(s,'battle',u.leader+' begins the siege of '+b.name+'.',u.owner,b.id,b.owner);
      if (u.crossing && (g.id===2 || g.allies.includes(2)) && random(s)<(s.day<330?.86:.48)) {
        u.morale-=23;
        u.troops=Math.floor(u.troops*.76);
        u.food*=.64;
        log(s,'battle','Fireships scatter the crossing at '+b.name+'.',g.id,b.id,f.id);
      }
      return;
    }
    if (u.crossing && random(s)<.06 && !u.sick) {
      u.sick=true;
      u.morale-=12; u.troops=Math.floor(u.troops*.91);
      log(s,'crisis','Camp fever spreads among the troops outside '+b.name+'.',f.id,b.id,g.id);
    }
    const offence=rating(f,u,true)*(u.crossing?.76:1);
    const defence=rating(g,b);
    const casualties=Math.min(u.troops,Math.ceil(b.troops*defence*(.032+random(s)*.034)));
    const losses=Math.min(b.troops,Math.ceil(u.troops*offence*(.032+random(s)*.034)));
    u.troops-=casualties; b.troops-=losses;
    b.fort=clamp(b.fort-1.5);
    b.damage=clamp(b.damage+.7);
    u.morale=clamp(u.morale-55*casualties/u.origin-.48-(u.food<=0?7:0));
    if (u.troops<80) return withdraw(s,u,'heavy casualties');
    if (b.troops<Math.max(100,u.troops*.11)) return occupy(s,u,b);
    if (u.morale<29 || u.troops<u.origin*.24 || s.day-u.began>=40) {
      withdraw(s,u,u.food<=0?'running short of grain':'a costly siege');
    }
  }
  function advance(s,u) {
    const f=s.factions[u.owner], b=s.cities[u.to];
    const military=u.kind==='attack'||u.kind==='settle';
    if (u.kind!=='supply') u.food=Math.max(0,u.food-u.troops/200);
    if (u.food<=0 && u.troops>0) u.troops=Math.floor(u.troops*.987);
    if (u.phase==='march' && s.day<u.started+u.duration) return;
    if (b.owner===u.owner || (f.allies.includes(b.owner) && !military)) return finish(s,u,b);
    if (!military || f.allies.includes(b.owner) || f.pacts.includes(b.owner) ||
      f.stances[b.owner]==='peace' || b.owner!==u.enemy) return withdraw(s,u);
    if (b.owner<0) return occupy(s,u,b);
    fight(s,u,b);
  }

  // The succession is a dated shock. Local ownership, policy and diplomatic
  // commitments determine which commanders accept either claimant's terms.
  function succession(s) {
    const [cao,bei,sun,,,,jing]=s.factions;
    if (!jing?.cities || jing.ruler!=='Liu Biao') return;
    const old=jing.officers.shift();
    if (old.force!==null) {
      const u=s.forces.find(u=>u.id===old.force);
      if (u) {u.leader='Jing command';u.command=49;}
    }
    const idx=jing.officers.findIndex(o=>o.name==='Liu Cong');
    const son=idx<0 ? {name:'Liu Cong',command:39,governance:45,city:jing.capital,force:null} :
      jing.officers.splice(idx,1)[0];
    jing.officers.unshift(son);
    jing.ruler=son.name;
    jing.prestige=clamp(jing.prestige-12);
    log(s,'council','Liu Biao dies. Liu Cong succeeds him in Jing, but the court is divided.',jing.id,jing.capital);
    for (const c of territory(s,jing)) { c.loyalty=clamp(c.loyalty-8); govern(s,c); }
    const divided=cao.cities && cao.troops>jing.troops*1.2 && cao.posture!=='hold' &&
      cao.stances[jing.id]!=='peace' && !cao.allies.includes(jing.id);
    if (!divided) return;
    const east=s.cities.find(c=>/Xiakou|Jiangxia/.test(c.name));
    if (east?.owner===2 && s.player!==2 && bei.cities && !sun.wars.includes(1) && sun.diplomacy!=='isolate') {
      grant(s,east,bei,'Sun Quan offers the Xiakou anchorage as a refuge for Liu Bei.');
    }
    if (s.player!==jing.id) {
      if (east?.owner===6 && bei.cities && !bei.wars.includes(jing.id)) {
        const qi=jing.officers.find(o=>o.name==='Liu Qi' && o.force===null);
        if (qi) {
          jing.officers.splice(jing.officers.indexOf(qi),1);
          qi.city=east.id; bei.officers.push(qi);
        }
        changeOwner(s,east,bei.id);
        log(s,'treaty','Supporters of Liu Qi open '+east.name+' to Liu Bei.',bei.id,east.id,jing.id);
      }
      for (const c of territory(s,jing).filter(c=>/Xiangyang|Jiangling/.test(c.name))) {
        if (c.loyalty>79 || c.fort>=91 || territory(s,jing).length<2) continue;
        changeOwner(s,c,cao.id);
        log(s,'capture',c.name+' accepts Cao Cao’s terms during the succession.',cao.id,c.id,jing.id);
      }
    }
    if (sun.cities && bei.cities && !bei.wars.includes(sun.id) &&
      sun.diplomacy!=='isolate' && bei.diplomacy!=='isolate') {
      relation(s,bei.id,sun.id,86);
      if (cao.stances[bei.id]!=='peace') relation(s,bei.id,cao.id,-94);
      if (cao.stances[sun.id]!=='peace') relation(s,sun.id,cao.id,-73);
    }
    tally(s);
  }
  // Send surplus commanders to adjacent districts with a shortage.
  // An officer posted to a marching unit cannot govern or lead twice.
  function appointments(s,f) {
    const districts=territory(s,f);
    const count=new Map(districts.map(c=>[c.id,0]));
    for (const o of f.officers) if (o.city>=0) count.set(o.city,count.get(o.city)+1);
    for (const source of districts) {
      if (count.get(source.id)<2) continue;
      const out=local(s,source).filter(c=>count.get(c.id)===0 &&
        !s.forces.some(u=>u.to===c.id && u.owner===f.id && u.command>36))
        .sort((a,b)=>b.troops-a.troops);
      if (!out.length && count.get(source.id)>1) {
        // A civil officer can carry a commission along the shortest open
        // road to an unmanned frontier without displacing its governor.
        const queue=[[source,null]];
        const seen=new Set([source.id]);
        for (const [a,first] of queue) {
          if (count.get(a.id)===0 && a.near.some(i=>s.cities[i].owner!==f.id)) {
            out.push(first);
            break;
          }
          for (const b of local(s,a)) if (b.owner===f.id && !seen.has(b.id)) {
            seen.add(b.id); queue.push([b,first||b]);
          }
        }
      }
      if (!out.length) continue;
      const o=f.officers.filter(o=>o.city===source.id && o!==f.officers[0])
        .sort((a,b)=>b.command-a.command)[0];
      if (o) launch(s,f,source,out[0],'reinforce',0,0,0,o);
    }
  }
  // Mint and army pay circulate through connected districts. Any isolated
  // garrison still depends entirely on local income and physical resupply.
  function accounts(s,f) {
    const visited=new Set();
    for (const c of territory(s,f)) {
      if (visited.has(c.id)) continue;
      const connected=[c];
      visited.add(c.id);
      for (const a of connected) for (const b of local(s,a)) {
        if (b.owner!==f.id || visited.has(b.id)) continue;
        visited.add(b.id);
        connected.push(b);
      }
      let available=0;
      const contributors=[];
      for (const a of connected) {
        const spare=Math.max(0,a.gold-240-a.troops*.015)*.38;
        if (spare>0) {
          contributors.push([a,spare]);
          available+=spare;
        }
      }
      if (available<1) continue;
      let balance=available;
      for (const a of connected.sort((a,b)=>a.gold-b.gold)) {
        const relief=Math.min(balance,Math.max(0,170+a.troops*.013-a.gold));
        a.gold+=relief; balance-=relief;
      }
      for (const [a,amount] of contributors) a.gold-=amount*(1-balance/available);
    }
  }
  function grant(s,c,to,reason,officerName) {
    const from=s.factions[c?.owner];
    if (!from || !to.cities || from===to || from.id===s.player) return;
    const o=from.officers.find(o=>o.name===officerName && o.force===null);
    if (o && o!==from.officers[0]) {
      from.officers.splice(from.officers.indexOf(o),1);
      const base=s.cities[o.city];
      o.city=c.id;
      to.officers.push(o);
      if (base) govern(s,base);
    }
    changeOwner(s,c,to.id);
    c.loyalty=Math.max(c.loyalty,65);
    log(s,'treaty',reason,to.id,c.id,from.id);
    tally(s);
    if (!from.cities) for (const u of s.forces.slice()) if (u.owner===from.id) finish(s,u,null);
  }
  // Conditional territorial settlements. An AI governor may cede allegiance
  // only while the historical parties are still in place. A player is never
  // dispossessed by script. Campaigns without the coalition diverge earlier.
  function politics(s) {
    const [cao,bei,sun,zhang,ma,yi,jing,kang,shi]=s.factions;
    const place=name=>s.cities.find(c=>c.name===name);
    const friendly=bei.allies.includes(2) && bei.diplomacy!=='isolate';
    const jingSplit=jing.ruler==='Liu Cong' && place('Xiangyang')?.owner===0;
    if (s.day===240 && friendly && jingSplit && bei.cities && s.player!==6) {
      const capital=place('Linxiang');
      if (capital?.owner===6) grant(s,capital,bei,'The elders of Changsha receive Liu Bei at Linxiang. Huang Zhong offers his service.','Huang Zhong');
    }
    if (s.day===360 && friendly && jingSplit && bei.cities && s.player!==6 && place('Linxiang')?.owner===1) {
      for (const key of ['Linyuan','Quanling','Chen']) {
        const c=place(key);
        if (c?.owner===6 && c.loyalty<85)
          grant(s,c,bei,c.name+' follows Changsha in recognising Liu Bei.');
      }
      if (jing.cities) relation(s,bei.id,jing.id,55);
    }
    if (s.day===720 && sun.cities && sun.troops>26000 && shi.cities && shi.troops<sun.troops &&
        s.player!==8 && !sun.wars.includes(8) && sun.diplomacy!=='isolate') {
      const c=place('Panyu');
      if (c?.owner===8) grant(s,c,sun,'The Shi house acknowledges Sun Quan’s authority in Panyu.');
    }
    if (s.day===720 && shi.cities && sun.cities && sun.troops>shi.troops && !sun.wars.includes(8)) {
      if (s.player!==8) shi.diplomacy='trade';
      if (sun.diplomacy!=='isolate') relation(s,2,8,65);
    }
    if (s.day===1080 && bei.cities && yi.cities && s.player!==5 &&
        (zhang.cities || cao.cities>=20) && !bei.wars.includes(5) &&
        bei.posture!=='hold' && bei.diplomacy!=='isolate' && bei.troops>10000) {
      const pass=['Jiameng','Yufu','Jiangzhou'].map(place).find(c=>c?.owner===5);
      if (pass?.owner===5) {
        grant(s,pass,bei,'Liu Zhang invites Liu Bei to guard '+pass.name+' against the northern armies.','Fa Zheng');
        s.invited=true;
        relation(s,1,5,60);
      }
    }
    if (s.day===1680 && s.invited && bei.cities && yi.cities && bei.troops>18000 &&
        bei.posture!=='hold' && bei.stances[5]!=='peace') {
      const pass=place('Fu');
      if (pass?.owner===5 && s.player!==5) {
        grant(s,pass,bei,'The alliance in Yi collapses. The garrison at Fu opens its gates to Liu Bei.');
        relation(s,1,5,-92);
      }
    }
    if (s.day===2280 && s.invited && s.player!==5 && bei.cities && yi.cities &&
        bei.stances[5]!=='peace' && bei.posture!=='hold' &&
        (place('Fu')?.owner===1 || place('Jiameng')?.owner===1 || bei.wars.includes(5)) && bei.troops>yi.troops*.30) {
      const chengdu=place('Chengdu');
      if (chengdu?.owner===5) {
        grant(s,chengdu,bei,'Faced with Liu Bei’s approach from Fu, Liu Zhang surrenders Chengdu.','Huang Quan');
        for (const c of territory(s,yi)) if (c.loyalty<96 || c.troops<29500) {
          grant(s,c,bei,c.name+' honours the surrender at Chengdu.');
        }
      }
    }
    if (s.day===2640 && friendly && bei.cities && sun.cities && s.player!==1 && bei.cities>6) {
      for (const key of ['Chen','Linxiang','Xiakou']) {
        const c=place(key);
        if (c?.owner===1) grant(s,c,sun,'The Xiang River settlement places '+key+' under Sun Quan.');
      }
    }
  }
  function aim(s,f) {
    if (s.player===f.id || s.day<350) return;
    if (s.historical && s.day<2200) {
      if (f.id===1 && f.allies.includes(2)) {
        f.diplomacy='alliance';
        f.posture=s.invited?'expand':'balanced';
        f.policy=s.invited?'mobilize':'fortify';
        f.target=s.invited && s.day>=1680 ? 5 : 0;
        return;
      }
      if (f.id===2) {
        f.posture='balanced'; f.policy='fortify'; f.target=0; return;
      }
      if (f.id===5 && !s.invited) return;
    }
    const border=new Set();
    for (const c of territory(s,f)) for (const n of local(s,c)) {
      if (n.owner!==f.id && n.owner>=0) border.add(n.owner);
    }
    const rivals=[...border].filter(id=>!f.allies.includes(id) && !f.pacts.includes(id));
    f.target=rivals.sort((i,j)=>f.relations[i]-f.relations[j] || s.factions[i].troops-s.factions[j].troops)[0]??-1;
    const lean=f.food<f.troops*.48 || f.gold<f.cities*90;
    f.posture=lean?'hold':f.wars.length || random(s)<.52?'expand':'balanced';
    f.policy=lean?'prosperity':f.troops<f.population*.046?'mobilize':random(s)<.45?'fortify':'balanced';
    if (f.cities<s.cities.length*.15) f.diplomacy='alliance';
    if (!rivals.length && border.size && s.day>1100) {
      const r=[...border].sort((i,j)=>f.relations[i]-f.relations[j])[0];
      if (s.factions[r].stances[f.id]!=='peace') {
        f.target=r;
        relation(s,f.id,r,16);
      }
    }
  }
  function end(s) {
    if (s.player>=0 && !s.factions[s.player].cities) {
      s.result={winner:-1,reason:'eliminated'};
      return;
    }
    for (const f of s.factions) {
      f.holdDays=f.cities>=s.required?f.holdDays+1:0;
      const unified=f.cities===s.cities.length;
      if (f.holdDays===1 && !unified) log(s,'mandate',f.ruler+' must maintain control for 90 days to claim the mandate.',f.id,f.capital);
      if (unified || f.holdDays>=90) {
        s.result={winner:f.id,reason:unified?'unified':'mandate'};
        log(s,'mandate',f.ruler+' secures the mandate of Heaven.',f.id,f.capital);
        return;
      }
    }
  }
  // Dates below are campaign approximations within the historical years.
  // A new ruler replaces a roster entry rather than cloning an active officer.
  const successionYears = [
    [220,3,0,'Cao Cao','Cao Pi',69,86],
    [223,6,1,'Liu Bei','Liu Shan',43,66],
    [226,6,0,'Cao Pi','Cao Rui',72,80],
    [239,1,0,'Cao Rui','Cao Fang',43,55],
    [252,5,2,'Sun Quan','Sun Liang',47,62]
  ];
  const departure = {
    'Liu Qi':209,'Zhou Yu':210,'Lu Su':217,'Guan Yu':220,'Lü Meng':220,
    'Zhang Fei':221,'Zhao Yun':229,'Zhuge Liang':234
  };
  function retire(s,f,o) {
    f.officers.splice(f.officers.indexOf(o),1);
    if (o.force!==null) {
      const u=s.forces.find(u=>u.id===o.force);
      if (u) { u.leader='Acting captain'; u.command=46; }
    } else if (s.cities[o.city]) govern(s,s.cities[o.city]);
  }
  function generations(s) {
    const {year,month}=date(s);
    for (const [y,m,id,old,name,command,governance] of successionYears) {
      const f=s.factions[id];
      if (year!==y || month!==m || !f.cities || f.ruler!==old) continue;
      retire(s,f,f.officers[0]);
      const i=f.officers.findIndex(o=>o.name===name);
      const heir=i<0?{name,command,governance,city:f.capital,force:null}:f.officers.splice(i,1)[0];
      f.officers.unshift(heir);
      f.ruler=name;
      f.prestige=clamp(f.prestige-8);
      govern(s,s.cities[f.capital]);
      log(s,'council',old+' dies. '+name+' inherits command of the realm.',f.id,f.capital);
    }
    if (month!==6) return;
    for (const f of s.factions) if (f.cities) {
      for (const o of f.officers.slice(1)) if (departure[o.name]===year) {
        retire(s,f,o);
        log(s,'council',o.name+' leaves service. The court redistributes the command.',f.id,f.capital);
      }
    }
  }

  // Where veteran armies reach a stalemate, an expensive siege train can
  // reduce walls and cut stores. The blockade is paid locally, once a season.
  function blockade(s,f) {
    if (f.levels.arms<3 || f.posture==='hold' && !f.stances.includes('war')) return;
    const options=[];
    for (const a of territory(s,f)) {
      if (a.cooldown>s.day || a.gold<260 || a.food<a.troops*.75 || !command(f,a)) continue;
      for (const b of local(s,a)) {
        const id=b.owner;
        if (!f.wars.includes(id) || f.stances[id]==='peace' || b.troops<1750) continue;
        if (f.posture==='hold' && f.stances[id]!=='war') continue;
        const score=a.troops/(b.troops+400)*(id===f.target?1.5:1);
        if (score>.55) options.push({a,b,score});
      }
    }
    const best=options.sort((a,b)=>b.score-a.score)[0];
    if (!best) return;
    const {a,b}=best;
    const cost=Math.min(720,a.gold*.37);
    a.gold-=cost;
    a.food-=Math.ceil(a.troops*.17);
    const power=cost/(cost+290);
    b.fort=clamp(b.fort-43*power);
    b.food*=1-.37*power;
    b.loyalty=clamp(b.loyalty-14*power);
    b.damage=clamp(b.damage+29*power);
    b.troops=Math.floor(b.troops*(1-.28*power));
    log(s,'battle','Siege crews from '+a.name+' cut the supply roads at '+b.name+'.',f.id,b.id,b.owner);
  }
  function dawn(s) {
    if (s.historical && s.day===180) succession(s);
    if (s.historical && s.day%30===0) generations(s);
    if (s.historical && s.day%120===0 && s.day<=2640) politics(s);
    for (const u of s.forces.slice()) if (s.forces.includes(u)) advance(s,u);
    for (const c of s.cities) if ((c.id+s.day)%7===0) steward(s,c);
    tally(s);
    if (s.day%30===0) {
      diplomacy(s);
      weather(s);
      for (const f of s.factions) if (f.cities) {
        accounts(s,f);
        appointments(s,f);
        develop(s,f);
      }
    }
    for (const f of s.factions) {
      if (!f.cities) continue;
      if ((s.day+f.id*6)%91===0) {
        aim(s,f);
        if (s.day>4200 || f.stances.includes('war')) blockade(s,f);
      }
      if (s.day<f.next) continue;
      const land=territory(s,f);
      logistics(s,f,land);
      march(s,f,land);
      f.next=s.day+10+Math.floor(random(s)*13);
    }
    tally(s);
    end(s);
  }
  function step(s,days) {
    if (!Number.isFinite(days) || days<=0 || s.result) return s;
    const until=s.day+days;
    for (let day=Math.floor(s.day)+1;day<=until && !s.result;day++) {
      s.day=day;
      dawn(s);
    }
    if (!s.result) s.day=until;
    for (const u of s.forces) {
      u.progress=u.phase==='battle'?1:clamp((s.day-u.started)/u.duration,0,1);
    }
    return s;
  }
  const api={create,step,set,date,log,tally};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  root.HanEngine=api;
})(typeof window==='undefined'?globalThis:window);
