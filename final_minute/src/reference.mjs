// The clip runs on broadcast time. The animation maps that time to field
// time separately, including the slow motion and the referee replay.
export const start=163, end=180, length=end-start
export const frameRate=30
const videoId='evs534bh0c0'
const localPath='./through-the-gap.mp4'
const clamp=t=>Math.max(0,Math.min(length,t))
export const sourceFrame=time=>Math.min(length*frameRate-1,Math.floor(clamp(time)*frameRate+1e-6))
export function stepTime(time,delta){
  // Land slightly inside the requested frame to avoid rounding to its predecessor.
  const n=sourceFrame(time)+delta
  return n<=0?0:clamp(n/frameRate+.001)
}

export function clipStart(duration){
  if(!Number.isFinite(duration)||duration<length-.05)return null
  return duration>=end-.05?start:0
}
export const clipTime=(time,offset)=>clamp(time-offset)
export const videoTime=(cursor,offset)=>offset+clamp(cursor)

export function makeReference({changed,play,pause,notice}){
  const $=id=>document.getElementById(id)
  const source=$('source'),video=$('footage'),host=$('youtube'),info=$('sourceInfo')
  const file=$('file')
  const watch=$('watch')
  let active=false,initialized=false,kind='',offset=0,url='',timer,player,pending
  let requested=false,waiting=false,seekTarget=null,seekAt=0
  const linked=()=>active&&(kind==='local'||kind==='youtube')
  function display(next,text=''){
    kind=next
    video.hidden=next!=='local'
    host.hidden=next!=='youtube'
    info.hidden=!video.hidden||!host.hidden
    info.classList.toggle('unavailable',next==='missing')
    $('sourceMessage').textContent=text
    $('sourceActions').hidden=next!=='missing'
    $('changeFile').hidden=next==='missing'
    if(active)changed()
  }
  function removePlayer(){
    clearTimeout(timer)
    const old=player
    player=null
    old?.destroy()
    host.replaceChildren()
  }
  function missing(text){
    removePlayer()
    display('missing',text+'\nChoose the full video or the 17-second clip to sync both views.')
  }
  function seek(cursor){
    if(!linked())return
    const target=videoTime(cursor,offset)
    if(kind==='local'){
      if(Math.abs(video.currentTime-target)>.0001)video.currentTime=Math.min(video.duration,target)
    }else{
      if(cursor===0&&player.getCurrentTime()===0&&!requested)return
      // YouTube drops endSeconds after a seek. The shared clock also
      // enforces the end of the excerpt, including after a restart.
      seekTarget=target
      seekAt=performance.now()
      player.seekTo(target,true)
      if(!requested)player.pauseVideo()
    }
  }
  function speed(rate){
    video.playbackRate=rate
    if(kind==='youtube')player.setPlaybackRate(rate)
  }
  function run(cursor,rate){
    if(!linked())return
    requested=true
    speed(rate)
    if(kind==='local'){
      if(Math.abs(video.currentTime-videoTime(cursor,offset))>.014)seek(cursor)
      video.play().catch(e=>{
        if(!requested||e.name==='AbortError')return
        pause()
        notice('Press Play to start both views.')
      })
    }else{
      const time=player.getCurrentTime()
      if(Math.abs(time-videoTime(cursor,start))>.04)seek(cursor)
      player.playVideo()
    }
  }
  function stop(){
    requested=false
    video.pause()
    if(kind==='youtube')player.pauseVideo()
  }
  function read(cursor){
    if(active&&(kind==='loading'||kind==='connecting'))return {time:cursor,stalled:true}
    if(!linked())return null
    if(kind==='local'){
      return {time:video.ended?length:clipTime(video.currentTime,offset),
        stalled:!video.ended&&(waiting||video.seeking||video.paused||video.readyState<2)}
    }
    const state=player.getPlayerState(),time=player.getCurrentTime()
    if(seekTarget!==null){
      if(Math.abs(time-seekTarget)>.25 && performance.now()-seekAt<1800)
        return {time:clipTime(seekTarget,start),stalled:true}
      seekTarget=null
    }
    return {time:state===0?length:clipTime(time,start),stalled:state!==1&&state!==0}
  }
  function connectYouTube(){
    if(location.protocol==='file:'){
      missing('This upload only plays on YouTube.')
      return
    }
    display('connecting','Connecting to YouTube…')
    timer=setTimeout(()=>missing('YouTube did not respond.'),9000)
    function create(){
      if(kind!=='connecting')return
      const slot=document.createElement('div')
      host.replaceChildren(slot)
      player=new window.YT.Player(slot,{
        width:'100%',height:'100%',videoId,
        playerVars:{start,end,origin:location.origin,playsinline:1,controls:0,disablekb:1,fs:0,rel:0},
        events:{
          onReady({target}){
            if(target!==player)return
            clearTimeout(timer)
            target.mute()
            offset=start
            display('youtube')
          },
          onError({target,data}){
            if(target!==player)return
            missing(data===101||data===150?'This upload only plays on YouTube.':'YouTube could not play this video.')
          },
          onAutoplayBlocked({target}){
            if(target!==player||!active)return
            pause()
            notice('Press Play on the original to start both views.')
          },
          onStateChange({target,data}){
            if(target!==player||!active||kind!=='youtube')return
            if(data===1&&!requested){
              if(seekTarget!==null&&performance.now()-seekAt<1000)target.pauseVideo()
              else play()
            }
            if(data===2&&requested&&seekTarget===null)pause()
          }
        }
      })
    }
    if(window.YT?.Player)create()
    else{
      const script=document.createElement('script')
      window.onYouTubeIframeAPIReady=create
      script.src='https://www.youtube.com/iframe_api'
      script.onerror=()=>{if(kind==='connecting')missing('YouTube is unavailable.')}
      document.head.append(script)
    }
  }
  async function loadLocal(selected){
    stop()
    removePlayer()
    pending?.abort()
    pending=null
    waiting=false
    seekTarget=null
    if(url)URL.revokeObjectURL(url)
    url=''
    display('loading','Loading the original…')
    // Some simple static servers ignore Range and only allow playback
    // from zero. In that case make the local file seekable as a Blob.
    let media=selected
    if(!selected&&location.protocol!=='file:'){
      pending=new AbortController()
      const {signal}=pending
      try{
        const response=await fetch(localPath,{signal})
        if(!response.ok||response.headers.get('content-type')?.includes('text/html')){
          response.body?.cancel()
          connectYouTube()
          return
        }
        if(response.headers.get('accept-ranges')==='bytes')response.body?.cancel()
        else media=await response.blob()
      }catch{
        if(!signal.aborted)connectYouTube()
        return
      }
      if(signal.aborted)return
      pending=null
    }
    if(media)url=URL.createObjectURL(media)
    video.onerror=()=>{
      if(!selected&&kind==='loading')connectYouTube()
      else missing('This browser could not read the video.')
    }
    video.onloadedmetadata=()=>{
      const base=clipStart(video.duration)
      if(base===null){missing('The video must contain at least 17 seconds.');return}
      offset=base
      video.muted=true
      video.currentTime=base
      display('local')
    }
    video.src=url||localPath
  }
  video.onplaying=()=>{waiting=false}
  video.onwaiting=()=>{waiting=true}
  video.onclick=()=>requested?pause():play()
  $('changeFile').onclick=$('pick').onclick=()=>{pause();file.click()}
  // When embedding is unavailable, the external link opens at the
  // selected second. The range link above the frame always opens at 2:43.
  watch.onclick=()=>{
    pause()
    const second=Math.min(end-1,start+Math.floor(+$('time').value))
    watch.href='https://www.youtube.com/watch?v='+videoId+'&t='+second+'s'
  }
  file.onchange=()=>{
    if(file.files[0])loadLocal(file.files[0])
    file.value=''
  }
  source.ondragover=e=>{e.preventDefault();source.classList.add('dragging')}
  source.ondragleave=()=>source.classList.remove('dragging')
  source.ondrop=e=>{
    e.preventDefault()
    source.classList.remove('dragging')
    if(e.dataTransfer.files[0])loadLocal(e.dataTransfer.files[0])
  }
  return {read,seek,run,stop,speed,local:()=>active&&kind==='local',
    show(on){
      active=on
      if(!on)stop()
      else if(!initialized){initialized=true;loadLocal()}
    }
  }
}
