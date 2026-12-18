// Optional expeditions span the late Han and Three Kingdoms eras.
// All frontier objectives and battlefields are original, hypothetical scenarios.
const frontier = [
  ['Loulan','樓蘭',89.91,40.50,'Shanshan','The salt road','oasis',15,'gate',
   'A caravan has vanished near Lop Nor. Reach the gate and reopen the eastern approach to the oases.',
   'Loulan was a settlement on the eastern Tarim routes. Shanshan sent envoys to Wei.'],
  ['Kucha','龜茲',82.94,41.72,'Kucha','Music of the north road','oasis',42,'captain',
   'Break the blockade at the northern caravan stop. Defeat the captain guarding the road.',
   'The oasis kingdom of Qiuci lay along the northern rim of the Tarim Basin. Han and Wei histories record diplomatic contacts.'],
  ['Khotan','于闐',79.82,37.11,'Khotan','Jade from the river','oasis',42,'gate',
   'Take the gate beyond the river to claim the southern caravan route.',
   'The Khotan court exchanged envoys with the Han and Wei. The marker is near the Yotkan archaeological site.'],
  ['Kashgar','疏勒',75.98,39.47,'Shule','The western pass','oasis',43,'all',
   'Quiet the western road by defeating all three guards at the pass.',
   'Shule appears in accounts of the Western Regions. This marker represents the Kashgar oasis, not a surveyed ancient wall.'],
  ['Huang valley','湟水',101.49,36.68,'Qiang groups','Valley of the herds','camp',14,'gate',
   'Secure the central camp overlooking the grazing grounds.',
   'Han records describe settlement, negotiation and fighting in the Huang River basin. This is a representative camp for several communities.'],
  ['Danhan','彈汗',113.34,41.37,'Xianbei','Under the steppe sky','camp',4,'captain',
   'Stop the riders before they scatter. Defeat the captain in the grasslands.',
   'Tanshihuai held court near Mount Danhan before the confederation fragmented. The camp location is approximate.'],
  ['Liucheng','柳城',120.39,41.52,'Wuhuan','White Wolf Mountain','fort',2,'all',
   'Win the hill approaches by defeating the defending companies.',
   'Cao Cao campaigned against Tadun and the Wuhuan in 207. The town marker is in the Chaoyang area.'],
  ['Gungnae','國內',126.18,41.13,'Goguryeo','Walls of the Yalu','fort',1,'gate',
   'Reach the stronghold between the river and the mountains.',
   'Gungnae and nearby Hwando were centres of Goguryeo. The kingdom traded and fought with its neighbours, including Wei.'],
  ['Buyeo court','夫餘',126.57,43.83,'Buyeo','Horses of the Songhua','camp',1,'captain',
   'Win the royal muster by defeating the mounted captain.',
   'Buyeo maintained relations with Han and Wei. The court is represented in the Jilin area. Its exact position is uncertain.'],
  ['Guya','狗邪',128.88,35.23,'Byeonhan','Iron at the strait','port',24,'all',
   'Defeat the harbour guards to reopen the iron route.',
   'The itinerary to Wa describes a crossing from the southern Korean coast. Guya is commonly associated with the Gimhae area.'],
  ['Ito','伊都',130.23,33.56,'Wa · Ito','Letters across the sea','port',51,'gate',
   'Cross the strait and reach the envoy station beyond the landing.',
   'Wei accounts describe Ito in northern Kyushu as a stop for envoys. This is not a proposed location for the court of Himiko.'],
  ['Óc Eo','扶南',105.15,10.81,'Funan','The monsoon harbour','port',41,'captain',
   'Land by the canals and defeat the port captain to open the southern trade route.',
   'The Book of Liang describes an embassy from Wu to Funan. Óc Eo represents the delta trading network. The precise itinerary is uncertain.']
].map(([name,zh,x,y,ruler,quest,kind,origin,goal,task,history],i)=>({
  name,zh,geo:[x,y],id:i+42,owner:100+i,flag:zh[0],ruler,region:ruler,quest,kind,origin,goal,task,history,
  neighbors:[origin],entry:[135,137,148,149,150]
}));
const places = [...hanSeats,...frontier];
const place = id=>places[id-1];
for(const p of frontier)place(p.origin).neighbors.push(p.id);
const objective = {gate:'Occupy the stronghold',captain:'Defeat the captain',all:'Defeat all defenders'};
const palette=['#b43925','#1e695e','#397599','#a7562b','#824263','#477154','#228482','#475b89','#673648','#99682b','#5c637c','#8a6632','#53594a','#355949','#653b77'];
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const s=clamp((x-a)/(b-a));return s*s*(3-2*s)}
function randomFor(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function siteKind(p){
  if(p.kind)return p.kind;
  return [21,22,24,26,37,39,41].includes(p.id)?'port':'fort'
}
function tileData(p){
  if(p.terrain)return Array.from(p.terrain,Number);
  const rng=randomFor(p.id*4949);
  const tiles=Array.from({length:156},(_,i)=>{
    const x=i%13,y=Math.floor(i/13),v=rng();
    if(p.kind==='port'&&x>8+Math.sin(y*.66)*1.7)return 4;
    if(p.kind==='oasis'&&x===Math.round(3+Math.sin(y*.88))&&y!==6)return 4;
    if(p.kind==='fort'&&y===5&&x!==6&&x!==10)return 4;
    if(x===6||y>=10)return 0;
    if(x<2||x>10)return v<.4?3:2;
    return v<.13?2:v<.34&&p.kind!=='oasis'?1:0
  });
  tiles[32]=6;tiles[55]=5;return tiles
}
