import './rust-preload.mjs';
import {Game,createCampaign} from '../mjs/strategy.mjs';
import {aiBattle} from '../mjs/battle.mjs';
import scenarios from '../config/scenarios.json' with {type:'json'};
import terrains from '../config/province-terrain.json' with {type:'json'};
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {browserHost} from './browser-host.mjs';
import {chromium,webkit} from 'playwright';
const host=await browserHost(),{base}=host;
fs.mkdirSync('dist/screenshots',{recursive:true});
try{
 for(const [name,type] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await type.launch();
  try{
   for(const [width,height] of [[320,568],[390,844],[667,375],[844,390],[915,412],[1280,720]]){
    const context=await browser.newContext({viewport:{width,height},
     hasTouch:width<1000,isMobile:width<1000,deviceScaleFactor:width<1000?2:1});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/index.html');
    await page.locator('#launch').waitFor({state:'visible',timeout:30000});
    assert.equal(await page.title(),'A Tale of the Three Kingdoms');
    assert.equal(await page.evaluate(()=>globalThis[Symbol.for('attk.rust.kernel.v1')].kernel_version()),1);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const menu=await page.locator('#newGame').boundingBox();
    assert(menu.x>=0&&menu.y>=0&&menu.x+menu.width<=width&&menu.y+menu.height<=height);
    await page.locator('#newGame').click();
    await page.locator('#setupWizard').waitFor({state:'visible'});
    const next=await page.locator('#wizardNext').boundingBox();
    assert(next.x>=0&&next.y>=0&&next.x+next.width<=width&&next.y+next.height<=height,
     JSON.stringify({browser:name,width,height,next}));
    await page.evaluate(()=>{const body=document.getElementById('wizardBody');body.scrollTop=body.scrollHeight;});
    const pinned=await page.locator('#wizardNext').boundingBox();
    assert.equal(pinned.y,next.y,'BUG-ATTK-01 setup footer remains visible after body scroll');
    await page.locator('#wizardNext').click();
    await page.locator('[data-count="1"]').click();
    await page.locator('#wizardNext').click();
    await page.locator('[data-ruler]:not([disabled])').first().click();
    await page.locator('#wizardNext').click();
    await page.locator('#wizardNext').click();
    await page.locator('#game').waitFor({state:'visible',timeout:30000});
    assert.deepEqual(errors,[]);
    await page.screenshot({path:'dist/screenshots/'+name+'-'+width+'x'+height+'.png'});
    console.log('PASS',name,width+'x'+height,'real WASM boot, pinned setup controls and campaign start');
    await context.close();
   }
   await playtest(browser,base,name);
   await frontierTurn(browser,base,name);
   await portraitBattle(browser,base,name);
  }finally{await browser.close();}
 }
}finally{host.close();}

async function checkTargets(page, selector) {
  const blocked = await page.locator(selector).evaluateAll(nodes => nodes.filter(node => {
    const {x,y,width,height} = node.getBoundingClientRect();
    const hit = document.elementFromPoint(x+width/2, y+height/2);
    return !width || !height || !node.contains(hit);
  }).map(node => node.id || node.textContent));
  assert.deepEqual(blocked, [], 'Controls blocked at ' + JSON.stringify(page.viewportSize()));
}

async function playtest(browser, base, name) {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  const click = selector => page.locator(selector).click();
  const state = () => page.evaluate(() => window.rtk2.state);
  const snap = label => page.screenshot({path:'dist/screenshots/'+name+'-'+label+'.png'});
  await page.goto(base+'/index.html');
  const ordinarySave = JSON.stringify(createCampaign(scenarios[0],[0]));
  await page.evaluate(payload => localStorage.setItem('attk-campaign-v1',payload),ordinarySave);
  await click('#playtestGame');
  assert.equal(await page.locator('.seat').count(), 2);
  assert.equal(await page.locator('[data-ai-ruler] option[value="0"]').count(), 0);
  await click('#addAI');
  await page.selectOption('[data-ai-ruler="2"]','5');
  await page.selectOption('[data-ai-style="2"]','rush');
  await snap('setup');
  const selectHeight = await page.locator('[data-ai-style="0"]').boundingBox();
  assert(selectHeight.height >= 40, 'Phone strategy pickers need full height');
  await page.setViewportSize({width:320,height:568});
  await snap('setup-320');
  await checkTargets(page,'#wizardNext,#wizardBack');
  await click('#wizardNext');
  await page.waitForSelector('#turnAction');
  const fresh = await state();
  assert.deepEqual(fresh.humanRulers,[0]);
  assert.deepEqual(fresh.playtest.players,[{id:1,style:'rush'},{id:2,style:'steady'},{id:5,style:'rush'}]);
  for(const [width,height] of [[320,568],[375,667],[390,844],[568,270],[667,375],[844,390],[768,1024],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(180);
    await snap('turn-'+width);
    await checkTargets(page,'#labButton,#menu,#turnAction,#provinceNavigation button,#world .map-toolbar button:not([hidden]),.province-label');
    assert.equal(await page.locator('.province-label').count(),53);
    assert.equal(await page.locator('#realmMode,#cityMode,#battleMode').count(),0);
    assert(await page.locator('.province-label[data-name]').count()>=6);
    assert.equal(await page.locator('.province-label.selected').getAttribute('data-name'),'Chenliu');
    await click('#provinceNavigation [data-screen="orders"]');
    await page.waitForTimeout(160);
    await snap('orders-'+width);
    await checkTargets(page,'.province-label,#turnAction,#provinceNavigation button');
    await page.locator('[data-command=advice]').scrollIntoViewIfNeeded();
    await checkTargets(page,'[data-command=advice]');
    await click('#provinceNavigation [data-screen="orders"]');
  }
  await page.setViewportSize({width:390,height:844});
  await page.waitForSelector('#world[data-zoom="overview"]');
  await page.waitForTimeout(200);
  const overviewNames=await page.locator('.province-label[data-name]').count();
  await click('#provinceNavigation [data-screen="events"]');
  await checkTargets(page,'.report-card,[data-event-province],#turnAction');
  await snap('report');
  await click('[data-event-province="10"]');
  assert.equal((await state()).selected,10);
  await page.waitForSelector('#world[data-zoom="routes"]');
  await click('#turnInfo');
  await click('#zoomIn');
  await page.waitForTimeout(430);
  assert(await page.locator('.province-label[data-name]').count()>overviewNames);
  await snap('routes');
  await click('#quests');
  assert.equal(await page.locator('[data-quest-city]').count(),12);
  await snap('expeditions');
  await click('[data-quest-city="42"]');
  assert.equal((await state()).selected,42);
  await click('#provinceDetails');
  await page.waitForTimeout(420);
  await snap('province');
  assert.equal(await page.locator('[data-neighbour]').count(),2);
  await click('#mapMode');
  await page.waitForSelector('#mapBack');
  await click('#mapBack');
  await click('#turnInfo');
  assert.equal((await state()).selected,9);
  await click('#routesToggle');
  await checkTargets(page,'#provinceConnections button');
  await click('#routesToggle');
  await click('#provinceNavigation [data-screen="orders"]');
  await click('[data-command=develop]');
  await page.waitForSelector('#confirmOrder');
  await checkTargets(page, '#confirmOrder,#cancelOrder');
  await snap('order-dialog');
  await click('#cancelOrder');
  await click('#labButton');
  await click('[data-remove-ai="2"]');
  await snap('lab');
  await click('[data-lab="compare"]');
  const before = await state();
  await page.setViewportSize({width:320,height:568});
  await page.selectOption('#testMonths','360');
  await click('#runTrials');
  assert.equal(await page.locator('#runTrials').textContent(),'Stop comparison');
  await click('#runTrials');
  assert.match(await page.locator('#trialStatus').textContent(), /Stopped/);
  await page.selectOption('#testMonths','3');
  await checkTargets(page,'#labStep,#labDone,#labPause');
  await page.setViewportSize({width:390,height:844});
  await click('#runTrials');
  await page.waitForSelector('#trialResult tbody');
  assert.equal(await page.locator('#trialResult tbody tr').count(),3);
  assert.deepEqual(await page.locator('#trialResult .form-error').allTextContents(),[]);
  assert.deepEqual(await state(),before);
  await snap('comparison');
  await click('[data-lab="report"]');
  await page.fill('#issue','Check <controls> in portrait');
  await click('#addNote');
  assert.match(await page.locator('#noteList').textContent(),/390×844.*Check <controls>/s);
  const [download] = await Promise.all([page.waitForEvent('download'), click('#exportTest')]);
  const report = JSON.parse(fs.readFileSync(await download.path(),'utf8'));
  assert.equal(report.comparison.rows.length,3);
  assert.deepEqual(report.comparisonStart,before);
  assert.equal(report.campaign.playtest.notes.length,1);
  await click('#labPause');
  await click('#turnAction');
  await click('#advanceMonth');
  const ai = await state();
  assert.equal(ai.player,1);
  assert(ai.paused);
  await click('#labButton');
  await click('#labStep');
  const stepped = await state();
  assert(stepped.paused);
  assert.notEqual(stepped.seed,ai.seed);
  await page.waitForTimeout(400);
  assert.deepEqual(await state(),stepped);
  await click('#menu');
  await click('#exitGame');
  await page.reload();
  await click('#loadGame');
  assert(await page.locator('#loadCheckpoint').isVisible());
  await click('#loadPlaytest');
  assert.deepEqual((await state()).playtest,stepped.playtest);
  await click('#turnAction');
  await page.waitForFunction(() => window.rtk2.state.player !== 1);
  await click('#menu');
  await click('#exitGame');
  await click('#loadGame');
  await page.setInputFiles('#saveFile', {name:'report.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(report))});
  await click('#readSave');
  await page.waitForSelector('#turnAction');
  assert.deepEqual((await state()).playtest,report.campaign.playtest);
  assert.equal((await state()).seed,report.campaign.seed);
  assert.equal(await page.evaluate(() => localStorage.getItem('attk-campaign-v1')),ordinarySave);
  assert.deepEqual(errors,[]);
  console.log('PASS',name,'phone and desktop controls, AI roster, trials, report, paused step and reload');
  await page.close();
}

async function portraitBattle(browser, base, name) {
  const g = new Game(createCampaign(scenarios[0],[0]), {}, structuredClone(terrains));
  Object.assign(g.s.settings, {battleView:'all', sound:false, music:false, messageSpeed:500});
  Object.assign(g.s, {monthlyReview:null, paused:true, speed:500});
  for (const o of g.s.officers) o.ambition = 0;
  g.invade({province:9,target:8,governor:33,officers:[0,34],food:20000});
  const b = g.s.battle;
  g.s.humanRulers = [b.attacker,b.defender];
  while (!(b.side === 'defend' && b.units.every(u => u.placed))) aiBattle(g);
  const page = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true, isMobile:true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const click = selector => page.locator(selector).click();
  await page.addInitScript(data => localStorage.setItem('attk-campaign-v1',data),JSON.stringify(g.s));
  await page.goto(base+'/index.html');
  await click('#loadGame');
  await click('#loadCheckpoint');
  const check = async (label, selector) => {
    await page.waitForFunction(() => !document.querySelector('#toast').classList.contains('show'));
    for (const [width,height] of [[320,568],[390,844],[1440,900]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(180);
      await page.screenshot({path:'dist/screenshots/'+name+'-'+label+'-'+width+'.png'});
      await checkTargets(page, '#battleMenu,.unit-label:visible,'+selector);
      if (label === 'combat') {
        await checkTargets(page, '[data-army-stat],button.army-picture');
        assert.equal(await page.locator('[data-army-stat]').count(),10);
        const aligned = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#battleComparison .army-column')]
            .map(col => [...col.querySelectorAll('span')].map(el => el.getBoundingClientRect().y));
          return rows.every(col => col.every((y, i) => Math.abs(y-rows[0][i]) < 2));
        });
        assert(aligned, 'Army values must align with the correct labels');
      }
    }
    await page.setViewportSize({width:390,height:844});
  };
  const handoff = async () => {
    if(await page.locator('#acceptArmy').isVisible()) await click('#acceptArmy');
  };
  await check('deployment','#battleQuickUnit,#confirmDeployment,#resetDeployment');
  await click('#confirmDeployment');
  await handoff();
  await check('challenge','#offerPersonalCombat,#declinePersonalCombat');
  for (let i=0; i<2; i++) {
    await click('#declinePersonalCombat');
    await handoff();
  }
  await page.waitForSelector('#battleEndTurn');
  await check('combat','[data-battle],#battleEndTurn');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',name,'portrait and desktop deployment, opening challenge and combat orders');
}


async function frontierTurn(browser,base,name){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  const click=selector=>page.locator(selector).click();
  const state=()=>page.evaluate(()=>window.rtk2.state);
  const snap=label=>page.screenshot({path:'dist/screenshots/'+name+'-frontier-'+label+'.png'});
  // Import an existing Ma Teng campaign to cover migration as well as play.
  const g=new Game(createCampaign(scenarios[0],[5]),{},structuredClone(terrains));
  g.s.monthlyReview=null;
  await page.goto(base+'/index.html');
  await click('#loadGame');
  await page.setInputFiles('#saveFile',{name:'campaign.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(g.s))});
  await click('#readSave');
  await page.waitForSelector('#turnAction');
  assert.equal((await state()).provinces.length,53);
  await click('#citySearch');
  await page.fill('#cityQuery','楼兰');
  assert.equal(await page.locator('#cityList [data-city-id]').count(),1);
  await click('[data-city-id="42"]');
  assert.equal((await state()).selected,42);
  await click('#ownedCities');
  assert.equal(await page.locator('#cityList [data-city-id]').count(),1);
  await click('[data-city-id="14"]');
  await click('#turnInfo');
  await page.waitForTimeout(410);
  await snap('map');
  await page.evaluate(()=>{
    const canvas=document.getElementById('scene'), world=document.getElementById('world');
    const oldHeight=world.clientHeight;
    window.afterPanelResize=new Promise(resolve=>{
      const observer=new ResizeObserver(()=>{
        if(world.clientHeight===oldHeight)return;
        observer.disconnect();
        const ctx=canvas.getContext('2d');
        const pixel=ctx.getImageData(canvas.width/2,canvas.height/2,1,1).data;
        resolve(pixel[0]+pixel[1]+pixel[2]>0);
      });
      observer.observe(world);
    });
  });
  await click('#provinceDetails');
  assert(await page.evaluate(()=>window.afterPanelResize),'Map remained painted while opening Details');
  await snap('province');
  await click('#caravan');
  assert.equal(await page.locator('#caravanCity').inputValue(),'43');
  await click('#buyCaravan');
  assert.equal((await state()).provinces[13].gold,g.s.provinces[13].gold-20);
  await click('#provinceNavigation [data-screen="orders"]');
  await click('[data-command=war]');
  assert.deepEqual(await page.locator('#enemyProvince option').evaluateAll(opts=>opts.map(o=>+o.value)),[43]);
  await click('#closeDialog');
  await click('#quests');
  assert.match(await page.locator('[data-quest-city="42"]').textContent(),/2 links/);
  assert.match(await page.locator('[data-quest-city="43"]').textContent(),/Linked to Jincheng/);
  await snap('quests');
  await click('[data-quest-city="43"]');
  await page.waitForTimeout(410);
  assert.match(await page.locator('#provinceName').textContent(),/Yixun/);
  assert(await page.locator('#generalFrame').isVisible());
  await click('#provinceDetails');
  assert.match(await page.locator('.expedition-info').textContent(),/Jincheng → Yixun/);
  await click('#turnInfo');
  await click('#provinceNavigation [data-screen="events"]');
  assert.match(await page.locator('.report-copy').textContent(),/rice from Yixun/);
  await snap('events');
  await click('#reportIndex');
  await click('[data-report="0"]');
  assert.deepEqual(errors,[]);
  console.log('PASS',name,'frontier city search, purchases, invasion list, routes and reports');
  await page.close();
}
