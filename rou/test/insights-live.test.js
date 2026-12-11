import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {MODEL,analyse} from '../client/insights-model.js';
import {serverRecords} from '../client/server-records.js';
import {roundOutcomeChart} from '../client/round-outcomes.js';

function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
const flush=()=>new Promise(setImmediate);
const record=i=>({roundId:i,roomId:1,sourceId:'server-rng',drawKey:`server:1:${i}`,number:1,bets:[{id:'red',amount:25,nums:[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36],gross:2}],stake:25,returned:50,net:25,settledAt:i*30000+27000});
function harness(request){
  const source=readFileSync(new URL('../client/server-insights.js',import.meta.url),'utf8').replace(/^import .*\r?\n/gm,'').replaceAll('export ','').replaceAll('import.meta.url',"'https://example.test/client/server-insights.js'");
  const events=new Map(),timers=new Map(),jobs=[];let timerId=0;
  const player={id:'p',username:'TestPlayer',profile:{epoch:'e',insightsUntil:0,game:{wager:null}}};
  const node=()=>({textContent:'',hidden:true,disabled:false,classList:{toggle(){}},setAttribute(){},focus(){}});
  const message=node(),feedback=node(),prompt=node(),trigger=node(),confirm=node(),cancel=node();
  const content={isConnected:true,innerHTML:'',querySelector:()=>message};
  const elements={'data-insight-content':content,'data-insight-reset':trigger,
    'data-insight-reset-prompt':prompt,'data-insight-confirm':confirm,'data-insight-cancel':cancel,'data-insight-reset-feedback':feedback};
  let markup='';
  const root={get innerHTML(){return markup+content.innerHTML;},set innerHTML(value){markup=value;content.innerHTML='';},
    querySelector:selector=>elements[selector.slice(1,-1)]};
  const document={hidden:false,documentElement:{classList:{contains:()=>true}},addEventListener:(name,fn)=>events.set(name,fn)};
  const create=vm.runInNewContext(source+';createServerInsights',{
    account:{player},MODEL,INSIGHTS_PASS:{cents:490},roundOutcomeChart,URL,Date,Intl,document,
    setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id),
    Worker:class{postMessage(data){jobs.push(data);queueMicrotask(()=>this.onmessage({data:{id:data.id,result:analyse(serverRecords(data.records,data.owner,data.epoch),data.options)}}));}},
    accountRequest:request
  });
  const insights=create();
  return {insights,root,player,jobs,timers,document,message,prompt,feedback,confirm,
    click(name){return insights.click({target:{closest:()=>({hasAttribute:attr=>attr==='data-insight-'+name})}});},
    changed(i){player.profile.game.wager={record:{roundId:i,roomId:1}};events.get('atelier-account')();},
    visible(){events.get('visibilitychange')?.();}
  };
}
const page=(records,extra={})=>({records,cursor:records.length?records.at(-1).roundId:0,until:records.length?records.at(-1).roundId:0,premium:false,resetAt:1,nextCursor:null,...extra});

test('the chart is available without an Insights pass',async()=>{
  const h=harness(async()=>page([record(1)]));
  h.insights.open(h.root);await flush();
  assert.match(h.root.innerHTML,/aria-label="Cumulative wins, losses and break-even rounds"/);
  assert.match(h.root.innerHTML,/<polyline points="32,160 752,16"/);
  assert.doesNotMatch(h.root.innerHTML,/data-buy-pack|data-insight-report/);
  h.insights.close();
});

test('a very large difference stays descriptive until the alert checks pass',async()=>{
  for(const [n,wins,confirmed] of [[10,7,false],[500,300,true],[500,190,true]]){
    const records=Array.from({length:n},(_,i)=>({...record(i+1),number:i<wins?1:2,returned:i<wins?50:0,net:i<wins?25:-25}));
    const h=harness(async()=>page(records));
    h.insights.open(h.root);await flush();
    assert.match(h.root.innerHTML,/<strong>Very large difference:<\/strong>/);
    assert.ok(h.root.innerHTML.includes(`This estimate assumes the current ${(Math.abs(wins/n-18/37)*100).toFixed(2)}-point gap holds.`));
    if(confirmed)assert.match(h.root.innerHTML,/The sample-size and statistical checks also pass for this record/);
    else{
      assert.match(h.root.innerHTML,/Not enough rounds to tell yet/);
      assert.match(h.root.innerHTML,/There aren’t enough rounds to raise an alert yet/);
      assert.doesNotMatch(h.root.innerHTML,/class="club-verdict (advantage|inverted)"/);
    }
    h.insights.close();
  }
});

test('a settlement arriving during a record download is fetched before Insights goes idle',async()=>{
  const initial=deferred(),calls=[];
  const h=harness((action,body)=>{calls.push(body);return calls.length===1?initial.promise:Promise.resolve(page([record(2)],{cursor:2,until:2}));});
  h.insights.open(h.root);h.changed(2);
  initial.resolve(page([record(1)]));await flush();await flush();
  assert.equal(calls.length,2,'the settlement notification must queue a fresh snapshot');
  assert.equal(calls[1].cursor,1);assert.equal('until' in calls[1],false,'do not reuse the completed snapshot ceiling');
  assert.equal(h.jobs.at(-1).records.length,2);assert.match(h.root.innerHTML,/2 settled wagered rounds/);
  h.insights.close();
});

test('visible Insights periodically checks new records without rerunning unchanged analysis',async()=>{
  let calls=0;const h=harness(async()=>{calls++;return page(calls===1?[record(1)]:calls===3?[record(2)]:[],{cursor:calls<3?1:2,until:calls<3?1:2});});
  h.insights.open(h.root);await flush();assert.equal(h.jobs.length,1);
  assert.equal(h.timers.size,1,'an open report must have a bounded refresh fallback');
  let [id,timer]=[...h.timers][0];h.timers.delete(id);timer.fn();await flush();
  assert.equal(calls,2);assert.equal(h.jobs.length,1,'unchanged records must keep the cached worker result');
  [id,timer]=[...h.timers][0];h.timers.delete(id);timer.fn();await flush();
  assert.equal(h.jobs.length,2);assert.equal(h.jobs[1].records.length,2);
  h.document.hidden=true;[id,timer]=[...h.timers][0];h.timers.delete(id);timer.fn();await flush();
  assert.equal(calls,3,'a hidden tab must not poll the record endpoint');
  h.changed(3);await flush();assert.equal(calls,3,'settlement events must also respect hidden tabs');
  h.document.hidden=false;h.visible();await flush();assert.equal(calls,4);assert.equal(h.jobs.length,2);
  h.insights.close();assert.equal(h.timers.size,0);
});

test('settlements during pagination start one fresh snapshot after the original snapshot completes',async()=>{
  const second=deferred(),calls=[];
  const h=harness(async(action,body)=>{calls.push(body);if(calls.length===1)return page([record(1),record(2)],{cursor:2,until:3,nextCursor:2});if(calls.length===2)return second.promise;return page([record(4)],{cursor:4,until:4});});
  h.insights.open(h.root);await flush();assert.equal(calls.length,2);h.changed(3);h.changed(4);
  second.resolve(page([record(3)],{cursor:3,until:3}));await flush();await flush();
  assert.equal(calls.length,3);assert.equal(calls[1].until,3);
  assert.equal(calls[2].cursor,3);assert.equal('until' in calls[2],false);
  assert.deepEqual(Array.from(h.jobs.at(-1).records,r=>r.roundId),[1,2,3,4]);h.insights.close();
});

test('resetting during a download cannot publish records from the old epoch',async()=>{
  const old=deferred(),calls=[];
  const h=harness(async(action,body)=>{calls.push(body);return calls.length===1?old.promise:page([],{cursor:0,until:0});});
  h.insights.open(h.root);h.player.profile.epoch='new';h.changed(0);old.resolve(page([record(1)]));
  await flush();await flush();assert.equal(calls.length,2);assert.equal(calls[1].epoch,'new');
  assert.equal(calls[1].cursor,0);assert.equal(h.jobs.length,1);assert.equal(h.jobs[0].epoch,'new');
  assert.equal(h.jobs[0].records.length,0);h.insights.close();
});

test('the reset is available during loading, needs confirmation and clears the current report once',async()=>{
  const old=deferred(),reset=deferred(),calls=[];
  const h=harness((action,body)=>{
    calls.push({action,body});
    if(action==='reset-insights')return reset.promise;
    return body.epoch==='e'?old.promise:Promise.resolve(page([]));
  });
  h.insights.open(h.root);
  assert.match(h.root.innerHTML,/Reset Insights record…/);
  await h.click('reset');assert.equal(h.prompt.hidden,false);
  await h.click('cancel');assert.equal(h.prompt.hidden,true);
  assert.equal(calls.length,1);
  await h.click('reset');const action=h.click('confirm');
  assert.equal(h.confirm.disabled,true);
  await h.click('confirm');assert.equal(calls.filter(c=>c.action==='reset-insights').length,1);
  h.player.profile.epoch='new';h.changed(0);
  reset.resolve({});await action;
  old.resolve(page([record(1)]));await flush();
  assert.equal(h.prompt.hidden,true);assert.equal(h.confirm.disabled,false);
  assert.equal(h.feedback.textContent,'Insights record reset.');
  assert.deepEqual(calls.map(c=>c.action),['insights-records','reset-insights','insights-records']);
  assert.equal(calls[2].body.epoch,'new');
  assert.equal(h.jobs.length,1);assert.equal(h.jobs[0].records.length,0);
  h.insights.close();
});

test('the first Live Replay wagers after reset show their actual 14-pocket profile without reloading',async()=>{
  const sourceId='replay:saved-feed';
  const bets=[
    {id:'dozen1',amount:100,nums:Array.from({length:12},(_,i)=>i+1),gross:3},
    {id:'n:13',amount:5,nums:[13],gross:36},
    {id:'n:14',amount:5,nums:[14],gross:36},
  ];
  let records=[record(1)];
  const h=harness(async(action)=>{
    if(action==='reset-insights'){
      records=[];
      h.player.profile.epoch='new';
      h.changed(0);
      return {};
    }
    return page(records);
  });
  h.insights.open(h.root);await flush();
  assert.match(h.root.innerHTML,/18\/37 profitable pockets · 1 rounds/);
  await h.click('reset');await h.click('confirm');await flush();
  assert.match(h.root.innerHTML,/data-insight-cohort disabled/);
  assert.doesNotMatch(h.root.innerHTML,/18\/37 profitable pockets/);
  records=[
    {...record(2),sourceId,drawKey:sourceId+':2',bets,stake:110,number:1,returned:300,net:190},
    {...record(3),sourceId,drawKey:sourceId+':3',bets,stake:110,number:13,returned:180,net:70},
  ];
  h.changed(3);await flush();
  assert.equal(h.jobs.at(-1).options.sourceId,sourceId);
  assert.match(h.root.innerHTML,/14\/37 profitable pockets · 2 rounds/);
  assert.doesNotMatch(h.root.innerHTML,/18\/37 profitable pockets/);
  assert.match(h.root.innerHTML,/2 settled wagered rounds in this source/);
  h.insights.close();
});

test('a pending wager leaves the reset confirmation open and lets the player retry',async()=>{
  const h=harness(async action=>{
    if(action==='reset-insights')throw Error('Wait for your accepted wager to settle before resetting Insights.');
    return page([record(1)]);
  });
  h.insights.open(h.root);await flush();
  await h.click('reset');await h.click('confirm');
  assert.match(h.feedback.textContent,/Wait for your accepted wager to settle/);
  assert.equal(h.prompt.hidden,false);assert.equal(h.confirm.disabled,false);
  assert.match(h.root.innerHTML,/1 settled wagered rounds/);
  h.insights.close();
});

test('a rate-limited refresh backs off even when another settlement is queued',async()=>{
  const response=deferred();let calls=0;
  const h=harness(()=>{calls++;return response.promise;});h.insights.open(h.root);h.changed(1);
  response.resolve(Promise.reject(Error('Too many attempts. Please wait.')));await flush();
  assert.equal(calls,1);assert.equal([...h.timers.values()][0].ms,60000);
  h.changed(2);h.visible();await flush();assert.equal(calls,1,'new events cannot bypass the backoff');h.insights.close();
});
