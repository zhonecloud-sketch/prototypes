/* SkySim • zhone */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const P = window.SkyPolicy;
  const {temperature, weather, strategies, sign} = P;
  const labels = {max:'All 15 pairs per day',steady:'Always choose Same',clues:'Evening readings only'};
  const shortTemp = t => t === 'same' ? 'Same' : temperature[t];
  const version = 'skysim-v1-';
  const hash = '5d9248d47025cbdf7d5069feebeb3bd8811eed68219b64c2f3234263a317b894';
  const local = ['localhost','127.0.0.1'].includes(location.hostname);
  const store = new Map();
  let engine = false, seed = 1, mode = 'max', day = 1, edits = {}, calendar, plan, base, limit = 6;
  const savedPlans = {};
  const hasEdits = p => p.rows.some(r=>r.edited);
  const fmt = n => n.toLocaleString('en-US');
  const cleanMode = key => Object.hasOwn(strategies,key) ? key : 'max';
  const stateKey = (n,k) => 'season-'+n+'-'+k;
  function load(key) {
    if (store.has(key)) return store.get(key);
    try { return JSON.parse(localStorage.getItem(version+key)); } catch { return null; }
  }
  function save(key,value) {
    store.set(key,value);
    try { localStorage.setItem(version+key,JSON.stringify(value)); } catch { /* The in-memory log still works. */ }
  }
  function record(result) {
    const history = load('scores');
    const kept = Array.isArray(history) ? history.filter(r => r && P.valid(r.seed) &&
      Object.hasOwn(strategies,r.mode) && ['trust','flags','temps','days'].every(k=>Number.isInteger(r[k]))) : [];
    if (result) save('scores',[result,...kept].slice(0,20));
    return kept;
  }
  function cleanEdits(value) {
    const checked = {};
    for (let i=1; i<=16; i++) {
      const o = value?.[i];
      if (P.validChoice(o)) checked[i] = {sky:o.sky,temp:o.temp};
    }
    return checked;
  }
  function persist() {
    save('selection',{seed,mode});
    save(stateKey(seed,mode),{day,edits});
  }
  function schedule(n) {
    if (!P.valid(n) || n > limit) throw Error('This season needs the local launcher.');
    return engine ? P.calendar(window,n) : skyExamples[n-1];
  }
  function go(n, key, incoming, targetDay) {
    mode = cleanMode(key);
    seed = P.valid(n) && n <= limit ? n : 1;
    calendar = schedule(seed);
    const old = load(stateKey(seed,mode));
    day = targetDay ?? (Number.isInteger(old?.day) && old.day >= 1 && old.day <= 16 ? old.day : 1);
    edits = cleanEdits(incoming ?? old?.edits);
    base = Object.fromEntries(Object.keys(strategies).map(k=>[k,P.plan(calendar,k)]));
    for (const k of Object.keys(strategies)) {
      if (k !== mode) savedPlans[k] = P.plan(calendar,k,cleanEdits(load(stateKey(seed,k))?.edits));
    }
    render();
  }
  function progress(el,done) {
    el.innerHTML = Array.from({length:16},(_,i)=>'<i class="'+(i < done ? 'done' : i === done ? 'now' : '')+'"></i>').join('');
  }
  const icon = sky => '<span class="symbol '+sky+'" aria-hidden="true"><b></b></span>';
  const trend = t => '<span class="trend '+t+'" aria-hidden="true">'+P.arrow[t]+'</span>';
  const options = obj => Object.entries(obj).map(([v,text])=>'<option value="'+v+'">'+text+'</option>').join('');
  $('temp').innerHTML = options(temperature);
  $('sky').innerHTML = options(weather);
  $('clueForm').elements.west.innerHTML = options({none:'Line down',sun:'Fair',cloud:'Cloudy',rain:'Rain',storm:'Storms'});
  const strategiesEl = $('strategies');
  for (const [key,label] of Object.entries(strategies)) {
    const button = document.createElement('button');
    button.className = 'strategy';
    button.dataset.mode = key;
    button.innerHTML = '<span class="radio"></span><span><b>'+label+'</b><small>'+labels[key]+'</small></span>'+
      '<span class="metric"><strong></strong><small>Trust</small></span>';
    button.onclick = () => {
      if (mode === key) return;
      go(seed,key,undefined,day);
    };
    strategiesEl.append(button);
  }

  function drawHeader() {
    $('seed').value = seed;
    $('seed').max = limit;
    $('seed').title = 'Season 1 to '+fmt(limit);
    $('prior').disabled = seed === 1;
    $('later').disabled = seed === limit;
    for (const button of strategiesEl.children) {
      const key = button.dataset.mode;
      const p = savedPlans[key];
      button.setAttribute('aria-pressed',String(key === mode));
      button.querySelector('strong').textContent = p.trust;
      button.querySelector('.metric small').textContent = hasEdits(p) ? 'Trust · Edited' : 'Trust';
    }
    $('source').textContent = (engine ? 'Local game ready' : 'Six saved seasons')+' · '+(mode === 'clues' ?
      'Forecasts use today’s clues.' : 'Plans use known replay outcomes.')+
      (hasEdits(plan) ? ' Original plan · '+base[mode].trust+' Trust.' : '');
  }

  function drawRows() {
    const focused = document.activeElement?.dataset?.day;
    $('rows').innerHTML = plan.rows.map(row=>{
      const {choice:c,day:d} = row;
      return '<button class="gridrow'+(row.edited?' edited':'')+'" data-day="'+d+'" '+
        (day === d ? 'aria-current="step" ' : '')+'aria-label="Day '+d+', '+temperature[c.temp]+', '+weather[c.sky]+', '+
        row.after+' Trust'+(row.big?', double points':'')+(row.edited?', edited':'')+'">'+
        '<span>'+d+(row.big?'<em>×2</em>':'')+'</span><span>'+trend(c.temp)+shortTemp(c.temp)+'</span><span>'+
        icon(c.sky)+weather[c.sky]+'</span><span>'+row.after+'</span></button>';
    }).join('');
    if (focused) $('rows').querySelector('[data-day="'+Number(focused)+'"]')?.focus({preventScroll:true});
    $('logfoot').innerHTML = '<span>'+(plan.rows.length<16 ? 'Trust ran out on day '+plan.rows.length :
      plan.flags+'/16 flags · '+plan.temps+'/16 temperatures')+'</span><b>'+
      (plan.rows.some(r=>r.edited)?'Edited':'Final')+' · '+plan.trust+' Trust</b>';
  }

  function drawDay(row) {
    const {choice:c,view:v,suggested:s} = row;
    $('dayTitle').innerHTML = 'Day '+row.day+' <span>of 16</span>';
    $('double').hidden = !row.big;
    progress($('progress'),row.day-1);
    const skyLabel = $('clueForm').elements.sky.querySelector('option[value="'+v.sky+'"]').textContent;
    $('caption').textContent = '18:00 readings · '+v.degrees+'°C · '+skyLabel;
    const reading = (name,value) => '<div><dt>'+name+'</dt><dd>'+value+'</dd></div>';
    $('signals').innerHTML = reading('Pressure',v.pressure+' <small>hPa</small>')+
      reading('Since 06:00',sign(v.change)+' <small>hPa</small>')+
      reading('Humidity',v.humidity+'%')+reading('Westbrook',weather[v.west] || 'Line down');
    $('temp').value = c.temp;
    $('sky').value = c.sky;
    $('tempIcon').innerHTML = trend(c.temp);
    $('skyIcon').innerHTML = icon(c.sky);
    const result = 'The game scores <b>'+shortTemp(row.actual.temp)+' · '+weather[row.actual.sky]+'</b> as correct.';
    let text = mode === 'clues' ? s.reason : mode === 'steady' ?
      'Same temperature avoids the penalty for guessing the opposite trend. The weather flag follows the replay.' :
      'The flag earns '+sign(row.skyPoints)+' Trust and the temperature earns '+sign(row.tempPoints)+'. '+
      (row.before+row.skyPoints+row.tempPoints>60 ? 'Trust stops at 60.' : 'Change a choice to test its effect.');
    if (row.edited) {
      const right = s.temp === row.actual.temp && s.sky === row.actual.sky;
      text = 'Your edit replaces <b>'+shortTemp(s.temp)+' · '+weather[s.sky]+'</b>. '+
        (right ? 'The original pair was correct.' : result);
    }
    else if (mode === 'clues' && (row.choice.sky!==row.actual.sky || row.choice.temp!==row.actual.temp)) text += ' '+result;
    if (row.halve) text += ' <b>The wrong weather group halves Trust.</b>';
    if (!row.after) text += ' The season ends here.';
    $('reason').innerHTML = text;
    $('trustValue').innerHTML = row.before+' → '+row.after+' <span class="'+(row.delta<0?'negative':'positive')+'">'+sign(row.delta)+'</span>';
    const track = $('trustTrack');
    track.setAttribute('aria-valuenow',row.after);
    track.classList.toggle('risk',row.delta<0);
    track.children[0].style.width = (Math.max(row.before,row.after)/60*100)+'%';
    track.children[1].style.width = (Math.min(row.before,row.after)/60*100)+'%';
    $('back').disabled = day <= 1;
    $('next').textContent = day >= plan.rows.length ? 'View results →' : 'Next day →';
    $('revert').hidden = !row.edited;
  }

  function render() {
    plan = P.plan(calendar, mode, edits);
    savedPlans[mode] = plan;
    day = Math.min(day,plan.rows.length);
    drawHeader();
    drawDay(plan.rows[day-1]);
    drawRows();
    persist();
  }
  function change() {
    const suggestion = plan.rows[day-1].suggested;
    const item = {sky:$('sky').value, temp:$('temp').value};
    if (item.sky === suggestion.sky && item.temp === suggestion.temp) delete edits[day];
    else edits[day] = item;
    render();
  }
  $('temp').onchange = $('sky').onchange = change;
  $('revert').onclick = () => { delete edits[day]; render(); $('temp').focus(); };
  $('rows').onclick = e => {
    const btn = e.target.closest('[data-day]');
    if (btn) {
      day = Number(btn.dataset.day);
      render();
      if (matchMedia('(max-width:895px)').matches) document.querySelector('.daily').scrollIntoView({block:'start'});
    }
  };
  $('back').onclick = () => { if (day>1) { day--; render(); } };
  $('next').onclick = () => { if (day === plan.rows.length) showResults(); else {day++;render();} };
  $('prior').onclick = () => go(seed-1,mode);
  $('later').onclick = () => go(seed+1,mode);
  $('random').onclick = () => go(1+(seed-1+1+Math.floor(Math.random()*(limit-1)))%limit,mode);
  function applySeed() {
    if ($('seed').reportValidity()) go($('seed').valueAsNumber,mode);
  }
  $('selectSeed').onsubmit = e => {e.preventDefault();applySeed();};
  $('seed').onchange = applySeed;
  function reset() {
    edits = {}; day = 1; render();
  }
  function confirmClear(title, message, label, changePlan) {
    $('clearTitle').textContent = title;
    $('clearText').textContent = message;
    $('clearOK').textContent = label;
    $('clearOK').onclick = () => { $('clear').close(); changePlan(); };
    $('clear').showModal();
  }
  $('reset').onclick = () => {
    if (!Object.keys(edits).length) return reset();
    confirmClear('Start over?', 'Remove all edits for '+strategies[mode]+' in season '+fmt(seed)+
      '? Other plans will stay saved.', 'Start over', reset);
  };
  function inspect(n,k,changes,after) {
    const saved = cleanEdits(load(stateKey(n,k))?.edits);
    const apply = () => { go(n,k,changes,1); after?.(); };
    if (!Object.keys(saved).length || JSON.stringify(saved) === JSON.stringify(changes)) return apply();
    confirmClear('Replace saved edits?', 'This replay differs from your saved '+strategies[k]+
      ' plan for season '+fmt(n)+'. Replace its edits with the choices from this replay?', 'Use replay', apply);
  }
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

  const clue = $('clueForm');
  $('manual').onclick = () => {
    const v = plan.rows[day-1].view;
    for (const [k,value] of Object.entries(v)) clue.elements[k].value = value;
    $('estimate').replaceChildren();
    $('readings').showModal();
  };
  clue.oninput = () => $('estimate').replaceChildren();
  clue.onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(clue));
    for (const key of ['day','degrees','pressure','change','humidity']) v[key] = Number(v[key]);
    const c = P.clues(v);
    $('estimate').innerHTML = '<strong>'+temperature[c.temp]+' → '+weather[c.sky]+'</strong><p>'+c.reason+'</p>';
  };

  function showResults() {
    const scores = record();
    const row = (name,p,chosen) => '<tr'+(chosen?' class="picked"':'')+'><td>'+name+'</td><td>'+p.flags+
      '</td><td>'+p.temps+'</td><td>'+p.trust+'</td></tr>';
    const head = '<th>Flags</th><th>Temps</th><th>Trust</th></tr></thead><tbody>';
    $('reportTitle').textContent = 'Season '+fmt(seed)+' results';
    $('reportBody').innerHTML = '<div class="resultbox"><strong>'+plan.trust+' Trust · Projected '+(plan.won?'win':'loss')+
      '</strong><p>'+plan.flags+' of '+plan.rows.length+' weather flags and '+plan.temps+' of '+plan.rows.length+' temperatures correct.</p></div>'+
      '<h3>Plan comparison</h3><table><thead><tr><th>Strategy</th>'+head+
      Object.entries(strategies).map(([key,name])=>{
        const saved = savedPlans[key];
        const edited = hasEdits(saved);
        return row(name,base[key],key===mode&&!edited)+(edited?row(name+' (edited)',saved,key===mode):'');
      }).join('')+'</tbody></table>'+
      '<p><small>These are projections for the selected season. Trust starts at 6 and stops at 60. The goal is 24 after day 16.</small></p>'+
      '<h3>Autoplay history</h3>'+(scores.length ?
        '<table><thead><tr><th>Season · Strategy</th>'+head+scores.slice(0,6).map(s=>row(fmt(s.seed)+' · '+strategies[s.mode]+
          (s.edited?' (edited)':''),s,false)).join('')+'</tbody></table>' :
        '<p>Completed local games will appear here. Open the game to run your plan.</p>')+
      '<h3>Offline game tests</h3><table><thead><tr><th>Strategy</th><th>Wins</th><th>Flags</th><th>Trust</th></tr></thead><tbody>'+
      '<tr><td>Maximise trust</td><td>14/14</td><td>224/224</td><td>60</td></tr>'+
      '<tr><td>Steady temperature</td><td>14/14</td><td>224/224</td><td>48–55</td></tr>'+
      '<tr><td>Clues only</td><td>14/14</td><td>218/224</td><td>32–60</td></tr></tbody></table>'+
      '<p><small>All three strategies played the same 14 seasons. Clues only can lose on other seasons.</small></p>'+
      '<p><a href="README.md" target="_blank" rel="noopener">Test details ↗</a> · '+
      '<a href="14-games.md" target="_blank" rel="noopener">Original AGX games ↗</a></p>';
    $('report').showModal();
  }
  $('results').onclick = showResults;
  $('csv').onclick = () => {
    const lines = ['season,strategy,day,temperature,weather,edited,actual_temperature,actual_weather,double,trust_before,weather_points,temperature_points,halved,trust_after'];
    for (const r of plan.rows) lines.push([seed,strategies[mode],r.day,r.choice.temp,r.choice.sky,r.edited,r.actual.temp,
      r.actual.sky,r.big,r.before,r.skyPoints,r.tempPoints,r.halve,r.after].join(','));
    const a = document.createElement('a');
    a.download = 'skysim-'+seed+'-'+mode+'.csv';
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };

  async function verify(origin) {
    const ctrl = new AbortController();
    const timer = setTimeout(()=>ctrl.abort(),1800);
    try {
      const res = await fetch(origin+'/skysim/runtime.json',{credentials:'omit',cache:'no-store',signal:ctrl.signal,redirect:'error'});
      if (res.ok) {
        const info = await res.json();
        return info.app === 'SkySim' && info.sha256 === hash;
      }
    } catch { /* Static use still has all six examples. */ }
    finally { clearTimeout(timer); }
    return false;
  }
  function script(file) {
    return new Promise((resolve,reject)=>{
      const s = document.createElement('script');
      s.src = 'official/game/'+file+'.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
  }
  async function connect() {
    if (local && location.pathname.startsWith('/skysim/') && await verify(location.origin)) {
      try {
        await script('ga-kernel');
        await script('rules');
        P.calendar(window,1);
        engine = true; limit = 100000;
      } catch { /* Use the built-in schedules until the launcher is restored. */ }
    }
  }
  async function route() {
    if (engine) return true;
    if (local || location.protocol === 'file:') {
      for (const port of [8741,8742]) {
        const origin = 'http://127.0.0.1:'+port;
        if (origin !== location.origin && await verify(origin)) {
          const args = new URLSearchParams({run:mode,seed,edits:JSON.stringify(edits)});
          location.assign(origin+'/skysim/#'+args);
          return false;
        }
      }
    }
    throw Error('Double-click “Start SkySim.command” in the weathersim folder. Leave its Terminal window open. Then use the page it opens, or try again here.');
  }
  const player = window.SkyPlayer({progress,icon,trend,route,record,inspect,fmt,
    create:(n,k,changes)=>P.plan(schedule(n),k,changes)});
  $('play').onclick = () => {
    if ($('seed').reportValidity()) player.open(seed,mode,{...edits});
  };
  async function start() {
    const selected = load('selection');
    const args = new URLSearchParams(location.hash.slice(1));
    $('play').disabled = true;
    await connect();
    const n = Number(args.get('seed'));
    if (engine && P.valid(n) && Object.hasOwn(strategies,args.get('run'))) {
      let changes = {};
      try { changes = cleanEdits(JSON.parse(args.get('edits'))); } catch {}
      history.replaceState(null,'',location.pathname);
      go(selected?.seed,selected?.mode);
      inspect(n,args.get('run'),changes,()=>player.open(seed,mode,changes));
    } else go(selected?.seed,selected?.mode);
    $('play').disabled = false;
  }
  start();
})();
