import * as T from '../../lib/three/build/three.module.js'
import * as solo from './play.mjs'
import * as gap from './gap.mjs'
import {makeGapSquads} from './gap-poses.mjs'
import {directGap} from './gap-director.mjs'
import {lens,dissolve} from './lens.mjs'
import {stadium} from './stadium.mjs'
import {makeSquads} from './player.mjs'
import {matchProps} from './match.mjs'
import {direct, angles} from './director.mjs'
import {makeReference,length as clipLength,frameRate,sourceFrame,stepTime} from './reference.mjs'

const {clamp,GOAL}=solo
const $=id=>document.getElementById(id)
const canvas=$('pitch'), sim=$('sim')
const stages=[
  {play:solo,seconds:30,audio:$('sound'),squad:makeSquads,view:direct,names:angles,review:23.78,ticks:[9.42,15,27.5]},
  {play:gap,seconds:clipLength,audio:$('second'),squad:makeGapSquads,view:directGap,names:[...angles,'Referee'],review:3.41,ticks:[gap.strike,gap.REF,gap.otherStrike]}
]
let which=location.hash==='#goal-1'?0:1, stage=stages[which], track=stage.audio, duration=stage.seconds,playlist=false
const setIcon=(el,name,label,key)=>{
  el.querySelector('use').setAttribute('href','#i-'+name)
  el.setAttribute('aria-label',label);el.title=label+' ('+key+')'
}
const timer=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const shot={...stage.play.standardShot}
const orbit={az:-.47,el:.172,r:4.78,ball:false}
let cursor=0,mode=0,rate=1,playing=false,silent=false,drag=null,fade,toast,raf,anchor,at
let compare=true
const reference=makeReference({play,pause,changed:syncSource,notice:message})
const paired=()=>which===1&&compare
let render=()=>{}
function message(str){
  $('toast').textContent=str;$('toast').classList.add('show')
  clearTimeout(toast);toast=setTimeout(()=>$('toast').classList.remove('show'),2100)
}
function menusOff(){
  for(const pop of document.querySelectorAll('.pop')){
    pop.hidden=true;pop.previousElementSibling.setAttribute('aria-expanded','false')
  }
}
function wake(){
  clearTimeout(fade);sim.classList.remove('quiet')
  if(playing)fade=setTimeout(()=>{
    if(!drag&&!document.querySelector('.pop:not([hidden])')&&!$('control').matches(':hover'))
      sim.classList.add('quiet')
  },2050)
}
function ui(t){
  const replay=which===1||cursor>=15
  $('rail').style.setProperty('--at',cursor*100/duration+'%')
  $('time').value=cursor
  $('elapsed').textContent=paired()?'0:'+(Math.round(cursor*100)/100).toFixed(2).padStart(5,'0'):timer(cursor)
  if(paired())$('angle').textContent=mode===0?gap.action(cursor):stage.names[mode]
  $('clock').textContent=timer(88*60+55+t)
  $('home').textContent=t>=GOAL+.005||replay?2:1
  $('status').textContent=replay?'REPLAY':'LIVE'
  sim.classList.toggle('replay',replay)
  sim.classList.toggle('official',which===1&&(mode===5||mode===0&&cursor>=gap.REF&&cursor<gap.CLOSE))
  sim.classList.toggle('scored',!replay&&t>GOAL&&t<9.25)
}
function setup(){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const camera=new T.PerspectiveCamera(38,1,.05,290)
  const depthPass=lens(renderer,camera),transition=dissolve(renderer)
  function world(){
    const scene=new T.Scene()
    const stadiumUpdate=stadium(scene,which===1),squad=stage.squad(scene)
    return {scene,stadiumUpdate,squad,props:matchProps(scene,squad,stage.play)}
  }
  let cap=1.75,slow=0,last=0
  function size(){
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h)return
    camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,cap,Math.sqrt(3500000/(w*h))))
    renderer.setSize(w,h,false)
    if(!playing)render()
  }
  function draw(p,t,view){
    const {scene,stadiumUpdate,squad,props}=stage.world??=world()
    squad.update(t,shot)
    const official=which===1&&(mode===5||mode===0&&view===2)
    if(which===1)squad.roles.ref.root.visible=!official
    const focus=stage.view(camera,p,t,mode,orbit,shot,squad.main,squad.roles?.ref,view)
    stadiumUpdate(t,focus.x,focus.z)
    props(t,shot,camera,$('trail').checked)
    if(which===0)depthPass(scene,null,3.7)
    else if(focus.depth)depthPass(scene,focus.depth,18)
    else if(mode===0&&view===1&&p<5.63){
      const depth=camera.position.distanceTo(squad.main.root.position)
      depthPass(scene,depth,6.2*(1-solo.ease(4.8,5.63,p)))
    }else renderer.render(scene,camera)
  }
  render=()=>{
    const pairedFrame=paired()&&mode===0&&reference.local()
    const p=pairedFrame?sourceFrame(cursor)/frameRate:cursor
    const t=stage.play.timeAt(p)
    const frame=p*frameRate
    const fade=which===1&&mode===0?gap.fades.findIndex(([a,,b])=>frame>a&&frame<b):-1
    if(fade>=0){
      const [a,m,b]=gap.fades[fade]
      const blend=frame<m?.5*(frame-a)/(m-a):.5+.5*(frame-m)/(b-m)
      transition(1-blend,()=>draw(p,gap.shotTime(p,fade),fade),
        ()=>draw(p,gap.shotTime(p,fade+1),fade+1))
    }else draw(p,t,which===1?gap.shotIndex(p):undefined)
    ui(t)
    if(playing){
      const now=performance.now()
      slow=now-last>34?slow+1:Math.max(0,slow-1)
      if(slow>26&&cap>1){
        cap=Math.max(1,renderer.getPixelRatio()-.35);size();slow=0
      }
      last=now
    }
  }
  window.addEventListener('resize',size)
  new ResizeObserver(size).observe(canvas)
  canvas.addEventListener('webglcontextrestored',size)
  size();$('loading').hidden=true
}
function showState(){
  if(playing)setIcon($('play'),'pause','Pause','Space')
  else if(cursor>=duration)setIcon($('play'),'back','Replay','Space')
  else setIcon($('play'),'play','Play','Space')
  wake()
}
function startAudio(){
  const audio=track
  audio.play().catch(error=>{
    if(!playing||track!==audio||error.name==='AbortError')return
    silent=true;at=cursor;anchor=performance.now()
    message('Sound unavailable in this browser')
  })
}
function syncSource(){
  at=cursor;anchor=performance.now()
  track.currentTime=cursor
  if(playing){
    reference.run(cursor,rate)
    if(track.paused&&!silent)startAudio()
  }else reference.seek(cursor)
}
function showComparison(){
  sim.classList.toggle('comparing',paired())
  $('compare').setAttribute('aria-pressed',String(paired()))
  reference.show(paired())
  if(paired())syncSource()
}
function tick(){
  if(!playing)return
  const elapsed=(performance.now()-anchor)*.001*rate
  const original=reference.read(cursor)
  if(original){
    // Drive the animation from the video clock. A network stall, a slow
    // decode or a seek must not let the rendering run ahead of the footage.
    cursor=original.time
    if(original.stalled)track.pause()
    else if(!silent&&cursor<duration&&!track.ended){
      if(Math.abs(track.currentTime-cursor)>.08)track.currentTime=cursor
      if(track.paused)startAudio()
    }
  }else cursor=clamp(silent?at+elapsed:track.ended?duration:track.currentTime,0,duration)
  if(cursor>=duration-.0001||!original&&!silent&&track.ended){
    pause();cursor=duration
    if(original)reference.seek(duration)
    if(playlist&&which===0){choose(1,true);return}
    setList(false)
  }
  render()
  if(playing)raf=requestAnimationFrame(tick)
}
function play(){
  if(cursor>=duration-.001)seek(0)
  if(playing)return
  playing=true;silent=false;at=cursor;anchor=performance.now()
  track.currentTime=cursor;track.playbackRate=rate
  reference.run(cursor,rate)
  startAudio()
  showState()
  raf=requestAnimationFrame(tick)
}
function pause(){
  cancelAnimationFrame(raf)
  const original=playing&&reference.read(cursor)
  playing=false;track.pause();reference.stop()
  if(original&&!original.stalled){
    cursor=original.time
    track.currentTime=cursor
    render()
  }
  showState()
}
function toggle(){menusOff();playing?pause():play()}
function seek(p){
  if(p>=duration)pause()
  cursor=clamp(p,0,duration)
  at=cursor;anchor=performance.now();track.currentTime=cursor
  reference.seek(cursor)
  render();showState()
}
function step(n){
  pause()
  seek(paired()&&reference.local()?stepTime(cursor,n):(Math.round(cursor*60)+n)/60)
}
function volume(){
  track.volume=+$('level').value
  const off=track.muted||track.volume===0
  setIcon($('mute'),off?'mute':'sound',off?'Unmute':'Mute','M')
}
function mute(){track.muted=!track.muted;if(!+$('level').value){$('level').value=.8;track.muted=false}volume()}
function full(){
  if(document.fullscreenElement)document.exitFullscreen()
  else if(sim.requestFullscreen)sim.requestFullscreen().catch(()=>message('Full screen is unavailable'))
  else if(sim.webkitRequestFullscreen)sim.webkitRequestFullscreen()
  else message('Use your browser’s full screen control')
}
document.addEventListener('fullscreenchange',()=>{
  const open=!!document.fullscreenElement
  setIcon($('full'),open?'shrink':'full',open?'Exit full screen':'Full screen','F')
})
function picker(id,labels,change){
  const pop=$(id)
  labels.forEach((v,i)=>{
    const b=document.createElement('button')
    b.textContent=v;b.onclick=()=>{change(i);menusOff()}
    pop.appendChild(b)
  })
}
function select(id,i){
  Array.from($(id).children).forEach((v,j)=>{
    v.classList.toggle('selected',j===i)
    v.setAttribute('aria-pressed',String(j===i))
  })
}
function cameraMode(i){
  mode=i;$('mode').querySelector('span').textContent=stage.names[i];select('cameras',i)
  if(i===4)message('Drag to orbit · Scroll to zoom · B to follow the ball')
  render();wake()
}
const rates=[.25,.5,.75,1,1.25,1.5,2]
function setRate(i){
  at=cursor;anchor=performance.now()
  rate=rates[i];track.playbackRate=rate
  reference.speed(rate)
  $('speed').textContent=rate+'×';select('speeds',i)
}
function setShot() {
  for(const key of ['target','height','bend']){
    const input=$(key)
    input.value=key==='target'?3.66-shot[key]:shot[key]
    input.previousElementSibling.querySelector('output').textContent=(+input.value).toFixed(2)+' m'
  }
  render()
}
for(const key of ['target','height','bend'])$(key).oninput=e=>{
  shot[key]=key==='target'?3.66-e.target.value:+e.target.value;setShot()
}
$('defaults').onclick=()=>{Object.assign(shot,stage.play.standardShot);$('trail').checked=!which;setShot()}
$('trail').onchange=()=>render()
$('review').onclick=()=>{menusOff();cameraMode(0);seek(stage.review);play()}
$('compare').onclick=()=>{
  menusOff()
  compare=!compare
  showComparison()
  if(!compare)syncSource()
  render();wake()
}
for(const button of $('cuebar').querySelectorAll('[data-cue]')){
  button.onclick=()=>{pause();menusOff();cameraMode(0);seek(+button.dataset.cue)}
}
$('play').onclick=toggle;$('full').onclick=full
$('reset').onclick=()=>{seek(0);play()}
$('mute').onclick=mute;$('level').oninput=()=>{track.muted=false;volume()}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
let resume=false
$('time').onpointerdown=()=>{resume=playing;pause()}
$('time').oninput=e=>seek(+e.target.value)
window.addEventListener('pointerup',()=>{if(resume&&cursor<duration)play();resume=false})
$('time').onpointermove=e=>{
  const b=$('time').getBoundingClientRect(), v=clamp(e.clientX-b.left,0,b.width), p=v/b.width*duration
  $('hint').textContent=timer(p)+' · '+(which?gap.action(p):p<1.25?'Run':p<3.2?'Hurdle':p<7?'Cut inside':p<9.42?'Strike':p<15?'Goal':p<23.8?'Replay':p<27.5?'Strike':'Goal')
  $('hint').style.left=clamp(v,65,b.width-65)+'px'
}
function setList(on){
  playlist=on
  $('both').setAttribute('aria-pressed',String(on))
}
function prepare(){
  stage=stages[which];track=stage.audio;duration=stage.seconds
  sim.classList.toggle('second',!!which)
  showComparison()
  $('one').setAttribute('aria-pressed',String(!which))
  $('two').setAttribute('aria-pressed',String(!!which))
  $('time').max=duration
  $('duration').textContent=' / '+timer(duration)
  $('post').textContent=which?'Inside right post':'Inside left post'
  document.querySelectorAll('.tick').forEach((el,i)=>el.style.left=stage.ticks[i]/duration*100+'%')
  $('cameras').replaceChildren()
  picker('cameras',stage.names,cameraMode)
  $('trail').checked=!which
  Object.assign(shot,stage.play.standardShot)
  Object.assign(orbit,{az:which?2.82:-.47,el:.172,r:4.78,ball:false})
  mode=0;select('cameras',0);$('mode').querySelector('span').textContent=angles[0]
  volume();setShot();showState()
}
function choose(index,sequence=false){
  sim.classList.remove('clean')
  const muted=track.muted
  pause();menusOff();setList(sequence)
  cursor=0;which=index;stages[which].audio.muted=muted
  $('toast').classList.remove('show')
  prepare();play()
}
$('one').onclick=()=>choose(0)
$('two').onclick=()=>choose(1)
$('both').onclick=()=>playlist?setList(false):choose(0,true)
$('scenes').onpointerleave=wake
picker('speeds',rates.map(v=>v+'×'),setRate)
document.querySelectorAll('.picker').forEach(el=>{
  const btn=el.firstElementChild,list=btn.nextElementSibling
  btn.onclick=()=>{
    const open=list.hidden
    menusOff();list.hidden=!open;btn.setAttribute('aria-expanded',String(open));wake()
  }
})
window.addEventListener('pointerdown',ev=>{if(!ev.target.closest('.picker'))menusOff()})
sim.onpointermove=()=>{sim.classList.remove('clean');wake()}
$('control').onpointerleave=wake
canvas.onpointerdown=e=>{
  wake()
  if(e.button||drag||document.querySelector('.pop:not([hidden])'))return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,az:orbit.az,el:orbit.el,moved:false}
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  if(Math.hypot(x,y)>6)drag.moved=true
  if(drag.moved){
    if(mode!==4)cameraMode(4)
    orbit.az=drag.az-x*.008;orbit.el=clamp(drag.el+y*.006,-.28,1.52)
    render()
  }
}
canvas.onpointerup=e=>{if(drag&&drag.id===e.pointerId){if(!drag.moved)toggle();drag=null}}
canvas.onpointercancel=()=>{drag=null;resume=false}
canvas.onwheel=e=>{
  e.preventDefault()
  if(mode!==4)cameraMode(4)
  orbit.r=clamp(orbit.r*Math.exp(e.deltaY*.0018),1.5,24);render();wake()
}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key.startsWith('Arrow')&&e.target.matches('input:not(#time)'))return
  const key=e.key.toLowerCase(), act={
    ' ':toggle,k:toggle,r:()=>{seek(0);play()},m:mute,f:full,c:()=>cameraMode((mode+1)%stage.names.length),g:()=>choose(1-which),
    arrowleft:()=>seek(cursor-1),arrowright:()=>seek(cursor+1),',':()=>step(-1),'.':()=>step(1),
    h:()=>{menusOff();sim.classList.toggle('clean')},home:()=>seek(0),end:()=>seek(duration),escape:menusOff,
    b:()=>{orbit.ball=!orbit.ball;cameraMode(4);message(orbit.ball?'Orbit · Ball':'Orbit · No. 10')},
    '[':()=>setRate(Math.max(0,rates.indexOf(rate)-1)),']':()=>setRate(Math.min(6,rates.indexOf(rate)+1))
  }[key]
  if(act||/^[1-6]$/.test(key)&&+key<=stage.names.length){e.preventDefault();wake();if(act)act();else cameraMode(+key-1)}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()})
window.addEventListener('error',()=>{if(!$('loading').hidden)$('loading').textContent='This broadcast needs WebGL 2. Try a hardware-accelerated browser.'})
setRate(3);prepare();setup()
