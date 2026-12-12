// Real time. Sample the browser's display clock and the actual source starts.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--enable-gpu','--disable-renderer-backgrounding',
      '--enable-precise-memory-info','--js-flags=--expose-gc']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.addInitScript(()=>{
      window.voices=new Set();
      const source=AudioBufferSourceNode.prototype;
      const start=source.start;
      source.start=function(time,offset){
        this.playAt=time;this.offset=offset;
        voices.add(this);
        return start.call(this,time,offset);
      };
      const stop=source.stop;
      source.stop=function(){voices.delete(this);return stop.call(this)};
    });
    await page.goto('http://127.0.0.1:8612/profile2612/');
    await page.waitForSelector('#stage canvas',{timeout:15000});
    await page.click('#sound');
    await page.waitForFunction(()=>voices.size===3);
    console.log('Chrome',browser.version());
    const result=await page.evaluate(async()=>{
      const {gpu}=await import('./film/models/set.js');
      const seek=document.querySelector('#seek');
      seek.value=0;
      seek.dispatchEvent(new Event('input'));
      const gl=gpu.getContext();
      const info={renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        tracks:[...voices].map(s=>s.buffer.duration),loops:[]};
      let prev=0, last=performance.now(), first=last;
      let frames=[],skews=[],maxVoices=0,lastRender=gpu.info.render.frame;
      return await new Promise(resolve=>{
        function sample(ms) {
          const t=+seek.value;
          if(lastRender!==gpu.info.render.frame) {
            frames.push(ms-last);last=ms;lastRender=gpu.info.render.frame;
          }
          maxVoices=Math.max(maxVoices,voices.size);
          const v=[...voices][0];
          const offset=(v.context.currentTime-v.playAt+v.offset)%72;
          const d=Math.abs(t-offset);
          skews.push(Math.min(d,72-d)*1000);
          if(t+60<prev) {
            const p95=list=>list.sort((a,b)=>a-b)[Math.floor(list.length*.95)];
            window.gc();
            info.loops.push({
              frames:frames.length,fps:+(1000*frames.length/(ms-first)).toFixed(1),
              p95FrameMs:+p95(frames).toFixed(1), p95ClockMs:+p95(skews).toFixed(2),
              maxClockMs:+Math.max(...skews).toFixed(1),maxVoices,
              memory:{...gpu.info.memory},programs:gpu.info.programs.length,
              retainedHeap:performance.memory.usedJSHeapSize,width:gpu.domElement.width
            });
            if(info.loops.length===2) return resolve(info);
            first=ms;frames=[];skews=[];
          }
          prev=t;
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
    });
    console.log(JSON.stringify({result,errors},null,2));
    assert.equal(errors.length,0);
    for(const pass of result.loops) {
      assert.equal(pass.maxVoices,3);
      assert.ok(pass.p95ClockMs<100);
    }
    assert.deepEqual(result.loops[0].memory,result.loops[1].memory);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
