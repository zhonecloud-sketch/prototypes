import {plans} from './policy.mjs';
import {campaigns,compare,Campaign,defaultSeed,describe,explain,founder,share} from './session.mjs';

const $ = id => document.getElementById(id);
const number = n => Math.round(n).toLocaleString('en-US');
const countLabel = (n,label) => number(n)+' '+label+(n===1?'':'s');
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const date = m => months[m%12]+' '+(1000+Math.floor(m/12));
const fields = {military:'Military',economy:'Economy',farming:'Farming'};
const descriptions = {
  dynamic:'Review borders, rival growth, supplies and the deadline each month. Adapt research, diplomacy and attacks as the map changes.',
  frontier:'Claim the largest adjacent province. Attack neighbours with large provinces.',
  passes:'Look up to 12 claims ahead for routes to large provinces. Then target neighbours with large provinces.',
  reserve:'Look up to 12 claims ahead. Pause new attacks during revolts or when a large lead makes more wars risky.',
};

let frame, api, campaign, timer, playing=false, nextDraw=0, generation=0, worker;
let current = {realm:'song',seed:defaultSeed,years:1000,plan:'dynamic'};
const results = [];
let gameVersion;
const scenario = () => campaigns[current.realm];
const target = () => scenario().opening.dominance;
function pct(share) {
  const rounded = share.toFixed(2);
  // A rounded share just below the goal must not look like a victory.
  return (Number(rounded)===target() && share+1e-10<target() ? '<' : '')+rounded+'%';
}

function settings() {
  const {realm,seed,plan,years} = current;
  const {condition,dominance} = scenario().opening;
  return {realm,seed,plan,condition,...(dominance ? {dominance} : {years})};
}

// Older recordings are all timed Song campaigns.
const matches = (a,b) => a.seed===b.seed && (a.realm??'song')===(b.realm??'song') &&
  a.dominance===b.dominance && a.years===b.years;
function saveResult(result) {
  const i = results.findIndex(r => matches(r,result) && r.plan===result.plan);
  if (i < 0) results.push(result);
  else if (result.status!=='ongoing' || results[i].status==='ongoing') results[i]=result;
}

function controls() {
  const ready = Boolean(campaign && !worker && !campaign.done);
  $('play').disabled = !ready;
  $('play').textContent = campaign?.done ? 'Finished' : playing ? 'Pause' : campaign?.month ? 'Resume' : 'Autoplay';
  $('step').disabled = !ready || playing;
  $('speed').disabled = !ready;
  $('restart').disabled = Boolean(worker);
  $('search').disabled = !campaign;
  $('search').textContent = worker ? 'Cancel search' : 'Run search';
  $('download').disabled = !campaign;
  if (frame?.contentDocument) frame.contentDocument.body?.classList.toggle('playing',playing);
}

function fail(error) {
  clearTimeout(timer);
  playing = false;
  campaign = null;
  $('state').textContent = 'Stopped';
  $('loading').hidden = false;
  $('loading').textContent = error.message+' Select Restart to try again.';
  controls();
}

function updateScoreboard(rows) {
  if (!rows) {
    const selected = settings();
    rows=results.filter(r=>matches(r,selected)).sort(compare);
  }
  const body = $('scores');
  body.replaceChildren();
  $('table-wrap').hidden = !rows.length;
  for (const result of rows) {
    const tr = document.createElement('tr');
    if (result.plan === current.plan) tr.className='selected';
    const lead = result.share-result.rivalShare;
    const outcome = {won:'Won',lost:'Lost',eliminated:'Fell',ongoing:'Ongoing'}[result.status];
    const measure = target() ? date(result.month) : (lead>0?'+':'')+lead.toFixed(2);
    for (const text of [plans[result.plan].name,outcome,pct(result.share),measure]) {
      tr.insertCell().textContent = text;
    }
    const button = document.createElement('button');
    button.className = 'link';
    button.textContent = 'Play';
    button.setAttribute('aria-label','Play '+plans[result.plan].name+' from the start');
    button.disabled = Boolean(worker);
    button.onclick = () => launch({...current,plan:result.plan},true);
    tr.insertCell().append(button);
    body.append(tr);
  }
  const replay = rows.find(r=>r.plan===current.plan) ?? rows[0];
  $('review').hidden = !replay?.samples?.length || Boolean(worker);
  $('jump-results').hidden = !rows.length || Boolean(worker);
  if (replay?.samples?.length) {
    const slider = $('checkpoint');
    $('review-title').textContent = 'Review the recorded game · '+plans[replay.plan].name;
    slider.max = replay.samples.length-1;
    slider.value = slider.max;
    slider.oninput = () => {
      const s = replay.samples[Number(slider.value)];
      $('sample-date').textContent = date(s.month);
      $('sample-score').textContent = (s.rank?'Rank '+s.rank:'Eliminated')+' · '+number(s.provinces)+' provinces';
      $('sample-land').textContent = (s.courtName ?? scenario().name)+' '+s.share.toFixed(3)+'% · '+(s.rival ?? 'No rival')+' '+s.rivalShare.toFixed(3)+'%';
    };
    slider.oninput();
  }
  if (!worker) {
    $('search-note').textContent = target()
      ? 'The fastest win ranks first. Search compares up to '+scenario().searchYears+' years per plan. Autoplay has no deadline.'
      : rows.length
      ? 'Final standings for '+current.seed+' · '+number(current.years)+' years. Lead is in percentage points.'
      : 'Test all four plans on this seed. The search pauses autoplay and can take several minutes.';
  }
}

function drawOrders() {
  const {orders,counts} = campaign;
  $('totals').textContent = countLabel(counts.claim,'claim')+' · '+countLabel(counts.war,'war')+' declared · '+countLabel(counts.accepted,'peace deal')+
    (counts.tribute ? ' · '+countLabel(counts.tribute,'tribute request') : '');
  const list = $('orders');
  const expanded = new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.index));
  list.replaceChildren();
  for (let i=orders.length-1; i>=Math.max(0,orders.length-6); i--) {
    const order=orders[i];
    const li = document.createElement('li'), time = document.createElement('time');
    time.textContent = date(order.month);
    const action=order.action+(order.accepted===undefined ? '' : order.accepted?' · accepted':' · refused');
    li.append(time);
    if (order.why) {
      const details=document.createElement('details'), summary=document.createElement('summary');
      const reason=document.createElement('p');
      summary.textContent=action;
      reason.textContent=order.why;
      details.dataset.index=String(i);
      details.open=expanded.has(String(i));
      details.append(summary,reason);
      li.append(details);
    } else li.append(action);
    list.append(li);
  }
  if (!orders.length) {
    const li = document.createElement('li');
    li.textContent = 'Select Autoplay or Step month to issue orders.';
    list.append(li);
  }
}

function drawChanges() {
  const {reviews}=campaign;
  const changes=$('changes');
  changes.hidden=!reviews.length;
  if (changes.hidden) return;
  const list=$('decisions');
  list.replaceChildren();
  for (const review of reviews.slice(-6).reverse()) {
    const item=document.createElement('li'), title=document.createElement('b');
    title.textContent=date(review.month)+' · '+review.goal+' · '+fields[review.focus];
    item.append(title,review.why);
    list.append(item);
  }
}

function showDecision(w,p,order) {
  $('order').textContent = describe(w,order);
  $('why').textContent = explain(w,order);
  const focus=order.focus ?? 'military';
  const project=p.research;
  $('focus').textContent = project
    ? fields[project.field]+' research · '+countLabel(project.remaining,'month')+' left'
    : 'Research priority · '+fields[focus]+' level '+(p.tech[focus]+1);
  if (!order.focus) return;
  $('assessment').hidden=false;
  const options=order.candidates
    ? ' · '+countLabel(order.candidates,order.type==='claim'?'frontier province':'feasible target') : '';
  $('objective').textContent=order.goal+options;
  if (target()) {
    const deficit=target()-share(w,p);
    $('outlook').textContent=deficit<.01
      ? 'The court is within 0.01 percentage points of land dominance.'
      : 'The court needs another '+deficit.toFixed(2)+' percentage points of world land to win.';
  } else {
    const ahead=order.projected>=0;
    const horizon=Math.min(18,order.remaining);
    $('outlook').textContent=order.lead-order.projected>.0001
      ? 'If the margin keeps shrinking for '+countLabel(horizon,'month')+', '+scenario().name+' could be '+
        Math.abs(order.projected).toFixed(2)+' percentage points '+(ahead?'ahead.':'behind.')
      : (campaign.month===0?'No trend yet. ':'The land margin is steady or improving. ')+
        countLabel(order.remaining,'month')+' left.';
  }
  $('forces').textContent='Army at '+number(100*order.readiness)+'% of capacity · '+
    number(p.treasury)+' in the treasury'+(order.coalition?' · '+countLabel(order.coalition,'alliance member'):'');
  $('research').textContent=(project?'Next priority · '+fields[focus]+'. ':'')+order.focusReason;
}

function displayCourt(name) {
  const title=name+' · ATTK2 optimiser';
  if (document.title===title) return;
  document.title=title;
  document.querySelectorAll('[data-court]').forEach(el=>el.textContent=name);
}

function draw() {
  const {world:w,player:p,month,done} = campaign;
  displayCourt(p.name);
  const ranking = w.ranking;
  const rank = ranking.indexOf(p)+1, rival = ranking.find(c => c!==p);
  const ours = share(w,p), theirs = share(w,rival), high = Math.max(ours,theirs,target()??.001);
  const verdict = campaign.result();
  $('state').textContent = worker?'Searching':done ? (verdict.status==='won'?'Victory':p.alive?'Defeat':'Eliminated')
    : playing?'Autoplay':month?'Paused':'Ready';
  $('state').classList.toggle('live',playing || verdict?.status==='won');
  $('date').textContent = date(month);
  $('elapsed').textContent = target() ? pct(ours)+' of world land' : number(month)+' / '+number(current.years*12)+' months';
  $('progress').value = target() ? ours : month;
  $('land').textContent = pct(ours);
  document.querySelector('.realm').style.setProperty('--map-color',p.color);
  $('rival').style.setProperty('--map-color',rival?.color ?? 'transparent');
  $('land-bar').style.width = 100*ours/high+'%';
  $('rival').textContent = rival?.name ?? 'No rival';
  $('rival-land').textContent = pct(theirs);
  $('rival-bar').style.width = 100*theirs/high+'%';
  $('rank').textContent = rank ? 'Rank '+rank+' of '+ranking.length : 'Eliminated';
  $('margin').textContent = !p.alive?p.name+' lost its last province.' : ours===theirs
    ? 'Population breaks the tie.' : (ours>theirs?'Ahead by ':'Behind by ')+Math.abs(ours-theirs).toFixed(2)+' percentage points';
  frame.contentDocument.getElementById('song-view').hidden=!p.alive;
  $('provinces').textContent = number(p.cells.length);
  $('army').textContent = number(p.army);
  $('stability').textContent = number(p.stability)+' / 200';
  $('war-count').textContent = countLabel(w.activeWars(p.id).length,'active war');
  $('advice-title').textContent = done ? 'Campaign result' : 'Next order';
  $('assessment').hidden = true;
  $('focus').textContent = p.leader.name+(campaign.reviews.length?' · '+countLabel(campaign.reviews.length,'strategy update'):'');
  if (done) {
    $('order').textContent = w.winner ? w.winner.name+' wins' : p.name+' has fallen';
    $('why').textContent = w.winner ? 'The game awarded victory in '+date(month)+' with '+pct(w.winner.share)+' of the world’s land.'
      : 'Autoplay stopped when the founding realm lost its last province.';
    if (!worker) {
      saveResult({...verdict,samples:campaign.standings()});
      updateScoreboard();
    }
  } else {
    showDecision(w,p,campaign.next);
  }
  drawOrders();
  drawChanges();
  controls();
}

function render() {
  api.refreshCampaign(campaign.player.id);
  draw();
  nextDraw = performance.now()+350;
}

function pause() {
  clearTimeout(timer);
  playing=false;
  if (campaign) render();
}

function advance(one=false) {
  if (!campaign || (!playing && !one)) return;
  try {
    const speed = Number($('speed').value);
    const start = performance.now();
    const budget = one || speed===1 ? 0 : speed===0 ? 50 : 18;
    const count = one ? 1 : speed===0 ? Infinity : Math.max(1,Math.ceil(speed/10));
    let steps = 0;
    do {
      if (api.world !== campaign.world) throw Error('The embedded campaign changed.');
      if (api.presentationBlocks()) break;
      campaign.step(api.consumeEvents);
      steps++;
    } while (!campaign.done && steps<count && performance.now()-start<budget);
    if (campaign.done) playing = false;
    if (!playing || performance.now()>=nextDraw || speed===1) render();
    if (playing) {
      const delay = api.presentationBlocks()?100:speed ? 260*steps/speed : 0;
      timer = setTimeout(advance,Math.max(0,delay-(performance.now()-start)));
    }
  } catch (error) { fail(error); }
}

function start() {
  if (playing || !campaign || campaign.done || worker || document.hidden) return;
  playing=true;
  draw();
  timer = setTimeout(advance,0);
}

// Submit the same two forms used by a human player, then pause the native
// clock before it can run. The outer controls now own all monthly advances.
function found(doc) {
  const el = id => doc.getElementById(id);
  el('settlement').value='historical';
  el('settlement').dispatchEvent(new Event('change',{bubbles:true}));
  el('condition').value=scenario().opening.condition;
  el('condition').dispatchEvent(new Event('change',{bubbles:true}));
  if (target()) el('dominance').value=String(target());
  el('seed').value=current.seed;
  el('years').value=String(current.years);
  el('settings').requestSubmit();
  if (api.presentationBlocks()) throw Error('Disable founding pauses in presentation.yaml for autoplay.');
  const court = founder(api.world,current.realm);
  el('take-realm').value=String(court.id);
  el('take-realm').dispatchEvent(new Event('change',{bubbles:true}));
  el('rename').value=scenario().name;
  el('choose-role').requestSubmit();
  el('play').click();
  if (el('army-view').getAttribute('aria-pressed')==='true') el('army-view').click();
  campaign = new Campaign(api.world,current.plan,current.realm);
  if (campaign.world.options.seed !== current.seed || (!target() && campaign.world.options.years !== current.years)) {
    throw Error('The game did not accept these campaign settings.');
  }
  el('story-button').addEventListener('click',pause);
  const view = doc.createElement('button');
  view.id='song-view';
  view.className='quiet';
  const follow=el('follow-country');
  const updateView = () => { view.textContent=follow.checked?'World view':scenario().court==='song'?'Follow Song':'Follow Byzantium'; };
  follow.addEventListener('change',updateView);
  view.onclick=() => {
    api.showHome(!follow.checked);
    updateView();
  };
  doc.querySelector('.map-viewport').append(view);
  if (frame.clientWidth<=600) api.showHome(true);
  updateView();
}

function launch(options,autoplay) {
  clearTimeout(timer);
  playing=false;
  stopWorker();
  const request = ++generation;
  const {plan}=options;
  current = {...options};
  frame?.remove();
  window.scrollTo(0,0);
  api=campaign=null;
  $('loading').hidden=false;
  $('loading').textContent='Opening the historical atlas…';
  $('state').textContent='Loading';
  $('state').classList.remove('live');
  const dominance = target();
  displayCourt(scenario().name);
  const seal=document.querySelector('.seal');
  seal.lang=scenario().court==='song'?'zh':'el';
  seal.textContent=scenario().court==='song'?'宋':'Β';
  $('scenario').textContent=dominance?'Historical Earth · 1000 CE · Land dominance':'Historical Earth · 1000–'+(1000+current.years)+' CE';
  $('victory-rule').textContent=dominance?'First to hold '+dominance+'% of world land wins':'Historical Earth · Most land at the deadline wins';
  $('lead-heading').hidden=!!dominance;
  $('date-heading').hidden=!dominance;
  $('plan-name').textContent=plans[plan].name;
  $('seed-name').textContent='Seed · '+current.seed;
  $('deadline').textContent=dominance?'Goal '+dominance+'%':date(current.years*12);
  $('date').textContent=date(0);
  $('elapsed').textContent=dominance?'Land dominance':'0 / '+number(current.years*12)+' months';
  $('progress').setAttribute('aria-label',dominance?'Land held toward victory':'Time elapsed');
  $('progress').max=dominance??current.years*12;
  $('progress').value=0;
  $('review').open = false;
  $('assessment').open = false;
  $('changes').open = false;
  $('orders').replaceChildren();
  document.querySelector('.brief').classList.add('pending');
  updateScoreboard();
  frame=document.createElement('iframe');
  frame.title='Crown & Cartography · historical Earth';
  frame.src=new URL('?embed=north-song',$('original-game').href).href;
  $('map-holder').append(frame);
  controls();
  const startTime=performance.now();
  function waitForMap() {
    if (request!==generation) return;
    try {
      const doc = frame.contentDocument;
      api=frame.contentWindow.songAtlas;
      const note=doc?.getElementById('setup-note');
      if (note?.classList.contains('error')) throw Error(note.textContent);
      if (!api?.world || doc.getElementById('found').disabled) {
        if (performance.now()-startTime>60000) throw Error('The local game did not finish loading.');
        setTimeout(waitForMap,70);
        return;
      }
      const link=doc.createElement('link');
      link.rel='stylesheet';
      link.href=new URL('./embed.css',import.meta.url).href;
      doc.head.append(link);
      found(doc);
      $('loading').hidden=true;
      document.querySelector('.brief').classList.remove('pending');
      draw();
      if (autoplay) start();
    } catch (error) { fail(error); }
  }
  waitForMap();
}

function stopWorker() {
  worker?.terminate();
  worker=null;
  $('search-progress').hidden=true;
}
function finishSearch(message) {
  stopWorker();
  draw();
  updateScoreboard();
  if (message) $('search-note').textContent=message;
}

function search() {
  if (worker) return finishSearch();
  if (!campaign) return;
  pause();
  try {
    worker=new Worker('./worker.mjs',{type:'module'});
    const task=worker;
    const {seed,years,realm}=current;
    $('search-progress').hidden=false;
    $('search-progress').value=0;
    $('search-note').textContent='Starting four campaigns. The map will stay paused.';
    updateScoreboard([]);
    draw();
    worker.onerror = event => {
      if (worker===task) finishSearch('Search stopped. '+event.message);
    };
    worker.onmessage = ({data}) => {
      if (worker!==task) return;
      if (data.error) return finishSearch('Search stopped. '+data.error);
      if (data.done) {
        data.results.forEach(saveResult);
        const best=data.results[0];
        return finishSearch(best.status==='won'
          ? plans[best.plan].name+(target()?' won fastest in '+date(best.month):' won with the largest lead')+'. Select Play to run it on the map.'
          : target()?'No plan reached the target in '+scenario().searchYears+' years. Autoplay has no deadline.'
          : 'No plan won this seed. Select New campaign to try another seed.');
      }
      $('search-progress').value=data.results.length+data.month/data.limit;
      $('search-note').textContent='Testing '+plans[data.plan].name+' · '+date(data.month)+' · '+data.results.length+' of '+Object.keys(plans).length+' complete';
      if ($('scores').children.length!==data.results.length) updateScoreboard(data.results);
    };
    worker.postMessage({atlas:api.atlas,config:api.world.config,seed,years,realm});
  } catch (error) { finishSearch(error.message); }
}

function planHint() {
  const {court,opening:{dominance}}=campaigns[$('realm').value];
  const start=court==='song'?'Emperor Zhenzong starts in Bianjing':'Basil II starts in Constantinople';
  $('opening').textContent=start+' in January 1000 CE. '+(dominance
    ? 'Be the first to hold '+dominance+'% of world land.'
    : 'North Song holds 38 provinces.');
  $('years-label').hidden=$('years').hidden=!!dominance;
  $('plan-hint').textContent=dominance && $('plan').value==='dynamic'
    ? 'Claim open land, weigh the next crossing and seek peace on threatened fronts. Keep expanding until the land target is met.'
    : descriptions[$('plan').value];
}

$('play').onclick = () => playing ? pause() : start();
$('step').onclick = () => advance(true);
$('restart').onclick = () => launch(current,false);
$('search').onclick = search;
$('guide').onclick = () => {
  if (playing) pause();
  $('guide-dialog').showModal();
};
$('new').onclick = () => {
  if (playing) pause();
  $('seed').value=current.seed;
  $('realm').value=current.realm;
  $('years').value=String(current.years);
  $('plan').value='dynamic';
  planHint();
  $('settings').showModal();
};
for (const button of document.querySelectorAll('.close')) button.onclick = () => button.closest('dialog').close();
$('setup').oninput=planHint;
$('shuffle').onclick = () => {
  const seed=$('seed').value.trim();
  const next = Number(seed.match(/^first-age-(\d{1,5})$/)?.[1] ?? 1)+1;
  $('seed').value='first-age-'+String(next).padStart(2,'0');
  planHint();
};
$('setup').onsubmit = event => {
  event.preventDefault();
  const options={realm:$('realm').value,seed:$('seed').value.trim(),years:Number($('years').value),plan:$('plan').value};
  $('settings').close();
  launch(options,event.submitter?.value==='play');
};
$('download').onclick = () => {
  const data = {...settings(),version:gameVersion,month:campaign.month,result:campaign.result(),samples:campaign.samples,orders:campaign.orders,reviews:campaign.reviews};
  const file = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const link=document.createElement('a');
  const label=current.realm==='song'?'north-song':current.realm;
  link.download=label+'-'+current.plan+'-'+campaign.month+'.json';
  link.href=URL.createObjectURL(file);
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
document.addEventListener('visibilitychange',() => {
  if (document.hidden && playing) pause();
});
window.addEventListener('pagehide',() => {
  if (playing) pause();
  if (worker) finishSearch();
});
async function init() {
  const runtime=await fetch('./runtime.json').then(r=>r.ok?r.json():null).catch(()=>null);
  if (runtime?.app!=='North Song') {
    $('workspace').hidden=true;
    $('launcher').hidden=false;
    document.querySelector('nav').hidden=true;
    return;
  }
  gameVersion=runtime.version;
  $('original-game').href=runtime.game;
  try {
    const res=await fetch('./results.json');
    const saved=res.ok && await res.json();
    if (saved.version===gameVersion) {
      saved.runs.forEach(saveResult);
      saved.dominanceRuns?.forEach(saveResult);
    }
  } catch { /* Saved trials are optional. The live game still runs. */ }
  const args=new URLSearchParams(location.search);
  const realm=args.get('realm');
  if (Object.hasOwn(campaigns,realm)) current.realm=realm;
  const years=Number(args.get('years'));
  if ([25,100,1000].includes(years)) current.years=years;
  const seed=args.get('seed')?.trim();
  if (seed && seed.length<=50 && !/[\r\n]/.test(seed)) current.seed=seed;
  const plan=args.get('plan');
  if (Object.hasOwn(plans,plan)) current.plan=plan;
  launch(current,args.get('autoplay')==='1');
}
await init();
