// A campaign uses a continuous clock. Dispatch, arrival and supply checks run on
// independent schedules, with deterministic dawn bookkeeping for saved games.
(function (root) {
  'use strict';
  const clamp = (a, low = 0, high = 100) => Math.min(high, Math.max(low, a));
  const policies = {
    policy: ['balanced', 'prosperity', 'fortify', 'mobilize'],
    posture: ['balanced', 'hold', 'expand'],
    diplomacy: ['trade', 'alliance', 'isolate'],
    research: ['agriculture', 'roads', 'arms'],
    doctrine: ['adapt','rush','siege','reserve']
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
  // A campaign can use the original councils, a single dynamic court for a
  // matched comparison, or dynamic councils for every computer-controlled ruler.
  const Council=typeof module!=='undefined' && module.exports ? require('./council.js') : root.HanCouncil;
  const dynamic=(s,f)=>f && f.id!==s.player && (s.ai==='dynamic' || s.ai===f.id);
  function memory(s,f) {
    if (!f.council || f.council.ruler!==f.ruler)
      f.council=Council.memory(f.ruler,s.day,f.council);
    return f.council;
  }
  function remember(s,id,other,kind,city=-1) {
    const f=s.factions[id];
    if (dynamic(s,f) && other>=0) Council.record(memory(s,f),s.day,other,kind,city);
  }
  // Optional read-only event stream for tests. It never becomes part of a save.
  const listeners=new WeakMap();
  function watch(s,listener) {
    if (listener) listeners.set(s,listener);
    else listeners.delete(s);
  }
  function count(s,kind,owner,n=1) {
    listeners.get(s)?.(kind,owner,n);
  }

  function jointOrder(s,f) {
    const j=f.joint;
    if (!j || !dynamic(s,f) || j.until<s.day) return null;
    const ally=s.factions[j.partner], enemy=s.factions[j.enemy];
    if (!ally?.cities || !enemy?.cities || !dynamic(s,ally) || !f.cities ||
        ally.joint?.partner!==f.id || ally.joint?.day!==j.day ||
        !(f.allies.includes(ally.id) || f.pacts.includes(ally.id)) ||
        [f,ally].some(g=>g.allies.includes(enemy.id) || g.council.history[enemy.id]?.truceDay>=j.day ||
          g.cities>=s.required || g.cities>=enemy.cities)) return null;
    return j;
  }

  function warWindow(s,key) {
    return s.historical?({'0/3':2250,'0/4':930,'0/7':4680,'1/2':3780,
      '1/5':1680,'1/3':2280,'2/8':2700,'3/4':1000,'3/5':1990,'5/6':2280,'5/8':2280}[key]||360):180;
  }
  // Each ally signals what it can supply. A quote reserves nothing.
  function rallyRoute(s,f,a,b) {
    if (a.owner!==f.id || a.strain || a.loyalty<31 || a.cooldown>s.day+28 ||
        !command(f,a) || a.troops<1250 || a.gold<50 || rationDays(a)<campaignDays ||
        s.forces.some(u=>u.kind==='attack' && (u.to===a.id || u.to===b.id))) return null;
    const war=f.wars.includes(b.owner), wait=regroupDays(s,f,a,b);
    if (wait>42) return null;
    if (!war) {
      const key=pairKey(f.id,b.owner);
      if (status(f,b.owner) || s.factions[b.owner].stances[f.id]==='peace' ||
          (s.embassies[key]||0)>s.day+30 || warWindow(s,key)>s.day+30 || f.wars.length>=2) return null;
    }
    const quote=war && attackOrder(s,f,a,b,null,true);
    const ready=quote?.ready && !quote.raid;
    if (!ready && (a.troops<Math.max(1800,b.troops*2.2) || f.restUntil>s.day+35 && !multiFront(s,f))) return null;
    const travel=duration(f,a,b);
    return {from:a.id,to:b.id,ready,travel,value:(ready?15:0)+(war?4:0)+
      Math.min(5,a.troops/(b.troops+300))-Math.min(8,b.troops/1300)-wait/20-travel/40};
  }

  function partnerReady(s,f) {
    const j=jointOrder(s,f);
    if (!j || j.from==null) return false;
    if (j.launched!=null) return true;
    const a=s.cities[j.from],b=s.cities[j.objective];
    if (a.owner!==f.id || b.owner!==j.enemy || !a.near.includes(b.id)) return false;
    const quote=attackOrder(s,f,a,b,null,true);
    return quote.ready && !quote.raid;
  }

  // Convene willing neighbours. Form pacts through the regular
  // diplomatic channel. Only courts with an existing pact can share orders.
  function coordinate(s) {
    for (const f of s.factions) if (f.joint) {
      const j=jointOrder(s,f);
      if (j?.launched && s.factions[j.partner].joint.launched && s.day-Math.max(j.launched,s.factions[j.partner].joint.launched)>=15) {
        const partner=s.factions[j.partner];
        f.reconvene=partner.reconvene=s.day+30;
        delete f.joint;
        delete partner.joint;
        continue;
      }
      if (!j || j.launched==null && (s.cities[j.objective].owner!==j.enemy ||
        j.from!=null && s.cities[j.from].owner!==f.id)) delete f.joint;
    }
    const leader=s.factions.reduce((a,b)=>a.cities>=b.cities?a:b);
    if (leader.cities<s.required*.44) return;
    const edges=new Map();
    for (const a of s.cities) {
      const f=s.factions[a.owner];
      if (!dynamic(s,f) || f===leader || f.joint || f.reconvene>s.day && !leader.holdDays || a.strain || a.loyalty<31) continue;
      for (const id of a.near) {
        const b=s.cities[id];
        if (b.owner!==leader.id || f.cities>=leader.cities) continue;
        const edge=rallyRoute(s,f,a,b);
        if (!edge) continue;
        if (!edges.has(f)) edges.set(f,[]);
        edges.get(f).push(edge);
      }
    }
    const willing=(f,g)=>{
      const id=leader.id, h=f.council.history;
      return Council.join({ruler:f.ruler,cities:f.cities,troops:f.troops,partnerTroops:g.troops,
        enemyTroops:leader.troops,enemyCities:leader.cities,streak:leader.holdDays,required:s.required,
        short:leanStores(f) || f.farmers<4*f.troops,unsafe:s.forces.some(u=>u.kind==='attack' && u.to===f.capital),
        atWar:f.wars.includes(id),partnerAtWar:g.wars.includes(id),partnerWar:f.wars.includes(g.id),
        otherWars:f.wars.length>0,spare:multiFront(s,f),allies:f.allies.includes(g.id),
        alliedEnemy:f.allies.includes(id),truce:h[id]?.truceDay>s.day-180,
        betrayed:h[g.id]?.betrayalDay>s.day-720});
    };
    const ready=f=>Number(edges.get(f).some(r=>r.ready));
    const partners=[...edges.keys()].sort((a,b)=>ready(b)-ready(a) || b.troops-a.troops);
    for (const f of partners) for (const g of partners) {
      if (f===g || f.joint || g.joint || !willing(f,g) || !willing(g,f)) continue;
      const split=Council.divide(edges.get(f),edges.get(g));
      if (!split) continue;
      const contested=f.wars.includes(leader.id) || g.wars.includes(leader.id);
      if (!contested && !leader.holdDays) continue;
      if (!split.a.ready && !split.b.ready && !leader.holdDays) continue;
      if (!status(f,g.id) && (s.embassies[pairKey(f.id,g.id)]||0)<=s.day &&
          f.stances[g.id]!=='war' && g.stances[f.id]!=='war')
        propose(s,f.id,g.id,'pact',f.ruler+' and '+g.ruler+' seek a common front against '+leader.ruler+'.');
      if (!f.allies.includes(g.id) && !f.pacts.includes(g.id)) continue;
      const urgent=leader.holdDays>0;
      // Give the long approach a head start. An active mandate takes priority.
      const longest=Math.max(split.a.travel,split.b.travel);
      for (const [court,partner,route,other] of [[f,g,split.a,split.right],[g,f,split.b,split.left]]) {
        const delay=urgent?0:Math.min(25,longest-route.travel);
        court.joint={day:s.day,enemy:leader.id,partner:partner.id,objective:route.to,other,from:route.from,
          start:s.day+(urgent?0:14+delay),until:s.day+(urgent?89:119)};
        court.reconvene=s.day+(urgent?90:120);
      }
      count(s,'plans',f.id);
      log(s,'treaty',f.ruler+' and '+g.ruler+' agree to press '+leader.ruler+' on two fronts, at '+
        s.cities[split.left].name+' and '+s.cities[split.right].name+'.',f.id,-1,g.id);
      s.events[0].parties=[f.id,g.id,leader.id];
    }
  }

  function markOffensive(s,f,army) {
    const others=s.forces.filter(u=>u!==army && u.owner===f.id && u.kind==='attack' && u.expedition && u.to!==army.to);
    if (others.length) count(s,'parallel',f.id);
    if (others.some(u=>u.enemy!==army.enemy)) count(s,'separate',f.id);
    const j=jointOrder(s,f);
    if (!j || j.enemy!==army.enemy || j.objective!==army.to || j.launched!=null) return;
    j.launched=s.day;
    const ally=s.factions[j.partner];
    if (ally.joint.launched!=null && s.day-ally.joint.launched<=90) {
      count(s,'combined',f.id);
      log(s,'march',f.ruler+' and '+ally.ruler+' have both committed armies against '+
        s.factions[j.enemy].ruler+'.',f.id,army.to,ally.id);
    }
  }

  // A handful of remote ports should not make the two dominant powers
  // overlook one another indefinitely. A last rival can still win a truce
  // when the other court is short of grain or defending its capital.
  function decisive(s,f,g) {
    return f.cities+g.cities>=s.cities.length*.82 && Math.min(f.cities,g.cities)>=s.required*.28;
  }

  function reviewCouncil(s,f) {
    const m=memory(s,f), d=s.day, rivals=[], joint=jointOrder(s,f);
    const closing=f.cities>=s.required*.65;
    const finalRival=s.factions.filter(g=>g.cities).length===2;
    const byId=[];
    const contact=id=>{
      if (byId[id]) return byId[id];
      const g=s.factions[id];
      const key=pairKey(f.id,id);
      const war=f.wars.includes(id);
      const terms=war && d>=4500 && d%180===0 && f.cities>=8 && g.cities<=8 &&
        f.cities>=g.cities*2.6 && f.troops>=g.troops*2.7 && g.id!==s.player &&
        !peaceLock(s,f.id,id) && !g.allies.some(i=>i!==f.id && s.factions[i].troops>=f.troops*.55) &&
        (leanStores(g) || g.gold<g.cities*130 || g.prestige<38 || g.troops*5<f.troops || g.cities*5<=f.cities);
      const r={id,war,terms,decisive:decisive(s,f,g),streak:g.holdDays,joint:joint?.enemy===id,partner:joint?.partner===id,stance:f.stances[id],cities:g.cities,troops:g.troops,relation:f.relations[id],
        allied:f.allies.includes(id),passage:f.pacts.includes(id),locked:!!peaceLock(s,f.id,id),
        truce:!war && d-(m.history[id]?.truceDay??-180)<180,
        common:g.wars.some(i=>f.wars.includes(i)),busy:g.wars.some(i=>i!==f.id),
        patron:g.allies.some(i=>i!==f.id && s.factions[i].troops>=f.troops*.55),
        raid:f.raiding?.target===id, incoming:0,guard:0,outgoing:0,edges:[],
        // Retain the historical opening, including the invitation to guard Yi.
        protected:s.historical && (d<180 && !war || key==='1/5' && d<=2280 ||
          key==='1/6' && d<=360 || key==='1/2' && d<3780 && !war),
        keepWar:s.historical && (s.invited && key==='1/5' && d<=2280 ||
          d<=180 && (key==='0/6' || key==='2/6'))};
      byId[id]=r;
      rivals.push(r);
      return r;
    };
    for (const a of s.cities) if (a.owner===f.id) {
      let base;
      for (const i of a.near) {
        const b=s.cities[i];
        if (b.owner===f.id || b.owner<0) continue;
        const r=contact(b.owner);
        base??={men:a.troops,food:rationDays(a),gold:Math.floor(a.gold),loyalty:a.loyalty,
          commander:!!command(f,a),cooling:a.cooldown>d};
        r.edges.push({...base,guard:b.troops,fort:b.fort,capital:s.factions[b.owner].capital===i,
          support:b.near.reduce((n,j)=>n+(s.cities[j].owner===f.id),0),
          relief:s.forces.some(u=>u.kind==='reinforce' && u.owner===b.owner && (u.destination??u.to)===i)});
        if (a.troops>b.troops*3 && base.food>=121) r.exposed=true;
      }
    }
    for (const id of f.wars) contact(id);
    for (const u of s.forces) if (u.kind==='attack') {
      if (u.owner===f.id && u.enemy>=0) contact(u.enemy).outgoing+=u.troops;
      if (u.enemy===f.id) {
        const g=contact(u.owner);
        g.incoming+=u.troops;
        g.guard+=s.cities[u.to].troops;
        if (u.to===f.capital) g.capitalThreat=true;
      }
    }
    // Clear an obsolete border instruction after a district changes hands.
    for (let i=0;i<f.stances.length;i++) if (i!==f.id && !byId[i] && f.stances[i]!=='auto') f.stances[i]='auto';
    // Neighbours of a growing hegemon can trade while they build a common defence.
    const leader=rivals.find(g=>g.edges.length && g.cities>=s.required*.60 && g.cities>f.cities*1.3);
    if (leader) {
      leader.dominant=true;
      for (const g of rivals) if (g!==leader && g.edges.length && !g.war && !g.raid)
        g.sharedThreat=s.links.some(([i,j])=>{
          const a=s.cities[i].owner,b=s.cities[j].owner;
          return a===leader.id && b===g.id || b===leader.id && a===g.id;
        });
    }
    const decision=Council.review({closing,finalRival,ruler:f.ruler,predecessor:f.succession?.old,day:d,required:s.required,cities:f.cities,
      troops:f.troops,farmers:f.farmers,lean:leanStores(f),levels:{...f.levels},
      parallel:multiFront(s,f),recovery:Math.max(0,(f.restUntil||0)-d),raider:!!f.raiding,
      canNegotiate:d>=4050,reviewSoon:d>=4500 && d%180===0,
      hasAlternative:rivals.some(g=>!g.passage && !g.allied && !g.protected && g.edges.length && !g.truce && (g.war || g.troops<f.troops*2)),
      outnumbered:rivals.some(g=>g.war && g.troops>f.troops),rivals},m);
    const {stances,...policy}=decision;
    Object.assign(f,policy);
    for (const [id,next] of stances) {
      // New wars always go through diplomacy, including human requests,
      // front limits, truces, historical windows and calls to allies.
      if (next==='war' && !f.wars.includes(id)) continue;
      if (next==='peace' && peaceLock(s,f.id,id)) continue;
      f.stances[id]=next;
      // The Peace instruction sends envoys immediately, as it does for a human.
      if (next==='peace' && f.wars.includes(id)) s.embassies[pairKey(id,f.id)]=0;
    }
  }

  function councilReply(s,f,g,o) {
    const local=s.links.some(([a,b])=>{
      const x=s.cities[a].owner,y=s.cities[b].owner;
      return x===f.id && y===g.id || y===f.id && x===g.id;
    });
    return Council.reply({day:s.day,kind:o.kind,effect:o.effect,ruler:f.ruler,predecessor:f.succession?.old,other:g.id,
      combined:jointOrder(s,f)?.enemy===g.id || decisive(s,f,g),incoming:f.id===o.b,local,fronts:f.wars.length,locked:!!peaceLock(s,f.id,g.id),
      troops:f.troops,enemyTroops:g.troops,weak:leanStores(f) || f.troops*2<g.troops,
      common:f.wars.some(i=>g.wars.includes(i)),
      committed:s.forces.some(u=>u.owner===f.id && u.enemy===g.id && u.kind==='attack'),
      refuge:s.historical && f.id===1 && g.id===0 && f.cities<3 && s.cities[f.capital].loyalty>50
    },memory(s,f));
  }

  // At first contact the approach threshold and sortie chance have already
  // been revealed. Do not call a prospective wall forecast during planning.
  function councilTactic(s,u,b,attacking,v=null) {
    const f=s.factions[attacking?u.owner:v?v.owner:b.owner];
    const enemy=v||b, mine=attacking?u:enemy, theirs=attacking?enemy:u;
    const q={kind:'battle',attacking,force:u.id,rival:v?.id??null,other:theirs.owner};
    const a=v?null:ambushForecast(s,q);
    const order=Council.tactics({ruler:f.ruler,urgent:s.factions[theirs.owner]?.holdDays>0,attacking,road:!!v,raid:!!u.raid,
      mine:mine.troops,theirs:theirs.troops,days:rationDays(mine),cityDays:rationDays(b),
      fort:b.fort,rough:naval(b)||b.terrain==='mountain'||b.terrain==='forest',
      needed:v?null:Math.ceil(u.wallLimit*b.troops/100),sortie:u.sortie,
      attackerOdds:battleOdds(s,u,enemy)??50,trap:a && {decisive:a.decisive,chance:a.chance},
      relief:!v && s.forces.some(x=>x.kind==='reinforce' && x.owner===b.owner && (x.destination??x.to)===b.id),
      support:!v && attacking && b.near.some(i=>s.cities[i].owner===f.id && s.cities[i].troops>u.troops)});
    return {order,q};
  }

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
  function campaignLength(s) {
    const days=Math.floor(s.day);
    return {days,years:Math.floor(days/360),months:Math.floor(days%360/30),remainder:days%30};
  }
  function namedSeat(s,c) {
    const ruler=s.factions[c.owner]?.ruler;
    return ruler?c.name+' ('+ruler+')':c.name;
  }
  function log(s, type, text, owner=-1, city=-1, other=-1) {
    const e={id:++s.serial,day:Math.floor(s.day),type,text,owner,city,other};
    // The sender can be an attacker or a besieging army. Record the actual
    // seat holder now so a later occupation or succession cannot rewrite it.
    const holder=s.factions[s.cities[city]?.owner];
    if (holder) e.cityRuler=holder.ruler;
    s.events.unshift(e);
    if (type==='treaty') (s.treaties??=[]).unshift(e);
    if (type==='capture') (s.captures??=[]).unshift(e);
    if (s.events.length > 600) s.events.length = 600;
  }
  // Reports precede unanswered battle orders, then ordinary proposals.
  // Keep all three in the save. Reading a report never replays a dawn.
  function interrupt(s,item) {
    if (!s.pending) {s.pending=item;return;}
    if (s.pending.kind!=='report') {
      s.offers.unshift(s.pending);
      s.pending=item;
      return;
    }
    let i=0;
    while (s.offers[i]?.kind==='report') i++;
    s.offers.splice(i,0,item);
  }
  function awaitingOrders(s) {
    return s.pending?.kind==='battle' || s.pending?.kind==='report' && s.offers.some(q=>q.kind==='battle');
  }
  function notify(s,channel,other,headline,text,city=-1,force=null) {
    if (s.player<0 || !s.factions[other] || other===s.player ||
        (channel==='battle'?s.autoBattle:s.autoDiplomacy)) return;
    // A broken garrison, a capture and a fallen court can all be the
    // outcome of one encounter. Show those lines under one Resume button.
    const prior=s.pending && [s.pending,...s.offers].find(q=>q.kind==='report' &&
      q.day===s.day && q.channel===channel && q.other===other && q.force===force);
    if (prior) {
      if (!prior.lines.includes(text)) prior.lines.push(text);
      if (force!=null) prior.headline=headline;
      return;
    }
    interrupt(s,{kind:'report',channel,day:s.day,other,headline,lines:[text],city,force});
  }
  function diplomaticReport(s,headline,e=s.events[0]) {
    if (s.autoDiplomacy || (![e.owner,e.other].includes(s.player) && !e.parties?.includes(s.player))) return;
    notify(s,'diplomacy',e.owner===s.player?e.other:e.owner,headline,e.text,e.city);
  }
  function battleReport(s,u,headline,e=s.events[0]) {
    if (s.autoBattle || ![e.owner,e.other].includes(s.player)) return;
    const encounter=u.phase==='clash' && u.rival!=null?Math.min(u.id,u.rival):u.id;
    notify(s,'battle',e.owner===s.player?e.other:e.owner,headline,e.text,e.city,encounter);
  }
  function resumeReport(s) {
    if (s.pending?.kind!=='report') return false;
    const {completeDawn}=s.pending;
    s.pending=s.offers.shift()||null;
    if (completeDawn) dawn(s,true);
    return true;
  }
  function territory(s, f) { return s.cities.filter(c => c.owner === f.id); }
  function local(s, c) { return c.near.map(id => s.cities[id]); }
  function create(world, scenarioIndex=0, player=0, seed=208, {ai='dynamic',legacySuccession=false}={}) {
    const setup = world.scenarios[scenarioIndex];
    const courts = setup.factions || world.factions;
    if (ai!=='dynamic' && ai!=='classic' && !(Number.isInteger(ai) && ai>=0 && ai<courts.length))
      throw new RangeError('Choose a council mode or an active court.');
    const links = world.links.map(([a,b]) => [a,b]);
    const cities = world.cities.map((c,id) => ({
      ...c, id, near:[], owner:setup.owners[id], origin:setup.owners[id],
      training:c.training ?? 56, loyalty:c.loyalty ?? 70, fort:c.fort ?? 48,
      yield:c.yield ?? 1, commerce:c.commerce ?? 1, governor:'', cooldown:0,
      strain:0, damage:0, governorSkill:32, defence:36, lastSupply:-30
    }));
    for (const [a,b] of links) { cities[a].near.push(b); cities[b].near.push(a); }
    const s = {ai, day:0, year:setup.year, scenario:scenarioIndex, player, seed:seed >>> 0,
      historical:setup.year===208 && world.factions.length>=9 && world.factions[0].ruler==='Cao Cao',
      serial:0, forces:[], events:[], captures:[], result:null, links, cities,
      required:Math.ceil(cities.length * 2 / 3)};
    if (legacySuccession) s.legacySuccession=true;
    const parallel = val => courts.map(() => val);
    s.factions = courts.map((f,id) => {
      const [policy,posture,diplomacy,research] = factions208[f.house??id] ||
        (f.raiding?['mobilize','expand','trade','arms']:['balanced','balanced','trade','roads']);
      const own = cities.filter(c => c.owner===id);
      const capital = setup.capitals?.[id] ?? own[0]?.id ?? -1;
      const officers = f.officers.map((o,i) => {
        if (typeof o === 'string') o = {name:o, command:60, governance:60};
        const base = own.find(c=> c.name===o.city || c.id===o.city);
        return {...o, city:base?.id ?? (i===0 ? capital : own[i%own.length]?.id ?? -1), force:null};
      });
      return {...f,id,capital,officers,policy,posture:f.openingPosture||posture,diplomacy,research,
        cities:own.length, relations:parallel(0), allies:[], pacts:[], wars:[],
        target:-1, doctrine:'adapt', stances:parallel('auto'), holdDays:0,
        prestige:clamp(36+own.length*1.1+(officers[0]?.governance??60)*.2),
        levels:{agriculture:0,roads:0,arms:0}, progress:{agriculture:0,roads:0,arms:0},
        next:4 + Math.floor(random(s)*14), position:0};
    });
    for (const f of s.factions) if (dynamic(s,f)) memory(s,f);
    initializeRelations(s,setup);
    initializeDeployment(s);
    for (const c of cities) govern(s,c);
    restoreDistricts(s);
    households(s,world);
    tally(s);
    const p=s.factions[player];
    log(s,'council',p ? p.ruler+' entrusts the realm to the council.' : 'The courts gather. All rulers act independently.',player,p?.capital);
    return s;
  }

  // Change command without rebuilding the campaign or advancing its clock.
  // Keep the active court's expedition in the original save slot for old maps.
  function switchRuler(s,id) {
    if (s.pending || !Number.isInteger(id) || (id!==-1 && !s.factions[id]?.cities)) return false;
    if (id===s.player) return true;
    s.autoDiplomacy=s.autoBattle=true;
    const outgoing=s.factions[s.player];
    if (outgoing?.outmatched==='ambush') outgoing.outmatched='wait';
    if (s.voyages) {
      s.factions[s.voyages.owner].voyages=s.voyages;
      delete s.voyages;
    }
    s.player=id;
    const incoming=s.factions[id];
    if (incoming?.joint) {
      delete s.factions[incoming.joint.partner].joint;
      delete incoming.joint;
    }
    if (incoming) {delete incoming.fronts; delete incoming.second;}
    if (dynamic(s,outgoing)) memory(s,outgoing);
    const f=s.factions[id];
    if (f?.outmatched==='ambush') f.outmatched='wait';
    if (f?.voyages) {
      s.voyages=f.voyages;
      delete f.voyages;
    }
    if (['eliminated','heartland'].includes(s.result?.reason)) s.result=null;
    return true;
  }
  function tally(s) {
    for (const f of s.factions) {
      f.cities=f.gold=f.food=f.troops=f.population=f.farmers=f.children=0;
      f.command=f.officers[0]?.command ?? 45;
      f.governance=f.officers[0]?.governance ?? 45;
    }
    for (const c of s.cities) {
      const f=s.factions[c.owner];
      if (!f) continue;
      f.cities++;
      f.gold+=Math.floor(c.gold);
      f.food+=Math.floor(c.food);
      f.farmers+=c.farmers;
      f.children+=c.children;
      c.population=c.farmers+c.children+c.troops;
      f.population+=c.population;
      f.troops+=c.troops;
    }
    for (const u of s.forces) {
      const f=s.factions[u.owner];
      f.troops+=u.troops;
      f.population+=u.troops;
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
    if (s.defences.length) pruneDefences(s);
  }
  function govern(s,c) {
    const court=s.factions[c.owner];
    const staff = court?.officers.filter(o=>o.force===null && o.city===c.id) || [];
    const civil=staff.reduce((a,b)=>a && a.governance>b.governance?a:b,null);
    c.governor=civil?.name || (court?'Local magistrate':'Local elders');
    c.governorSkill=civil?.governance ?? 32;
    c.defence=staff.reduce((n,o)=>Math.max(n,o.command),36);
  }

  // Only the Jiangxia front is actively campaigning in spring 208.
  // A feud, even a bitter one, does not authorize an army to march.
  function initializeRelations(s,setup) {
    s.autoDiplomacy=true;
    s.autoBattle=true;
    s.defences=[];
    s.pending=null;
    s.offers=[];
    s.embassies={};
    if (s.historical) {
      for (const [a,b,value] of [
        [0,1,-42],[0,6,-38],[0,2,-28],[0,7,36],[0,4,16],
        [1,6,84],[1,2,24],[2,6,-75],[3,5,-39],[2,8,12],[4,3,8]
      ]) relation(s,a,b,value,false);
      for (const f of s.factions) if (f.raiding) relation(s,f.id,f.raiding.target,-42,false);
      if(s.factions.length>9){
        relation(s,4,10,-30,false);
        relation(s,18,19,29,false);
        relation(s,19,20,34,false);
        log(s,'treaty','Saro watches the strait. Boats from Tsushima and Iki may raid the coast. The other frontiers remain at peace.');
      }else log(s,'treaty','All other pairs of courts are neutral, with no treaty in force.');
      s.events[0].parties=s.factions.map(f=>f.id);
      log(s,'treaty','Zhang Lu and Liu Zhang guard the passes. Their feud has yet to become a campaign.',3,-1,5);
      log(s,'treaty','Cao Cao trains a fleet at Ye. His fronts with Liu Bei and Liu Biao are quiet.',0,s.factions[0].capital,1);
      s.events[0].parties=[0,1,6];
      log(s,'treaty','Liu Biao shelters his ally Liu Bei, who holds Xinye for Jing.',6,s.factions[1].capital,1);
      const ford=s.cities.find(c=>c.name==='Xiakou');
      log(s,'treaty','Sun Quan and Liu Biao are at war. Sun Quan is preparing to attack Huang Zu in Jiangxia.',2,ford?.id,6);
    } else if (setup.relations) {
      log(s,'treaty',setup.summary);
      s.events[0].parties=s.factions.map(f=>f.id);
      for (const [a,b,value] of setup.relations) relation(s,a,b,value);
      for (const f of s.factions) if (f.raiding) relation(s,f.id,f.raiding.target,-42,false);
    } else log(s,'treaty','The courts begin at peace.');
    s.opening=s.events.slice();
  }
  function restoreRelations(s) {
    // Keep the original councils for saves made before the mode was recorded.
    s.ai??='classic';
    for (const f of s.factions) if (dynamic(s,f)) memory(s,f);
    if (!s.captures) upgradeChronicle(s);
    restoreDistricts(s);
    s.defences??=[];
    if (!s.cities[0].ages) {
      households(s);
      tally(s);
    }
    s.autoDiplomacy??=true;
    s.autoBattle??=true;
    s.offers??=[];
    s.pending??=null;
    s.embassies??={};
    // Old hired siege trains had stores but no soldiers. Recall them
    // without applying any more damage or reopening a zero-man battle.
    for (const u of s.forces.slice()) if (u.kind==='engineers') {
      const b=s.cities[u.to];
      const q=[s.pending,...s.offers].find(q=>q?.kind==='battle' && q.force===u.id);
      if (q) Object.assign(q,{kind:'report',channel:'battle',day:s.day,city:b.id,
        headline:'Siege crew recalled',lines:['The engineers at '+b.name+' have no army to protect them. They return with their remaining stores.'],completeDawn:true});
      turnBack(s,u,u.phase==='battle'?1:u.progress||0);
    }
    // Upgrade an unanswered gate prompt from an earlier release. A saved
    // plan already being fought remains in force. No random draw is consumed.
    if (s.pending?.kind==='battle' && s.pending.rival==null) {
      const u=s.forces.find(a=>a.id===s.pending.force);
      if (u?.kind==='attack' && !u.raid && s.pending.attacking && !s.pending.options.includes('withdraw'))
        s.pending.options.splice(3,0,'withdraw');
      if (u?.kind==='attack' && u.wallLimit==null) {
        const forecast=fortForecast(s,u);
        u.wallLimit=forecast.limit;
        u.sortie=forecast.sortie;
        s.pending.recommended=s.pending.attacking?forecast.attack:forecast.defend;
      }
    }
    if (ambushForecast(s) && !s.pending.options.includes('ambush')) s.pending.options.push('ambush');
    // An older save may have started with three wars. Preserve its campaign
    // and label a dated status report instead of inventing a replacement past.
    if (!s.opening) {
      const previous=s.serial;
      log(s,'treaty','All courts without a recorded agreement or war are neutral.');
      s.events[0].parties=s.factions.filter(f=>f.cities).map(f=>f.id);
      for (const f of s.factions) for (const [key,label] of [
        ['allies','are allies'],['pacts','have safe passage'],['wars','are at war']
      ]) for (const id of f[key]) if (f.id<id)
        log(s,'treaty',f.ruler+' and '+s.factions[id].ruler+' '+label+' on resuming the campaign.',f.id,-1,id);
      s.opening=s.events.filter(e=>e.id>previous);
    }
  }
  const pairKey=(a,b)=>Math.min(a,b)+'/'+Math.max(a,b);
  function status(f,b) {
    return f.allies.includes(b)?'allies':f.pacts.includes(b)?'pacts':f.wars.includes(b)?'wars':'';
  }
  // A call binds only its actual participants, on both sides of the front.
  // Existing wars at the start of a scenario do not imply a call to arms.
  function pruneDefences(s) {
    s.defences=s.defences.filter(w=>{
      const enemy=s.factions[w.enemy];
      w.members=w.members.filter(i=>s.factions[i].cities && enemy.wars.includes(i));
      return enemy.cities && w.members.length>=2;
    });
  }
  function onFront(w,a,b) {
    return w.enemy===a?w.members.includes(b):w.enemy===b && w.members.includes(a);
  }
  function peaceLock(s,a,b) {
    let lock=null;
    for (const w of s.defences) {
      if (!onFront(w,a,b) || w.decisive || s.day-w.last>180) continue;
      if (!lock || w.last>lock.last) lock=w;
    }
    return lock;
  }
  function engagement(s,a,b,landslide=false) {
    for (const w of s.defences) if (onFront(w,a,b)) {
      w.last=s.day;
      if (landslide && !w.decisive) {
        w.decisive=true;
        log(s,'treaty','A decisive victory frees the allies facing '+s.factions[w.enemy].ruler+' to negotiate separate peace.',a,-1,b);
        s.events[0].parties=[w.enemy,...w.members];
        diplomaticReport(s,'Separate peace permitted');
      }
    }
  }
  function joinDefence(s,defender,ally,enemy) {
    const f=s.factions[defender], g=s.factions[ally];
    if (!f.wars.includes(enemy) || !f.allies.includes(ally)) return;
    if (!g.wars.includes(enemy)) relation(s,enemy,ally,-82);
    // Two calls that share a combatant against this enemy form one front.
    const groups=s.defences.filter(w=>w.enemy===enemy && (w.members.includes(defender) || w.members.includes(ally)));
    if (groups.some(w=>w.members.includes(defender) && w.members.includes(ally))) return;
    const members=new Set([defender,ally,...groups.flatMap(w=>w.members)]);
    s.defences=s.defences.filter(w=>!groups.includes(w));
    s.defences.push({enemy,members:[...members],last:s.day});
    log(s,'treaty',g.ruler+' joins '+f.ruler+' in defence against '+s.factions[enemy].ruler+
      '. Separate peace requires a decisive victory or more than six months without fighting.',ally,-1,enemy);
    s.events[0].parties=[enemy,...members];
    if (s.player===ally) notify(s,'diplomacy',defender,'Defensive alliance',s.events[0].text);
    else diplomaticReport(s,'A court joins the war');
  }
  function declareWar(s,enemy,defender,value) {
    const f=s.factions[defender];
    const active=f.wars.includes(enemy), broken=f.allies.includes(enemy) || f.pacts.includes(enemy);
    relation(s,enemy,defender,value);
    if (active) return;
    remember(s,defender,enemy,'attack');
    if (broken) remember(s,defender,enemy,'betrayal');
    for (const id of f.allies) {
      const ally=s.factions[id];
      if (!ally.cities || ally.stances[enemy]==='peace') continue;
      if (ally.wars.includes(enemy)) joinDefence(s,defender,id,enemy);
      else if (!status(ally,enemy) && (s.embassies[pairKey(id,enemy)]||0)<=s.day)
        propose(s,id,enemy,'aid',f.ruler+' calls on '+ally.ruler+' for help against '+s.factions[enemy].ruler+'.','',defender);
    }
  }
  function relation(s,a,b,value,announce=true) {
    const f=s.factions[a], g=s.factions[b];
    if (!f || !g || a===b) return;
    const prior=status(f,b);
    if (f.stances[b]==='war' || g.stances[a]==='war') value=Math.min(value,-55);
    value=clamp(value,-100,100);
    const next=value>=73?'allies':value>=48?'pacts':value<=-46?'wars':'';
    for (const [x,y] of [[f,b],[g,a]]) {
      x.relations[y]=value;
      if (prior!==next) {
        if (prior) x[prior]=x[prior].filter(i=>i!==y);
        if (next) x[next].push(y);
      }
    }
    if (prior==='wars' && next!=='wars') pruneDefences(s);
    if (prior!==next && announce) {
      const text={allies:'form a defensive alliance',pacts:'agree to safe passage',wars:'are at war'};
      log(s,'treaty',f.ruler+' and '+g.ruler+' '+(text[next]||(prior==='wars'?'cease hostilities':'end their agreement'))+'.',a,-1,b);
    }
  }
  // Use the same assessment for automatic decisions and advice at a pause.
  function leanStores(f) {
    return f.food<90*(civilianGrain(f)+f.troops/200) || f.gold<f.cities*90;
  }
  function advice(s,kind,other,incoming) {
    const home=s.factions[s.player], rival=s.factions[other];
    const peace=home.stances[other]==='peace';
    const lean=leanStores(home);
    if (kind==='war') {
      if (peace) return false;
      if (incoming) {
        const threatened=home.troops*2<rival.troops || lean;
        return !(home.posture==='hold' && threatened && s.cities[home.capital].loyalty>50);
      }
      return home.posture!=='hold' && (!lean || home.troops>rival.troops*2);
    }
    if (kind==='break') return !peace && (!lean || home.target===other);
    if (kind==='alliance' || kind==='pact') return peace || home.diplomacy!=='isolate';
    return true;
  }
  // Proposals are plain data, so a saved game can be resumed mid-decision.
  // The pair cooldown prevents the same envoys from returning every month.
  function propose(s,a,b,kind,reason,effect='',place=-1) {
    const f=s.factions[a], g=s.factions[b];
    if (!f?.cities || !g?.cities || a===b) return;
    const key=pairKey(a,b);
    if (s.pending?.key===key || s.offers.some(q=>q.key===key)) return;
    if (kind==='war' && (s.embassies[key]||0)>s.day) return;
    if (kind!=='war' && kind!=='aid' && peaceLock(s,a,b)) return;
    const involved=s.player===a || (s.player===b && kind!=='aid');
    const other=kind==='aid'?place:s.player===a?b:a, incoming=kind==='war' && b===s.player;
    const title={accord:'Settlement',alliance:'Alliance',pact:'Safe passage',truce:'Ceasefire',war:'War council',aid:'Call to arms',break:'End the pact'}[kind];
    const terms={
      accord:'Accept the transfer or leave the districts with their current rulers.',
      alliance:'Defend one another and open trade routes.',
      aid:'Join the defensive war. Separate peace requires a decisive victory or more than six months without fighting on any allied front against this enemy.',
      pact:'Permit trade and stop attacks between the two courts.',
      truce:'Recall attacking armies and suspend hostilities for six months.',
      war:incoming?'Resist now, or concede six months of peace at a cost of 10 loyalty in your capital.':'Declare war and allow commanders to attack when ready.',
      break:'End the agreement and its trade benefits. Both courts remain at peace.'
    };
    const offer={key,a,b,kind,other,title,effect,incoming,reason,place,
      text:reason+' '+terms[kind],
      accept:kind==='war'?(incoming?'Resist':'Declare war'):kind==='break'?'End pact':'Accept',
      decline:kind==='war'?(incoming?'Concede':'Stand down'):'Decline',
      recommended:!involved || advice(s,kind,other,incoming)};
    if (!involved && s.ai!=='classic') {
      // Only a belligerent can declare or break. Treaties need both courts.
      // Scripted transfers stay subject to their original eligibility tests.
      if (kind==='aid' && dynamic(s,f)) offer.recommended=councilReply(s,f,g,offer);
      else if (kind==='war' && dynamic(s,g) && !effect) {
        offer.recommended=councilReply(s,g,f,offer);
        offer.conceded=!offer.recommended;
      } else if (['pact','alliance','truce'].includes(kind) || effect==='xiang') {
        offer.recommended=(!dynamic(s,f) || councilReply(s,f,g,offer)) &&
          (!dynamic(s,g) || effect==='xiang' || councilReply(s,g,f,offer));
      }
    }
    if (involved && !s.autoDiplomacy) {
      if (s.pending) s.offers.push(offer);
      else s.pending=offer;
      log(s,'treaty',title+' with '+s.factions[other].ruler+' awaits your decision.',s.player,-1,other);
    } else settle(s,offer,offer.recommended,involved?'Your council':'');
  }
  function resolveOffer(s,accept) {
    if (!s.pending || ['battle','report'].includes(s.pending.kind) || typeof accept!=='boolean' || s.result) return false;
    const offer=s.pending;
    s.pending=s.offers.shift()||null;
    settle(s,offer,accept,'You');
    tally(s);
    return true;
  }
  function settle(s,o,accept,who) {
    const {a,b,key,kind,other}=o;
    const f=s.factions[a], g=s.factions[b];
    if (!f.cities || !g.cities) {
      log(s,'treaty','The talks between '+f.ruler+' and '+g.ruler+' lapse after a court falls.',a,-1,b);
      diplomaticReport(s,'Talks have lapsed');
      return;
    }
    if (kind!=='war' && kind!=='aid' && peaceLock(s,a,b)) {
      log(s,'treaty','Talks between '+f.ruler+' and '+g.ruler+' lapse under the defensive alliance.',a,-1,b);
      diplomaticReport(s,'Talks have lapsed');
      return;
    }
    s.embassies[key]=s.day+180;
    if (who) {
      const outcome=accept?o.accept:o.decline;
      log(s,'treaty',who+' chose “'+outcome+'” in talks with '+s.factions[other].ruler+'. '+o.reason,s.player,-1,other);
      diplomaticReport(s,o.title+' · '+outcome);
    }
    if (!accept) {
      if (o.incoming || o.conceded) {
        const c=s.cities[g.capital];
        c.loyalty=clamp(c.loyalty-10);
        log(s,'treaty',g.ruler+' secures six months of peace. '+c.name+' loses 10 loyalty.',b,c.id,a);
        diplomaticReport(s,'Peace secured');
      }
      return;
    }
    if (kind==='truce') {
      remember(s,a,b,'truce'); remember(s,b,a,'truce');
    }
    if (['truce','pact','alliance','accord'].includes(kind)) {
      count(s,'treaties',a); count(s,'treaties',b);
    }
    if (kind==='aid') return joinDefence(s,o.place,a,b);
    if (kind==='war') declareWar(s,a,b,-82);
    else if (kind!=='accord') {
      relation(s,a,b,{alliance:86,pact:60,truce:-12,break:12}[kind]);
      // An agreement between two other courts can be directed at us.
      if (kind==='alliance' && f.allies.includes(b) &&
          ((o.effect==='coalition' && s.player===0) || f.wars.includes(s.player) && g.wars.includes(s.player))) {
        notify(s,'diplomacy',a,'Alliance against your court',f.ruler+' and '+g.ruler+
          ' have formed a defensive alliance against '+s.factions[s.player].ruler+'.');
      }
    }
    if (o.effect) settlement(s,o);
  }
  function set(s,patch) {
    const f=s.factions[s.player];
    if (!f || s.result || s.pending) return false;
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
    const risk=patch.outmatched;
    if (risk!==f.outmatched && (risk==='wait' || (risk==='ambush'&&!s.autoBattle) ||
        (risk==='raid'&&f.raiding))) {
      f.outmatched=risk;
      edited=true;
    }
    const r=patch.rival;
    if (Number.isInteger(r) && r!==f.id && s.factions[r]?.cities &&
        ['auto','peace','war'].includes(patch.stance) && f.stances[r]!==patch.stance) {
      if (patch.stance==='peace' && peaceLock(s,f.id,r)) return edited;
      f.stances[r]=patch.stance;
      const rival=s.factions[r].ruler;
      if (patch.stance==='war') {
        if (f.wars.includes(r)) log(s,'treaty','You order the war with '+rival+' to continue.',f.id,-1,r);
        declareWar(s,f.id,r,-86);
        s.embassies[pairKey(f.id,r)]=s.day+180;
      } else {
        const peace=patch.stance==='peace';
        if (peace) s.embassies[pairKey(f.id,r)]=0;
        log(s,'treaty',peace?'Your envoys seek peace with '+rival+'.':'You return talks with '+rival+' to the council.',f.id,-1,r);
      }
      edited=true;
    }
    return edited;
  }
  // A court without the means to defend itself can seek incorporation.
  // A capable ally, a plausible recovery or a human ruler keeps it independent.
  function submission(s,f,g,war) {
    const [weak,strong]=f.cities<g.cities?[f,g]:[g,f];
    if (weak.id===s.player || weak.cities*2.6>strong.cities || weak.cities>8 ||
        strong.cities<8 || weak.troops*2.7>strong.troops) return false;
    if (s.pending && [s.pending,...s.offers].some(q=>q.a===weak.id && q.effect==='submission')) return false;
    const dependent=s.historical && ((weak.id===6 && weak.ruler==='Liu Cong' && [0,1,2].includes(strong.id)) ||
      (weak.id===8 && strong.id===2) || (weak.id===7 && strong.id===0));
    const patron=weak.allies.some(i=>i!==strong.id && s.factions[i].troops>=strong.troops*.55);
    const exhausted=leanStores(weak) || weak.gold<weak.cities*130 ||
      weak.prestige<38 || weak.troops*5<strong.troops || weak.cities*5<=strong.cities;
    if (!dependent && (!war || !exhausted || patron)) return false;
    if (!war && (strong.diplomacy==='isolate' || weak.target===strong.id)) return false;
    const reason=war?'Outmatched in the field, ':'To retain local privileges, ';
    propose(s,weak.id,strong.id,'accord',reason+weak.ruler+' offers the allegiance of '+
      (weak.cities===1?'one district':weak.cities+' districts')+' to '+strong.ruler+'.','submission');
    return true;
  }
  function diplomacy(s) {
    const [cao,,,,,,jing]=s.factions;
    // The succession offer can wait for allied consent during the first
    // campaign year. Recheck ownership and loyalties before offering terms.
    if (s.jingTerms && !peaceLock(s,6,0)) {
      delete s.jingTerms;
      if (s.day<=360 && cao.wars.includes(6)) jingSurrender(s,cao,jing);
    }
    if (s.historical && [600,1320,2160,3060].includes(s.day)) {
      const sun=s.factions[2];
      if (cao.wars.includes(2) && cao.stances[2]!=='war' && sun.stances[0]!=='war' &&
          (s.embassies['0/2']||0)<=s.day && !s.forces.some(u=>u.kind==='attack' &&
            pairKey(u.owner,u.enemy)==='0/2' && u.phase!=='march'))
        propose(s,2,0,'truce','The river armies need time to repair their ships and replenish supplies.');
    }
    if (s.historical && s.day===150 && cao.cities && jing.cities && cao.troops>jing.troops*1.2 &&
        cao.posture!=='hold' && cao.stances[6]!=='peace' && !status(cao,6)) {
      propose(s,0,6,'war','Cao Cao is ready to march south against Liu Biao.');
    }
    const borders=new Set();
    for (const [i,j] of s.links) {
      const a=s.cities[i].owner,b=s.cities[j].owner;
      if (a!==b && a>=0 && b>=0) borders.add(pairKey(a,b));
    }
    if (s.historical && s.day===4140) {
      const [,bei,sun]=s.factions;
      // A continuing dispute over Jing can end the southern coalition in 219.
      if (bei.allies.includes(2) && borders.has('1/2') && sun.cities>=5 && bei.cities>=5 &&
          jointOrder(s,sun)?.partner!==1 && sun.posture!=='hold' && sun.stances[1]!=='peace' && sun.troops>bei.troops*.4) {
        if (sun.wars.includes(0) && sun.stances[0]!=='war' && cao.stances[2]!=='war')
          propose(s,2,0,'truce','Sun Quan seeks a free hand in Jing while the northern army faces Liu Bei.');
        propose(s,2,1,'war','Sun Quan disputes Liu Bei’s claims in Jing. War would end their defensive alliance.','jingClaim');
      }
    }
    const hasFront=f=>f.wars.some(i=>borders.has(pairKey(f.id,i)));
    // After the historical opening, a delegated expansion policy needs a
    // candidate even if every available border currently has safe passage.
    // Use normal proposals, cooldowns and manual replies, never a direct war.
    const home=s.factions[s.player];
    const delegated=home?.cities && s.day>=4200 && home.posture==='expand' && home.target<0 &&
      !hasFront(home) && !leanStores(home);
    const candidate=delegated?s.factions.filter(g=>g.cities && borders.has(pairKey(home.id,g.id)) &&
      !home.allies.includes(g.id) && home.stances[g.id]==='auto' && g.stances[home.id]!=='peace')
      .sort((a,b)=>home.relations[a.id]-home.relations[b.id] || a.troops-b.troops)[0]:null;
    for (const f of s.factions) {
      if (!f.cities) continue;
      for (const g of s.factions) {
        if (f.id>=g.id || !f.cities || !g.cities) continue;
        const a=f.id, b=g.id, key=pairKey(a,b), before=f.relations[b], state=status(f,b);
        const talks=f.stances[b]==='peace' || g.stances[a]==='peace';
        const ordered=f.stances[b]==='war' || g.stances[a]==='war';
        if (ordered || s.pending?.key===key || s.offers.some(q=>q.key===key)) continue;
        const open=(s.embassies[key]||0)<=s.day;
        const border=borders.has(key);
        if (open && border && s.day>=4500 && s.day%180===0 && submission(s,f,g,state==='wars')) continue;
        // An incursion still needs a war. Respect safe passage, human orders,
        // diplomatic cooldowns and the normal invitation to defensive allies.
        const raider=[f,g].find(x=>x.raiding && x.id!==s.player && x.posture!=='hold' &&
          x.raiding.target===(x===f?b:a) && s.day>=x.raiding.first && !hasFront(x));
        if (raider && open && border && !state && !talks) {
          const rival=raider===f?g:f;
          propose(s,raider.id,rival.id,'war',raider.ruler+' prepares to raid the frontier of '+rival.ruler+'.');
          continue;
        }
        const partners=f.diplomacy==='alliance' || g.diplomacy==='alliance';
        const closed=f.diplomacy==='isolate' || g.diplomacy==='isolate';
        const common=f.wars.some(i=>g.wars.includes(i));
        const contest=f.target===b || g.target===a || dynamic(s,f) && f.second===b || dynamic(s,g) && g.second===a;
        const close=[f,g].some(x=>dynamic(s,x) && (x.cities>=s.required*.65 ||
          x.cities>=16 && s.day-x.council.progress>360 || decisive(s,f,g)));
        const joint=[f,g].some(x=>jointOrder(s,x)?.enemy===(x===f?b:a));
        const names=f.ruler+' and '+g.ruler;
        const pressure=(random(s)-.5)*6+(f.governance+g.governance-140)/34;
        if (state==='wars') {
          const fighting=s.forces.some(u=>u.kind==='attack' &&
            ((u.owner===a && u.enemy===b) || (u.owner===b && u.enemy===a)));
          const west=s.invited && key==='1/5' && s.day<=2280;
          if (open && (talks || !west && !fighting && s.day>360 && (!border || !contest && before>=-50))) {
            propose(s,a,b,'truce',names+' can end the fighting and rebuild their garrisons.');
          } else relation(s,a,b,Math.min(-46,before+Math.round(fighting?-6:2+pressure)));
          continue;
        }
        if (!open) continue;
        if (state==='allies') {
          if (contest && !talks && s.day>540 && (!common || close))
            propose(s,a,b,'break',names+' have competing claims on the frontier.');
          continue;
        }
        const canInvade=(x,y)=>!leanStores(x) && x.farmers>=4*x.troops &&
          (!(x.restUntil>s.day) || dynamic(s,x) && multiFront(s,x)) &&
          (x.target===y.id || dynamic(s,x) && x.second===y.id || x===home && y===candidate && !hasFront(x)) && x.posture!=='hold' &&
          (x.id===s.player || !hasFront(x) || dynamic(s,x) && multiFront(s,x) && x.wars.length<2 || s.day>3800 && x.cities>=12 && x.wars.length<2);
        const first=canInvade(f,g)?f:canInvade(g,f)?g:null;
        // Do not open simultaneous fronts just because a rating drifted.
        // Historic windows constrain AI initiative, never explicit orders.
        const after=warWindow(s,key);
        if (border && first && !talks && (s.day>=after || first.id===s.player)) {
          const last=first===f?g:f;
          if (state==='pacts') propose(s,a,b,'break',names+' dispute the frontier.');
          else if (before<=-32 || dynamic(s,first) && (joint || close || last.holdDays>0)) propose(s,first.id,last.id,'war',first.ruler+' claims the borderlands of '+last.ruler+'.');
          else relation(s,a,b,Math.max(-45,Math.round(before+pressure-11)));
          continue;
        }
        let delta=pressure;
        if (talks) delta+=closed?5:13;
        else if (closed || contest) delta-=before*.12;
        else if (common) delta+=partners?7:3;
        else if (border && before>=5) delta+=partners?2:1;
        else delta-=before*.04;
        const value=Math.round(before+delta);
        if (state==='pacts') {
          if (partners && !closed && common && value>=73)
            propose(s,a,b,'alliance',names+' face a common enemy.');
          else relation(s,a,b,clamp(value,48,72));
        } else if ((talks || !closed && !contest && (border || common)) && value>=48) {
          propose(s,a,b,'pact',names+' could open their roads to trade.');
        } else relation(s,a,b,clamp(value,-45,47));
      }
    }
  }

  // One grain in the existing inventory represents 400 food portions.
  // Under normal conditions four farmers harvest eight portions. Their
  // own meals cost four and one soldier costs two, leaving two for storage.
  const portions=400, sum=xs=>xs.reduce((a,b)=>a+b,0);
  const spread=(n,years)=>Array.from({length:years},(_,i)=>Math.floor((i+1)*n/years)-Math.floor(i*n/years));
  function households(s,world) {
    // Three shares around the opening garrisons, one across the original
    // depots. For a legacy campaign include soldiers already on the road.
    for (const f of s.factions) {
      const land=territory(s,f);
      if (!land.length) continue;
      const field=sum(s.forces.filter(u=>u.owner===f.id).map(u=>u.troops));
      const total=field+sum(land.map(c=>c.troops));
      const weight=sum(land.map(c=>c.population))||1;
      let left=total+3*field;
      for (const c of land) {
        const base=world?.cities[c.id];
        const share=base?base.troops:c===land.at(-1)?left:Math.floor((total+3*field)*c.population/weight);
        left-=share;
        c.farmers=3*c.troops+share;
        c.children=Math.round(c.farmers*5/16);
        c.ages=[...spread(c.children,10),...spread(c.farmers,40)];
        c.farmland=c.farmers;
        c.service=spread(c.troops,32);
        if (base) {
          // Keep local differences in the opening magazines, now feeding
          // the whole community, including ten dependent age groups.
          const days=base.troops?base.food*200/base.troops:450;
          c.food=Math.ceil(dailyGrain(c)*clamp(days/3,110,320));
        }
      }
    }
    for (const u of s.forces) if(u.troops) u.service=spread(u.troops,32);
  }
  // Move whole people while keeping the distribution of ages. Cumulative
  // rounding conserves even a single recruit across a split or a merger.
  function transferAges(from,to,count,start=0,offset=0) {
    if (!count) return;
    let total=0,seen=0,moved=0;
    for (let i=start;i<from.length;i++) total+=from[i];
    if (!total) return;
    for (let i=start;i<from.length;i++) {
      seen+=from[i];
      const n=Math.round(seen*count/total)-moved;
      from[i]-=n;
      if (to) to[i-start+offset]+=n;
      moved+=n;
    }
  }
  function service(u) {
    // Custom scenarios and old saves may have only a total strength.
    if (!u.service || sum(u.service)!==u.troops) u.service=spread(u.troops,32);
    return u.service;
  }
  function changeLevy(f,c,men) {
    if (men>0) transferAges(c.ages,service(c),men,18);
    else transferAges(service(c),c.ages,-men,0,18);
    c.troops+=men; c.farmers-=men;
    f.troops+=men; f.farmers-=men;
  }
  // A recruit removes one farmer AND adds one soldier. Require a strict
  // surplus after drafting, including soldiers serving away from home.
  const draftRoom=f=>Math.max(0,Math.floor((f.farmers-4*f.troops-1)/5));
  const civilianGrain=c=>((c.farmers||0)+(c.children||0))/portions;
  const seasonFactor=month=>month>=8 && month<=10?1.88:month<=2 || month===12?.38:.87;
  function harvest(f,c) {
    // Daily average over the entire crop year. Farm improvements increase
    // the yield of the available fields. Idle land produces nothing.
    const skill=(1+(c.governorSkill-60)*.001+(f.governance-70)*.001)*(1-c.damage*.005);
    const quality=c.yield>0?1+(c.yield-1)*.55:0;
    return 2*Math.min(c.farmers,c.farmland)*quality*skill*irrigationFactor(c)*
      (1+f.levels.agriculture*.12)*(f.policy==='prosperity'?1.12:1)/portions;
  }
  function farmReport(s,f,city) {
    const land=city?[city]:territory(s,f);
    let crops=0,civil=0,army=0,maturing=0,births=0;
    for (const c of land) {
      if (!s.forces.some(u=>u.to===c.id && encircles(u,c))) crops+=harvest(f,c);
      civil+=civilianGrain(c);
      army+=c.troops/200;
      maturing+=c.ages[9];
      births+=c.births||0;
    }
    if (!city) for (const u of s.forces) if (u.owner===f.id) army+=dailyGrain(u);
    const {farmers,troops,children}=city||f;
    return {farmers,children,troops,civil,army,crops,net:crops-civil-army,
      maturing,births,room:draftRoom(f),ratio:troops?farmers/troops:null};
  }
  function ageYear(s) {
    // Anniversaries fall on 1 March. People work from age 10 through 49.
    // Army cohorts keep their birthdays on campaign and on discharge.
    for (const u of [...s.cities,...s.forces]) if (u.troops) {
      const ages=service(u);
      combatLoss(u,ages.pop(),true);
      ages.unshift(0);
    }
    for (const c of s.cities) {
      const f=s.factions[c.owner];
      if (!f) continue;
      c.farmers+=c.ages[9]-c.ages.pop();
      c.children-=c.ages[9];
      c.ages.unshift(0);
      const pairs=Math.floor((sum(c.ages.slice(18,38))+sum(service(c).slice(0,20)))/2);
      // A local seeded potential of 5–10 births over 20 family years.
      // Food above the current mouths and a two-month safety stock has
      // to support each additional dependent for the coming year.
      const roll={seed:Math.imul(c.id+1,0x9e3779b1)^Math.imul(s.day,0x85ebca6b)^s.seed};
      const potential=pairs*(5+Math.floor(random(roll)*6))/20;
      const need=dailyGrain(c),surplus=(harvest(f,c)-need)*portions;
      // Set aside food for ten overlapping age groups, even in a bumper year.
      const yearlyPlaces=(surplus+c.children)/10;
      const spare=(c.food-need*60)*portions/360;
      const sealed=s.forces.some(u=>u.to===c.id && encircles(u,c));
      c.births=c.strain || sealed || c.hungryYear?0:Math.max(0,Math.floor(Math.min(potential,surplus,yearlyPlaces,spare)));
      c.hungryYear=false;
      c.levied=0;
      c.children+=c.births;
      c.ages[0]=c.births;
    }
    tally(s);
  }
  // Shared by the ledger, supply requests, map and first-contact estimates.
  // Fortified defenders and marching columns still eat the regular ration.
  function dailyGrain(unit) {
    return civilianGrain(unit)+unit.troops*(unit.phase==='battle' && unit.plan==='siege'?1.35:1)/200;
  }
  function dailyPay(f,c,men=c.troops) {
    return men/4200+.07*f.officers.length/Math.max(f.cities,1)+c.damage*.006;
  }
  function restoreDistricts(s) {
    for (const c of s.cities) {
      c.irrigation??=40;
      c.flood??=floodplain(c)?30:0;
      c.project??='auto';
      c.rewardLimit??=100;
      c.nominee??='';
    }
    for (const unit of [...s.cities,...s.forces])
      unit.weapons??=Math.floor(unit.troops*(.50+(unit.training??50)*.004));
    for (const f of s.factions) for (const o of f.officers) {
      o.intelligence??=Math.round(.4*o.command+.6*o.governance);
      o.loyalty??=o===f.officers[0]?100:clamp(38+Math.round((o.governance+o.command)*.25),55,90);
    }
  }
  const floodplain=c=>['river','coast'].includes(c.terrain);
  const irrigationFactor=c=>.9+c.irrigation*.0025;
  const coverage=u=>u.troops?Math.min(1,(u.weapons??u.troops)/u.troops):0;
  const projects=['auto','irrigation','flood','training','weapons','save'];
  function districtOrder(s,id,patch) {
    const c=s.cities[id],f=s.factions[s.player];
    if (!c || !f || c.owner!==f.id || s.pending || s.result) return false;
    if (projects.includes(patch.project) && (patch.project!=='flood' || floodplain(c))) c.project=patch.project;
    else if (Number.isInteger(patch.rewardLimit) && patch.rewardLimit>=0 && patch.rewardLimit<=100)
      c.rewardLimit=patch.rewardLimit;
    else if (patch.nominee==='' || f.officers.some(o=>o!==f.officers[0] && o.name===patch.nominee &&
        o.city===id && o.force===null)) c.nominee=patch.nominee;
    else return false;
    return true;
  }
  function availableGold(f,c) {
    // Keep payroll and a small emergency fund ahead of discretionary work.
    const reserve=30*dailyPay(f,c)+(c.id===f.capital?100:40);
    return c.strain || c.food<dailyGrain(c)*21 ? 0 : Math.max(0,Math.floor(c.gold-reserve));
  }
  function award(f,c,staff,budget) {
    const eligible=staff.filter(o=>o!==f.officers[0] && o.loyalty<100);
    const nominee=eligible.find(o=>o.name===c.nominee);
    const target=nominee || eligible.filter(o=>o.loyalty<70).sort((a,b)=>a.loyalty-b.loyalty ||
      b.command+b.governance-a.command-a.governance)[0];
    if (!target) return null;
    // The ruler must approve an award to the governor. No self-payment.
    const governor=target.name===c.governor?f.officers[0]:null;
    const skill=governor?governor.governance:c.governorSkill;
    const goal=nominee?100:80;
    const cost=Math.min(100,c.rewardLimit,budget,Math.ceil((goal-target.loyalty)*400/Math.max(1,skill)));
    const gain=Math.min(100-target.loyalty,Math.floor(skill*cost/400));
    return gain>0?{target,cost,gain,by:governor?.name||c.governor}:null;
  }
  function marketOpen(c,day) {
    const months=c.commerce>=1.15?3:c.commerce>=.85?2:1;
    return c.role!=='Besieged' && (Math.floor(day/30)+c.id)%3<months;
  }
  function projectQuote(c,budget,day) {
    if (budget<=0 || c.project==='save') return null;
    const auto=c.project==='auto';
    const choices=auto?['weapons','training','flood','irrigation']:[c.project];
    for (const key of choices) {
      if (key==='weapons') {
        if (!marketOpen(c,day) || !c.troops || coverage(c)>=(auto?.8:1)) continue;
        const cost=Math.min(100,budget,Math.ceil((c.troops-c.weapons)/100));
        return {key,cost,gain:cost*100};
      }
      if (c.role==='Besieged') continue;
      if (key==='training') {
        const cost=3+Math.ceil(c.troops/2000);
        if (!c.troops || budget<cost || c.training>=(auto?80:100)) continue;
        const gain=Math.floor(2*c.defence/Math.floor(Math.sqrt(1+c.troops/100)));
        return {key,cost,gain:Math.min(100-c.training,clamp(gain,1,20))};
      }
      if ((key==='flood' && !floodplain(c)) || c[key]>=(auto?80:100)) continue;
      // ATTK's diminishing returns, scaled to a 30-day local work detail.
      const cost=Math.min(100,budget,Math.max(4,Math.floor(Math.sqrt(c.gold)/2)),(100-c[key])*4);
      const gain=Math.floor(Math.sqrt(Math.sqrt((1-c[key]/200)*cost*1.5*c.governorSkill)));
      if (gain>0) return {key,cost,gain:Math.min(100-c[key],gain)};
    }
    return null;
  }
  function districtPlan(s,c,day=(Math.floor(s.day/30)+1)*30) {
    const f=s.factions[c.owner],budget=availableGold(f,c);
    const staff=f.officers.filter(o=>o.city===c.id && o.force===null && (o.rewardDay??-30)<=day-30);
    if (dynamic(s,f)) {
      // Invest in the field army and retain experienced officers. Quote
      // through the usual local budget without writing player preferences.
      const nominee=staff.filter(o=>o!==f.officers[0] && o.loyalty<98).sort((a,b)=>a.loyalty-b.loyalty)[0];
      const project=c.training<98 && coverage(c)>.8?'training':
        coverage(c)<.98 && marketOpen(c,day)?'weapons':'auto';
      c={...c,nominee:nominee?.name||'',project};
    }
    // The first awards under a new ruler wait until the next payroll. This
    // leaves time to nominate an officer before the allegiance review.
    const reward=f.succession?.day===day?null:award(f,c,staff,budget);
    return {reward,work:projectQuote(c,budget-(reward?.cost||0),day),budget,market:marketOpen(c,day)};
  }
  function districtMonth(s,c) {
    if (c.review?.day===s.day) return;
    const {reward,work}=districtPlan(s,c,s.day);
    const review=c.review={day:s.day,work};
    if (reward) {
      const {target,cost,gain,by}=reward;
      c.gold-=cost;
      target.rewardDay=s.day;
      target.loyalty+=gain;
      review.reward={name:target.name,cost,gain,by};
      log(s,'personnel',by+' awards '+cost+' gold to '+target.name+' in '+c.name+
        '. Loyalty rises by '+gain+' to '+target.loyalty+'.',c.owner,c.id);
    }
    if (work) {
      c.gold-=work.cost;
      c[work.key]+=work.gain;
    }
  }
  function loyaltyMonth(s) {
    // Offer retention awards before checking allegiance. Finish the whole
    // review before moving any officers between rosters.
    for (const c of s.cities) {
      const f=s.factions[c.owner];
      if (!f) continue;
      if (c.nominee && !f.officers.some(o=>o.name===c.nominee && o.city===c.id && o!==f.officers[0])) c.nominee='';
      districtMonth(s,c);
    }
    for (const f of s.factions) if (f.succession?.outcome==='pending') resolveSuccession(s,f);
    const departures=[];
    for (const f of s.factions) if (f.cities) for (const o of f.officers.slice(1)) {
      if (f.succession?.outcome==='pending') continue;
      const u=o.force===null?null:s.forces.find(x=>x.id===o.force);
      const post=s.cities[u?.from??o.city];
      const c=post?.owner===f.id?post:s.cities[f.capital];
      const strain=(c.loyalty<40?3:0)+(f.prestige<35?2:0)+(u?.hungry?5:0);
      const trust=!strain && !c.strain && f.prestige>=70 && c.loyalty>=70?1:0;
      o.loyalty=clamp(o.loyalty+trust-strain);
      if (o.loyalty>=25) continue;
      const rival=o.loyalty<20?local(s,c).filter(n=>f.wars.includes(n.owner))
        .sort((a,b)=>b.loyalty-a.loyalty)[0]:null;
      if (rival || !o.loyalty || random(s)<(25-o.loyalty)/250) departures.push({f,o,c,rival});
    }
    for (const {f,o,c,rival} of departures) {
      if (rival) defect(s,f,o,rival);
      else {
        retire(s,f,o);
        log(s,'personnel',o.name+' deserts '+f.ruler+'’s service at '+c.name+'.',f.id,c.id);
      }
    }
  }
  function rationDays(unit) {
    const due=dailyGrain(unit);
    return due?Math.floor(unit.food/due+1e-9):null;
  }
  // Feed local families and the garrison at dawn. Arriving troops have
  // already eaten on the road. Settle shortages with the weekly accounts.
  function feedGarrison(c) {
    const due=dailyGrain(c);
    if (c.food<due) c.shortfall=(c.shortfall||0)+due-c.food;
    c.food=Math.max(0,c.food-due);
  }
  function provisions(s,f) {
    let garrison=0,field=0,civil=0,stock=0,cargo=0,shortest=null;
    for (const unit of [...s.cities,...s.forces]) {
      if (unit.owner!==f.id) continue;
      // Wagons feed their destination only on arrival.
      if (unit.kind && !unit.troops) {cargo+=unit.food; continue;}
      stock+=unit.food;
      if (!dailyGrain(unit)) continue;
      if (unit.kind) field+=dailyGrain(unit);
      else {garrison+=unit.troops/200; civil+=civilianGrain(unit);}
      const days=rationDays(unit);
      if (!shortest || days<shortest.days) shortest={unit,days};
    }
    const daily=garrison+field+civil;
    return {garrison,field,civil,daily,stock,cargo,shortest,days:daily?Math.floor(stock/daily+1e-9):null};
  }

  function localDraft(f,c) {
    if (c.strain || c.food<dailyGrain(c)*60 || harvest(f,c)<dailyGrain(c)) return 0;
    const limit=Math.floor(c.farmers*(f.policy==='mobilize'?.030:f.policy==='prosperity'?.012:.020));
    const surplus=Math.floor((harvest(f,c)-dailyGrain(c))*portions/3);
    return Math.max(0,Math.min(draftRoom(f),limit-(c.levied||0),sum(c.ages.slice(18)),surplus));
  }
  // Labour, taxes and spoilage stay local. A rich rear city must actually
  // dispatch a convoy before its stockpile can relieve a besieged front.
  function steward(s,c) {
    const f=s.factions[c.owner];
    if (!f) return;
    // A sealed garrison lives on the grain inside the walls and supplies
    // that get through. No harvest, market purchase or local levy can
    // replenish it while the surrounding army holds the roads.
    if (s.forces.some(u=>u.to===c.id && encircles(u,c))) {
      c.gold=Math.max(0,c.gold-7*dailyPay(f,c));
      c.shortfall=0;
      return;
    }
    const rich=f.policy==='prosperity', walls=f.policy==='fortify', levy=f.policy==='mobilize';
    const skill=(.56+c.governorSkill*.004+f.governance*.0025)*(1-c.damage*.005);
    const trade=1+(f.diplomacy==='trade'?.05:0)+
      Math.min(.32,(f.allies.length+f.pacts.length)*(f.diplomacy==='trade'?.075:.032));
    const revenue=(.62+c.farmers/12800)*skill*(.45+c.loyalty*.007)*trade*c.commerce;
    const food=harvest(f,c)*seasonFactor(date(s).month);
    // Damage also requires local labour to clear damaged fields and roads.
    const pay=dailyPay(f,c);
    const due=dailyGrain(c);
    const cap=Math.max(900,c.farmland*1.2,due*360);
    c.gold=Math.min(Math.max(800+c.farmers*.044,420+c.troops*.040),c.gold+7*(revenue*(rich?1.29:1)-pay));
    c.food=Math.min(Math.max(c.food,cap),c.food+7*food-(c.shortfall||0));
    c.shortfall=0;
    if (c.food<0 && c.gold>10 && (c.purchaseDay??-30)<=s.day-30) {
      const purchase=Math.min(c.gold*.7,-c.food/20+6,due*10/20);
      c.purchaseDay=s.day;
      c.gold-=purchase; c.food+=20*purchase;
      if ((c.marketDay??-90)<=s.day-90) {
        c.marketDay=s.day;
        log(s,'supply',c.name+' spends '+Math.ceil(purchase)+' gold on emergency grain.',f.id,c.id);
      }
    }
    if (c.gold<20 && c.food>due*150+420) {
      const sale=Math.min(420,c.food-due*150);
      c.food-=sale;
      c.gold+=sale/(36/Math.sqrt(c.commerce));
    }
    if (c.food<0 || c.gold<0) {
      const famine=c.food<0;
      for (const o of f.officers) if (o.city===c.id && o!==f.officers[0])
        o.loyalty=clamp(o.loyalty-(famine?2:0)-(c.gold<0?3:0));
      const before=c.troops;
      c.loyalty=clamp(c.loyalty-(famine?3.8:1.6));
      combatLoss(c,before-Math.floor(before*(famine?.938:.974)));
      f.troops-=before-c.troops;
      c.strain+=7;
      if (famine) {
        c.hungryYear=true;
        transferAges(c.ages,null,Math.ceil(.003*(c.farmers+c.children)));
        c.children=sum(c.ages.slice(0,10));
        const remaining=sum(c.ages)-c.children;
        f.farmers-=c.farmers-remaining;
        c.farmers=remaining;
      }
      if (c.strain===7 && (c.lastCrisis??-180)<=s.day-180) {
        c.lastCrisis=s.day;
        log(s,'crisis',c.name+(famine?' runs out of grain. Families flee and ':' cannot pay the garrison. ')+
          (before-c.troops).toLocaleString('en-US')+' soldiers desert.',f.id,c.id);
      }
    } else {
      c.strain=0;
      c.loyalty=clamp(c.loyalty+(rich?.77:.24)*skill+(c.loyalty<45?.95:0)-(levy?.17:0)-c.damage*.004);
    }
    c.food=Math.max(0,c.food);
    c.gold=Math.max(0,c.gold);
    const recovery=c.damage>0 && c.gold>90 && c.strain===0 && c.role!=='Besieged';
    if (recovery) {
      const expense=Math.min(c.gold*.08,12);
      c.gold-=expense;
      c.damage=Math.max(0,c.damage-expense*.30*skill);
      c.loyalty=clamp(c.loyalty+expense*.07*skill);
    }
    c.damage=Math.max(0,c.damage-(rich?2:1));
    if (c.loyalty<16 && c.strain>40) {
      c.loyalty=36;
      const lost=Math.ceil(c.troops*.30);
      combatLoss(c,lost);f.troops-=lost;
      c.damage=60;
      c.cooldown=Math.max(c.cooldown,s.day+65);
      log(s,'crisis','A mutiny disables the garrison at '+c.name+'.',f.id,c.id);
    }
    // Draw down surplus garrisons after territorial losses. Soldiers
    // already in the field must return before they can farm again.
    const excess=Math.ceil((4*f.troops-f.farmers)/5);
    if (excess>0 && c.role!=='Besieged' && c.troops>200)
      changeLevy(f,c,-Math.min(excess,Math.ceil(c.troops*.06)));
    if (c.gold<18 || c.food<12*due || c.loyalty<32) return;
    const quota=c.quota??c.troops;
    // Give former field armies time to join the next muster before the
    // excess levies return to civilian life. Never demobilise under siege.
    const maxMen=c.role==='Besieged'?Infinity:Math.ceil(quota*1.40+900);
    if (c.troops>maxMen) {
      const discharge=Math.ceil((c.troops-maxMen)*(rich?.045:.016));
      changeLevy(f,c,-discharge);
    }
    const recruitment=c.role==='Guard'?.00035:.00085;
    const men=quota<=c.troops?0:Math.floor(Math.min(quota-c.troops,(c.farmers*recruitment+5)*skill*(levy?1.6:1),
      (c.gold-17)/.06,(c.food-due*60)/.12,localDraft(f,c)));
    if (men>0) {
      c.gold-=men*.06; c.food-=men*.12;
      changeLevy(f,c,men); c.levied=(c.levied||0)+men;
      c.training+=(36-c.training)*men/c.troops;
    }
    const expense=Math.min(Math.max(0,c.gold-18),walls?5.5:1.8);
    const fortLimit=walls?100:76;
    if (expense && c.fort<fortLimit) {
      c.gold-=expense;
      c.fort=Math.min(fortLimit,c.fort+expense*.26*skill);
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
    const wet=month>=5 && month<=9 && floodplain(c);
    const cold=[12,1,2].includes(month);
    const harm=(.12+.17*random(s))*(1-c.governorSkill*.004)*(f.diplomacy==='isolate'?.7:1)*
      (wet?1-c.flood*.008:1);
    c.food=Math.floor(c.food*(1-harm));
    c.loyalty=clamp(c.loyalty-24*harm);
    c.damage=clamp(c.damage+harm*100);
    if (wet) {
      c.fort=clamp(c.fort-40*harm);
      c.irrigation=Math.floor(c.irrigation*(1-harm));
      c.flood=Math.floor(c.flood*(1-harm));
    }
    const cause=wet?'A flood':cold?'An early frost':'A granary fire';
    log(s,'crisis',cause+' destroys '+Math.round(100*harm)+'% of grain at '+c.name+'.',f.id,c.id);
  }

  function voyage(a,b) {
    if (a.lat && b.lat) return Math.hypot((a.lon-b.lon)*.82,a.lat-b.lat);
    return Math.hypot((a.x-b.x)*54,(a.y-b.y)*41);
  }
  function duration(f,a,b) {
    const terrain={mountain:1.38,forest:1.16,river:1.12,coast:1.08};
    const stops=[a,...(a.via?.[b.name]||[]),b];
    const length=stops.reduce((n,p,i)=>i?n+voyage(stops[i-1],p):0,0);
    return Math.ceil((7+length*3.4)*(terrain[b.terrain]||1)*(1-f.levels.roads*.10));
  }
  function command(f,c) {
    return f.officers.filter(o=>o.city===c.id && o.force===null)
      .sort((a,b)=>b.command-a.command)[0];
  }
  // A column needs a tactician for an ambush. A higher command rating
  // still breaks close calls and governs the carrying capacity at launch.
  function fieldCommander(f,a) {
    const merit=o=>o.intelligence+.25*o.command;
    let best=command(f,a);
    if (!best) return;
    for (const o of f.officers)
      if (o.city===a.id && o.force===null && merit(o)>merit(best)) best=o;
    return best;
  }
  // The opening figures describe regional manpower. Put those same men under
  // a few commands before the clock starts; no detached units materialise.
  function initializeDeployment(s) {
    for (const f of s.factions) {
      const land=territory(s,f);
      if (!land.length) continue;
      const strength=land.reduce((n,c)=>n+c.troops,0);
      plan(s,f,land,strength);
      for (const c of land) c.troops=c.quota;
    }
  }

  // A forward command needs a friendly road back to a home depot. Beyond
  // the first captured district it also needs settled levies and a magazine.
  // The river fleets and northern cavalry have different operating ranges.
  // An explicit war order accepts the risk of a deeper advance.
  function canProject(s,f,a,b) {
    if (a.origin===f.id || a.id===f.capital || b.origin===f.id || f.stances[b.owner]==='war') return true;
    if (a.cooldown>s.day || a.damage>38 || a.loyalty<43 || a.food<3400 || a.gold<110) return false;
    const jing=s.historical && f.id===1 && a.origin===6;
    if (jing) return true;
    const lines=roads(s,f,a);
    if (!lines.has(f.capital)) return false;
    const inland=s.historical && ((f.id===2 && b.lat>32.1 && b.origin===0) ||
      (f.id===0 && b.lat<31.35 && [2,6,8].includes(b.origin)));
    const range=(inland?36:95)+f.levels.roads*8+Math.max(0,s.day-3550)*.024;
    return lines.get(f.capital).cost<=range;
  }

  function plan(s,f,land,opening) {
    const adaptive=opening==null && dynamic(s,f);
    const siege=new Set(s.forces.filter(u=>u.kind==='attack' && u.enemy===f.id).map(u=>u.to));
    const seats=[], routes=[];
    const former=s.cities[f.camp], goal=s.cities[f.objective];
    const seat=s.cities[f.capital];
    const focus=f.target, bold=f.posture==='expand';
    const early=s.historical && s.day<180;
    for (const a of land) {
      let danger=0;
      for (const b of local(s,a)) {
        if (b.owner===f.id || b.owner<0 || f.allies.includes(b.owner) || f.pacts.includes(b.owner)) continue;
        const war=f.wars.includes(b.owner);
        const ordered=f.stances[b.owner]==='war';
        let tension=adaptive && (b.owner===f.target || b.owner===f.second)?15:war?12:-f.relations[b.owner]/6;
        if (early && f.id===0 && ["Chang'an",'Hefei','Wan'].includes(a.name)) tension=Math.max(tension,8);
        if (early && f.id===2 && a.name==='Dantu') tension=Math.max(tension,13);
        if (early && f.id===6 && a.name==='Xiakou') tension+=9;
        if (early && f.id===6 && a.name==='Linxiang') tension+=2;
        danger=Math.max(danger,tension+Math.min(2,b.troops/17000));
        if (!war || f.stances[b.owner]==='peace' || (!ordered && f.posture==='hold') ||
            !canProject(s,f,a,b)) continue;
        // The spring operation in Jiangxia was a limited campaign.
        if (early && f.id===2 && b.owner===6 && b.name!=='Xiakou' && !ordered) continue;
        const strength=Math.min(1.5,(a.troops+3000)/(b.troops+3000));
        // Once fronts are broad, prefer a junction supported from several
        // directions over an exposed extension at the end of one supply line.
        const support=land.length>=18 && s.day>4200 ?
          local(s,b).filter(c=>c!==a && c.owner===f.id).length : 0;
        const regroup=(f.rethink?.[b.id]||0)>s.day;
        const score=(regroup?-70:0)+(ordered?8:0)+(b.owner===focus?5:0)+strength*2+
          (a.cooldown<=s.day?1:0)+a.defence/100-b.troops/18000+Math.min(3,support)*1.4+
          (b.population/600000)+(a===former && b===goal && b.owner===f.opponent && s.day<f.reviewDay?50:0);
        // The strategic target selects the court. Among its approaches,
        // favour a stocked base that can reach the walls before relief.
        const fit=dynamic(s,f)?Math.min(3,a.troops/(b.troops+180))*.86+
          (command(f,a)?.command||0)/160+(rationDays(a)>=121 && a.gold>75 ? .45 : 0):0;
        routes.push({a,b,score:score+fit});
      }
      // Existing border commands remain posted until the threat subsides.
      if (danger>=2 && a.role==='Watch') danger+=3;
      if (a.cooldown>s.day && a.origin!==f.id) danger+=25;
      // Scouts warn of nearby concentrations before the army leaves camp.
      if (s.factions.some(g=>g.cities && g.objective===a.id && f.wars.includes(g.id) &&
        g.camp>=0 && s.cities[g.camp].owner===g.id && s.cities[g.camp].troops>3000)) danger+=18;
      if (siege.has(a.id)) danger+=60;
      if (adaptive && f.cities>=12 && danger>0) {
        const threat=a.near.reduce((high,i)=>f.wars.includes(s.cities[i].owner)?Math.max(high,s.cities[i].troops):high,0);
        danger+=Math.min(20,5*threat/(a.troops+1000));
      }
      const post=dynamic(s,f) && f.council.posts?.[a.id];
      if (post?.kind==='capture' && s.day-post.day<135 && danger>5) danger+=30;
      if (dynamic(s,f) && f.cities>=s.required-2) {
        // Hold the most exposed districts first. Use the existing garrison
        // budget and supply convoys, including support for fresh conquests.
        for (const b of local(s,a)) if (f.wars.includes(b.owner))
          danger+=Math.min(20,6*b.troops/(a.troops+300));
      }
      if (danger>=3 && a!==seat) seats.push({a,danger});
    }
    let pick;
    if (adaptive) {
      const order=jointOrder(s,f);
      const occupied=new Set(s.forces.filter(u=>u.kind==='attack').map(u=>u.to));
      const options=[];
      for (const [index,{a,b,score}] of routes.entries()) {
        if (occupied.has(a.id) || occupied.has(b.id)) continue;
        if (order && b.id===order.other && order.enemy===b.owner) continue;
        const allied=order && b.id===order.objective && order.enemy===b.owner && !order.launched &&
          (order.from==null || order.from===a.id);
        const stopMandate=s.factions[b.owner].holdDays>0;
        const guard=b.troops+180, leader=command(f,a);
        const ratio=Math.min(4,a.troops/guard);
        const relief=s.forces.some(u=>u.kind==='reinforce' && u.owner===b.owner && (u.destination??u.to)===b.id);
        const stores=rationDays(a)>=campaignDays && a.gold>=55 && !a.strain;
        const wait=regroupDays(s,f,a,b);
        const viable=wait<100;
        const support=b.near.filter(i=>s.cities[i].owner===f.id).length;
        const close=f.cities>=s.required*.65;
        const stalled=a===former && b===goal && s.day<f.reviewDay &&
          (!leader || wait>35 || ratio<1 || !stores);
        const hostile=b.near.reduce((n,i)=>Math.max(n,s.cities[i].owner===b.owner?s.cities[i].troops:0),0);
        const reinforce=b.near.some(i=>i!==a.id && s.cities[i].owner===f.id && s.cities[i].troops>2200);
        const quote=leader && stores && !wait && attackOrder(s,f,a,b,null,true);
        const ready=!!quote?.ready;
        const approach=Council.approach({day:s.day,post:f.council.posts?.[b.id],guard:b.troops,men:a.troops,
          travel:duration(f,a,b),hostile,support,reinforce,relief,ready,urgent:stopMandate});
        let value=score+approach-(stalled?47:0)+(allied?85:0)+(stopMandate?55:0)+(b.owner===f.second?5:0)+
          (leader?3:0)+(stores?3:0)+ratio*(close||stopMandate?5:2.4)+support*(close?2:1)-
          (relief?6:0)-Math.min(62,wait*.62)-(a.strain?19:0)-(b.fort/50);
        // Use the expedition's actual officer when it can march. Until
        // then, the resident commander is responsible for the garrison.
        const officer=quote?.leader || leader;
        const gap=officer?officer.intelligence-commander(s,b).intelligence:0;
        value+=Council.musterScore({ready,leader:!!leader,gap,support,hostile,
          rush:ready && quote.men*100>=(wallTarget(b)+8)*b.troops,
          primary:a===former && b===goal,secondary:f.fronts?.some(r=>r.from===a.id && r.to===b.id),
          farmers:b.farmers,opening:b.near.some(i=>s.cities[i].owner===b.owner && s.cities[i].troops<1800)});
        options.push({index,from:a.id,to:b.id,enemy:b.owner,score:value,viable});
      }
      const selected=Council.fronts(options,columns(s,f));
      pick=routes[selected[0]?.index];
      const old=f.fronts||[];
      f.fronts=selected.slice(1).map(({from,to,enemy})=>{
        const current=old.find(x=>x.from===from && x.to===to && x.enemy===enemy);
        return current || {from,to,enemy,ready:s.day+(f.doctrine==='rush'?13:22)};
      });
    } else pick=routes.sort((a,b)=>b.score-a.score)[0];
    const camp=pick?.a, objective=pick?.b;
    if (camp!==former || objective!==goal || (objective?.owner??-1)!==f.opponent) {
      f.readyDay=s.day+(f.doctrine==='rush'?13:f.doctrine==='siege'?32:bold?20:26);
      if (camp) log(s,'muster',f.ruler+' gathers an army at '+camp.name+' for a campaign against '+namedSeat(s,objective)+'.',
        f.id,camp.id,objective.owner);
      f.reviewDay=s.day+136;
    }
    f.camp=camp?.id??-1;
    f.opponent=objective?.owner??-1;
    f.objective=objective?.id??-1;
    const hubs=new Map([[seat,adaptive ? .45 : 1]]);
    if (camp && camp!==seat) hubs.set(camp,bold ? 1.12 : .85);
    if (dynamic(s,f)) for (const r of f.fronts||[]) {
      const a=s.cities[r.from];
      if (a!==seat) hubs.set(a,.82);
    }
    // After mobilization, a larger frontier needs more watch posts.
    // These divide the existing troop budget, with no extra levies.
    const limit=adaptive && f.cities>=15?Math.min(15,Math.floor(land.length/3)+2):land.length>=24 && s.day>4200?Math.min(9,Math.floor(land.length/5)+1):land.length>=16?4:land.length>=6?3:2;
    for (const {a,danger} of seats.sort((x,y)=>y.danger-x.danger)) {
      if (hubs.has(a) || hubs.size>=limit) continue;
      // Keep the second line at threatened passes rather than every crossing.
      const weight=dynamic(s,f) && f.cities>=s.required && danger>15?1:
        danger>50?.82:danger>15?.43:danger>7?.32:.22;
      hubs.set(a,weight);
    }
    const adults=f.farmers+f.troops;
    const rate=f.policy==='mobilize'?.20:f.policy==='prosperity'?.145:.18;
    const demand=Math.floor(adults*rate);
    const budget=opening??Math.max(demand,Math.floor(f.troops*.96));
    let guards=0;
    for (const c of land) {
      c.role=siege.has(c.id)?'Besieged':c===seat?'Seat':isBase(f,c)?'Muster':hubs.has(c)?'Watch':'Guard';
      // Keep productive districts recruiting for the front. All guards
      // still come out of the same budget, even in a depleted province.
      c.quota=adaptive?Math.floor(Math.min(200,budget*.2/land.length)+c.farmers*.09):
        Math.min(Math.floor(budget/land.length),Math.round(Math.min(1300,300+(c.registerWeight*c.reach/100||c.population)*.0017)));
      guards+=c.quota;
    }
    const weight=Array.from(hubs.values()).reduce((a,b)=>a+b,0);
    let balance=budget-guards;
    for (const [c,w] of hubs) {
      const count=Math.floor((budget-guards)*w/weight);
      c.quota+=count;
      balance-=count;
    }
    seat.quota+=balance;
    // A muster is a request for troops, not a fixed share of every levy.
    // Keep the capital reserve and forces responding to an attack intact.
    if (camp && camp!==seat && !siege.has(camp.id)) {
      const field=expeditionSize(s,f,camp,objective);
      const guard=Math.max(900,Math.ceil(field*.44));
      const excess=Math.max(0,camp.quota-field-guard);
      camp.quota-=excess;
      if (opening) seat.quota+=excess;
    }
  }

  function launch(s,f,a,b,kind,men,food,gold,o) {
    const weapons=Math.floor(men*coverage(a));
    const u={id:++s.serial,owner:f.id,from:a.id,to:b.id,kind,troops:men,weapons,
      enemy:b.owner,started:s.day,progress:0,phase:'march',food,gold,
      duration:duration(f,a,b),morale:clamp(65+f.command*.2+a.training*.1),
      leader:o?.name || (kind==='supply'?'Quartermaster':'Guard captain'),
      command:o?.command??36, intelligence:o?.intelligence??40, training:a.training, origin:men};
    if (men) {
      u.service=Array(32).fill(0);
      transferAges(service(a),u.service,men);
    }
    a.troops-=men; a.weapons-=weapons; a.food-=food; a.gold-=gold;
    if (o) { o.city=-1; o.force=u.id; govern(s,a); }
    s.forces.push(u);
    return u;
  }

  // Work back from the destination. A longer chain of easy stages can beat
  // a short mountain road. The cost is directional and includes the arrival terrain.
  function pathsTo(s,target,cost) {
    const paths=new Map([[target.id,{next:null,cost:0}]]);
    const pending=new Set([target]);
    while (pending.size) {
      let c;
      for (const p of pending) if (!c || paths.get(p.id).cost<paths.get(c.id).cost) c=p;
      pending.delete(c);
      const total=paths.get(c.id).cost;
      for (const n of local(s,c)) {
        const value=total+cost(n,c);
        if (value >= (paths.get(n.id)?.cost ?? Infinity)) continue;
        paths.set(n.id,{next:c,cost:value});
        pending.add(n);
      }
    }
    return paths;
  }
  function roads(s,f,target) {
    return pathsTo(s,target,(a,b)=>a.owner===f.id ? duration(f,a,b) : Infinity);
  }
  function relay(s,u,b) {
    if (u.destination==null || b.owner!==u.owner || u.kind==='retreat') return false;
    const f=s.factions[u.owner], dest=s.cities[u.destination];
    if (b!==dest && (dest.owner===u.owner || u.campId!=null)) {
      const next=roads(s,f,dest).get(b.id)?.next;
      if (next) {
        u.from=b.id; u.to=next.id; u.started=s.day; u.progress=0;
        u.duration=duration(f,b,next);
        return true;
      }
    }
    if (b!==dest) log(s,'supply','The road to '+dest.name+' is cut. The column stops in '+b.name+'.',f.id,b.id);
    return false;
  }
  function dispatch(s,f,a,b,path,kind,men,food,gold,o) {
    const u=launch(s,f,a,path.next,kind,men,food,gold,o);
    u.destination=b.id;
    u.arrival=s.day+path.cost;
    if (kind!=='commission') a.lastSupply=s.day;
    const cargo=[];
    if (men) cargo.push(men.toLocaleString('en-US')+' troops');
    if (food && !men) cargo.push(food.toLocaleString('en-US')+' grain');
    if (gold) cargo.push(gold.toLocaleString('en-US')+' gold');
    const load=kind==='commission'?o.name+' rides':kind==='supply'?
      'A convoy carrying '+cargo.join(' and ')+' departs':(o?.name?'With '+o.name+', ':'')+cargo.join(' and ')+' depart';
    log(s,kind==='supply'?'supply':'muster',load+' from '+namedSeat(s,a)+' for '+(b.owner!==f.id?'the siege camp at ':'')+b.name+' ('+path.cost+' days).',f.id,b.id);
    return u;
  }
  function column(s,f,id) {
    return s.forces.some(u=>u.owner===f.id && u.destination===id && (u.kind==='commission' || u.kind==='reinforce'));
  }
  function isBase(f,c) {
    return c.id===f.camp || !!f.fronts?.some(r=>r.from===c.id);
  }
  function logistics(s,f,land) {
    plan(s,f,land);
    // Respond to an imminent shortage before sending new mouths to feed.
    accounts(s,f,land);
    if (s.forces.filter(u=>u.owner===f.id && u.destination!=null && u.kind!=='supply').length>=(s.day>4200&&land.length>=24?5:land.length>16?3:2)) return;
    const adaptive=dynamic(s,f);
    const requests=land.filter(c=>c.role!=='Guard' && c.troops<c.quota*(adaptive && isBase(f,c) ? .96 : .78) &&
      c.quota-c.troops>1200 && !column(s,f,c.id))
      .sort((x,y)=>need(y)-need(x));
    function need(c) {
      if (adaptive) {
        const border=c.near.some(i=>f.wars.includes(s.cities[i].owner));
        const priority=c.role==='Besieged'?9:isBase(f,c)?5:border?3:0;
        return priority+(command(f,c)?1:0)+(c.troops<1800?2:0)-c.troops/4000;
      }
      return (c.role==='Besieged'?4:isBase(f,c)?2:0)+1-c.troops/c.quota;
    }
    // An isolated request must not prevent help on a connected front.
    // Dispatch at most one column, under the usual convoy limit.
    for (const b of requests) {
      if (b.food>=dailyGrain(b)*36 && b.gold>=30 && reinforce(s,f,land,b,adaptive)) return;
      if (!adaptive) return;
    }
  }
  function reinforce(s,f,land,b,adaptive) {
    const paths=roads(s,f,b);
    let best;
    for (const a of land) {
      const path=paths.get(a.id);
      if (!path?.next || a.lastSupply>s.day-32 || a.role==='Besieged' || a.cooldown>s.day) continue;
      // Do not send the army being assembled back to an oversized rear
      // quota, or empty a second active front to reinforce the capital.
      if (isBase(f,a) && (!adaptive || a.troops<a.quota*1.2)) continue;
      if (a.role==='Watch' && !adaptive && watchFront(s,f) && targets(s,f,a).length && b.role!=='Besieged') continue;
      let reserve;
      if (adaptive) {
        const guard=Math.ceil(a.troops*(a.role==='Watch' ? .58 : .20));
        reserve=Math.max(400,isBase(f,a)?a.quota:Math.min(a.quota,guard));
      } else {
        reserve=a.role==='Guard'?a.quota:Math.max(a.quota*(s.day>4200?.58:.70),a.troops*.46);
      }
      const men=Math.floor(Math.min(a.troops-reserve,b.quota-b.troops,
        (a.food-1-dailyGrain(a)*60)/((path.cost+50)/185-60/200)));
      if (men<900 || (a.troops<a.quota*1.08 && !isBase(f,b) && b.role!=='Besieged')) continue;
      const score=men/(path.cost+15);
      if (!best || score>best.score) best={a,men,path,score};
    }
    // A depleted front can request one large levy from a connected, loyal
    // district. It costs population, pay and grain and cannot be repeated
    // locally for a year. The recruits have to travel like every other army.
    if ((!best || best.men<2600) && (isBase(f,b) || b.role==='Besieged') &&
        (f.nextLevy??90)<=s.day && f.troops<land.reduce((n,c)=>n+c.quota,0)*.90) {
      for (const a of land) {
        const path=paths.get(a.id);
        if (!path?.next || a.role!=='Guard' || a.loyalty<62 || a.gold<350 ||
            a.lastSupply>s.day-25 || (a.levyDay??-360)>s.day-360) continue;
        const men=Math.floor(Math.min((a.gold-180)/.072,(a.food-1600)*185/(path.cost+92),
          localDraft(f,a),b.quota-b.troops,(a.food-dailyGrain(a)*60)/(.15+(path.cost+50)/185)));
        const score=men/(path.cost+15);
        if (men>=1800 && (!best || score>best.score)) best={a,men,path,score,levy:true};
      }
    }
    if (!best) return;
    const {a,men,path}=best;
    if (best.levy) {
      a.gold-=men*.072;
      a.food-=men*.15;
      a.loyalty=clamp(a.loyalty-men*300/a.farmers);
      changeLevy(f,a,men);a.levied=(a.levied||0)+men;
      a.levyDay=s.day;
      f.nextLevy=s.day+(f.policy==='mobilize'?68:102);
    }
    const rotate=adaptive && isBase(f,b) && f.officers.filter(o=>o.city===b.id).length<2;
    const o=!command(f,b) || rotate?envoy(s,f,a):null;
    const wages=Math.min(Math.ceil(men*30/4200),Math.max(0,Math.floor(a.gold-30*dailyPay(f,a)-24)));
    dispatch(s,f,a,b,path,'reinforce',men,Math.ceil(men*(path.cost+50)/185),wages,o);
    if (best.levy) s.forces[s.forces.length-1].training=Math.min(58,a.training);
    return true;
  }
  function refreshDeployment(s) {
    for (const f of s.factions) if (f.cities) plan(s,f,territory(s,f));
  }
  function naval(c) {
    return ['river','coast'].includes(c.terrain) && (c.lat??0)<33.4;
  }
  function rating(f,c,attack=false) {
    let n=(.74+c.training*.004)*(1+f.levels.arms*.08)*(.70+.30*coverage(c));
    if (attack) return n*(.63+c.command*.005)*(.58+c.morale*.0055);
    return n*(.7+c.defence*.004)*(1+c.fort*.0035)*(.64+c.loyalty*.0046)*
      (c.terrain==='mountain'?1.27:c.terrain==='forest'?1.1:naval(c)?1.15:1);
  }
  function expeditionSize(s,f,a,b,leader=command(f,a),incoming=null) {
    if (incoming) return Math.max(1000,Math.ceil(incoming.troops*1.35));
    const arrival=s.day+duration(f,a,b);
    // Only count relief already on the road and due during the approach.
    const relief=s.forces.reduce((n,u)=>n+(u.kind==='reinforce' && u.owner===b.owner &&
      (u.destination??u.to)===b.id && (u.arrival??u.started+u.duration)<=arrival+8?u.troops:0),0);
    const defence=rating(s.factions[b.owner],b);
    const attack=rating(f,{...a,command:leader?.command??f.command??45,morale:85},true);
    const crossing=naval(b) && s.historical && [0,3,4,7].includes(f.id);
    // Allow for the strongest likely defences at contact. The council
    // cannot see the actual variation until its troops reach the walls.
    const ratio=clamp(Math.max((wallTarget(b)+8)/100,2.05*defence/(attack*(crossing?.76:1))),2,3);
    // A tiny occupation force cannot press on to the next district.
    // This is a request. The departure checks still limit the actual army.
    // Initial deployment precedes the first troop census in every scenario.
    const field=s.day>0 && dynamic(s,f) && !f.raiding?clamp(Math.floor(f.troops*.18),11000,17000):1200;
    return Math.max(field,Math.ceil((b.troops+relief+180)*ratio));
  }
  const campaignDays=121; // Four complete 30-day months plus the day of departure.
  const regroupDays=(s,f,a,b)=>Math.ceil(Math.max(0,(a.cooldown||0)-s.day,
    (f.rethink?.[b.id]||0)-s.day,((multiFront(s,f)?a.restUntil:f.restUntil)||0)-s.day));
  function columns(s,f) {
    if (dynamic(s,f)) {
      if (f.cities<7 || f.officers.length<4 || f.troops<12500 || f.levels.roads<1 || f.cities>=s.required) return 1;
      return f.cities>=23 && f.officers.length>=9 && f.levels.roads>=2 && f.troops>=34000?3:2;
    }
    return watchFront(s,f) && f.officers.length>=12 && f.levels.roads>=2?(f.cities>=34?3:2):1;
  }
  function watchFront(s,f) {
    return s.day>4200 && f.cities>=18;
  }
  function multiFront(s,f) {
    return columns(s,f)>1;
  }
  function targets(s,f,a) {
    if (!f || !a || a.owner!==f.id) return [];
    return local(s,a).filter(b=>f.wars.includes(b.owner) && f.stances[b.owner]!=='peace' &&
      (f.stances[b.owner]==='war' || f.posture!=='hold') &&
      !(s.historical && s.day<180 && f.id===2 && b.owner===6 && b.name!=='Xiakou' && f.stances[6]!=='war'));
  }
  // Evaluate the same order in the council, in the city report and at dispatch.
  // No random draws, cargo reservations or state changes during a preview.
  // A scouting quote can compare bases before an assignment. The real
  // launch always checks the muster dates, assigned front and partner again.
  function attackOrder(s,f,a,b,incoming=null,scout=false) {
    const primary=a.id===f.camp && b.id===f.objective;
    const secondary=f.fronts?.find(r=>r.from===a.id && r.to===b.id && r.enemy===b.owner);
    const fmt=n=>Math.ceil(n).toLocaleString('en-US');
    const stop=(reason,extra)=>({ready:false,reason,...extra});
    const wait=n=>stop('Regroup for '+fmt(n)+' more days.');
    const bold=f.posture==='expand';
    const adaptive=dynamic(s,f) && !incoming;
    const leader=adaptive?fieldCommander(f,a):command(f,a);
    if (!f.wars.includes(b.owner) || f.stances[b.owner]==='peace') return stop('No order for war.');
    if (a.cooldown>s.day) return wait(a.cooldown-s.day);
    if (!incoming) {
      if (!canProject(s,f,a,b)) return stop('The advance needs a secure supply line and a settled base.');
      if (s.forces.some(u=>u.kind==='attack' && (u.to===a.id || u.to===b.id)))
        return stop('An army is already approaching or fighting here.');
      const joint=jointOrder(s,f);
      if (joint?.enemy===b.owner && joint.other===b.id) return stop('Reserved for the allied army.');
      if (!scout) {
        if (joint && !joint.launched && joint.from===a.id && joint.objective!==b.id &&
            !s.factions[b.owner].holdDays) return stop('This base is reserved for the joint campaign.');
        if (joint?.enemy===b.owner && joint.objective===b.id && !joint.launched && !s.factions[b.owner].holdDays) {
          if (s.day<joint.start) return stop('Waiting for the allied muster.');
          if (joint.from!=null && s.day<joint.day+50 && !partnerReady(s,s.factions[joint.partner]))
            return stop('The allied army is still gathering supplies.');
        }
        if (secondary && secondary.ready>s.day) return wait(secondary.ready-s.day);
        if (primary && f.readyDay>s.day) return stop('Muster for '+fmt(f.readyDay-s.day)+' more days.');
      }
      const rest=regroupDays(s,f,a,b);
      if (rest) return wait(rest);
      if (a.strain) return stop('Recover from the local shortage.');
      if (f.farmers<4*f.troops) return stop('The realm needs four farmers per soldier.');
      if (leanStores(f)) return stop(f.gold<f.cities*90?'Rebuild the realm’s treasury.':'The realm needs 90 days of grain.');
    }
    if (!leader) return stop('A field commander must arrive.');
    if (a.loyalty<31) return stop('Restore public loyalty to 31%.');
    if (a.troops<(f.raiding?480:1250)) return stop('The garrison needs more soldiers.');
    if (a.gold<28) return stop('Replenish the local treasury.');
    const days=duration(f,a,b);
    const threat=adaptive?local(s,a).reduce((n,c)=>
      c!==b && f.wars.includes(c.owner)?Math.max(n,c.troops):n,0):0;
    // On a single approach the army can travel together. At a junction
    // leave enough men to contest a counterattack from the other road.
    const share=incoming ? .21 : adaptive && !threat ? .09 : bold ? .19 : .30;
    const cover=adaptive?Math.min(a.troops*.50,threat*.41):0;
    const reserve=Math.ceil(Math.max(f.raiding?120:440,a.troops*share,cover));
    const inland=s.historical && f.id===0 && b.lat<32.45 && b.terrain!=='plains';
    if (!incoming && inland && (f.nextFleet||0)>s.day) return stop('The river fleet is refitting.');
    const shipping=inland && !incoming ? 9100+850*f.levels.roads+Math.min(62000,Math.max(0,s.day-4100)*8) : Infinity;
    // Budget the outward march, 40 days of siege and 45 of occupation.
    // Only the departing soldiers stop eating at home. Keep feeding families.
    const rations=days+40*1.35+45;
    const goal=expeditionSize(s,f,a,b,leader,incoming);
    const capacity=5200+leader.command*260+Math.min(48000,f.officers.length*1200);
    const kept=incoming?30:60;
    const byGrain=(a.food-1-dailyGrain(a)*kept)*200/(rations-kept);
    const byPay=(a.gold-22-dailyPay(f,a)*21)*4200/(35+35-21);
    const available=Math.floor(Math.min(goal,shipping,a.troops-reserve,capacity));
    let men=Math.floor(Math.min(available,byPay,byGrain));
    // A small column can carry out a decisive ambush. When the target is
    // too strong for an assault, avoid exposing an entire army to a trap.
    if (adaptive && !f.raiding && f.outmatched==='ambush' && men<b.troops*2) {
      const gap=leader.intelligence-commander(s,b).intelligence;
      if (gap>=10 && men<b.troops*1.3)
        men=Math.min(men,Math.max(2400,Math.ceil((b.troops+350)*1.22/ambushRatio(gap))));
      else if (gap>=34) men=Math.min(men,Math.max(2100,Math.ceil((b.troops+600)*1.65/ambushRatio(gap))));
    }
    const minimum=f.raiding?300:840;
    if (available<minimum) return stop('Too few soldiers can leave after keeping a guard at home.');
    if (men<minimum) return stop(byPay<minimum?'Waiting for campaign pay.':'Waiting for provisions.');
    let raid=false,seeking=false;
    if (!incoming) {
      const odds=men*rating(f,{...a,command:leader.command,morale:85},true)/
        ((b.troops+180)*rating(s.factions[b.owner],b));
      const priority=f.stances[b.owner]==='war' || b.owner===f.target;
      const threshold=(priority?.76:bold?.87:1.04)+(f.doctrine==='rush'?-.12:f.doctrine==='reserve'?.05:0);
      if (odds<threshold) {
        if ((dynamic(s,f) || f.id===s.player && !s.autoBattle) && f.outmatched==='ambush') {
          const gap=leader.intelligence-commander(s,b).intelligence;
          if (gap<10 || men*ambushRatio(gap)<b.troops) return stop('The planned ambush cannot cover the garrison.');
          seeking=true;
        } else if (f.raiding && (f.id!==s.player || f.outmatched==='raid') &&
            odds>=(f.raiding.interval<=135?.08:.18)) {
          if (f.nextRaid>s.day || f.troops*8<f.farmers && (f.lastRaid??-360)+360>s.day)
            return stop('The raiders are regrouping.');
          raid=true;
        } else {
          const missing=Math.ceil(men*threshold/odds)-men;
          return stop(men<available?(byPay<byGrain?'Waiting for more campaign pay.':'Waiting for marching rations.'):
            'Outmatched. Need '+fmt(missing)+' more troops at current strength or a weaker garrison.');
        }
      }
      // Raids are short sorties, not campaigns of occupation.
      const floor=raid?90:campaignDays;
      if (a.food<dailyGrain(a)*floor) return stop('Need '+fmt(dailyGrain(a)*floor-a.food)+' more grain for '+floor+' days.');
    }
    const base=Math.ceil(men*rations/200);
    const spare=Math.floor(a.food-(dailyGrain(a)-men/200)*kept);
    const limit=Math.min(300,wallTarget(b)+8);
    const hold=men*100<b.troops*limit && !raid && !incoming && !seeking &&
      ['adapt','siege'].includes(f.doctrine);
    let packed=base;
    if (hold) {
      // Wait for a real detachment that can close the gap before marching.
      // A grain cart or an officer travelling alone cannot delay an assault.
      const relief=s.forces.find(u=>u.owner===f.id && u.kind==='reinforce' && u.destination===a.id &&
        u.troops>0 && u.arrival>s.day && u.arrival<=s.day+22 && a.troops<goal);
      if (relief && Math.floor((a.troops+relief.troops)*(bold?.81:.70))>=b.troops*limit/100)
        return stop('Reinforcements due in '+fmt(relief.arrival-s.day)+' days can enable a rush.');
      const need=Math.ceil(siegeCost(men,b,duration(f,b,a))+men*days/200);
      if (need>base) {
        // Combine launch stores and reachable convoys. Never count the same
        // grain twice, or promise a load that arrives after the camp starves.
        const check={owner:f.id,from:a.id,to:b.id,troops:men,food:base-men*days/200,wallLimit:limit};
        const supply=fieldPlans(s,check,a);
        const convoy=supply.some(p=>p.men)?need:sum(supply.map(p=>p.food));
        packed=Math.max(base,need-convoy);
        if (packed>spare) {
          const waiting={city:b.id,men:Math.max(0,Math.ceil(limit*b.troops/100)-men),grain:packed-spare};
          return stop('Need '+fmt(waiting.men)+' more troops to rush or '+fmt(waiting.grain)+' more grain to besiege.',{waiting});
        }
      }
    }
    if (!incoming) {
      if (adaptive && !raid) {
        const gap=leader.intelligence-commander(s,b).intelligence;
        if (!Council.canMarch({men,guard:b.troops,fort:b.fort,gap,
            urgent:s.factions[b.owner].holdDays>0,capacity:men*ambushRatio(gap)}))
          return stop('The council is waiting for a stronger approach to the walls.');
      }
      const active=s.forces.filter(u=>u.owner===f.id && u.kind==='attack');
      const slots=columns(s,f);
      if (active.length>=slots) return stop('All field armies are committed.');
      if (!scout && !primary && !secondary && !(watchFront(s,f) && a.role==='Watch' && a.troops>6000))
        return stop('On watch. The council is mustering at '+(s.cities[f.camp]?.name||'another front')+'.');
    }
    return {ready:true,reason:'Ready to march at the next council review.',leader,men,packed,raid,seeking,inland,days};
  }
  function readiness(s,a) {
    const f=s.factions[a.owner];
    if (!f) return null;
    const routes=targets(s,f,a);
    if (!routes.length) {
      if (!local(s,a).some(b=>b.owner!==f.id)) return null;
      return {reason:f.posture==='hold'?'Holding the frontier. A specific war order overrides Hold.':
        'No active war on this border. Set a war order in Diplomacy to attack.'};
    }
    const options=routes.map(b=>({target:b,...attackOrder(s,f,a,b)}));
    return options.find(o=>o.ready) || options.find(o=>o.target.id===f.objective) || options[0];
  }
  function march(s,f,land) {
    if (!f.wars.length || (f.posture==='hold' && !f.stances.includes('war'))) return;
    // A field commander can intercept an approaching enemy before it reaches the walls.
    let a,b,order,incoming;
    for (const u of s.forces) {
      if (u.kind!=='attack'||u.phase!=='march'||u.enemy!==f.id) continue;
      const x=s.cities[u.to],y=s.cities[u.from];
      if (x.owner!==f.id || y.owner!==u.owner || !targets(s,f,x).includes(y) ||
          !(f.doctrine==='rush'?x.troops>u.troops*.58:f.doctrine==='adapt' && sortieChance(s,u,x)>=70)) continue;
      const intercept=attackOrder(s,f,x,y,u);
      if (intercept.ready && (!dynamic(s,f) || intercept.men>=u.troops*1.17)) {a=x;b=y;order=intercept;incoming=u;break;}
    }
    if (!incoming) {
      a=s.cities[f.camp];b=s.cities[f.objective];
      delete f.waiting;
      if (a && b) {
        order=attackOrder(s,f,a,b);
        if (order.waiting) f.waiting=order.waiting;
      }
      // Evaluate the entire order before choosing a second front. The first
      // camp can be stuck for months even with a commander and ample troops.
      if (!order?.ready && watchFront(s,f)) {
        let best=-Infinity;
        for (const x of land) if (x.role==='Watch' && x.troops>6000) {
          for (const y of targets(s,f,x)) {
            const score=x.troops/(y.troops+1000)+(f.target===y.owner?5:0);
            if (score<=best) continue;
            const alternative=attackOrder(s,f,x,y);
            if (alternative.ready) {a=x;b=y;order=alternative;best=score;}
          }
        }
      }
    }
    if (order?.ready) issueMarch(s,f,a,b,order,incoming);
    // Quote every additional launch after the prior one debits local stores
    // and detaches its commander. Never reuse a base, a ship or a garrison.
    if (!dynamic(s,f) || incoming || !multiFront(s,f)) return;
    for (const r of f.fronts||[]) {
      const x=s.cities[r.from], y=s.cities[r.to];
      if (x.owner!==f.id || y.owner!==r.enemy || !targets(s,f,x).includes(y)) continue;
      const other=attackOrder(s,f,x,y);
      if (other.ready) issueMarch(s,f,x,y,other);
    }
  }
  function issueMarch(s,f,a,b,order,incoming) {
    const {leader,men,packed,raid,seeking,inland,days}=order;
    a.gold-=Math.floor(men/120);
    const army=launch(s,f,a,b,'attack',men,packed,Math.ceil(men/120),leader);
    army.expedition=!incoming && !raid;
    if (army.expedition) {
      count(s,'expeditions',f.id);
      markOffensive(s,f,army);
      // Reserve the rest of the campaigning season for pay, harvest and recovery.
      const cost=men/Math.max(1,f.troops);
      a.restUntil=f.restUntil=s.day+Math.round(180+Math.min(1,cost*3)*180);
    }
    if (raid) {
      army.raid=true;
      f.lastRaid=s.day;
      f.nextRaid=s.day+f.raiding.interval;
    }
    const enemy=s.factions[b.owner];
    if (!incoming) enemy.next=Math.min(enemy.next,s.day+Math.ceil(days*.4));
    a.cooldown=s.day+94;
    f.reviewDay=s.day+95;
    if (!incoming && inland) {
      f.nextFleet=s.day+Math.max(55,182-f.levels.roads*18-Math.max(0,s.day-3820)*.05);
    }
    const action=incoming?' rides out from '+namedSeat(s,a)+' to intercept '+incoming.leader:
      raid?' launches a raid from '+namedSeat(s,a)+' on '+namedSeat(s,b):
      (seeking?' seeks an ambush on the march from ':' marches from ')+namedSeat(s,a)+' to '+namedSeat(s,b);
    log(s,'march',leader.name+action+' with '+men.toLocaleString('en-US')+' troops.',f.id,b.id,b.owner);
  }

  function finish(s,u,c) {
    const f=s.factions[u.owner];
    const leader=f.officers.find(o=>o.force===u.id);
    if (c) {
      if (c.owner===f.id && c.troops+u.troops>0) {
        c.training=(c.training*c.troops+u.training*u.troops)/(c.troops+u.troops);
      }
      if (u.kind==='reinforce' && u.campId==null && u.troops>0) c.reliefDay=s.day;
      if (u.troops) transferAges(service(u),service(c),u.troops);
      c.troops+=u.troops; c.food+=u.food; c.gold+=u.gold;
      c.weapons+=u.weapons??0;
    }
    if (leader) {
      leader.force=null;
      leader.city=c?.owner===f.id?c.id:f.capital;
      if (s.cities[leader.city]) govern(s,s.cities[leader.city]);
    }
    s.forces.splice(s.forces.indexOf(u),1);
  }
  function withdraw(s,u,why) {
    if (u.expedition && u.kind==='attack') remember(s,u.owner,u.enemy,'retreat',u.to);
    const f=s.factions[u.owner], a=s.cities[u.from], b=s.cities[u.to];
    if (why && u.kind==='attack') commandLoyalty(f,u,-6);
    if (u.kind==='attack' && !u.raid && u.phase==='battle') {
      (f.rethink??={})[b.id]=s.day+360;
      f.restUntil=Math.max(f.restUntil||0,s.day+75);
    }
    if (why) log(s,'defeat',u.leader+' withdraws from '+b.name+' after '+why+'.',f.id,b.id,b.owner);
    if (why && u.phase==='battle') upset(s,'attacker',u.winChance);
    if (why && u.phase==='battle') battleReport(s,u,u.owner===s.player?'Your army withdrew':'Enemy repelled');
    const refuge=a.owner===f.id?a:local(s,b).find(c=>c.owner===f.id);
    if (!refuge || u.kind==='retreat') return finish(s,u,null);
    delete u.campId; delete u.arrival; delete u.destination;
    u.from=b.id; u.to=refuge.id;
    u.started=s.day; u.progress=0; u.kind='retreat'; u.phase='march';
    u.duration=duration(f,b,refuge); u.enemy=-1;
  }
  function changeOwner(s,c,id) {
    const old=s.factions[c.owner], f=s.factions[id];
    if (old) {
      const refuge=territory(s,old).filter(n=>n.id!==c.id)
        .sort((a,b)=>voyage(a,c)-voyage(b,c))[0];
      for (const o of old.officers) if (o.city===c.id) {
        o.city=refuge?.id ?? -1;
        if (o!==old.officers[0]) o.loyalty=clamp(o.loyalty-10);
      }
      if (refuge) govern(s,refuge);
      old.prestige=clamp(old.prestige-5);
    }
    c.owner=f.id;
    c.shortfall=c.strain=0;
    c.project='auto';c.rewardLimit=100;c.nominee='';delete c.review;
    c.loyalty=clamp(c.loyalty*.7,30,74);
    c.cooldown=s.day+68;
    f.prestige=clamp(f.prestige+5);
    govern(s,c);
  }
  function plunder(s,u,c) {
    const gold=Math.floor(Math.min(c.gold*.23,u.troops/30));
    const food=Math.floor(Math.min(c.food*.18,u.troops*.55));
    c.gold-=gold; c.food-=food;
    u.gold+=gold; u.food+=food;
    c.damage=clamp(c.damage+9);
    c.loyalty=clamp(c.loyalty-4);
    log(s,'battle',u.leader+' raids '+c.name+' and withdraws with '+gold+' gold and '+food+' grain.'+toll(u)+'.',u.owner,c.id,c.owner);
    if (u.winChance!=null) upset(s,'defender',100-u.winChance);
    battleReport(s,u,u.owner===s.player?'Raid successful':'Stores raided');
    commandLoyalty(s.factions[u.owner],u,1);
    withdraw(s,u);
  }
  function occupy(s,u,c) {
    if (u.raid) return plunder(s,u,c);
    const id=c.owner;
    const g=s.factions[id];
    count(s,'captures',u.owner);
    if (u.expedition) count(s,'successful',u.owner);
    remember(s,u.owner,id,'capture',c.id);
    remember(s,id,u.owner,'loss',c.id);
    if (g) {
      combatLoss(c,c.troops-Math.floor(c.troops*.32));
      c.weapons=Math.min(c.weapons,c.troops);
      c.fort*=.7;
      c.damage=clamp(c.damage+35);
      c.food*=.78; c.gold*=.83;
    }
    changeOwner(s,c,u.owner);
    commandLoyalty(s.factions[u.owner],u,3);
    finish(s,u,c);
    log(s,'capture',u.leader+' takes '+c.name+(g?' from '+g.ruler:'')+
      (u.leader===s.factions[u.owner].ruler?'':' for '+s.factions[u.owner].ruler)+'.',u.owner,c.id,id);
    if (u.winChance!=null) upset(s,'defender',100-u.winChance);
    const headline=u.owner===s.player?'City captured':'City lost';
    battleReport(s,u,headline);
    tally(s);
    if (g && !g.cities) {
      log(s,'defeat',g.ruler+' has lost the last seat of power.',g.id,c.id,u.owner);
      battleReport(s,u,headline);
      for (const unit of s.forces.slice()) if (unit.owner===g.id) finish(s,unit,null);
    }
    const victor=s.factions[u.owner];
    // Replace the previous court's quota immediately. Ask a friendly depot
    // for real cargo before the next payroll if the captured stores are low.
    plan(s,victor,territory(s,victor));
    accounts(s,victor);
  }
  // Open-road encounters use the three field maneuvers. At a city the same
  // order keys mean Rush / Siege / Reserve and Sortie / Fortify / Reserve.
  const counters={rush:'siege',siege:'reserve',reserve:'rush'};
  const maneuvers={rush:'a rush',siege:'a siege',reserve:'a reserve maneuver'};
  const replies={rush:'a sortie',siege:'fortified positions',reserve:'a reserve guard'};
  const stories={
    attacker:[
      'A false retreat drew the vanguard away. The defenders struck the column in two.',
      'Rain soaked the bowstrings. The charge went in without a covering volley.',
      'A guide led the reserves down a blind track. They heard the rout from the next ridge.',
      'A stray arrow felled the drummer. The rear ranks took the silence for a halt.',
      'Riderless horses burst through the spears. The defenders charged into the gap.'
    ],
    defender:[
      'A sentry mistook borrowed banners for relief and waved the enemy through.',
      'A torch fell among the hay carts. Smoke hid the attackers until they were within spear range.',
      'A local hunter showed the enemy a dry streambed behind the pickets.',
      'The attackers copied the recall signal. The defenders abandoned the flank.',
      'Two captains disputed a messenger’s seal. While they argued, the line broke.'
    ]
  };
  // Use a separate seeded draw for the chronicle. Narration cannot alter
  // losses, future combat rolls or the result of reloading a report.
  function upset(s,side,chance) {
    if (!(chance>70)) return;
    const e=s.events[0], choices=stories[side];
    const sample={seed:s.seed^Math.imul(e.id,0x9e3779b1)^e.day};
    const story=choices[Math.floor(random(sample)*choices.length)];
    e.upset={side,chance,story};
    e.text+=' '+(side==='attacker'?'Attackers':'Defenders')+' lost at '+chance+'% odds. '+story;
  }
  // Estimate ordinary engagements from the two opening combat ratings.
  // Actual sorties and ambushes use their own explicit probability instead.
  function battleOdds(s,u,v=s.cities[u.to]) {
    const power=a=>a.troops*rating(s.factions[a.owner],a,!!a.kind)*(a.food>0?1:.65);
    const left=power(u), right=power(v);
    return left && right?clamp(Math.round(100*left**2/(left**2+right**2)),1,99):null;
  }
  function battlePlan(f,men,food,site,rival) {
    if (Object.prototype.hasOwnProperty.call(counters,f.doctrine)) return f.doctrine;
    if (food*200<men*15 || men>rival*2.3) return 'rush';
    if (naval(site) || site.terrain==='mountain' || site.terrain==='forest') return 'reserve';
    if (site.fort>52 && food*200>men*32) return 'siege';
    return men>rival*1.15?'rush':'reserve';
  }
  // Store hundredths so the ratio shown to a player is also the exact
  // comparison in combat. One seeded variation per approach, never per day.
  const wallTarget=b=>200+Math.round(clamp(b.fort));
  function wallLimit(s,u,b) {
    const sample={seed:s.seed^Math.imul(u.id,0x9e3779b1)^Math.floor(s.day)};
    return clamp(wallTarget(b)+Math.floor(random(sample)*17)-8,200,300);
  }
  // A sortie fights in the open. Training, equipment, the commander and
  // morale count on both sides, with no wall or mountain defence bonus.
  function sortieChance(s,u,b) {
    if (!b.troops) return 0;
    const garrison={...b,command:b.defence,morale:50+.45*b.loyalty};
    const left=b.troops*rating(s.factions[b.owner],garrison,true)*(b.food>0?1:.65);
    const right=u.troops*rating(s.factions[u.owner],u,true)*(u.food>0?1:.65);
    return clamp(Math.round(100*left**2/(left**2+right**2)),1,99);
  }
  function fortForecast(s,u) {
    const b=s.cities[u.to];
    const limit=u.wallLimit??wallLimit(s,u,b), needed=Math.ceil(limit*b.troops/100);
    const sortie=u.phase==='battle' && u.counter!=='rush'?sortieChance(s,u,b):u.sortie??sortieChance(s,u,b);
    const f=s.factions[u.owner], g=s.factions[b.owner];
    const attack=u.raid?'rush':f.doctrine==='adapt'?(u.troops>=needed?'rush':'siege'):f.doctrine;
    const defend=g.doctrine==='adapt'?(sortie>=70?'rush':'siege'):g.doctrine;
    return {limit,needed,sortie,attack,defend};
  }
  function encircles(u,b) {
    return u.kind==='attack' && u.troops>0 && !u.raid && u.phase==='battle' && u.enemy===b.owner &&
      u.plan==='siege' && u.counter==='siege' && u.troops*100<u.wallLimit*b.troops;
  }
  function advantage(a,b) {
    return a===b?1:counters[a]===b?1.16:.90;
  }
  function startFight(s,u,phase,order,opposition) {
    Object.assign(u,{phase,began:s.day,plan:order,counter:opposition,loss:0,inflicted:0});
  }
  const ambushRatio=gap=>gap>=40?10:gap>=20?5:gap>=10?3:2;
  function commander(s,unit) {
    const f=s.factions[unit.owner];
    const officer=unit.kind?f.officers.find(o=>o.force===unit.id):command(f,unit);
    return {name:officer?.name||unit.leader||'Guard captain',
      intelligence:officer?.intelligence??unit.intelligence??40};
  }
  // This has no side effects. Rendering, reloading and committing an order
  // all use the same two commanders, force sizes and first-contact terrain.
  function ambushForecast(s,q=s.pending) {
    if (q?.kind!=='battle') return null;
    const u=s.forces.find(x=>x.id===q.force),v=s.forces.find(x=>x.id===q.rival);
    if (!u || u.kind==='engineers' || (q.rival!=null && !v)) return null;
    const b=s.cities[u.to], other=v||b;
    if (!u.troops || !other.troops) return null;
    const [us,them]=q.attacking?[u,other]:[other,u];
    const leader=commander(s,us),rival=commander(s,them);
    const gap=leader.intelligence-rival.intelligence;
    const ratio=ambushRatio(gap);
    const ground=v&&contactPoint(u,v)<.5?s.cities[u.from]:b;
    const cover=['mountain','forest'].includes(ground.terrain)?10:
      ['river','coast'].includes(ground.terrain)?5:0;
    const chance=clamp(32+gap+cover-(!v&&q.attacking?8:0),5,85);
    const capacity=us.troops*ratio;
    const enemyLoss=Math.ceil(.6*Math.min(capacity,them.troops));
    const ownLoss=Math.min(us.troops-1,Math.ceil(enemyLoss/ratio));
    return {leader,rival,gap,ratio,chance,capacity,decisive:capacity>=them.troops,
      enemyLoss,ownLoss,failedLoss:Math.ceil(us.troops*.65)};
  }
  function ambush(s,q,u,v,b) {
    const a=ambushForecast(s,q);
    const success=random(s)*100<a.chance;
    const [us,them]=q.attacking?[u,v||b]:[v||b,u];
    // Occupying the city can change its owner before the report is filed.
    const ambusher=us.owner;
    const own=success?a.ownLoss:a.failedLoss, enemy=success?a.enemyLoss:0;
    const at=v?contactPoint(u,v):1;
    count(s,'casualties',us.owner,own); count(s,'casualties',them.owner,enemy);
    combatLoss(us,own);
    combatLoss(them,enemy);
    const winner=success?us:them, loser=success?them:us;
    const decisive=!success||a.decisive;
    const where=v?'on the '+s.cities[u.from].name+'–'+b.name+' road':'at '+b.name;
    const outcome=success?(decisive?'succeeds':'strikes the vanguard'):'fails';
    const result=decisive?(v?' The losing column turns back.':winner===u?
      (u.raid?' The raiders reach the stores.':' The gates fall.'):' The attackers retreat.'):
      ' The enemy outnumbers the trap. Reserves join the fight.';
    const report=a.leader.name+'’s ambush '+where+' '+outcome+' ('+a.chance+'% chance, 1:'+a.ratio+'). '+
      a.leader.name+' loses '+own.toLocaleString('en-US')+' troops. '+a.rival.name+' loses '+enemy.toLocaleString('en-US')+'.'+result;
    engagement(s,u.owner,u.enemy,landslide(success?enemy:own,success?own:enemy,loser.troops));
    if (!decisive) {
      // Only the vanguard was caught. Resolve the remaining battle normally.
      if (v) meet(s,u,v,b,'reserve');
      else {
        u.sortie=sortieChance(s,u,b);
        fight(s,u,b,'reserve');
      }
      u.loss+=q.attacking?own:enemy;
      u.inflicted+=q.attacking?enemy:own;
      if (v) {v.loss=u.inflicted;v.inflicted=u.loss;}
    } else if (v) {
      commandLoyalty(s.factions[winner.owner],winner,2);
      commandLoyalty(s.factions[loser.owner],loser,-4);
      turnBack(s,loser,loser===u?at:1-at);
      winner.contact=winner===u?at:1-at;
      resumeRoute(s,winner);
    } else if (winner===u) {
      u.loss=q.attacking?own:enemy;
      u.inflicted=q.attacking?enemy:own;
      occupy(s,u,b);
    } else {
      commandLoyalty(s.factions[u.owner],u,-6);
      withdraw(s,u);
    }
    log(s,'battle',report,ambusher,b.id,q.other);
    s.events[0].ambush={success,own,enemy};
    if (decisive) upset(s,loser===u?'attacker':'defender',success?100-a.chance:a.chance);
    battleReport(s,u,success?(decisive?'Ambush successful':'Vanguard ambushed'):'Ambush failed');
  }
  // Both columns have eaten for the approach. Pause before either commits
  // orders, before fireships, and before processing the next force at dawn.
  function requestBattle(s,u,recommended,v) {
    if (s.autoBattle || s.player<0 || (s.player!==u.owner && s.player!==u.enemy)) return false;
    const attacking=s.player===u.owner;
    const options=Object.keys(counters);
    if (attacking && !v && !u.raid) options.push('withdraw');
    const q={kind:'battle',force:u.id,rival:v?.id??null,other:attacking?u.enemy:u.owner,
      recommended,options,attacking};
    if (ambushForecast(s,q)) options.push('ambush');
    interrupt(s,q);
    return true;
  }
  function resolveBattle(s,choice) {
    const q=s.pending;
    if (s.result || q?.kind!=='battle' || !q.options.includes(choice)) return false;
    const u=s.forces.find(x=>x.id===q.force), v=s.forces.find(x=>x.id===q.rival);
    if (!u || (q.rival!=null && !v) || (choice==='ambush' && !ambushForecast(s))) return false;
    const b=s.cities[u.to];
    s.pending=s.offers.shift()||null;
    if (choice==='withdraw') {
      log(s,'battle',u.leader+' declines the assault at '+b.name+' and returns with the remaining stores.',u.owner,b.id,b.owner);
      battleReport(s,u,'Army recalled');
      (s.factions[u.owner].rethink??={})[b.id]=s.day+360;
      withdraw(s,u);
    } else if (choice==='ambush') ambush(s,q,u,v,b);
    else if (v) meet(s,u,v,b,choice);
    else fight(s,u,b,choice);
    dawn(s,true);
    for (const army of s.forces) army.progress=routeProgress(s,army);
    return true;
  }
  function commandLoyalty(f,u,change) {
    const o=f.officers.find(o=>o.force===u.id);
    if (o && o!==f.officers[0]) o.loyalty=clamp(o.loyalty+change);
  }
  function combatLoss(unit,count,agedOut=false) {
    if (count && !agedOut) transferAges(service(unit),null,count);
    if (count && unit.weapons!=null) unit.weapons-=Math.floor(Math.min(unit.weapons,unit.troops)*count/unit.troops);
    unit.troops-=count;
  }
  function losses(s,u,foe,taken,given) {
    const own=Math.min(u.troops,Math.ceil(taken));
    const other=Math.min(foe.troops,Math.ceil(given));
    count(s,'casualties',u.owner,own); count(s,'casualties',foe.owner,other);
    combatLoss(u,own); combatLoss(foe,other);
    u.loss+=own; u.inflicted+=other;
    u.morale=clamp(u.morale-55*own/Math.max(1,u.origin)-.5);
    return {own,other};
  }
  function toll(u) {
    return ' '+u.leader+' lost '+u.loss.toLocaleString('en-US')+' troops and inflicted '+u.inflicted.toLocaleString('en-US')+' casualties';
  }
  // A rout must be large in absolute terms as well as one-sided. A tiny
  // outpost or a voluntary withdrawal cannot release a whole alliance.
  function landslide(lost,inflicted,left) {
    return lost>=1000 && lost>=3*inflicted && lost>=.4*(lost+left);
  }
  function eat(s,u) {
    u.processed=s.day;
    if (!u.troops) return;
    const due=dailyGrain(u);
    if (u.food+1e-9>=due) {
      u.food=Math.max(0,u.food-due);
      u.hungry=0;
      return;
    }
    u.food=0;
    combatLoss(u,u.troops-Math.floor(u.troops*.987));
    u.morale=clamp(u.morale-7);
    u.hungry=(u.hungry||0)+1;
    if (u.hungry===1) {
      const where=u.phase==='battle'?' outside ':' on the road to ';
      log(s,'crisis',u.leader+' runs out of grain'+where+s.cities[u.to].name+'. Soldiers desert.',u.owner,u.to,u.enemy);
    }
  }
  function turnBack(s,u,at,why) {
    const home=u.from;
    withdraw(s,u,why);
    // Reverse at the actual point of contact, including after a ceasefire.
    if (u.to===home && u.kind==='retreat') {
      u.progress=1-at;
      u.started=s.day-u.duration*u.progress;
    }
  }
  function resumeRoute(s,u) {
    u.phase='march';
    delete u.winChance; delete u.roadAttacker;
    u.started=s.day-u.duration*u.contact;
    delete u.contact; delete u.rival; delete u.plan; delete u.stage;
  }
  // Solve p(t) + q(t) = 1 along the shared edge, even with unequal speeds.
  function contactPoint(u,v) {
    return clamp((v.started+v.duration-u.started)/(u.duration+v.duration),0,1);
  }
  function enemyOnRoad(s,u,p) {
    return s.forces.find(n=>n.kind==='attack' && n.phase==='march' && n.from===u.to && n.to===u.from &&
      n.owner===u.enemy && n.enemy===u.owner && s.factions[n.owner].stances[u.owner]!=='peace' &&
      s.cities[n.to].owner===u.owner && p+(s.day-n.started)/n.duration>=1-1e-9);
  }
  function routeProgress(s,u) {
    if (u.phase==='battle') return 1;
    if (u.phase==='clash') return u.contact;
    const p=clamp((s.day-u.started)/u.duration,0,1);
    // Hold the columns at the meeting point between the exact instant of
    // contact and the next dawn. Rendering must never advance a battle.
    if (u.kind!=='attack' || s.cities[u.to].owner!==u.enemy) return p;
    const v=enemyOnRoad(s,u,p);
    return v?contactPoint(u,v):p;
  }
  function meet(s,u,v,b,choice) {
    const p=contactPoint(u,v);
    const a=s.cities[u.from], site=p<.5?a:b;
    const orders=[u,v].map((army,i)=>battlePlan(s.factions[army.owner],army.troops,army.food,site,i?u.troops:v.troops));
    const i=u.owner===s.player?0:1;
    if (!choice && requestBattle(s,u,orders[i],v)) return;
    for (const side of [0,1]) if (dynamic(s,s.factions[side?v.owner:u.owner]))
      orders[side]=councilTactic(s,u,site,!side,v).order;
    if (choice) orders[i]=choice;
    engagement(s,u.owner,v.owner);
    const chance=battleOdds(s,u,v);
    for (const [i,army] of [u,v].entries()) {
      army.roadAttacker=i===0;
      army.winChance=chance==null?null:i===0?chance:100-chance;
      startFight(s,army,'clash',orders[i],orders[1-i]);
      army.stage='First contact';
      army.rival=i?u.id:v.id;
      army.progress=army.contact=i?1-p:p;
    }
    log(s,'battle',u.leader+' ('+u.plan+') meets '+v.leader+' ('+v.plan+') on the road from '+namedSeat(s,a)+' to '+namedSeat(s,b)+'.',u.owner,b.id,v.owner);
  }
  function field(s,u,v) {
    engagement(s,u.owner,v.owner);
    const day=s.day-u.began;
    const stage=day<=3?'Vanguard clash':'Counterattack';
    u.stage=v.stage=stage;
    const power=(a,b)=>{
      const force=rating(s.factions[a.owner],a,true)*a.troops*advantage(a.plan,b.plan);
      const pace={rush:day<=3?1.45:.74,siege:day<=3?.82:1.20,reserve:day<=3?.68:1.52};
      return force*pace[a.plan];
    };
    const {own,other}=losses(s,u,v,power(v,u)*.058,power(u,v)*.058);
    v.loss+=other; v.inflicted+=own;
    v.morale=clamp(v.morale-55*other/Math.max(1,v.origin)-.5);
    const broken=a=>a.morale<43 || a.troops<a.origin*.54 || !a.food;
    if (day<8 && !broken(u) && !broken(v)) return;
    const strength=a=>broken(a)?0:a.troops*a.morale*rating(s.factions[a.owner],a,true);
    const a=strength(u), b=strength(v);
    const winner=a>b*1.04?u:b>a*1.04?v:null;
    const loser=winner===u?v:u;
    if (winner) {
      commandLoyalty(s.factions[winner.owner],winner,2);
      commandLoyalty(s.factions[loser.owner],loser,-4);
    }
    const result=winner?winner.leader+' drives back '+loser.leader:'Both armies break off';
    log(s,'battle',result+' on the '+s.cities[u.from].name+' road.'+toll(winner||u)+'.',
      (winner||u).owner,u.to,(winner||u).enemy);
    if (winner) upset(s,loser.roadAttacker?'attacker':'defender',loser.winChance);
    battleReport(s,u,!winner?'Both armies withdrew':winner.owner===s.player?'Road victory':'Road defeat');
    if (winner && landslide(loser.loss,winner.loss,loser.troops)) engagement(s,u.owner,v.owner,true);
    for (const army of [u,v]) {
      if (army===winner) resumeRoute(s,army);
      else turnBack(s,army,army.contact);
    }
  }
  // Supply the besieging force itself, via friendly roads followed by
  // one contested leg. Never deliver its cargo to the enemy garrison.
  function siegeCost(men,b,back) {
    return Math.ceil(men*(1.35*((rationDays(b)||0)+3)+Math.max(30,back))/200);
  }
  function atWalls(s,u) {
    return u?.kind==='attack' && u.phase==='battle' && u.enemy===s.cities[u.to].owner && !u.raid;
  }
  function fieldPlans(s,u,exclude=null) {
    const f=s.factions[u.owner], b=s.cities[u.to];
    const siege=u.phase!=='battle'||encircles(u,b);
    const back=duration(f,b,s.cities[u.from]);
    const limit=u.wallLimit??wallLimit(s,u,b);
    const gap=Math.ceil(b.troops*limit/100)-u.troops;
    // A siege order costs 35% extra even against a reserve guard that
    // prevents a full blockade. Use the same burn rate as the daily ledger.
    const daily=u.phase==='battle'?dailyGrain(u):u.troops*1.35/200;
    // During an assault only provision the balance of the 40-day battle
    // and the return. A blockade must outlast the defenders' actual stores.
    const horizon=siege?(rationDays(b)||0):Math.max(0,40-(s.day-u.began));
    const need=siege?siegeCost(u.troops,b,back):Math.ceil(dailyGrain(u)*horizon+u.troops*back/200);
    let shortage=Math.ceil(need-u.food);
    if (!daily || (!siege && shortage<=0) || (siege && gap<=0)) return [];
    const paths=roads(s,f,b), offers=[];
    let best;
    for (const [id,path] of paths) {
      const a=s.cities[id];
      if (a===b || a===exclude || a.owner!==f.id || a.role==='Besieged' ||
          a.strain || a.lastSupply>s.day-14 || path.cost>=horizon || !path.next) continue;
      const spare=Math.floor(a.food-dailyGrain(a)*90);
      if (spare<=0) continue;
      if (shortage>0) offers.push({a,path,food:spare,men:0,gold:0});
      // A reinforcement must close the entire gap. Partial detachments
      // would only add mouths to a besieging army.
      if (!siege || path.cost>=Math.floor(u.food/daily) || path.cost+8>=horizon) continue;
      const reserve=Math.max(440,Math.ceil(a.troops*.40),Math.floor(a.quota*.55));
      const wages=Math.ceil(gap/120);
      const load=Math.ceil(gap*path.cost/200+(gap+u.troops)*(54+back)/200+
        u.troops*path.cost*1.35/200-u.food);
      const pack=Math.max(load,Math.ceil(gap*(path.cost+54+back)/200));
      if (a.troops-reserve>=gap && a.gold-wages>=dailyPay(f,a)*30+40 &&
          spare>=pack && (!best || path.cost<best.path.cost))
        best={a,path,men:gap,food:pack,gold:wages};
    }
    if (best) return [best];
    const plan=[];
    let stock=u.food;
    for (const offer of offers.sort((a,b)=>a.path.cost-b.path.cost||b.food-a.food)) {
      if (shortage<=0 || offer.path.cost>=Math.floor(stock/daily)) break;
      offer.food=Math.min(offer.food,shortage);
      stock+=offer.food;
      shortage-=offer.food;
      plan.push(offer);
    }
    return plan;
  }
  function supportForecast(s,u) {
    const trains=s.forces.filter(a=>a.campId===u.id && a.kind!=='retreat');
    if (trains.length) return {men:sum(trains.map(t=>t.troops)),food:sum(trains.map(t=>t.food)),
      days:Math.max(0,...trains.map(t=>Math.ceil(t.arrival-s.day))),sent:true};
    if (u.phase!=='march' || u.owner!==s.player) return null;
    const plan=fieldPlans(s,u);
    return plan.length?{men:sum(plan.map(p=>p.men)),food:sum(plan.map(p=>p.food)),days:plan.at(-1).path.cost,sent:false}:null;
  }
  function supportCamp(s,u) {
    if (s.day<u.supportDay || s.forces.some(x=>x.campId===u.id && x.kind!=='retreat')) return;
    u.supportDay=s.day+7;
    const plans=fieldPlans(s,u);
    if (!plans.length || (!plans[0].men && sum(plans.map(p=>p.food))<dailyGrain(u)*5 && rationDays(u)>30)) return;
    for (const {a,path,men,food,gold} of plans) {
      const train=dispatch(s,s.factions[u.owner],a,s.cities[u.to],path,men?'reinforce':'supply',men,food,gold);
      train.campId=u.id;
    }
  }
  function deliverSupport(s,u) {
    const b=s.cities[u.to],camp=s.forces.find(x=>x.id===u.campId && x.owner===u.owner && x.to===u.destination);
    if (!atWalls(s,camp) || camp.to!==u.destination) {
      if (b.owner===u.owner && s.day>=u.started+u.duration) return finish(s,u,b);
      return turnBack(s,u,clamp((s.day-u.started)/u.duration,0,1));
    }
    if (s.day<u.started+u.duration) return;
    if (b.id!==u.destination) {
      if (b.owner!==u.owner) return withdraw(s,u);
      if (!relay(s,u,b)) finish(s,u,b);
      return;
    }
    // Resolve after both columns have eaten, regardless of force order.
    u.atCamp=true;
  }
  function unload(s,u) {
    const camp=s.forces.find(x=>x.id===u.campId && x.owner===u.owner && x.to===u.to);
    const b=s.cities[u.to];
    if (!atWalls(s,camp)) return b.owner===u.owner?finish(s,u,b):withdraw(s,u);
    if (u.troops) {
      camp.training=(camp.training*camp.troops+u.training*u.troops)/(camp.troops+u.troops);
      transferAges(service(u),service(camp),u.troops);
      camp.troops+=u.troops;
      camp.weapons+=u.weapons;
      camp.origin+=u.troops;
    }
    camp.food+=u.food;camp.gold+=u.gold;
    log(s,'supply',(u.troops?u.troops.toLocaleString('en-US')+' troops and ':'')+
      Math.floor(u.food).toLocaleString('en-US')+' grain reach the siege camp at '+b.name+'.',camp.owner,b.id,b.owner);
    finish(s,u,null);
  }
  function cutRelief(s,u,b) {
    if (!(u.food || u.gold) || !['supply','reinforce'].includes(u.kind)) return;
    const camp=s.forces.find(a=>a.troops>0 && a.to===b.id && a.phase==='battle' && a.plan==='siege' &&
      a.enemy===b.owner && s.factions[a.owner].wars.includes(b.owner) && s.day-a.began>=3);
    if (!camp) return;
    const share=clamp(.50*camp.troops/(camp.troops+u.troops+1),0,.5);
    const grain=Math.floor(u.food*share), gold=Math.floor(u.gold*share);
    if (!grain && !gold) return;
    u.food-=grain; u.gold-=gold;
    camp.food+=grain; camp.gold+=gold;
    log(s,'battle',camp.leader+' intercepts '+grain+' grain and '+gold+' gold bound for '+b.name+'.',camp.owner,b.id,b.owner);
    battleReport(s,camp,'Supplies intercepted');
    if (u.owner===s.player && u.owner!==b.owner)
      notify(s,'battle',camp.owner,'Supplies intercepted',s.events[0].text,b.id,camp.id);
  }
  function sortie(s,u,b) {
    const success=random(s)*100<u.sortie;
    const {own,other}=losses(s,u,b,u.troops*(success?.28:.05),b.troops*(success?.07:.32));
    const report=b.name+' launches a sortie ('+u.sortie+'% chance). The garrison loses '+
      other.toLocaleString('en-US')+' and the attackers lose '+own.toLocaleString('en-US')+'. ';
    log(s,'battle',report+(success?'The attackers are driven back.':'The survivors fall back behind the walls.'),b.owner,b.id,u.owner);
    upset(s,success?'attacker':'defender',success?100-u.sortie:u.sortie);
    battleReport(s,u,success?'Sortie successful':'Sortie repulsed');
    if (success) {
      commandLoyalty(s.factions[u.owner],u,-4);
      withdraw(s,u);
    } else {
      u.counter='siege';
      u.resolve=clamp(u.resolve-16);
      u.stage='Sortie repulsed';
    }
  }
  // Deliver every column due today before resolving a blockade. This also
  // handles a manual order partway through dawn, independent of force order.
  function resolveSieges(s) {
    for (const u of s.forces.slice()) if (u.atCamp) {
      delete u.atCamp;
      unload(s,u);
    }
    for (const u of s.forces.slice()) {
      const b=s.cities[u.to];
      if (u.kind!=='attack' || u.phase!=='battle' || !s.forces.includes(u)) continue;
      if (u.adaptAttack && u.plan==='siege' && u.counter==='siege' && !u.raid && u.troops &&
          u.troops*100>=u.wallLimit*b.troops && b.owner===u.enemy && !u.hungry && u.food>0) {
        u.plan='rush';u.began=s.day;u.entryDay=s.day+2;u.stage='Gate assault';
        log(s,'battle',u.leader+' reaches the rush threshold at '+b.name+' and storms the gates.',u.owner,b.id,b.owner);
        continue;
      }
      if (!encircles(u,b)) {
        if (atWalls(s,u) && u.expedition && rationDays(u)<55) supportCamp(s,u);
        continue;
      }
      u.stage='Waiting for relief';
      if (u.hungry || u.food<=1e-9 || u.morale<29 || !u.troops) {
        const why=u.hungry || u.food<=1e-9?'running short of grain during the siege':'losing heart';
        withdraw(s,u,why+'.'+toll(u));
      } else if (b.reliefDay===s.day) {
        const chance=sortieChance(s,u,b);
        if (chance>=70 && u.adaptDefence) {
          u.sortie=chance;
          log(s,'battle','Reinforcements reach '+b.name+' and join the garrison.',b.owner,b.id,u.owner);
          sortie(s,u,b);
        } else {
          withdraw(s,u,'reinforcements break the siege.'+toll(u));
        }
      } else if (b.food<=1e-9) {
        log(s,'battle',b.name+' yields after the garrison runs out of grain without relief.'+toll(u)+'.',u.owner,b.id,b.owner);
        battleReport(s,u,'Garrison surrendered');
        occupy(s,u,b);
      } else if (s.day-u.began>=360 && rationDays(b)>=rationDays(u) && u.expedition &&
          !s.forces.some(x=>x.campId===u.id)) {
        withdraw(s,u,'a year without cutting off the defenders’ supplies.'+toll(u));
      } else {
        supportCamp(s,u);
        // Keep enough grain to walk back if no convoy can catch up.
        const back=duration(s.factions[u.owner],b,s.cities[u.from]);
        if (u.expedition && u.food<=u.troops*(back+1)/200 && rationDays(u)<=rationDays(b) &&
            !s.forces.some(x=>x.campId===u.id && x.kind!=='retreat' && x.arrival<=s.day+rationDays(u)))
          withdraw(s,u,'reserving the last grain for the return march.'+toll(u));
      }
    }
  }
  function fight(s,u,b,choice) {
    const f=s.factions[u.owner], g=s.factions[b.owner];
    u.wallLimit??=wallLimit(s,u,b);
    u.sortie??=sortieChance(s,u,b);
    // Initialize old saves that were already at the walls, without replaying the arrival.
    if (u.phase==='march' || !u.plan) {
      const justArrived=u.phase==='march';
      let {attack:order,defend:counter}=fortForecast(s,u);
      if (justArrived && !choice && requestBattle(s,u,s.player===f.id?order:counter)) return;
      if (justArrived && (dynamic(s,f) || dynamic(s,g))) {
        const left=dynamic(s,f)?councilTactic(s,u,b,true):null;
        const right=dynamic(s,g)?councilTactic(s,u,b,false):null;
        // Preserve a pending player's explicit choice. Resolve at most one
        // decisive trap per encounter through the normal combat rules.
        if (!choice && left?.order==='withdraw' && !u.raid) {
          (f.rethink??={})[b.id]=s.day+360;
          return withdraw(s,u,'the council judged the attack too costly');
        }
        if (!choice) for (const decision of [left,right]) {
          if (decision?.order==='ambush') return ambush(s,decision.q,u,null,b);
        }
        if (left && Object.hasOwn(counters,left.order)) order=left.order;
        if (right && Object.hasOwn(counters,right.order)) counter=right.order;
      }
      engagement(s,u.owner,b.owner);
      startFight(s,u,'battle',choice && s.player===f.id?choice:order,choice && s.player===g.id?choice:counter);
      u.winChance=battleOdds(s,u,b);
      u.adaptDefence=g.doctrine==='adapt' && u.counter===counter;
      u.adaptAttack=f.doctrine==='adapt' && u.plan===order;
      if (encircles(u,b) && f.levels.arms>=3 && u.gold>=30 && b.fort>0) {
        u.gold-=30;
        u.works=0;
      }
      u.progress=1;
      u.stage=u.counter==='rush'?'Sortie':u.raid?'Raiding stores':{rush:'Gate assault',siege:'Cutting supply',reserve:'Screening'}[u.plan];
      // Ladders, sappers and flanking parties need time to reach the walls.
      // Until then only the narrow approach can be contested. Couriers have
      // a chance to bring relief, even against a much larger field army.
      const approach={rush:2,siege:8,reserve:4}[u.plan];
      u.entryDay=s.day+Math.ceil(approach*Math.min(1,b.fort/65));
      u.resolve=clamp(27+b.loyalty*.48+b.defence*.24);
      u.crossing=naval(b) && s.historical && [0,3,4,7].includes(f.id);
      const detail=u.raid?'':' Rush threshold '+(u.wallLimit/100).toFixed(2)+' to 1.';
      log(s,'battle',u.leader+' orders '+maneuvers[u.plan]+' at '+b.name+'. '+g.ruler+' responds with '+replies[u.counter]+'.'+detail,u.owner,b.id,b.owner);
      // A defending river fleet can send fireships. Screening the crossing
      // sacrifices speed but keeps the main body clear of the first strike.
      if (justArrived && u.crossing && (g.id===2 || g.allies.includes(2)) && b.troops>1200 && b.food>0) {
        const harm=(u.plan==='reserve'?.052:.19)*Math.min(1,b.troops*2/u.troops)*(1-f.levels.roads*.13);
        losses(s,u,b,harm*u.troops,0);
        u.morale=clamp(u.morale-harm*45);
        u.food*=1-1.5*harm;
        log(s,'battle','Fireships at '+b.name+(u.plan==='reserve'?' hit the screen. The reserves cross safely.':' scatter the crossing and burn grain barges.'),g.id,b.id,f.id);
        battleReport(s,u,'Fireship attack');
      }
      return;
    }
    engagement(s,u.owner,b.owner);
    if (u.counter==='rush') return sortie(s,u,b);
    if (encircles(u,b)) {
      if (u.works<7 && !u.hungry && b.fort>0) {
        const points=Math.min(2,b.fort);
        b.fort-=points;
        u.wallLimit=Math.max(200,u.wallLimit-Math.round(points));
        u.works++;
      }
      return;
    }
    const day=s.day-u.began, rush=u.plan==='rush', siege=u.plan==='siege';
    const opening=day<=(rush?3:siege?8:4);
    const rough=naval(b)||b.terrain==='mountain'||b.terrain==='forest';
    if (!opening) {
      u.stage=rush?'Close combat':siege?'Breach assault':'Reserve attack';
      if (day===(rush?4:siege?9:5)) {
        const move=rush?' presses the defenders in close combat':siege?' sends the assault teams forward':' commits the reserves';
        log(s,'battle',u.leader+move+' at '+b.name+'.',u.owner,b.id,b.owner);
      }
    }
    const posture=rush?(opening?1.53-b.fort*.005:.87):siege?(opening?.39:1.22):opening?.56:rough?1.25:1.10;
    const exposure=rush?(opening?1.12:1.05):siege?(opening?.40:1):opening?.57:.92;
    const fortified=u.counter==='siege';
    const response=fortified?1.18+b.fort*.002:day<=4?.83:1.13;
    // Below the storming threshold a narrow front exposes attackers to
    // concentrated fire. A guarded gate has to be breached or starved out.
    const pressure=u.raid?1:Math.min(1,100*u.troops/(u.wallLimit*Math.max(1,b.troops)));
    const reach=pressure<1?pressure*(fortified?.42:.68):1;
    const offence=rating(f,u,true)*posture*reach*(fortified?1:advantage(u.plan,u.counter))*(u.crossing?.76:1)*(u.food>0?1:.5);
    const defence=rating(g,b)*response*exposure*(b.food>0?1:.61)*(.76+u.resolve*.003);
    const screened=s.day<u.entryDay && b.food>0 && b.troops>=80;
    const frontage=screened?Math.min(u.troops,b.troops*2):u.troops;
    const {other}=losses(s,u,b,b.troops*defence*.047,frontage*offence*.049);
    b.fort=clamp(b.fort-(siege?4.4:rush?1.1:1.6));
    b.damage=clamp(b.damage+(siege?1.2:.7));
    u.resolve=clamp(u.resolve-39*other/Math.max(1,b.troops+other)-(b.food<=0?5:siege?.56:.16));
    if (u.hungry>=3 || u.troops<80 || u.morale<29 || u.troops<u.origin*.24 || day>=40) {
      if (landslide(u.loss,u.inflicted,u.troops)) engagement(s,u.owner,b.owner,true);
      const why=u.hungry?'running short of grain':u.morale<29?'losing heart':day>=40?'forty days at the walls':'heavy casualties';
      return withdraw(s,u,why+'.'+toll(u));
    }
    if (u.raid && day>=3) {
      if (u.troops<u.origin*.55) return withdraw(s,u,'a repulsed raid.'+toll(u));
      return plunder(s,u,b);
    }
    const breach=u.raid || !b.troops || u.troops*100>=b.troops*u.wallLimit;
    if (breach && ((!screened && b.troops<Math.max(100,u.troops*.11)) || u.resolve<12)) {
      const reason=u.resolve<12?'The garrison breaks':'The defenses fall';
      log(s,'battle',reason+' at '+b.name+' after '+maneuvers[u.plan]+'.'+toll(u)+'.',u.owner,b.id,b.owner);
      battleReport(s,u,reason);
      if (landslide(u.inflicted,u.loss,b.troops)) engagement(s,u.owner,b.owner,true);
      occupy(s,u,b);
    }
  }
  function advance(s,u) {
    if (u.processed===s.day) return;
    eat(s,u);
    const f=s.factions[u.owner], b=s.cities[u.to];
    if (u.kind==='engineers') return turnBack(s,u,u.phase==='battle'?1:u.progress||0);
    if (u.kind==='attack' && !u.troops) return finish(s,u,null);
    if (u.campId!=null && u.kind!=='retreat') return deliverSupport(s,u);
    const military=u.kind==='attack'||u.kind==='settle';
    const p=u.phase==='battle'?1:u.phase==='clash'?u.contact:clamp((s.day-u.started)/u.duration,0,1);
    if (u.kind==='attack' && b.owner!==u.owner &&
        (b.owner!==u.enemy || !f.wars.includes(b.owner) || f.stances[b.owner]==='peace')) {
      log(s,'march',u.leader+' recalls the army from '+b.name+' as orders change.',u.owner,b.id,u.enemy);
      if (u.phase==='battle' || u.phase==='clash') battleReport(s,u,'Battle ended');
      return turnBack(s,u,p);
    }
    if (military && u.phase==='march' && u.hungry>=3) return turnBack(s,u,p,'running short of grain');
    if (u.phase==='clash') {
      const v=s.forces.find(n=>n.id===u.rival && n.phase==='clash');
      if (!v || b.owner!==u.enemy || s.cities[v.to].owner!==v.enemy ||
          s.factions[v.owner].stances[u.owner]==='peace') return resumeRoute(s,u);
      eat(s,v);
      return field(s,u,v);
    }
    if (u.phase==='march' && u.kind==='attack' && b.owner===u.enemy) {
      const v=enemyOnRoad(s,u,p);
      if (v) {
        if (v.processed!==s.day) eat(s,v);
        return meet(s,u,v,b);
      }
    }
    if (p<1) return;
    if (b.owner===u.owner || f.allies.includes(b.owner)) cutRelief(s,u,b);
    if (relay(s,u,b)) return;
    if (b.owner===u.owner || (f.allies.includes(b.owner) && !military)) return finish(s,u,b);
    if (!military || f.allies.includes(b.owner) || f.pacts.includes(b.owner) ||
      f.stances[b.owner]==='peace' || b.owner!==u.enemy) return withdraw(s,u);
    if (b.owner<0) return occupy(s,u,b);
    fight(s,u,b);
  }

  // The succession is a dated shock. Local ownership, policy and diplomatic
  // commitments determine which commanders accept either claimant's terms.
  // This is a world rule for every court, including the human player's court.
  // The council never receives the rolls that resolve a succession.
  const authority=o=>Math.round((o.command+o.governance)/2);
  function successionLoss(old,heir,o,post,prestige,districts=1) {
    const drop=Math.max(0,authority(old)-authority(heir));
    const weakness=Math.max(0,74-authority(heir));
    const ambition=Math.max(0,authority(o)-authority(heir));
    const kin=heir.name.split(' ')[0]===o.name.split(' ')[0];
    const strain=(post?.strain?6:0)+(prestige<45?5:0);
    // Delegated commands in a large realm control more patronage. A popular
    // predecessor also leaves more personal ties for a weak heir to rebuild.
    const reach=Math.min(12,Math.max(0,districts-12)*.45)*Math.min(1,drop/20);
    const shock=7+.72*drop+.55*weakness+.48*ambition+strain+reach;
    return Math.min(o.loyalty,Math.max(2,Math.round(shock*(kin?.48:1)*(.3+.007*o.loyalty))));
  }

  function inherit(s,f,old) {
    if (s.legacySuccession) return;
    const heir=f.officers[0];
    const crisis=f.succession={day:s.day,old:old.name,heir:heir.name,review:s.day+30,
      losses:[],outcome:'pending'};
    count(s,'successions',f.id);
    for (const o of f.officers.slice(1)) {
      const post=o.force===null?s.cities[o.city]:s.forces.find(u=>u.id===o.force);
      const lost=successionLoss(old,heir,o,post,f.prestige,f.cities);
      o.loyalty-=lost;
      crisis.losses.push({name:o.name,lost,loyalty:o.loyalty});
      count(s,'affected',f.id); count(s,'loyaltyLost',f.id,lost);
    }
    const atRisk=crisis.losses.filter(t=>t.loyalty<65).length;
    log(s,'personnel',old.name+' has died. '+heir.name+' inherits the court. '+
      atRisk+' officers have loyalty below 65. The court will review their allegiance in 30 days.',f.id,f.capital);
    (s.successions??=[]).push({court:f.id,day:s.day,old:old.name,heir:heir.name,
      atRisk,affected:crisis.losses.length,lost:sum(crisis.losses.map(o=>o.lost)),outcome:'pending'});
  }

  // A provincial breakaway keeps the district, garrison and stores in place.
  // Allocate a new ID. Old chronicle entries and defeated houses keep their IDs.
  function independence(s,f,o,c) {
    const id=s.factions.length;
    const colors=['#97419c','#087972','#905c24','#44699c','#a32d5b','#547525'];
    const color=colors.filter(x=>x!==f.color);
    f.officers.splice(f.officers.indexOf(o),1);
    o.loyalty=100;
    const g={id,name:c.name+' command',ruler:o.name,founder:o.name,parent:f.id,
      sigil:'独',color:color[id%color.length],capital:c.id,cities:1,officers:[o],
      relations:Array(id+1).fill(0),stances:Array(id+1).fill('auto'),wars:[],allies:[],pacts:[],
      policy:'fortify',posture:'balanced',diplomacy:'alliance',research:'agriculture',
      target:f.id,doctrine:'adapt',holdDays:0,prestige:45,position:0,next:s.day+1,
      levels:{...f.levels},progress:{agriculture:0,roads:0,arms:0}};
    for (const x of s.factions) { x.relations.push(0); x.stances.push('auto'); }
    s.factions.push(g);
    if (dynamic(s,g)) memory(s,g);
    changeOwner(s,c,id);
    c.role='Seat';
    relation(s,f.id,id,-82,false);
    remember(s,f.id,id,'loss',c.id);
    tally(s);
    count(s,'revolts',f.id);
    count(s,'transfers',id);
    log(s,'crisis',o.name+' declares independence at '+c.name+' and takes the garrison out of '+f.ruler+'’s service.',f.id,c.id,id);
  }

  function overthrow(s,f,o) {
    const heir=f.officers[0];
    retire(s,f,heir);
    f.officers.splice(f.officers.indexOf(o),1);
    f.officers.unshift(o);
    o.loyalty=100;
    f.ruler=o.name;
    f.usurper=o.name;
    f.holdDays=0;
    f.prestige=clamp(f.prestige-18);
    delete f.united;
    delete f.continued;
    if (dynamic(s,f)) memory(s,f);
    govern(s,s.cities[f.capital]);
    tally(s);
    count(s,'coups',f.id);
    log(s,'crisis',o.name+' deposes '+heir.name+' and takes control of the court at '+s.cities[f.capital].name+'.',f.id,f.capital);
  }

  // Give governors one full pay cycle to make retention awards. Only officers
  // who actually served the previous ruler are candidates. A field commander
  // can defect, but cannot seize a district from a travelling army.
  function resolveSuccession(s,f) {
    const x=f.succession;
    if (x?.outcome!=='pending' || s.day<x.review) return;
    x.outcome='stable';
    if (!f.cities || x.heir!==f.ruler) {
      x.outcome='ended';
      s.successions.find(t=>t.court===f.id && t.day===x.day).outcome=x.outcome;
      return;
    }
    const heir=f.officers[0], options=[];
    const support=f.officers.slice(1).filter(a=>a.loyalty<65).length-1;
    for (const o of f.officers.slice(1)) {
      if (o.loyalty>=65 || !x.losses.some(t=>t.name===o.name)) continue;
      const army=o.force===null?null:s.forces.find(u=>u.id===o.force);
      const c=s.cities[army?.from??o.city]||s.cities[f.capital];
      const capital=c.id===f.capital;
      const stationed=o.force===null && o.city===c.id && c.owner===f.id;
      const leads=stationed && (command(f,c)===o || c.governor===o.name);
      const influence=authority(o)-authority(heir);
      const clout=Math.min(1,(army?.troops??c.troops)/Math.max(1500,f.troops*.08));
      const coup=stationed && capital && influence>4 && authority(heir)<73 &&
        (leads || support>=2 && authority(o)>=76);
      const revolt=leads && !capital && c.troops>=450 && f.cities>1 && o.command>=60;
      const rival=local(s,c).filter(b=>b.owner>=0 && b.owner!==f.id && s.factions[b.owner].cities)
        .sort((a,b)=>b.loyalty-a.loyalty)[0];
      if (!coup && !revolt && (!rival || o.loyalty>=50)) continue;
      const discontent=(65-o.loyalty)/65;
      const chance=clamp(discontent*(.25+Math.max(0,influence)/80+.36*clout+
        (coup?.45:0)+(c.loyalty<45?.2:0)),0,.88);
      options.push({o,c,coup,revolt,rival,chance});
    }
    // One challenge per succession. More discontent increases the chance of
    // a challenge, without giving a huge roster dozens of independent rolls.
    options.sort((a,b)=>b.chance-a.chance);
    const event=s.successions.find(t=>t.court===f.id && t.day===x.day);
    event.outcome='stable';
    if (!options.length || random(s)>=Math.min(.92,options[0].chance+Math.min(5,options.length-1)*.035)) return;
    let weight=random(s)*options.reduce((n,a)=>n+a.chance,0);
    const {o,c,coup,revolt,rival}=options.find(a=>(weight-=a.chance)<=0)||options[0];
    x.officer=o.name;
    if (coup) {
      x.outcome='coup';
      overthrow(s,f,o);
    } else if (revolt) {
      x.outcome='revolt';
      independence(s,f,o,c);
    } else {
      x.outcome='defection';
      defect(s,f,o,rival);
    }
    Object.assign(event,{outcome:x.outcome,officer:o.name});
  }

  function defect(s,f,o,rival) {
    retire(s,f,o);
    const g=s.factions[rival.owner];
    Object.assign(o,{city:rival.id,force:null,loyalty:55});
    g.officers.push(o);
    govern(s,rival);
    count(s,'defections',f.id);
    log(s,'personnel',o.name+' defects to '+g.ruler+' at '+rival.name+'.',f.id,rival.id,g.id);
  }

  function succession(s) {
    const [cao,bei,sun,,,,jing]=s.factions;
    if (!jing?.cities || jing.ruler!=='Liu Biao') return;
    const old=jing.officers.shift();
    if (old.force!==null) {
      const u=s.forces.find(u=>u.id===old.force);
      if (u) {u.leader='Jing command';u.command=49;u.intelligence=45;}
    }
    installHeir(s,jing,'Liu Cong',39,45);
    jing.prestige=clamp(jing.prestige-12);
    log(s,'council','Liu Biao dies. Liu Cong succeeds him in Jing, but the court is divided.',jing.id,jing.capital);
    for (const c of territory(s,jing)) { c.loyalty=clamp(c.loyalty-8); govern(s,c); }
    inherit(s,jing,old);
    const divided=cao.cities && cao.troops>jing.troops*1.2 && cao.posture!=='hold' &&
      cao.stances[jing.id]!=='peace' && cao.wars.includes(jing.id);
    if (!divided) return;
    if (peaceLock(s,6,0)) s.jingTerms=true;
    else jingSurrender(s,cao,jing);
    if (sun.cities && bei.cities && !bei.wars.includes(sun.id) &&
      sun.diplomacy!=='isolate' && bei.diplomacy!=='isolate') {
      propose(s,1,2,'alliance','Liu Bei asks Sun Quan to join forces against Cao Cao on the Yangtze.','coalition');
    }
    tally(s);
  }
  function jingSurrender(s,cao,jing) {
    if (jing.ruler!=='Liu Cong' || s.player===jing.id || jing.cities<=1 || cao.stances[6]==='war') return;
    const seats=territory(s,jing).filter(c=>['Xiangyang','Jiangling'].includes(c.name) &&
      c.fort<91 && c.loyalty<=79).slice(0,jing.cities-1);
    if (seats.length) propose(s,6,0,'truce','Liu Cong offers '+seats.map(c=>c.name).join(' and ')+
      ' to Cao Cao in exchange for peace.','jing');
  }
  function contested(s,f,c,includeSecond=false) {
    return c.near.filter(i=>{
      const id=s.cities[i].owner;
      return id>=0 && (f.wars.includes(id) || id===f.target || includeSecond && id===f.second);
    }).length;
  }
  function envoy(s,f,a) {
    const staff=f.officers.filter(o=>o.city===a.id && o.force===null);
    const adaptive=dynamic(s,f);
    if (adaptive) {
      const fronts=contested(s,f,a);
      const keep=fronts>1 && isBase(f,a)?2:fronts?1:0;
      if (staff.length<=keep) return;
    } else if (staff.length<2 && a.role!=='Guard') return;
    return staff.filter(o=>o!==f.officers[0]).sort((x,y)=>
      y.command-x.command+(adaptive?(y.intelligence-x.intelligence)*3:0))[0];
  }
  function appointments(s,f) {
    const adaptive=dynamic(s,f);
    if (!adaptive && s.forces.some(u=>u.owner===f.id && u.kind==='commission' && u.destination===f.camp)) return;
    const land=territory(s,f);
    // Keep a second officer at an exposed base so it still has a commander
    // after the expedition departs. Officers travel over friendly roads.
    const jobs=[];
    for (const c of land) {
      if (column(s,f,c.id)) continue;
      if (adaptive) {
        const fronts=contested(s,f,c,true);
        if (!fronts && c.role!=='Besieged') continue;
        const officers=f.officers.filter(o=>o.city===c.id && o.force===null);
        const staff=officers.length;
        if (staff>=(fronts>1 && isBase(f,c)?2:1)) {
          if (f.cities>=12 || c.id!==f.camp || staff>=3 || c.troops<1800) continue;
          const enemy=s.cities[f.objective];
          // A small court with a stronger neighbour may need an ambush
          // to make progress. Look for an adviser who can spring it.
          if (!enemy || !f.wars.includes(enemy.owner) || s.factions[enemy.owner].cities<=f.cities ||
              c.troops*100>=wallTarget(enemy)*enemy.troops) continue;
          const intel=commander(s,enemy).intelligence+Council.ambushGap;
          if (!officers.some(o=>o.intelligence>=intel)) jobs.push({c,score:14,intel});
          continue;
        }
        const score=(isBase(f,c)?9:0)+(staff?0:6)+fronts+Math.min(7,c.troops/1300);
        jobs.push({c,score});
      } else if (c.role!=='Guard' && !command(f,c)) jobs.push({c,score:Number(isBase(f,c))});
    }
    jobs.sort((x,y)=>y.score-x.score || (adaptive?0:y.c.troops-x.c.troops));
    if (!jobs.length) return;
    const sources=land.filter(a=>a.role!=='Besieged').map(a=>({a,o:envoy(s,f,a)})).filter(r=>r.o);
    if (!sources.length) return;
    for (const {c:b,intel} of jobs) {
      const paths=roads(s,f,b);
      const source=sources.map(({a,o})=>({a,o,path:paths.get(a.id)}))
        .filter(({path,o})=>path?.next && (!intel || o.intelligence>=intel))
        .sort((x,y)=>(y.o.command-x.o.command)*1.5+x.path.cost-y.path.cost+
          (adaptive?(y.o.intelligence-x.o.intelligence)*2:0))[0];
      if (source) return dispatch(s,f,source.a,b,source.path,'commission',0,0,0,source.o);
      if (!adaptive) return;
    }
  }

  // Pay and grain are cargo, never pooled across an entire faction. A siege
  // can cut the chain; an isolated garrison must buy food from local markets.
  // Keep an active base above the departure threshold through the next
  // review. An existing siege shortfall can require a larger magazine.
  function frontStores(s,f,c) {
    const camp=isBase(f,c);
    if (!camp && !(c.role==='Watch' && watchFront(s,f)) &&
        !s.forces.some(u=>u.kind==='attack' && u.owner===f.id && u.from===c.id)) return null;
    const routes=targets(s,f,c);
    if (!routes.length) return null;
    const goal=f.fronts?.find(r=>r.from===c.id)?.to??f.objective;
    const b=routes.find(t=>t.id===goal)||routes[0];
    const army=Math.min(c.troops,expeditionSize(s,f,c,b));
    const due=dailyGrain(c), extra=camp && f.waiting?.city===b.id?f.waiting.grain:0;
    return {
      grain:Math.ceil(Math.max(due*165, extra?c.food+extra:0,
        (due-army/200)*60+army*(duration(f,c,b)+99)/200)),
      gold:Math.ceil(Math.max(65*dailyPay(f,c),45+dailyPay(f,c)*21+army*49/4200)),
      camp
    };
  }
  function accounts(s,f,land=territory(s,f)) {
    const moving=s.forces.filter(u=>u.owner===f.id && u.kind==='supply' && u.campId==null);
    const requests=[], fronts=new Map();
    const slots=f.cities>8?2:1;
    for (const c of land) {
      const front=frontStores(s,f,c);
      if (front) fronts.set(c,front);
      const inbound=moving.filter(u=>u.destination===c.id);
      const food=c.food+sum(inbound.map(u=>u.food)), gold=c.gold+sum(inbound.map(u=>u.gold));
      const due=dailyGrain(c), pay=dailyPay(f,c);
      const time=Math.min(due?food/due:Infinity,gold/Math.max(.01,pay));
      const urgent=time<=(f.wars.length?65:44) || gold<=36;
      if (!urgent && (!front || (food>=front.grain && gold>=front.gold))) continue;
      if (!front && inbound.length) continue;
      requests.push({c,time,food,gold,front,urgent});
    }
    const priority=r=>r.urgent?r.time:r.front.camp?80:100+r.time;
    const limit=slots+Math.min(6,fronts.size*2);
    if (moving.length>=limit) return false;
    for (const {c:b,food:stock,gold:credit,front,urgent} of requests.sort((x,y)=>priority(x)-priority(y))) {
      if (!front && moving.filter(u=>!fronts.has(s.cities[u.destination])).length>=slots) continue;
      const paths=roads(s,f,b);
      const daily=dailyGrain(b);
      const target=front?.grain??Math.max(900,daily*160);
      const wages=Math.max(front?.gold||0,150+dailyPay(f,b)*135)-credit;
      // Cover consumption during transit. Count only the current season's
      // harvest and give a sealed city no harvest credit.
      const burn=Math.max(0,daily-(b.role==='Besieged'?0:harvest(f,b)*seasonFactor(date(s).month)));
      let best;
      for (const a of land) {
        const path=paths.get(a.id);
        if (!path?.next || a.lastSupply>s.day-28 || a.role==='Besieged' || a.strain) continue;
        const keep=fronts.get(a);
        const spare=a.food-Math.max(dailyGrain(a)*125+600,keep?.grain||0);
        const food=Math.max(0,Math.min(Math.floor(spare),Math.ceil(target+path.cost*burn-stock)));
        const gold=Math.max(0,Math.min(Math.floor(a.gold-Math.max(160+a.troops*.027,keep?.gold||0)),Math.ceil(wages)));
        if (food<120 && gold<24 && !(front && food && stock<daily*campaignDays)) continue;
        const mixed=urgent && food>0 && gold>0 && credit<36;
        const score=(mixed?1000:0)+(food/24+gold)/(path.cost+20);
        if (!best || score>best.score) best={a,food,gold,path,score};
      }
      if (!best) continue;
      dispatch(s,f,best.a,b,best.path,'supply',0,best.food,best.gold);
      return true;
    }
    return false;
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
    count(s,'transfers',to.id);
    changeOwner(s,c,to.id);
    c.loyalty=Math.max(c.loyalty,65);
    log(s,'treaty',reason,to.id,c.id,from.id);
    diplomaticReport(s,'Territory transferred');
    tally(s);
    if (!from.cities) for (const u of s.forces.slice()) if (u.owner===from.id) finish(s,u,null);
  }
  // Diplomatic transfers execute only on acceptance. Only AI rulers may
  // cede a district by script. Recheck the current owner on settlement.
  function settlement(s,o) {
    const [cao,bei,sun,,,yi,jing,,shi]=s.factions;
    const place=name=>s.cities.find(c=>c.name===name);
    if (o.effect==='jingClaim') {
      s.jingClaim=true;
      if (s.player!==2) { sun.target=1; sun.posture='expand'; }
    } else if (o.effect==='submission') {
      const from=s.factions[o.a], to=s.factions[o.b];
      for (const c of territory(s,from))
        grant(s,c,to,c.name+' accepts '+to.ruler+'’s protection under the terms of submission.');
    } else if (o.effect==='jing') {
      for (const name of ['Xiangyang','Jiangling']) {
        const c=place(name);
        if (c?.owner===6 && c.loyalty<=79 && c.fort<91 && jing.cities>1)
          grant(s,c,cao,c.name+' accepts Cao Cao’s terms during the succession.');
      }
      if (place('Xiangyang')?.owner===0 && sun.wars.includes(6) && sun.stances[6]!=='war')
        propose(s,6,2,'truce','Liu Cong seeks peace with Sun Quan after yielding Xiangyang.');
    } else if (o.effect==='coalition') {
      const east=place('Xiakou');
      if (east?.owner===2 && s.player!==2)
        grant(s,east,bei,'Sun Quan offers the Xiakou anchorage as a refuge for Liu Bei.');
      if (east?.owner===6 && !bei.wars.includes(6) && s.player!==6)
        grant(s,east,bei,'Supporters of Liu Qi open Xiakou to Liu Bei.','Liu Qi');
      for (const ally of [bei,sun]) {
        if (cao.stances[ally.id]!=='peace' && !status(cao,ally.id) &&
            (s.embassies[pairKey(0,ally.id)]||0)<=s.day)
          propose(s,0,ally.id,'war','Cao Cao challenges '+ally.ruler+' after the southern alliance.');
      }
    } else if (o.effect==='changsha') {
      const c=place('Linxiang');
      if (c?.owner===6) {
        grant(s,c,bei,'The elders of Changsha receive Liu Bei at Linxiang. Huang Zhong offers his service.','Huang Zhong');
        s.changsha=true;
      }
    } else if (o.effect==='panyu') {
      if (s.player!==8) shi.diplomacy='trade';
      const c=place('Panyu');
      if (c?.owner===8 && sun.troops>26000 && s.player!==8)
        grant(s,c,sun,'The Shi house acknowledges Sun Quan’s authority in Panyu.');
    } else if (o.effect==='invitation') {
      const c=s.cities[o.place];
      if (c?.owner===5) {
        grant(s,c,bei,'Liu Bei accepts the command at '+c.name+'. Fa Zheng joins his staff.','Fa Zheng');
        s.invited=true;
      }
    } else if (o.effect==='fu') {
      const c=place('Fu');
      if (c?.owner===5) grant(s,c,bei,'The alliance in Yi collapses. The garrison at Fu opens its gates to Liu Bei.');
    } else if (o.effect==='chengdu') {
      const chengdu=place('Chengdu');
      if (chengdu?.owner!==5) return;
      grant(s,chengdu,bei,'Liu Zhang surrenders Chengdu to Liu Bei.','Huang Quan');
      for (const c of territory(s,yi)) if (c.loyalty<96 || c.troops<29500)
        grant(s,c,bei,c.name+' honours the surrender at Chengdu.');
    } else if (o.effect==='xiang') {
      for (const name of ['Chen','Linxiang','Xiakou']) {
        const c=place(name);
        if (c?.owner===1) grant(s,c,sun,'The Xiang River settlement places '+name+' under Sun Quan.');
      }
    }
  }
  function politics(s) {
    const [cao,bei,sun,zhang,,yi,jing,,shi]=s.factions;
    const place=name=>s.cities.find(c=>c.name===name);
    const friendly=bei.allies.includes(2) && bei.diplomacy!=='isolate';
    const jingSplit=jing.ruler==='Liu Cong' && place('Xiangyang')?.owner===0;
    if (s.day===240 && friendly && jingSplit && bei.cities && s.player!==6 && !bei.wars.includes(6) &&
        place('Linxiang')?.owner===6) {
      propose(s,6,1,'accord','The Changsha elders invite Liu Bei to take Linxiang. Other southern districts may follow.','changsha');
    }
    if (s.day===360 && friendly && jingSplit && s.changsha && bei.cities && s.player!==6 &&
        !bei.wars.includes(6) && place('Linxiang')?.owner===1) {
      for (const key of ['Linyuan','Quanling','Chen']) {
        const c=place(key);
        if (c?.owner===6 && c.loyalty<85) grant(s,c,bei,c.name+' follows Changsha in recognising Liu Bei.');
      }
    }
    if (s.day===720 && shi.cities && sun.cities && sun.troops>shi.troops && !sun.wars.includes(8) &&
        !sun.allies.includes(8) && sun.diplomacy!=='isolate') {
      const cession=sun.troops>26000 && s.player!==8 && place('Panyu')?.owner===8;
      propose(s,8,2,'pact',cession?'Shi Xie offers Sun Quan control of Panyu in exchange for safe passage.':
        'Shi Xie proposes to open the southern ports to Sun Quan.','panyu');
    }
    if (s.day===1080 && bei.cities && yi.cities && s.player!==5 &&
        (zhang.cities || cao.cities>=20) && !bei.wars.includes(5) &&
        bei.posture!=='hold' && bei.diplomacy!=='isolate' && bei.troops>10000) {
      const pass=['Jiameng','Yufu','Jiangzhou'].map(place).find(c=>c?.owner===5);
      if (pass) propose(s,5,1,'pact','Liu Zhang invites Liu Bei to guard '+pass.name+' against the northern armies.','invitation',pass.id);
    }
    if (s.day===1680 && s.invited && bei.cities && yi.cities && bei.troops>15000 &&
        bei.posture!=='hold' && bei.stances[5]!=='peace' && !bei.wars.includes(5) &&
        place('Fu')?.owner===5 && s.player!==5) {
      propose(s,1,5,'war','The garrison of Fu offers to defect if Liu Bei turns against Liu Zhang.','fu');
    }
    if (s.day===2280 && s.invited && s.player!==5 && bei.cities && yi.cities &&
        bei.stances[5]!=='peace' && bei.posture!=='hold' && bei.wars.includes(5) &&
        (place('Fu')?.owner===1 || place('Jiameng')?.owner===1 || bei.troops>yi.troops*.30) &&
        place('Chengdu')?.owner===5)
      propose(s,5,1,'accord','Liu Zhang offers to surrender Chengdu and its loyal districts to Liu Bei.','chengdu');
    if (s.day===2640 && friendly && bei.cities>6 && sun.cities && s.player!==1) {
      const seats=['Chen','Linxiang','Xiakou'].filter(n=>place(n)?.owner===1);
      if (seats.length) propose(s,1,2,'accord','Liu Bei offers Sun Quan these districts along the Xiang frontier — '+seats.join(', ')+'.','xiang');
    }
  }
  function aim(s,f) {
    if (s.player===f.id || s.day<350) return;
    if (s.jingClaim && s.day<5100 && f.id===2 && f.wars.includes(1)) {
      f.target=1; f.posture='expand'; return;
    }
    if (s.historical && s.day<4680) {
      // A defeated provincial administration and the distant port governors
      // are chiefly concerned with preserving their remaining autonomy.
      if ((f.id===6 && f.ruler==='Liu Cong') || f.id===8 || f.id===7) {
        f.target=-1;
        f.posture='hold';
        return;
      }
      // Southern armies return to river defences after a difficult march.
      if (f.id===2 && s.day<3600 && f.cities>11 && f.wars.includes(0)) {
        f.policy='fortify'; f.posture='hold'; f.target=0; return;
      }
    }
    if (s.historical && s.day<2280) {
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
      if (f.id===5) {
        if (s.invited && f.wars.includes(1)) { f.posture='hold'; f.target=1; f.policy='fortify'; }
        return;
      }
    }
    const border=new Set();
    for (const c of territory(s,f)) for (const n of local(s,c)) {
      if (n.owner!==f.id && n.owner>=0) border.add(n.owner);
    }
    const rivals=[...border].filter(id=>!f.allies.includes(id) && !f.pacts.includes(id));
    f.target=rivals.sort((i,j)=>f.relations[i]-f.relations[j] || s.factions[i].troops-s.factions[j].troops)[0]??-1;
    const lean=leanStores(f) || f.farmers<4*f.troops;
    f.posture=lean?'hold':f.wars.length || random(s)<.52?'expand':'balanced';
    f.policy=lean?'prosperity':f.troops<f.farmers*.22?'mobilize':random(s)<.45?'fortify':'balanced';
    if (f.cities<s.cities.length*.15) f.diplomacy='alliance';
    if (!rivals.length && border.size && s.day>2550) {
      const r=[...border].sort((i,j)=>f.relations[i]-f.relations[j])[0];
      if (s.factions[r].stances[f.id]!=='peace') {
        f.target=r;
        if ((s.embassies[pairKey(f.id,r)]||0)<=s.day)
          propose(s,f.id,r,'break',f.ruler+' seeks to reopen the frontier with '+s.factions[r].ruler+'.');
      }
    }
  }
  function unification(s,id=s.player) {
    const f=s.factions[id];
    if (!f) return null;
    const seats=s.cities.filter(c=>c.core);
    const missing=seats.filter(c=>c.owner!==id);
    // Count distinct districts on the board. Starting land can include many
    // non-traditional seats. Repeated captures never inflate the net gain.
    const owned=s.cities.filter(c=>c.owner===id);
    const held=seats.length-missing.length, total=owned.length;
    const others=owned.filter(c=>!c.core);
    const starting=s.cities.filter(c=>c.origin===id).length;
    const gained=owned.filter(c=>c.origin!==id).length;
    const lost=s.cities.filter(c=>c.origin===id && c.owner!==id).length;
    const after=f.united?.seats?others.filter(c=>!f.united.seats.includes(c.id)).length:null;
    const [name,seal]=f.usurper||f.parent!=null?[f.ruler+'’s dynasty',f.sigil]:[['Wei','魏'],['Shu Han','蜀汉'],['Wu','吴']][f.house??f.id]||['Jin dynasty','晋朝'];
    return {held,missing,complete:held===41,extra:others.length,total,starting,gained,lost,
      net:total-starting,after,name,seal};
  }
  function recordUnion(s,f) {
    if (f.united || f.continued) return;
    const last=s.events.find(e=>e.day===Math.floor(s.day) && e.type==='capture' &&
      e.owner===f.id && s.cities[e.city]?.core);
    f.united={day:Math.floor(s.day),last:last?.city??-1,ruler:f.ruler,
      seats:territory(s,f).map(c=>c.id)};
  }
  function finishCampaign(s) {
    if (s.pending || !unification(s)?.complete || s.result && s.result.winner!==s.player) return false;
    if (s.result?.reason==='celebrated' || s.result?.reason==='unified') return true;
    const f=s.factions[s.player];
    recordUnion(s,f);
    s.result={winner:f.id,reason:'celebrated'};
    const result=unification(s);
    log(s,'mandate',f.ruler+' unites China under '+result.name+'. The court began with '+result.starting+
      ' districts and now holds '+result.total+', including all 41 traditional cities.',f.id,f.capital);
    return true;
  }
  function continueCampaign(s) {
    if (!s.result || s.pending) return false;
    const {winner,reason}=s.result;
    if (reason==='eliminated') return switchRuler(s,-1);
    if (reason==='heartland') {
      recordUnion(s,s.factions[winner]);
      s.factions[winner].continued=true;
    }
    else if (reason==='mandate') {
      s.mandate=winner;
      s.required=s.cities.length;
    } else return false;
    s.result=null;
    return true;
  }
  function end(s) {
    if (s.player>=0 && !s.factions[s.player].cities) {
      s.result={winner:-1,reason:'eliminated'};
      return;
    }
    const player=s.factions[s.player];
    if (player && !player.continued && player.cities>=41 && player.cities<s.cities.length &&
        unification(s).complete) {
      recordUnion(s,player);
      s.result={winner:s.player,reason:'heartland'};
      log(s,'mandate',player.ruler+' now holds all 41 cities of China.',player.id,player.capital);
      return;
    }
    for (const f of s.factions) {
      f.holdDays=f.cities>=s.required?f.holdDays+1:0;
      const unified=f.cities===s.cities.length;
      if (f.holdDays===1 && !unified) log(s,'mandate',f.ruler+' must maintain control for 90 days to claim the mandate.',f.id,f.capital);
      if (unified || f.holdDays>=90) {
        if (unified && f.id===s.player) recordUnion(s,f);
        s.result={winner:f.id,reason:unified?'unified':'mandate'};
        log(s,'mandate',f.ruler+' secures the mandate of Heaven.',f.id,f.capital);
        return;
      }
    }
  }
  // Dates below are campaign approximations within the historical years.
  // A new ruler replaces a roster entry rather than cloning an active officer.
  const successionYears = [
    [200,5,2,'Sun Ce','Sun Quan',80,91],
    [202,6,21,'Yuan Shao','Yuan Shang',70,61],
    [204,6,7,'Gongsun Du','Gongsun Kang',77,77],
    [221,6,7,'Gongsun Kang','Gongsun Gong',45,59],
    [228,7,7,'Gongsun Gong','Gongsun Yuan',70,65],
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
  // Old saves retained the two court IDs on a muster but no ruler names.
  // Walk known successions backwards, then rewind captures in the continuous
  // part of the log. Older, isolated diplomacy entries do not prove ownership.
  function upgradeChronicle(s) {
    const succession=s.historical?[[208,9,6,'Liu Biao','Liu Cong'],...successionYears]:successionYears;
    function rulerAt(id,day) {
      const f=s.factions[id];
      if (!f) return;
      let ruler=f.ruler;
      for (let i=succession.length-1;i>=0;i--) {
        const [year,month,house,old,next]=succession[i];
        const when=(year-s.year)*360+(month-3)*30;
        if ((f.house??id)===house && ruler===next && day<when && when<=s.day) ruler=old;
      }
      return ruler;
    }
    const holders=s.cities.map(c=>c.owner);
    s.captures=s.events.filter(e=>e.type==='capture');
    for (const e of s.events) {
      const c=s.cities[e.city];
      if (!c) continue;
      const muster=e.type==='muster' && e.text.includes(' for a campaign against ');
      if (muster) {
        const target=rulerAt(e.other,e.day);
        if (target && !e.text.endsWith(').')) e.text=e.text.replace(/\.$/,' ('+target+').');
      }
      const transfer=e.type==='capture' || e.type==='treaty' && e.other>=0 &&
        /accepts .*terms|[Xx]iakou (anchorage|to )|receive Liu Bei|acknowledges Sun Quan|accepts the command|opens its gates|surrenders Chengdu|honours the surrender|Xiang River settlement|follows Changsha/.test(e.text);
      const id=muster||transfer?e.owner:holders[e.city];
      e.cityRuler??=rulerAt(id,e.day);
      if (transfer) holders[e.city]=e.other;
    }
  }
  function retire(s,f,o) {
    f.officers.splice(f.officers.indexOf(o),1);
    if (o.force!==null) {
      const u=s.forces.find(u=>u.id===o.force);
      if (u) { u.leader='Acting captain'; u.command=46; u.intelligence=40; }
    } else if (s.cities[o.city]) govern(s,s.cities[o.city]);
  }
  function installHeir(s,f,name,command,governance) {
    // A historical heir may have changed allegiance or been sent afield.
    // Recall that person instead of creating a second officer with the name.
    const court=s.factions.find(g=>g.officers.some(o=>o.name===name));
    if (court && court!==f && court.officers[0]?.name===name && court.cities) {
      // A pretender who already heads an independent court cannot also inherit.
      const next=f.officers.slice().sort((a,b)=>b.loyalty-a.loyalty || authority(b)-authority(a))[0];
      return installHeir(s,f,next?.name || f.name+' regent',55,60);
    }
    const heir=court?.officers.find(o=>o.name===name)??{name,command,governance};
    if (court===f) f.officers.splice(f.officers.indexOf(heir),1);
    else {
      if (court) {
        retire(s,court,heir);
        log(s,'personnel',name+' leaves '+court.ruler+' to claim the succession.',f.id,f.capital,court.id);
      }
      heir.city=f.capital;heir.force=null;
    }
    heir.loyalty=100;
    heir.intelligence??=Math.round(command*.4+governance*.6);
    f.officers.unshift(heir);
    f.ruler=name;
    if (dynamic(s,f)) memory(s,f);
  }
  function generations(s) {
    const {year,month}=date(s);
    for (const [y,m,id,old,name,command,governance] of successionYears) {
      if (year!==y || month!==m) continue;
      const f=s.factions.find(g=>(g.house??g.id)===id);
      if (!f?.cities || f.ruler!==old) continue;
      const previous=f.officers[0];
      retire(s,f,previous);
      installHeir(s,f,name,command,governance);
      f.prestige=clamp(f.prestige-8);
      govern(s,s.cities[f.capital]);
      log(s,'council',f.ruler+' succeeds '+old+' as ruler of the realm.',f.id,f.capital);
      inherit(s,f,previous);
    }
    // A 200 start can also reach Liu Biao's succession. Only the 208
    // scenario has the separate Jing treaty event and fixed opening IDs.
    if (!s.legacySuccession && !s.historical && year===208 && month===9) {
      const jing=s.factions.find(g=>g.cities && g.ruler==='Liu Biao');
      if (jing) {
        const old=jing.officers[0];
        retire(s,jing,old);
        installHeir(s,jing,'Liu Cong',39,45);
        govern(s,s.cities[jing.capital]);
        inherit(s,jing,old);
      }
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
  function dawn(s,resuming=false) {
    if (!resuming && s.day%360===0) ageYear(s);
    if (!resuming) for (const c of s.cities) feedGarrison(c);
    if (!resuming && (s.historical || s.scenario>0) && s.day%30===0) generations(s);
    if (s.historical && !resuming) {
      if (s.day===180) succession(s);
      if (s.day%120===0 && s.day<=2640) politics(s);
    }
    // advance skips each force already processed today, including its rival.
    for (const u of s.forces.slice()) {
      if (s.forces.includes(u)) advance(s,u);
      if (awaitingOrders(s)) return;
    }
    resolveSieges(s);
    tally(s);
    for (const c of s.cities) if ((c.id+s.day)%7===0) steward(s,c);
    tally(s);
    if (s.ai==='dynamic' && s.day>=360 && (s.day%5===0 || s.factions.some(f=>f.holdDays===1))) coordinate(s);
    // Stagger reviews. At month end every court can respond before envoys arrive.
    if (s.ai!=='classic') for (const f of s.factions)
      if (f.cities && dynamic(s,f) && (f.holdDays===1 || s.day===1 || (s.day+f.id)%5===0 || s.day%30===0))
        reviewCouncil(s,f);
    if (s.day%30===0) {
      diplomacy(s);
      weather(s);
      loyaltyMonth(s);
      for (const f of s.factions) if (f.cities) {
        accounts(s,f);
        appointments(s,f);
        develop(s,f);
      }
    }
    for (const f of s.factions) {
      if (!f.cities) continue;
      if (!dynamic(s,f) && (s.day+f.id*6)%91===0) {
        aim(s,f);
      }
      if (s.day<f.next && !(dynamic(s,f) && f.holdDays===1)) continue;
      const land=territory(s,f);
      logistics(s,f,land);
      march(s,f,land);
      f.next=s.day+10+Math.floor(random(s)*13);
    }
    tally(s);
    end(s);
    if (s.result) {
      // The loss of a last city still needs to be acknowledged.
      s.offers=[s.pending,...s.offers].filter(q=>q?.kind==='report');
      s.pending=s.offers.shift()||null;
    }
  }
  function step(s,days) {
    if (!Number.isFinite(days) || days<=0 || s.result || s.pending) return s;
    // Fractional frames may finish a few floating-point units shy of dawn.
    const endDay=s.day+days,whole=Math.round(endDay);
    const until=Math.abs(endDay-whole)<1e-9?whole:endDay;
    for (let day=Math.floor(s.day)+1;day<=until && !s.result;day++) {
      s.day=day;
      dawn(s);
      if (s.pending) break;
    }
    if (!s.result && !s.pending) s.day=until;
    for (const u of s.forces) {
      u.progress=routeProgress(s,u);
    }
    return s;
  }
  const api={create,step,watch,successionLoss,jointOrder,profile:Council.profile,dynamic,set,date,log,tally,switchRuler,resolveOffer,resumeReport,awaitingOrders,restoreRelations,refreshDeployment,pathsTo,duration,
    dailyGrain,dailyPay,farmReport,harvest,draftRoom,leanStores,supportForecast,rationDays,provisions,resolveBattle,ambushForecast,fortForecast,encircles,peaceLock,expeditionSize,
    campaignDays,campaignLength,readiness,battleOdds,unification,finishCampaign,continueCampaign,coverage,irrigationFactor,floodplain,districtOrder,districtPlan};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  root.HanEngine=api;
})(typeof window==='undefined'?globalThis:window);
