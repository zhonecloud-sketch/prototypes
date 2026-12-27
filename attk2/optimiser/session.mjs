// One controller for the native map, the search and the replay checks.
import {decide,plans,turn} from './policy.mjs';

export const opening = {map:'earth',settlement:'historical',year:1000,condition:'years'};
export const defaultSeed = 'first-age';
export const realmName = 'North Song';
export const share = (world,country) => country ? 100 * country.landArea / world.map.landArea : 0;

export function songFounder(world) {
  if (Object.entries(opening).some(([key,value]) => world.options[key] !== value) || world.elapsed !== 0) {
    throw Error('Use the historical Earth campaign in January 1000 CE with a time limit.');
  }
  const song = world.ranking.find(c => c.key === 'song');
  if (!song) throw Error('The historical Song founding realm is missing.');
  return song;
}

export function describe(world,order) {
  const name = world.countries.get(order.id)?.name;
  if (order.type === 'tribute') return 'Request tribute from '+name;
  if (order.type === 'peace') return 'Offer peace to ' + name;
  if (order.type === 'war') return 'Declare war on ' + name;
  if (order.type === 'claim') return 'Claim ' + world.cells[order.id].name;
  if (order.goal) return order.goal;
  return {
    supply:'Wait for a viable front', lead:'Protect the land lead', truce:'Observe the truce',
    revolt:'Contain the revolt', fronts:'Hold the current fronts',
  }[order.reason];
}

export function explain(world,order) {
  if (order.why) return order.why;
  switch (order.type) {
    case 'claim':
      if (order.steps === 1) return 'This province adds the most land in one claim.';
      return 'This opens a route to ' + world.cells[order.goal].name + ' in ' + order.steps + ' claims. Recheck the borders next month.';
    case 'peace': return 'A defensive victory holds land. Peace frees troops and can reopen settlement.';
    case 'war': return 'Among legal targets, this neighbour has the most land per province.';
    default: return {
      supply:'No neighbour meets the deployment and diplomacy rules this month.',
      lead:'North Song has a large lead. Avoid new wars while the court holds it.',
      truce:'The court must wait before it can declare another war.',
      revolt:'Keep troops available to defend the supply lines.',
      fronts:'Wait for a front to close before starting another war.',
    }[order.reason];
  }
}

// A stable plan order breaks exact ties across fresh and previously saved runs.
export function compare(a,b) {
  const order = Object.keys(plans);
  return Number(b.status === 'won') - Number(a.status === 'won') ||
    (b.share-b.rivalShare) - (a.share-a.rivalShare) || b.share-a.share ||
    order.indexOf(a.plan)-order.indexOf(b.plan);
}

export class Campaign {
  constructor(world,plan='dynamic') {
    this.world = world;
    this.player = songFounder(world);
    this.plan = plan;
    this.month = 0;
    this.orders = [];
    this.counts = {claim:0,war:0,peace:0,accepted:0};
    this.reviews = [];
    if (plans[plan]?.live) this.counts.tribute=0;
    this.samples = [];
    if (!Object.hasOwn(plans,plan)) throw Error('Unknown North Song plan.');
    if (!world.started || world.allegiance?.id !== this.player.id || world.playerId !== this.player.id ||
        this.player.name !== realmName) throw Error('Start as the Song Dynasty and name the realm North Song.');
    this.sample();
  }

  get done() { return Boolean(this.world.winner || !this.player.alive); }

  get next() {
    if (!this.done) return decide(this.world,this.player,plans[this.plan],this.samples);
  }

  sample() {
    const {world:w,player:p} = this;
    const ranking = w.ranking;
    const rival = ranking.find(c => c !== p);
    const row = {month:w.elapsed, rank:ranking.indexOf(p)+1, provinces:p.cells.length,
      share:share(w,p), rival:rival?.name, rivalShare:share(w,rival)};
    this.samples.push(row);
    return row;
  }

  step(consumeEvents) {
    if (this.done) throw Error('This campaign has ended.');
    const {world:w,player:p} = this;
    if (w.elapsed !== this.month || w.playerId !== p.id || w.spawns.length || !w.started) {
      throw Error('The campaign changed outside the optimiser. Reload the campaign.');
    }
    turn(w,p,plans[this.plan],order => {
      if (order.focus) {
        const previous=this.reviews.at(-1);
        if (previous?.goal!==order.goal || previous.focus!==order.focus) {
          this.reviews.push({month:this.month,remaining:order.remaining,goal:order.goal,focus:order.focus,why:order.why,
            focusReason:order.focusReason,lead:order.lead,projected:order.projected,
            readiness:order.readiness,cover:order.cover,coalition:order.coalition});
        }
      }
      if (order.type === 'wait') return;
      this.counts[order.type]++;
      const row = {month:this.month,type:order.type,action:describe(w,order)};
      if (order.focus) {
        const {goal,why,focus,candidates,odds,eta,steps}=order;
        Object.assign(row,{goal,why,focus,candidates,odds,eta,steps});
      }
      if (order.type === 'tribute') row.accepted=order.accepted;
      if (order.type === 'claim') row.province = w.cells[order.id].key;
      if (order.type === 'peace') {
        row.accepted = !w.activeWars(p.id).some(war => w.rival(war,p.id) === order.id);
        if (row.accepted) this.counts.accepted++;
      }
      this.orders.push(row);
    },this.samples);
    if (!w.tick() || w.elapsed !== this.month+1) throw Error('The game did not advance one month.');
    this.month = w.elapsed;
    consumeEvents();
    if (this.month % 12 === 0 || this.done) this.sample();
  }

  standings() {
    // Retain at most 101 checkpoints for the review slider.
    const period = Math.ceil(this.world.options.years/100)*12;
    return this.samples.filter(s => s.month%period===0 || s.month===this.month);
  }

  result() {
    if (!this.done) return null;
    const {world:w,player:p} = this;
    return {
      seed:w.options.seed,years:w.options.years,plan:this.plan,
      status:!p.alive ? 'eliminated' : w.winner.id === p.id ? 'won' : 'lost',
      winner:w.winner ?? null, playerId:p.id, ...this.samples.at(-1), counts:this.counts,
    };
  }
}
