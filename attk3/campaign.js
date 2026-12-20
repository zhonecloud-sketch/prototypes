// ATTK III. Only the council can suspend the monthly clock. The entire
// simulation, including orders in flight and the RNG, lives in the save.
(() => {
  'use strict';
  const FREE = 255;
  const realms = ['Shanshan', 'Xianbei', 'Goguryeo', 'Wa', 'Linyi', 'Ailao'];
  const city = (s, id) => s.cities[id - 1];
  const court = (s, id) => s.rulers.find(r => r.id === id);
  const held = (s, r) => s.cities.filter(c => c.owner === r.id);
  const human = (s, r) => s.humans.includes(r.id);
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(v, b));
  const sum = (rows, key) => rows.reduce((n, o) => n + o[key], 0);
  const count = n => n.toLocaleString('en-US');
  const morale = (r, change) => r.morale = clamp(r.morale + change);
  const rand = s => ((s.seed = Math.imul(s.seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const roll = (s, lo, hi) => lo + Math.floor(rand(s) * (hi - lo + 1));
  const pick = (s, list) => list[roll(s, 0, list.length - 1)];
  function shuffled(s, list) {
    const order = list.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = roll(s, 0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }
  function record(s, r, kind, title, text, at = r.home, other = null, from = null) {
    s.log.unshift({year: s.year, month: s.month, kind, title, text, city: at, ruler: r.id, other, from});
    if (s.log.length > 600) s.log.length = 600;
  }
  function clearOrder(r) {
    r.from = r.target = r.march = r.expectedOwner = null;
    r.commit = false;
    r.aid = 0;
  }
  function tally(s, r) {
    const seats = held(s, r);
    r.army = sum(seats, 'troops');
    r.han = seats.filter(c => c.id <= 41).length;
    r.seats = seats.length;
    r.dead = !seats.length;
    if (r.dead) {
      clearOrder(r);
      r.home = null;
      r.policy = 'Dispersed';
      return;
    }
    if (city(s, r.home).owner !== r.id) {
      r.home = seats.reduce((a, b) => a.troops >= b.troops ? a : b).id;
      record(s, r, 'succession', 'A new seat of power', r.name + ' moves the court to ' + city(s, r.home).name + '.');
    }
    for (let i = 0; i < realms.length; i++) {
      if (r.id === i + 16 || r.expeditions.includes(realms[i])) continue;
      if (city(s, 42 + i * 2).owner === r.id && city(s, 43 + i * 2).owner === r.id) {
        r.expeditions.push(realms[i]);
        morale(r, 8);
        record(s, r, 'war', realms[i] + ' secured', r.name + ' holds both frontier cities. Army morale rises by 8.', 42 + i * 2);
      }
    }
  }
  function conclude(s) {
    const victor = s.rulers.find(r => r.han === 41);
    if (victor) {
      s.end = {winner: victor.id, title: 'The realm united', text: victor.name + ' holds all 41 Han cities. The wars of unification are over.'};
    } else if (s.humans.length && s.humans.every(id => court(s, id).dead)) {
      s.end = {winner: null, title: 'The court has fallen', text: 'The last of your cities has fallen. Surviving officers swear new oaths as the struggle for the Han continues.'};
    }
    return Boolean(s.end);
  }

  // Routes are always one original road or sea crossing. Additional columns
  // may reach the muster through friendly territory, never through a rival.
  function canMarch(s, r, a, b) {
    return a && b && a.owner === r.id && a.neighbors.includes(b.id) &&
      b.owner !== r.id && !r.allies.includes(b.owner);
  }
  // A mandate names a claimant as well as a place. Other columns can
  // arrive earlier in the same month, after the first route check.
  function validOrder(s, r) {
    const a = city(s, r.from), b = city(s, r.target);
    if (b.owner !== r.expectedOwner) {
      if (r.commit) {
        const newOwner = court(s, b.owner);
        const message = newOwner ? newOwner.name + ' now holds ' + b.name + '.' :
          'The banners at ' + b.name + ' have changed.';
        record(s, r, 'diplomacy', 'The march is called off',
          message + ' ' + r.name + ' calls the column back without a battle.', b.id, newOwner?.id ?? null, a.id);
      }
    } else if (canMarch(s, r, a, b)) {
      return true;
    } else if (r.commit) {
      record(s, r, 'defense', 'A road closes', r.name + ' must abandon the march from ' +
        a.name + ' after the front shifts.', a.id);
    }
    r.nextMarch = Math.max(r.nextMarch, s.turn + 2);
    clearOrder(r);
    return false;
  }
  function treaty(s, r, partner, months) {
    if (partner.dead || partner === r) return;
    for (const [a, b] of [[r, partner], [partner, r]]) {
      if (!a.allies.includes(b.id)) a.allies.push(b.id);
      // The first caravan is exchanged when the pact is signed.
      a.gold += 35;
      a.food += 450;
      a.treaties[b.id] = s.turn + months;
      if (a.target && city(s, a.target).owner === b.id) clearOrder(a);
    }
    record(s, r, 'diplomacy', 'A sealed pact', r.name + ' and ' + partner.name + ' agree to ' + months + ' months of peace and trade.', partner.home, partner.id);
  }
  // A joint command opens a second front, for exactly the life of the pact.
  // Both courts still pay and feed their own forces.
  // The exposed fleet on the 208 expedition makes river control decisive.
  const riverBonus = s => s.scenario === 3 ? 60 : 30;
  function riverPact(s) {
    const west = court(s, 1), east = court(s, 2);
    treaty(s, west, east, 24);
    s.pactUntil = s.turn + 24;
    record(s, west, 'diplomacy', 'A pact on the river',
      'Liu Bei and Sun Quan share scouts and river crossings. Both gain ' + riverBonus(s) + '% strength against ' +
      court(s, 0).name + ' while the two-year pact holds.', east.home, east.id);
  }
  function joint(s, r, enemy) {
    return s.turn < s.pactUntil && enemy === 0 && (r.id === 1 || r.id === 2) &&
      r.allies.includes(3 - r.id) && !court(s, 3 - r.id).dead ? 1 + riverBonus(s)/100 : 1;
  }
  function expire(s, r) {
    r.allies = r.allies.filter(id => {
      const other = court(s, id);
      if (other.dead || r.dead || r.treaties[id] <= s.turn) {
        if (!r.dead && !other.dead && r.id < id)
          record(s, r, 'diplomacy', 'The pact expires', r.name + ' and ' + other.name + ' reopen their borders to war.', r.home, id);
        delete r.treaties[id];
        return false;
      }
      return true;
    });
    if (r.target) validOrder(s, r);
  }
  function govern(s, r) {
    const seats = held(s, r);
    const active = r.until > s.turn;
    if (!active) {
      r.doctrine = 'normal';
      r.policy = 'Unification';
    }
    const farming = r.doctrine === 'farm', walls = r.doctrine === 'walls';
    const levy = r.doctrine === 'levy', raid = r.doctrine === 'attack';
    const annual = s.month === 1, harvest = s.month === 7;
    let revenue = 0, crop = 0;
    for (const c of seats) {
      const governor = c.officers[0];
      const skill = (governor?.int ?? 57) + (governor?.charm ?? 60);
      const people = Math.sqrt(c.population / 260000);
      const yieldRate = .62 + c.loyalty / 250 + skill / 740;
      revenue += Math.round((23 + people * 24) * yieldRate * (annual ? 5 : 1));
      crop += Math.round((340 + 13 * c.land + people * 170) * yieldRate * (harvest ? 7 : 1) * (farming ? 1.5 : 1));
      c.land = clamp(c.land + (farming ? 2 : s.month % 4 === 0 ? 1 : 0));
      c.loyalty = clamp(c.loyalty + (farming ? 2 : levy ? -1 : 1), 10, 96);
      c.training = clamp(c.training + (walls ? 4 : 2), 0, 95);
      if (walls && s.turn % 4 === 0) c.castle = clamp(c.castle + 1, 0, 9);
    }
    r.gold += revenue + 35 * r.allies.length;
    r.food += crop + 450 * r.allies.length;
    const needed = Math.round(r.army * .095);
    if (r.food < needed && r.gold > 0) {
      const cost = Math.min(r.gold, Math.ceil((needed - r.food) / 30));
      r.gold -= cost;
      r.food += cost * 30;
    }
    const short = r.food < needed;
    r.food = Math.max(0, r.food - needed);
    if (short) {
      morale(r, -7);
      for (const c of seats) c.troops = Math.max(200, Math.floor(c.troops * .94));
      if (!r.hungry) record(s, r, 'crisis', 'Empty granaries', r.name + ' cannot feed the ranks. Soldiers desert and morale falls.');
    } else {
      morale(r, (r.morale < 65 ? 1 : r.morale > 80 ? -1 : 0));
    }
    r.hungry = short;
    // Governors recruit inside the tax and food budget, then move reserves
    // a single link toward a threatened border each month.
    const distance = new Map();
    const queue = seats.filter(c => c.neighbors.some(id => city(s, id).owner !== r.id));
    for (const c of queue) distance.set(c, 0);
    for (const c of queue) {
      for (const id of c.neighbors) {
        const neighbor = city(s, id);
        if (neighbor.owner !== r.id || distance.has(neighbor)) continue;
        distance.set(neighbor, distance.get(c) + 1);
        queue.push(neighbor);
      }
    }
    for (const c of queue) {
      const border = !distance.get(c);
      if (!short) {
        const limit = (border ? 18500 : 9000) + Math.min(15000, Math.round(c.population / 46)) + (r.home === c.id ? 5600 : 0);
        const intake = Math.round((280 + c.loyalty * 3 + Math.sqrt(c.population / 8) + (c.id === r.home ? 420 : 0)) *
          (levy ? 1.8 : farming ? .7 : raid ? 1.15 : 1));
        const men = clamp(Math.min(intake, (limit - c.troops) * .18, r.gold * 19, r.food * 3), 0, intake) | 0;
        r.gold -= Math.ceil(men / 19);
        r.food -= Math.ceil(men / 3);
        c.troops += men;
      }
      if (!border && c.troops > 3800) {
        const toward = c.neighbors.map(id => city(s, id)).filter(d => distance.get(d) < distance.get(c));
        const dest = toward.reduce((a, b) => a.troops <= b.troops ? a : b);
        const march = Math.ceil((c.troops - 3800) * .4);
        c.troops -= march;
        dest.troops += march;
      }
    }
    tally(s, r);
  }

  function column(s, r, hub, attack) {
    const layers = attack ? [.78, .47, .30, .20, .12, .09, .06] : [1, .34, .17, .085, .04];
    const queue = [[hub, 0]], seen = new Set([hub.id]), units = [];
    let men = 0;
    for (const [c, depth] of queue) {
      const n = Math.max(0, Math.floor((c.troops - (attack ? 400 : 0)) * layers[depth]));
      if (n) units.push({c, n});
      men += n;
      if (depth + 1 === layers.length) continue;
      for (const id of c.neighbors) {
        const d = city(s, id);
        if (d.owner === r.id && !seen.has(id)) {
          queue.push([d, depth + 1]);
          seen.add(id);
        }
      }
    }
    const skill = Math.max(55, ...hub.officers.map(o => o.war));
    const staff = Math.max(55, ...hub.officers.map(o => o.int));
    const command = .33 + skill * .004 + staff * .002 + hub.training * .001 + r.morale * .003;
    const posture = attack ? (r.doctrine === 'attack' ? 1.2 : 1) :
      (1 + .037 * hub.castle + (r.home === hub.id ? .16 : 0)) * (r.doctrine === 'walls' ? 1.25 : 1);
    // A decree reaches small forces directly. Each city beyond the third
    // dilutes the rally by four points, ending it at eight holdings.
    const spirit = r.banner >= s.turn ? 1 + clamp(8 - r.seats, 0, 5) * .04 : 1;
    return {men, units, might: men * command * posture * spirit};
  }

  function routes(s, r) {
    const best = new Map(), attack = new Map(), defense = new Map();
    for (const a of held(s, r)) {
      for (const id of a.neighbors) {
        const b = city(s, id);
        if (!canMarch(s, r, a, b)) continue;
        if (!attack.has(a)) attack.set(a, column(s, r, a, true));
        const force = attack.get(a);
        if (!defense.has(b)) defense.set(b, b.owner === FREE ? 0 : column(s, court(s, b.owner), b, false).might);
        const ratio = force.might * joint(s, r, b.owner) /
          (defense.get(b) * (b.owner === FREE ? 1 : joint(s, court(s,b.owner), r.id)) + 500);
        const old = best.get(id);
        if (old && old.ratio >= ratio) continue;
        const exposed = b.neighbors.filter(n => city(s, n).owner !== r.id && city(s, n).owner !== FREE).length;
        const score = (b.owner === FREE ? 2.3 : Math.min(2, ratio)) + b.land / 240 - exposed * .09 +
          (b.id <= 41 ? .48 : r.id >= 16 ? 0 : -.28) + (b.id === 10 ? .08 : 0);
        best.set(id, {a, b, score, ratio, men: force.men});
      }
    }
    return Array.from(best.values()).sort((x, y) => y.score - x.score);
  }
  function order(s, r, a, b, months, commit = false, aid = 0) {
    r.from = a.id;
    r.target = b.id;
    r.expectedOwner = b.owner;
    r.march = s.turn + months;
    r.commit = commit;
    r.aid = aid;
  }
  function plan(s, r) {
    if (r.target || r.nextMarch > s.turn || r.dead) return;
    if (r.id >= 16 && !human(s,r) && s.turn < 14) return;
    const options = routes(s, r).filter(x => x.men >= 1500);
    if (!options.length) return;
    const attack = r.doctrine === 'attack';
    const ready = options.filter(x => x.ratio >= (attack ? .86 : r.bias) || s.turn >= r.nextMarch + 7);
    if (!ready.length) return;
    const route = ready.map(x => ({...x, rank: x.score + rand(s) * .26})).sort((a, b) => b.rank - a.rank)[0];
    order(s, r, route.a, route.b, route.b.owner === FREE || attack ? 1 : 2);
  }
  function settle(s, r, a, b, survivors, foe, receipt, peaceful = false) {
    const oldHome = foe?.home;
    const garrison = b.officers;
    b.owner = r.id;
    b.troops = survivors;
    b.loyalty = clamp(Math.round(b.loyalty * .6) + 17, 25, 80);
    b.castle = Math.max(0, b.castle - (peaceful ? 0 : 1));
    b.training = Math.round((a.training + b.training) / 2);
    b.officers = [];
    const source = a.officers.length > 1 ? a : held(s, r).sort((x, y) => y.officers.length - x.officers.length)[0];
    if (source.officers.length > 1) b.officers.push(source.officers.splice(1, 1)[0]);
    if (foe) {
      tally(s, foe);
      const loot = foe.dead ? .7 : oldHome === b.id ? .22 : .05;
      for (const key of ['gold', 'food']) {
        const share = Math.floor(foe[key] * loot);
        foe[key] -= share;
        r[key] += share;
      }
      if (foe.dead) {
        b.officers.push(...garrison.filter(o => o.name !== foe.name));
        if (peaceful) {
          b.loyalty = clamp(b.loyalty + 18);
          record(s, r, 'diplomacy', b.name + ' surrenders', foe.name + ' yields the gates to ' + r.name +
            '. All ' + count(survivors) + ' defenders change banners.', b.id, foe.id, a.id);
        } else {
          r.vanquished = {id: b.id, name: foe.name, turn: s.turn};
          record(s, r, 'war', foe.name + ' defeated', 'After the fall of ' + b.name + ', ' + foe.name + ' has no city left to rule.', b.id, foe.id);
        }
      } else {
        const refuge = city(s, foe.home);
        refuge.troops += receipt;
        foe.army += receipt;
        refuge.officers.push(...garrison);
      }
    }
    tally(s, r);
  }
  function fight(s, r) {
    if (!validOrder(s, r)) return;
    const a = city(s, r.from), b = city(s, r.target);
    const {commit, aid} = r;
    clearOrder(r);
    const attackers = column(s, r, a, true);
    const foe = b.owner === FREE ? null : court(s, b.owner);
    const defenders = foe ? column(s, foe, b, false) : null;
    const aggressive = r.doctrine === 'attack';
    r.nextMarch = s.turn + (aggressive ? 2 : r.doctrine === 'farm' ? 5 : roll(s, 3, 4));
    if (attackers.men < 900) {
      record(s, r, 'defense', 'The muster fails', a.name + ' has too few troops to move against ' + b.name + '.', a.id);
      return;
    }
    if (!foe) {
      const colony = Math.min(3000, Math.floor(attackers.men * .42));
      let sent = 0;
      for (const u of attackers.units) {
        const n = Math.round(colony * u.n / attackers.men);
        u.c.troops -= n;
        sent += n;
      }
      settle(s, r, a, b, sent + 1200, null, 0);
      record(s, r, 'council', b.name + ' joins ' + r.name, count(sent) + ' troops ride from ' + a.name + ' and secure the roads into ' + b.name + '.', b.id, null, a.id);
      return;
    }
    const cost = Math.ceil(attackers.men * .14);
    const supply = .76 + .24 * Math.min(1, r.food / cost);
    const strength = (attackers.might + aid) * supply;
    const odds = strength * joint(s, r, foe.id) / (defenders.might * joint(s, foe, r.id) + 1);
    if (odds < .53 && !commit && s.turn - r.lastPush < 10) {
      r.nextMarch = s.turn + 1;
      return;
    }
    r.lastPush = s.turn;
    r.food = Math.max(0, r.food - cost);
    const won = odds * (.75 + rand(s) * .58) >= 1;
    const lossRate = won ? .07 + .08 / Math.max(1, odds) : clamp(.37 - .08 * odds, .21, .37);
    const damage = won ? .44 + Math.min(.25, .105 * odds) : .035 + Math.min(.17, .08 * odds);
    let losses = 0, casualties = 0, occupation = 0;
    for (const u of attackers.units) {
      const dead = Math.round(u.n * lossRate);
      const stayed = won ? Math.floor((u.n - dead) * .65) : 0;
      u.c.troops -= dead + stayed;
      losses += dead;
      occupation += stayed;
    }
    for (const u of defenders.units) {
      const dead = Math.round(u.n * damage);
      u.c.troops -= dead;
      casualties += dead;
    }
    morale(r, won ? 4 : -7);
    morale(foe, won ? -9 : 3);
    const title = b.name + (won ? ' falls to ' + r.name : ' holds');
    const summary = (aid ? 'Coalition troops join the siege. ' : '') + r.name + ' loses ' + count(losses) + ' attacking from ' + a.name + '. ' +
      foe.name + ' loses ' + count(casualties) + (won ? ' in defeat.' : ' defending the walls.');
    record(s, r, won ? 'war' : 'defense', title, summary, b.id, foe.id, a.id);
    if (won) {
      const recruits = Math.round(b.troops * (foe.seats === 1 ? .65 : .3));
      settle(s, r, a, b, occupation + recruits, foe, b.troops - recruits);
    } else {
      tally(s, r);
      tally(s, foe);
    }
  }

  // Council choices are plain data. Loading a save never rolls a new offer.
  function option(action, icon, title, text, to = null, from = null, args = {}) {
    return {action, icon, title, text, city: to, from, ...args};
  }
  const offer = (r, kind, title, text, at, options) => ({ruler: r.id, kind, title, text, city: at, options});
  function fortify(at) {
    return option('walls', 'shield', 'Fortify ' + at.name,
      'Add 3,000 guards. Strengthen defenses by 25% for ten months.', at.id);
  }
  function farm(r) {
    return option('farm', 'grain', 'Rebuild the granaries',
      'Grow 50% more grain for a year. Fewer soldiers join the ranks.', r.home);
  }
  function pact(other) {
    return option('pact', 'alliance', 'Pact with ' + other.name,
      'Trade in peace for a year. Neither side can cross the border.', other.home, null, {partner:other.id});
  }
  function advance(s, x) {
    const neutral = x.b.owner === FREE;
    const opponent = court(s, x.b.owner);
    const forecast = x.ratio < .8 ? 'Long odds' : x.ratio < 1.18 ? 'Close contest' : 'Advantage';
    return option('advance', neutral ? 'flag' : 'swords', (neutral ? 'Secure ' : 'March on ') + x.b.name,
      neutral ? 'Settle if unclaimed. Take the offensive for ten months.' :
        forecast + ' against ' + opponent.name + '. Commit to ten months of war.', x.b.id, x.a.id);
  }
  function levy(r) {
    return option('levy', 'horse', 'Raise a new army',
      'Recruit 80% faster for ten months at the cost of public loyalty.', r.home);
  }
  function allyCandidate(s, r, options) {
    return options.map(x => court(s, x.b.owner)).filter(other =>
      other && !human(s, other) && !r.allies.includes(other.id))
      .sort((a, b) => b.army - a.army)[0];
  }
  function council(s, r) {
    const home = city(s, r.home);
    const first = s.turn === 0;
    const coalition = s.humans.includes(3) ? 'The northern lords call' : 'Yuan Shao calls';
    if (first && s.scenario === 0 && r.id === 0) {
      return offer(r, 'war', 'The coalition calls',
        'Dong Zhuo holds the emperor at Luoyang. ' + coalition +
        ' for a joint march. Will you join the siege or secure your borders?', 10, [
          option('coalition', 'swords', 'March on Luoyang', s.humans.includes(3) ? 'Rally the coalition and risk a costly siege.' : 'Join Yuan Shao against Dong Zhuo. Risk a costly siege.', 10, 9),
          option('advance', 'flag', 'Secure Xu county', 'Settle if unclaimed. Take the offensive for ten months.', 17, 9),
          fortify(home)
        ]);
    }
    const options = routes(s, r);
    if (first && s.scenario >= 3 && (r.id === 1 || r.id === 2)) {
      const partner = court(s, 3 - r.id), north = court(s, 0);
      const rival = options.find(x => x.b.owner === 0) || options[0];
      const humanPartner = human(s, partner);
      const waiting = humanPartner && s.queue.includes(partner.id);
      if (!humanPartner || waiting || s.offeredPact === partner.id) {
        return offer(r, 'diplomacy', 'The river alliance',
          (s.scenario === 3 ? 'Cao Cao’s fleet is exposed. ' : north.name + ' holds ' + north.han + ' Han cities. ') + (waiting ?
          'Will you offer ' + partner.name + ' a joint command? If refused, your capital gains 3,000 guards.' :
          partner.name + ' offers to defend the river together. Neither ally can take the other’s cities for two years.'), partner.home, [
          option('river', 'alliance', waiting ? 'Propose a river pact' : 'Seal the river pact',
            'Both allies gain ' + riverBonus(s) + '% strength against ' + north.name + ' for two years.', partner.home),
          advance(s, rival), fortify(home)
        ]);
      }
    }
    const foe = allyCandidate(s, r, options);
    const threat = s.rulers.filter(x => x.target && city(s, x.target).owner === r.id)
      .sort((a, b) => Number(b.target === r.home) - Number(a.target === r.home) || b.army - a.army)[0];
    if (threat && !first && !r.hungry && r.lastKind !== 'defense') {
      const at = city(s, threat.target), source = city(s, threat.from);
      const counter = options.find(x => x.b === source);
      const choices = [fortify(at)];
      if (counter) choices.push(advance(s, counter));
      if (!human(s, threat)) choices.push(pact(threat));
      if (choices.length < 3) choices.push(levy(r));
      return offer(r, 'defense', 'The gates of ' + at.name,
        'Scouts have seen the banners of ' + threat.name + ' on the road from ' + source.name + '. ' +
        (at.id === r.home ? 'Our court lies in their path.' : 'The border guard asks for help.'), at.id, choices);
    }
    const lowStores = r.food < r.army * .8 || (r.food < r.army * 1.5 && s.month >= 3 && s.month <= 6);
    if (!first && (r.hungry || (lowStores && r.lastKind !== 'harvest'))) {
      const market = Math.min(r.gold, 200 * r.seats);
      const choices = [farm(r)];
      if (market) choices.push(option('buy', 'coin', 'Buy merchant grain',
        'Pay ' + count(market) + ' gold for ' + count(45 * market) + ' grain. Keep the army intact.', home.id, null, {cost:market}));
      choices.push(option('demob', 'people', 'Send veterans home',
        'Return 10% of soldiers to the land. Gain grain and local loyalty.', home.id));
      return offer(r, 'harvest', 'The last rice stores',
        'The army has ' + count(r.army) + ' mouths to feed and ' + count(r.food) + ' grain in store. Quartermasters warn of desertion.', home.id, choices);
    }
    // Where an overwhelming army faces a last garrison, an enemy ruler
    // may retire in exchange for a pension. Humans never surrender by proxy.
    const submission = !first && r.lastKind !== 'diplomacy' && options.find(x =>
      x.b.owner !== FREE && x.ratio >= 1.6 && !s.humans.includes(x.b.owner) &&
      court(s, x.b.owner).seats === 1 && r.gold >= 500 + Math.ceil(x.b.troops / 10));
    if (submission) {
      const {a, b} = submission, other = court(s, b.owner);
      const cost = 500 + Math.ceil(b.troops / 10);
      return offer(r, 'diplomacy', 'The keys to ' + b.name,
        other.name + ' offers to yield the last city in exchange for safe passage and a pension. The soldiers will remain at their posts.', b.id, [
          option('submit', 'coin', 'Accept the surrender',
            'Spend ' + count(cost) + ' gold. Keep the walls and all ' + count(b.troops) + ' defenders.', b.id, a.id, {cost, partner:other.id}),
          advance(s, submission), pact(other)
        ]);
    }
    const conquest = r.vanquished;
    if (conquest && s.turn - conquest.turn <= 12 && city(s, conquest.id).owner === r.id &&
        r.lastKind !== 'crisis' && r.food > 6000) {
      const at = city(s, conquest.id);
      return offer(r, 'crisis', 'After the conquest',
        'The banners of ' + conquest.name + ' have come down. In ' + at.name +
        ', elders wait outside the gates to learn what the new government will demand.', at.id, [
          option('provision', 'grain', 'Open the granaries',
            'Distribute 6,000 grain. Gain 25 local loyalty and 10 army morale.', at.id),
          option('tribute', 'coin', 'Demand tribute',
            'Take 600 gold. Lose 20 loyalty here and 5 army morale.', at.id),
          option('conscripts', 'horse', 'Press the militia',
            'Add 5,000 troops here. Every city loses 8 loyalty.', at.id)
        ]);
    }
    if (!first && r.lastKind !== 'crisis' && r.seats > 1 &&
        (r.morale < 45 || (r.turns % 5 === 2 && r.gold > 0))) {
      const at = held(s, r).sort((a, b) => a.loyalty - b.loyalty)[0];
      const cost = Math.min(r.gold, 250 * r.seats);
      const choices = [];
      if (cost) choices.push(option('relief', 'people', 'Pay the arrears',
        'Spend ' + count(cost) + ' gold to restore 15 morale and 10 loyalty across the realm.', at.id, null, {cost}));
      choices.push(option('amnesty', 'scroll', 'Offer an amnesty',
        'Release one in twenty soldiers and restore 20 loyalty in every city.', at.id));
      choices.push(option('conscripts', 'horse', 'Call up the militia',
        'Add 5,000 troops here. Every city loses 8 loyalty.', at.id));
      return offer(r, 'crisis', 'The price of service',
        'Families in ' + at.name + ' gather at the granary gate. Some demand back pay. Others only want their sons home.', at.id, choices);
    }
    if (!first && foe && options.some(x => x.b.owner !== foe.id) && r.lastKind !== 'diplomacy' &&
        (r.turns % 4 === 1 || foe.army > r.army * 1.8)) {
      const target = options.find(x => x.b.owner === foe.id);
      return offer(r, 'diplomacy', 'An envoy at dusk',
        foe.name + ' offers a year of peace. Our officers fear the treaty would give the enemy time to reinforce ' + target.b.name + '.',
        target.b.id, [pact(foe), advance(s, target), fortify(target.a)]);
    }
    if (!first && r.seats >= 4 && r.turns % 5 === 4 && r.lastKind !== 'succession') {
      const available = held(s, r).flatMap(c => c.officers).filter(o => o.name !== r.name);
      const general = available.sort((a, b) => b.war - a.war)[0];
      const scholar = available.filter(o => o !== general).sort((a, b) => b.int - a.int)[0];
      if (general && scholar) {
        return offer(r, 'succession', 'The imperial seal',
          'The court wants one officer to carry the seal in your absence. The appointment will set the course of the coming year.', r.home, [
            option('marshal', 'horse', 'Appoint ' + general.name,
              'Gain 20% striking power for a year. Your armies march more often.', r.home, null, {minister:general.name}),
            option('steward', 'scroll', 'Appoint ' + scholar.name,
              'Gain 50% more grain for a year. Recruitment slows.', r.home, null, {minister:scholar.name}),
            option('guard', 'shield', 'Keep the seal',
              'Strengthen defenses by 25% for a year. Leave the command vacant.', r.home)
          ]);
      }
    }
    if (!options.length) {
      return offer(r, 'council', 'A season of peace',
        'Every border is under treaty. The governors of ' + home.name + ' ask how to prepare for the next war.', r.home,
        [levy(r), farm(r), fortify(home)]);
    }
    const primary = options[0];
    const second = options.find(x => x.b.owner !== primary.b.owner) || options[1];
    const choices = [advance(s, primary)];
    if (second) choices.push(advance(s, second));
    else choices.push(levy(r));
    choices.push(first || r.lastKind === 'harvest' ? fortify(primary.a) : farm(r));
    const seized = primary.b.owner === FREE;
    const beginnings = ['A realm divided', 'Broken alliances', 'The central plains', 'Rivals on the river', 'Three great powers', 'A new throne'];
    const title = first ? beginnings[s.scenario] : seized ? 'An open frontier' :
      r.han >= 35 ? 'The last strongholds' : pick(s, ['A council of war', 'The next campaign', 'Beyond the walls', 'The generals gather']);
    const report = first ? 'From ' + home.name + ', ' + r.name + ' commands ' + count(r.army) +
      ' troops. The first campaign will decide which border the generals reinforce.' :
      seized ? 'No ruler holds ' + primary.b.name + '. A column can reach it from ' + primary.a.name + ', but every soldier sent leaves one less at home.' :
      court(s, primary.b.owner).name + ' guards ' + primary.b.name + ' with ' + count(primary.b.troops) +
      ' troops. Our commanders are ready at ' + primary.a.name + '.';
    return offer(r, seized ? 'council' : 'war', title, report, primary.b.id, choices);
  }
  function nextCouncil(s) {
    s.pending = null;
    while (s.queue.length && !s.end) {
      const r = court(s, s.queue.shift());
      if (r.dead) continue;
      s.pending = council(s, r);
      break;
    }
  }
  function choose(s, index) {
    const d = s.pending, o = d?.options[index];
    if (!o || s.end || !Number.isInteger(index)) return;
    const r = court(s, d.ruler);
    // One baseline per ruler, including when several courts meet in a month.
    // Save it before applying any costs, recruitment or territorial changes.
    r.decree = {turn:s.turn, title:o.title, city:o.city, troops:r.army,
      seats:r.seats, morale:r.morale, gold:r.gold, food:r.food};
    const seats = held(s, r);
    const at = city(s, o.city);
    const policy = (type, title, duration = 10) => {
      // An isolated payment, levy of grain or treaty can coexist with an
      // ongoing doctrine. A new strategic directive replaces the previous one.
      if (type === 'normal' && r.doctrine !== 'normal' && r.until > s.turn + 1) return;
      r.doctrine = type;
      r.policy = title;
      r.until = s.turn + duration + 1;
    };
    r.lastKind = d.kind;
    r.lastChoice = s.turn;
    r.turns++;
    r.banner = s.turn + 10;
    r.nextChoice = s.turn + roll(s, 10, 14);
    if (s.offeredPact != null && r.id === 3 - s.offeredPact && o.action !== 'river') {
      const other = court(s, s.offeredPact);
      city(s, other.home).troops += 3000;
      tally(s, other);
      record(s, other, 'diplomacy', 'The pact is refused', r.name +
        ' declines the alliance. 3,000 guards reinforce ' + city(s,other.home).name + '.', other.home, r.id);
      delete s.offeredPact;
    }
    switch (o.action) {
      case 'river':
        if (s.queue.includes(3 - r.id)) s.offeredPact = r.id;
        else {
          riverPact(s);
          delete s.offeredPact;
        }
        break;
      case 'coalition':
        if (!s.humans.includes(3)) treaty(s, r, court(s, 3), 12);
        policy('attack', 'Coalition war');
        order(s, r, city(s, o.from), at, 2, true, 13500);
        break;
      case 'advance':
        policy('attack', at.owner === FREE ? 'Expansion' : 'Offensive');
        order(s, r, city(s, o.from), at, 1, true);
        break;
      case 'pact':
        treaty(s, r, court(s, o.partner), 12);
        policy('normal', 'Trade pact', 12);
        break;
      case 'submit': {
        const enemy = court(s, o.partner);
        r.gold -= o.cost;
        settle(s, r, city(s, o.from), at, at.troops, enemy, 0, true);
        for (const ruler of s.rulers) expire(s, ruler);
        policy('normal', 'Pacification', 6);
        break;
      }
      case 'provision':
        r.food -= 6000;
        at.loyalty = clamp(at.loyalty + 25);
        morale(r, 10);
        policy('normal', 'Reconstruction', 6);
        break;
      case 'tribute':
        r.gold += 600;
        at.loyalty = clamp(at.loyalty - 20);
        morale(r, -5);
        policy('normal', 'Tribute', 6);
        break;
      case 'walls':
        clearOrder(r);
        at.troops += 3000;
        r.nextMarch = s.turn + 3;
        policy('walls', 'Fortification');
        break;
      case 'guard':
        r.advisor = '';
        policy('walls', 'Imperial guard', 12);
        break;
      case 'levy':
        policy('levy', 'Conscription');
        break;
      case 'marshal':
        r.advisor = o.minister;
        policy('attack', 'Martial rule', 12);
        break;
      case 'steward':
        r.advisor = o.minister;
        policy('farm', 'Civil rule', 12);
        break;
      case 'farm':
        policy('farm', 'Agrarian reform', 12);
        break;
      case 'buy':
        r.gold -= o.cost;
        r.food += o.cost * 45;
        policy('normal', 'Grain imports', 6);
        break;
      case 'amnesty':
      case 'demob':
        for (const c of seats) {
          const n = Math.round(c.troops * (o.action === 'amnesty' ? .05 : .1));
          c.troops -= n;
          c.population += n;
          c.loyalty = clamp(c.loyalty + (o.action === 'amnesty' ? 20 : 10));
          if (o.action === 'demob') r.food += n * 8;
        }
        policy('normal', o.action === 'amnesty' ? 'Amnesty' : 'Demobilization', 6);
        break;
      case 'relief':
        r.gold -= o.cost;
        morale(r, 15);
        for (const c of seats) c.loyalty = clamp(c.loyalty + 10);
        policy('normal', 'Relief payments', 6);
        break;
      case 'conscripts':
        at.troops += 5000;
        for (const c of seats) c.loyalty = clamp(c.loyalty - 8);
        policy('normal', 'Local militias', 6);
        break;
    }
    if (d.kind === 'crisis') r.vanquished = null;
    tally(s, r);
    record(s, r, d.kind, r.name + ' · ' + o.title, o.text, o.city, o.partner ?? null, o.from);
    conclude(s);
    nextCouncil(s);
  }
  function step(s) {
    if (s.pending || s.end) return;
    s.turn++;
    if (++s.month > 12) {
      s.year++;
      s.month = 1;
      if (s.year === 212) { city(s, 25).name = 'Jianye'; city(s, 25).zh = '建業'; }
      if (s.year === 221) { city(s, 17).name = 'Xuchang'; city(s, 17).zh = '許昌'; }
    }
    const active = shuffled(s, s.rulers.filter(r => !r.dead));
    for (const r of active) {
      expire(s, r);
      govern(s, r);
    }
    for (const r of active) {
      if (r.dead || !r.target || s.turn < r.march) continue;
      fight(s, r);
      if (conclude(s)) break;
    }
    for (const r of s.rulers) expire(s, r);
    if (s.end) return;
    for (const r of active) {
      if (r.dead) continue;
      if (!human(s, r) && s.turn >= r.nextChoice) {
        const threatened = active.find(x => !x.dead && x.target === r.home);
        const rebuilding = r.hungry || r.food < r.army * .8;
        r.doctrine = threatened ? 'walls' : rebuilding ? 'farm' : pick(s, ['attack', 'attack', 'levy', 'normal', 'walls']);
        r.policy = {walls:'Fortification', farm:'Agrarian reform', attack:'Offensive', levy:'Conscription', normal:'Unification'}[r.doctrine];
        r.nextChoice = r.until = s.turn + roll(s, 8, 13);
        if (rand(s) < .23 && !r.allies.length) {
          const fronts = routes(s, r), partner = allyCandidate(s, r, fronts);
          if (partner && !partner.allies.length && fronts.some(x => x.b.owner !== partner.id) &&
              routes(s, partner).some(x => x.b.owner !== r.id)) treaty(s, r, partner, 9);
        }
      }
      plan(s, r);
    }
    s.queue = s.humans.filter(id => {
      const r = court(s, id);
      if (r.dead) return false;
      if (s.turn >= r.nextChoice) return true;
      const threatened = r.lastKind !== 'defense' && active.some(x => x.target === r.home);
      return s.turn >= r.lastChoice + 6 && (r.hungry || threatened);
    });
    nextCouncil(s);
  }

  function create(scenario = 0, humans = [0], seed = 189) {
    const setup = globalThis.HAN.scenarios[scenario];
    if (!Number.isInteger(scenario) || !setup || !Array.isArray(humans) || humans.some(id => !court(setup, id))) throw new RangeError('Unknown campaign or ruler.');
    const {year, cities, rulers} = JSON.parse(JSON.stringify(setup));
    const s = {scenario, year, month:1, turn:0, seed:seed >>> 0, humans:[...new Set(humans)], cities, rulers,
      pending:null, end:null, log:[], queue:[]};
    for (const c of cities) c.training = c.officers.length ? Math.round(sum(c.officers, 'training') / c.officers.length) : 5;
    for (const r of rulers) {
      const seats = held(s, r);
      Object.assign(r, {gold:sum(seats, 'gold'), food:sum(seats, 'food'), morale:65, allies:[], treaties:{},
        policy:'Unification', doctrine:'normal', until:0, expeditions:[], nextMarch:roll(s, 1, 4),
        turns:0, banner:-1, lastChoice:0, nextChoice:roll(s, 4, 9), lastPush:-10, bias:.87 + rand(s) * .28});
      clearOrder(r);
      tally(s, r);
    }
    for (const c of cities) {
      // Taxes and grain are held in the realm treasury after setup.
      delete c.gold;
      delete c.food;
    }
    if (scenario >= 3 && !s.humans.includes(1) && !s.humans.includes(2) && rand(s) < .8)
      riverPact(s);
    s.queue = s.humans.slice();
    nextCouncil(s);
    return s;
  }
  globalThis.Campaign = {create, step, choose};
})();
