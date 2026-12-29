// ATTK2 · zhone. Planning reads the current position and prior standings.
// No campaign seed, random draws or future turns enter the decision.
import {assessFront,canAddFront,dominanceFront,dominanceGoal,dominancePeace,settlementRoute} from '../assets/strategy.mjs';

const limit = (x,min=0,max=1) => Math.min(max,Math.max(min,x));
const percent = x => x>0 && x<.0001 ? 'less than 0.01%' : (100*x).toFixed(x<.01 ? 2 : 1)+'%';
const size = n => Math.round(n).toLocaleString('en-US');
const power = (w,c,n) => w.combatPower(c,n);

function position(w,p,history) {
  const dominance = w.options.condition==='dominance';
  const remaining = dominance ? Infinity : 12*w.options.years-w.elapsed;
  const ranking = w.ranking, rival = ranking.find(c=>c!==p);
  const total = w.map.landArea, gap = p.landArea-(rival?.landArea??0);
  const leading = ranking[0]===p;
  const past = history.at(-3) ?? history[0];
  const trend = past && w.elapsed>past.month
    ? (gap-(past.share-past.rivalShare)*total/100)/(w.elapsed-past.month) : 0;
  // Limit extrapolation. One recent capture is a poor forecast for a century.
  const projected = gap + Math.min(0,trend)*Math.min(remaining,18);
  const wars = w.activeWars(p.id), borders = w.neighbors(p);
  const coalition = w.borderAlliance?.target===p.id ? w.borderAlliance.members.size : 0;
  const revolt = w.revolts.get(p.id);
  const exposed = new Set(wars.filter(r=>r.defender===p.id).map(r=>r.defenderPost));
  for (const id of revolt?.provinces??[]) exposed.add(id);
  let riskArea = 0;
  for (const id of exposed) riskArea+=w.cells[id].area;
  const pressure = limit((100-p.stability)/100) + limit((50-p.happiness)/50)*.4;
  const safety = riskArea + (rival?.landArea??0)*Math.min(1,remaining/120)*(.4+pressure);
  // A shrinking lead can conceal a string of lost provinces. Recover land
  // early if recent losses would use up the buffer within five years.
  const rolling = history.at(-6) ?? history[0];
  const erosion = rolling && w.elapsed>rolling.month
    ? Math.max(0,rolling.share*total/100-p.landArea)/(w.elapsed-rolling.month) : 0;
  const recover = remaining>18 && erosion*Math.min(remaining,60)>projected-safety && erosion>0;
  const safe = !dominance && leading && projected>safety && !recover;
  const urgency = limit((safety-projected)/Math.max(p.landArea,safety,1)) +
    (leading?0:limit(36/remaining));
  const {readiness,cover}=w.wartimeBudget(p);
  const depth = Math.min(remaining,Math.round(6+10*readiness/(1+urgency)));
  return {dominance,remaining,ranking,rival,gap,projected,leading,total,safe,recover,urgency,wars,borders,
    coalition,revolt,pressure,cover,readiness,depth,average:total/w.cells.length};
}

function research(w,p,s) {
  const fullness = p.population/Math.max(w.populationCapacity(p),1);
  let field;
  if (s.dominance) {
    // In a territorial race the court compares military technology with all
    // neighbours, including the ones it must cross to reach the leader.
    field=w.strategy.research(p);
  } else {
    const rivalTech = s.rival?.tech.military??0;
    const catchUp = limit((rivalTech-p.tech.military)/10,-.5,1);
    // The economic return matters when normal revenue cannot sustain mobilisation.
    const scores = {
      military:1+.38*s.wars.length+catchUp+.35*s.urgency+(s.coalition ? .4 : 0),
      economy:limit((1.25-s.cover)*3,0,4)+.35*(1-s.readiness),
      farming:limit((fullness-.89)*17,0,2.2)*(s.wars.length ? .65 : 1),
    };
    field=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])[0];
  }
  const reasons={
    military:'Military improves combat power across '+s.borders.size+(s.borders.size===1?' border.':' borders.'),
    economy:'Projected funds cover '+percent(s.cover)+' of 18 months at full wartime strength.',
    farming:'Population has reached '+percent(fullness)+' of farm capacity.',
  };
  return {focus:field,focusReason:reasons[field]};
}

function expansion(w,p,s) {
  if (s.wars.length || !w.unclaimed || w.elapsed<p.settlementAfter) return;
  const best=settlementRoute(w,p,s.dominance ? {depth:12,urgency:0,rival:s.rival,goal:dominanceGoal(w)} : s);
  if (best) {
    best.type='claim';
    const cell=w.cells[best.id];
    best.why='Gain '+percent(cell.area/s.total)+' of world land now. '+(best.finishes
      ? 'This claim reaches the land target immediately.' : best.steps===1
      ? 'This is the best immediate opening on the current border.'
      : 'The route to '+w.cells[best.destination].name+' takes '+best.steps+' claims if it stays open.');
  }
  return best;
}

function diplomacy(w,p,s) {
  if (s.dominance) {
    const war=dominancePeace(w,p,s.wars.filter(r=>w.canOfferPeace(p,r)));
    if (!war) return;
    const why=war.defender===p.id ? 'Protect '+w.cells[war.defenderPost].name+' and free its defenders.'
      : s.revolt?.critical ? 'Bring troops back to the threatened supply line.' : 'Leave an unproductive attack.';
    return {type:'peace',id:w.rival(war,p.id),why:why+' Estimated acceptance is '+percent(w.peaceChance(p,war))+'.'};
  }
  let best;
  for (const war of s.wars) {
    if (!w.canOfferPeace(p,war)) continue;
    const defense=war.defender===p.id;
    const enemy=w.countries.get(w.rival(war,p.id));
    const post=w.cells[war.defenderPost];
    const chance=w.peaceChance(p,war);
    let reason, importance;
    if (defense) {
      // Defending during succession protects stability. Preserve a quiet front
      // briefly when the court would otherwise lose its stability reserve.
      if (p.leader.deathAt-w.elapsed<=2 && p.stability-p.leader.charm<100 &&
          war.contactAt===undefined && s.wars.length===1 && s.remaining>3 && !s.revolt) continue;
      reason='Protect '+post.name+' and release its defenders';
      importance=3+post.area/s.average+(war.contactAt!==undefined?4:0);
    } else {
      const committed=p.forces.reduce((n,f)=>n+(f.enemy===enemy.id?f.size:0),0);
      const losing=war.balance<=-2 && committed<enemy.army;
      const stalled=war.battles===0 && w.elapsed-war.started>24 && war.contactAt===undefined;
      if (s.revolt?.critical) reason='Redirect troops to the threatened supply line';
      else if (s.safe && s.coalition && s.wars.length>1) reason='Stop drawing the border alliance into the war';
      else if (s.safe && s.remaining<=12) reason='Protect the lead in the final year';
      else if (s.cover<.75 && s.readiness<.8) reason='Cut wartime costs while the army recovers';
      else if ((losing || stalled) && (s.leading || s.borders.size>1)) reason=losing?'Leave a losing front':'Release troops from a stalled advance';
      else continue;
      importance=s.revolt?.critical || s.coalition ? 8 : 2;
    }
    const score=importance*(.5+chance);
    if (!best || score>best.score) best={type:'peace',id:enemy.id,score,why:reason+'. The court estimates '+percent(chance)+' acceptance.'};
  }
  return best;
}

function offensive(w,p,s) {
  const candidates=[];
  for (const [id,posts] of s.borders) {
    const c=w.countries.get(id);
    if (!w.permitsWar(p,c)) continue;
    const area=c.landArea/c.cells.length;
    let border=0;
    for (const i of posts) border+=w.cells[i].area;
    const leverage=c===s.rival?2+s.urgency:1;
    const value=leverage*(.5*area+.5*border/posts.size);
    const resistance=power(w,c,c.army)/Math.max(1,power(w,p,p.army));
    candidates.push({c,leverage,area,potential:value/(1+resistance)});
  }
  candidates.sort((a,b)=>b.potential-a.potential);
  let best,checked=0;
  for (const {c,leverage,area} of candidates) {
    const front=assessFront(w,p,c,s.remaining);
    if (!front) continue;
    const {eta,odds,post:next,troops}=front;
    const gains=next.area+Math.min(3,c.cells.length-1,(s.remaining-eta)/6)*area*odds;
    const score=leverage*gains*odds/(eta+5)-s.average*(1-odds)*(.15+s.pressure);
    if (!best || score>best.score) {
      best={type:'war',id:c.id,score,odds,eta,
        expectedSwing:gains*odds*(c===s.rival?2:1),
        why:(c===s.rival?'Taking this rival’s land changes both sides of the margin. ':'')+
          'At '+next.name+', '+size(troops)+' assigned troops give about '+percent(odds)+
          ' battle odds. Estimated contact in '+eta+' months.'};
    }
    if (++checked>=5) break;
  }
  if (best) best.candidates=checked;
  return best;
}

function tribute(w,p,s) {
  if (s.wars.length || s.cover>=1.2 || s.remaining<12) return;
  let best;
  for (const c of s.ranking) {
    if (s.borders.has(c.id) || !w.canOfferVassalage(p,c)) continue;
    const receipts=w.projectedIncome(c)*.2;
    if (!best || best.score<receipts) best={type:'tribute',id:c.id,score:receipts,
      why:'Wartime funding is tight. An agreement would add about '+size(receipts)+' per month.'};
  }
  return best;
}

export function liveDecision(w,p,history=[],offered=false) {
  const s=position(w,p,history);
  const {focus,focusReason}=research(w,p,s);
  const finish=(goal,order)=>({...order,focus,focusReason,goal,remaining:s.dominance?undefined:s.remaining,
    lead:100*s.gap/s.total,projected:100*s.projected/s.total,
    readiness:s.readiness,cover:s.cover,coalition:s.coalition});
  const wait=(goal,why)=>finish(goal,{type:'wait',reason:'hold',why});
  const peace=diplomacy(w,p,s);
  if (peace) return finish('Reduce war pressure',peace);
  const claim=expansion(w,p,s);
  if (claim) {
    // Compare expected changes to the margin when a safe route may fall short.
    // An open war would block further claims until the fronts close.
    if (s.projected<0 && s.remaining<=18 && s.remaining>=2 && !s.revolt?.critical &&
        w.elapsed>=p.truceUntil) {
      const byDeadline=claim.land*s.remaining/claim.steps;
      if (byDeadline < -s.projected) {
        const push=offensive(w,p,s);
        if (push && push.expectedSwing>byDeadline) {
          push.why='The claim route is unlikely to close the gap in time. '+push.why;
          return finish('Close the land gap',push);
        }
      }
    }
    return finish(claim.finishes?'Reach land dominance':'Secure unclaimed land',claim);
  }
  if (!offered && !s.dominance) {
    const offer=tribute(w,p,s);
    if (offer) return finish('Fund the army',offer);
  }
  if (s.remaining<2) return wait('Defend the borders','No new attack can arrive before the deadline.');
  if (s.revolt && (s.revolt.critical || !s.dominance && s.leading)) return wait('Contain the revolt',
    'Keep troops near '+w.cells[s.revolt.origin].name+' to defend the supply line.');
  if (s.safe && (s.remaining<=18 || s.coalition || s.pressure>.7 || s.readiness<.72)) {
    return wait('Protect the lead',s.coalition ? 'A new attack could bring in '+s.coalition+' allies. The projected lead covers current threats.'
      : 'The projected lead covers exposed territory. Avoid extra losses with '+size(s.remaining)+' months left.');
  }
  if (w.elapsed<p.truceUntil) return wait('Regroup','The truce bars new attacks for '+(p.truceUntil-w.elapsed)+' more months.');
  if (s.dominance) {
    // Spend spare capacity on parallel advances, without leaving a defended
    // province short. Re-evaluate after each peace reply, even in first place.
    if (!canAddFront(p,s.wars,s) || s.wars.length>=1+Math.floor(3*s.readiness)) {
      return wait('Reinforce existing fronts','Keep troops available for current wars while the army recovers.');
    }
    const front=dominanceFront(w,p,s.ranking);
    if (!front) return wait('Regroup','No eligible front has enough troops to cross the border.');
    const {enemy,post,troops,odds,eta,candidates,finishes}=front;
    const gain=percent(post.area/s.total);
    const why='Taking '+post.name+' would add '+gain+' of world land. '+size(troops)+
      ' troops can reach battle in about '+eta+' months with estimated odds of '+percent(odds)+'.';
    return finish(finishes?'Reach land dominance':'Open a route to more land',
      {type:'war',id:enemy.id,odds,eta,candidates,why});
  }
  const strength=power(w,p,p.army);
  const load=s.wars.reduce((n,war)=>{
    const enemy=w.countries.get(w.rival(war,p.id));
    return n+.26+power(w,enemy,enemy.army)/Math.max(1,strength);
  },0);
  const budget=s.readiness*limit(s.cover,.35,1.1)*(.86+limit(s.urgency)*.55)-s.pressure*.3;
  if (load>=budget || (s.safe && s.wars.some(war=>war.defender===p.id))) {
    const reason='The army is at '+percent(s.readiness)+' of capacity. ';
    return s.wars.length
      ? wait('Reinforce existing fronts',reason+'Reserve forces for current wars.')
      : wait('Regroup',reason+'Recover strength before opening a front.');
  }
  const war=offensive(w,p,s);
  if (!war) return wait('Regroup','No eligible front can assemble enough troops before the deadline.');
  if (s.leading && war.score<=0) return wait('Defend the borders','The expected land gain does not cover the risk of losses.');
  if (s.leading && s.recover) {
    war.why='Recent territory losses threaten the lead. '+war.why;
    return finish('Recover territory',war);
  }
  return finish(s.leading?'Extend the lead':'Overtake the leader',war);
}
