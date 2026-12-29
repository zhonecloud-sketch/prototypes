import {earthUnitVector, WIDTH} from './geography.mjs';

const earthRadius = 6371;
const marchSpeed = 450;
const sailingSpeed = 1100;
const supplyGraceMonths = 3;
const supplyLimit = population => Math.floor(population/10);
const enlistment = (population,share) => Math.min(supplyLimit(population),Math.round(population*share));

export class Military {
  constructor(world) {
    this.world = world;
    this.cells = world.cells;
    this.vectors = world.map.kind === 'earth' ? this.cells.map(cell => earthUnitVector(cell.x,cell.y)) : null;
    this.travelTimes = this.cells.map(cell => new Map(cell.links.map(id => [id,this.travelTime(cell,id)])));
    this.owners = new Uint32Array(this.cells.length);
    this.borderCache = new Map();
    this.routeCache = new Map();
    this.supplyCache = new Map();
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
        this.supplyCache.delete(id);
      }
      for (const id of cell.links) this.borderCache.delete(this.cells[id].owner);
    }
  }

  supply(country) {
    const cached = this.supplyCache.get(country.id);
    if (cached) return cached;
    const regions = [], byCell = new Map();
    for (const cell of country.cells) {
      if (byCell.has(cell.id)) continue;
      const region = {cells:[cell],population:0};
      regions.push(region);
      byCell.set(cell.id,region);
      for (const province of region.cells) {
        for (const id of province.links) {
          if (byCell.has(id) || this.cells[id].owner !== country.id) continue;
          byCell.set(id,region);
          region.cells.push(this.cells[id]);
        }
      }
    }
    const supply = {regions,byCell};
    this.supplyCache.set(country.id,supply);
    return supply;
  }

  localArmies(country) {
    const {regions,byCell} = this.supply(country);
    const armies = new Map(regions.map(region => [region,{forces:[],size:0}]));
    for (const force of country.forces) {
      const army = armies.get(byCell.get(force.to ?? force.at));
      if (!army || !force.size) continue;
      army.forces.push(force);
      army.size += force.size;
    }
    return armies;
  }

  capacity(country,share,post) {
    const {regions,byCell} = this.supply(country);
    if (post !== undefined) return enlistment(byCell.get(post)?.population ?? 0,share);
    return regions.reduce((sum,region) => sum+enlistment(region.population,share),0);
  }

  revoltStrength(provinces,stability) {
    const population = provinces.reduce((sum,cell) => sum+cell.population,0);
    return Math.round(population * .10 * Math.max(0,100-stability) / 100);
  }

  cutsSupply(country,origin,provinces) {
    const region = this.supply(country).byCell.get(origin);
    const start = region.cells.find(cell => !provinces.has(cell.id));
    if (!start) return false;
    const reachable = new Set([start.id]), queue = [start];
    for (const cell of queue) {
      for (const id of cell.links) {
        if (reachable.has(id) || provinces.has(id) || this.cells[id].owner !== country.id) continue;
        reachable.add(id);
        queue.push(this.cells[id]);
      }
    }
    return reachable.size < region.cells.length - provinces.size;
  }

  criticalRevoltRegion(country) {
    const revolt = this.world.revolts.get(country.id);
    return revolt?.critical ? this.supply(country).byCell.get(revolt.origin) : undefined;
  }

  mobilize(country,share,rate) {
    const {byCell} = this.supply(country);
    const armies = this.localArmies(country);
    const capitalRegion = byCell.get(country.capitalCell);
    let population = 0, remainingCapacity = 0;
    const capacities = new Map();
    for (const region of armies.keys()) {
      region.population = region.cells.reduce((sum,cell) => sum+cell.population,0);
      population += region.population;
      const capacity = enlistment(region.population,share);
      capacities.set(region,capacity);
      remainingCapacity += capacity;
    }
    const budget = country.troopBudget ?? Infinity;
    let remainingBudget = Math.min(budget,remainingCapacity);
    let spareBudget = budget - remainingBudget;
    const previousShortages = country.supplyShortages;
    const shortages = new Map();
    country.forces = [];
    for (const [region,army] of armies) {
      const regionalCapacity = capacities.get(region);
      const capacity = remainingBudget < remainingCapacity ?
        Math.floor(remainingBudget * (regionalCapacity / remainingCapacity)) : regionalCapacity;
      remainingCapacity -= regionalCapacity;
      remainingBudget -= capacity;
      const base = capitalRegion === region ? this.cells[country.capitalCell] :
        region.cells.reduce((richest,cell) => cell.population > richest.population ? cell : richest);
      const limit = supplyLimit(region.population);
      let target = army.size >= capacity ? capacity : army.size+Math.ceil((capacity-army.size)*rate);
      if (army.size > limit) {
        let since = this.world.elapsed;
        for (const cell of region.cells) {
          since = Math.min(since,previousShortages?.get(cell.id) ?? since);
        }
        const months = this.world.elapsed - since;
        if (months < supplyGraceMonths) {
          const loss = rate && months ? Math.ceil((army.size-limit)/3) : 0;
          target = Math.min(army.size-loss,capacity+spareBudget);
          spareBudget -= Math.max(0,target-capacity);
        }
        if (target > limit) for (const cell of region.cells) shortages.set(cell.id,since);
        if (target < army.size) {
          this.world.log('war',`${country.name} loses ${army.size-target} troops above the supply limit of ${limit} near ${base.name}.`,
            {eventId:'supply-loss',countryId:country.id,provinceId:base.id,lost:army.size-target,limit});
        }
      }
      if (target < army.size) {
        let old = army.size, next = target;
        for (const force of army.forces) {
          const size = Math.round(next*force.size/old);
          old -= force.size;
          next -= size;
          force.size = size;
        }
      } else if (target > army.size) {
        const reserve = army.forces.find(force => !force.enemy && force.at === base.id && force.to === undefined);
        if (reserve) reserve.size += target-army.size;
        else army.forces.push({at:base.id,size:target-army.size,enemy:0});
      }
      for (const force of army.forces) if (force.size) country.forces.push(force);
    }
    country.supplyShortages = shortages.size ? shortages : undefined;
    return population;
  }

  cutRisk(region,post) {
    if (!region.cutRisks) {
      const risks = region.cutRisks = new Map();
      const frame = (cell,index) => ({cell,index,low:index,next:0,size:1,cutOff:0,largest:0});
      const root = region.cells[0];
      const seen = new Map([[root.id,0]]), stack = [frame(root,0)];
      // Identify provinces whose loss would partition this region using one depth-first pass.
      while (stack.length) {
        const node = stack.at(-1), parent = stack.at(-2);
        if (node.next < node.cell.links.length) {
          const id = node.cell.links[node.next++];
          const cell = this.cells[id];
          if (cell.owner !== root.owner || id === parent?.cell.id) continue;
          if (seen.has(id)) node.low = Math.min(node.low,seen.get(id));
          else {
            const index = seen.size;
            seen.set(id,index);
            stack.push(frame(cell,index));
          }
          continue;
        }
        const rest = region.cells.length - 1 - node.cutOff;
        const isolated = region.cells.length - 1 - Math.max(rest,node.largest);
        if (isolated) risks.set(node.cell.id,isolated/region.cells.length);
        stack.pop();
        if (!parent) continue;
        parent.size += node.size;
        parent.low = Math.min(parent.low,node.low);
        if (node.low >= parent.index) {
          parent.cutOff += node.size;
          parent.largest = Math.max(parent.largest,node.size);
        }
      }
    }
    return region.cutRisks.get(post) ?? 0;
  }

  // Only the geography of a split is fixed. Supply regions are discarded
  // on ownership changes. Population and troop positions can change every
  // month, so the exposure calculation below always reads the current ones.
  splitAt(region,post) {
    const cache = region.splits ??= new Map();
    if (cache.has(post)) return cache.get(post);
    const province = this.cells[post];
    const exits = province.links.filter(id => this.cells[id].owner === province.owner);
    const fallback = exits.reduce((best,id) => this.travelTimes[post].get(id) < this.travelTimes[post].get(best) ? id : best);
    const seen = new Set([post]), parts = [];
    for (const exit of exits) {
      if (seen.has(exit)) continue;
      const part = [this.cells[exit]];
      seen.add(exit);
      for (const cell of part) {
        for (const next of cell.links) {
          if (seen.has(next) || this.cells[next].owner !== province.owner) continue;
          seen.add(next);
          part.push(this.cells[next]);
        }
      }
      parts.push(part);
    }
    // Bound retained cells even for a long chain of vulnerable provinces.
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    const split = {fallback,parts};
    cache.set(post,split);
    return split;
  }

  supplyExposure(region,post,army) {
    if (!army.size) return 0;
    const province = this.cells[post];
    const deficit = (troops,population) => Math.max(0,troops-supplyLimit(population));
    if (!this.cutRisk(region,post)) return deficit(army.size,region.population-province.population);
    const {fallback,parts} = this.splitAt(region,post);
    const troops = new Map();
    for (const force of army.forces) {
      const position = force.to ?? force.at;
      const refuge = position === post ? fallback : position;
      troops.set(refuge,(troops.get(refuge) ?? 0)+force.size);
    }
    let exposure = 0;
    for (const part of parts) {
      let population = 0, soldiers = 0;
      for (const cell of part) {
        population += cell.population;
        soldiers += troops.get(cell.id) ?? 0;
      }
      exposure += deficit(soldiers,population);
    }
    return exposure;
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
    const border = {pairs,neighbors};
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
    // An alliance can put hundreds of posts in a single deployment. Keep
    // those routes across declarations until an ownership change invalidates
    // this country's graph. Bound memory even on a world-spanning front.
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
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
    const local = !previous && this.localArmies(attacker);
    const {byCell} = this.supply(attacker);
    const checked = new Set();
    let from, available;
    for (const anchor of anchors) {
      if (checked.has(anchor) || this.cells[anchor]?.owner !== attacker.id) continue;
      const routes = this.routes(attacker,anchor);
      const soldiers = local ? local.get(byCell.get(anchor)).size : Infinity;
      if (pairs.some(edge => routes.has(edge.home) && soldiers >= this.minimum(attacker,defender,edge.home))) {
        from = routes;
        available = soldiers;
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
      if (attackTime === undefined || available < this.minimum(attacker,defender,edge.home)) continue;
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
    const capacity = this.world.armyCapacity(country,post);
    const population = this.supply(country).byCell.get(post).population;
    const local = this.cells[post].population * capacity / Math.max(1,population);
    return Math.max(1,Math.min(Math.ceil(capacity*.26),Math.ceil(local*1.5)),
      Math.min(Math.ceil(rival.army*.24),Math.ceil(capacity*.63)));
  }

  plan(country,wars) {
    const orders = new Map();
    const revolt = this.world.revolts.get(country.id);
    if (!country.army || !wars.length && !revolt) return orders;
    const {byCell} = this.supply(country);
    const local = this.localArmies(country);
    const criticalRegion = this.criticalRevoltRegion(country);
    const exposures = new Map();
    const riskAt = (region,post) => {
      if (!exposures.has(post)) {
        const army = local.get(region);
        const risk = this.supplyExposure(region,post,army) / Math.max(1,army.size);
        exposures.set(post,Math.max(risk,this.cutRisk(region,post)*.15));
      }
      return exposures.get(post);
    };
    for (const war of wars) {
      const enemy = this.world.rival(war,country.id);
      const attacking = war.attacker === country.id;
      const post = attacking ? war.attackerPost : war.defenderPost;
      const region = byCell.get(post);
      if (!region || attacking && region === criticalRegion) continue;
      const rival = this.world.countries.get(enemy);
      const risk = attacking ? 0 : riskAt(region,post);
      const minimum = Math.max(this.minimum(country,rival,post),Math.ceil(local.get(region).size * .6 * risk));
      orders.set(enemy,{post,minimum,risk,defending:!attacking,limit:Math.max(minimum*2,Math.ceil(rival.army*1.5)),size:0});
    }
    const fronts = [...orders.values()];
    const border = fronts.length ? this.borders(country) : null;
    const reliefRoutes = border?.pairs.size > fronts.length ? fronts.map(front => this.routes(country,front.post)) : [];
    const activeOpponents = new Set(wars.map(war => this.world.rival(war,country.id)));
    for (const [enemy,pairs] of border?.pairs ?? []) {
      if (activeOpponents.has(enemy) ||
          (this.world.truces.get(this.world.truceKey(country.id,enemy)) ?? 0) > this.world.elapsed) continue;
      const rival = this.world.countries.get(enemy);
      const capital = this.cells[rival.capitalCell];
      let post, risk, bestCost = Infinity;
      for (const {home,away} of pairs) {
        const exposure = riskAt(byCell.get(home),home);
        const cost = this.distance(capital,this.cells[away])/marchSpeed + this.travelTimes[home].get(away) - 18*exposure;
        if (cost >= bestCost) continue;
        post = home;
        risk = exposure;
        bestCost = cost;
      }
      const eta = Math.min(...reliefRoutes.map(routes => routes.get(post)?.distance ?? Infinity));
      const soldiers = local.get(byCell.get(post)).size;
      const pressure = rival.army / Math.max(1,soldiers + rival.army);
      const demand = soldiers * (.035 + .055*pressure + .055*Math.min(1,eta/6) + .20*risk);
      orders.set(enemy,{post,demand,risk,reliefMonths:eta,size:0});
    }
    const byRegion = new Map();
    for (const order of orders.values()) {
      const region = byCell.get(order.post);
      if (!byRegion.has(region)) byRegion.set(region,{fronts:[],guards:[]});
      byRegion.get(region)[order.minimum ? 'fronts' : 'guards'].push(order);
    }
    for (const [region,deployment] of byRegion) {
      const soldiers = local.get(region).size;
      let relief = 0;
      if (region === criticalRegion) {
        const defense = deployment.fronts.reduce((sum,front) => sum+front.minimum,0);
        const strength = this.world.rebelArmy(country,revolt);
        relief = Math.min(Math.max(0,soldiers-defense),Math.max(strength,Math.floor(soldiers*.45)));
      }
      this.allocate(soldiers-relief,deployment);
    }
    if (revolt) {
      const region = byCell.get(revolt.origin);
      const deployment = byRegion.get(region);
      const committed = deployment ? [...deployment.fronts,...deployment.guards].reduce((sum,order) => sum+order.size,0) : 0;
      const size = local.get(region).size - committed;
      if (size > 0) orders.set(revolt.orderId,{post:revolt.origin,revolt:true,size});
    }
    return orders;
  }

  allocate(army,{fronts,guards}) {
    let demand = guards.reduce((sum,guard) => sum+guard.demand,0);
    const risk = guards.reduce((highest,guard) => Math.max(highest,guard.risk),0);
    const defenses = fronts.filter(front => front.defending).sort((a,b) => b.risk-a.risk);
    const defenseMinimum = Math.min(army,defenses.reduce((sum,front) => sum+front.minimum,0));
    const reserve = Math.min(army-defenseMinimum,
      Math.max(guards.length,Math.min(Math.ceil(army*(.30 + .20*risk)),Math.ceil(demand))));
    let remaining = reserve;
    for (const [index,guard] of guards.entries()) {
      if (!remaining) break;
      const available = Math.max(1,remaining - (guards.length-index-1));
      guard.size = Math.min(available,Math.max(1,Math.round(remaining*guard.demand/demand)));
      remaining -= guard.size;
      demand -= guard.demand;
    }
    let field = army - reserve;
    for (const order of defenses) {
      order.size = Math.min(order.minimum,field);
      field -= order.size;
    }
    let minimum = fronts.reduce((sum,order) => sum+order.minimum,0);
    for (const order of fronts) {
      const extra = Math.min(order.limit-order.size,Math.round(field * order.minimum/minimum));
      order.size += extra;
      field -= extra;
      minimum -= order.minimum;
    }
  }

  // Check the same reserves for a proposed front and a real declaration.
  // plan() builds fresh orders. Only deploy() assigns them to live forces.
  proposal(attacker,defender) {
    const edge = this.front(attacker,defender);
    if (!edge || attacker.army < this.minimum(attacker,defender,edge.attackerPost)) return undefined;
    const current = this.world.activeWars(attacker.id);
    const orders = this.plan(attacker,[...current,{attacker:attacker.id,defender:defender.id,...edge}]);
    const target = orders.get(defender.id);
    if (!target || Array.from(orders.values()).some(order => order.minimum > order.size)) return undefined;
    const routes = this.routes(attacker,edge.attackerPost);
    const budget = new Map();
    let available = 0;
    for (const force of attacker.forces) {
      if (!routes.has(force.to ?? force.at)) continue;
      budget.set(force.enemy,(budget.get(force.enemy) ?? 0) + force.size);
    }
    for (const [enemy,size] of budget) {
      const locked = orders.get(enemy);
      const reserved = locked && routes.has(locked.post) ? locked.minimum ?? locked.size : 0;
      available += enemy === defender.id ? size : Math.max(0,size-reserved);
    }
    if (available >= target.minimum) return {edge,orders,routes,target};
  }

  canDeploy(attacker,defender) {
    return Boolean(this.proposal(attacker,defender));
  }

  // Earliest plausible contact. Keep the soldiers owed to other fronts
  // and garrisons. A crossing starts only after the army can assemble.
  contactMonths(attacker,defender,{edge,orders,routes,target}) {
    const reserves = new Map();
    for (const [enemy,order] of orders) {
      if (enemy !== defender.id && routes.has(order.post)) reserves.set(enemy,order.minimum ?? order.size);
    }
    const arrivals = [];
    for (const force of attacker.forces) {
      const route = routes.get(force.to ?? force.at);
      if (!route) continue;
      const held = Math.min(force.size,reserves.get(force.enemy) ?? 0);
      if (held) reserves.set(force.enemy,reserves.get(force.enemy)-held);
      if (held === force.size) continue;
      const time = route.distance + (force.to === undefined ? 0 : force.remaining);
      arrivals.push({time,size:force.size-held});
    }
    arrivals.sort((a,b) => a.time-b.time);
    let needed = target.minimum;
    for (const {time,size} of arrivals) {
      needed -= size;
      if (needed <= 0) {
        const crossing = this.travelTimes[edge.attackerPost].get(edge.defenderPost);
        return Math.max(1,Math.ceil(time)) + Math.ceil(crossing);
      }
    }
    return Infinity;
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
    // Friendly land and sea links are bidirectional. The supply component
    // answers reachability in constant time, even for a split detachment.
    const {byCell} = this.supply(country);
    const stationed = force => force.to === undefined && force.at === orders.get(force.enemy)?.post;
    assigned.sort((a,b) => Number(stationed(b))-Number(stationed(a)));
    for (const force of assigned) {
      const order = orders.get(force.enemy);
      const reachable = order && order.size && byCell.get(order.post) === byCell.get(force.to ?? force.at);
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
    // Put reinforcements at vulnerable defensive crossings before filling offensive orders.
    const priority = order => order.defending ? 2+(order.risk ?? 0) : order.revolt ? 1.5 : order.minimum ? 0 : 1+order.risk*.49;
    const vacancies = [...orders].filter(([,order]) => order.size).sort((a,b) => priority(b[1])-priority(a[1]));
    for (const [enemy,order] of vacancies) {
      const routes = this.routes(country,order.post);
      const nearby = [];
      for (const force of available) {
        if (force.enemy) continue;
        const route = routes.get(force.to ?? force.at);
        if (route) nearby.push({force,time:route.distance + (force.to === undefined ? 0 : force.remaining)});
      }
      nearby.sort((a,b) => a.time-b.time);
      for (const {force} of nearby) {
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
      const role = order?.revolt ? 'Suppress' : war ? attacking ? 'Attack' : 'Defend' : force.enemy ? 'Garrison' : 'Reserve';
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
      if (order.minimum || order.revolt) continue;
      if (country.forces.some(force => force.enemy === enemy) && !this.ready(country,enemy,order.post).length) return false;
    }
    return true;
  }
}
