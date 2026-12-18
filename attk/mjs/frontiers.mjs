// Optional campaign geography. Native officer, rebel, ruler and province IDs
// stay stable. The border courts and their captains are scenario fiction.
// Each seat uses one existing painting, hex grid and matching deployment mask.
export const HAN_COUNT = 41;
export const FIRST_COURT = 16;
export const courts = [
  {name:'Shanshan', zh:'鄯善', seats:[
    ['Loulan','樓蘭',89.9,40.49,29], ['Yixun','伊循',88.76,36.95,32]
  ], officers:['An Rui','Mi Lan','Bo En','Jin Sa','An Mu']},
  {name:'Xianbei', zh:'鮮卑', seats:[
    ['Danhan','彈汗',114.8,42.3,7], ['Liucheng','柳城',120.43,41.56,17]
  ], officers:['Tuoba Lin','Ke Yan','Mu Rong','He Lan','Bai Chi']},
  {name:'Goguryeo', zh:'高句麗', seats:[
    ['Gungnae','國內',126.19,41.12,10], ['Okjeo','沃沮',128.04,39.91,20]
  ], officers:['Go Jin','Yeon Ha','Bu Ri','Hae Min','Song U']},
  {name:'Wa', zh:'倭', seats:[
    ['Ito','伊都',130.2,33.56,27], ['Usa','宇佐',131.36,33.53,22]
  ], officers:['Aya','Hiko','Kaya','Mio','Sora']},
  {name:'Linyi', zh:'林邑', seats:[
    ['Simhapura','僧伽補羅',108.21,15.82,40], ['Qusu','區粟',107.58,16.47,23]
  ], officers:['Sri Indra','Jaya','Vira','Rana','Devi']},
  {name:'Ailao', zh:'哀牢', seats:[
    ['Mengmao','勐卯',97.86,24.01,34], ['Lancang','瀾滄',99.94,22.56,31]
  ], officers:['Meng Su','Dao Yi','Shan Yu','Na Lu','Pu Bo']}
];
export const courtFor = id => courts[Math.floor((id-HAN_COUNT-1)/2)];
const seats = courts.flatMap(c => c.seats);
export const cityCount = HAN_COUNT + seats.length;
export const powerCount = FIRST_COURT + courts.length;
export const fieldFor = id => seats[id-HAN_COUNT-1]?.[4] ?? id;
export const frontierFields = grids => grids.length===HAN_COUNT ?
  grids.concat(seats.map(([, , , ,field]) => grids[field-1])) : grids;

// Only these two-way roads, mountain passes and maritime crossings extend
// the original graph. Screen distance is never an invasion test.
export const passes = [
  [15,42],[14,43],[42,43],                // Hexi corridor
  [4,44],[3,44],[44,45],[2,45],[1,45],   // northern steppe
  [45,46],[1,46],[46,47],                // Liaodong
  [47,48],[48,49],[26,48],               // sea lanes
  [41,51],[51,50],                       // southern coast
  [36,52],[52,53],[35,53],[41,53]        // western passes
];

const roster = (scenario,offset) => courts.flatMap((court,i) =>
  court.officers.map((name,j)=>{
    const k=i*5+j, leader=j===0, soldiers=[3500,4200,1600,2400,1300][j]+(i%3)*300;
    return {id:offset+k, rosterId:1000+k, name, zh:name, owner:FIRST_COURT+i,
      int:55+(k*13)%31, war:58+(k*11)%33, charm:62+(k*7)%25,
      ambition:55+(k*9)%38, loyalty:leader?100:83, virtue:67, benevolence:61,
      compatibility:35+i*20, soldiers, weapons:Math.floor(soldiers*.55),
      training:35+(k*5)%21, birth:scenario.year-24-k%17, serviceSince:scenario.year,
      blood:0, acted:false, sick:false, sex:['Aya','Mio','Devi'].includes(name)?'female':'male'};
  }));

export function addFrontiers(s,offset=s.officers.length){
  if(s.frontiers||s.provinces.length!==HAN_COUNT||s.campaignEnded)return s;
  s.frontiers={version:1,offset,completed:[]};
  const officers=roster(s,offset);
  for(const officer of officers)s.officers[officer.id]=officer;
  for(const [i,court] of courts.entries()){
    const owner=FIRST_COURT+i,home=HAN_COUNT+1+i*2,leader=officers[5*i];
    const relations=Object.fromEntries(Array.from({length:powerCount},(_,id)=>[id,50]));
    s.rulers.push({id:owner,leader:leader.id,name:leader.name,zh:leader.zh,home,
      advisor:null,trust:60,relations,alliances:[],hasDaughter:false,nativeFamilyFlags:0});
    for(const [j,[seat,seatZh,lon,lat]] of court.seats.entries()){
      const id=home+j, ids=officers.slice(i*5+(j?3:0),i*5+(j?5:3)).map(o=>o.id);
      s.provinces.push({id,seat,seatZh,name:seat,zh:seatZh,geo:[lon,lat],region:14+i,
        owner,governor:ids[0],officers:ids,hidden:[],unclaimed:[],neighbors:[],
        gold:j?470:900,food:j?21000:44000,population:j?82000:160000,
        land:58,loyalty:67,flood:48,horses:i===1?52:18,castle:j?3:5,
        ricePrice:50,merchant:true,taxed:false,delegate:'manual'});
    }
  }
  for(const ruler of s.rulers)for(let i=FIRST_COURT;i<powerCount;i++)ruler.relations[i]??=50;
  for(const [a,b] of passes){
    for(const [from,to] of [[a,b],[b,a]]){
      const p=s.provinces[from-1];
      p.neighbors=[...p.neighbors,to];
    }
  }
  return s;
}

// A custom ruler or historical arrivals may precede the appended roster in
// an upgraded save. Rebuild names, coordinates and roads from trusted data.
export function scenarioTemplate(s,original){
  if(s.frontiers===undefined)return original;
  const f=s.frontiers;
  if(!f||f.version!==1||!Number.isInteger(f.offset)||f.offset<255||
      f.offset+5*courts.length>s.officers?.length||f.offset>482||
      !Array.isArray(f.completed)||f.completed.length>powerCount*courts.length||
      new Set(f.completed).size!==f.completed.length||f.completed.some(key=>
        !Number.isInteger(key)||key<0||!s.rulers?.some(r=>r.id===Math.floor(key/courts.length))))
    throw Error('Invalid frontier campaign.');
  const template=addFrontiers(structuredClone(original),f.offset);
  for(const r of template.rulers.filter(r=>r.id>=FIRST_COURT)){
    if(!s.rulers.some(row=>row.id===r.id))throw Error('Missing frontier power.');
  }
  return template;
}

export function expeditions(s,owner=s.player){
  if(!s.frontiers)return [];
  return courts.map((c,i)=>{
    const cities=s.provinces.slice(HAN_COUNT+2*i,HAN_COUNT+2*i+2);
    const held=cities.filter(p=>p.owner===owner).length,key=owner*courts.length+i;
    return {name:c.name,cities,held,key,complete:s.frontiers.completed.includes(key)};
  });
}

// All holdings are possible starting points. These are planning hints
// across hostile and empty territory. War still checks the first link.
export function expeditionRoutes(s,owner=s.player){
  const queue=s.provinces.filter(p=>p.owner===owner);
  const paths=new Map(queue.map(p=>[p.id,[p]]));
  for(const p of queue){
    for(const id of p.neighbors){
      const next=s.provinces[id-1];
      if(paths.has(id)||!next.neighbors.includes(p.id))continue;
      paths.set(id,[...paths.get(p.id),next]);
      queue.push(next);
    }
  }
  return paths;
}

export function recordConquests(g){
  if(!g.s.frontiers)return;
  for(const owner of g.s.humanRulers)for(const q of expeditions(g.s,owner)){
    if(q.complete||q.held!==2||q.cities.some(p=>g.s.wars.some(w=>w.target===p.id)))continue;
    g.s.frontiers.completed.push(q.key);
    g.record(g.ruler(owner).name+' secured both cities of '+q.name+'. Expedition complete.',
      'war',{province:q.cities[0].id});
    Object.assign(g.s.lastEvent,{title:q.name+' secured',art:'occupation'});
    g.s.log[0].event={...g.s.lastEvent};
  }
}

export function diplomaticNeighbour(g,owner){
  return !g.s.frontiers||g.s.player<FIRST_COURT||g.s.provinces.some(p=>
    p.owner===g.s.player&&p.neighbors.some(id=>g.province(id).owner===owner));
}

// Share a single route check across the order form, AI and game engine.
// An unoccupied destination is reached with Move, never War.
export function invasionBlock(g,p,q){
  if(p.owner!==g.s.player||!p.neighbors.includes(q.id)||!q.neighbors.includes(p.id)||
     q.owner===255||q.owner===p.owner)return 'Attack an adjacent enemy province.';
  if(g.s.wars.some(b=>b.target===p.id||b.source===q.id||b.target===q.id||
      b.units.some(u=>u.origin===q.id||u.retreatProvince===q.id)))
    return 'Finish the ongoing siege involving these provinces.';
  if(g.ruler().alliances.includes(q.owner))return 'End the alliance before attacking this ruler.';
  return null;
}

// Small bilateral exchanges. Neither realm creates supplies. Human rulers
// must initiate a purchase themselves. One shipment per buyer per month.
export function tradePartners(g,p){
  if(!g.s.frontiers||p.owner===255||p.gold<20||p.food>2999000||
     p.lastCaravan===g.s.turn||g.s.provinceCompleted.includes(p.id)||
     (p.delegation&&p.delegate!=='manual')||g.s.wars.some(w=>w.target===p.id))return [];
  return p.neighbors.map(id=>g.province(id)).filter(q=>
    (p.id>HAN_COUNT||q.id>HAN_COUNT)&&q.neighbors.includes(p.id)&&q.owner!==255&&q.owner!==p.owner&&
    !g.isHuman(q.owner)&&q.food>=11000&&q.gold<=29980&&
    (g.ruler(q.owner).relations[p.owner]??50)<70&&
    !g.s.wars.some(w=>w.target===q.id));
}
export function tradeCaravan(g,args){
  const p=g.owned(args.province),q=tradePartners(g,p).find(q=>q.id===Number(args.target));
  if(!q)throw Error('Choose a linked frontier trading partner with surplus rice.');
  const agent=g.ready(p,args.officer),r=g.ruler(),other=g.ruler(q.owner);
  p.gold-=20;q.gold+=20;p.food+=1000;q.food-=1000;
  p.lastCaravan=g.s.turn;agent.acted=true;
  r.relations[q.owner]=other.relations[p.owner]=Math.max(0,(r.relations[q.owner]??50)-3);
  const text=g.record(p.name+' bought 1,000 rice from '+q.name+' for 20 gold. Relations improved.',
    'diplomacy',{province:p.id});
  g.s.log[0].event.title=g.s.lastEvent.title='Border trade';
  return text;
}
