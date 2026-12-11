import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {analyse,MODEL} from '../client/insights-model.js';
import {roundOutcomeChart} from '../client/round-outcomes.js';

const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('table effects follow the visible betting area in short and rotated views',()=>{
  const source=index.match(/^function tableResultVisible\(\)\{[\s\S]*?^\}/m)[0];
  const view={top:0,bottom:300,height:300,left:0,right:400,width:400};
  for(const mode of ['table','table-rotated','table-with-wheel-in-view','wheel','between-pages','moving','native-scroll','account','menu','statistics','dialog','hidden']){
    const table=mode==='wheel'?{top:-700,bottom:20,height:720}:mode==='between-pages'?{top:320,bottom:1040,height:720}:{top:55,bottom:775,height:720};
    if(mode==='table-rotated')Object.assign(table,{top:-660,bottom:-20,left:-300,right:360,width:660});
    const run=vm.runInNewContext(source+';tableResultVisible',{
      scrollTween:mode==='moving',lastGameScroll:mode==='native-scroll'?150:0,performance:{now:()=>200},
      scrollHost:()=>({getBoundingClientRect:()=>view}),state:{active:true},
      document:{hidden:mode==='hidden',documentElement:{classList:{contains:c=>c==='account-open'?mode==='account':mode==='table-rotated'}},querySelector:()=>mode==='dialog'},
      $:id=>id==='bettingView'?{getBoundingClientRect:()=>table}:{classList:{contains:c=>c==='hide'?mode==='menu':mode==='statistics'}}
    });
    assert.equal(run(),mode.startsWith('table'),mode);
  }
});
test('high-refresh displays respect wheel budgets and covered pages do not render',()=>{
  const frame=index.match(/^function frame\(t\).*$/m)[0];
  const presentation=index.match(/^function wheelPresentation\(\).*$/m)[0];
  for(const [mode,limit] of [['preview',121],['full',301],['menu',0],['account',0],['statistics',0],['dialog',0],['hidden',0]]){
    let renders=0,ticks=0;
    const context={state:{active:true,round:{}},document:{hidden:mode==='hidden',documentElement:{classList:{contains:()=>mode==='account'}},querySelector:()=>mode==='dialog'},
      $:()=>({classList:{contains:c=>c==='hide'?mode==='menu':mode==='statistics'}}),wheelVisible:mode==='full',previewVisible:true,
      engine:{setPresentation(){},update(){renders++;}},lastRender:0,scrollTween:null,tableResults:null,rafHandle:0,requestAnimationFrame(){},tick(){ticks++;}};
    const run=vm.runInNewContext(presentation+'\n'+frame+';frame',context);
    for(let t=0;t<=5000;t+=1000/240)run(t);
    assert.ok(renders<=limit,`${mode}: ${renders} renders`);
    if(limit)assert.ok(renders>=limit-3,`${mode}: animation must keep moving`);
    assert.equal(ticks,0,'animation must not start a second UI update loop');
  }
});

const wheelSizing=index.match(/^ hideFullFrame\(\)\{[\s\S]*?(?=^ angleAt)/m)[0];
test('solo and multiplayer use the same partial wheel crop on desktop and mobile',()=>{
  let rotated=false,phone=false,ratio=2,size,crop;
  const preview={width:240,height:110},state={user:{type:'multiplayer'}};
  const Wheel=vm.runInNewContext('(class {'+wheelSizing+'})',{
    $:()=>({getBoundingClientRect:()=>rotated?{width:preview.height,height:preview.width}:preview}),
    document:{documentElement:{classList:{contains:name=>name==='phone-layout'?phone:rotated}}},
    devicePixelRatio:3,TAU:Math.PI*2,state
  });
  const wheel=Object.assign(new Wheel(),{
    presentation:'preview',canvas:{parentElement:{clientWidth:1000,clientHeight:600}},
    camera:{position:{set(){}},lookAt(){},updateProjectionMatrix(){},updateMatrixWorld(){}},
    previewCamera:{copy(){},setViewOffset(...bounds){crop=bounds;}},
    renderer:{setDrawingBufferSize(width,height,pixelRatio){size=[width,height];ratio=pixelRatio;}},
    T:{Vector3:class{constructor(x,y,z){this.x=x/5;this.y=z/5;}project(){return this;}}}
  });
  for(rotated of [false,true]){
    wheel.resize();
    assert.equal(wheel.renderPreview,true);
    assert.deepEqual(size,[720,330]);
    assert.equal(ratio,1);
    assert.deepEqual(crop.slice(0,2),[1000,600]);
    assert.ok(crop[4]<1000);
    assert.ok(Math.abs(crop[5]-crop[4]*330/720)<1e-9);
  }
  for(const [mobile,portrait,height] of [[false,false,60],[true,false,60],[true,true,220]]){
    phone=mobile;rotated=portrait;preview.height=height;
    state.user.type='guest';wheel.resize();const soloCrop=crop.slice();
    state.user.type='multiplayer';wheel.resize();
    assert.deepEqual(crop,soloCrop);
    assert.deepEqual(size,[720,height*3]);
    assert.ok(crop[3]+crop[5]<546,'the near edge stays outside the preview');
  }
  wheel.setPresentation('full');
  assert.equal(wheel.renderPreview,false);
  assert.deepEqual(size,[1000,600]);
  assert.equal(ratio,2);
});

test('the stage reveals a full-size frame and never displays the shared preview buffer',()=>{
  const update=index.match(/^ update\(timeMs,r,copyPreview=false\)\{[\s\S]*?^ \}/m)[0];
  const Wheel=vm.runInNewContext('(class {'+wheelSizing+update+'})',{
    clamp:(n,min,max)=>Math.min(max,Math.max(min,n)),audioAction(){}
  });
  const calls=[],camera={},previewCamera={};
  const wheel=Object.assign(new Wheel(),{camera,previewCamera,lastTime:0,ball:{},ballGlow:{},rotor:{rotation:{}},pocketMaterials:[],deflectors:[],
    fullSize:{width:1096,height:363,ratio:2},previewSize:{width:468,height:95,ratio:1},previewCrop:{},
    canvas:{classList:{add:()=>calls.push('reveal'),remove:()=>calls.push('hide')}},
    angleAt:()=>0,visualTime:()=>0,
    renderer:{
      setDrawingBufferSize:(...size)=>calls.push(size),
      render:(_,view)=>calls.push(view===previewCamera?'preview':'full'),
      getContext:()=>({isContextLost:()=>false})
    }
  });
  assert.match(index,/#wheelCanvas:not\(\.wheel-frame-ready\)\{visibility:hidden\}/);
  wheel.setPresentation('preview');
  wheel.update(42,null);
  wheel.setPresentation('full');
  wheel.configureDrawingBuffer();
  assert.deepEqual(calls,[[468,95,1],'preview',[1096,363,2]]);
  wheel.update(59,null);
  wheel.update(76,null);
  wheel.setPresentation('preview');
  assert.deepEqual(calls,[[468,95,1],'preview',[1096,363,2],'full','reveal','full','hide',[468,95,1]]);
});

function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
test('a pending poll never blocks a wager or overwrites its confirmed result',async()=>{
  const source=readFileSync(new URL('../client/multiplayer.js',import.meta.url),'utf8').replace(/^import .*\r?\n/,'').replaceAll('export ','');
  const pending=deferred(),wager=deferred(),received=[];let signal;
  const create=vm.runInNewContext(source+';createMultiplayer',{
    account:{player:{id:'p'}},crypto,Date,AbortController,setInterval:()=>1,clearInterval(){},
    accountRequest(action,body,headers,options){
      if(action==='room-poll'){signal=options.signal;return pending.promise;}
      if(action==='room-bet')return wager.promise;
      return Promise.resolve({room:'joined',player:{}});
    }
  });
  const multi=create({received:r=>received.push(r),error:e=>assert.fail(e),updated(){}});
  await multi.join();const poll=multi.poll();
  assert.equal(multi.busy,false,'refreshes must leave betting available');
  const bet=multi.bet('add',[{id:'red',amount:25}],10,1);
  assert.equal(signal.aborted,true);assert.equal(multi.busy,true);
  wager.resolve({room:'confirmed',player:{}});await bet;
  pending.resolve({room:'old poll',player:{}});await poll;
  assert.deepEqual(received,['joined','confirmed']);assert.equal(multi.busy,false);
});

test('cancelled responses cannot publish stale account balances',async()=>{
  const source=readFileSync(new URL('../client/account-api.js',import.meta.url),'utf8').replaceAll('export ','');
  const json=deferred();let notifications=0;
  const api=vm.runInNewContext(source+';({account,accountRequest})',{
    location:{hostname:'localhost',origin:'http://localhost'},sessionStorage:{getItem:()=>null,setItem(){}},
    crypto,AbortSignal,DOMException,CustomEvent:class{},document:{dispatchEvent(){notifications++;}},
    fetch:async()=>({ok:true,json:()=>json.promise})
  });
  const controller=new AbortController(),request=api.accountRequest('room-poll',{},{},{signal:controller.signal});
  await Promise.resolve();controller.abort();json.resolve({player:{id:'p',balance:1}});
  await assert.rejects(request,{name:'AbortError'});
  assert.equal(api.account.player,null);assert.equal(notifications,0);
});

test('Insights reuses unchanged analysis but recalculates filters and a reset epoch',async()=>{
  const source=readFileSync(new URL('../client/server-insights.js',import.meta.url),'utf8').replace(/^import .*\r?\n/gm,'').replaceAll('export ','').replaceAll('import.meta.url',"'https://example.test/client/server-insights.js'");
  const jobs=[],workers=[],player={id:'p',profile:{epoch:'first',insightsUntil:0}};
  const create=vm.runInNewContext(source+';createServerInsights',{
    account:{player},MODEL,INSIGHTS_PASS:{cents:490},roundOutcomeChart,URL,Date,Intl,setTimeout,clearTimeout,
    document:{documentElement:{classList:{contains:()=>true}},addEventListener(){}},
    Worker:class{constructor(){workers.push(this);}postMessage(data){jobs.push(data);}},
    accountRequest:async()=>({records:[],cursor:0,until:0,premium:false,resetAt:300001})
  });
  const content={isConnected:true,innerHTML:'',querySelector:()=>null};
  const root={innerHTML:'',querySelector:selector=>selector==='[data-insight-content]'?content:{}},insights=create();
  insights.open(root);await new Promise(setImmediate);assert.equal(jobs.length,1);
  workers[0].onmessage({data:{id:jobs[0].id,result:analyse([])}});
  assert.match(content.innerHTML,/Your record starts with a settled bet/);
  insights.close();insights.open(root);await new Promise(setImmediate);
  assert.equal(jobs.length,1,'opening the same record must reuse its analysis');
  insights.change({target:{matches:s=>s==='[data-insight-mode]',value:'snapshot'}});
  assert.equal(jobs.length,2);assert.equal(jobs[1].options.alpha,MODEL.alpha);
  insights.close();player.profile.epoch='second';insights.open(root);await new Promise(setImmediate);
  assert.equal(jobs.length,3);assert.equal(jobs[2].epoch,'second');insights.close();
});
