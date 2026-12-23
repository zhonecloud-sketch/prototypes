import {player,leg,arm,body,blend,gait,strikeL,strikeR,strikeBody} from './player.mjs'
import {TAU,clamp,mix,sample,pulse,ease} from './play.mjs'
import {runner,other,ballAt,touchTimes} from './gap.mjs'
import {runOfficial,stopShot} from './officials.mjs'
export {stopShot}
const {sin,cos}=Math
const home=['wing','support','outside','passer']
const tackle=[
  // Time, hip, lean, extended ankle height and reach, trailing boot.
  [5.73,.776,.28,.1,.23,.087,-.235],
  [5.89,.65,.094,.104,.426,.097,-.411],
  [5.98,.551,-.055,.155,.589,.095,-.537],
  [6.051,.458,-.24,.246,.745,.111,-.597],
  [6.149,.293,-.394,.171,.762,.123,-.528],
  [6.276,.151,-.621,.096,.749,.116,-.362],
  [6.47,.14,-.798,.092,.693,.122,-.253],
  [6.86,.149,-.902,.09,.631,.11,-.132],
  [7.25,.153,-.625,.09,.59,.109,-.15],
  [9.6,.154,-.532,.09,.571,.115,-.176]
]
// The left ankle sweeps through the ball while the planted right leg absorbs
// the turn. All running and shot poses use the original rig's joint lengths.
export function onField(actor,t,role,seed=0){
  if(role==='ref')return runOfficial(actor,t)
  const main=role==='hero', p=main?runner(t):other(t,role)
  const feed=role==='passer'?pulse(t,1.837,2.06,2.135,2.41):0
  const chase=role==='chase', tacklePose=role==='block'
  const slide=tacklePose?ease(5.63,5.907,t):0
  const reach=chase?pulse(t,5.704,6.02,6.12,6.45):0
  const shot=main?pulse(t,5.61,5.776,6.354,6.591):0
  const cheer=main||home.includes(role)?ease(6.94+seed*.035,7.92+seed*.055,t):0
  const protest=chase?ease(7.28,8.23,t):0
  const turn=main?-.255*pulse(t,2.34,2.61,2.77,3.2)+.302*pulse(t,4.54,4.85,4.97,5.48):0
  const running=ease(.35,3.3,p.speed)
  const phase=main?(t-.12)*2:t*(1.76+seed*.016)+seed*.27
  const wave=-sin(TAU*phase+.14), bump=cos(2*TAU*phase)
  const hit=sample(strikeBody,t), fall=sample(tackle,t)
  let hip=.868-running*(.051+.038*bump)-.127*Math.abs(turn)
  let pitch=.106+running*(main?.242:.189)+.039*bump+.16*Math.abs(turn)
  let twist=-.178*wave*running, shoulders=.245*wave*running+turn*.53
  let roll=turn-.058*running*wave, chin=main?.244+.101*sin(t*6):.152, look=0
  if(main){
    look=-.22*pulse(t,3.53,4.69,4.81,5.34)-.105*shot
    hip=mix(hip,hit[0],shot)
    twist=mix(twist,hit[1],shot)
    shoulders=mix(shoulders,hit[4]+.394,shot)+.099*pulse(t,4.66,5.24,5.48,5.777)
    look+=.292*pulse(t,4.72,5.34,6.08,6.4)
    twist+=.125*shot
    roll=mix(roll,hit[3]+.157*pulse(t,5.94,6,6.037,6.17),shot)
    pitch=mix(pitch,hit[2]-.129*pulse(t,5.94,6,6.04,6.159),shot)
    chin=mix(chin,hit[5],shot)-.154*ease(6.01,6.34,t)
  }else{
    const ball=ballAt(t)
    const delta=Math.atan2(ball[0]-p.x,ball[2]-p.z)-p.yaw
    look=clamp(Math.atan2(sin(delta),cos(delta)),-1.21,1.21)
    chin-=.39*pulse(t,6.11,6.56,7.02,7.57)
  }
  if(slide){
    hip=mix(hip,fall[0],slide);pitch=mix(pitch,fall[1],slide)
    roll=mix(roll,.12+.192*ease(6.16,6.54,t),slide)
    shoulders=mix(shoulders,-.59*ease(6,6.48,t),slide)
    twist*=1-slide
    look=mix(look,-1.18*ease(6.05,6.64,t),slide)
  }
  if(reach){
    hip=mix(hip,.806,reach);pitch=mix(pitch,-.167,reach)
    roll=mix(roll,.146,reach);twist=mix(twist,-.366,reach)
  }
  if(cheer){
    pitch=mix(pitch,main?.346+.056*sin(t*4):.151,cheer)
    roll=mix(roll,-.155+.063*cos(7*t),cheer)
    shoulders=mix(shoulders,.079*sin(5*t),cheer)
    look=mix(look,main?-.16+.126*cos(5*t):.45,cheer)
    chin=mix(chin,main?.086+.09*sin(4.33*t):-.15,cheer)
  }
  actor.root.position.set(p.x,0,p.z)
  actor.root.rotation.set(0,p.yaw,0)
  const chest=body(actor,hip,twist,pitch,roll,shoulders,look,chin)
  for(const l of actor.limbs){
    const s=l.s,L=s>0, drive=s*wave
    const [y,z,f]=sample(gait,(phase+(L?0:.5))%1)
    let boot=blend([.175,.089,.091*s,0,s*.222],[.115+.094*Math.abs(turn),y,z*clamp(p.speed/5.55,.6,1.12),f,.03*s],running)
    let hand=[.157+running*(.102+.832*drive),.164+running*(.135+.09*drive),.31+running*(.947-.237*drive),-s*(.12-.13*drive),.14+running*(.37-.254*drive),.047*drive]
    if(main&&L){
      for(const touch of touchTimes.slice(0,-1)){
        const dt=t-touch
        if(Math.abs(dt)<.085)boot=blend(boot,[.115,.133-dt*.47,.36+dt*(dt<0?.82:-1.29),-.027,.023],pulse(dt,-.061,0,0,.082))
      }
    }
    if(turn)hand[1]+=Math.abs(turn)*(s*turn>0?1.8:.86)
    if(shot){
      boot=blend(boot,sample(L?strikeL:strikeR,t),shot)
      const follow=ease(5.94,6.21,t)
      hand=blend(hand,L?[mix(.964,-.51,follow),.507,.865,-.24,.15,.06]:
        [mix(-.32,.779,follow),1.288-.437*follow,.216,.136,.049,.119],shot)
    }
    if(feed&&!L)boot=blend(boot,[.138,.127,.284+(t-2.11)*1.85,.027,-.28],feed)
    if(slide){
      const flop=ease(6.07,6.44,t)
      boot=blend(boot,L?[.277,fall[2],fall[3],-.152,.391]:[.403,fall[4],fall[5],.194,-.75],slide)
      hand=blend(hand,L?[.57,.644,.253,-.18,.106,.24]:[.348,.469+.395*flop,.1,.16,.06,-.22],slide)
    }
    if(reach){
      const stretch=ease(5.854,6.069,t), down=ease(6.09,6.27,t)
      boot=blend(boot,L?[.196,.453+.29*stretch-.42*down,.231+.582*stretch,-.169,-.131]:[.149,.119,-.23,.153,-.139],reach)
      hand=blend(hand,[.15*s,1.178,.266,-s*.154,.07,.062],reach)
    }
    if(cheer||protest){
      const up=protest?2.65:main?1.531:1.88
      hand=blend(hand,[.35,up+.13*sin(7*t+s),.15,-.097*s,.045,-.14],Math.max(cheer,protest))
    }
    if(role==='press')hand=blend(hand,[.217,1.19,.269,-s*.136,.08,.016],pulse(t,1.84,2.06,2.23,2.65))
    leg(l,actor.rig.pelvis.quaternion,hip,boot)
    arm(l,chest,hand)
  }
}
export function makeGapSquads(scene){
  const main=player(scene,'hero',0,10),goalie=player(scene,'cupkeeper',3,23)
  const others=[
    ['ref',3,0,1.072],['chase',3,21,1.039],['block',0,2,1.048],['passer',2,21,1.028],
    ['press',5,14,1.027],['nine',1,9,1.046],['centre',5,17,1.045],['wing',3,22,1.06],
    ['support',0,24,1.011],['far',3,15,1.048],['outside',4,11,1.02]
  ].map(([role,face,n,scale])=>[role,player(scene,role==='ref'?'ref':home.includes(role)?'home':'green',face,n,scale)])
  return {main,goalie,roles:Object.fromEntries(others),all:[main,goalie,...others.map(e=>e[1])],
    update(t){
      onField(main,t,'hero');stopShot(goalie,t)
      others.forEach(([role,actor],i)=>onField(actor,t,role,i))
    }
  }
}
