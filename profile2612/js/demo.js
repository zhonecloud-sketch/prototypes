// A local frame clock and two painted exposures. No product data or detector.
function paint(ctx,time) {
  const gradient=ctx.createLinearGradient(0,0,0,340);
  gradient.addColorStop(0,'#283474'); gradient.addColorStop(.75,'#fc9d87');
  gradient.addColorStop(1,'#774d73');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,640,360);
  function circle(x,y,r,colour) {
    ctx.fillStyle=colour; ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  circle(465,87,47,'#ffdb97');
  for(let layer=0;layer<2;layer++){
    const v=layer?74:23;
    for(let i=0;i<24;i++) {
      const x=((i*60-time*v)%1440+1440)%1440-100;
      const top=96+layer*34+37*Math.sin(51*i);
      ctx.fillStyle=layer?'#4b456e':'#946088';ctx.fillRect(x,top,54,175);
      ctx.fillStyle='#f5be82';
      for(let y=top+9;y<208;y+=16)ctx.fillRect(x+5,y,18,3);
    }
  }
  ctx.fillStyle='#32293f';ctx.fillRect(0,236,640,140);
  ctx.fillStyle='#f4ad68';ctx.fillRect(0,242,640,3);
  for(let x=-(time*342%141);x<640;x+=141)ctx.fillRect(x,313,85,4);
  ctx.save();ctx.translate(300+Math.sin(time*1.44)*54,202);
  ctx.fillStyle='#18192c';ctx.beginPath();ctx.ellipse(0,79,228,15,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#ff9723';
  ctx.fill(new Path2D('M-209 35L-203 -13L-124 -32Q-70 -83 19 -75L96 -25Q202 -11 218 20L214 54L-199 55Z'));
  ctx.fillStyle='#212542';
  ctx.fill(new Path2D('M-111 -30Q-53 -74 10 -67L81 -25Z'));
  ctx.fillStyle='#ffbc51';ctx.fillRect(-34,-70,9,48);ctx.fillRect(-194,-9,374,7);
  ctx.fillStyle='#fff4cd';ctx.fillRect(166,6,39,10);
  for(const x of [-138,132]) {
    circle(x,48,41,'#151422');circle(x,48,28,'#bcc3d6');circle(x,48,22,'#332743');
    ctx.save();ctx.translate(x,48);ctx.rotate(time*8.34);
    for(let j=0;j<5;j++){ctx.rotate(Math.PI*.4);ctx.fillStyle='#e6e0d1';ctx.fillRect(-3,0,6,26)}
    ctx.restore();
  }
  ctx.restore();
}

export function demo(host,id) {
  const colour=id==='colour';
  host.innerHTML=`<h3>Illustrative simulation</h3>
    <canvas width="640" height="360" aria-label="Moving amber car on a viaduct"></canvas>
    <div class="steps">
      <button aria-label="Previous frame">−1</button><button>Play</button>
      <button aria-label="Next frame">+1</button><output></output>
    </div>
    <label>${colour?'Colour intensity':'Time displacement'}
      <input aria-label="Fault amount" type="range" min="0" max="100" value="85"></label>
    <label>${colour?'Region position':'Tear position'}
      <input aria-label="Fault position" type="range" min="0" max="100" value="57"></label>
    <div class="steps modes"><button>Fault</button><button>Compare</button>
      <button>Markers</button><button>Reset</button></div>
    <p class="hint" role="status"></p>`;
  const canvas=host.querySelector('canvas'), ctx=canvas.getContext('2d');
  const src=document.createElement('canvas');
  src.width=640;src.height=360;
  const c=src.getContext('2d');
  const [minus,play,plus,fault,compare,markers,reset]=host.querySelectorAll('button');
  const [amount,where]=host.querySelectorAll('input');
  let frame=0, playing=false, raf=0, start;
  const on=b=>b.getAttribute('aria-pressed')==='true';
  const toggle=(b,value)=>b.setAttribute('aria-pressed',String(value));
  function draw() {
    const t=frame/30;
    const mag=on(fault)?Number(amount.value)/100:0, pos=Number(where.value)/100;
    const split=on(compare);
    paint(c,t);
    ctx.drawImage(src,0,0);
    const x=32+pos*393, y=38+pos*263;
    if(mag) {
      if(colour) {
        ctx.filter='hue-rotate('+mag*115+'deg) saturate(1.5)';
        ctx.drawImage(src,x,157,178,85,x,157,178,85);
        ctx.filter='hue-rotate(-'+mag*148+'deg) saturate(1.7)';
        ctx.drawImage(src,x+40,184,119,36,x+40,184,119,36);
        ctx.filter='none';
      } else {
        paint(c,t+.71*mag);
        ctx.drawImage(src,0,0,640,y,0,0,640,y);
      }
      if(on(markers)) {
        ctx.setLineDash([12,5]); ctx.strokeStyle='#fff';ctx.lineWidth=3;
        if(colour) ctx.strokeRect(x,157,178,85);
        else {ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(640,y);ctx.stroke()}
      }
    }
    if(split) {
      paint(c,t);
      ctx.drawImage(canvas,0,0,640,360,0,180,640,180);
      ctx.drawImage(src,0,0,640,180);
      ctx.fillStyle='white';ctx.fillRect(0,179,640,2);
    }
    host.querySelector('output').textContent='Frame '+frame;
    for(const input of [amount,where])input.style.setProperty('--pct',input.value+'%');
    host.querySelector('.hint').textContent=(split?'Top is the reference. Bottom is the test. ':'')+
      (mag?colour?'Colour shift at '+amount.value+'%.':'Upper slice is '+Math.round(.71*mag*1000)+' ms ahead.':'Pristine reference.');
  }
  function tick(now) {
    frame=Math.floor((now-start)*.03);
    draw();raf=requestAnimationFrame(tick);
  }
  function stop() {playing=false;cancelAnimationFrame(raf);play.textContent='Play'}
  play.onclick=()=>{
    if(playing) stop();
    else {playing=true;play.textContent='Pause';start=performance.now()-frame/.03;raf=requestAnimationFrame(tick)}
  };
  minus.onclick=()=>{stop();frame=Math.max(0,frame-1);draw()};
  plus.onclick=()=>{stop();frame++;draw()};
  for(const b of [fault,markers,compare]) {
    toggle(b,b!==compare);
    b.onclick=()=>{toggle(b,!on(b));draw()};
  }
  amount.oninput=where.oninput=()=>{toggle(fault,true);draw()};
  reset.onclick=()=>{
    stop();frame=0;amount.value=85;where.value=57;
    toggle(fault,false);toggle(compare,false);toggle(markers,true);draw();
  };
  document.addEventListener('visibilitychange',stop);
  draw();
  return ()=>{stop();document.removeEventListener('visibilitychange',stop)};
}
