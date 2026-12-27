// ATTK III · strategic council · zhone
// Only observations and a court's own small, serializable memory cross this boundary.
(function (root) {
  'use strict';

  // Risk favours contested attacks. Cooperation favours allies and trade.
  // Patience sets the number of days to keep an unproductive muster.
  const profiles = new Map();
  for (const [name,style,risk,cooperation,patience] of [
    ['Cao Cao','Expansionist',90,37,116],
    ['Liu Bei','Coalition builder',59,87,96],
    ['Sun Quan','River defender',50,74,142],
    ['Zhang Lu','Pass keeper',31,79,154],
    ['Ma Teng','Cavalry leader',82,51,82],
    ['Liu Zhang','Provincial steward',24,68,178],
    ['Liu Biao','Mediator',35,81,162],
    ['Liu Cong','Cautious heir',18,92,92],
    ['Gongsun Kang','Frontier governor',56,45,111],
    ['Shi Xie','Merchant governor',27,95,148],
    ['Khu Liên','Coastal raider',81,29,64],
    ['Zhang Meng','Bold challenger',73,33,88],
    ['Zhang Gong','Caravan protector',41,76,136],
    ['Shanshan king','Oasis diplomat',46,82,126],
    ['Khotan king','Mountain trader',39,89,118],
    ['Sutlej chief','Highland warden',53,60,104],
    ['Orkhon chief','Steppe raider',88,25,57],
    ['Geodeung','Strait keeper',44,71,132],
    ['Naehae','Coastal guardian',55,67,105],
    ['Tsushima chief','Island raider',84,36,58],
    ['Iki chief','Sea raider',77,43,69],
    ['Himiko','Island diplomat',36,96,156],
    ['Sun Ce','Rapid conqueror',95,46,78],
    ['Gongsun Du','Independent governor',65,35,124],
    ['Yuan Shao','Grand marshal',74,62,151],
    ['Yuan Shang','Contested heir',64,55,94],
    ['Tadun','Mobile raider',87,53,71],
    ['Ma Chao','Cavalry attacker',94,32,75],
    ['Zhang Jin','Border commander',63,57,102],
    ['Cao Pi','Consolidator',62,64,141],
    ['Gongsun Gong','Defensive governor',25,77,139],
    ['Gongsun Yuan','Independent challenger',78,38,87],
    ['Cao Rui','Patient strategist',58,59,165],
    ['Liu Shan','Defensive diplomat',30,84,160],
    ['Cao Fang','Regency council',38,66,144],
    ['Sun Liang','River steward',34,73,153]
  ]) profiles.set(name, Object.freeze({style,risk,cooperation,patience}));

  function profile(name) {
    if (profiles.has(name)) return profiles.get(name);
    // Officers who establish a new house keep an individual, stable style.
    let n=0;
    for (const ch of name) n=(n*31+ch.codePointAt(0))>>>0;
    const risk=38+n%48, cooperation=33+(n>>>7)%56;
    return {style:risk>=65?'Field commander':cooperation>=64?'Provincial diplomat':'Independent governor',
      risk,cooperation,patience:82+(n>>>14)%75};
  }
  function memory(ruler, day, previous) {
    return {ruler, posts:previous?.posts||{}, since:day, target:-1, intent:'Assess the borders', reason:'Review local stores and troop strength.',
      history:previous?.history || {}, last:previous?.last || null, changes:previous?.changes || 0};
  }
  function record(m, day, other, kind, city) {
    const h=m.history[other] ||= {successes:0, failures:0, setbacks:0, losses:0};
    if (city>=0 && (kind==='capture' || kind==='loss' || kind==='retreat')) {
      const recent=m.posts??={};
      const previous=recent[city];
      const exchanges=previous && day-previous.day<360?Math.min(5,previous.exchanges+1):1;
      recent[city]={kind,day,exchanges};
    }
    if (kind==='capture') {
      h.successes++; h.setbacks=0; h.avoidUntil=0;
    } else if (kind==='retreat') {
      h.failures++; h.setbacks++;
      h.avoidUntil=day+Math.min(360,profile(m.ruler).patience+60*h.setbacks);
    } else if (kind==='loss') {
      h.losses++; h.lostDay=day;
    } else if (kind==='attack') h.attackedDay=day;
    else if (kind==='truce') h.truceDay=day;
    else if (kind==='betrayal') h.betrayalDay=day;
    m.last={day,other,kind,city};
  }
  const recent=(day,then,span)=>then!=null && day-then < span;

  function routeScore(edge, p) {
    const ratio=(edge.men+700)/(edge.guard+700);
    const ready=edge.food>=121 && edge.gold>=60 && edge.loyalty>=31;
    return Math.min(5,ratio)*1.55+(ready?1.6:-2)+(edge.commander?1.3:0)
      +Math.min(3,edge.support)*.7+(edge.capital?1.3:0)-(edge.fort/100)*(1.8-p.risk/100)
      -(edge.cooling?2:0)-(edge.relief?1.6:0);
  }

  // An ally offers a front, never its private orders or information about
  // future battles. Each ruler can independently decline the invitation.
  function join(v) {
    const p=profile(v.ruler);
    if (v.short || v.truce || v.partnerWar || v.unsafe || v.alliedEnemy || v.betrayed) return false;
    if (!v.atWar && v.otherWars && !v.spare) return false;
    const danger=v.enemyCities/v.required;
    if (danger<.44 || v.enemyCities<=v.cities || v.cities>=v.required-5) return false;
    const urgency=danger>=.88 || v.streak>0;
    if (v.cities<3 && !v.atWar && !urgency) return false;
    const balance=(v.troops+v.partnerTroops)/Math.max(1,v.enemyTroops);
    return urgency || (v.allies || v.partnerAtWar || v.atWar || p.cooperation>55) &&
      p.cooperation+.30*p.risk+balance*35+danger*40>=85;
  }

  // Assign different districts to allied armies. Both routes must start at
  // a friendly base. A partner cannot promise a second country's supplies.
  function divide(left,right) {
    let best=null;
    for (const a of left) for (const b of right) {
      if (a.to===b.to) continue;
      const score=a.value+b.value+Math.min(a.value,b.value)*.5-
        Math.min(4,Math.abs((a.travel||0)-(b.travel||0))/9);
      if (!best || score>best.score) best={score,left:a.to,right:b.to,a,b};
    }
    return best;
  }

  // Choose distinct bases and objectives. Keep a ready second column on
  // another border when it can move without stripping the first one.
  function fronts(routes,capacity) {
    const chosen=[];
    while (chosen.length<capacity) {
      let best,high=-Infinity;
      for (const r of routes) {
        if (chosen.some(x=>x.from===r.from || x.to===r.to)) continue;
        if (chosen.length && !r.viable) continue;
        const separate=chosen.length && !chosen.some(x=>x.enemy===r.enemy);
        const score=r.score+(separate?5:0);
        if (score>high) {high=score;best=r;}
      }
      if (!best) break;
      chosen.push(best);
    }
    return chosen;
  }

  function evaluate(v,g,p,m) {
    const h=m.history[g.id] || {};
    const threatened=g.incoming || recent(v.day,h.lostDay,180);
    const rivalMandate=g.cities>=v.required-3;
    if (g.partner && !g.war) return -Infinity;
    const flank=(v.closing || v.deadlock) && !g.streak;
    const alternative=flank && g.cities*2<v.cities && g.troops*1.8<v.troops;
    if (!g.edges.length || g.protected || g.allied && !g.war && !alternative && !rivalMandate && !v.finalRival && !g.decisive && (v.day<2550 || v.hasAlternative || g.common && !v.closing)) return -Infinity;
    if (!g.war && (g.truce || g.passage && !alternative && v.hasAlternative && !rivalMandate && !g.joint && !g.decisive && !v.finalRival)) return -Infinity;
    const opportunity=g.edges.reduce((best,e)=>Math.max(best,routeScore(e,p)),-Infinity);
    const pressure=Math.min(4,g.troops/Math.max(1,v.troops));
    const weak=g.cities<=8 && g.cities*2.6<=v.cities && g.troops*2.7<=v.troops && !g.patron;
    const revenge=recent(v.day,h.attackedDay,360) || recent(v.day,h.betrayalDay,720);
    const raid=g.raid && !g.passage;
    // A minor court can attack an exposed neighbour even with a single base.
    if (!g.war && !raid && !rivalMandate && !g.joint && !g.decisive && !v.finalRival && pressure>1.45+p.risk/85 && opportunity<8) return -Infinity;
    // Break a live mandate first. Near our own threshold, prefer quick,
    // defensible gains to a costly war against another large realm.
    // When a front goes nowhere, secure a flank before taking on a
    // second large field army. A court eligible for terms comes first.
    const closing=flank?(g.terms?32:weak?23:alternative?16:Math.max(0,9-pressure*8)):0;
    return closing+(g.streak>0?60:0)+(g.joint?40:0)+(v.finalRival || g.decisive?14:0)+opportunity + (g.war?3:0) + (g.busy?1.8:0) - Math.min(1,g.relation/32) +
      (rivalMandate?15:g.dominant?5:g.sharedThreat?-5:0) + (threatened?3:0) + (revenge?1.5:0) + (raid?6:0)
      + (weak && v.canNegotiate?6:0) - (g.passage || g.allied ? .6+p.cooperation/100:0)
      - pressure*(2.7-p.risk/50) - (g.patron?2.5:0)
      - (h.avoidUntil>v.day && !threatened && !rivalMandate?10:0)
      + (m.target===g.id && v.day-m.since<p.patience?3:0);
  }

  function review(v,m) {
    const p=profile(v.ruler);
    // Track net territorial progress. Retaking the same post does not
    // reset the timer. Rebase the goal after a major territorial loss.
    if (m.best==null || v.cities>m.best || v.cities<m.best*.68) {
      m.best=v.cities; m.progress=v.day;
    }
    v.deadlock=v.cities>=12 && v.day-m.progress>360;
    const shortage=v.lean || v.farmers<4*v.troops;
    const mandate=v.cities>=v.required;
    const danger=v.rivals.some(g=>g.capitalThreat || g.incoming>g.guard*2 && g.guard>0);
    const exhausted=v.recovery>35 && !v.parallel;
    const pursuing=v.rivals.some(g=>g.id===m.target && g.war);
    const stalled=m.target>=0 && v.day-m.since>=(pursuing?p.patience:p.patience+240) &&
      !v.rivals.some(g=>g.id===m.target && g.outgoing);
    if (stalled) {
      const h=m.history[m.target] ||= {successes:0,failures:0,setbacks:0,losses:0};
      h.avoidUntil=v.day+Math.round(p.patience*.75);
      m.target=-1;
    }

    let best=null, score=-Infinity;
    for (const g of v.rivals) {
      const value=evaluate(v,g,p,m);
      if (value>score) {best=g;score=value;}
    }
    const urgent=best?.streak>0 || best?.cities>=v.required-2;
    const hold=mandate || shortage || danger && !urgent && (v.parallel?
      v.rivals.some(g=>g.capitalThreat && g.incoming>g.guard*1.2):p.risk<72);
    const reserve=v.parallel && !hold && !danger && v.rivals.filter(g=>g.war && g.edges.length).length<2;
    let second=-1;
    if (reserve && best && !urgent) {
      let high=3;
      for (const g of v.rivals) {
        if (g===best || g.allied || g.passage || g.sharedThreat || g.patron || g.truce || g.protected) continue;
        if (!g.war && (!best.war || g.troops>v.troops*.65 || !g.exposed)) continue;
        const score=evaluate(v,g,p,m);
        if (score>high) {high=score;second=g.id;}
      }
    }
    if (hold || score<.5-p.risk/20) best=null;
    const target=best?.id??-1;
    const stances=[];
    for (const g of v.rivals) {
      const h=m.history[g.id];
      const pressure=g.cities>=v.required-3 || g.joint || (v.finalRival || g.decisive || g.id===target && v.closing) && !hold;
      const weak=g.troops*2.7<=v.troops && g.cities<=8 && v.cities>=g.cities*2.6;
      const seekTerms=g.war && !g.locked && (g.terms || v.reviewSoon && weak && !g.patron);
      const losing=g.incoming>g.guard*1.7 && !g.outgoing;
      const deter=g.war && !pressure && (hold || losing || exhausted && !weak ||
        (g.id!==target && g.id!==second && (!v.parallel || h?.avoidUntil>v.day)) || !g.edges.length);
      const trade=!g.war && g.id!==target && g.id!==second && !pressure && !g.protected && !g.raid &&
        !g.allied && !g.passage && (g.common && g.relation>0 && p.cooperation>50 || g.sharedThreat && p.cooperation>=40);
      let stance='auto';
      if (!g.locked && !g.outgoing && (seekTerms || deter || trade)) stance='peace';
      // A standing war order also blocks negotiations. Only use it on an
      // existing front while mustering or supporting a committed expedition.
      if (g.war && !seekTerms && !hold && (g.outgoing || (g.id===target || g.id===second) && !deter) && !g.protected)
        stance='war';
      if (g.protected && !g.war) stance='auto';
      if (g.keepWar) stance='auto';
      if (stance!==g.stance && !(stance==='peace' && g.locked)) stances.push([g.id,stance]);
    }

    const intent=mandate?'Defend the mandate':shortage?'Restore supplies':hold?'Protect the capital':
      urgent?'Break the rival mandate':best?.joint?'Coordinate with the allied army':
      best?.terms?'Negotiate a submission':best?.decisive?'Break the deadlock':v.closing && best?'Secure the remaining districts':second>=0?'Open two fronts':
      best?.outgoing?'Support the advance':exhausted?'Rebuild the army':
      best?.war?'Muster for battle':best?'Contest the frontier':'Secure the borders';
    if (m.target!==target || m.intent!==intent) {
      if (m.target!==target) m.since=v.day;
      m.changes++;
    }
    m.target=target;
    m.intent=intent;
    m.reason=mandate?'Hold the required districts through the mandate period.':
      shortage?'Restore grain, gold and the farm workforce before marching.':
      hold?'An enemy column threatens a key garrison.':
      urgent?'Interrupt the rival’s hold before the mandate becomes permanent.':
      best?.joint?'Attack separate districts while the other court draws away reinforcements.':
      best?.terms?'Keep the road open for envoys instead of sending another army.':
      best?.decisive?'Contest the main rival’s supply routes before it can rebuild.':
      v.closing && best?'Concentrate on reachable districts and keep a reserve to hold the mandate.':
      second>=0?'Use separate bases and supplies to divide the opposing armies.':
      best?(best.cities>=v.required-3?'Stop a rival mandate.':best.dominant?'Contain the largest neighbouring court.':best.busy?'Exploit a rival’s other war.':
        best.incoming?'Meet the threat on the border.':best.raid?'Strike an exposed trading route.':
        best.war?'Concentrate troops on a reachable front.':'Seek a favourable approach to a neighbour.'):
      'Avoid an unsupported attack while the court builds strength.';
    const policy=shortage?'prosperity':mandate || danger && p.risk<60?'fortify':
      v.troops<v.farmers*(.17+p.risk*.0007) || best?.war?'mobilize':
      p.cooperation>70?'prosperity':'balanced';
    const research=v.levels.agriculture<(shortage || p.risk<80?3:2)?'agriculture':
      v.levels.roads<2?'roads':v.levels.arms<3?'arms':v.levels.agriculture<3?'agriculture':'roads';
    return {target,second:hold?-1:second, stances, policy, research,
      posture:hold?'hold':best && (best.war || best.joint || urgent || v.closing || p.risk>=45 || score>5)?'expand':'balanced',
      diplomacy:(v.cities<=8 || v.outnumbered) && p.cooperation>=45?'alliance':'trade',
      doctrine:!hold && best && (p.risk>=55 || best.exposed)?'rush':'adapt',
      outmatched:v.raider?'raid':p.risk>=50?'ambush':'wait'};
  }

  // The engine decides which diplomatic proposals are legal and applies their effects.
  function reply(q,m) {
    const p=profile(q.ruler), h=m.history[q.other];
    if (q.kind==='truce' && q.combined && !q.weak) return false;
    if (q.effect==='xiang') return q.weak && q.enemyTroops>q.troops*1.5;
    if (q.effect==='coalition' || q.effect==='invitation' || q.effect==='fu' || q.kind==='accord') return true;
    if (q.kind==='aid') return !q.weak && q.fronts<2 && (q.local || p.cooperation>=80) &&
      q.troops*(1+p.cooperation/100)>q.enemyTroops*.6;
    if (q.kind==='truce') return !q.locked && (q.weak || !q.local || !q.committed &&
      (m.target!==q.other || q.enemyTroops>q.troops*(.85+p.risk/100) || h?.avoidUntil>q.day));
    if (q.kind==='alliance') return !recent(q.day,h?.betrayalDay,720) &&
      (q.common || q.weak || p.cooperation>75) && m.target!==q.other;
    if (q.kind==='pact') return !q.committed && (m.target!==q.other || q.weak) &&
      !recent(q.day,h?.attackedDay,120);
    if (q.kind==='war' && q.incoming) return !(q.refuge && q.enemyTroops>q.troops*2);
    return true;
  }

  // Compare only the public estimates at first contact. The engine alone
  // resolves a sortie, ambush, siege or road engagement.
  function tactics(x) {
    const p=profile(x.ruler);
    const odds=x.attacking?x.attackerOdds:100-x.attackerOdds;
    const trap=x.trap?.decisive?x.trap.chance:0;
    if (x.road) {
      if (x.theirs>2.3*x.mine || x.rough) return 'reserve';
      if (odds>70 && p.risk>=60 || x.days<16) return 'rush';
      return x.fort>52?'siege':'reserve';
    }
    if (!x.attacking) {
      if (x.raid || x.theirs<x.needed) return x.sortie>=78 && !x.relief?'rush':'siege';
      if (trap>x.sortie && trap>=20) return 'ambush';
      return x.relief && x.sortie<35?'siege':'rush';
    }
    if (x.raid || x.mine>=x.needed) return 'rush';
    if (x.mine>=x.needed*.96 && odds>74) return 'reserve';
    if (trap>=56 && x.mine<x.theirs) return 'ambush';
    if (x.mine>4200 && x.theirs>3200 && trap<62 && !x.urgent && (x.relief || x.cityDays>x.days+45)) return 'withdraw';
    if (trap>=Math.max(42,68-p.risk*.27) && (x.relief || trap>=50 || x.cityDays>x.days)) return 'ambush';
    if (!x.relief && x.sortie<70 && (x.cityDays<=x.days+75 || x.support)) return 'siege';
    if (trap>=64-p.risk*.22) return 'ambush';
    return 'withdraw';
  }

  // Dispatch estimates use the visible fort and intelligence gap. A failed
  // expedition costs a campaigning season, so wait for a credible route in.
  function canMarch(x) {
    const risk=profile(x.ruler).risk;
    if (x.men>=x.guard*(2+x.fort/100) || x.guard===0) return true;
    if (!x.urgent && x.cityDays>=110 && x.gap<29 &&
        (x.guard>=4000 || x.guard>=1800 && (x.relief || x.exposed))) return false;
    if (x.gap>=Math.max(25,33-risk/10) && x.capacity>=x.guard*1.1) return true;
    if (x.relief) return false;
    return x.men>=x.guard*(1.8-risk/100) && (x.cityDays<150 || x.men>=x.guard*1.9);
  }

  // An exposed district is only valuable if a relief column can hold it.
  // A distant line of retreat or repeated changes of control make an
  // isolated salient a poor objective. Keep the mandate race decisive.
  function approach(x) {
    const thin=1/(1+x.guard/1800);
    const guarded=x.support>1 || x.reinforce;
    const counter=x.hostile>Math.max(3000,x.men*.8);
    const vulnerable=!guarded && counter;
    const churn=x.post && x.day-x.post.day<240?Math.min(3,x.post.exchanges):0;
    const expense=Math.min(14,x.guard/1000)+(x.relief?6:0);
    const position=Math.min(3,x.support)*2+(x.reinforce?2:0)-(vulnerable?7:0);
    return (x.ready?14:0)+thin*9+position-expense-
      (x.urgent?0:churn*(vulnerable?5:1.5))-(x.travel>40?2:0);
  }
  const api={approach,profile, memory, record, review, reply, tactics, canMarch, join, divide, fronts};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.HanCouncil=api;
})(globalThis);
