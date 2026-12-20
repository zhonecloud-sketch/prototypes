// Merchants use the campaign districts and unfortified stages along their roads.
// Modern archaeological names distinguish uncertain sites from attested courts.
(function (root) {
  'use strict';
  const engine = () => root.HanEngine || require('./engine.js');
  const world=root.HanWorld || require('./world.js');
  const anchors=new Map(world.cities.map(c=>[c.name,c]));
  function site(name,kind, note,source) {
    const {lon,lat,x,y}=anchors.get(name);
    return {name,lon,lat,x,y,kind,note,source,core:false};
  }
  const missions = [
    {
      id:0, region:'Jiaozhi route', name:'Rice by the coast', days:62, cost:{gold:110,food:480},
      story:'Buy seed rice through Red River brokers and send it south in exchange for local planting advice.',
      benefit:'The receiving city gains 12% more grain production and up to 6 loyalty.',
      sites:[
        site('Trà Kiệu','market',
          'A settlement in the Thu Bồn valley. Archaeology spans this period, but the date of the walls and the identity of the ruler in 208 are uncertain.',
          'https://doi.org/10.25501/SOAS.00040131'),
        site('Cổ Loa','corridor',
          'Older ramparts on the Red River plain. Shi Xie governed the wider Jiaozhi region in 208. The map marks a river stop, not a surviving royal court.',
          'https://whc.unesco.org/en/tentativelists/7056/')
      ]
    },
    {
      id:1, region:'Upper Sutlej', name:'Tea on the high road', days:75, cost:{gold:170,food:940},
      story:'Underwrite a chain of traders carrying tea west across the plateau. Bring patterned cloth and beads back to market.',
      benefit:'The receiving city gains 18% more trade income and 180 gold.',
      sites:[
        site('Gurugyam','corridor',
          'Tea reached this upper Sutlej valley around 200 CE. Finds at a burial site attest to exchange. No specific ruler or town name is certain.',
          'https://doi.org/10.1038/srep18955'),
        site('Chuvthag','corridor',
          'Burials near present-day Zanda preserve beads, textiles and pottery. This marker represents the surrounding valley during the period of the burials.',
          'https://doi.org/10.1515/char-2016-0003')
      ]
    },
    {
      id:2, region:'Wa', name:'Crossing to Wa', days:66, cost:{gold:150,food:670},
      story:'Supply bronze mirrors to the island traders of Iki. Ask their partners farther east to accept your merchants’ seals.',
      benefit:'The receiving city gains 15% more trade income. Court prestige rises by up to 5.',
      sites:[
        site('Iki','market',
          'Harunotsuji was the trading seat of the island polity of Iki. Excavations yielded pottery from the peninsula, Chinese coins and a copper weight.',
          'https://www.mlit.go.jp/tagengo-db/R4-00637.html'),
        site('Makimuku','market',
          'A large settlement emerged in the Nara basin in the early third century. Its identification with Queen Himiko’s Yamatai remains disputed.',
          'https://online.bunka.go.jp/db/heritages/detail/275183')
      ]
    },
    {
      id:3, region:'Orkhon valley', name:'Remounts of the Orkhon', days:48, cost:{gold:155,food:730},
      story:'Offer bolts of silk to pastoral households for fresh horses. Bring experienced handlers home with the herd.',
      benefit:'The receiving garrison gains up to 18 training. Court prestige rises by up to 4.',
      sites:[
        site('Orkhon valley','pasture',
          'Seasonal grazing lands in the Xianbei period. The identity of the herders at this site in 208 is uncertain. Karakorum arose many centuries later.',
          'https://whc.unesco.org/en/list/1081/'),
        site('Airagiin Gozgor','pasture',
          'A district near modern Jargalant. Burials at Airagiin Gozgor have features linked to the Xiongnu and Xianbei. No fixed city or overlord is assumed.',
          'https://old.archeo.ru/izdaniya-1/vagnejshije-izdanija/pdf/2023Minyaev.pdf#page=80')
      ]
    },
    {
      id:4, region:'Byeonhan & Jinhan', name:'Iron from Byeonhan', days:38, cost:{gold:125,food:540},
      story:'Buy iron through the lower Nakdong markets. Send your smiths to study local fittings and reinforce the city gates.',
      benefit:'The receiving city gains up to 15 fortification and 10 garrison training.',
      sites:[
        site('Guya','market',
          'A polity of Byeonhan in the Gimhae area. Iron circulated between the southern polities, the northern commanderies and Wa.',
          'https://encykorea.aks.ac.kr/Article/E0005920'),
        site('Saro','market',
          'A polity of Jinhan, Saro grew in the Gyeongju basin. Later Silla chronicles place Naehae here in 196–230, though the early chronology is uncertain.',
          'https://encykorea.aks.ac.kr/Article/E0012585')
      ]
    },
    {
      id:5, region:'Western Regions', name:'Jade through Loulan', days:30, cost:{gold:195,food:1100},
      story:'Join the caravans at Dunhuang. Exchange silk for jade through the oasis markets of Shanshan and Khotan.',
      benefit:'The receiving city gains 16% more trade income and the court gains up to 6 prestige.',
      sites:[
        site('Loulan','market',
          'The town near Lop Nur kept the name Loulan. Han writers called the kingdom Shanshan. How much traffic passed here in 208 is uncertain.',
          'https://depts.washington.edu/silkroad/texts/weilue/notes4_6.html'),
        site('Khotan','market',
          'The kingdom of Yutian traded jade from rivers below the Kunlun range. The marker is near Yotkan, a proposed site of its capital.',
          'https://depts.washington.edu/silkroad/texts/hhshu/notes4.html')
      ]
    }
  ];

  // Keep geographic markers for older saves whose roads end at the gateways.
  const [rice,tea,wa,horses,iron,jade]=missions;
  const markers=new Map(missions.flatMap(m=>m.sites.map(p=>[p.name,p])));
  function route(...names) {
    return names.flatMap((name,i)=>{
      const via=anchors.get(names[i-1])?.via?.[name]||[];
      if(!markers.has(name))markers.set(name,site(name,name==='Yumen Pass'?'stage':'market'));
      return [...via,markers.get(name)];
    });
  }
  const hex=['Jicheng','Yunwu','Wuwei','Zhangye','Jiuquan','Ming’an','Dunhuang','Yumen Pass','Loulan','Yuni','Qiemo','Niya','Khotan'];
  rice.route=route('Longbian','Cổ Loa','Xupu','Trà Kiệu');
  tea.route=route(...hex,'Gurugyam','Chuvthag');
  wa.route=route('Chaoxian','Guya','Tsushima','Iki','Ito','Makimuku');
  horses.route=route('Jinyang','Pingcheng','Orkhon valley','Airagiin Gozgor');
  iron.route=route('Chaoxian','Guya','Saro');
  jade.route=route(...hex);
  jade.context='The Hexi commanderies lead west to Dunhuang. The route joins the Loulan and southern oasis roads for play. Markets use approximate regional names.';
  tea.context='Tea finds support exchange by about 200 CE. The high passes and handoffs shown here are conjectural. No single caravan is known to have made this trip.';
  wa.context='A third-century account describes the crossings through Tsushima and Iki. The onward voyage to Makimuku is a reconstruction.';
  horses.context='The desert and pasture stages stand for seasonal camps and water stops. Their positions are illustrative.';
  rice.context='The route follows the river plains and the coast. Rinan marks a region where the precise ports are uncertain.';
  iron.context='A coastal approach links the commanderies to the southern iron trade. The landing places are approximate.';

  // Only the civil network can cross political borders via intermediaries.
  // Distances follow the same sequence of stops that appears on the map.
  const radians = Math.PI / 180;
  function km(a,b) {
    const dy = (a.lat-b.lat)*radians, dx = (a.lon-b.lon)*radians;
    const h = Math.sin(dy/2)**2 + Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin(dx/2)**2;
    return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
  }
  const networks=new WeakMap();
  const distance=path=>path.reduce((n,p,i)=>i?n+km(path[i-1],p):0,0);
  const leg=(a,b)=>[a,...(a.via?.[b.name]||[]),b];
  const routeKm=(a,b)=>distance(leg(a,b));
  function corridors(s) {
    if (!networks.has(s.cities)) {
      const places=new Map(s.cities.map(c=>[c.name,c]));
      const paths=new Map();
      networks.set(s.cities,missions.map(m=>{
        // Legacy maps predate Jicheng and connect directly to Yunwu.
        const stops=m.route.filter(p=>p.name!=='Jicheng'||places.has(p.name)).map(p=>places.get(p.name)||p);
        const sites=m.sites.map(p=>places.get(p.name)||p);
        // Reach the first trading partner directly from either side of the
        // corridor. A court at the far end need not double back via Han lands.
        const first=stops.find(p=>sites.includes(p));
        const last=stops.at(-1);
        const gates=first.id==null?[stops[0]]:[first,last];
        for(const gate of gates)if(gate.id!=null&&!paths.has(gate))
          paths.set(gate,engine().pathsTo(s,gate,routeKm));
        return {m,stops,sites,gates,paths};
      }));
    }
    return networks.get(s.cities);
  }
  function itinerary(origin,{stops,gates,paths}) {
    if(!origin)return {path:stops,distance:distance(stops)};
    const [start,end]=gates;
    const reverse=end && paths.get(end).get(origin.id)?.cost<paths.get(start).get(origin.id)?.cost;
    const gate=reverse?end:start;
    const path=[];
    for(let c=origin;c&&c!==gate;){
      const next=paths.get(gate)?.get(c.id)?.next;
      path.push(c,...(c.via?.[next?.name]||[]));
      c=next;
    }
    const tail=stops.slice(stops.indexOf(start));
    path.push(...(reverse?tail.reverse():tail));
    return {path,distance:distance(path)};
  }
  function court(s) {
    return s.player>=0 ? s.factions[s.player] : null;
  }
  function record(s) {
    return s.voyages?.owner===s.player ? s.voyages : null;
  }
  function closest(cities,{paths,gates}) {
    const distance=c=>Math.min(...gates.map(g=>paths.get(g)?.get(c.id)?.cost??km(c,g)));
    return cities.reduce((a,b)=>!a || distance(b)<distance(a) ? b : a,null);
  }
  function funded(c,m) {
    return c.gold>=m.cost.gold && c.food>=m.cost.food + Math.ceil(engine().dailyGrain(c)*30);
  }
  function list(s) {
    const f=court(s), book=record(s), active=book?.active;
    const owned=f ? s.cities.filter(c=>c.owner===s.player) : [];
    const staffed=owned.filter(c=>f.officers.some(o=>o.city===c.id && o.force===null));
    return corridors(s).map(route=>{
      const {m}=route;
      const ready=staffed.filter(c=>funded(c,m));
      const base=closest(ready.length ? ready : staffed.length ? staffed : owned,route);
      const road=f?.levels.roads || 0;
      const done=book?.done[m.id];
      const journey=done||(active?.id===m.id?active:null);
      const origin=journey?.origin ?? base?.id ?? -1;
      const {path,distance}=itinerary(s.cities[origin],route);
      const days=journey?.days ?? m.days+Math.ceil(distance*(1-.1*road)/10);
      let remaining=days, progress=0, status='locked', reason='';
      if (done) {
        status='complete'; progress=1; remaining=0;
        reason='Delivered to '+s.cities[origin].name+'.';
      } else if (!f) reason='Observers can explore the routes.';
      else if (s.result || !owned.length) reason='Campaign ended.';
      else if (active?.id===m.id) {
        status='active';
        remaining=Math.ceil(Math.max(0,active.arrive-s.day));
        progress=Math.min(1,Math.max(0,(s.day-active.depart)/days));
        reason=(progress<.5?'Outbound from ':'Returning to ')+s.cities[origin].name+'.';
      } else if (active) reason='An envoy is already away.';
      else if (f.diplomacy==='isolate') reason='Choose trade or alliance to open the borders.';
      else if (!staffed.length) reason='Wait for an officer to return to a city.';
      else if (!ready.length) reason='One staffed city must cover the cost and retain 30 days of grain.';
      else {
        status='ready'; reason='Departs from '+base.name+'.';
      }
      return {...m,origin,days,remaining,progress,status,reason,path,distance,districts:route.sites};
    });
  }
  function report(s,c,message) {
    engine().log(s,'treaty',message,c.owner,c.id);
    return message;
  }
  function start(s,id) {
    const m=Number.isInteger(id) && list(s)[id];
    if (!m || m.status!=='ready') return {ok:false,message:m?.reason || 'Unknown expedition.'};
    const c=s.cities[m.origin];
    c.gold-=m.cost.gold; c.food-=m.cost.food;
    if (!record(s)) s.voyages={owner:s.player,done:{}};
    s.voyages.active={id,origin:c.id,depart:s.day,days:m.days,arrive:s.day+m.days};
    engine().tally(s);
    return {ok:true,message:report(s,c,c.name+' sends envoys on “'+m.name+'”.')};
  }
  function reward(c,f,id) {
    const boost=(unit,key,amount)=>{ unit[key]=Math.min(100,unit[key]+amount); };
    switch(id) {
      case 0: c.yield*=1.12; boost(c,'loyalty',6); break;
      case 1: c.commerce*=1.18; c.gold+=180; break;
      case 2: c.commerce*=1.15; boost(f,'prestige',5); break;
      case 3: boost(c,'training',18); boost(f,'prestige',4); break;
      case 4: boost(c,'fort',15); boost(c,'training',10); break;
      case 5: c.commerce*=1.16; boost(f,'prestige',6); break;
    }
  }
  function advance(s,book) {
    const a=book?.active, f=s.factions[book?.owner];
    if (!a || !f) return '';
    if (s.result?.reason==='eliminated' && f.cities) return '';
    if (s.result) { book.active=null; return ''; }
    let c=s.cities[a.origin];
    const m=missions[a.id];
    if (c.owner!==f.id) {
      const refuge=closest(s.cities.filter(x=>x.owner===f.id),corridors(s)[a.id]);
      if (!refuge) { book.active=null; return ''; }
      const delay=Math.ceil((engine().pathsTo(s,refuge,routeKm).get(c.id)?.cost ?? km(c,refuge))/25);
      a.origin=refuge.id; a.days+=delay; a.arrive+=delay;
      if (s.day<a.arrive) return report(s,refuge,'With '+c.name+' lost, the envoys divert to '+refuge.name+'.');
      c=refuge;
    }
    if (s.day<a.arrive) return '';
    reward(c,f,a.id);
    book.done[a.id]={origin:c.id,days:a.days,day:s.day};
    book.active=null;
    engine().tally(s);
    return report(s,c,'“'+m.name+'” returns to '+c.name+'. '+m.benefit);
  }
  function step(s) {
    for (const f of s.factions) if (f.voyages?.active) advance(s,f.voyages);
    return advance(s,record(s));
  }
  const api={missions,list,start,step,corridors,km,routeKm};
  root.HanVoyages=api;
  if (typeof module!=='undefined' && module.exports) module.exports=api;
})(typeof window==='undefined'?globalThis:window);
