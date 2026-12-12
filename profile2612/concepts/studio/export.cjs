// With the repository served locally, photograph the 24 static studies.
const {chromium} = require('playwright');
const {mkdirSync,readFileSync} = require('node:fs');
const {join} = require('node:path');

const folder=process.argv[2];
const font=readFileSync(join(__dirname,'../../assets/fonts/dmsans.woff2')).toString('base64');
const studio='http://127.0.0.1:8612/profile2612/concepts/studio/';
const looks={
  A:['The Living Signal','A pulse of light connects silicon, software and people.','#71f3e5'],
  B:['The Engineering Core','An instrument opens, one precision layer at a time.','#ff7751'],
  C:['The Engineering Universe','A flight between small worlds built around the work.','#ffc17d']
};
const scenes=['Identity','Camera assembly','Colour corruption','Frame tearing',
  'Coaching','Unfolding','Professional detail','Narrow display'];

async function capture(browser,kind,n) {
  const width=n===8?280:390, height=n===8?653:844;
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(!r.ok()) errors.push(r.url())});
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
  await page.goto(studio+'?look='+kind+'&shot='+n);
  await page.waitForSelector('html[data-ready=yes]',{timeout:15000});
  const check=await page.evaluate(async()=>{
    await document.fonts.ready;
    const bounds=selector=>document.querySelector(selector)?.getBoundingClientRect();
    const title=bounds('.headline'), row=bounds('.row');
    const canvas=document.querySelector('canvas');
    return {
      fits:document.body.scrollWidth===innerWidth &&
        document.body.scrollHeight===innerHeight,
      clear:title?title.bottom<bounds('footer').top:!bounds('.return')||
        row.bottom<bounds('.return').top,
      resolution:[canvas.width,canvas.height],
    };
  });
  if(errors.length||!check.fits||!check.clear) {
    throw new Error(JSON.stringify({kind,n,errors,check}));
  }
  console.log(kind+n,width,height,JSON.stringify(check));
  const url='data:image/png;base64,'+(await page.screenshot()).toString('base64');
  await page.close();
  return url;
}

async function sheet(browser,kind,frames) {
  const compare=kind==='openings';
  const width=compare?1330:1784, height=compare?968:2044;
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:compare?1:2});
  const [title,sub,accent]=looks[kind]||['','','#dfedee'];
  const positions=frames.map((url,i)=>{
    const narrow=i===7;
    const x=(compare?48:64)+422*(i%4);
    const y=compare?86:210+937*Math.floor(i/4);
    const letter='ABC'[i];
    const label=compare?looks[letter][0]:scenes[i];
    const number=compare?letter:'0'+(i+1);
    const size=compare?'':narrow?'280 × 653':'390 × 844';
    return `<div style="left:${x}px;top:${y}px">
      <label><i style="color:${compare?looks[letter][2]:accent}">${number}</i>
        ${label}<small>${size}</small>
      </label>
      <img style="width:${narrow?280:390}px;
        margin-top:${narrow?95:0}px" src="${url}">
    </div>`;
  }).join('');
  await page.setContent(`<!doctype html><meta charset="utf-8">
    <style>
      @font-face{font-family:DM;src:url(data:font/woff2;base64,${font});
        font-weight:400 800}
      body{margin:0;background:#15191f;color:#faf8f7;font:500 23px DM,Arial}
      header{position:absolute;top:38px;left:64px;right:64px;display:flex;
        align-items:center;gap:30px;border-bottom:1px solid #49505b;
        padding-bottom:25px;font-weight:600;font-size:59px;letter-spacing:-2.5px}
      i{font:500 20px Consolas;color:${accent};margin-right:12px}
      header i{font-size:60px;margin-right:0}
      span{font:400 25px DM,Arial;letter-spacing:-.4px;color:#ccd1d6;margin-left:auto}
      div{position:absolute;width:390px;text-align:center}
      img{border-radius:15px;box-shadow:0 0 0 1px #ffffff26,0 10px 25px #0003}
      label{display:flex;align-items:center;position:absolute;bottom:calc(100% + 16px);
        left:0;right:0;font-size:${compare?26:21}px;letter-spacing:-.4px}
      small{font:15px Consolas;color:#b1bac4;margin-left:auto}
    </style>
    ${compare?'':'<header><i>'+kind+'</i>'+title+'<span>'+sub+'</span></header>'}
    ${positions}`);
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.images].map(i=>i.decode()));
  });
  await page.screenshot({type:'jpeg',quality:94,path:join(folder,kind+'.jpg')});
  await page.close();
}

(async()=>{
  mkdirSync(folder,{recursive:true});
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_PATH,headless:true,args:['--enable-gpu']
  });
  try{
    const openings=[];
    for(const kind of Object.keys(looks)) {
      const frames=[];
      for(let n=1;n<=8;n++) frames.push(await capture(browser,kind,n));
      await sheet(browser,kind,frames);
      openings.push(frames[0]);
    }
    await sheet(browser,'openings',openings);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
