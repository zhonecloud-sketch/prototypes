// Liu Bei's council · zhone
// This module accepts observations only. It has no game engine or game number.
(function (root) {
  'use strict';
  const WEI = 0, LIU = 1, WU = 2;
  // ATTK III checks offers of allegiance at these diplomatic reviews.
  const FIRST_REVIEW = 4500, INTERVAL = 180, HOLD_DAYS = 90;

  function battle(x) {
    const use = (order, reason) => ({order, reason});
    const trap = x.ambush?.decisive ? x.ambush.chance : 0;
    const ambush = () => use('ambush', 'The trap can cover the whole enemy force at ' + trap + '% odds.');
    if (x.road) {
      const odds = x.attacking ? x.attackerOdds : 100 - x.attackerOdds;
      if (odds < 36 && trap > 0 && trap >= odds) return ambush();
      if (x.theirs > 2.3 * x.mine) return use('reserve', 'Expect a rush from the larger column.');
      if (x.terrain === 'plains' && x.fort > 52) return use('rush', 'Disrupt a fortified camp on the plain.');
      return use('siege', 'Pin down enemy reserves on the road.');
    }
    if (!x.attacking) {
      if (x.theirs >= x.needed && !x.raid) {
        if (trap > x.sortie) return ambush();
        return use('rush', 'The enemy can storm the walls. Sortie chance is ' + x.sortie + '%.');
      }
      return use('siege', 'Keep the garrison behind the walls.');
    }
    if (x.mine >= x.needed) return use('rush', 'The army meets the gate threshold of ' + x.needed + ' troops.');
    if (x.mine >= x.needed * .95 && x.attackerOdds > 76) return use('reserve', 'The army is close to the rush threshold.');
    if (!x.relief && x.sortie < 70 && trap < 35 && x.cityDays < 175) {
      return use('siege', 'No relief column is in sight. The garrison has ' + x.cityDays + ' days of grain.');
    }
    if (trap >= 19) return ambush();
    return use('withdraw', 'The walls are too strong and a trap is unlikely to work.');
  }

  function diplomacy(q) {
    const answer = (yes, reason) => ({yes, reason});
    if (q.kind === 'accord') return q.ceding ? answer(false, 'Retain our river crossings.') :
      answer(true, 'Add districts by agreement.');
    if (q.kind === 'alliance') return q.terms.includes('join forces against Cao Cao') ?
      answer(true, 'Secure a refuge on the Yangtze.') : answer(false, 'Avoid new obligations to fight distant wars.');
    if (q.kind === 'pact') return q.committed ? answer(false, 'Keep the army in the field.') :
      answer(true, 'Open the trade routes.');
    if (q.kind === 'truce') return q.pursuing || q.committed || q.rival === 'Liu Zhang' ?
      answer(false, 'Maintain pressure on the active front.') : answer(true, 'Recall the armies and rebuild the garrisons.');
    if (q.kind === 'war' && q.terms.includes('offers to defect')) return answer(true, 'Take the defecting garrison.');
    return answer(false, 'Preserve the army for the current front.');
  }

  function opening(edge) {
    const ratio = edge.troops / (edge.guard + 180);
    const supplied = edge.grain >= 121 && edge.gold > 75;
    return Math.min(5, ratio) + (edge.commander ? 1.8 : 0) + (supplied ? 1 : -1) - edge.guard / 5000;
  }
  function canSubmit(v, g) {
    return g.cities <= 8 && g.cities * 2.6 <= v.cities && g.troops * 2.7 <= v.troops && !g.locked &&
      !g.allies.some(i => i !== LIU && v.courts[i].troops >= v.troops * .55);
  }
  function priority(g) {
    // Contain the largest realm. A smaller western rival can block access to several courts.
    if (g.id === WEI) return g.cities > 26 ? 8 : 6;
    if (g.id === WU) return g.cities >= 9 ? 6 : 2;
    return 14;
  }
  class Commander {
    constructor() {
      this.goal = null;
      this.cooldown = new Map();
    }
    decide(v) {
      const {courts, day} = v;
      const orders = [];
      const set = (patch, reason) => orders.push({patch, reason});
      const stances = courts.map(g => g.stance);
      const stance = (g, next, reason) => {
        if (stances[g.id] === next || (next === 'peace' && g.locked)) return;
        set({rival:g.id, stance:next}, reason);
        stances[g.id] = next;
      };

      // The engine permits separate army recovery only after mobilisation.
      const parallel = day > 4200 && v.cities >= 18 && v.officers >= 12 && v.levels.roads >= 2;
      const defend = v.cities >= v.required;
      const policy = v.low ? 'prosperity' : defend ? 'fortify' : 'mobilize';
      const strategy = {policy, diplomacy:'trade', posture:defend ? 'hold' : 'expand', doctrine:'rush', outmatched:'ambush'};
      if (v.levels.agriculture < 3) strategy.research = 'agriculture';
      const delta = Object.fromEntries(Object.entries(strategy).filter(([k,x]) => v[k] !== x));
      if (Object.keys(delta).length) set(delta, v.low ? 'Restore local supplies.' :
        defend ? 'Secure the mandate.' : 'Raise troops and maintain trade.');

      const border = courts.filter(g => g.cities && g.borders.length);
      const mounted = courts.filter(g => g.outgoing.length);
      const safe = (v.cities >= 5 || v.cities >= 2 && v.levels.agriculture >= 2) &&
        !v.low && v.farmers >= v.troops * 4;
      const delegations = border.filter(g => canSubmit(v, g));
      const nextReview = Math.max(FIRST_REVIEW, (Math.floor(day / INTERVAL) + 1) * INTERVAL);
      const wait = day >= FIRST_REVIEW && nextReview + HOLD_DAYS <= v.lastDay &&
        v.cities + delegations.reduce((total,g) => total + g.cities, 0) >= v.required;
      const canAttack = safe && !defend && !wait && (parallel || v.recovery <= 35);
      const eligible = border.filter(g => g.ruler !== 'Liu Zhang' &&
        (g.cities > 8 || g.troops * 2.7 > v.troops && g.cities >= 4 && v.cities >= 28));
      const score = g => priority(g) + Math.max(...g.borders.map(opening)) +
        (g.wars.length ? .6 : 0) - (this.cooldown.get(g.id) > day ? 12 : 0);
      // Keep a muster together while it is viable. Shift away from a stalled front.
      if (this.goal && (!canAttack || !eligible.some(g => g.id === this.goal.id))) this.goal = null;
      if (this.goal && day - this.goal.start > 99 && !mounted.length) {
        this.cooldown.set(this.goal.id, day + 120);
        this.goal = null;
      }
      if (canAttack) eligible.sort((a,b) => score(b) - score(a));
      if (canAttack && !this.goal && eligible.length) this.goal = {id:eligible[0].id, start:day};
      const chosen = courts[this.goal?.id];

      // A standing war order blocks talks. Seek terms before the review.
      // Check alliances first to avoid starting a joint defensive war.
      const claims = new Set();
      const atWar = g => g.wars.includes(LIU);
      const mutualDefence = (g, i) => i !== LIU && atWar(courts[i]) && !atWar(g);
      if (!defend && day + 1 === nextReview) {
        for (const g of delegations.sort((a,b) => b.cities - a.cities)) {
          if (g.allies.some(i => claims.has(i) || mutualDefence(g, i))) continue;
          claims.add(g.id);
          if (!atWar(g)) stance(g, 'war', 'Press a smaller neighbour for terms.');
          stance(g, 'peace', 'Seek the allegiance of ' + g.cities + ' districts at the review.');
        }
      }

      const fronts = new Set(mounted.map(g => g.id));
      if (canAttack) {
        for (const g of (parallel ? eligible : chosen ? [chosen] : [])) {
          if (g.incoming.length && (day % 30 === 29 || !atWar(g))) continue;
          if (g.allies.some(i => i !== LIU && (fronts.has(i) || claims.has(i) || mutualDefence(g,i)))) continue;
          fronts.add(g.id);
        }
      }
      for (const g of courts) {
        // Let the council negotiate the Yi invitation and surrender on their own terms.
        if (g.ruler === 'Liu Zhang' || g.id === LIU || !g.cities || claims.has(g.id)) continue;
        if (fronts.has(g.id)) {
          const edge = g.borders.reduce((best, e) => !best || opening(e) > opening(best) ? e : best, null);
          stance(g, 'war', edge ? 'Best opening from ' + edge.from + ' towards ' + edge.to +
            '. Local troops ' + edge.troops + ' against ' + edge.guard + '.' : 'Support the army in the field.');
        } else if (atWar(g) || g.stance === 'war' || g.id !== WU) {
          stance(g, 'peace', g.incoming.length ? 'Seek a truce before the incoming attack.' :
            atWar(g) ? 'Limit exposure while the army regroups.' : 'Seek safe passage and trade.');
        }
      }
      const opponent = [...fronts].find(id => !claims.has(id));
      const objective = defend ? 'Defend the mandate' : claims.size || wait ? 'Seek allegiance' :
        !safe ? 'Build the realm' : opponent != null ?
          (courts[opponent].outgoing.length ? 'Advance against ' : 'Muster against ') + courts[opponent].ruler :
          v.recovery > 0 ? 'Regroup' : 'Protect the frontier';
      return {orders, objective, parallel, nextReview, candidates:delegations.map(g => g.ruler)};
    }
  }
  const api = {Commander, battle, diplomacy};
  if (typeof module !== 'undefined') module.exports = api;
  else root.HanPolicy = api;
})(globalThis);
