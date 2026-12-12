import {
  T, TAU, group, mesh, scene, box, torus, disc, bead, lit, rand,
  paint, glow, amber, silver, light
} from './set.js';

const rock=paint(0x535790,.38,.72);
const stone=paint(0xad7c86,.32,.48);
const night=paint(0x1e2d60,.2,.71);
const dusk=paint(0x574982,.13,.53);
const pine=paint(0x193954,.15,.72);
const starlight=lit(0xffd9c4), ice=lit(0xa5e1ef);

function island(parent,x,y,z,r) {
  const town=group(parent,x,y,z);
  town.scale.setScalar(r);
  disc(town,stone,0,-.091,0,1,.187,.96,18);
  disc(town,rock,0,-.319,0,.96,.32,.739,18);
  disc(town,night,0,-.616,0,.74,.28,.334,18);
  for(let j=0;j<38;j++) {
    const a=rand()*TAU, w=.08+rand()*.17;
    const shard=disc(town,j%2?night:dusk,Math.sin(a)*.67,-.503,
      Math.cos(a)*.67,w,.24+rand()*.7,.028,5);
    shard.rotation.z=-Math.sin(a)*.62;
  }
  torus(town,amber,0,-.139,0,.992,.008).rotation.x=Math.PI/2;
  return town;
}

function trees(p,n,r) {
  for(let i=0;i<n;i++){
    const a=(rand()-.5)*Math.PI;
    const x=Math.sin(a)*r,z=-Math.cos(a)*r;
    const h=.11+rand()*.27;
    disc(p,night,x,.06,z,.016,.14,.017,6);
    disc(p,i%3?pine:dusk,x,h*.57+.031,z,.004,h,h*.246,7);
  }
}

function city(town) {
  for(let j=0;j<26;j++) {
    const x=rand()*1.44-.72,z=rand()*.83-.443;
    const h=.32+rand()**2*1.09;
    const b=group(town,x,0,z);
    box(b,j%2?rock:night,0,h/2,0,.174,h,.162);
    box(b,dusk,0,h,0,.122,.067,.14);
    if(j%4===0) disc(b,silver,0,h+.093,0,.004,.18,.004,6);
    for(let y=.12;y<h;y+=.09)
      if(rand()>.47) box(b,amber,0,y,.086,.092,.013,.006);
  }
}

export function islands(shot) {
  const road=shot===3||shot===4;
  const stage=group(scene);
  if(road) stage.rotation.y=.386;
  const sky=group(stage,0,road?.21:shot===5?1.47:-.38,-3.6);
  const sun=bead(sky,lit(0xffdc9c),shot===1?2.18:1.55,road?2.42:shot===5?1.24:2.37,-3,.524);
  glow(sun,0xff9437,0,0,.12,6,5,.66);
  for(let i=0;i<4;i++) {
    const orbit=torus(sky,lit(i%2?0xffbe80:0xe8938b),-.21,.84,-1.4,
      2.65+i*.42,.007);
    orbit.rotation.set(1.21,.4+i*.041,-.22);
    bead(orbit,amber,orbit.geometry.parameters.radius,0,0,.054);
  }
  for(let k=0;k<152;k++) {
    const x=(rand()-.5)*11;
    const y=.65+rand()*6;
    bead(sky,k%3?starlight:ice,x,y,-3.67,rand()**3*.018+.003,undefined,undefined,6);
  }
  for(let i=0;i<54;i++) {
    const x=(rand()-.5)*23;
    const h=rand()**2*2.7+1.38;
    const m=mesh(sky,new T.ConeGeometry(1.16,h,5),i%4?dusk:rock,x,h/2-2.08,-3.2+rand());
    m.rotation.z=(rand()-.5)*.51;
  }
  const a=island(sky,-2.7,.71,-.476,.86);
  city(a);
  const b=island(sky,3.04,.48,-.92,1.02);
  city(b);
  for (let i=0;i<13;i++) {
    const bank=group(sky,(rand()-.5)*10,rand()*.88-.71,rand()*2.4);
    const tint=paint(i%2?0xc594ab:0xae91b1,.09,.97);
    for(let j=0;j<9;j++) {
      const r=rand()*.47+.114;
      bead(bank,tint,rand()-.5,rand()*.22,rand()*.4,r,r*.58,r*.81,12);
    }
  }
  let town;
  if (!road) {
    const radius=shot===5?2.03:1.49;
    town=island(stage,0,shot===5?0:shot===1?-1.218:-1.771,0,radius);
    trees(town,19,.94);
    if(shot===1) city(town);
    else if(shot!==5) {
      disc(town,night,0,.052,0,.716,.117);
      disc(town,amber,0,.117,0,.656,.007);
      disc(town,rock,0,.119,0,.617,.012);
    }
    const halo=torus(town,lit(0xffda95),0,-.37,0,1.208,.008);
    halo.rotation.set(1.31,-.23,.13);
    bead(halo,amber,1.208,0,0,.043);
  }
  sky.position.y-=shot===5?.3:shot===2?1.21:shot===1?.39:0;
  light(stage,0xff8e7a,3.6,-2.41,2.1,-1.79);
  scene.fog=new T.Fog(0xbc849d,14.2,25);
  return {stage,sky,town};
}
