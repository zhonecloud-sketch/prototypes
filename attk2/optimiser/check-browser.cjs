// Optional end-to-end check. Use the loopback URL printed by serve.py.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

async function run() {
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:850}});
    const errors = [];
    page.on('pageerror',e => errors.push(e.message));
    page.on('response',response => {
      if (response.status()>=400) errors.push(response.url()+' '+response.status());
    });
    page.setDefaultTimeout(120000);
    const text = id => page.locator('#'+id).innerText();
    const waitState = async state => {
      await page.waitForFunction(state=>[state,'Stopped'].includes(document.getElementById('state').textContent),state);
      assert.equal(await text('state'),state,await text('loading'));
    };
    await page.goto(process.argv[2] ?? 'http://127.0.0.1:8747/');
    await waitState('Ready');
    assert.equal(await text('provinces'),'38');
    assert.equal(await text('rank'),'Rank 1 of 117');
    assert.equal(await text('plan-name'),'Dynamic');
    assert.equal(await text('order'),'Claim Xizang');
    await page.locator('#assessment summary').click();
    assert.match(await text('objective'),/Secure unclaimed land/);
    assert.match(await text('outlook'),/No trend yet/);
    assert.match(await text('forces'),/Army at/);
    assert.match(await text('research'),/Military/);
    const frame = page.frameLocator('iframe');
    await frame.locator('#play').waitFor({state:'hidden'});
    const camera=frame.locator('#song-view');
    assert.equal(await camera.textContent(),'Follow Song');
    await camera.click();
    assert.equal(await camera.textContent(),'World view');
    await camera.click();
    for (const width of [1366,1024,900,610,390,320,1366]) {
      await page.setViewportSize({width,height:840});
      const overflow = await page.evaluate(()=>
        ['body','.board','.brief','.toolbar','nav','.period'].filter(q=>{
          const el=document.querySelector(q);
          return el.scrollWidth>el.clientWidth+1;
        }));
      assert.deepEqual(overflow,[],width+' px');
    }
    await page.click('#step');
    assert.equal(await text('date'),'Feb 1000');
    assert.equal(await text('provinces'),'39');
    await page.locator('#orders summary').first().click();
    assert.match(await text('orders'),/route to Nunavut/);
    await page.selectOption('#speed','1');
    await page.click('#play');
    await page.waitForFunction(()=>document.querySelector('#progress').value>1);
    await page.click('#play');
    await waitState('Paused');
    const stopped = await text('date');
    await page.waitForTimeout(600);
    assert.equal(await text('date'),stopped);
    await page.click('#restart');
    await waitState('Ready');
    assert.equal(await text('date'),'Jan 1000');
    await page.selectOption('#speed','0');
    await page.click('#new');
    await page.selectOption('#years','25');
    assert.equal(await page.locator('#plan').inputValue(),'dynamic');
    await page.click('#setup [value="play"]');
    await waitState('Victory');
    assert.equal(await text('date'),'Jan 1025');
    assert.equal(await text('land'),'13.75%');
    assert.equal(await text('order'),'North Song wins');
    assert.equal(await page.locator('#scores tr').count(),4);
    assert.match(await page.locator('#scores .selected').innerText(),/Dynamic.*Won/);
    await page.locator('#changes summary').click();
    assert.match(await text('decisions'),/Defend the borders/);
    assert.equal(await page.locator('#decisions li').count(),6);
    await page.locator('#map-holder').scrollIntoViewIfNeeded();
    await frame.locator('#menu-toggle').click();
    assert.equal(await frame.locator('#progress-label').textContent(),'Victory · North Song');
    await frame.locator('#menu-toggle').click();
    assert(await page.isDisabled('#step'));
    assert(await page.isDisabled('#play'));
    const save = page.waitForEvent('download');
    await page.click('#download');
    const download = await save;
    const log = JSON.parse(readFileSync(await download.path(),'utf8'));
    assert.equal(log.plan,'dynamic');
    assert.equal(log.orders.length,163);
    assert(log.orders.every(r=>r.why && r.goal && r.focus));
    assert(log.orders.some(r=>r.type==='war' && r.odds>0 && r.eta>0));
    assert(log.reviews.some(r=>r.goal==='Reduce war pressure'));
    assert(log.reviews.some(r=>r.goal==='Protect the lead'));
    assert(log.reviews.every(r=>Number.isFinite(r.projected)));
    assert.equal(log.samples.length,26);
    assert.equal(log.result.winner.id,log.result.playerId);
    console.log('Verified embedded game, playback, narrow layouts, victory and order log.');
    await page.click('#search');
    await page.click('#search');
    assert.equal(await text('search'),'Run search');
    assert.equal(await text('date'),'Jan 1025');
    await page.locator('#review-title').click();
    await page.locator('#checkpoint').press('Home');
    assert.equal(await text('sample-date'),'Jan 1000');
    await page.locator('#checkpoint').press('End');
    assert.equal(await text('sample-date'),'Jan 1025');
    if (process.argv.includes('--search')) {
      await page.click('#search');
      await page.waitForFunction(()=>document.querySelector('#search-progress').hidden,null,{timeout:600000});
      assert.equal(await page.locator('#scores tr').count(),4,await text('search-note'));
      assert.match(await text('search-note'),/^Dynamic won/);
      assert.equal(await text('plan-name'),'Dynamic');
      assert.match(await page.locator('#scores .selected').innerText(),/Dynamic.*Won.*13[.]75%/);
      assert.equal(await text('date'),'Jan 1025');
      console.log(await text('scores'));
      await page.locator('#scores button').first().click();
      await waitState('Autoplay');
      await page.click('#play');
    }
    await page.click('#new');
    await page.fill('#seed','unrecorded-campaign');
    await page.click('#setup [value="ready"]');
    await waitState('Ready');
    assert.equal(await text('plan-name'),'Dynamic');
    assert.equal(await page.locator('#scores tr').count(),0);
    await page.click('#step');
    assert.equal(await text('date'),'Feb 1000');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
