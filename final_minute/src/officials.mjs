import {Vector3 as V,Quaternion as Q,Euler} from '../../lib/three/build/three.module.js'
import {arm,leg,quat,body,blend,hinge} from './player.mjs'
import {TAU,ease,mix,sample,pulse,clamp} from './play.mjs'
import {ballAt,other} from './gap.mjs'
const {sin,cos,PI}=Math

// The referee turns from the passer to the runner and settles into a jog.
// Each time is the middle of a support phase. Even steps use his left foot.
const plants=[1.421,1.794,2.186,2.532,2.854,3.167,3.481,3.8,4.113,
  4.439,4.778,5.115,5.478,5.857,6.219,6.572,6.941,7.313,7.712,8.144,8.635,9.147,9.743,10.34]
const steps=plants.map((t,i)=>[t,i*.5])
const stride=[
  // Phase, boot height, forward reach, toe angle
  [0,.088,0,0],[.061,.089,-.175,.006],[.12,.152,-.316,.389],
  [.194,.279,-.44,.86],[.284,.407,-.483,1.22],[.389,.42,-.362,1.14],
  [.515,.308,-.141,.823],[.61,.238,.063,.55],[.704,.18,.269,.225],
  [.798,.131,.363,.015],[.852,.105,.348,-.082],[.909,.09,.23,-.04],
  [.944,.088,.157,0],[1,.088,0,0]
]
export const refereePhase=t=>TAU*sample(steps,t)[0]
export function runOfficial(a,t){
  const p=other(t,'ref'), cycle=refereePhase(t), dash=ease(.28,3.02,p.speed)
  const swing=-sin(cycle+.102)*dash, bounce=cos(2*cycle)
  const check=pulse(t,2.08,2.62,2.74,3.52), bank=pulse(t,4.63,4.86,4.97,5.33)
  const twist=-.114*swing, roll=-.052*swing-.048*bank-.144*check
  const hip=.867-dash*(.031+.029*bounce)-.063*check
  const turn=.215*swing+.37*check+.061*bank
  const ball=ballAt(t)
  const bearing=Math.atan2(ball[0]-p.x,ball[2]-p.z)-p.yaw
  const look=clamp(Math.atan2(sin(bearing),cos(bearing)),-1.12,1.12)
  const chin=.115+.061*dash-.269*pulse(t,6,6.63,7.5,8.39)
  a.root.position.set(p.x,0,p.z)
  a.root.rotation.set(0,p.yaw,0)
  const chest=body(a,hip,twist,.072+dash*(.104+.018*bounce)+.097*check,roll,turn,look,chin)
  for(const l of a.limbs){
    const s=l.s, phase=cycle/TAU+(s<0?.5:0), u=phase%1
    const [y,z,pitch]=sample(stride,u)
    const stand=[.139,.088,s*.087,0,.13*s]
    const run=[.108,y,z*clamp(p.speed/4.6,.51,1.23),pitch,.027*s]
    // Hold the planted boot in field coordinates as the hip passes over it.
    const index=Math.round(phase)*2-(s<0?1:0)
    const lock=1-ease(.062,.185,Math.abs(phase-Math.round(phase)))
    if(lock && index>=0 && index<plants.length){
      const plant=other(plants[index],'ref')
      const dx=(plant.x-p.x)/a.scale+s*.108*cos(plant.yaw)
      const dz=(plant.z-p.z)/a.scale-s*.108*sin(plant.yaw)
      run[0]=mix(run[0],s*(dx*cos(p.yaw)-dz*sin(p.yaw)),lock)
      run[2]=mix(run[2],dx*sin(p.yaw)+dz*cos(p.yaw),lock)
      run[4]+=lock*(plant.yaw-p.yaw)
    }
    leg(l,a.rig.pelvis.quaternion,hip,blend(stand,run,dash))
    // Compact swing. The forearm folds across the ribs as it comes forward.
    const drive=s*swing, forward=Math.max(0,-drive)
    const hand=[.226+.655*drive,.171+.072*drive+.09*check,1.223-.29*drive,
      -s*(.126+.202*forward),.47+.14*forward,-.066*drive]
    arm(l,chest,blend([.098,.142,.368,-.072*s,.21,.01],hand,dash))
  }
}

// The wrist and ankle targets use a fixed horizontal basis in metres.
// Positive depth points diagonally towards the near corner flag.
// The field camera can orbit the action without changing any of these poses.
const frame=quat(0,-2.55), inverse=frame.clone().invert()
const dive=[
  // Field time, hip x/y/z, lateral tilt, forward tilt, heading, chest twist, gaze, chin
  [1.6,2.6,.795,-0.571,0,.01,-2.07,.02,-.01,.04],
  [4.08,2.9,.747,-0.891,.124,-.113,-2.106,.019,.083,.126],
  [5.82,3.104,.719,-1.441,.226,-.124,-2.031,-.022,.139,.157],
  [6.152,3.156,.694,-1.511,.296,-.122,-2.076,-.026,.134,.136],
  [6.347,3.201,0.675,-1.539,.349,-.143,-2.272,-.016,.157,.051],
  [6.485,3.238,0.599,-1.601,.408,-.057,-2.244,.028,.171,-.095],
  [6.598,3.26,.725,-1.764,.318,.016,-2.195,.072,.296,-.21],
  [6.667,3.281,0.891,-1.976,.247,.104,-2.148,.093,.364,-.281],
  [6.71,3.297,0.969,-2.111,.199,.143,-2.004,.133,.501,-.36],
  [6.748,3.31,1.016,-2.231,.174,.202,-1.82,.167,.698,-.436],
  [6.793,3.325,1.046,-2.373,.007,.287,-1.542,.337,.989,-.525],
  [6.845,3.342,1.038,-2.537,-.191,.528,-1.279,.503,1.258,-0.841],
  [6.9,3.36,1.027,-2.71,-.315,.663,-1.024,.613,1.487,-0.898],
  [6.966,3.382,.974,-2.918,-.423,.726,-.836,.614,1.525,-0.776],
  [7.055,3.411,.836,-3.198,-.485,.752,-.662,.531,1.421,-0.647],
  [7.143,3.44,.621,-3.475,-.534,.812,-.516,.41,1.214,-0.481],
  [7.212,3.463,.402,-3.693,-.552,.839,-.385,.315,1.04,-0.373],
  [7.271,3.483,.207,-3.854,-.565,.909,-.223,.219,.901,-0.392],
  [7.354,3.506,.201,-3.988,-.518,1.169,-.103,.156,.625,-0.487],
  [7.51,3.557,.191,-4.039,-.36,1.065,.051,.175,.708,-0.489],
  [7.664,3.6,.323,-4.023,-.22,.823,.211,.204,.742,-.231],
  [7.854,3.617,0.424,-3.979,-.059,.573,.419,.182,.624,-.204],
  [8.126,3.615,0.459,-3.912,.021,.187,.686,.119,.408,-.084],
  [8.45,3.611,0.446,-3.906,.015,.067,.801,.035,.18,.072],
  [9.85,3.61,0.446,-3.913,.024,.089,.831,.003,.093,.281]
]
// Left and right wrists relative to the pelvis. Load with low hands, raise
// the far glove first, meet at full reach, then sweep down into the brace.
const wrists=[
  [1,-.41,.083,.18, .052,.109,-.478],
  [5.91,-.526,.067,.213, .025,.103,-.54],
  [6.341,-.563,.102,.194, -.039,.14,-.565],
  [6.485,-.589,.155,.236, -.085,.181,-.6],
  [6.553,-.611,.294,.251, -.074,.367,-.569],
  [6.60,-.625,.444,.19, -.04,.55,-.484],
  [6.635,-.585,.583,.236, -.294,.737,-.317],
  [6.67,-.515,.743,.255, -.303,.832,-.172],
  [6.705,-.461,.845,.279, -.334,.93,-.041],
  [6.731,-.427,.919,.302, -.328,.955,.117],
  [6.748,-.46,.964,.312, -.398,.988,.179],
  [6.771,-.446,.928,.412, -.42,.938,.272],
  [6.793,-.497,.866,.501, -.51,.903,.368],
  [6.819,-.529,.681,.562, -.579,.829,.428],
  [6.845,-.524,.477,.63, -.61,.678,.46],
  [6.871,-.445,.288,.694, -.557,.501,.524],
  [6.897,-.428,.069,.678, -.478,.333,.591],
  [6.92,-.344,-.033,.721, -.371,.245,.623],
  [6.966,-.183,-.174,.707, -.257,.111,.684],
  [7.031,-.089,-.295,.682, -.239,.021,.615],
  [7.096,.037,-.31,.691, -.247,.031,.553],
  [7.193,.171,-.271,.684, -.179,.048,.54],
  [7.258,.311,-.122,.799, -.15,.021,.619],
  [7.362,.437,-.09,.756, -.115,-.049,.689],
  [7.53,.451,-.064,.699, -.079,-.067,.682],
  [7.609,.45,-.108,.658, -.068,-.083,.654],
  [7.718,.434,-.213,.602, -.037,-.174,.596],
  [7.889,.458,-.069,.548, .053,-.053,.567],
  [8.22,.443,-.024,.166, -.089,-.041,.403],
  [9.85,.363,-.046,.17, -.105,-.04,.389]
]
// Only planted feet have targets in pitch coordinates. Once both boots
// leave the turf, the legs follow the pelvis instead of chasing two points.
const ankles=[
  // time, lateral, height, depth, pitch, yaw, bank for each foot
  [1,-.136,.089,.247,0,-1.97,0, .162,.089,-.246,0,-2.39,0],
  [5.89,-.196,.089,.278,0,-1.861,0, .213,.089,-.311,0,-2.39,0],
  [6.352,-.181,.089,.308,0,-1.835,0, .242,.089,-.34,0,-2.357,0],
  [6.48,-.21,.113,.372,.104,-1.812,0, .29,.089,-.384,0,-2.299,0],
  [6.563,-.138,.093,.285,0,-1.798,0, .376,.123,-.49,.153,-2.203,0],
  [6.598,-.071,.097,.205,0,-1.798,0, .424,.16,-.514,.456,-2.133,0],
  [6.667,.074,.125,.031,.264,-1.75,0, .445,.191,-.439,.87,-1.923,-.127],
]

// Degrees, relative to the turning upper body. First the pelvic tilt, turn
// and bank, then hip pitch, outward swing, axial twist, knee and ankle
// for each leg. The right knee tucks in as the left heel swings behind.
const flight=[
  [6.55,  0, 0, 0,  -61,28,-20,85,-42,  -35,32,  5, 36, -3],
  [6.61,  0, 0, 0,  -49,21, -3,75,-38,  -14,31, -7, 15, 23],
  [6.67,  0, 0, 0,  -23, 8, 10,41,-13,   -2,23,-12,  8, 35],
  [6.748, 0, 0, 0,    3,-3, 12, 8, 34,    9,14,-15,  8, 34],
  [6.793, 2, 0, 6,   10, 1,  9,19, 28,    6, 8,-12, 14, 27],
  [6.845, 7, 4,18,   11, 5, 10,37, 20,   -7, 3,-18, 23, 21],
  [6.9,   8,10,24,   12,11, 10,50, 20,  -29, 5,-22, 39, 15],
  [6.966, 9,24,21,   15,28, -4,70, 20,  -65,22,-12, 73, 12],
  [7.055,15,37,16,   22,46,-14,68, 18,  -87,34, 16, 84, 12],
  [7.143,18,38,13,   22,47,-17,67, 17,  -90,36, 30, 89, 11],
  [7.212,19,38, 7,   22,47,-22,63, 15,  -87,41, 32, 92,  8],
  [7.271,12,29,-2,   22,47,-20,68, 12,  -58,47, 23,101,  5],
  [7.354, 2,21,-6,   14,38,-17,60,  5,  -45,47,  6, 83,  0],
  [7.51,  4, 4,-6,   18,34, 10,46,-12,  -35,47, -7, 80,-11],
  [7.664, 0, 3, 1,   -6,37, 23,84,-22,  -22,47, -7, 92,-23],
  [7.854, 2, 1,-3,  -12,12, 16,98,-27,  -20,41, -4,105,-29],
  [8.126, 0, 0, 0,   -2, 3, 10,104,-27,  -7,27,  2,108,-25],
  [8.45,  0, 0, 0,    5,10,  4,104,-28,   3,22, -2,105,-26],
  [9.85,  0, 0, 0,    4,10,  4,104,-28,   2,23, -2,106,-26]
]
const rad=PI/180
function bendHip(l,pitch,out,twist){
  // Flex about the pelvic X axis, swing out, then twist on the femur.
  l.thigh.rotation.set(clamp(pitch,-92,23)*rad,clamp(twist,-38,38)*rad,
    l.s*clamp(out,-10,47)*rad,'XZY')
}

// Two short steps per adjustment. Store each support point in the fixed
// pitch basis so the soles do not drift while the keeper tracks the run.
function shuffleKeys(times,i){
  return times.map(t=>{
    const [x,,z]=sample(dive,t), stance=sample(ankles,t)
    const point=new V(x,0,z).applyQuaternion(inverse)
    return [t,point.x+stance[i],point.z+stance[i+2]]
  })
}
const leftSet=shuffleKeys([1.6,2.415,3.359,4.213,5.046,5.797,6.352],0)
const rightSet=shuffleKeys([1.6,2.739,3.689,4.591,5.412,6.075],6)
function adjustFeet(ankle,t,steps){
  if(t>=steps.at(-1)[0])return
  const i=steps.findIndex(p=>p[0]>t)
  const [end,x,z]=steps[i], [,prevX,prevZ]=steps[Math.max(0,i-1)]
  const u=ease(end-.202,end,t)
  ankle.set(mix(prevX,x,u),.089+.042*sin(PI*u),mix(prevZ,z,u))
}

function reach(start,end,tip,parent,target,pole,isArm,s){
  const origin=start.getWorldPosition(new V()).applyQuaternion(inverse)
  return hinge(start,end,tip,parent,target.sub(origin),pole,isArm,s)
}

export function stopShot(a,t){
  const [x,y,z,bank,dip,yaw,turn,look,chin]=sample(dive,t)
  const rotation=quat(0,0,bank).multiply(quat(dip)).multiply(quat(0,yaw))
  a.root.position.set(x,y,z)
  a.root.quaternion.copy(frame).multiply(rotation)
  a.mesh.position.y=-.895
  const chest=body(a,.895,0,0,0,turn,look,chin)
  const shoulders=rotation.clone().multiply(chest)
  const hip=a.root.position.clone().applyQuaternion(inverse)
  const hands=sample(wrists,t), boots=sample(ankles,t)
  const lift=ease(6.55,6.615,t), pose=sample(flight,t)
  // Share the counter-rotation across the waist and spine. Preserve the
  // chest orientation so the gloves still meet on the same line.
  // Limit the combined rotation even when tilt, turn and bank peak together.
  const tilt=new Q().setFromEuler(new Euler(pose[0]*rad,pose[1]*rad,pose[2]*rad,'YXZ'))
  const pelvis=new Q().rotateTowards(tilt,44*rad)
  a.rig.pelvis.quaternion.copy(pelvis)
  const half=new Q().slerp(pelvis,.5)
  a.rig.waist.quaternion.premultiply(pelvis.invert()).multiply(half)
  a.rig.spine.quaternion.premultiply(half.invert())
  const stretch=pulse(t,6.49,6.74,6.805,6.967)
  const brace=ease(6.813,7.214,t), recover=ease(7.34,8.075,t)
  for(const l of a.limbs){
    const {s,upper,fore,hand,thigh,shin,foot,fingers}=l
    const i=s>0?0:6
    const j=s>0?3:8
    let pitch=pose[j], out=pose[j+1], twist=pose[j+2], knee=pose[j+3]
    const toe=quat(pose[j+4]*rad)
    if(lift<1){
      const ankle=hip.clone().add(new V(boots[i],boots[i+1]-y,boots[i+2]))
      adjustFeet(ankle,t,s>0?leftSet:rightSet)
      const pole=new V(.239*s,0,1).applyQuaternion(rotation)
      const shank=reach(thigh,shin,foot,rotation,ankle,pole,false,s)
      const hipAngles=new Euler().setFromQuaternion(thigh.quaternion,'XZY')
      pitch=mix(hipAngles.x/rad,pitch,lift)
      out=mix(s*hipAngles.z/rad,out,lift)
      twist=mix(hipAngles.y/rad,twist,lift)
      knee=mix(shin.rotation.x/rad,knee,lift)
      toe.slerp(shank.invert().multiply(quat(boots[i+3],boots[i+4],boots[i+5])),1-lift)
    }
    bendHip(l,pitch,out,twist)
    shin.rotation.set(clamp(knee,5,115)*rad,0,0)
    foot.quaternion.copy(toe)
    const wrist=hip.clone().add(new V().fromArray(hands,i/2))
    const elbow=new V(s*(.78+.53*stretch),-1+1.22*stretch+.52*brace,-.77+.71*recover).applyQuaternion(shoulders)
    elbow.lerp(new V(.207,-1,.72*s),1-ease(6.618,6.72,t))
    reach(upper,fore,hand,shoulders,wrist,elbow,true,s)
    hand.rotation.set(-.14*stretch-.47*brace*(1-recover),s*(.18+.46*stretch),-.053*s)
    for(const f of fingers)f.rotation.z=-s*(.126-.113*stretch-.095*brace+.2*recover)
  }
}
