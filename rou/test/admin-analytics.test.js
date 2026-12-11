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
  const DAY=86400000,today=20000,start=today*DAY-8*3600000;
  const player={id:'p',username:'Player',createdAt:start,country:null,multiplayer:6,solo:0};
  const history={day:0,count:6,wins:2,losses:3,breakEven:1};
  let playerInsights;
  const analytics=mountAnalytics({esc:String,money:String,run:work=>work(),request:async(_,body)=>({
    player:body.playerId?player:null,playerInsights:body.playerId?playerInsights:undefined,
    registered:[],guests:[],players:[player],totals:{multiplayer:6,solo:0},
    today,start,periodDays:1,bucketCount:1,bucketMs:DAY,days:[history],
  })});

  await analytics.load();
  await element('analyticsPlayers').onclick({target:{closest:()=>({dataset:{analyticsPlayer:player.id}})}});
  assert.equal(element('analyticsChartTitle').textContent,'Recorded round outcomes · Player');
  assert.match(element('analyticsPeriod').textContent,/6 wagered rounds · multiplayer and solo history/);
  assert.equal(element('analytics-wins').textContent,'2');
  assert.equal(element('analytics-losses').textContent,'3');
  assert.equal(element('analytics-breakEven').textContent,'1');
  assert.equal(element('analyticsChartEmpty').hidden,true);

  playerInsights={resetAt:start,start,periodDays:1,bucketCount:1,bucketMs:DAY,
    days:[{day:0,source:'replay:archive',count:1,wins:1,losses:0,breakEven:0}]};
  await analytics.load();
  assert.equal(element('analyticsChartTitle').textContent,'Multiplayer Insights · Player');
  assert.match(element('analyticsPeriod').textContent,/Since last reset.*1 wagered round/);
  assert.equal(element('analytics-wins').textContent,'1');
  assert.equal(element('analytics-losses').textContent,'0');

  playerInsights={...playerInsights,days:[]};
  await analytics.load();
  assert.equal(element('analyticsChartEmpty').textContent,'No settled wagers since the last reset.');
  assert.equal(element('analyticsChartContent').hidden,true);
});
