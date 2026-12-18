import {acrossChinaChronology,eventProvinceIds,provinceCurrentEvents} from '../event-chronicle.mjs?v=56';
import {presentEvent} from '../events.mjs?v=56';

// The campaign ledger includes national and local copies of some reports.
// Preserve the full text and date when merging, including the previous round.
export function campaignReports(g){
 const s=g.s,seen=new Set(),reports=[];
 function add(row){
  const year=row.year??s.year,month=row.month??s.month;
  const text=row.text?.trim();
  if(!text)return;
  const event=presentEvent(g,{...row.event,text});
  const key=[year,month,event.text].join('|');
  if(seen.has(key))return;
  seen.add(key);
  // Historical narratives can name a person and a city with the same
  // word (e.g. Dong Zhuo at Luoyang). Only infer explicit place references.
  const id=event.province??row.province??eventProvinceIds(g,row)[0];
  const p=s.provinces[id-1]||
    s.provinces.find(city=>['at ','in ','to ','from ','near ','of ','above '].some(prefix=>
      text.includes(prefix+city.name+'.')||text.includes(prefix+city.name+',')||
      text.includes(prefix+city.name+' ')));
  const urgent=event.kind==='war'||['flood','locust','uprising','epidemic','typhoon'].includes(event.art);
  const own=p?.owner===s.player;
  const priority=own&&urgent?0:own?1:urgent&&p?.neighbors.some(id=>s.provinces[id-1].owner===s.player)?2:
    event.kind==='history'?3:urgent?4:event.kind==='diplomacy'?5:6;
  reports.push({year,month,event,province:p?.id,priority,text:event.text});
 }
 for(const row of acrossChinaChronology(g))add(row);
 for(const {events} of provinceCurrentEvents(g))for(const event of events)add({...event,event});
 return reports.sort((a,b)=>a.priority-b.priority||b.year-a.year||b.month-a.month);
}
