import { annotation, chapter, chapters, duration, ramp, words } from '../film/edit.js';
import { Sound } from './sound.js';
import { read, leave } from './reader.js';

const get=id=>document.getElementById(id);
const film=get('film'), stage=get('stage'), reader=get('reader'), drawer=get('drawer');
const seek=get('seek'), play=get('play'), story=get('story'), art=get('art');
const audio=new Sound();
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const record=t=>['profile','intel-2025','colour','tearing','camera-driver','automation',
  t<49?'customer-defects':'weekly-defects',t<59?'contributor':'project-manager','career'][chapter(t)];
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>('0'+n).slice(-2)).join(':');
let t=0, playing=!motion.matches, folded=0, direction=0, yaw=0, graphics;
let anchor=0, base=0, raf=0, last=0, after=false, wasRunning=false, captions=true;
let soundRequest=0, lastLabel='', slow=0, frames=0, scrubbing=false;
const running=()=>playing&&!document.hidden&&!reader.open&&!drawer.open&&!scrubbing;
const wrap=t=>(t%duration+duration)%duration;
const now=()=>running()?wrap(base+audio.clock()-anchor):t;

function notify(text) {
  get('notice').textContent=text;
  clearTimeout(notify.timeout);
  notify.timeout=setTimeout(()=>get('notice').textContent='',3000);
}
function updateButtons(){
  get('turnLeft').hidden=get('turnRight').hidden=playing||!graphics;
  play.classList.toggle('paused',!playing);
  play.setAttribute('aria-label',playing?'Pause':'Resume');
  play.querySelector('path').setAttribute('d',playing?'M9 6V18M15 6V18':'M7 5L19 12L7 19Z');
  get('waves').setAttribute('d',audio.enabled?'M16 7Q21 12 16 17M19 4Q26 12 19 20':'M16 9L22 15M22 9L16 15');
  get('sound').setAttribute('aria-pressed',audio.enabled);
  get('sound').setAttribute('aria-label',audio.enabled?'Mute':'Enable sound');
}
function sync() {
  base=t;anchor=audio.clock();last=0;
  audio.sync(t,running());
  updateButtons(); request();
}
function stop() {
  playing=false;
  sync();
}
function launch() {
  playing=true;
  sync();
}
function jump(time) {
  t=wrap(time); yaw=0;
  sync();
}
function select(offset) {
  jump(chapters[(chapter(t)+offset+chapters.length)%chapters.length][0]+(playing?0:1));
}
function setText(el,value) {
  if(el.textContent!==value) el.textContent=value;
}
function titles() {
  const i=chapter(t), [topic,one,two,msg]=words(t);
  if(lastLabel!==topic) {
    const label=t>70.6?0:i;
    film.dataset.act=label;lastLabel=topic;
    setText(get('identity').querySelector('span'),label===0?'The Engineering Universe':'Chong Boo Chean');
    setText(get('ordinal'),'0'+(label+1)+' / 09');
    setText(get('topic'),topic);
    setText(story.querySelector('h1 span'),one);
    setText(story.querySelector('em'),two);
    setText(get('message'),msg);
  }
  const tag=annotation(t);
  art.classList.toggle('compare',t>=27&&t<29);
  get('legend').hidden=t<64||t>=67.57;
  setText(get('tag'),tag);
  get('tag').hidden=!tag;
  get('sim').hidden=i!==2&&i!==3;
  const text=captions&&audio.cues.find(([a,b])=>t>=a&&t<b)?.[2];
  get('caption').hidden=!text;
  if(text) setText(get('caption'),text);
  get('invite').hidden=audio.enabled||t>=5&&t<=70.6;
  setText(get('time'),fmt(t));
  seek.value=t;
  seek.setAttribute('aria-valuetext',fmt(t)+' · '+chapters[i][1]);
  seek.style.setProperty('--pct',(t/duration*100)+'%');
  const entry=i===0||motion.matches?1:ramp(0,.55,t-chapters[i][0]);
  story.style.transform='translateY(calc('+(1-entry)+' * var(--travel,9px)))';
  story.style.opacity=(.46+.54*entry)*(1-folded);
  get('horizon').style.transform='translateX('+Math.sin(t*Math.PI/36)*3+'%)';
}
function draw() {
  titles();
  film.style.setProperty('--fold',ramp(.2,1,folded));
  if(folded||stage.style.transform) {
    const s=ramp(.17,1,folded);
    const wide=innerWidth>=900||innerWidth>=innerHeight;
    const target=innerHeight*.139;
    const offset=target-(art.offsetTop+art.clientHeight/2);
    stage.style.transform=folded&&!wide?
      `translate(-50%,calc(-50% + ${s*offset}px)) scale(${1-.57*s})`:'';
  }
  graphics?.draw(t,ramp(0,1,folded),yaw);
  if(reader.open) {
    const f=ramp(.17,1,folded);
    reader.style.opacity=ramp(.17,.54,folded);
    reader.style.transform=`perspective(900px) translateY(${(1-f)*15}%) rotateX(${(1-f)*58}deg) rotateZ(${(1-f)*-12}deg) scale(${.24+.76*f})`;
  }
}
function request() {
  if(!raf&&!document.hidden) raf=requestAnimationFrame(frame);
}
function frame(ms) {
  raf=0;
  if(document.hidden) return;
  // Avoid running a full render at 120–240 Hz on high refresh displays.
  if(running()&&last&&ms-last<13.5){request();return}
  const dt=last?Math.min(80,ms-last):0;
  last=ms;
  if(running()) {
    t=now();frames++;
    if(yaw) yaw=Math.abs(yaw)<.001?0:yaw*Math.exp(-dt/105);
    if(frames>30&&frames<125&&dt>27&&++slow===23) graphics?.reduce();
  }
  if(direction) {
    folded=Math.max(0,Math.min(1,folded+direction*(motion.matches?1:dt/745)));
    if(folded===1&&direction>0) direction=0;
    if(folded===0&&direction<0) {
      direction=0;reader.close();leave();
      if(after) launch();
    }
  }
  draw();
  if(running()||direction) request();
}
function explore(id=record(t)) {
  if(drawer.open) drawer.close();
  stop();
  if(!reader.open) {
    reader.showModal();direction=1;
    if(!motion.matches) audio.turn(false);
  }
  read(id);draw();request();
}
function closeReader(resume) {
  after=resume;
  direction=-1;last=0;
  if(!motion.matches) audio.turn(true);
  request();
}
function showMenu() {
  wasRunning=playing;
  stop();drawer.showModal();
}
function closeMenu(restore) {
  drawer.close();
  if(restore&&wasRunning) launch();
}
function addButton(container,label,action) {
  const b=document.createElement('button');
  b.textContent=label;b.onclick=action;
  get(container).append(b);return b;
}
for(const [s,name] of chapters) {
  const btn=addButton('chapters',name,()=>{
    closeMenu(false);jump(s+(wasRunning?0:1));
    if(wasRunning) launch();
  });
  const time=document.createElement('span');time.textContent=fmt(s);btn.prepend(time);
  const tick=document.createElement('i');tick.style.left=s/duration*100+'%';seek.after(tick);
}
for(const [name,id] of Object.entries({
  'Full profile':'profile','Career history':'career','Education':'education','Contact':'contact',
  'Colour lab':'colour','Tearing lab':'tearing','Continental quality':'customer-defects',
  'Intel quality':'weekly-defects'
})) addButton('shortcuts',name,()=>explore(id));

async function sound(enabled) {
  const version=++soundRequest;
  if(enabled) {
    // A clock switch preserves the elapsed silent picture time.
    try {
      await audio.unlock();
      if(version!==soundRequest) return;
      if(audio.stems.some(s=>!s.data)) notify('Some audio tracks are unavailable.');
    } catch {notify('Audio unavailable. Captions are still available.');enabled=false}
  }
  audio.enabled=enabled;
  get('master').checked=enabled;
  sync();
}
for(const [i,name] of ['Sound','Music','Effects','Narration','Captions'].entries()) {
  const label=document.createElement('label'), check=document.createElement('input');
  check.type='checkbox'; check.checked=i>0;
  if(!i) check.id='master';
  check.onchange=()=>{
    if(!i) sound(check.checked);
    else if(i===4){captions=check.checked;request()}
    else {audio.stems[i-1].on=check.checked;audio.levels()}
  };
  label.append(check,name);get('switches').append(label);
}
get('sound').onclick=get('invite').onclick=()=>sound(!audio.enabled);
get('identity').onclick=()=>explore('profile');
get('menu').onclick=showMenu;
get('dismiss').onclick=()=>closeMenu(true);
drawer.oncancel=e=>{e.preventDefault();closeMenu(true)};
reader.oncancel=e=>{e.preventDefault();closeReader(false)};
get('contents').onclick=()=>read('index');
get('close').onclick=()=>closeReader(false);
get('resume').onclick=()=>closeReader(true);
get('explore').onclick=()=>explore();
get('previous').onclick=()=>select(-1);
get('next').onclick=()=>select(1);
get('turnLeft').onclick=()=>{yaw-=.22;request()};
get('turnRight').onclick=()=>{yaw+=.22;request()};
play.onclick=()=>playing?stop():launch();

seek.onpointerdown=e=>{
  seek.setPointerCapture(e.pointerId);
  scrubbing=true;audio.stop();
};
seek.oninput=()=>jump(Number(seek.value));
seek.onlostpointercapture=()=>{scrubbing=false;sync()};
seek.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();jump(t+(e.key==='ArrowRight'?1:-1)/30);
  }
};
window.addEventListener('keydown',e=>{
  if(reader.open||drawer.open||e.target===seek||e.altKey||e.metaKey||e.ctrlKey) return;
  if(e.code==='Space'&&(!e.target.closest('button')||e.target===play)) {e.preventDefault();play.click()}
  if(e.key==='ArrowRight') select(1);
  if(e.key==='ArrowLeft') select(-1);
});
let start;
film.addEventListener('pointerdown',e=>{
  if(e.target.closest('button,input,footer,header')||!e.isPrimary) return;
  start={x:e.clientX,y:e.clientY,id:e.pointerId,angle:yaw};
  film.setPointerCapture(e.pointerId);
});
film.addEventListener('pointermove',e=>{
  if(!playing&&e.pointerType!=='touch'&&start?.id===e.pointerId&&e.buttons) {
    yaw=start.angle+(e.clientX-start.x)/film.clientWidth*2;
    request();
  }
});
film.addEventListener('pointercancel',()=>start=null);
film.addEventListener('pointerup',e=>{
  if(start?.id!==e.pointerId) return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  start=null;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)) {
    if(playing||e.pointerType==='touch') select(dx<0?1:-1);
  } else if(dy< -58) explore();
  else if(Math.hypot(dx,dy)<11) {
    const r=stage.getBoundingClientRect();
    if(Math.abs((e.clientX-r.x)/r.width-.5)<.34&&Math.abs((e.clientY-r.y)/r.height-.5)<.266)
      explore();
    else play.click();
  }
});
const article=reader.querySelector('article');
let down;
article.addEventListener('touchstart',e=>{
  down=article.scrollTop<=0&&!e.target.closest('input,button,select,summary')?e.touches[0].clientY:null;
},{passive:true});
article.addEventListener('touchend',e=>{
  if(down!==null&&e.changedTouches[0].clientY-down>74) closeReader(false);
  down=null;
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {cancelAnimationFrame(raf);raf=0;audio.stop()}
  else sync();
});
motion.onchange=()=>{if(motion.matches){stop();explore('profile')}};
async function load() {
  try {
    if(!window.WebGL2RenderingContext) throw Error('No WebGL');
    const { universe }=await import('../film/space.js');
    graphics=await universe(stage,request);
    const canvas=stage.querySelector('canvas');
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault(); stop();notify('Graphics paused. The profile is available.');
    });
    canvas.addEventListener('webglcontextrestored',request);
  } catch(error) {
    console.warn('Reading mode',error);
    const img=new Image();img.src='assets/cbc.jpg';img.alt='';
    stage.replaceChildren(img);stop();explore('profile');
  }
  sync();
}
if(motion.matches) explore('profile');
load();
