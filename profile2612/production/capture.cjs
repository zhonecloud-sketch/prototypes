// Deterministic browser recording. Step animation frames at export speed,
// with the original PCM mix following the transport shown in the recording.
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const path=require('node:path');

const dir=process.argv[2];
const base='http://127.0.0.1:8612/profile2612/';
const fps=24, sr=24000, block=sr/fps;
const programs={
  universe:{start:0,seconds:72.5,actions:{}},
  unfold:{start:31,seconds:8,actions:{
    2:'#explore',5.5:'#resume'
  }},
  resume:{start:6,seconds:13,actions:{
    2:'#play',3:'#explore',5:340,6.5:660,8:0,9:'#close',10.5:'#play'
  }},
  anomalies:{start:12,seconds:28,actions:{
    4:'#explore',5:'lab',5.5:'.lab .steps button:nth-child(2)',
    6.5:['amount',40],7:['amount',100],7.5:['position',18],
    8:'.modes button:nth-child(2)',9:'.modes button:nth-child(3)',
    9.5:'.lab .steps button:nth-child(2)',10:'#resume',18:'#explore',
    19:'lab',19.5:'.lab .steps button:nth-child(2)',20:['amount',66],
    21:['position',77],21.5:['position',65],22:'.modes button:nth-child(2)',
    23:'.lab .steps button:nth-child(2)',23.5:'.lab .steps button:nth-child(3)',
    24:'.modes button:nth-child(4)',25:'#resume'
  }}
};

async function record(browser,name) {
  const {start,seconds,actions}=programs[name];
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const session=await page.context().newCDPSession(page);
  await page.addInitScript(()=>{
    let ms=100,serial=0;
    const queue=new Map();
    Object.defineProperty(performance,'now',{value:()=>ms});
    window.requestAnimationFrame=callback=>{queue.set(++serial,callback);return serial};
    window.cancelAnimationFrame=id=>queue.delete(id);
    window.step=(when,action)=>{
      ms=when;
      const callbacks=[...queue.values()];
      queue.clear();
      for(const tick of callbacks) tick(ms);
      if(action==='lab') document.querySelector('.lab').scrollIntoView({block:'start'});
      else if(typeof action==='string') document.querySelector(action).click();
      if(typeof action==='number') document.querySelector('article').scrollTop=action;
      if(Array.isArray(action)){
        const el=document.querySelectorAll('.lab input')[action[0]==='amount'?0:1];
        el.value=action[1];el.dispatchEvent(new Event('input'));
      }
      return [Number(document.querySelector('#seek').value),
        document.querySelector('#play').getAttribute('aria-label')==='Pause'];
    };
  });
  await page.goto(base,{waitUntil:'networkidle'});
  await page.evaluate(async start=>{
    await document.fonts.ready;
    if(!document.querySelector('#stage canvas')) throw Error('Missing graphics');
    const input=document.querySelector('#seek');
    input.value=start;input.dispatchEvent(new Event('input'));
    document.querySelector('#invite').style.display='none';
    document.querySelector('#sound').style.visibility='hidden';
    window.step(100);
  },start);
  const video=path.join(dir,name+'-picture.mp4');
  const wav=path.join(dir,name+'-mix.raw');
  const tool=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe',
    '-c:v','mjpeg','-r',String(fps),'-i','pipe:0','-an','-vf','scale=720:1558',
    '-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-threads','3',
    '-b:v',name==='universe'?'810k':'1200k','-maxrate','1600k','-bufsize','2200k',
    video],{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const closed=once(tool,'close');
  const mix=fs.readFileSync(path.join(dir,'mix.wav')).subarray(44);
  const pcm=Buffer.alloc((seconds+4)*sr*4);
  const capture=async()=>{
    const {data}=await session.send('Page.captureScreenshot',{format:'jpeg',
      quality:94,fromSurface:true,optimizeForSpeed:true});
    return Buffer.from(data,'base64');
  };
  const write=async b=>{if(!tool.stdin.write(b)) await once(tool.stdin,'drain')};
  let volume=0;
  for(let k=0;k<fps*seconds;k++) {
    const time=k/fps;
    const [position,run]=await page.evaluate(([a,b])=>window.step(a,b),
      [100+1000*time,actions[time]]);
    if(k%(fps*6)===0) console.log(name,time,position,run);
    if(errors.length) throw Error(errors.join('\n'));
    for(let j=0;j<block;j++) {
      const v=run&&time+j/sr<seconds-.26?1:0;
      volume+=Math.sign(v-volume)*Math.min(.001,Math.abs(v-volume));
      const off=(Math.round(position*sr)+j)%(72*sr);
      for(const c of [0,2]) pcm.writeInt16LE(Math.round(mix.readInt16LE(off*4+c)*volume),
        (k*block+j)*4+c);
    }
    await write(await capture());
  }
  await page.evaluate(()=>{
    document.body.innerHTML='<main style="display:grid;place-content:center;height:100%;padding:32px;text-align:center;background:#10132e">'+
      '<h1 style="font-size:39px;color:#ffd094;margin-bottom:28px">Production note</h1>'+
      '<p style="font-size:23px;line-height:1.4">Illustrative simulations.<br>Synthetic narration.<br>No customer footage.</p></main>';
  });
  const card=await capture();
  for(let k=0;k<fps*4;k++) await write(card);
  tool.stdin.end();
  if((await closed)[0]!==0) throw Error('Encoding failed');
  fs.writeFileSync(wav,pcm);
  execFileSync('ffmpeg',['-loglevel','error','-y','-i',video,'-f','s16le',
    '-ar',String(sr),'-ac','2','-i',wav,'-c:v','copy','-c:a','aac','-b:a','96k',
    '-movflags','+faststart',path.join(dir,'masters',name+'.mp4')],{windowsHide:true});
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    headless:true,args:['--enable-gpu','--disable-background-timer-throttling']});
  try {
    for(const name of process.argv.slice(3)) await record(browser,name);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
