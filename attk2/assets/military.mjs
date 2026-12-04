import {earthUnitVector, WIDTH} from './geography.mjs';

const earthRadius = 6371;
const marchSpeed = 450;
const sailingSpeed = 1100;

export class Military {
  constructor(world) {
    this.world = world;
    this.cells = world.cells;
    this.vectors = world.map.kind === 'earth' ? this.cells.map(cell => earthUnitVector(cell.x,cell.y)) : null;
    this.travelTimes = this.cells.map(cell => new Map(cell.links.map(id => [id,this.travelTime(cell,id)])));
    this.owners = new Uint32Array(this.cells.length);
    this.borderCache = new Map();
    this.routeCache = new Map();
    this.issuedOrders = new WeakMap();
  }

  distance(a,b) {
    if (!this.vectors) return Math.hypot(a.x-b.x,a.y-b.y) * (2*Math.PI*earthRadius/WIDTH);
    const u = this.vectors[a.id], v = this.vectors[b.id];
    return 2*earthRadius*Math.asin(Math.min(1,Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2])/2));
  }

  travelTime(cell,id) {
    const sea = cell.sea.includes(id);
    return Math.max(.05,this.distance(cell,this.cells[id])/(sea ? sailingSpeed : marchSpeed) + (sea ? .25 : 0));
  }

  invalidate() {
    for (const cell of this.cells) {
      const owner = this.owners[cell.id];
      if (owner === cell.owner) continue;
      this.owners[cell.id] = cell.owner;
      for (const id of [owner,cell.owner]) {
        this.routeCache.delete(id);
        this.borderCache.delete(id);
      }
      for (const id of cell.links) this.borderCache.delete(this.cells[id].owner);
    }
  }

  borders(country) {
    if (this.borderCache.has(country.id)) return this.borderCache.get(country.id);
    const pairs = new Map(), neighbors = new Map();
    for (const cell of country.cells) {
      for (const id of cell.links) {
        const rival = this.cells[id].owner;
        if (!rival || rival === country.id) continue;
        if (!pairs.has(rival)) {
          pairs.set(rival,[]);
          neighbors.set(rival,new Set());
        }
        pairs.get(rival).push({home:cell.id,away:id});
        neighbors.get(rival).add(id);
      }
    }
    const border = {pairs,neighbors,guards:new Map()};
    this.borderCache.set(country.id,border);
    return border;
  }

  routes(country,post) {
    let cache = this.routeCache.get(country.id);
    if (!cache) this.routeCache.set(country.id,cache = new Map());
    const cached = cache.get(post);
    if (cached) return cached;
    const routes = new Map([[post,{distance:0}]]);
    // Relax links from the destination so each entry supplies the next step toward the post.
    const queue = [post], pending = new Set(queue);
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i], route = routes.get(at);
      pending.delete(at);
      for (const [next,months] of this.travelTimes[at]) {
        if (this.cells[next].owner !== country.id) continue;
        const distance = route.distance + months;
        if (distance >= (routes.get(next)?.distance ?? Infinity)) continue;
        routes.set(next,{distance,next:at});
        if (!pending.has(next)) {
          pending.add(next);
          queue.push(next);
        }
      }
    }
    if (cache.size >= 12) cache.delete(cache.keys().next().value);
    cache.set(post,routes);
    return routes;
  }

  front(attacker,defender,previous) {
    const pairs = this.borders(attacker).pairs.get(defender.id);
    if (!pairs?.length) return undefined;
    const positions = (country,rival) => country.forces.slice().sort((a,b) => {
      const assignedElsewhere = force => Number(Boolean(force.enemy && force.enemy !== rival.id));
      return assignedElsewhere(a)-assignedElsewhere(b) || b.size-a.size;
    }).map(force => force.to ?? force.at);
    const anchors = new Set([previous?.attackerPost,...positions(attacker,defender),attacker.capitalCell]);
    const checked = new Set();
    let from;
    for (const anchor of anchors) {
      if (checked.has(anchor) || this.cells[anchor]?.owner !== attacker.id) continue;
      const routes = this.routes(attacker,anchor);
      if (pairs.some(edge => routes.has(edge.home))) {
        from = routes;
        break;
      }
      for (const id of routes.keys()) checked.add(id);
    }
    if (!from) return undefined;
    const destination = previous?.defenderPost ?? positions(defender,attacker)[0] ?? defender.capitalCell;
    const to = this.cells[destination].owner === defender.id ? this.routes(defender,destination) : null;
    let best, score = Infinity;
    for (const edge of pairs) {
      const attackTime = from.get(edge.home)?.distance;
      if (attackTime === undefined) continue;
      const defenseTime = to?.get(edge.away)?.distance ?? this.distance(this.cells[destination],this.cells[edge.away])/marchSpeed + (to ? 36 : 0);
      const cost = attackTime + defenseTime*.35 + this.travelTimes[edge.home].get(edge.away)*.55;
      if (cost < score) {
        best = edge;
        score = cost;
      }
    }
    return {attackerPost:best.home,defenderPost:best.away};
  }

  minimum(country,rival,post) {
    const capacity = this.world.armyCapacity(country);
    const local = this.cells[post].population * capacity / country.population;
    return Math.max(1,Math.min(Math.ceil(capacity*.26),Math.ceil(local*1.5)),
      Math.min(Math.ceil(rival.army*.24),Math.ceil(capacity*.63)));
  }

  plan(country,wars) {
    const orders = new Map();
    const army = country.army;
    if (!wars.length || !army) return orders;
    for (const war of wars) {
      const enemy = this.world.rival(war,country.id);
      const post = war.attacker === country.id ? war.attackerPost : war.defenderPost;
      if (this.cells[post].owner !== country.id) continue;
      const rival = this.world.countries.get(enemy);
      const minimum = this.minimum(country,rival,post);
      orders.set(enemy,{post,minimum,limit:Math.max(minimum*2,Math.ceil(rival.army*1.5)),size:0});
    }
    const fronts = [...orders.values()];
    if (!fronts.length) return orders;
    const guards = [];
    const border = this.borders(country);
    const reliefRoutes = border.pairs.size > fronts.length ? fronts.map(front => this.routes(country,front.post)) : [];
    for (const [enemy,pairs] of border.pairs) {
      if (orders.has(enemy)) continue;
      const rival = this.world.countries.get(enemy);
      // Guard the crossing the neighbor can reach most easily. Use the owned
      // route back from that post to estimate how long relief would take.
      let guardPost = border.guards.get(enemy);
      if (guardPost?.capital !== rival.capitalCell) {
        const capital = this.cells[rival.capitalCell];
        const crossingCost = edge => this.distance(capital,this.cells[edge.away])/marchSpeed + this.travelTimes[edge.home].get(edge.away);
        const post = pairs.reduce((best,edge) => crossingCost(edge) < crossingCost(best) ? edge : best).home;
        guardPost = {capital:rival.capitalCell,post};
        border.guards.set(enemy,guardPost);
      }
      const {post} = guardPost;
      const eta = Math.min(...reliefRoutes.map(routes => routes.get(post)?.distance ?? Infinity));
      const pressure = rival.army / (army + rival.army);
      const demand = army * (.035 + .055*pressure + .055*Math.min(1,eta/6));
      const guard = {post,demand,reliefMonths:eta,size:0};
      guards.push(guard);
      orders.set(enemy,guard);
    }
    const guardDemand = guards.reduce((sum,guard) => sum+guard.demand,0);
    const reserve = Math.min(army,Math.max(guards.length,Math.min(Math.ceil(army*.30),Math.ceil(guardDemand))));
    let remaining = reserve;
    let demand = guardDemand;
    for (const [index,guard] of guards.entries()) {
      if (!remaining) break;
      const available = Math.max(1,remaining - (guards.length-index-1));
      guard.size = Math.min(available,Math.max(1,Math.round(remaining*guard.demand/demand)));
      remaining -= guard.size;
      demand -= guard.demand;
    }
    let field = army - reserve;
    let minimum = fronts.reduce((sum,order) => sum+order.minimum,0);
    for (const order of fronts) {
      order.size = Math.min(order.limit,Math.round(field * order.minimum/minimum));
      field -= order.size;
      minimum -= order.minimum;
    }
    return orders;
  }

  canDeploy(attacker,defender) {
    const edge = this.front(attacker,defender);
    if (!edge || attacker.army < this.minimum(attacker,defender,edge.attackerPost)) return false;
    const current = this.world.activeWars(attacker.id);
    const orders = this.plan(attacker,[...current,{attacker:attacker.id,defender:defender.id,...edge}]);
    if (Array.from(orders.values()).some(order => order.minimum > order.size)) return false;
    const routes = this.routes(attacker,edge.attackerPost);
    const budget = new Map();
    let available = 0;
    for (const force of attacker.forces) {
      if (!routes.has(force.to ?? force.at)) continue;
      budget.set(force.enemy,(budget.get(force.enemy) ?? 0) + force.size);
    }
    for (const [enemy,size] of budget) {
      const locked = orders.get(enemy);
      available += enemy === defender.id ? size : Math.max(0,size-(locked?.minimum ?? locked?.size ?? 0));
    }
    return available >= orders.get(defender.id).minimum;
  }

  resize(country,total) {
    const before = country.army;
    if (total > before) {
      const at = country.capitalCell;
      const reserve = country.forces.find(force => !force.enemy && force.at === at && force.to === undefined);
      if (reserve) reserve.size += total-before;
      else country.forces.push({at,size:total-before,enemy:0});
    } else if (total < before) {
      let old = before, next = total;
      for (const force of country.forces) {
        const size = Math.round(next*force.size/old);
        old -= force.size;
        next -= size;
        force.size = size;
      }
      country.forces = country.forces.filter(force => force.size);
    }
  }

  retreat(country) {
    for (const force of country.forces) {
      if (force.to !== undefined && this.cells[force.to].owner === country.id) continue;
      if (force.to !== undefined && this.cells[force.at].owner === country.id) {
        // Turn back along the portion of the leg already traveled.
        const traveled = this.travelTimes[force.at].get(force.to) - force.remaining;
        if (traveled > 0) {
          [force.at,force.to] = [force.to,force.at];
          force.remaining = traveled;
          continue;
        }
      }
      force.to = undefined;
      if (this.cells[force.at].owner === country.id) continue;
      force.crossing = undefined;
      let months = Infinity;
      for (const [id,time] of this.travelTimes[force.at]) {
        if (this.cells[id].owner !== country.id || time >= months) continue;
        force.to = id;
        months = time;
      }
      if (force.to === undefined) force.size = 0;
      else force.remaining = months;
    }
    country.forces = country.forces.filter(force => force.size);
  }

  deploy(country) {
    const orders = this.plan(country,this.world.activeWars(country.id));
    this.issuedOrders.set(country,orders);
    const available = country.forces.filter(force => !force.enemy);
    // Keep troops already assigned to each front before drawing from the reserve.
    const assigned = country.forces.filter(force => force.enemy);
    const stationed = force => force.to === undefined && force.at === orders.get(force.enemy)?.post;
    assigned.sort((a,b) => Number(stationed(b))-Number(stationed(a)));
    for (const force of assigned) {
      const order = orders.get(force.enemy);
      const reachable = order && (stationed(force) || this.routes(country,order.post).has(force.to ?? force.at));
      const kept = reachable ? Math.min(force.size,order.size) : 0;
      if (kept) order.size -= kept;
      if (kept === force.size) continue;
      if (!kept) {
        force.enemy = 0;
        force.crossing = undefined;
        available.push(force);
      } else {
        const freed = {...force,enemy:0,crossing:undefined,size:force.size-kept};
        force.size = kept;
        available.push(freed);
        country.forces.push(freed);
      }
    }
    // Fill border garrisons before assigning the rest to the field armies.
    const vacancies = [...orders].filter(([,order]) => order.size).sort((a,b) => Number(Boolean(a[1].minimum))-Number(Boolean(b[1].minimum)));
    for (const [enemy,order] of vacancies) {
      const routes = this.routes(country,order.post);
      const time = force => (routes.get(force.to ?? force.at)?.distance ?? Infinity) + (force.to === undefined ? 0 : force.remaining);
      const nearby = available.filter(force => !force.enemy && Number.isFinite(time(force))).sort((a,b) => time(a)-time(b));
      for (const force of nearby) {
        if (!order.size) break;
        const size = Math.min(force.size,order.size);
        if (size === force.size) force.enemy = enemy;
        else {
          force.size -= size;
          country.forces.push({...force,enemy,size});
        }
        order.size -= size;
      }
    }
    return orders;
  }

  deployment(country) {
    const wars = new Map(this.world.activeWars(country.id).map(war => [this.world.rival(war,country.id),war]));
    const orders = this.issuedOrders.get(country);
    return country.forces.map(force => {
      const war = wars.get(force.enemy), order = orders?.get(force.enemy);
      const attacking = war?.attacker === country.id;
      const role = war ? attacking ? 'Attack' : 'Defend' : force.enemy ? 'Garrison' : 'Reserve';
      const post = war ? (attacking ? war.attackerPost : war.defenderPost) : order?.post;
      const objective = attacking ? war.defenderPost : post;
      const crossing = attacking && force.crossing !== undefined && force.crossing === war.contactAt;
      return {
        role, at:force.at, to:crossing ? objective : force.to,
        months:crossing ? Math.max(0,force.crossing-this.world.elapsed) : force.remaining,
        size:force.size, enemy:force.enemy, post, objective, reliefMonths:order?.reliefMonths,
      };
    });
  }

  march(country,orders) {
    const positions = new Map();
    for (const force of country.forces) {
      const order = orders.get(force.enemy);
      let time = 1;
      while (time > 0) {
        if (force.to === undefined) {
          if (!order || force.at === order.post) break;
          force.to = this.routes(country,order.post).get(force.at)?.next;
          if (force.to === undefined) break;
          force.remaining = this.travelTimes[force.at].get(force.to);
        }
        const traveled = Math.min(time,force.remaining);
        time -= traveled;
        force.remaining -= traveled;
        if (force.remaining > 0) break;
        force.at = force.to;
        force.to = undefined;
      }
      const key = `${force.enemy}:${force.at}:${force.to ?? ''}:${force.to === undefined ? '' : force.remaining.toFixed(8)}:${force.crossing ?? ''}`;
      const existing = positions.get(key);
      if (existing) existing.size += force.size;
      else positions.set(key,force);
    }
    country.forces = [...positions.values()];
  }

  ready(country,enemy,post) {
    return country.forces.filter(force => force.at === post && force.to === undefined && force.enemy === enemy);
  }

  guardsReady(country,orders) {
    for (const [enemy,order] of orders) {
      if (order.minimum) continue;
      if (country.forces.some(force => force.enemy === enemy) && !this.ready(country,enemy,order.post).length) return false;
    }
    return true;
  }
}
