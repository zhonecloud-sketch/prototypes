import { demo } from './demo.js';

const article=document.querySelector('article');
const node=(tag,text,cls)=>{
  const el=document.createElement(tag);
  if(text) el.textContent=text;
  if(cls) el.className=cls;
  return el;
};
function link(text,id) {
  const btn=node('button',text,'link');
  btn.dataset.to=id;
  return btn;
}
function contact(text,href) {
  const a=node('a',text+' ↗');
  if(/^(https:\/\/|mailto:|tel:)/.test(href)) a.href=href;
  return a;
}

async function fetchRecords() {
  const r=await fetch('profile.yaml',{cache:'no-cache'});
  if(!r.ok || !window.jsyaml) throw Error('Could not load the profile');
  const d=window.jsyaml.load(await r.text());
  if(!d.basics||!d.work?.length||!d.achievements) throw Error('Incomplete profile');
  return d;
}

let records=fetchRecords().catch(()=>null);
let disposal,revision=0;
export function leave() {
  revision++;
  disposal?.();
  disposal=null;
}
function results(el,ids,d) {
  for(const key of ids||[]) {
    const item=d.achievements[key];
    if(item) el.append(link(item.label,key));
  }
}

const date=s=>s?.length===7?new Date(s+'-01T12:00Z').toLocaleDateString('en-GB',
  {month:'short',year:'numeric',timeZone:'UTC'}):s;
function job(w,d) {
  const el=node('details');
  el.id=w.id;
  const summary=node('summary',w.company);
  summary.append(node('small',date(w.start)+' – '+(w.current?'Present':date(w.end))+' · '+w.position));
  el.append(summary,node('p',w.story));
  for(const [label,items] of Object.entries(w.attributes||{}))
    el.append(node('h3',label),node('p',items.join(' · ')));
  for(const [kind,label] of [['work','Work sites'],['customers','Customers']]) {
    const locations=w.locations?.[kind];
    if(locations?.length) {
      el.append(node('h3',label));
      for(const site of locations) el.append(node('p',site.name));
    }
  }
  results(el,w.results,d);
  return el;
}

export async function read(id) {
  leave();
  const stamp=revision;
  article.replaceChildren();
  article.scrollTop=0;
  article.focus({preventScroll:true});
  const d=await records;
  if(stamp!==revision) return;
  const add=(...els)=>article.append(...els);
  const head=(label,title)=>add(node('div',label,'eyebrow'),node('h2',title));
  if(!d) {
    head('Reading view','Profile data unavailable');
    add(node('p','Check the connection, then try loading the profile again.'));
    const retry=node('button','Try again','primary');
    retry.onclick=()=>{records=fetchRecords().catch(()=>null);read(id)};
    add(retry);return;
  }
  const b=d.basics, item=d.achievements[id];
  if(item) {
    head(item.employer,item.label);
    if(item.result) add(node('p',item.result,'metric'));
    add(node('p',item.story));
    if(item.approach) add(node('h3','How I work'),node('p',item.approach));
    if(id==='colour'||id==='tearing') {
      const lab=node('div',null,'lab');
      add(lab,node('p',item.inspect));
      disposal=demo(lab,id);
    }
    if(item.related?.length) {
      add(node('h3','Related work'));
      results(article,item.related,d);
    }
    for(const w of d.work.filter(w=>w.results?.includes(id)))
      add(link(w.position,w.id));
  } else if(id==='education') {
    head(b.name,'Education');
    for(const e of d.education) add(node('h3',e.institution),node('p',e.studyType+' · '+e.area),
      node('p',e.start+' – '+e.end));
  } else if(id==='contact') {
    head(b.location.city+', '+b.location.country,b.name);
    add(node('p',b.invitation),contact(b.email,'mailto:'+b.email),
      contact(b.phone,'tel:'+b.phone.replace(/[^+0-9]/g,'')));
    for(const a of b.profiles) add(contact(a.network+' · '+a.handle,a.url));
  } else if(id==='career'||d.work.some(w=>w.id===id)) {
    head(b.name,'Career history');
    add(node('p','Work sites and customer locations are listed separately for each role.'));
    for(const w of d.work) add(job(w,d));
    if(id!=='career') {
      const selected=document.getElementById(id);
      selected.open=true;
      article.scrollTop=selected.offsetTop-article.offsetTop;
    }
  } else {
    if(id!=='index') {
      const img=node('img');
      img.src=b.portrait;img.alt=b.name;img.onerror=()=>img.remove();
      add(img);
      head(b.location.city+', '+b.location.country,b.name);
      add(node('p',b.label,'metric'),node('p',b.summary));
    } else head(b.name,'Profile index');
    add(link('Career history','career'),link('Education','education'),link('Contact','contact'));
    for(const value of d.signatureValues) {
      add(node('h3',value.label),node('p',value.story));
      results(article,value.results,d);
    }
  }
  if(item||id==='education'||id==='contact') add(link('All '+d.work.length+' career entries','career'));
  if(item||id==='education'||id==='career') add(link('Get in touch','contact'));
  if(id!=='profile') add(link('Complete profile','profile'));
}
article.addEventListener('click',e=>{
  const btn=e.target.closest('[data-to]');
  if(btn) read(btn.dataset.to);
});
