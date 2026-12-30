// A fixed horizon makes "won by this date" defined even in games still running.
export const realms = {byzantium:'Byzantine Empire',song:'Song Dynasty'};
export const sides = ['before','after'];
export const percent = p => (100*p).toFixed(1)+'%';
export const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const date = m => months[m%12]+' '+(1000+Math.floor(m/12));

export function interval(wins,n) {
  // Two-sided 95% Wilson score interval for a binomial proportion.
  const z=1.959963984540054, p=wins/n, weight=1+z*z/n;
  const midpoint=(p+z*z/(2*n))/weight;
  const radius=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/weight;
  return [wins===0 ? 0 : midpoint-radius, wins===n ? 1 : midpoint+radius];
}

export function outcome(row,limit) {
  return row.month<=limit ? row.outcome : 'ongoing';
}

// Preserve the first observation when a race later finishes. The follow-up
// is a continuation of one start and must never increase the sample size.
export function atDate(pair,side,limit) {
  return limit>pair[side].month && pair.followup?.[side] ? pair.followup[side] : pair[side];
}

function pairedRates(pairs,verdict) {
  const n=pairs.length;
  const result={n,gained:0,lost:0,retained:0};
  for (const side of sides) {
    let wins=0, undecided=0;
    for (const pair of pairs) {
      const status=verdict(pair[side]);
      if(status==='won') wins++;
      if(status==='ongoing') undecided++;
    }
    result[side]={wins,undecided,rate:wins/n,interval:interval(wins,n)};
  }
  for (const pair of pairs) {
    const oldWin=verdict(pair.before)==='won';
    const newWin=verdict(pair.after)==='won';
    if (oldWin && newWin) result.retained++;
    if (oldWin && !newWin) result.lost++;
    if (!oldWin && newWin) result.gained++;
  }
  result.delta=(result.gained-result.lost)/n;
  return result;
}

export function summarize(pairs,realm,limit) {
  const observations=pairs.map(pair=>({
    before:atDate(pair,'before',limit),after:atDate(pair,'after',limit),
  }));
  return pairedRates(observations,row=>{
    const status=outcome(row,limit);
    if(status===realm) return 'won';
    const fell=row[realm].eliminated;
    if(status==='ongoing' && (fell===null || fell>limit)) return 'ongoing';
    return 'lost';
  });
}

// The optimiser's published search window is 100 years.
export function controlledRates(pairs,realm) {
  return pairedRates(pairs.map(pair=>pair[realm]),row=>row.status);
}

// These are the outcomes observed while either founding court could win.
// Another country's later victory cannot change the result for the two courts.
export function standings(pairs,limit) {
  const founders=new Map();
  const rebels={name:'All breakaway courts',before:0,after:0};
  const fallen={name:'Both study courts fell first',before:0,after:0};
  const open={name:'Still open',before:0,after:0};
  for(const pair of pairs)for(const side of sides) {
    const row=atDate(pair,side,limit);
    const status=outcome(row,limit);
    if(status==='ongoing')open[side]++;
    else if(status==='both-eliminated')fallen[side]++;
    else {
      const w=row.winner;
      if(w.founder===null)rebels[side]++;
      else {
        if(!founders.has(w.id)) founders.set(w.id,{name:w.founder,before:0,after:0});
        founders.get(w.id)[side]++;
      }
    }
  }
  const ranked=[...founders.values()].sort((a,b)=>
    b.after-a.after || b.before-a.before || a.name.localeCompare(b.name,'en'));
  return {ranked,rebels,fallen,open};
}
