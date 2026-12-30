// One controller for the native map, the search and the replay checks.
import {decide,plans,turn} from './policy.mjs';

export const opening = {map:'earth',settlement:'historical',year:1000,condition:'years'};
export const defaultSeed = 'first-age';
export const realmName = 'North Song';
const landRace = {opening:{...opening,condition:'dominance',dominance:20},searchYears:100};
// Campaign IDs separate saved runs. Both Song campaigns start from the
// same historical court, under different victory conditions.
export const campaigns = {
  song: {court:'song',name:realmName,opening},
  byzantium: {court:'byzantium',name:'Byzantine Empire',...landRace},
  'song-dominance': {court:'song',name:'Song Dynasty',...landRace},
};
export const share = (world,country) => country ? 100 * country.landArea / world.map.landArea : 0;

export function founder(world,realm) {
  if (!Object.hasOwn(campaigns,realm)) throw Error('Unknown campaign.');
  const campaign = campaigns[realm];
  if (Object.entries(campaign.opening).some(([key,value]) => world.options[key] !== value) || world.elapsed !== 0) {
    throw Error('Use the historical Earth campaign in January 1000 CE with the selected victory condition.');
  }
  const court = world.ranking.find(c => c.key === campaign.court);
  if (!court) throw Error('The historical founding realm is missing for '+campaign.name+'.');
  return court;
}

export const songFounder = world => founder(world,'song');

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
      lead:'The court has a large lead and can avoid new wars while it holds it.',
      truce:'The court must wait before it can declare another war.',
      revolt:'Keep troops available to defend the supply lines.',
      fronts:'Wait for a front to close before starting another war.',
    }[order.reason];
  }
}

// A stable plan order breaks exact ties across fresh and previously saved runs.
export function compare(a,b) {
  const order = Object.keys(plans);
  const win = Number(b.status === 'won') - Number(a.status === 'won');
  if (win) return win;
  if (a.dominance && b.dominance) {
    if (a.status === 'won' && a.month !== b.month) return a.month-b.month;
    const live = Number(b.status === 'ongoing') - Number(a.status === 'ongoing');
    if (live) return live;
  }
  return (b.share-b.rivalShare) - (a.share-a.rivalShare) || b.share-a.share ||
    order.indexOf(a.plan)-order.indexOf(b.plan);
}

export class Campaign {
  constructor(world,plan='dynamic',realm='song') {
    this.world = world;
    this.realm = realm;
    this.player = founder(world,realm);
    this.plan = plan;
    this.month = 0;
    this.orders = [];
    this.counts = {claim:0,war:0,peace:0,accepted:0};
    this.reviews = [];
    if (plans[plan]?.live) this.counts.tribute=0;
    this.samples = [];
    if (!Object.hasOwn(plans,plan)) throw Error('Unknown campaign plan.');
    if (!world.started || world.allegiance?.id !== this.player.id || world.playerId !== this.player.id ||
        this.player.name !== campaigns[realm].name) {
      throw Error(realm==='song' ? 'Start as the Song Dynasty and name the realm North Song.' :
        'Start as the '+campaigns[realm].name+' with Land dominance selected.');
    }
    this.sample();
  }

  get done() { return Boolean(this.world.winner || !this.player.alive); }

  get next() {
    if (!this.done) return decide(this.world,this.player,plans[this.plan],this.samples);
  }

  standing() {
    const {world:w,player:p} = this;
    const ranking = w.ranking;
    const rival = ranking.find(c => c !== p);
    return {month:w.elapsed, rank:ranking.indexOf(p)+1, provinces:p.cells.length,
      share:share(w,p), rival:rival?.name, rivalShare:share(w,rival)};
  }

  sample() {
    const row = this.standing();
    // Keep earlier checkpoints under their own title after a court shift.
    if (this.player.name !== campaigns[this.realm].name) row.courtName = this.player.name;
    if (this.samples.at(-1)?.month === row.month) this.samples.pop();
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
    // A claim can win immediately, before another month or any rival's turn.
    if (!w.winner && (!w.tick() || w.elapsed !== this.month+1)) throw Error('The game did not advance one month.');
    this.month = w.elapsed;
    consumeEvents();
    if (this.month % 12 === 0 || this.done) this.sample();
  }

  standings() {
    // Retain at most 101 checkpoints for the review slider.
    const period = Math.max(1,Math.ceil(this.month/1200))*12;
    return this.samples.filter(s => s.month%period===0 || s.month===this.month);
  }

  result(includeOngoing=false) {
    if (!this.done && !includeOngoing) return null;
    const {world:w,player:p} = this;
    return {
      seed:w.options.seed,plan:this.plan,realm:this.realm,
      ...(w.options.condition==='dominance' ? {dominance:w.options.dominance} : {years:w.options.years}),
      status:!this.done ? 'ongoing' : !p.alive ? 'eliminated' : w.winner.id === p.id ? 'won' : 'lost',
      winner:w.winner ?? null, playerId:p.id, ...this.standing(), counts:this.counts,
    };
  }
}
