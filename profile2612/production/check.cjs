const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const yaml=require('../../lib/js-yaml/js-yaml.js');
const url='http://127.0.0.1:8612/profile2612/';
const data=fs.readFileSync('profile.yaml','utf8');
const source=yaml.load(fs.readFileSync('../profile2609/profile.yaml','utf8'));
const records=yaml.load(data);
assert.deepEqual(records.work.map(w=>[w.id,w.start,w.end,w.company,w.position]),
  source.work.map(w=>[w.id,w.start,w.end,w.company,w.position]));
assert.deepEqual(records.education,source.education);
const keys=Object.keys(records.achievements);
assert.equal(keys.length,12);
assert.deepEqual(records.signatureValues.flatMap(s=>s.results).sort(),keys.sort());
for(const r of [...records.work,...Object.values(records.achievements)])
  for(const key of r.results||r.related||[]) assert.ok(keys.includes(key));

const sizes=[[280,653],[320,568],[360,640],[375,667],[390,844],[412,915],
  [430,932],[568,320],[844,390],[768,1024],[1366,768]];
const times=[.01,2.7,5,8,11,16,20,24,27.48,31.2,36,40.4,42.7,48,52,56,61,65,69,71.98];
const names={2.7:'portrait',8:'optics',16:'colour',24:'tearing',31.2:'driver',
  42.7:'tests',48:'continental',52:'intel',56:'coaching',65:'connections'};
const errors=[];
const cues=JSON.parse(fs.readFileSync('media/cues.json','utf8'));
assert.equal(cues.length,11);
for(const [i,[a,b,s]] of cues.entries()) {
  assert.ok(s&&a<b&&b<72&&a>=(i?cues[i-1][1]:0));
}
function watch(p) {
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
}
async function ready(p) {
  await p.goto(url,{waitUntil:'networkidle'});
  await p.waitForSelector('#film[data-act]',{timeout:15000});
  await p.evaluate(()=>document.fonts.ready);
}
async function jump(p,t) {
  await p.evaluate(async t=>{
    const slider=document.querySelector('#seek');
    slider.value=t;slider.dispatchEvent(new Event('input'));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  },t);
}
const still=async (p,name)=>{
  if(process.argv[2]) await p.screenshot({path:path.join(process.argv[2],name+'.jpg'),quality:94});
};
const wait=(p,ms=975)=>p.waitForTimeout(ms);
const paused=p=>p.getAttribute('#play','aria-label');
const time=p=>p.inputValue('#seek');
async function sceneState(p) {
  return p.evaluate(async()=>{
    const {scene,view}=await import('./film/models/set.js');
    const matrices=[view.matrixWorld.toArray(),view.projectionMatrix.toArray()];
    scene.traverseVisible(o=>matrices.push(o.matrixWorld.toArray()));
    return matrices;
  });
}
async function pixelError(a,b) {
  const [before,after]=await Promise.all([a,b].map(img=>sharp(img).raw().toBuffer()));
  assert.equal(before.length,after.length);
  let diff=0;
  for(let i=0;i<before.length;i++) diff+=Math.abs(before[i]-after[i]);
  return diff/before.length;
}
async function inspect(p) {
  return p.evaluate(()=>{
    const issues=[];
    const $=s=>document.querySelector(s);
    const box=s=>$(s).getBoundingClientRect();
    const open=$('dialog[open]');
    const scope=open||$('#film');
    if(document.documentElement.scrollWidth>innerWidth||
       document.documentElement.scrollHeight>innerHeight) issues.push('page overflow');
    const controls=[...scope.querySelectorAll('button, a, summary, input[type=range], label:has(input[type=checkbox])')]
      .filter(el=>el.getClientRects().length && !el.closest('details:not([open]) > :not(summary)'));
    const rects=controls.map(el=>el.getBoundingClientRect());
    const visible=controls.map((el,i)=>{
      const clip=el.closest('article, section')?.getBoundingClientRect();
      const r=rects[i];
      return clip?{left:r.left,right:r.right,top:Math.max(r.top,clip.top),
        bottom:Math.min(r.bottom,clip.bottom)}:r;
    });
    for(const [k,b] of rects.entries()) {
      const id=controls[k].id||controls[k].textContent.trim();
      if(b.width<43.9||b.height<43.9||b.left<-.5||b.right>innerWidth+.5)issues.push('target '+id);
      for(let j=k+1;j<rects.length;j++) {
        const c=visible[j],v=visible[k];
        if(Math.min(v.right,c.right)-Math.max(v.left,c.left)>.5&&
           Math.min(v.bottom,c.bottom)-Math.max(v.top,c.top)>.5)
          issues.push(id+' overlaps '+(controls[j].id||controls[j].textContent.trim()));
      }
    }
    if(!open) {
      for(const selector of ['h1','#message','#caption','#topic','footer','#stage']) {
        const b=box(selector);
        if(b.top<-.5||b.bottom>innerHeight+.5||b.left<-.5||b.right>innerWidth+.5)
          issues.push(selector+' clipped');
      }
      if(box('#message').bottom>box('#seek').top+.5) issues.push('footer');
      if(!$('#tag').hidden&&!$('#caption').hidden && box('#caption').bottom>box('#tag').top &&
        box('#caption').top<box('#tag').bottom && box('#caption').left<box('#tag').right)
          issues.push('caption crosses annotation');
    } else {
      for(const el of open.querySelectorAll('article, section, p, summary, nav')) {
        if(el.scrollWidth>el.clientWidth+1) issues.push('reader overflow '+el.tagName);
      }
    }
    return [...new Set(issues)];
  });
}
async function check(browser) {
  const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
  await p.addInitScript(()=>{
    const active=new Map();
    const api=AudioBufferSourceNode.prototype;
    const {start,stop}=api;
    api.start=function(t,offset) {active.set(this,offset);return start.call(this,t,offset)};
    api.stop=function() {active.delete(this);return stop.call(this)};
    window.offsets=()=>Array.from(active.values());
  });
  watch(p);
  await ready(p);
  assert.equal(await paused(p),'Pause');
  await p.click('#play');
  const failures=[];
  for(const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    for(const t of times) {
      await jump(p,t);
      const issues=await inspect(p);
      if(issues.length) failures.push({width,t,issues});
      if(width===390&&names[t])await still(p,names[t]);
      if(width===280&&(t===8||t===16))await still(p,'narrow-'+names[t]);
      if(width===320&&t===56)await still(p,'short-coaching');
    }
    await p.click('#menu');
    const menu=await inspect(p);
    if(menu.length)failures.push({width,menu});
    await p.click('#dismiss');
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.waitForSelector('#reader[open]');
    await p.waitForSelector('article h2');
    await wait(p,120);
    for(const id of ['career','education','contact','colour','tearing']) {
      await p.evaluate(async id=>{await (await import('./js/reader.js')).read(id)},id);
      if(id==='career') {
        assert.equal(await p.locator('article details').count(),10);
        await p.evaluate(()=>document.querySelectorAll('details').forEach(el=>el.open=true));
      }
      const issues=await inspect(p);
      if(issues.length) failures.push({width,id,issues});
    }
    await p.click('#close');
    await p.waitForSelector('#reader',{state:'hidden'});
    await p.emulateMedia({reducedMotion:'no-preference'});
  }
  console.log('Layouts',sizes.length*times.length,'reader pages',sizes.length*5,'menus',sizes.length,
    'problems',failures.length,JSON.stringify(failures.slice(0,15)));
  await p.setViewportSize({width:390,height:844});
  await p.click('#sound');
  await p.waitForSelector('#sound[aria-pressed=true]',{timeout:10000});
  for(const [a,b,text] of cues) {
    await jump(p,(a+b)/2);
    assert.equal(await p.innerText('#caption'),text);
  }
  await transport(p);
  for(const seconds of [8.25,10.873,16.256,23.428,48.37,50.314,59.6]) {
    await jump(p,seconds);
    const before=await time(p);
    const transforms=await sceneState(p);
    const pixels=await p.locator('#art').screenshot();
    await p.click('#explore');
    await wait(p);
    if(seconds===16.256||seconds===23.428) {
      await p.click('.steps button:nth-child(2)');await wait(p,240);
      await p.click('.steps button:nth-child(2)');
      assert.ok(Number((await p.locator('.lab output').textContent()).split(' ')[1])>0);
      await p.click('.modes button:nth-child(2)');await p.click('.modes button:nth-child(3)');
      await p.click('.steps button:nth-child(3)');
      await p.click('.modes button:nth-child(4)');
      assert.equal(await p.locator('.modes button:first-child').getAttribute('aria-pressed'),'false');
    }
    if(seconds===48.37||seconds===50.314)
      assert.match(await p.locator('article h2').textContent(),seconds===48.37?/Customer/:/Logged/);
    await p.keyboard.press('Escape');await wait(p);
    assert.equal(await time(p),before);
    assert.equal(await paused(p),'Resume');
    const restored=await sceneState(p);
    assert.ok(JSON.stringify(transforms)===JSON.stringify(restored),'camera or object changed at '+before);
    const diff=await pixelError(pixels,await p.locator('#art').screenshot());
    console.log('Exact return',before,transforms.length,'matrices, mean pixel delta',diff.toFixed(6));
    assert.ok(diff<.02);
  }
  await p.click('#explore');await wait(p);await p.click('#resume');await wait(p,1320);
  assert.ok(+await time(p)>59.6);
  await p.click('#play');
  await p.evaluate(()=>{
    for(let i=0;i<50;i++)document.querySelector('#next').click();
    for(let i=0;i<150;i++){
      const slider=document.querySelector('#seek');slider.value=(i*71.37)%72;
      slider.dispatchEvent(new Event('input'));
    }
  });
  await wait(p,130);
  console.log('Rapid controls',await time(p));
  await p.click('#play');
  await wait(p,230);
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const held=await time(p);
  await wait(p,560);
  assert.equal(held,await time(p));
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  await wait(p,230);
  const delta=+await time(p)-Number(held);
  assert.ok(delta>0&&delta<.47);
  console.log('Visibility simulation resumed',delta);
  const canvas=p.locator('#stage canvas');
  await canvas.evaluate(el=>{
    window.loss=el.getContext('webgl2').getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  });
  await p.waitForSelector('#play[aria-label=Resume]');
  await canvas.evaluate(el=>new Promise(resolve=>{
    el.addEventListener('webglcontextrestored',()=>resolve(),{once:true});
    window.loss.restoreContext();
  }));
  await jump(p,8);
  await wait(p,250);
  assert.ok(await canvas.evaluate(el=>!el.getContext('webgl2').isContextLost()));
  console.log('Context restored');
  await p.close();
  console.log('Browser errors',errors);
  assert.equal(errors.length,0);
  assert.equal(failures.length,0);
}

async function transport(p) {
  const session=await p.context().newCDPSession(p);
  async function swipe(x,y,u,v) {
    // A one-frame swipe would register as a high-speed fling.
    const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await touch('touchStart',[{x,y}]);
    for(let i=1;i<=8;i++) {
      const f=1-(1-i/8)**2;
      await touch('touchMove',[{x:x+(u-x)*f,y:y+(v-y)*f}]);
      await wait(p,24);
    }
    await wait(p,115);
    await touch('touchEnd',[]);
    await wait(p,115);
  }
  await jump(p,8);
  await swipe(296,218,77,218);
  assert.equal(await time(p),'12');
  await swipe(77,218,296,218);
  assert.equal(await time(p),'6');
  const state=await sceneState(p);
  await p.tap('#turnLeft');await wait(p,100);
  assert.ok(JSON.stringify(state)!==JSON.stringify(await sceneState(p)),'view did not turn');
  await p.tap('#turnRight');
  await swipe(180,374,180,148);await wait(p);
  assert.ok(await p.isVisible('#reader'));
  await p.evaluate(()=>document.querySelector('article').scrollTop=0);
  await swipe(119,290,119,460);await wait(p);
  assert.ok(!await p.isVisible('#reader'));
  await p.touchscreen.tap(192,231);
  await p.waitForSelector('#reader[open]');
  await wait(p);
  await p.click('#close');await wait(p);
  await p.click('#menu');
  await p.click('#chapters button:nth-child(8)');
  assert.equal(await time(p),'55');
  await p.focus('#seek');await p.keyboard.press('ArrowRight');
  assert.equal(await time(p),'55.033');
  await p.keyboard.press('ArrowLeft');
  assert.equal(await time(p),'55');
  const slider=await p.locator('#seek').boundingBox();
  const drag=async f=>p.mouse.move(slider.x+slider.width*f,slider.y+slider.height/2,{steps:8});
  await drag(.72);await p.mouse.down();await drag(.24);
  assert.ok(+await time(p)<22);
  await drag(.86);await p.mouse.up();
  assert.ok(+await time(p)>56);
  await p.click('#play');
  for(const t of [56.857,8.05,22.98]) {
    if(t===8.05) await p.setViewportSize({width:844,height:390});
    await jump(p,t);
    const offsets=await p.evaluate(()=>offsets());
    assert.ok(offsets.length===3&&offsets.every(o=>Math.abs(o-t)<1e-6));
  }
  await p.click('#play');
  const stopped=Number(await time(p));
  assert.deepEqual(await p.evaluate(()=>offsets()),[]);
  await p.setViewportSize({width:390,height:844});
  await wait(p,210);
  assert.equal(Number(await time(p)),stopped);
  await p.click('#play');
  const active=await p.evaluate(()=>offsets());
  assert.ok(active.length===3&&active.every(o=>Math.abs(o-stopped)<.001));
  await p.click('#sound');
  assert.deepEqual(await p.evaluate(()=>offsets()),[]);
  await p.click('#sound');
  await p.click('#play');
  console.log('Touch, keyboard, rotation, 11 captions and audio offsets passed');
}

async function fallbacks(browser) {
  for(const mode of ['graphics','reduced','edited','missing','audio']) {
    const p=await browser.newPage({reducedMotion:mode==='reduced'?'reduce':'no-preference'});
    if(mode==='graphics') await p.addInitScript(()=>{window.WebGL2RenderingContext=undefined});
    if(mode==='audio') await p.addInitScript(()=>{window.AudioContext=undefined});
    if(mode==='missing'||mode==='edited') await p.route('**/profile.yaml',r=>r.fulfill({
      status:mode==='missing'?404:200,body:data.replace('Chong Boo Chean','Test Reader')
    }));
    await ready(p);
    if(['graphics','reduced'].includes(mode)){
      await p.waitForSelector('#reader[open] article h2');
      assert.equal(await paused(p),'Resume');
      await p.locator('[data-to="career"]').first().click();
      assert.equal(await p.locator('article details').count(),10);
    } else {
      if(mode==='audio') await p.click('#sound');
      const t=await time(p); await wait(p,290);
      assert.notEqual(t,await time(p));
      assert.match(await p.locator('h1').textContent(),/Chong/);
      await p.click('#explore');await wait(p);
      assert.match(await p.locator('article h2').textContent(),
        mode==='edited'?/Test Reader/:mode==='missing'?/unavailable/:/Chong/);
    }
    console.log(mode,'passed');
    await p.close();
  }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    headless:true,args:['--enable-gpu']});
  try { await fallbacks(browser);await check(browser) }
  finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
