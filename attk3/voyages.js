// Optional commercial missions. The markers are places, not new Han provinces.
// Modern archaeological names distinguish uncertain sites from attested courts.
(function (root) {
  'use strict';
  const engine = () => root.HanEngine || require('./engine.js');
  function site(name, lon, lat, kind, note, source) {
    return { name, lon, lat, x:(lon-76)/70, y:(55-lat)/41, kind, note, source, core:false };
  }
  const missions = [
    {
      id:0, region:'Jiaozhi route', name:'Rice by the coast', days:62, cost:{gold:110,food:480},
      story:'Buy seed rice through Red River brokers and send it south in exchange for local planting advice.',
      benefit:'The receiving city gains 12% more grain production and up to 6 loyalty.',
      sites:[
        site('Trà Kiệu',108.23,15.82,'market',
          'A settlement in the Thu Bồn valley. Archaeology spans this period, but the date of the walls and the identity of the ruler in 208 are uncertain.',
          'https://doi.org/10.25501/SOAS.00040131'),
        site('Cổ Loa',105.873,21.113,'corridor',
          'Older ramparts on the Red River plain. Shi Xie governed the wider Jiaozhi region in 208. The map marks a river stop, not a surviving royal court.',
          'https://whc.unesco.org/en/tentativelists/7056/')
      ]
    },
    {
      id:1, region:'Upper Sutlej', name:'Tea on the high road', days:75, cost:{gold:170,food:940},
      story:'Underwrite a chain of traders carrying tea west across the plateau. Bring patterned cloth and beads back to market.',
      benefit:'The receiving city gains 18% more trade income and 180 gold.',
      sites:[
        site('Gurugyam',80.64,31.296,'corridor',
          'Tea reached this upper Sutlej valley around 200 CE. Finds at a burial site attest to exchange. No specific ruler or town name is certain.',
          'https://doi.org/10.1038/srep18955'),
        site('Chuvthag',79.783,31.483,'corridor',
          'Burials near present-day Zanda preserve beads, textiles and pottery. This marker represents the surrounding valley during the period of the burials.',
          'https://doi.org/10.1515/char-2016-0003')
      ]
    },
    {
      id:2, region:'Wa', name:'Crossing to Wa', days:66, cost:{gold:150,food:670},
      story:'Supply bronze mirrors to the island traders of Iki. Ask their partners farther east to accept your merchants’ seals.',
      benefit:'The receiving city gains 15% more trade income. Court prestige rises by up to 5.',
      sites:[
        site('Iki',129.765,33.758,'market',
          'Harunotsuji was the trading seat of the island polity of Iki. Excavations yielded pottery from the peninsula, Chinese coins and a copper weight.',
          'https://www.mlit.go.jp/tagengo-db/R4-00637.html'),
        site('Makimuku',135.84,34.546,'market',
          'A large settlement emerged in the Nara basin in the early third century. Its identification with Queen Himiko’s Yamatai remains disputed.',
          'https://online.bunka.go.jp/db/heritages/detail/275183')
      ]
    },
    {
      id:3, region:'Orkhon valley', name:'Remounts of the Orkhon', days:48, cost:{gold:155,food:730},
      story:'Offer bolts of silk to pastoral households for fresh horses. Bring experienced handlers home with the herd.',
      benefit:'The receiving garrison gains up to 18 training. Court prestige rises by up to 4.',
      sites:[
        site('Orkhon valley',102.8,47.25,'pasture',
          'Seasonal grazing lands in the Xianbei period. The identity of the herders at this site in 208 is uncertain. Karakorum arose many centuries later.',
          'https://whc.unesco.org/en/list/1081/'),
        site('Airagiin Gozgor',104.48,49.08,'pasture',
          'A district near modern Jargalant. Burials at Airagiin Gozgor have features linked to the Xiongnu and Xianbei. No fixed city or overlord is assumed.',
          'https://old.archeo.ru/izdaniya-1/vagnejshije-izdanija/pdf/2023Minyaev.pdf#page=80')
      ]
    },
    {
      id:4, region:'Byeonhan & Jinhan', name:'Iron from Byeonhan', days:38, cost:{gold:125,food:540},
      story:'Buy iron through the lower Nakdong markets. Send your smiths to study local fittings and reinforce the city gates.',
      benefit:'The receiving city gains up to 15 fortification and 10 garrison training.',
      sites:[
        site('Guya',128.87,35.24,'market',
          'A polity of Byeonhan in the Gimhae area. Iron circulated between the southern polities, the northern commanderies and Wa.',
          'https://encykorea.aks.ac.kr/Article/E0005920'),
        site('Saro',129.22,35.84,'market',
          'A polity of Jinhan, Saro grew in the Gyeongju basin. Later Silla chronicles place Naehae here in 196–230, though the early chronology is uncertain.',
          'https://encykorea.aks.ac.kr/Article/E0012585')
      ]
    }
  ];

  // Great-circle distance approximates the length of the feeder route. Each
  // itinerary also allows time for exchanges between its two named stops.
  const radians = Math.PI / 180;
  function km(a,b) {
    const dy = (a.lat-b.lat)*radians, dx = (a.lon-b.lon)*radians;
    const h = Math.sin(dy/2)**2 + Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin(dx/2)**2;
    return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
  }
  function distance(c,m) {
    return Math.min(km(c,m.sites[0]),km(c,m.sites[1]));
  }
  function court(s) {
    return s.player>=0 ? s.factions[s.player] : null;
  }
  function record(s) {
    return s.voyages?.owner===s.player ? s.voyages : null;
  }
  function closest(cities,m) {
    return cities.reduce((a,b)=>!a || distance(b,m)<distance(a,m) ? b : a,null);
  }
  function funded(c,m) {
    return c.gold>=m.cost.gold && c.food>=m.cost.food + Math.ceil(c.troops*30/200);
  }
  function list(s) {
    const f=court(s), book=record(s), active=book?.active;
    const owned=f ? s.cities.filter(c=>c.owner===s.player) : [];
    const staffed=owned.filter(c=>f.officers.some(o=>o.city===c.id && o.force===null));
    return missions.map(m=>{
      const ready=staffed.filter(c=>funded(c,m));
      const base=closest(ready.length ? ready : staffed.length ? staffed : owned,m);
      const road=f?.levels.roads || 0;
      let origin=base?.id ?? -1;
      let days=m.days+(base ? Math.ceil(distance(base,m)*(1-.1*road)/10) : 0);
      let remaining=days, progress=0, status='locked', reason='';
      const done=book?.done[m.id];
      if (done) {
        status='complete'; progress=1; remaining=0;
        origin=done.origin; days=done.days;
        reason='Delivered to '+s.cities[origin].name+'.';
      } else if (!f) reason='Observers can explore the routes.';
      else if (s.result || !owned.length) reason='Campaign ended.';
      else if (active?.id===m.id) {
        status='active'; origin=active.origin; days=active.days;
        remaining=Math.ceil(Math.max(0,active.arrive-s.day));
        progress=Math.min(1,Math.max(0,(s.day-active.depart)/days));
        reason='Returning to '+s.cities[origin].name+'.';
      } else if (active) reason='An envoy is already away.';
      else if (f.diplomacy==='isolate') reason='Choose trade or alliance to open the borders.';
      else if (!staffed.length) reason='Wait for an officer to return to a city.';
      else if (!ready.length) reason='One staffed city must cover the cost and retain 30 days of grain.';
      else {
        status='ready'; reason='Departs from '+base.name+'.';
      }
      return {...m,origin,days,remaining,progress,status,reason};
    });
  }
  function report(s,c,message) {
    engine().log(s,'treaty',message,s.player,c.id);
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
    }
  }
  function step(s) {
    const book=record(s), a=book?.active, f=court(s);
    if (!a || !f) return '';
    if (s.result) { book.active=null; return ''; }
    let c=s.cities[a.origin];
    const m=missions[a.id];
    if (c.owner!==s.player) {
      const refuge=closest(s.cities.filter(x=>x.owner===s.player),m);
      if (!refuge) { book.active=null; return ''; }
      const delay=Math.ceil(km(c,refuge)/25);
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
  const api={missions,list,start,step};
  root.HanVoyages=api;
  if (typeof module!=='undefined' && module.exports) module.exports=api;
})(typeof window==='undefined'?globalThis:window);
