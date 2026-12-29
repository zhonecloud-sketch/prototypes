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

  // Only the founding house follows the historical agreements over Jing
  // and Yi. In a later start Liu Shan has his own diplomatic priorities.
  function longzhong(ruler,predecessor) {
    return ruler==='Liu Bei' || ruler==='Liu Shan' && predecessor==='Liu Bei';
  }

  const urgentRival=(v,g)=>g?.streak>0 || g?.cities>=v.required-3;
  const weakRival=(v,g)=>g.cities<=8 && v.cities>=2.6*g.cities && v.troops>=2.7*g.troops;

  // Rank reachable neighbours for every council. A small court can look
  // for a way out of encirclement without declaring war on every side.
  function evaluate(v,g,p,m,founding) {
    if (!g.edges.length || g.protected || !g.war && (g.truce || g.partner)) return -Infinity;
    const h=m.history[g.id] || {};
    const urgent=urgentRival(v,g);
    const ratio=g.troops/Math.max(1,v.troops);
    const raid=g.raid && !g.passage;
    const opening=g.edges.some(e=>e.commander && e.food>=121 && e.gold>80 && !e.relief && e.men>3.6*e.guard);
    const flank=v.boxed && ratio<2 || v.deadlock && (opening || v.cities>=v.required/3);
    const decisive=v.finalRival || g.decisive;
    const contest=urgent || g.war || g.joint || !founding && decisive;
    const probe=!founding && (raid || v.cities<4 && ratio<2 && (opening ||
      v.regrouping && g.edges.some(e=>e.commander && e.food>=121 && e.gold>=60 && e.men>2*e.guard)));
    if (!contest && !probe && !flank && v.cities<=v.required/2 && g.cities>v.cities && ratio>1.15) return -Infinity;

    const exposed=(v.closing || v.deadlock) && g.cities*2<v.cities && ratio<.56;
    if (!founding && !contest && !exposed && !v.boxed) {
      if (g.allied && (v.day<2550 || v.hasAlternative || g.common && !v.closing)) return -Infinity;
      if (g.passage && v.hasAlternative) return -Infinity;
    }
    const route=Math.max(...g.edges.map(e=>routeScore(e,p)));
    const threatened=g.incoming || recent(v.day,h.lostDay,180);
    const focus=m.target===g.id && v.day-m.since<(founding?250:2*p.patience);
    const setbacks=h.avoidUntil>v.day?(founding?6:threatened || urgent?0:14):0;
    const commitment=(g.war?6:0)+(g.outgoing?9:0)+(g.joint?20:0)+(focus?8:0)-setbacks;
    const opportunity=(g.cities<=10?12:0)+(g.busy?2:0)+(urgent?110:0)+(g.terms?80:0)+
      (g.cities>v.cities && v.cities>=18?5:0);
    const cost=Math.min(6,ratio*2)+(g.patron?4:0)+(g.passage?2:0)+(g.allied?6:0);
    const base=route+commitment+opportunity-cost;
    if (founding) return base;

    const revenge=recent(v.day,h.attackedDay,360) || recent(v.day,h.betrayalDay,720);
    return base+(decisive?14:0)+(exposed?16:0)+(weakRival(v,g) && !g.patron && v.canNegotiate?6:0)+
      (threatened?4:0)+(revenge?2:0)+(raid?16:0)+(g.dominant?5:g.sharedThreat?-5:0)-
      Math.min(1,g.relation/32)-Math.min(4,ratio)*(1-p.risk/65);
  }

  function diplomacyOrders(v,m,p,{target,second,best,hold,exhausted},founding) {
    const stances=[];
    const consolidation=best && best.cities<=v.cities && !v.deadlock && !v.closing;
    for (const g of v.rivals) {
      const fight=g.id===target || g.id===second || g.outgoing || g.joint;
      const weak=weakRival(v,g);
      // A standing war order blocks even a willing surrender.
      const terms=g.terms || g.war && v.reviewSoon && weak && (founding || !g.patron);
      let talks=terms;
      if (!fight && founding) talks ||= g.war || g.troops>v.troops;
      if (!fight && !founding && g.cities<v.required-3 && !((v.finalRival || g.decisive) && !hold)) {
        // Seek cover against the largest army when a smaller front needs
        // attention. Permanent peace on every border would prevent expansion.
        const shelter=g.troops>v.troops && g.cities>v.cities && g.cities>=v.required*.44 &&
          (consolidation || v.cities<12 && v.day-m.progress<720 || v.outnumbered);
        if (g.war) talks ||= hold || exhausted && !weak || g.troops>v.troops ||
          g.incoming>g.guard*1.7 || !v.parallel || !g.edges.length || m.history[g.id]?.avoidUntil>v.day;
        else talks ||= !g.raid && (shelter || !g.allied && !g.passage &&
          (g.common && g.relation>0 && p.cooperation>50 || g.sharedThreat && p.cooperation>=40));
      }
      let stance='auto';
      if (!g.keepWar && !g.protected) {
        if (talks && !g.locked) stance='peace';
        else if (fight && g.war && (founding || !hold && !terms)) stance='war';
      }
      if (stance!==g.stance) stances.push([g.id,stance]);
    }
    return stances;
  }

  function review(v,m) {
    const p=profile(v.ruler), founding=longzhong(v.ruler,v.predecessor);
    // Retaking the same post does not reset the timer. Rebase the goal
    // after a major territorial loss.
    if (m.best==null || v.cities>m.best || v.cities<m.best*.68) {
      m.best=v.cities; m.progress=v.day;
    }
    v.deadlock=v.cities>=12 && v.day-m.progress>360;
    v.boxed=v.cities>=4 && v.cities<12 && !v.rivals.some(g=>g.protected || g.war || g.cities<=v.cities);
    const shortage=v.lean || v.farmers<4*v.troops;
    const mandate=v.cities>=v.required;
    const danger=v.rivals.some(g=>g.capitalThreat || g.incoming>g.guard*2 && g.guard>0);
    const exhausted=!founding && v.recovery>35 && !v.parallel;
    const pursuing=v.rivals.some(g=>g.id===m.target && g.war);
    const stalled=m.target>=0 && v.day-m.since>=(pursuing?2*p.patience:p.patience+240) &&
      !v.rivals.some(g=>g.id===m.target && g.outgoing);
    if (!founding && stalled) {
      const h=m.history[m.target] ||= {successes:0,failures:0,setbacks:0,losses:0};
      h.avoidUntil=v.day+Math.round(p.patience*.75);
      m.target=-1;
    }
    // After a setback, a small court can redirect supplies to a
    // second route even if it will need more men to take the walls.
    v.regrouping=v.cities<4 && v.rivals.some(g=>m.history[g.id]?.setbacks>0 && m.history[g.id].avoidUntil>v.day);
    const candidates=[];
    if (!mandate && !shortage) for (const g of v.rivals) {
      const score=evaluate(v,g,p,m,founding);
      if (score>-Infinity) candidates.push({g,score});
    }
    candidates.sort((a,b)=>b.score-a.score);
    let best=candidates[0]?.g;
    const urgent=urgentRival(v,best);
    const hold=mandate || shortage || !founding && danger && !urgent && (v.parallel?
      v.rivals.some(g=>g.capitalThreat && g.incoming>g.guard*1.2):p.risk<72);
    if (hold || !founding && best && candidates[0].score<.5-p.risk/20) best=null;
    const target=best?.id??-1;
    let second=-1;
    if (best && v.parallel) {
      if (founding) second=candidates[1]?.g.id??-1;
      else if (!urgent && !danger) {
        const free=v.rivals.filter(g=>g.war && g.edges.length).length<2;
        const other=candidates.slice(1).find(({g,score})=>
          !g.allied && !g.passage && !g.sharedThreat && !g.patron && score>3 &&
          (g.war || free && (g.exposed || g.cities<=10 && g.troops<v.troops*.65)));
        second=other?.g.id??-1;
      }
    }
    const plan={best,target,second,mandate,shortage,hold,exhausted,urgent};
    const stances=diplomacyOrders(v,m,p,plan,founding);
    explain(v,m,plan);

    // Roads unlock extra columns and shorten the journey to the front.
    const l=v.levels;
    const research=l.agriculture<1 || !founding && shortage && l.agriculture<3?'agriculture':
      l.roads<2?'roads':l.arms<2?'arms':l.agriculture<3?'agriculture':l.roads<3?'roads':'arms';
    if (founding) return {target,second,stances,policy:shortage?'prosperity':mandate?'fortify':'mobilize',research,
      posture:mandate?'hold':'expand',diplomacy:'trade',doctrine:'rush',outmatched:'ambush'};
    const policy=shortage?'prosperity':mandate || danger && p.risk<60?'fortify':
      best || v.troops<v.farmers*(.17+p.risk*.0007)?'mobilize':
      p.cooperation>70?'prosperity':'balanced';
    const expand=!hold && (best || p.risk>=55);
    return {target,second,stances,policy,research,
      posture:hold?'hold':expand?'expand':'balanced',
      diplomacy:(v.cities<=8 || v.outnumbered) && p.cooperation>=45?'alliance':'trade',
      doctrine:expand?'rush':'adapt',outmatched:v.raider?'raid':'ambush'};
  }

  function explain(v,m,{best,target,second,mandate,shortage,hold,exhausted,urgent}) {
    const flank=best && v.deadlock && best.cities>v.cities;
    const intent=mandate?'Defend the mandate':shortage?'Restore supplies':hold?'Protect the capital':
      urgent?'Break the rival mandate':best?.joint?'Coordinate with the allied army':
      best?.terms?'Negotiate a submission':v.boxed && best?'Break out of encirclement':
      flank?'Find another approach':best?.decisive?'Break the deadlock':
      v.closing && best?'Secure the remaining districts':second>=0?'Open two fronts':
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
      v.boxed && best?'Every neighbour holds more land. Seek a lightly guarded approach to a rival we can challenge.':
      flank?'A year has passed without a new territorial high. Look for a lightly held district on the larger court’s border.':
      best?.decisive?'Contest the main rival’s supply routes before it can rebuild.':
      v.closing && best?'Concentrate on reachable districts and keep a reserve to hold the mandate.':
      second>=0?'Use separate bases and supplies to divide the opposing armies.':
      best?(best.cities>=v.required-3?'Stop a rival mandate.':best.dominant?'Contain the largest neighbouring court.':best.busy?'Exploit a rival’s other war.':
        best.incoming?'Meet the threat on the border.':best.raid?'Strike an exposed trading route.':
        best.war?'Concentrate troops on a reachable front.':'Seek a favourable approach to a neighbour.'):
      'Avoid an unsupported attack while the court builds strength.';
  }

  // The engine decides which diplomatic proposals are legal and applies their effects.
  function reply(q,m) {
    const p=profile(q.ruler), h=m.history[q.other];
    if (longzhong(q.ruler,q.predecessor)) {
      // Keep the southern depots and honour the coalition and invitation
      // to Yi. Avoid new obligations that would close the next approach.
      if (q.effect==='xiang') return false;
      if (q.effect || q.kind==='accord') return true;
      if (q.kind==='aid' || q.kind==='alliance' || q.kind==='pact') return false;
      if (q.kind==='truce') return !q.locked && !q.committed && (m.target!==q.other || q.weak);
    }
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
    const threshold=x.urgent || x.mine<=4000?28:Math.min(56,36+x.mine/800);
    if (trap>=threshold) return 'ambush';
    if (x.mine>=x.needed*.96 && odds>74) return 'reserve';
    if (x.mine>4200 && x.theirs>3200 && !x.urgent && (x.relief || x.cityDays>x.days+45)) return 'withdraw';
    if (!x.relief && x.sortie<70 && (x.cityDays<=x.days+75 || x.support)) return 'siege';
    return 'withdraw';
  }

  // Dispatch estimates use the visible fort and intelligence gap. A failed
  // expedition costs a campaigning season, so wait for a credible route in.
  const ambushGap=14;
  function canMarch(x) {
    if (!x.guard) return true;
    const confidence=x.men<=4000?ambushGap:Math.min(30,ambushGap+x.men/800);
    const ambush=x.gap>=confidence && x.capacity>=x.guard*1.05;
    const close=x.men>=x.guard*(1.94+x.fort/100);
    return ambush || close || !!x.urgent && x.capacity>=x.guard;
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
  // Prefer a column that can leave and take the walls outright. Moving a
  // ready army between muster orders restarts its clock, so keep its place.
  function musterScore(x) {
    const muster=x.ready?120+(x.rush?52:0)+(x.primary?70:x.secondary?22:0):x.primary?-44:0;
    const officers=(x.leader?12:0)+(x.gap>=35?16:x.gap>=22?7:0);
    const position=Math.min(3,x.support)*9+(x.farmers>60000?23:0)+(x.opening?11:0)-(x.hostile>10000?7:0);
    return muster+officers+position;
  }
  const api={approach,profile,memory,record,review,reply,tactics,canMarch,join,divide,fronts,longzhong,musterScore,ambushGap};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.HanCouncil=api;
})(globalThis);
