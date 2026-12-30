import {atDate,controlledRates,date,outcome,percent,realms,sides,standings,summarize} from './stats.mjs';

const el=id=>document.getElementById(id);
const make=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
const limit=()=>Number(el('horizon').value);
const years=n=>n.toLocaleString('en-US')+' years';
const worlds=n=>n+(n===1?' world':' worlds');
const watchLink=seed=>'../../attk2/?watch=dominance&seed='+encodeURIComponent(seed);

function courtCard(realm,stats,initial) {
  const card=el('court').content.firstElementChild.cloneNode(true);
  card.querySelector('h3').textContent=realms[realm];
  card.querySelector('.seal').textContent=realm==='song'?'宋':'Β';
  card.querySelector('.start').textContent='Started with '+initial.toFixed(2)+'% of world land';
  for(const side of sides) {
    const {wins,rate,interval:[lo,hi],undecided}=stats[side];
    const row=make('div',undefined,side);
    const head=make('div',undefined,'line');
    head.append(make('strong',side==='before'?'Before':'After'),make('span',wins+' of '+worlds(stats.n)),make('b',percent(rate)));
    const track=make('div',undefined,'track');
    track.setAttribute('aria-hidden','true');
    const bar=make('div',undefined,'bar');
    bar.style.width=(100*rate)+'%';
    const range=make('div',undefined,'range');
    range.style.left=(100*lo)+'%';
    range.style.width=(100*(hi-lo))+'%';
    track.append(bar,range);
    const caption=make('div',undefined,'line bounds');
    caption.append(make('span','95% interval  '+percent(lo)+' – '+percent(hi)),make('span',undecided+' open'));
    row.append(head,track,caption);
    card.querySelector('.metrics').append(row);
  }
  const change=card.querySelector('.change');
  const signed=(stats.delta>0?'+':stats.delta<0?'−':'')+Math.abs(100*stats.delta).toFixed(1);
  change.append(make('b',signed),make('span','percentage points'));
  const movement=card.querySelector('.movement');
  const matched=[[stats.retained,'in both versions'],[stats.lost,'only before'],[stats.gained,'only after']]
    .filter(([n])=>n).map(([n,when])=>'on '+n+(n===1?' seed ':' seeds ')+when);
  movement.textContent=matched.length ? 'Won '+new Intl.ListFormat('en').format(matched)+'.'
    : 'No wins by this date in either version.';
  return card;
}

function spectatorCard(key,pairs) {
  const month=limit();
  const card=courtCard(key,summarize(pairs,key,month),pairs[0].before[key].opening);
  const example=pairs.find(p=>outcome(atDate(p,'after',month),month)===key);
  if(example) {
    const result=atDate(example,'after',month);
    const link=make('a','Watch a win in world '+example.trial,'arrow');
    link.href=watchLink(example.seed);
    const caption=date(result.month);
    const row=make('p',undefined,'example');
    row.append(link,make('small',caption));
    card.append(row);
  }
  return card;
}

async function showAutoplay() {
  const cards=el('autoplay-cards');
  try {
    const res=await fetch('./autoplay.json');
    if(!res.ok)throw Error('Missing autoplay data');
    const games=await res.json();
    cards.replaceChildren(...Object.keys(realms).map(key=>
      courtCard(key,controlledRates(games,key),games[0][key].initial)));
  } catch {
    cards.textContent='The autoplay data could not load. Download the CSV below for all results.';
  }
}

function verdict(row) {
  const td=make('td',undefined,'verdict');
  const status=outcome(row,limit());
  if (status==='ongoing') td.append(make('span','Open'));
  else if (status==='both-eliminated') {
    td.append(make('span','Both courts fell'),make('small',date(row.month)));
  }
  else {
    const winner=row.winner;
    const label=realms[status] ?? winner.founder ?? 'Breakaway court '+winner.id;
    td.append(make('span',label,status),make('small',date(row.month)+' · '+winner.share.toFixed(2)+'%'));
  }
  return td;
}

function showField(pairs) {
  const {ranked,rebels,fallen,open}=standings(pairs,limit());
  el('field').hidden=false;
  el('field-note').textContent='Outcomes by '+date(limit())+' in '+worlds(pairs.length)+' per version. Each column counts every world once.';
  el('standings').replaceChildren(...[...ranked,rebels,fallen,open].map(r=>{
    const row=make('tr');
    const name=make('th',r.name);
    name.scope='row';
    const delta=r.after-r.before;
    row.append(name,make('td',r.before),make('td',r.after),make('td',(delta>0?'+':'')+delta));
    return row;
  }));
}

function show(pairs) {
  let page=0;
  const lookup=el('world');
  const requested=new URLSearchParams(location.search).get('world');
  if(/^(?:[1-9]\d{0,2}|[a-fA-F0-9]{16})$/.test(requested??'')) lookup.value=requested;
  const perPage=10;
  const max=pairs[0].after.limitYears;
  for(const n of [100,300,500,1000].filter(n=>n<=max)) {
    el('horizon').add(new Option(years(n),String(n*12),n===max,n===max));
  }
  el('limit-note').textContent='Each run stopped when the game declared a winner, both founding courts fell, or '+years(max)+' passed. The time selector checks who had won by an earlier date. No time limit was imposed on the game itself.';
  const extra=pairs.flatMap(p=>Object.values(p.followup??{}));
  if(extra.length) {
    const longer=extra[0].limitYears;
    el('horizon').add(new Option(years(longer),String(longer*12)));
    el('limit-note').textContent+=' We also followed all '+extra.length+' open campaigns for up to '+years(longer)+' from the start. The last time option includes these longer observations.';
  }
  function table() {
    const kind=el('filter').value;
    const side=el('filter-version').value;
    const query=lookup.value.trim().toLowerCase();
    const number=/^\d{1,3}$/.test(query);
    const selected=pairs.filter(pair=>{
      if(query && (number ? pair.trial!==Number(query) : !pair.seed.startsWith(query))) return false;
      return kind==='all' || outcome(atDate(pair,side,limit()),limit())===kind;
    });
    const start=page*perPage;
    const rows=selected.slice(start,start+perPage);
    el('runs').replaceChildren();
    for(const pair of rows) {
      const tr=make('tr');
      const seed=make('td',undefined,'seed');
      const link=make('a','World '+pair.trial);
      link.href='?world='+pair.trial+'#ledger';
      const number=make('small');
      number.append(link);
      seed.append(number,make('code',pair.seed));
      const watch=make('a','Watch','arrow');
      watch.href=watchLink(pair.seed);
      watch.setAttribute('aria-label','Watch world '+pair.trial+' with the shared strategy');
      const action=make('td',undefined,'action');
      action.append(watch);
      tr.append(seed,verdict(atDate(pair,'before',limit())),verdict(atDate(pair,'after',limit())),action);
      el('runs').append(tr);
    }
    el('count').textContent=rows.length ? (start+1)+'–'+(start+rows.length)+' of '+worlds(selected.length) : 'No matching worlds';
    el('prev').disabled=!page;
    el('next').disabled=start+perPage>=selected.length;
  }
  function compare() {
    el('comparison').textContent='Wins by '+date(limit())+' · '+worlds(pairs.length);
    el('cards').replaceChildren(...Object.keys(realms).map(key=>spectatorCard(key,pairs)));
    showField(pairs);
    page=0;
    table();
  }
  el('horizon').onchange=compare;
  el('autoplay').addEventListener('toggle',showAutoplay,{once:true});
  lookup.oninput=el('filter-version').onchange=el('filter').onchange=()=>{page=0;table()};
  el('prev').onclick=()=>{page--;table()};
  el('next').onclick=()=>{page++;table()};
  compare();
  el('loading').hidden=true;
  el('results').hidden=false;
  if(location.hash==='#ledger')el('ledger').scrollIntoView();
}

try {
  const data=await fetch('./pairs.json');
  if(!data.ok)throw Error('Missing campaign data');
  show(await data.json());
} catch {
  el('loading').textContent='The campaign data could not load. Reload this page or download the CSV below.';
}
