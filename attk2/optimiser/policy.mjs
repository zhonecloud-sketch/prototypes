// North Song · zhone. All decisions use the current campaign and the court's orders.
import {liveDecision} from './dynamic.mjs';

export const plans = {
  dynamic: {name:'Dynamic', live:true},
  frontier: {name:'Direct claims', routes:false, fronts:2},
  passes: {name:'Open routes', routes:true, fronts:2},
  reserve: {name:'Hold the lead', routes:true, fronts:2, hold:true},
};

// Multi-source breadth-first search. Keep the largest total area among paths
// of equal length. Score prefixes so that a small bridge to a large province
// can outrank the largest immediately available province.
export function bestClaim(world, country, routes) {
  const current = world.settlementFrontier(country);
  if (!current.length) return;
  const cells = world.cells;
  let layer = new Map(current.map(id => [id,{first:id, area:cells[id].area}]));
  const seen = new Set(current);
  let best, score = -Infinity;
  for (let steps=1; layer.size && steps <= (routes ? 12 : 1); steps++) {
    const next = new Map();
    for (const [id,path] of layer) {
      const candidate = path.area / steps ** .8;
      if (candidate > score) {
        best = {id:path.first, goal:id, steps};
        score = candidate;
      }
      if (!routes || steps === 12) continue;
      for (const neighbor of cells[id].links) {
        const cell = cells[neighbor];
        if (cell.owner || seen.has(neighbor)) continue;
        const area = path.area + cell.area;
        if (area > (next.get(neighbor)?.area ?? 0)) next.set(neighbor,{first:path.first,area});
      }
    }
    for (const id of next.keys()) seen.add(id);
    layer = next;
  }
  return best;
}

export function decide(world,country,plan,history,offered=false) {
  if (plan.live) return liveDecision(world,country,history,offered);
  const wars = world.activeWars(country.id);
  const defense = wars.find(war => war.defender === country.id && world.canOfferPeace(country,war));
  if (defense) return {type:'peace',id:defense.attacker};
  if (!wars.length && world.unclaimed && world.elapsed >= country.settlementAfter) {
    const claim = bestClaim(world,country,plan.routes);
    if (claim) return {type:'claim', ...claim};
  }
  if (wars.length >= plan.fronts) return {type:'wait',reason:'fronts'};
  if (world.elapsed < country.truceUntil) return {type:'wait',reason:'truce'};
  if (plan.hold) {
    const rival = world.ranking.find(c => c !== country);
    if (world.revolts.has(country.id)) return {type:'wait',reason:'revolt'};
    if (!rival || country.landArea > rival.landArea * 2 &&
        (country.landArea > world.map.landArea * .32 || world.borderAlliance?.target === country.id)) {
      return {type:'wait', reason:'lead'};
    }
  }
  const neighbors = [...world.neighbors(country).keys()].map(id => world.countries.get(id));
  neighbors.sort((a,b) => b.landArea/b.cells.length - a.landArea/a.cells.length);
  for (const enemy of neighbors) {
    if (world.canDeclare(country,enemy)) return {type:'war',id:enemy.id};
  }
  return {type:'wait', reason:'supply'};
}

export function issue(world,country,order) {
  switch (order.type) {
    case 'claim': {
      const cell = world.cells[order.id];
      if (!world.canSettle(country,cell)) throw Error('Province unavailable.');
      country.posture = 'expand';
      try {
        if (!world.settle(country,cell)) throw Error('Claim rejected.');
      } finally {
        country.posture = 'defend';
      }
      return;
    }
    case 'tribute': {
      const target=world.countries.get(order.id);
      if (!world.canOfferVassalage(country,target)) throw Error('Tribute request unavailable.');
      order.accepted=world.offerVassalage(country,target);
      return;
    }
    case 'peace':
      if (!world.negotiate(country,order.id)) throw Error('Peace offer unavailable.');
      return;
    case 'war':
      if (!world.declare(country,world.countries.get(order.id))) throw Error('Cannot open this front.');
      return;
    case 'wait': return;
    default: throw Error('Unknown order.');
  }
}

export function turn(world,country,plan,record,history) {
  // Peace can change eligibility for settlement. Reconsider after each
  // diplomatic outcome, with at most one request for tribute per month.
  let order,offered=false;
  do {
    order=decide(world,country,plan,history,offered);
    country.focus=order.focus??'military';
    country.posture='defend';
    issue(world,country,order);
    if (order.type==='tribute') offered=true;
    record?.(order);
  } while (order.type==='peace' || order.type==='tribute');
}
