import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { evaluateBinomial, makeRecord, analyse, PATTERNS, MODEL } from '../client/insights-model.js';
import { twoSidedP, requiredN, exactPower, betaQuantile } from '../client/bias-math.js';
import { roundOutcomeChart } from '../client/round-outcomes.js';

const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual-expected) <= tolerance, `${actual} != ${expected}`);
const red = { id:'red', label:'Red', amount:25, gross:2, nums:[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36] };
const record = (id, outcome, bets = [red], sourceId = 'rng', drawKey = `${sourceId}:${id}`) => makeRecord({owner:'test',epoch:'current',round:{id,start:id*30000,outcome},bets,sourceId,drawKey});

test('calculator kernel retains exact source parity', () => {
  const source = readFileSync(new URL('../../bias_calc/index.html', import.meta.url), 'utf8');
  const kernel = readFileSync(new URL('../client/bias-math.js', import.meta.url), 'utf8');
  const body = kernel.slice(kernel.indexOf('function logGamma'), kernel.indexOf('export {')).trim();
  assert.ok(source.replaceAll('\r\n','\n').includes(body.replaceAll('\r\n','\n')));
  const context = vm.createContext({Math});
  vm.runInContext(body, context);
  for (const [wins,n,p0] of [[3,10,.5],[30,100,.5],[30,100,18/37],[300,1000,18/37],[7,100,1/37],[0,10,18/37],[10,10,18/37]]) {
    for (const alpha of [.05,.001]) {
      close(twoSidedP(wins,n,p0),context.twoSidedP(wins,n,p0),0);
      assert.equal(requiredN(wins/n,p0,alpha,.8),context.requiredN(wins/n,p0,alpha,.8));
    }
  }
});

test('binomial tails and Beta interval match independently calculated reference values', () => {
  close(twoSidedP(3,10,.5),.34375);
  close(twoSidedP(30,100,.5),.0000785013964559,1e-12);
  close(twoSidedP(30,100,18/37),.000231644791679,1e-12);
  close(betaQuantile(.025,31,71),.21897873,1e-8);
  close(betaQuantile(.975,31,71),.39614713,1e-8);
});

test('model gates the five-point gap, estimated sample target and significance', () => {
  const short = evaluateBinomial(3,10,.5);
  assert.equal(short.status,'insufficient');
  assert.ok(short.required > short.n);
  const lowHundred=evaluateBinomial(30,100,.5);
  assert.ok(lowHundred.p < lowHundred.alpha);
  assert.equal(lowHundred.required,107);
  assert.equal(lowHundred.remaining,7);
  assert.equal(lowHundred.status,'insufficient');
  assert.equal(evaluateBinomial(30,100,18/37).required,123);
  assert.equal(evaluateBinomial(300,1000,.5).status,'inverted');
  assert.equal(evaluateBinomial(600,2000,.5).status,'inverted');
  assert.equal(evaluateBinomial(1400,2000,.5).status,'advantage');
  assert.ok(requiredN(.3,.5,.001,.8) > requiredN(.3,.5,.05,.8));
  assert.equal(evaluateBinomial(50,100,.5).required,null);
  assert.equal(evaluateBinomial(0,0,.5).status,'empty');
  assert.equal(evaluateBinomial(499999,1000000,.5).status,'ordinary');
  const notSignificant=evaluateBinomial(111,200,.5,{power:.01});
  assert.equal(notSignificant.ready,true);
  assert.equal(notSignificant.meetsEffectThreshold,true);
  assert.ok(notSignificant.p>notSignificant.alpha);
  assert.equal(notSignificant.status,'ordinary');
  assert.throws(()=>evaluateBinomial(11,10,.5));
});

test('five percentage points is absolute and includes either boundary', () => {
  const p0=14/37;
  for (const [wins,status] of [[1214,'inverted'],[1215,'inverted'],[1216,'ordinary'],[1584,'ordinary'],[1585,'advantage'],[1586,'advantage']]) {
    const e=evaluateBinomial(wins,3700,p0);
    assert.equal(e.status,status,`wins=${wins}`);
    assert.equal(e.meetsEffectThreshold,status!=='ordinary');
    assert.equal(e.minimumEffect,.05);
    close(e.lowerTarget,0.3283783783783784);
    close(e.upperTarget,0.4283783783783784);
  }
  // A tiny p-value cannot turn a small observed difference into an alert.
  const small=evaluateBinomial(36670,100000,p0);
  assert.ok(small.p<small.alpha);
  assert.ok(small.required>0);
  assert.equal(small.meetsEffectThreshold,false);
  assert.equal(small.status,'ordinary');
  assert.equal(evaluateBinomial(11,30,p0).status,'ordinary');
});

test('sample estimates use the observed gap in either direction, including below five points', () => {
  const p0=14/37, n=37_000;
  for (const direction of [-1,1]) {
    for (const alpha of [.001,.05]) {
      const [small,slightlyLarger,large,larger]=[.011,.012,.051,.055].map(gap=>
        evaluateBinomial(Math.round(n*(p0+direction*gap)),n,p0,{alpha}));
      assert.ok(small.required>slightlyLarger.required);
      assert.ok(large.required>larger.required);
      for(const e of [small,slightlyLarger,large,larger]) {
        assert.ok(e.required>0);
        assert.ok(exactPower(e.required,e.observed,p0,alpha)>=MODEL.power);
      }
      assert.equal(small.status,'ordinary','the alert still requires a five-point gap');
      assert.equal(slightlyLarger.status,'ordinary');
    }
  }
  assert.equal(evaluateBinomial(1,10,1/37).lowerTarget,null);
  assert.equal(evaluateBinomial(9,10,36/37).upperTarget,null);
  const monitor=evaluateBinomial(11,30,p0),snapshot=evaluateBinomial(11,30,p0,{alpha:.05});
  assert.ok(monitor.required>snapshot.required);
  assert.ok(evaluateBinomial(11,30,p0,{power:.9}).required>monitor.required);
  assert.equal(evaluateBinomial(499_999,1_000_000,.5).required,null);
});

test('a ten-point gap needs fewer rounds in either direction at the same power and alpha', () => {
  const p0=14/37;
  for (const [fivePointWins,tenPointWins] of [[1215,1030],[1585,1770]]) {
    const five=evaluateBinomial(fivePointWins,3700,p0);
    const ten=evaluateBinomial(tenPointWins,3700,p0);
    assert.ok(ten.required<five.required/2);
    close(ten.attainedPower,exactPower(ten.required,ten.observed,p0,ten.alpha));
    assert.ok(ten.attainedPower>=MODEL.power);
  }
  assert.equal(evaluateBinomial(1030,3700,p0).required,387);
  assert.equal(evaluateBinomial(1770,3700,p0).required,425);
});

test('ten-point descriptions include both boundaries without bypassing evidence checks', () => {
  const p0=14/37;
  for (const [wins,veryLarge] of [[1029,true],[1030,true],[1031,false],[1769,false],[1770,true],[1771,true]]) {
    const e=evaluateBinomial(wins,3700,p0);
    assert.equal(e.veryLargeGap,veryLarge,`wins=${wins}`);
    assert.equal(e.status,wins<1400?'inverted':'advantage');
  }
  const short=evaluateBinomial(7,10,.5);
  assert.equal(short.veryLargeGap,true);
  assert.equal(short.status,'insufficient');
  const noEvidence=evaluateBinomial(141,234,.5,{power:.01});
  assert.equal(noEvidence.veryLargeGap,true);
  assert.equal(noEvidence.ready,true);
  assert.ok(noEvidence.p>noEvidence.alpha);
  assert.equal(noEvidence.status,'ordinary');
  assert.equal(evaluateBinomial(0,0,.5).veryLargeGap,false);
});

test('portfolio EV includes losing stakes and within-round correlation', () => {
  const win=record(1,1), loss=record(2,0);
  assert.equal(win.net,25); assert.equal(loss.net,-25);
  close(win.expected,-25/37);
  assert.equal(win.winningPockets,18);
  const black = {...red,id:'black',nums:Array.from({length:36},(_,i)=>i+1).filter(n=>!red.nums.includes(n))};
  const hedged=record(3,1,[red,black]);
  close(hedged.expected,-50/37);
  assert.equal(hedged.winningPockets,0);
  assert.equal(hedged.net,0);
  close(hedged.variance,2500*36/(37*37));
  const analysed=analyse([win,loss,hedged]);
  assert.equal(analysed.stake,100);
  assert.equal(analysed.net,0);
  assert.equal(analysed.evaluation.n,2);
  assert.equal(analysed.evaluation.p0,18/37);
});

test('different win probabilities stay separate and replay copies cannot inflate evidence', () => {
  const straight={id:'n:1',label:'1',amount:25,gross:36,nums:[1]};
  const records=[record(1,1),record(2,1,[straight]),record(3,1,[red],'replay:abc','row:1'),record(4,1,[red],'replay:abc','row:1')];
  const rng=analyse(records);
  assert.equal(rng.groups.length,2); assert.equal(rng.evaluation.n,1);
  assert.equal(analyse(records,{pockets:1}).evaluation.p0,1/37);
  const replay=analyse(records,{sourceId:'replay:abc'});
  assert.equal(replay.wagered,2); assert.equal(replay.net,50);
  assert.equal(replay.evaluation.n,1); assert.equal(replay.distinctDraws,1);
  assert.equal(replay.repeatDraws,1);
  assert.deepEqual(replay.outcomeCurve.at(-1),{round:2,wins:2,losses:0,breakEven:0,expectedWins:36/37});
});

test('record length exceeds 222 and wheel scan corrects all 53 categories', () => {
  const results=analyse(Array.from({length:500},(_,i)=>record(i,i%37)));
  assert.equal(results.wagered,500); assert.equal(results.evaluation.n,500);
  assert.equal(PATTERNS.length,53);
  for (const pattern of results.patterns) assert.ok(pattern.adjustedP>=pattern.p && pattern.adjustedP<=1);
  const last=results.outcomeCurve.at(-1);
  assert.equal(last.round,500);
  assert.equal(last.wins+last.losses+last.breakEven,500);
});

test('empty and watched-only records have no invented player sample', () => {
  assert.equal(analyse([]).evaluation.status,'empty');
  const result=analyse([record(1,4,[])]);
  assert.equal(result.distinctDraws,1);
  assert.equal(result.wagered,0); assert.equal(result.evaluation.n,0);
  assert.deepEqual(result.outcomeCurve,[]);
});

test('round outcomes give equal weight to small wins, large losses and break-even rounds', () => {
  const black={...red,id:'black',nums:Array.from({length:36},(_,i)=>i+1).filter(n=>!red.nums.includes(n))};
  const result=analyse([record(1,1,[{...red,amount:1}]),record(2,0,[{...red,amount:1000}]),record(3,1,[red,black])]);
  assert.deepEqual(result.outcomeCurve,[
    {round:1,wins:1,losses:0,breakEven:0,expectedWins:18/37},
    {round:2,wins:1,losses:1,breakEven:0,expectedWins:36/37},
    {round:3,wins:1,losses:1,breakEven:1,expectedWins:36/37},
  ]);
  assert.equal(result.net,-999);
  assert.deepEqual(result.expectedOutcomes,{rounds:3,wins:36/37,losses:39/37,breakEven:36/37});
});

test('a fourteen-pocket portfolio shows the fair expected counts alongside 11 wins and 13 losses', () => {
  const bets=[
    {id:'dozen1',amount:2,nums:Array.from({length:12},(_,i)=>i+1),gross:3},
    {id:'n:13',amount:1,nums:[13],gross:36},
    {id:'n:14',amount:1,nums:[14],gross:36},
  ];
  const records=Array.from({length:24},(_,i)=>record(i,i<11?1:0,bets));
  const result=analyse(records);
  assert.deepEqual(result.expectedOutcomes,{rounds:24,wins:336/37,losses:552/37,breakEven:0});
  const chart=roundOutcomeChart(result.outcomeCurve,result.expectedOutcomes);
  assert.equal([...chart.matchAll(/<polyline\b/g)].length,2);
  assert.match(chart,/Actual value <strong>45\.83%<\/strong>/);
  assert.match(chart,/Expected value \(EV\) <strong>37\.84%<\/strong>/);
  assert.match(chart,/\+8\.00 pp<\/strong> · At or beyond ±5 pp/);
  assert.match(chart,/Expected wins \/ losses <strong>9\.08 \/ 14\.92<\/strong>/);
});
