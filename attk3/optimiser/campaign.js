// Live ATTK III adapter · zhone
// The decision module only receives the current observations built here.
(function(root) {
  'use strict';
  const P = typeof module !== 'undefined' ? require('./policy.js') : root.HanPolicy;
  const LIU = 1, SUCCESSION = 5490;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  function ask(s, E) {
    const f = s.factions[s.player];
    s.autoBattle = false;
    E.log(s, 'council', f.ruler + ' will issue orders at first contact.', f.id, f.capital);
    s.autoDiplomacy = false;
    E.log(s, 'treaty', f.ruler + ' will receive envoys in person.', f.id, f.capital);
  }

  // Show public contact estimates, with the threshold already revealed at the gate.
  function encounter(s, E, q) {
    const u = s.forces.find(a => a.id === q.force);
    const road = q.rival != null;
    const b = s.cities[u.to], v = road ? s.forces.find(a => a.id === q.rival) : b;
    const a = E.ambushForecast(s);
    return {
      attacking:q.attacking, road, city:b.name, terrain:b.terrain, fort:Math.round(b.fort),
      mine:q.attacking ? u.troops : v.troops, theirs:q.attacking ? v.troops : u.troops,
      attackerOdds:E.battleOdds(s, u, v), needed:road ? null : Math.ceil(u.wallLimit * b.troops / 100),
      sortie:u.sortie, raid:!!u.raid,
      cityDays:E.rationDays(b), relief:s.forces.some(x => x.owner === b.owner &&
        x.kind === 'reinforce' && (x.destination ?? x.to) === b.id),
      ambush:a && {chance:a.chance, decisive:a.decisive, ownLoss:a.ownLoss, failedLoss:a.failedLoss},
      options:q.options.slice()
    };
  }

  function settle(s, E, emit) {
    while (s.pending) {
      const q = s.pending;
      if (q.kind === 'report') {
        check(E.resumeReport(s), 'Could not close the report.');
      } else if (q.kind === 'battle') {
        const view = encounter(s, E, q);
        const {order, reason} = P.battle(view);
        check(q.options.includes(order) && E.resolveBattle(s, order), 'Battle order refused.');
        emit?.(s, 'battle', {order, reason, ...view});
      } else {
        const f = s.factions[LIU], g = s.factions[q.other];
        const offer = {kind:q.kind, terms:q.reason, rival:g.ruler, ceding:q.a === LIU,
          pursuing:f.stances[g.id] === 'war', committed:s.forces.some(a =>
            a.owner === LIU && a.kind === 'attack' && a.enemy === g.id)};
        const {yes, reason} = P.diplomacy(offer);
        check(E.resolveOffer(s, yes), 'The court refused a diplomatic answer.');
        emit?.(s, 'offer', {...offer, answer:yes ? q.accept : q.decline, reason});
      }
    }
  }

  function observe(s, E) {
    const f = s.factions[LIU];
    const courts = s.factions.map(g => ({
      id:g.id, ruler:g.ruler, cities:g.cities, troops:g.troops, allies:g.allies.slice(),
      wars:g.wars.slice(), stance:f.stances[g.id], locked:!!E.peaceLock(s, LIU, g.id),
      borders:[], incoming:[], outgoing:[]
    }));
    for (const u of s.forces) if (u.kind === 'attack') {
      if (u.owner === LIU) courts[u.enemy].outgoing.push(u.troops);
      if (u.enemy === LIU) courts[u.owner].incoming.push({
        troops:u.troops, guard:s.cities[u.to].troops, city:s.cities[u.to].name
      });
    }
    for (const c of s.cities) if (c.owner === LIU) {
      for (const id of c.near) {
        const b = s.cities[id];
        if (b.owner === LIU || b.owner < 0) continue;
        courts[b.owner].borders.push({
          from:c.name, to:b.name, troops:c.troops, guard:b.troops,
          grain:E.rationDays(c), gold:Math.floor(c.gold),
          commander:f.officers.some(o => o.city === c.id && o.force === null)
        });
      }
    }
    const camp = s.cities[f.camp], destination = s.cities[f.objective];
    const front = camp?.owner === LIU && destination && f.wars.includes(destination.owner)
      ? {from:camp.name, to:destination.name, enemy:destination.owner, troops:camp.troops,
        guard:destination.troops, reason:E.readiness(s, camp)?.reason || ''} : null;
    return {
      day:s.day, lastDay:SUCCESSION - 1, required:s.required, courts, front, cities:f.cities, troops:f.troops,
      officers:f.officers.length, levels:{...f.levels}, recovery:Math.max(0, (f.restUntil || 0) - s.day),
      farmers:f.farmers, low:E.leanStores(f),
      policy:f.policy, research:f.research, doctrine:f.doctrine, posture:f.posture,
      diplomacy:f.diplomacy, outmatched:f.outmatched
    };
  }

  class Campaign {
    constructor(E, W, id, emit, delegate = ask) {
      check(Number.isInteger(id) && id >= 0 && id <= 0xffffffff, 'Invalid campaign number.');
      // The standalone test measured Liu Bei against the original opponents.
      const s = E.create(W, 0, LIU, id, {ai:'classic',legacySuccession:true});
      check(s.historical && s.factions[LIU].ruler === 'Liu Bei' && s.required === 66 &&
        s.cities.length === 98 && s.factions[LIU].cities === 1, 'Expected Before Red Cliffs, 208 CE.');
      delegate(s, E);
      this.s = s;
      this.E = E;
      this.emit = emit;
      this.commander = new P.Commander();
      this.advice = null;
    }
    get done() { return !!this.s.result || this.s.day >= SUCCESSION - 1; }
    get won() { return this.s.day < SUCCESSION && this.s.result?.winner === LIU && this.s.factions[LIU].ruler === 'Liu Bei'; }
    step() {
      const {s, E, emit} = this;
      check(!this.done, 'Campaign complete.');
      const until = Math.min(SUCCESSION - 1, s.day + 30);
      while (!s.result && s.day < until) {
        check(s.player === LIU && !s.autoBattle && !s.autoDiplomacy, 'Council settings changed.');
        const view = observe(s, E);
        const advice = this.advice = this.commander.decide(view);
        for (const {patch, reason} of advice.orders) {
          const g = s.factions[patch.rival];
          if (g && (!g.cities || (patch.stance === 'peace' && E.peaceLock(s, LIU, g.id)))) continue;
          check(E.set(s, patch), 'The game rejected a council order on day ' + s.day);
          emit?.(s, 'order', {...patch, reason});
          settle(s, E, emit);
        }
        const d = s.day;
        E.step(s, Math.min(5, 30 - d % 30, d % 30 === 29 ? 1 : 29 - d % 30, until - d));
        settle(s, E, emit);
        check(s.day > d, 'The campaign clock stopped.');
      }
      return s;
    }
  }
  const api = {LIU, SUCCESSION, Campaign, observe};
  if (typeof module !== 'undefined') module.exports = api;
  else root.HanCampaign = api;
})(globalThis);
