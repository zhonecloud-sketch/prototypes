// Court decisions use current map information and a short record of prior
// standings. The simulation still validates and executes every order.
const fraction = value => Math.max(0,Math.min(1,value));

// A small crossing can open a much larger territory. Among equally short
// routes to each province, keep the one with the best gain. Replan after
// every claim because another realm can close the route, even this month.
export function settlementRoute(world,country,{depth,urgency,rival,goal=Infinity},front = world.settlementFrontier(country)) {
  const seen = new Set(front);
  let layer = new Map(front.map(id => [id,{first:id,gain:0,land:0}]));
  let best;
  for (let steps=1; layer.size && steps<=depth; steps++) {
    const next = new Map();
    for (const [id,path] of layer) {
      const cell = world.cells[id];
      // A legal claim can win on the spot, before anyone else acts.
      if (steps === 1 && country.landArea+cell.area >= goal) {
        return {id,destination:id,steps,land:cell.area,candidates:front.length,finishes:true};
      }
      let contested = 0, opening = 0;
      for (const link of cell.links) {
        const other = world.cells[link];
        if (other.owner && other.owner !== country.id) {
          contested = Math.max(contested,other.owner === rival?.id ? 1 : .55);
        }
        if (!other.owner && !seen.has(link)) opening = Math.max(opening,other.area);
      }
      const land = path.land + cell.area;
      const gain = path.gain + cell.area * (1 + contested * (steps === 1 ? .36 : .06));
      const bonus = steps < depth ? .35 * opening : 0;
      const score = (gain+bonus) / steps ** (.74 + .18*fraction(urgency));
      if (!best || score > best.score) {
        best = {id:path.first,destination:id,steps,score,land,candidates:front.length};
      }
      if (steps === depth) continue;
      for (const link of cell.links) {
        if (seen.has(link) || world.cells[link].owner || next.get(link)?.gain >= gain) continue;
        next.set(link,{first:path.first,gain,land});
      }
    }
    for (const id of next.keys()) seen.add(id);
    layer = next;
  }
  return best;
}

// The game chooses the crossing, including which disconnected army can reach
// it. Ask for both deployments without issuing orders or sampling a battle.
export function assessFront(world,country,enemy,remaining=Infinity) {
  const attack = world.military.proposal(country,enemy);
  if (!attack) return;
  const eta = world.military.contactMonths(country,enemy,attack);
  if (!Number.isFinite(eta) || eta > remaining) return;
  const war = {attacker:country.id,defender:enemy.id,...attack.edge};
  const defense = world.military.plan(enemy,[...world.activeWars(enemy.id),war]).get(country.id);
  const troops = attack.target.size;
  const odds = world.attackChance(country,troops,enemy,defense?.size ?? 0);
  return {enemy,post:world.cells[war.defenderPost],troops,odds,eta};
}

export const dominanceGoal = world => world.map.landArea*world.options.dominance/100;

// Both the live optimiser and independent courts can look through small
// claims toward a larger opening. There is no time limit on this race.
export function dominanceRoute(world,country,rival,front) {
  return settlementRoute(world,country,{depth:12,urgency:0,rival,goal:dominanceGoal(world)},front);
}

export function canAddFront(country,wars,{readiness,cover}) {
  return !wars.length || (readiness >= .65 && cover >= .75 && !wars.some(war => war.defender === country.id));
}

// A defensive victory cannot add land. Keep a quiet front through a fragile
// succession, but release its troops if a crossing or the capital is at risk.
export function dominancePeace(world,country,eligible) {
  const defending = war => war.defender === country.id;
  const succession = country.leader.deathAt-world.elapsed <= 2 && country.stability <= country.leader.charm+100;
  return eligible.find(war => defending(war) &&
      (war.contactAt !== undefined || war.defenderPost === country.capitalCell)) ??
    eligible.find(war => defending(war) && !succession) ??
    eligible.find(war => {
      if (defending(war)) return false;
      if (world.revolts.get(country.id)?.critical) return true;
      const stalled = !war.battles && war.contactAt === undefined && world.elapsed-war.started >= 24;
      if (stalled) return true;
      if (war.balance > -3) return false;
      // Keep a crossing that can close at least half the remaining gap.
      const gap = dominanceGoal(world)-country.landArea;
      return war.contactAt === undefined || 2*world.cells[war.defenderPost].area < gap;
    });
}

// In a race for land, a small entry province can be worth more than a large
// dead end. Compare the actual post, the next advance and the border it opens.
export function dominanceFront(world,country,ranked,{minOdds=0,finishOnly=false}={}) {
  const goal = dominanceGoal(world);
  const rival = ranked.find(c => c !== country);
  const might = Math.max(1,world.combatPower(country));
  const candidates = [];
  for (const [id,posts] of world.neighbors(country)) {
    const enemy = world.countries.get(id);
    if (finishOnly && country.landArea+enemy.landArea < goal) continue;
    let border = 0;
    for (const id of posts) border = Math.max(border,world.cells[id].area);
    const inReach = country.landArea+border >= goal;
    if ((finishOnly && !inReach) || !world.permitsWar(country,enemy)) continue;
    const area = enemy.landArea/enemy.cells.length;
    const potential = (area+border)/(1+world.combatPower(enemy)/might);
    candidates.push({enemy,area,border,potential,inReach});
  }
  // Screen possible winning crossings first. The actual deployment below
  // determines whether the army would attack that province.
  candidates.sort((a,b) => Number(b.inReach)-Number(a.inReach) || b.potential-a.potential);
  let best, checked = 0;
  for (const {enemy,area,border} of candidates) {
    // Bound the work on a very long border. A failed deployment cannot
    // compete for these six places.
    if (checked >= 6) break;
    const front = assessFront(world,country,enemy);
    if (!front) continue;
    checked++;
    const {post,odds,eta} = front;
    const finishes = country.landArea+post.area >= goal;
    if (!finishes && (finishOnly || odds < minOdds)) continue;
    let follow = 0, opening = 0;
    for (const id of post.links) {
      const cell = world.cells[id];
      if (cell.owner === enemy.id) follow = Math.max(follow,cell.area);
      else if (cell.owner !== country.id) opening = Math.max(opening,cell.area);
    }
    const advance = post.area + odds*(follow+Math.min(2,enemy.cells.length-1)*area+.5*border);
    const gains = Math.min(enemy.landArea,advance) + .4*opening;
    const leverage = enemy === rival && enemy.landArea > .7*goal ? 1.75 : 1;
    const score = finishes ? odds/eta : leverage*gains*odds/(eta+5);
    if (!best || (finishes !== best.finishes ? finishes : score > best.score)) {
      best = {...front,score,finishes};
    }
  }
  if (best) return {...best,candidates:checked};
}

export class RealmStrategy {
  constructor(world) {
    this.world = world;
    this.history = new WeakMap();
    this.reviewAfter = new WeakMap();
  }

  // Store at most six annual observations per surviving realm. Use the
  // strongest *other* realm, even after a change of leader on the map.
  observe(ranked) {
    const month = this.world.elapsed;
    for (const country of ranked) {
      const rival = ranked[0] === country ? ranked[1] : ranked[0];
      const land = country.landArea;
      const rows = this.history.get(country) ?? [];
      if (rows.at(-1)?.month === month) continue;
      rows.push({month,land,margin:land-(rival?.landArea ?? 0)});
      if (rows.length > 6) rows.shift();
      this.history.set(country,rows);
    }
  }

  get remaining() {
    const {options,elapsed} = this.world;
    return options.condition === 'years' ? Math.max(0,12*options.years-elapsed) : Infinity;
  }

  position(country,ranked) {
    const world = this.world;
    const leading = ranked[0] === country;
    const rival = ranked[leading ? 1 : 0];
    const remaining = this.remaining;
    const margin = country.landArea - (rival?.landArea ?? 0);
    const rows = this.history.get(country) ?? [];
    const recent = rows.at(-3) ?? rows[0];
    const loss = (row,change) => Math.max(0,change)/Math.max(1,world.elapsed-row.month);
    const trend = recent ? loss(recent,recent.margin-margin) : 0;
    const erosion = rows.length ? loss(rows[0],rows[0].land-country.landArea) : 0;
    const projected = margin - trend*Math.min(remaining,18);
    const wars = world.activeWars(country.id);
    const revolt = world.revolts.get(country.id);
    const threatened = new Set(revolt?.provinces);
    for (const war of wars) if (war.defender === country.id) threatened.add(war.defenderPost);
    let exposed = 0;
    for (const id of threatened) exposed += world.cells[id].area;
    const unrest = fraction(1-country.stability/100) + .4*fraction(1-country.happiness/50);
    const buffer = exposed + (rival?.landArea ?? 0)*Math.min(1,remaining/120)*(.4+unrest);
    const recover = remaining > 18 && erosion > 0 && erosion*Math.min(60,remaining) > projected-buffer;
    const secure = leading && projected > buffer && !recover;
    // A lead only wins at a deadline. Conquest still needs every province,
    // and a dominance race can be decided well before a nominal end year.
    const goal = world.options.condition === 'dominance' ? dominanceGoal(world) : Infinity;
    const nearGoal = Math.max(country.landArea,rival?.landArea ?? 0) >= .9*goal;
    const urgency = nearGoal ? 1 : fraction(Math.max(!secure ? 24/Math.max(1,remaining) : 0,
      (buffer-projected)/Math.max(1,buffer,country.landArea)));
    return {rival,leading,remaining,margin,projected,secure,recover,urgency,nearGoal,unrest,wars,revolt};
  }

  research(country) {
    const world = this.world;
    const {warmongering,people} = country.leader;
    const fullness = country.population / Math.max(1,world.populationCapacity(country));
    const {cover,readiness} = world.wartimeBudget(country);
    let gap = 0;
    for (const id of world.neighbors(country).keys()) {
      gap = Math.max(gap,world.countries.get(id).tech.military-country.tech.military);
    }
    const wars = world.activeWars(country.id).length;
    const danger = wars || world.revolts.has(country.id) || world.borderAlliance?.target === country.id;
    const military = .58 + warmongering/160 + (danger ? .62 : 0) + fraction(gap/10);
    const economy = .72 + (100-people)/400 + 3*fraction(1.25-cover) + .35*(1-readiness);
    const farming = .38 + people/250 + 1.65*fraction((fullness-.82)/.18);
    if (economy > military && economy >= farming) return 'economy';
    return farming > military ? 'farming' : 'military';
  }

  claim(country,ranked) {
    const front = this.world.settlementFrontier(country);
    if (!front.length) return;
    const {rival,urgency,revolt,unrest,remaining} = this.position(country,ranked);
    const {cover,readiness} = this.world.wartimeBudget(country);
    const expand = country.posture !== 'defend' && !revolt && cover >= .85 &&
      (unrest < .65 || remaining <= 12);
    const interval = expand || country.posture === 'expand' ? 1 : 3;
    const horizon = Math.round(2 + 4*readiness + country.leader.intelligence/40);
    const depth = Math.min(1+Math.floor(remaining/interval),horizon);
    const route = this.world.options.condition === 'dominance'
      ? dominanceRoute(this.world,country,rival,front)
      : settlementRoute(this.world,country,{depth,urgency,rival},front);
    if (route) return {cell:this.world.cells[route.id],expand};
  }

  vassal(liege,ranked) {
    const world = this.world;
    const neighbors = world.neighbors(liege);
    const {cover} = world.wartimeBudget(liege);
    // A cash shortage can justify looking beyond the local frontier.
    const targets = cover < 1.2 ? ranked : Array.from(neighbors.keys(),id => world.countries.get(id));
    let best, value = 0;
    for (const country of targets) {
      if (country.id === world.playerId || !world.canOfferVassalage(liege,country)) continue;
      const revenue = world.projectedIncome(country);
      if (revenue > value) { best = country; value = revenue; }
    }
    return best;
  }

  peace(country,ranked,eligible) {
    const world = this.world;
    if (world.options.condition === 'dominance') return dominancePeace(world,country,eligible);
    const state = this.position(country,ranked);
    const {cover,readiness} = world.wartimeBudget(country);
    const restraint = 1-country.leader.warmongering/100;
    const stretched = state.wars.length > 1;
    const short = cover < .85 && readiness < .85;
    let best, value = 0;
    for (const war of eligible) {
      const defending = war.defender === country.id;
      const post = world.cells[war.defenderPost];
      const losing = (defending ? -war.balance : war.balance) < 0;
      const stalled = !war.battles && war.contactAt === undefined && world.elapsed-war.started >= 24;
      const closing = state.secure && state.remaining <= 12;
      // A quiet defensive front protects stability through succession.
      if (defending && !state.revolt && !stretched && !losing && war.contactAt === undefined &&
          country.leader.deathAt-world.elapsed <= 2 && country.stability-country.leader.charm < 100) continue;
      let priority = (state.revolt ? 2 : 0) + (short ? .8 : 0) + (stretched ? .35 : 0);
      if (losing || stalled || closing) priority += .7;
      if (defending) {
        priority += .2 + fraction(3*post.area/country.landArea);
        if (post.id === country.capitalCell || war.contactAt !== undefined) priority += .3;
      } else {
        if (world.borderAlliance?.target === country.id && stretched) priority += .5;
        if (!priority || (!losing && !stalled && !state.revolt && !short && !closing &&
            (war.balance > 0 || war.contactAt !== undefined || state.urgency > .8))) continue;
      }
      const score = priority*(.5+world.peaceChance(country,war));
      if (score > value) { best = war; value = score; }
    }
    if (best && (state.revolt || world.random() < (.18+.42*restraint)*value)) return best;
  }

  dominanceIntent(country,ranked) {
    const world = this.world;
    if (world.unclaimed && world.settlementFrontier(country).length) return;
    const wars = world.activeWars(country.id);
    const budget = world.wartimeBudget(country);
    if (!canAddFront(country,wars,budget)) return;

    // Even in first place the court still needs the target share. A cautious
    // ruler needs better odds, and everyone takes more risks in a close race.
    const urgent = ranked[0].landArea >= .9*dominanceGoal(world);
    const aggression = country.leader.warmongering/100;
    const minOdds = .63 - .28*aggression - (urgent ? .14 : 0);
    const unrest = country.happiness < 50 && country.happiness+country.leader.people < 100 &&
      country.stability < 150;
    const recovering = unrest || budget.readiness < .55 || budget.cover < .65;
    // A rejected campaign need not trigger six full deployment plans every
    // month. Keep checking winning crossings, even during recovery.
    const waiting = !urgent && world.elapsed < (this.reviewAfter.get(country) ?? 0);
    const front = dominanceFront(world,country,ranked,{minOdds,finishOnly:recovering || waiting});
    if (front) return front.enemy;
    if (!waiting && !recovering) this.reviewAfter.set(country,world.elapsed+Math.round(12-9*aggression));
  }

  intent(country,ranked) {
    const world = this.world;
    if (this.remaining < 2 || country.truceUntil > world.elapsed || !world.neighbors(country).size) return;
    if (world.options.condition === 'dominance') return this.dominanceIntent(country,ranked);
    const aggression = country.leader.warmongering/100;
    const chance = (.0015+.049*aggression**2)*(country.posture === 'expand' ? 1.9 : 1);
    const roll = world.random();
    const late = this.remaining <= 24;
    if (!late && roll >= chance) return;
    const state = this.position(country,ranked);
    // A distant last-place realm should not launch a desperate attack just
    // because a close contest elsewhere is about to end.
    const withinReach = state.margin >= -country.landArea;
    const urgent = (state.nearGoal || (late && !state.secure)) && withinReach;
    if (roll >= (urgent ? .12+chance : chance)) return;
    const {cover,readiness} = world.wartimeBudget(country);
    const alliance = world.borderAlliance?.target === country.id;
    if (state.secure && (state.remaining <= 18 || (alliance && Number.isFinite(state.remaining)))) return;
    if (!urgent && (readiness < .55 || cover < .65 || state.unrest > 1.15) &&
        (Number.isFinite(state.remaining) || world.unclaimed)) return;

    const strength = Math.max(1,world.combatPower(country));
    let load = 0;
    for (const war of state.wars) {
      const enemy = world.countries.get(world.rival(war,country.id));
      load += .26 + world.combatPower(enemy)/strength;
    }
    const budget = readiness*Math.min(1.1,cover)*(.8+.45*aggression+.45*state.urgency)-.3*state.unrest;
    if (load >= budget && (load || !urgent)) return;
    return this.target(country,state);
  }

  target(country,state) {
    const world = this.world;
    const candidates = [];
    const might = Math.max(1,world.combatPower(country));
    for (const [id,posts] of world.neighbors(country)) {
      const enemy = world.countries.get(id);
      if (!world.permitsWar(country,enemy)) continue;
      let border = 0;
      for (const post of posts) border += world.cells[post].area;
      const area = enemy.landArea/enemy.cells.length;
      // Taking a province from the nearest competitor changes both shares.
      const rival = enemy === state.rival && (state.leading || state.nearGoal || state.remaining <= 36);
      const leverage = rival ? 2+state.urgency : 1;
      const resistance = world.combatPower(enemy)/might;
      const potential = leverage*(area+border/posts.size)/(1+resistance);
      candidates.push({enemy,area,leverage,potential});
    }
    candidates.sort((a,b) => b.potential-a.potential);
    let best, value = -Infinity, checked = 0;
    const average = world.map.landArea/world.cells.length;
    const risk = .15 + state.unrest + (100-country.leader.warmongering)/250;
    for (const {enemy,area,leverage} of candidates) {
      const front = assessFront(world,country,enemy,state.remaining);
      if (!front) continue;
      const {eta,odds,post} = front;
      const follow = Math.min(3,enemy.cells.length-1,(state.remaining-eta)/6);
      const gains = post.area + follow*area*odds;
      const oath = enemy.liegeId === country.id || country.liegeId === enemy.id;
      const score = leverage*gains*odds/(eta+5) - average*((1-odds)*risk + (oath ? .15 : 0));
      if (score > value) { best = enemy; value = score; }
      if (++checked >= 4) break;
    }
    // Reject poor prospects when there is time and another way to grow.
    // Keep the last route open in a conquest or a race against the clock.
    if (value > 0 || state.nearGoal || (!state.leading && state.remaining <= 24 && state.margin >= -country.landArea) ||
        (!Number.isFinite(state.remaining) && !world.settlementFrontier(country).length)) return best;
  }
}
