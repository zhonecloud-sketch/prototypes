import test from 'node:test';
import assert from 'node:assert/strict';
import {mountAnalytics} from '../client/admin-analytics.js';

test('View chart shows date-based history during rollout and uses the Insights record when supplied',async()=>{
  const elements=new Map();
  const element=id=>{
    if(!elements.has(id))elements.set(id,{value:'',valueAsNumber:0,focus(){},scrollIntoView(){}});
    return elements.get(id);
  };
  globalThis.document={getElementById:element,querySelectorAll:()=>[]};
  globalThis.ResizeObserver=class{observe(){}};
  globalThis.window={devicePixelRatio:1};
  const strokes=[];
  const context={scale(){},measureText:()=>({width:25}),fillText(){},beginPath(){},moveTo(){},lineTo(){},setLineDash(){},stroke(){strokes.push(this.strokeStyle);}};
  Object.assign(element('analyticsChart'),{clientWidth:500,clientHeight:250,getContext:()=>context});
  const DAY=86400000,today=20000,start=today*DAY-8*3600000;
  const player={id:'p',username:'Player',createdAt:start,country:null,multiplayer:6,solo:0};
  const history={day:0,count:6,wins:2,losses:3,breakEven:1};
  let playerInsights;
  const analytics=mountAnalytics({esc:String,money:String,run:work=>work(),request:async(_,body)=>({
    player:body.playerId?player:null,playerInsights:body.playerId?playerInsights:undefined,
    registered:[],guests:[],players:[player],totals:{multiplayer:6,solo:0},
    expectedOutcomes:{rounds:5,wins:2,losses:2.5,breakEven:.5},
    winRateDays:[{day:0,rounds:5,actualWins:1,expectedWins:2}],
    today,start,periodDays:1,bucketCount:1,bucketMs:DAY,days:[history],
  })});

  await analytics.load();
  await element('analyticsPlayers').onclick({target:{closest:()=>({dataset:{analyticsPlayer:player.id}})}});
  assert.equal(element('analyticsChartTitle').textContent,'Recorded win rates · Player');
  assert.match(element('analyticsPeriod').textContent,/6 wagered rounds · multiplayer and solo history/);
  assert.match(element('analyticsOutcomes').innerHTML,/Observed wins \/ losses <strong[^>]*>2<\/strong> \/ <strong[^>]*>3<\/strong>/);
  assert.match(element('analyticsOutcomes').innerHTML,/Expected wins \/ losses <strong>2\.00 \/ 2\.50<\/strong>/);
  assert.match(element('analyticsOutcomes').innerHTML,/Odds available for 5 of 6 rounds/);
  assert.match(element('analyticsOutcomes').innerHTML,/Break-even <strong>1<\/strong> observed · 0\.50 expected/);
  assert.equal(element('analyticsChartEmpty').hidden,true);
  assert.match(element('analyticsWinRates').innerHTML,/Actual value <strong>20\.00%<\/strong>/);
  assert.match(element('analyticsWinRates').innerHTML,/Expected value \(EV\) <strong>40\.00%<\/strong>/);
  assert.match(element('analyticsWinRates').innerHTML,/-20\.00 pp/);

  playerInsights={resetAt:start,start,periodDays:1,bucketCount:1,bucketMs:DAY,
    days:[{day:0,source:'replay:archive',count:24,wins:11,losses:13,breakEven:0}],
    winRateDays:{'replay:archive':[{day:0,rounds:24,actualWins:11,expectedWins:336/37}]},
    expectedOutcomes:{'replay:archive':{rounds:24,wins:336/37,losses:552/37,breakEven:0}}};
  strokes.length=0;
  await analytics.load();
  assert.equal(element('analyticsChartTitle').textContent,'Multiplayer Insights · Player');
  assert.match(element('analyticsPeriod').textContent,/Since last reset.*24 wagered rounds/);
  assert.match(element('analyticsOutcomes').innerHTML,/Observed wins \/ losses <strong[^>]*>11<\/strong> \/ <strong[^>]*>13<\/strong>/);
  assert.match(element('analyticsOutcomes').innerHTML,/Expected wins \/ losses <strong>9\.08 \/ 14\.92<\/strong>/);
  assert.doesNotMatch(element('analyticsOutcomes').innerHTML,/Break-even/);
  assert.match(element('analyticsWinRates').innerHTML,/Actual value <strong>45\.83%<\/strong>/);
  assert.match(element('analyticsWinRates').innerHTML,/Expected value \(EV\) <strong>37\.84%<\/strong>/);
  assert.match(element('analyticsWinRates').innerHTML,/\+8\.00 pp/);
  assert.deepEqual(strokes.filter(color=>color!=='#a3915c55'),['#9ad8ba','#d0bb7b']);

  playerInsights={...playerInsights,days:[]};
  await analytics.load();
  assert.equal(element('analyticsChartEmpty').textContent,'No settled wagers since the last reset.');
  assert.equal(element('analyticsChartContent').hidden,true);
});
