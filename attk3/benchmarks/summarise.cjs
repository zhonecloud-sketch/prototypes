'use strict';
// Validate the recorded games independently of worker completion order.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {hashes,modes,lastDay,succession,sampleSize,prior,baseline,extra} = require('./compare.cjs');
const dir = process.argv[2] || path.join(__dirname,'coordinated');
const read = file => fs.readFileSync(path.join(dir,file),'utf8');
const manifest=JSON.parse(read('manifest.json'));
assert.deepEqual(hashes(),manifest.sha256);
assert.equal(manifest.seeds.length,sampleSize);
assert.equal(new Set(manifest.seeds).size,sampleSize);
assert.deepEqual(manifest.modes,modes);
assert.equal(manifest.lastDay,lastDay);
assert.equal(manifest.succession,succession);
assert.equal(manifest.player,-1);

function rows(file,folder=dir) {
  const lines=fs.readFileSync(path.join(folder,file),'utf8').trim().split(/\r?\n/), keys=lines.shift().split(',');
  return lines.map(line=>{
    const cells=line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    assert.equal(cells.length,keys.length);
    return Object.fromEntries(cells.map((v,i)=>[keys[i],/^-?\d+$/.test(v)?Number(v):v.replace(/^"|"$/g,'').replaceAll('""','"')]));
  });
}
const games=rows('games.csv'), courts=rows('courts.csv'), transitions=rows('successions.csv');
const operations=rows('operations.csv');
const reference=prior(), matched=manifest.seeds.every((seed,i)=>seed===reference.seeds[i]);
const original=rows('games.csv',baseline);
if (manifest.baseline) assert(matched);
const round=x=>Math.round(100*x)/100;
const sum=(a,k)=>a.reduce((n,r)=>n+r[k],0);
const mean=(a,k)=>a.length?round(sum(a,k)/a.length):null;
const tally=(a,k)=>a.reduce((out,r)=>{out[r[k]]=(out[r[k]]||0)+1;return out;},{});
const pct=(n,d)=>d?round(n/d*100):null;
const groups=Object.keys(modes);
assert.equal(games.length,sampleSize*groups.length);
assert.equal(courts.length,games.length*21+sum(games,'revolts'));
assert.equal(transitions.length,sum(games,'successions'));
assert.equal(operations.length,sum(games,'plans'));
for (const op of operations) {
  assert.equal(op.group,'dynamic');
  assert.notEqual(op.firstTarget,op.secondTarget);
  assert.notEqual(op.firstCourt,op.secondCourt);
  assert.notEqual(op.firstBase,op.secondBase);
  for(const day of [op.firstLaunch,op.secondLaunch]) assert(day==='' || day>=op.day && day<=op.day+119);
  const gap=op.firstLaunch!=='' && op.secondLaunch!==''?Math.abs(op.firstLaunch-op.secondLaunch):'';
  assert.equal(op.daysApart,gap);
  assert.equal(op.combined,Number(gap!=='' && gap<=90));
}
let offset=0;
for (const [i,g] of games.entries()) {
  assert.equal(g.group,groups[i%groups.length]);
  assert.equal(g.game,Math.floor(i/groups.length)+1);
  assert.equal(g.seed,manifest.seeds[g.game-1]);
  assert.equal(g.earlyDay,Math.min(g.day,succession));
  assert.equal(g.earlyWinner,g.day<=succession?g.winner:-1);
  assert(g.day<=lastDay);
  assert.equal(g.courtCount,g.revolts+21);
  const plans=operations.filter(t=>t.game===g.game && t.group===g.group);
  assert.equal(plans.length,g.plans);
  assert.equal(sum(plans,'combined'),g.combined);
  if (matched && g.group==='classic') assert.deepEqual(g,original[i]);
  const realm=courts.slice(offset,offset+g.courtCount);
  offset+=g.courtCount;
  const events=transitions.filter(t=>t.game===g.game && t.group===g.group);
  assert.equal(events.length,g.successions);
  assert.equal(sum(events,'lost'),g.loyaltyLost);
  assert.equal(sum(events,'affected'),g.affected);
  for (const k of ['coup','revolt']) assert.equal(events.filter(t=>t.outcome===k).length,g[k+'s']);
  assert(g.combined<=g.plans && g.separate<=g.parallel && g.parallel<=g.expeditions);
  if (g.group!=='dynamic') assert.equal(g.plans,0);
  if (matched) {
    assert.equal(original[i].game,g.game);assert.equal(original[i].seed,g.seed);assert.equal(original[i].group,g.group);
  }
  for(const [id,r] of realm.entries()) {
    assert.equal(r.id,id);assert.equal(r.game,g.game);assert.equal(r.group,g.group);
    assert.equal(r.failed+r.active+r.successful,r.expeditions);
    if (r.id>=21) {
      assert(r.parent>=0 && r.parent<r.id);
      assert.equal(r.start,0);
    }
  }
  for(const k of ['start','beforeSuccession','end']) assert.equal(sum(realm,k),98);
  for(const k of ['captures','casualties','transfers','failed','expeditions','active','months','leanMonths',...extra])
    assert.equal(sum(realm,k),g[k]);
  assert.equal(sum(realm,'treaties'),g.agreements*2);
  assert.equal(realm[1].beforeSuccession,g.earlyLiu);
  assert.equal(realm[1].end,g.liu);
  assert.equal(realm.filter(f=>f.end>0).length,g.alive);
  assert.equal(realm.filter(f=>f.beforeSuccession>0).length,g.earlyAlive);
  assert.equal(g.winningHouse,realm[g.winner]?.usurper||realm[g.winner]?.founder||'');
  assert.equal(g.earlyHouse,realm[g.earlyWinner]?.earlyUsurper||realm[g.earlyWinner]?.founder||'');
  if(g.winner===-1) {
    assert.equal(g.day,lastDay); assert.equal(g.reason,'time_limit');
  } else {
    assert(realm[g.winner].end>=66);
    assert(['mandate','unified'].includes(g.reason));
  }
}

function efficiency(list) {
  const completed=sum(list,'expeditions')-sum(list,'active');
  const captures=sum(list,'captures');
  return {captures:mean(list,'captures'),transfers:mean(list,'transfers'),
    casualties:mean(list,'casualties'),casualtiesPerCapture:captures?round(sum(list,'casualties')/captures):null,
    failed:mean(list,'failed'),completed,failedPercent:pct(sum(list,'failed'),completed),
    leanMonthPercent:pct(sum(list,'leanMonths'),sum(list,'months'))};
}
const result={groups:{},paired:{},versusPrevious:{}};
for(const group of groups) {
  const list=games.filter(g=>g.group===group), wins=list.filter(g=>g.winner>=0);
  const liu=courts.filter(g=>g.group===group && g.id===1);
  // Game duration varies with victories. Pool days before computing activity rates.
  const years=sum(list,'day')/360;
  const perYear=Object.fromEntries(['captures','transfers','agreements','casualties'].map(k=>[k,round(sum(list,k)/years)]));
  const successionEvents=transitions.filter(t=>t.group===group);
  const coordinated=operations.filter(t=>t.group===group && t.combined);
  const gaps=coordinated.map(r=>r.daysApart).sort((a,b)=>a-b);
  const mid=Math.floor(gaps.length/2);
  const totals=Object.fromEntries(extra.map(k=>[k,sum(list,k)]));
  result.groups[group]={
    joint:{rate:pct(totals.combined,totals.plans),withinMonth:gaps.filter(n=>n<=30).length,
      medianGap:gaps.length?(gaps[mid]+gaps[gaps.length-1-mid])/2:null},
    totals,occurrences:Object.fromEntries(extra.map(k=>[k,list.filter(g=>g[k]>0).length])),
    successionOutcomes:tally(successionEvents,'outcome'),
    meanLoyaltyLoss:round(totals.loyaltyLost/totals.affected),
    politicalVictories:wins.filter(g=>g.winner>=21 || g.winningHouse!==courts.find(r=>r.game===g.game && r.group===group && r.id===g.winner).founder).length,
    games:list.length,meanYears:round(years/list.length),perYear,early:{houses:tally(list.filter(g=>g.earlyWinner>=0),'earlyHouse'),winners:tally(list,'earlyWinner'),liuAlive:list.filter(g=>g.earlyLiu>0).length,
      liuDistricts:mean(list,'earlyLiu'),largest:mean(list,'earlyLargest'),alive:mean(list,'earlyAlive')},
    final:{houses:tally(wins,'winningHouse'),winners:tally(list,'winner'),winningRulers:tally(wins,'ruler'),meanDayOfVictory:mean(wins,'day'),
      liuAlive:list.filter(g=>g.liu>0).length,liuDistricts:mean(list,'liu'),largest:mean(list,'largest'),
      alive:mean(list,'alive'),timeouts:sampleSize-wins.length,
      quietTimeouts:list.filter(g=>g.winner<0 && g.quietDays>=360).length},
    world:{...efficiency(list),agreements:mean(list,'agreements')},
    liu:{...efficiency(liu),agreements:mean(liu,'treaties')}
  };
}
function compare(a,b,key,other=games) {
  const first=games.filter(g=>g.group===a),second=other.filter(g=>g.group===b);
  const delta=first.map((g,i)=>g[key]-second[i][key]);
  return {higher:delta.filter(d=>d>0).length,equal:delta.filter(d=>d===0).length,
    lower:delta.filter(d=>d<0).length,meanChange:round(delta.reduce((x,y)=>x+y)/delta.length)};
}
for(const [a,b] of [['liu','classic'],['dynamic','classic'],['dynamic','liu']]) {
  result.paired[a+'-vs-'+b]=Object.fromEntries(['earlyLiu','earlyLargest','earlyAlive','liu','largest','alive'].map(k=>[k,compare(a,b,k)]));
}
if(matched) for (const group of groups) {
  const keys=['earlyLiu','earlyLargest','earlyAlive','liu','largest','alive','day','casualties','captures','agreements','plans','combined'];
  result.versusPrevious[group]=Object.fromEntries(keys.map(k=>[k,compare(group,group,k,original)]));
  const delta=result.versusPrevious[group].resolution={gained:0,lost:0,both:0,neither:0};
  for (const [i,g] of games.entries()) if (g.group===group)
    delta[g.winner>=0?(original[i].winner>=0?'both':'gained'):(original[i].winner>=0?'lost':'neither')]++;
}
fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(result,null,2)+'\n');
console.log('Verified the manifests, '+games.length+' games and '+courts.length+' court records.');
console.table(groups.map(k=>({group:k,earlyLiu:result.groups[k].early.liuDistricts,
  resolved:sampleSize-result.groups[k].final.timeouts,...result.groups[k].world})));

// The founder identifies a court across successions. Retain eliminated courts
// at zero districts so that an early defeat cannot improve the averages.
const founders=[];
for (let id=0;id<21;id++) for (const group of groups) {
  const gamesForGroup=games.filter(r=>r.group===group);
  const list=courts.filter(r=>r.id===id && r.group===group);
  const stats=efficiency(list);
  assert.equal(list.length,sampleSize);
  founders.push({founder:list[0].founder,group,start:list[0].start,
    winsBeforeSuccession:gamesForGroup.filter(r=>r.earlyWinner===id).length,
    aliveBeforeSuccession:list.filter(r=>r.beforeSuccession>0).length,
    meanBeforeSuccession:mean(list,'beforeSuccession'),
    courtWins:gamesForGroup.filter(r=>r.winner===id).length,
    dynastyWins:gamesForGroup.filter(r=>r.winningHouse===list[0].founder).length,
    ...Object.fromEntries(extra.map(k=>[k,sum(list,k)])),aliveAtEnd:list.filter(r=>r.end>0).length,meanAtEnd:mean(list,'end'),
    meanCaptures:stats.captures,meanTransfers:stats.transfers,meanCasualties:stats.casualties,
    failedExpeditionPercent:stats.failedPercent,leanMonthPercent:stats.leanMonthPercent,
    meanAgreements:mean(list,'treaties')});
}
const table=[Object.keys(founders[0]).join(','),...founders.map(f=>Object.values(f).join(','))];
fs.writeFileSync(path.join(dir,'by-court.csv'),table.join('\n')+'\n');
