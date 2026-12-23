import * as T from '../../lib/three.module.js'
import {clamp,timeAt,GOAL,standardShot} from './play.mjs'
import {stadium} from './stadium.mjs'
import {makeSquads} from './player.mjs'
import {matchProps} from './match.mjs'
import {direct, angles} from './director.mjs'

const $=id=>document.getElementById(id)
const canvas=$('pitch'), sim=$('sim'), track=$('sound')
const setIcon=(el,name,label,key)=>{
  el.querySelector('use').setAttribute('href','#i-'+name)
  el.setAttribute('aria-label',label);el.title=label+' ('+key+')'
}
const timer=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const shot={...standardShot}
const orbit={az:-.47,el:.172,r:4.78,ball:false}
let cursor=0,mode=0,rate=1,playing=false,silent=false,drag=null,fade,toast,raf,anchor,at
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
  const replay=cursor>=15
  $('rail').style.setProperty('--at',cursor*100/30+'%')
  $('time').value=cursor;$('elapsed').textContent=timer(cursor)
  $('clock').textContent=timer(88*60+55+t)
  $('home').textContent=t>=GOAL+.005||replay?2:1
  $('status').textContent=replay?'REPLAY':'LIVE'
  sim.classList.toggle('replay',replay)
  sim.classList.toggle('scored',!replay&&t>GOAL&&t<9.25)
}
function setup(){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(38,1,.05,290)
  const stadiumUpdate=stadium(scene), squad=makeSquads(scene), props=matchProps(scene,squad)
  let cap=1.75,slow=0,last=0
  function size(){
    const {clientWidth:w,clientHeight:h}=canvas
    camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,cap,Math.sqrt(3500000/(w*h))))
    renderer.setSize(w,h,false)
    if(!playing)render()
  }
  render=()=>{
    const t=timeAt(cursor), focus=direct(camera,cursor,t,mode,orbit,shot)
    stadiumUpdate(t,focus.x,focus.z);squad.update(t)
    props(t,shot,camera,$('trail').checked)
    renderer.render(scene,camera);ui(t)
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
  canvas.addEventListener('webglcontextrestored',size)
  size();$('loading').hidden=true
}
function showState(){
  if(playing)setIcon($('play'),'pause','Pause','Space')
  else if(cursor>=30)setIcon($('play'),'back','Replay','Space')
  else setIcon($('play'),'play','Play','Space')
  wake()
}
function tick(){
  if(!playing)return
  const elapsed=(performance.now()-anchor)*.001*rate
  cursor=clamp(silent?at+elapsed:track.ended?30:track.currentTime,0,30)
  if(cursor>=29.9999||!silent&&track.ended){cursor=30;pause()}
  render()
  if(playing)raf=requestAnimationFrame(tick)
}
function play(){
  if(cursor>=29.999)seek(0)
  if(playing)return
  playing=true;silent=false;at=cursor;anchor=performance.now()
  track.currentTime=cursor;track.playbackRate=rate
  track.play().catch(error=>{
    if(!playing||error.name==='AbortError')return
    silent=true;message('Sound unavailable in this browser')
  })
  showState()
  raf=requestAnimationFrame(tick)
}
function pause(){
  cancelAnimationFrame(raf);playing=false;track.pause();showState()
}
function toggle(){menusOff();playing?pause():play()}
function seek(p){
  cursor=clamp(p,0,30)
  if(cursor===30)pause()
  at=cursor;anchor=performance.now();track.currentTime=cursor
  render();showState()
}
function step(n){pause();seek((Math.round(cursor*60)+n)/60)}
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
  mode=i;$('mode').querySelector('span').textContent=angles[i];select('cameras',i)
  if(i===4)message('Drag to orbit · Scroll to zoom · B to follow the ball')
  render();wake()
}
const rates=[.25,.5,.75,1,1.25,1.5,2]
function setRate(i){
  at=cursor;anchor=performance.now()
  rate=rates[i];track.playbackRate=rate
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
$('defaults').onclick=()=>{Object.assign(shot,standardShot);$('trail').checked=true;setShot()}
$('trail').onchange=()=>render()
$('review').onclick=()=>{menusOff();seek(23.78);play()}
$('play').onclick=toggle;$('full').onclick=full
$('reset').onclick=()=>{seek(0);play()}
$('mute').onclick=mute;$('level').oninput=()=>{track.muted=false;volume()}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
let resume=false
$('time').onpointerdown=()=>{resume=playing;pause()}
$('time').oninput=e=>seek(+e.target.value)
window.addEventListener('pointerup',()=>{if(resume&&cursor<30)play();resume=false})
$('time').onpointermove=e=>{
  const b=$('time').getBoundingClientRect(), v=clamp(e.clientX-b.left,0,b.width), p=v/b.width*30
  $('hint').textContent=timer(p)+' · '+(p<1.25?'Run':p<3.2?'Hurdle':p<7?'Cut inside':p<9.42?'Strike':p<15?'Goal':p<23.8?'Replay':p<27.5?'Strike':'Goal')
  $('hint').style.left=clamp(v,65,b.width-65)+'px'
}
picker('cameras',angles,cameraMode);picker('speeds',rates.map(v=>v+'×'),setRate)
document.querySelectorAll('.picker').forEach(el=>{
  const btn=el.firstElementChild,list=btn.nextElementSibling
  btn.onclick=()=>{
    const open=list.hidden
    menusOff();list.hidden=!open;btn.setAttribute('aria-expanded',String(open));wake()
  }
})
window.addEventListener('pointerdown',ev=>{if(!ev.target.closest('.picker'))menusOff()})
sim.onpointermove=wake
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
    ' ':toggle,k:toggle,r:()=>{seek(0);play()},m:mute,f:full,c:()=>cameraMode((mode+1)%angles.length),
    arrowleft:()=>seek(cursor-1),arrowright:()=>seek(cursor+1),',':()=>step(-1),'.':()=>step(1),
    home:()=>seek(0),end:()=>seek(30),escape:menusOff,
    b:()=>{orbit.ball=!orbit.ball;cameraMode(4);message(orbit.ball?'Orbit · Ball':'Orbit · No. 10')},
    '[':()=>setRate(Math.max(0,rates.indexOf(rate)-1)),']':()=>setRate(Math.min(6,rates.indexOf(rate)+1))
  }[key]
  if(act||/^[1-5]$/.test(key)){e.preventDefault();wake();if(act)act();else cameraMode(+key-1)}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()})
window.addEventListener('error',()=>{if(!$('loading').hidden)$('loading').textContent='This broadcast needs WebGL 2. Try a hardware-accelerated browser.'})
volume();setRate(3);setShot();select('cameras',0);setup()
