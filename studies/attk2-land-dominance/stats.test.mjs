import test from 'node:test';
import assert from 'node:assert/strict';
import {controlledRates,date,interval,outcome,standings,summarize} from './stats.mjs';

const result=(month,outcome,fell=null)=>({month,outcome,byzantium:{eliminated:fell},song:{eliminated:null}});
const cases=[
  {before:result(900,'byzantium'),after:result(700,'song')},
  {before:result(2000,'other'),after:result(1500,'byzantium')},
  {before:result(3000,'both-eliminated',100),after:result(1000,'other')},
  {before:result(1200,'song'),after:result(12000,'ongoing',6000)},
];

test('Cumulative wins use all starts and do not leak later results into earlier dates',()=>{
  assert.equal(date(0),'Jan 1000');
  assert.equal(date(1199),'Dec 1099');
  assert.equal(outcome(cases[1].after,1200),'ongoing');
  assert.equal(outcome(cases[1].after,1500),'byzantium');
  const first=summarize(cases,'byzantium',1200);
  assert.equal(first.before.wins,1);
  assert.equal(first.before.rate,.25);
  assert.equal(first.after.wins,0);
  assert.equal(first.before.undecided,1);
  assert.equal(first.after.undecided,2);
  assert.equal(first.delta,-.25);
  const final=summarize(cases,'byzantium',12000);
  assert.equal(final.after.wins,1);
  assert.equal(final.after.undecided,0);
  assert.equal(final.gained,1);
  assert.equal(final.lost,1);
  assert.equal(final.retained,0);
  assert.equal(final.delta,0);
  assert.equal(summarize(cases,'song',12000).after.undecided,1);
});

test('A zero count still has a positive Wilson upper bound',()=>{
  assert.equal(interval(0,128)[0],0);
  assert(Math.abs(interval(0,128)[1]-.02913696)<.00001);
  assert.equal(interval(128,128)[1],1);
  const [low,high]=interval(64,128);
  assert(Math.abs(low+high-1)<1e-12);
  assert(low<.5 && high>.5);
});

test('Separate player games can both be wins on the same seed',()=>{
  const pair=(a,b)=>({before:{status:a},after:{status:b}});
  const games=[
    {byzantium:pair('won','won'),song:pair('won','won')},
    {byzantium:pair('won','eliminated'),song:pair('lost','ongoing')},
  ];
  assert.equal(controlledRates(games,'byzantium').lost,1);
  assert.equal(controlledRates(games,'byzantium').after.undecided,0);
  assert.equal(controlledRates(games,'song').retained,1);
  assert.equal(controlledRates(games,'song').delta,0);
  assert.equal(controlledRates(games,'song').after.rate,.5);
  assert.equal(controlledRates(games,'song').after.undecided,1);
});

test('Following an open race to a later win preserves the original denominator and cutoff',()=>{
  const pair={before:result(12000,'ongoing'),after:result(5600,'other'),
    followup:{before:result(17300,'song')}};
  const old=summarize([pair],'song',12000);
  const later=summarize([pair],'song',36000);
  assert.equal(old.before.undecided,1);
  assert.equal(old.before.wins,0);
  assert.equal(later.before.undecided,0);
  assert.equal(later.before.wins,1);
  assert.equal(later.after.wins,0);
  assert.equal(later.n,old.n);
  assert.equal(later.lost,1);
});

test('The race counts each world once, including a double elimination and a breakaway win',()=>{
  const win=(id,founder)=>({month:1000,winner:{id,founder},outcome:'other'});
  const games=[
    {before:win(4,'First'),after:win(5,'Second')},
    {before:result(500,'both-eliminated'),after:win(201,null)},
    {before:result(12000,'ongoing'),after:win(5,'Second'),followup:{before:win(4,'First')}},
  ];
  games[2].followup.before.month=17000;
  const early=standings(games,1200);
  assert.equal(early.open.before,1);
  assert.equal(early.fallen.before,1);
  assert.equal(early.rebels.after,1);
  const later=standings(games,36000);
  assert.equal(later.open.before,0);
  assert.deepEqual(later.ranked,[{name:'Second',before:0,after:2},{name:'First',before:2,after:0}]);
});
