// Twelve Months at the Bank v0.1.1. Verification of the two policies in dynamic-strategy.md.
// node fedsim/games/monetary/dynamic-strategy.cjs /path/to/monetary.zip [--checks] [--save] [--trace=2511]
// Add --grid instead to evaluate all threshold settings with search-policies.cjs.
// The decision function uses only the gauges, this month's news and previous press answers.
// p and u are integer tenths of a percentage point. H = steady, R = rises, C = cut, N = silence.
// Each action is two letters. First is the rate (C/c/h/r/R = -50/-25/0/+25/+50 bp).
// Second is the press answer. A press answer does not specify the size of the next move.
'use strict';
function decision(mode, m, p, u, trust, boom, last, third, crash) {
  const prices = mode === 'prices', jobs = mode === 'jobs';
  if (mode === 'paired') {
    if (m < 3) return 'hH';
    if (m === 3) return p <= 37 || (p === 38 && u >= 38) ? 'hR' : 'hH';
    if (third === 'H') return ['hH','hH','hH','cN','CR','rR','RH','hC','cH'][m - 4];
    if (m === 7) return 'CH';
    if (m === 8) return trust <= 65 ? 'hR' : 'cR';
    if (m === 10) return trust <= 65 ? 'RR' : 'RH';
  }
  if (m < 3) return 'hH';
  if (m === 3) return (prices ? p <= 38 : jobs ? p <= 36 : u >= 39) ? 'hR' : 'hH';
  if (m === 4) return 'hR';
  if (m === 5) return 'hN';
  if (m === 6) return 'CN';
  if (m === 7) {
    if (mode === 'noBoom') boom = false;
    if (mode === 'noGuard') return 'CH';
    if (trust <= 65 && boom && u <= 45) return 'cR';
    return trust < 70 && u <= (boom || prices ? 45 : 43) ? 'CR' : 'CH';
  }
  if (m === 8) {
    if (last === 'R') return 'rR';
    if (mode === 'extraCut') return 'cR';
    return trust < 65 || (trust < 70 && u <= (prices ? 60 : jobs ? 46 : 45)) ? 'hR' : 'cR';
  }
  if (m === 9) return (prices || jobs) && crash && u >= (prices ? 43 : 45) ? 'rR' : 'RR';
  const move = m === 10 ? 'R' : last === 'R' ? 'r' : 'h';
  if (m < 12) {
    const threshold = jobs ? (m === 10 ? 29 : 28) : prices && m === 11 ? 26 : 27;
    return move + (p >= threshold ? 'R' : 'H');
  }
  if (mode === 'lastSteady') return move + 'H';
  const rise = prices ? 20 : jobs ? 14 : 15;
  return move + (u - p <= rise ? 'R' : u - p >= (prices ? 26 : 20) ? 'C' : 'H');
}
module.exports = {decision};
if (require.main === module) main();

function main() {
  const {execFileSync} = require('node:child_process');
  const {createHash} = require('node:crypto');
  const {compileFunction} = require('node:vm');
  const {resolve} = require('node:path');
  const {gzipSync} = require('node:zlib');
  const {writeFileSync} = require('node:fs');
  const assert = require('node:assert/strict');
  if (!process.argv[2]) throw Error('Supply the official AGX offline ZIP for version 0.1.1.');
  const archive = resolve(process.argv[2]), game = {};
  for (const [file, expected] of [
    ['ga-kernel.js', '5a5fbd7ddd8ea551e76cac09febad6cab7be17b4986b8186a37783b2c83068e9'],
    ['rules.js', '1313c234c7ecae85912241a5ef3af7b3c6c612883984d243035018d38859053d']
  ]) {
    const src = execFileSync('unzip', ['-p', archive, 'game/' + file]);
    assert.equal(createHash('sha256').update(src).digest('hex'), expected, 'Different game version in ' + file);
    compileFunction(src.toString(), ['window'])(game);
  }
  const engine = game.GAKernel(game.GAME_RULES);
  const actions = {C:'cut-50', c:'cut-25', h:'hold', r:'hike-25', R:'hike-50'};
  const press = {H:'say-steady', R:'say-tighten', C:'say-ease', N:'no-comment'};
  const fixed = {
    previous:['hhhhhhhCrrrc','HHHHHHCRRRCH'],
    revised:['hhhhhhcCrRhc','HHHHHHNRRHCH'],
    hold:['hhhhhhhhhhhh','HHHHHHHHHHHH']
  };
  if (process.argv.includes('--grid')) return require('./search-policies.cjs')(engine,actions,press);
  const trace = Number(process.argv.find(x => x.startsWith('--trace='))?.split('=')[1]);
  const save = process.argv.includes('--save');
  const names = ['previous','revised','balanced','paired','prices','jobs'];
  if (process.argv.includes('--checks')) names.push('hold','noBoom','noGuard','extraCut','lastSteady');
  const n = 100000, rows = [];
  const bump = (obj,key) => obj[key] = (obj[key] || 0) + 1;
  const stats = () => ({n:0,wins:0,sumP:0,sumU:0,finalP:0,finalU:0,trust:0,lowestTrust:100,
    lowP:10,highP:0,lowForecast:10,highForecast:0,maxU:0,maxForecastU:0,broken:0,
    both:0,pOnly:0,uOnly:0,neither:0,tieP:0,tieU:0,minPriceGain:Infinity,minJobsGain:Infinity,
    lost:{},moves:Array.from({length:12},()=>({})),events:{}});
  const all = Object.fromEntries(names.map(name=>[name,stats()]));
  function play(name, seed, rec) {
    engine.api.reset(seed);
    const s = engine.S;
    let P=0, U=0, last='', third='', timing='', codes='';
    const path=fixed[name];
    for (let m=1;m<=12;m++) {
      assert.equal(s.month,m);
      const p=Math.round(s.headline*10),u=Math.round(s.unemp*10);
      const move=path ? path[0][m-1]+path[1][m-1] :
        decision(name,m,p,u,s.cred,s.news==='boom',last,third,s.news==='crash');
      if (['oil','boom','crash'].includes(s.news)) timing+=(timing?'/':'')+m;
      if (seed===trace) console.log(name,m,p/10,u/10,s.cred,s.news,actions[move[0]],press[move[1]]);
      codes+=move;
      bump(rec.moves[m-1],move);
      last=move[1];
      if (m===3) third=last;
      assert(engine.api.step(actions[move[0]]));
      assert(engine.api.step(press[last]));
      P+=Math.round(s.headline*100);
      U+=Math.round(s.unemp*100);
      if (s.outcome && m<12) throw Error('Early stop at '+name+' replay '+seed+' month '+m);
    }
    assert.equal(s.history.length,13);
    assert(s.outlook);
    const won=s.outcome==='won';
    if (!won) bump(rec.lost,s.cause);
    rec.n++;
    rec.wins+=won;
    rec.sumP+=P; rec.sumU+=U;
    rec.finalP+=Math.round(s.headline*100); rec.finalU+=Math.round(s.unemp*100);
    rec.trust+=s.cred; rec.lowestTrust=Math.min(rec.lowestTrust,s.cred);
    rec.lowP=Math.min(rec.lowP,s.headline); rec.highP=Math.max(rec.highP,s.headline);
    rec.lowForecast=Math.min(rec.lowForecast,s.outlook.headline);
    rec.highForecast=Math.max(rec.highForecast,s.outlook.headline);
    rec.maxU=Math.max(rec.maxU,s.unemp);
    rec.maxForecastU=Math.max(rec.maxForecastU,s.outlook.unemployment);
    rec.broken+=s.broken;
    if (seed===trace) console.log(name,'end',s.outcome,P/1200,U/1200,s.headline,s.unemp,s.cred,s.outlook);
    return {P,U,won,timing,codes};
  }
  function compare(a,b,s){
    const dp=b.P-a.P,du=b.U-a.U;
    s.minPriceGain=Math.min(s.minPriceGain,dp);
    s.minJobsGain=Math.min(s.minJobsGain,du);
    s.tieP+=dp===0; s.tieU+=du===0;
    s[dp>0?(du>0?'both':'pOnly'):(du>0?'uOnly':'neither')]++;
  }
  const versusRevised={balanced:stats(),paired:stats()};
  for(let seed=1;seed<=n;seed++){
    let base,revised;
    const row=[seed];
    for(const name of names){
      const rec=all[name],a=play(name,seed,rec);
      if (name==='previous') {base=a;row.push(a.timing);}
      if (name==='revised') revised=a;
      assert.equal(a.timing,base.timing);
      compare(a,base,rec);
      if(versusRevised[name]) {
        compare(a,revised,versusRevised[name]);
        const g=rec.events[a.timing]??={n:0,wins:0,p:0,u:0,both:0};
        g.n++;g.wins+=a.won;g.p+=a.P-base.P;g.u+=a.U-base.U;g.both+=a.P<base.P && a.U<base.U;
      }
      if(save && row.length<8)row.push([a.P,a.U,+a.won,a.codes]);
    }
    if(save)rows.push(JSON.stringify(row));
  }
  const avg=(v,scale)=>Number((v/scale).toFixed(8));
  for(const name of names){
    const s=all[name];
    assert.equal(s.n,n);
    const {sumP,sumU,finalP,finalU,trust,moves,events,...other}=s;
    console.log(JSON.stringify({name,...other,price:avg(sumP,1200*n),jobs:avg(sumU,1200*n),
      endP:avg(finalP,100*n),endU:avg(finalU,100*n),meanTrust:avg(trust,n)}));
    if (versusRevised[name]){
      console.log(name,'decisions',JSON.stringify(moves));
      const {both,pOnly,uOnly,neither}=versusRevised[name];
      console.log(name,'vs revised',JSON.stringify({both,pOnly,uOnly,neither}));
      for (const [timing,g] of Object.entries(events).sort()) console.log(name,timing,g.n,g.wins,g.both,avg(g.p,1200*g.n),avg(g.u,1200*g.n));
    }
  }
  for(const name of names.slice(0,6))assert.equal(all[name].wins,n,name+' win count');
  assert.equal(all.paired.both,n);
  assert.equal(all.revised.both,n);
  assert(all.balanced.sumP<all.revised.sumP && all.balanced.sumU<all.revised.sumU);
  if(save)writeFileSync(resolve(__dirname,'replay-results.jsonl.gz'),gzipSync(rows.join('\n')+'\n',{level:9}));
}
