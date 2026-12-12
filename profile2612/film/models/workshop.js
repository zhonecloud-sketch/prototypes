import {
  T, scene, group, box, disc, bead, tube, torus, path, mesh, light, glow, paint,
  brass, silver, dark, amber, lit, ivory, aim, accent
} from './set.js';
import { board, scale } from './optics.js';

function engineer(side,kind) {
  const guide=side<0;
  const skin=paint(kind==='B'?0xd8b091:guide?0xb47850:0xe1a277,.08,.63);
  const shirt=paint(guide?0x275476:0xdd6326,.09,.58);
  const collar=paint(guide?0x132f44:0x984019,.1,.52);
  const trouser=paint(0x202c3a,.1,.69);
  const hair=paint(guide?0x2d2423:0x1c1724,.04,.69);
  const actor=group(scene,side*1.04,0,guide?-.28:-.56);
  actor.name=guide?'mentor':'engineer';
  actor.scale.x=-side;
  actor.rotation.y=side*(guide?.15:.3);
  // Weight moves towards the bench. One hand rests while the other points.
  for (const z of [-1,1]) {
    const dx=z===1?-.19:.16;
    tube(actor,trouser,[dx,.13,z*.21],[dx*.32,.83,z*.19],.129,.172);
    tube(actor,trouser,[dx*.32,.76,z*.19],[0,1.47,z*.145],.17,.204);
    bead(actor,dark,dx+.074,.117,z*.21,.26,.105,.128);
    bead(actor,ivory,dx+.07,.057,z*.21,.261,.036,.13);
  }
  const torso=group(actor,0,1.34,0);
  torso.rotation.z=guide?-.245:-.33;
  const body=disc(torso,shirt,0,.407,0,.278,.835,.246);
  body.scale.z=1.43;
  bead(torso,shirt,0,.791,0,.274,.174,.419);
  bead(torso,collar,0,.013,0,.256,.066,.366);
  bead(torso,collar,0,.93,0,.186,.07,.21);
  tube(torso,skin,[0,.9,0],[.071,1.13,0],.123);
  const head=group(torso,.098,1.259,0);
  head.name='head';
  head.rotation.z=-.28;
  head.rotation.y=-.39;
  bead(head,skin,0,0,0,.265,.33,.244);
  bead(head,skin,.105,-.112,0,.163,.188,.201);
  bead(head,skin,.259,-.066,0,.062,.054,.052);
  bead(head,hair,-.049,.118,0,.285,.264,.271);
  bead(head,hair,-.187,-.04,0,.142,.223,.225);
  if(!guide) {
    bead(head,hair,-.313,.172,0,.154,.164,.169);
    bead(head,hair,-.229,-.1,0,.172,.207,.233);
  }
  for(const z of [-1,1]) {
    bead(head,hair,-.012,.044,z*.194,.122,.135,.069);
    bead(head,skin,-.026,-.073,z*.231,.061,.085,.043);
    bead(head,hair,.235,-.037,z*.118,.02,.014,.013);
    if(guide) {
      tube(head,dark,[0,-.007,z*.244],[.252,-.012,z*.194],.015);
      const glasses=torus(head,dark,.252,-.045,z*.106,.099,.013);
      glasses.rotation.y=1.41*z;
      glasses.scale.y=.68;
    }
    const leading=guide ? z===1 : z===-1;
    const arm=group(actor);
    arm.name=leading?'reach':'rest';
    const shoulder=[.155,2.095,z*.34];
    const elbow=leading?[.51,1.699,z*.422]:[.185,1.54,z*.385+.2];
    const hand=leading?[.992,1.52,z*.124+.493]:[.522,1.376,z*.34+.669];
    tube(arm,shirt,shoulder,elbow,.175,.134,32);
    bead(arm,shirt,...shoulder,.172);
    bead(arm,shirt,...elbow,.136);
    const elbow2=elbow.map((v,i)=>v*.36+hand[i]*.64);
    tube(arm,shirt,elbow,elbow2,.133,.119,32);
    tube(arm,collar,elbow2,elbow2.map((v,i)=>v*.84+hand[i]*.16),.119);
    tube(arm,skin,elbow2,hand,.087,.059);
    bead(arm,skin,...hand,.128,.067,.078);
    if(leading) tube(arm,skin,hand,[hand[0]+.173,1.474,hand[2]],.04,.021);
    arm.position.set(...shoulder);
    for(const part of arm.children) part.position.sub(arm.position);
  }
}

export function bench(kind) {
  const b=kind==='B',c=kind==='C';
  const wood=paint(0x995027,.08,.46);
  const iron=paint(0x284058,.63,.39);
  const lightbulb=lit(0xfff2cb);
  const bronze=paint(0xd88949,.56,.31);
  const base=group(scene);
  if(!c) {
    disc(base,iron,0,-.14,0,2.05,.28);
    disc(base,b?ivory:wood,0,.006,0,2.022,.038);
    scale(base,1.999,.031,140,b?dark:brass,.079);
    if(b) {
      const arc=group(base,0,1.275,-1.54);
      arc.rotation.x=1.22;
      for (let i=0;i<3;i++) torus(arc,i===1?bronze:dark,0,0,i*.157,2.121+i*.088,.053).rotation.x=-Math.PI*.5;
    }
  }
  for(const x of [-.645,.645]) for(const z of [-.26,.26])
    box(base,dark,x,.66,z+.34,.082,1.32,.084,.014);
  box(base,wood,0,1.26,.34,1.71,.103,1.175,.036);
  box(base,brass,0,1.234,.34,1.718,.017,1.177);
  box(base,iron,0,1.32,.34,1.598,.021,1.04);
  const device=group(base,0,1.351,.399);
  device.scale.setScalar(.289);
  device.rotation.y=-.27;
  board(device,'A');
  glow(base,0x6afaff,0,1.456,.43,.83,.32,.72);
  light(base,0x63efff,.47,0,1.542,.436);
  const monitor=group(base,.255,1.343,-.132);
  monitor.rotation.y=.1;
  box(monitor,dark,0,.19,0,.059,.28,.076);
  box(monitor,dark,0,.477,0,.712,.431,.043,.018);
  box(monitor,iron,0,.477,.026,.673,.391,.008);
  for(let i=0;i<6;i++)
    box(monitor,i%2?accent:amber,-.117,.612-i*.055,.033,.155+(i%3)*.079,.013,.008);
  path(monitor,accent,[[.062,.389,.033],[.14,.524,.033],[.173,.426,.033],
    [.212,.426,.033],[.26,.572,.033],[.31,.572,.033]],.007);
  for(let i=0;i<3;i++) {
    tube(base,silver,[.35,1.35,.599+i*.088],[.695,1.35,.527+i*.088],.014);
    tube(base,i?brass:amber,[.554,1.35,.558+i*.088],[.729,1.35,.52+i*.088],.026);
  }
  engineer(-1,kind);
  engineer(1,kind);
  const lamp=group(base,-.402,1.346,-.145);
  tube(lamp,bronze,[0,0,0],[0,1.198,0],.026);
  tube(lamp,bronze,[0,1.198,0],[.474,1.42,0],.026);
  disc(lamp,bronze,.474,1.34,0,.106,.161,.232);
  disc(lamp,lightbulb,.474,1.252,0,.224,.018);
  glow(lamp,0xffc885,.474,1.23,.12,1.45,.89,.67);
  light(lamp,0xffbe66,1.28,.474,1.08,.047);
  light(base,0xff8735,2.4,-1.7,2.1,-1);
  if(!b&&!c) {
    scene.environmentIntensity=.21;
    const bars=group(scene,0,0,-3);
    for(let i=-7;i<=7;i++){
      box(bars,dark,i*.48,1,0,.379,7,.395);
      box(bars,i%4===0?amber:iron,i*.48,1,.206,i%4===0?.031:.068,6.7,.012);
    }
    for(const y of [1,2.6,4]) box(bars,bronze,0,y,.24,10,.029,.068);
    glow(bars,0xfca95c,.57,1.871,.34,6.4,5,.73);
    scene.fog=new T.FogExp2(0x231728,.033);
  }
  aim(c?2.739:b?1.262:2.4,c?5.55:b?4.09:3.07,c?11.7:b?9.812:6.71,
    0,c?1.174:b?1.398:1.984,0,30);
}
