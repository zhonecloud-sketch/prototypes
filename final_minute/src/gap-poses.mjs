import {Vector3 as V} from '../../lib/three/build/three.module.js'
import {player,leg,arm,body,blend,gait,strikeL,strikeR,strikeBody,hinge,quat} from './player.mjs'
import {TAU,clamp,mix,sample,pulse,ease} from './play.mjs'
import {runner,other,ballAt,touchTimes,DEFLECT,standardShot} from './gap.mjs'
import {runOfficial,stopShot} from './officials.mjs'
export {stopShot}
const {sin,cos}=Math
const home=['wing','support','outside','passer']
// No. 2 opens his stride, slides on the right knee and catches his
// weight with his left palm. Keep the heel extended through the deflection.
const tackle=[
  // Field time, hip, pitch, bank, chest turn, left and right ankle y/z
  [5.53,.777,.24, .09,-.33, .133,.23, .147,-.164],
  [5.68,.721,.29, .08,-.31, .162,.015,.091,-.204],
  [5.8, .727,.145,.045,-.25,.092,.264,.131,-.324],
  [5.89,.758,.042,.01,.045,.122,.454,.116,-.341],
  [5.98,.716,-.035,-.052,.291,.259,.638,.105,-.431],
  [6,   .695,-.076,-.067,.403,.364,.722,.109,-.454],
  [DEFLECT,.592,-.217,-.15,.719,.256,.745,.113,-.465],
  [6.13,.497,-.325,-.463,1.119,.096,.702,.113,-.481],
  [6.22,.382,-.266,-.675,1.397,.098,.742,.113,-.46],
  [6.34,.232,-.248,-.699,1.369,.103,.779,.113,-.45],
  [6.48,.163,-.264,-.502,1.296,.103,.779,.118,-.441],
  [6.79,.153,-.182,-.385,1.28,.106,.773,.114,-.43],
  [7.25,.164,-.139,-.287,1.24,.108,.758,.114,-.41],
  [9.6,.16,-.126,-.26,1.19,.109,.744,.114,-.403]
]
// No. 21 drives the left knee across, straightens the leg above the
// ball, then takes his next step towards goal. His trailing foot lifts too.
const challenge=[
  // Field time, hip, pitch, bank, chest turn, ankle y/z and toe angles
  [5.64,.806,.175,.051,-.19,.342,-.45,1.21, .128,.345,-.067],
  [5.72,.78,.119,.03,-.28, .371,-.264,.85, .089,.091,.021],
  [5.8,.801,.034,.071,-.36, .313,.068,.43, .116,-.176,.31],
  [5.9,.859,-.158,.092,-.56, .448,.526,.051, .147,-.385,.59],
  [5.966,.899,-.216,.105,-.676, .62,.688,-.19, .174,-.394,.763],
  [6,.914,-.24,.113,-.747, .591,.792,-.49, .194,-.36,.832],
  [DEFLECT,.918,-.263,.105,-.775, .556,.838,-.543, .231,-.293,.857],
  [6.126,.898,-.242,.076,-.73, .405,.749,-.372, .277,-.231,.812],
  [6.218,.836,-.144,.014,-.56, .199,.513,-.135, .3,-.287,.824],
  [6.281,.788,-.017,-.031,-.409, .089,.31,.004, .362,-.367,.946],
  [6.366,.802,.099,-.062,-.246, .096,-.049,.085, .332,-.117,.82],
  [6.478,.851,.171,-.053,-.138, .192,-.36,.625, .193,.246,.22],
  [6.58,.818,.224,-.036,-.067, .384,-.449,1.07, .09,.175,.01]
]
// Plant the sliding player's left palm in pitch coordinates. Let the
// elbow bend as the shoulder settles, without dragging the hand along.
function braceSlide(actor,l,t,chest){
  const weight=ease(6.183,6.325,t)
  if(!weight)return
  const {upper,fore,hand}=l
  const offset=new V(18.038,.09,-2.277).sub(upper.getWorldPosition(new V())).divideScalar(actor.scale)
  const shoulder=actor.root.quaternion.clone().multiply(chest)
  const oldUpper=upper.quaternion.clone(),oldFore=fore.quaternion.clone()
  const lower=hinge(upper,fore,hand,shoulder,offset,new V(-.56,.07,1),true,1)
  const palm=quat(-1.391,-2.28,-.419)
  hand.quaternion.slerp(lower.invert().multiply(palm),weight)
  upper.quaternion.slerp(oldUpper,1-weight)
  fore.quaternion.slerp(oldFore,1-weight)
}

// The left ankle sweeps through the ball while the planted right leg absorbs
// the turn. All running and shot poses use the original rig's joint lengths.
export function onField(actor,t,role,seed=0,settings=standardShot){
  if(role==='ref')return runOfficial(actor,t)
  const main=role==='hero', p=main?runner(t):other(t,role)
  const feed=role==='passer'?pulse(t,1.837,2.06,2.135,2.41):0
  const chase=role==='chase', tacklePose=role==='block'
  const slide=tacklePose?ease(5.475,5.72,t):0
  const reach=chase?pulse(t,5.595,5.74,6.476,6.647):0
  const cover=role==='centre'
  const set=cover?pulse(t,5.63,5.95,6.8,7.2):0
  const hop=set?pulse(t,6.47,6.736,6.79,6.94):0
  const shot=main?pulse(t,5.61,5.776,6.354,6.591):0
  const cheer=main||home.includes(role)?ease(6.94+seed*.035,7.92+seed*.055,t):0
  const protest=chase?ease(7.28,8.23,t):0
  const turn=main?-.255*pulse(t,2.34,2.61,2.77,3.2)+.302*pulse(t,4.54,4.85,4.97,5.48):0
  const running=ease(.35,3.3,p.speed)
  const phase=main?(t-.12)*2:t*(1.76+seed*.016)+seed*.27
  const wave=-sin(TAU*phase+.14), bump=cos(2*TAU*phase)
  const hit=main&&sample(strikeBody,t), fall=slide&&sample(tackle,t), lift=reach&&sample(challenge,t)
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
  }
  if(chase){
    // The near defender checks over his shoulder before opening up.
    shoulders+=.94*pulse(t,5.08,5.294,5.348,5.59)
    pitch-=.184*pulse(t,5.104,5.286,5.412,5.687)
  }
  if(slide||reach){
    const weight=slide||reach, k=fall||lift
    hip=mix(hip,k[0],weight)
    pitch=mix(pitch,k[1],weight)
    roll=mix(roll,k[2],weight)
    shoulders=mix(shoulders,k[3],weight)
    twist=mix(twist,reach?-.165:0,weight)
  }
  if(set){
    hip=mix(hip,.774+.108*hop,set)
    pitch=mix(pitch,.137-.18*hop,set)
    roll*=1-set
    shoulders=mix(shoulders,.53*ease(6.1,6.67,t),set)
    twist*=1-set
  }
  if(!main){
    // Turn over the shoulder the shot actually passes. No. 2 holds his
    // eyes on the strike for an instant, then leads the torso with his head.
    const [x,y,z]=ballAt(t,settings)
    const bearing=Math.atan2(x-p.x,z-p.z)-p.yaw
    const yaw=Math.atan2(sin(bearing),cos(bearing))
    look=clamp(yaw,-1.21,1.21)
    if(chase||tacklePose||cover){
      const tilt=Math.atan2((hip+.726)*actor.scale-y,Math.hypot(x-p.x,z-p.z))
      const follow=ease(DEFLECT,6.31,t)
      const gaze=tacklePose?mix(.063,yaw,follow):yaw
      const check=tacklePose?ease(5.7,5.97,t):1
      look=clamp(mix(look,gaze,check),shoulders-1.27,shoulders+1.27)
      chin=mix(chin,clamp(tilt,-.42,.28),follow)
    }else chin-=.39*pulse(t,6.11,6.56,7.02,7.57)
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
      const brace=ease(6.057,6.39,t), open=ease(5.945,6.147,t)
      boot=blend(boot,L?[.28,fall[4],fall[5],-.152,.391]:[.183+.216*brace,fall[6],fall[7],.194,-.75],slide)
      hand=blend(hand,L?[.154+1.058*open,.46-.122*brace,.323,.25*open,.048,.08]:
        [-.401-.013*brace,.361-.074*brace,.32+.3*brace,.17,.094,-.12],slide)
    }
    if(reach){
      const extend=pulse(t,5.731,5.993,6.11,6.366)
      boot=blend(boot,L?[.126+.052*extend,lift[4],lift[5],lift[6],-.174]:
        [.158+.16*extend,lift[7],lift[8],lift[9],-.25],reach)
      hand=blend(hand,L?[.51,.53+.61*extend,.33,-.14,.083,.088]:
        [-.421,.771+.761*extend,.684,.269,.074,-.031],reach)
    }
    if(set){
      // No. 17 shuffles sideways, gathers both feet for a short hop,
      // then lands with his arms behind his back.
      const stride=TAU*(t-6.18)/.36
      const step=1-ease(6.43,6.61,t)
      const swing=ease(.48,-.88,s*cos(stride))*step
      const width=.323-.189*sin(stride)*step-.189*hop
      boot=blend(boot,[width,.089+.162*swing+.054*hop,.074*s-.195*swing,
        .48*swing+.19*hop,.154*s],set)
      hand=blend(hand,[.567,.102,.263,shoulders+s*.068,.126],set)
    }
    // No. 21 lands on the boot that missed the ball. Hold it through
    // the first recovery step as the hips continue towards the goal.
    if(reach&&L){
      const plant=pulse(t,6.21,6.288,6.353,6.435)
      const dx=(17.275-p.x)/actor.scale,dz=(-4.385-p.z)/actor.scale
      boot=blend(boot,[dx*cos(p.yaw)-dz*sin(p.yaw),.089,
        dx*sin(p.yaw)+dz*cos(p.yaw),0,-.978-p.yaw],plant)
    }
    if(cheer||protest){
      const up=protest?2.65:main?1.531:1.88
      hand=blend(hand,[.35,up+.13*sin(7*t+s),.15,-.097*s,.045,-.14],Math.max(cheer,protest))
    }
    if(role==='press')hand=blend(hand,[.217,1.19,.269,-s*.136,.08,.016],pulse(t,1.84,2.06,2.23,2.65))
    leg(l,actor.rig.pelvis.quaternion,hip,boot,.022*reach+.01*slide)
    arm(l,chest,hand)
    if(slide&&L)braceSlide(actor,l,t,chest)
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
    update(t,settings){
      onField(main,t,'hero');stopShot(goalie,t)
      others.forEach(([role,actor],i)=>onField(actor,t,role,i,settings))
    }
  }
}
