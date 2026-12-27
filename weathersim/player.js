/* SkySim • zhone. The local game owns its state, the score and the verdict. */
'use strict';
window.SkyPlayer = function ({progress,icon,trend,route,record,inspect,fmt,create}) {
  const $ = id=>document.getElementById(id);
  const P = window.SkyPolicy;
  const panel = $('player'), view = $('gameView');
  let frame = null, game = null, session = null, playing = false;
  let epoch = 0, tick = 0, loading = 0, seed, mode, changes, compareMode;
  let summary = [];

  function fit() {
    if (!frame) return;
    const {clientWidth:w,clientHeight:h} = view;
    if (!w || !h) return;
    const tall = w < h*0.95;
    const zoom = Math.min(1,w/(tall?415:1100),h/(tall?690:675));
    frame.style.width = w/zoom+'px';
    frame.style.height = h/zoom+'px';
    frame.style.transform = 'scale('+zoom+')';
  }
  new ResizeObserver(fit).observe(view);
  function pause() {
    clearTimeout(tick);
    playing = false;
  }
  function unload() {
    epoch++;
    pause();
    clearTimeout(loading);
    frame?.remove();
    session = game = frame = null;
  }
  function notice(title,text,failed) {
    $('notice').hidden = false;
    $('noticeTitle').textContent = title;
    $('noticeText').textContent = text;
    $('recovery').hidden = !failed;
    $('playBody').hidden = $('transport').hidden = $('jump').hidden = true;
    $('status').textContent = failed ? 'Stopped' : 'Loading';
  }
  function fail(err) {
    unload();
    notice('Autoplay stopped',err.message || 'Check the local launcher and try again.',true);
  }
  function start(n,k,edits,reset) {
    if (!P.valid(n) || !Object.hasOwn(P.strategies,k) || !game) return;
    pause();
    try {
      if (n !== seed) summary = [];
      seed = n; mode = k; changes = edits;
      if (reset) game.__GA__.reset(n);
      session = new window.SkySession(game.__GA__,game.GAME_RULES,n,create(n,k,edits));
      frame.inert = true;
      $('runSeed').value = n;
      $('notice').hidden = true;
      $('playBody').hidden = false;
      panel.scrollTop = $('rail').scrollTop = 0;
      playing = true;
      fit();
      render();
      schedule();
    } catch (err) { fail(err); }
  }
  async function open(n,k,edits) {
    unload();
    seed = n; mode = k; changes = edits; summary = [];
    if (!panel.open) panel.showModal();
    notice('Opening Tomorrow’s Sky…','Checking the local game and the selected season.',false);
    const request = epoch;
    try {
      if (!await route() || request !== epoch || !panel.open) return;
      frame = document.createElement('iframe');
      frame.title = 'Tomorrow’s Sky · official offline game';
      frame.tabIndex = -1;
      frame.inert = true;
      frame.src = 'official/game/index.html?lang=en&fast=1&seed='+n;
      view.replaceChildren(frame);
      $('playBody').hidden = false;
      fit();
      const since = performance.now();
      function ready() {
        if (request !== epoch || !panel.open) return;
        try {
          const board = frame.contentWindow;
          if (board?.__GA_READY__ && board.__GA__?.version === 1 && board.GAME_RULES) {
            game = board;
            // The game's own listener resets it before this one runs.
            board.document.getElementById('again')?.addEventListener('click',()=>{
              if (request === epoch && session?.end) start(seed%100000+1,mode,{},false);
            });
            start(n,k,edits,false);
            return;
          }
          if (performance.now() - since > 16000) throw Error('The game did not load. Check that the launcher is running.');
          loading = setTimeout(ready,60);
        } catch (err) { fail(err); }
      }
      ready();
    } catch (err) { if (request === epoch) fail(err); }
  }
  function schedule() {
    clearTimeout(tick);
    if (!playing || !session?.next || !panel.open) return;
    const delay = (session.next.sky ? 900 : 1300) / Number($('speed').value);
    tick = setTimeout(advance,delay);
  }
  function advance() {
    if (!panel.open || !session?.next) return;
    try {
      session.step();
      if (session.end) {
        pause();
        const result = {seed,mode,edited:session.plan.rows.some(r=>r.edited),...session.end};
        summary = [result,...summary.filter(s=>s.mode!==mode || s.edited!==result.edited)];
        record(result);
      }
      render();
      schedule();
    } catch (err) { fail(err); }
  }
  function current() {
    const {row:r,sky} = session.next, {choice:c,view:v} = r;
    const prev = session.history.at(-1);
    return '<div class="livestats"><div>Trust<b>'+session.trust+' / 60</b></div><div>Flags right<b>'+
      session.history.filter(x=>x.fc===x.act).length+' / '+session.history.length+'</b></div><div>Target<b>24</b></div></div>'+
      '<div class="livechoice '+(!sky?'on':'')+'"><span class="eyebrow">1 · '+(sky?'Temperature set':'Temperature')+
      '</span><b>'+trend(c.temp)+P.temperature[c.temp]+'</b></div>'+
      '<div class="livechoice '+(sky?'on':'')+'"><span class="eyebrow">2 · Weather flag</span><b>'+icon(c.sky)+P.weather[c.sky]+'</b></div>'+
      '<p class="fine">'+session.count+' / 32 actions'+(r.big?' · Double points':'')+(r.edited?' · Edited':'')+'</p>'+
      '<p class="detail">'+v.pressure+' hPa · '+v.humidity+'% humidity · '+v.degrees+'°C</p>'+
      '<p class="fine">'+(r.edited?'Using your choice for this day.':mode==='clues'?r.suggested.reason:'Using the known replay schedule.')+'</p>'+
      (prev?'<div class="previous"><span class="eyebrow">Day '+(prev.day-1)+' result</span><p>'+P.weather[prev.act]+
        ' · '+P.temperature[prev.tact]+'</p><b>'+P.sign(prev.delta)+' Trust'+(prev.halved?' · Halved':'')+'</b></div>':'');
  }
  function finished() {
    const x = session.end;
    const item = (name,result)=>'<tr><td>'+name+'</td><td>'+result+'</td></tr>';
    const otherResults = summary.slice(1).map(s=>'<p class="detail">'+P.strategies[s.mode]+
      (s.edited?' (edited)':'')+' · '+s.trust+' Trust</p>').join('');
    return '<div class="resultbox"><strong>'+(x.status==='won'?'Season won':'Season lost')+
      '</strong><p>'+x.trust+' Trust · Target 24</p></div><table aria-label="Game results"><tbody>'+
      item('Weather flags',x.flags+' / '+x.days)+item('Temperatures',x.temps+' / '+x.days)+
      item('Grandpa Gu',x.grandpa+' / '+x.days)+item('Actions',x.count+' / 32')+'</tbody></table>'+
      (otherResults?'<div class="eyebrow">Same season</div>'+otherResults:'');
  }
  function render() {
    const done = !!session.end;
    const edited = session.plan.rows.some(r=>r.edited);
    frame.inert = !done;
    const d = session.next?.row.day ?? session.history.length;
    $('gameDay').textContent = 'Season '+fmt(seed)+' · Day '+d+' of 16';
    $('gamePlan').textContent = P.strategies[mode]+(edited?' · Edited':'');
    $('status').textContent = done?'Finished':playing?'Autoplay':'Paused';
    progress($('playProgress'), session.history.length);
    $('transport').hidden = done;
    $('pause').textContent = playing?'Pause':'Resume';
    $('step').disabled = playing || done;
    $('live').innerHTML = done ? finished() : current();
    $('jump').hidden = $('postgame').hidden = !done;
    $('playerControls').hidden = playing;
    if (done) {
      compareMode = edited ? mode : mode === 'max' ? 'steady' : 'max';
      $('compare').textContent = edited?'Run without edits':'Try '+P.strategies[compareMode].toLowerCase();
      $('rail').scrollTop = 0;
    }
  }
  $('speed').onchange = schedule;
  $('step').onclick = () => { if (!playing) advance(); };
  $('pause').onclick = () => {
    if (!session?.next) return;
    if (playing) pause();
    else { playing = true; schedule(); }
    render();
  };
  $('retry').onclick = () => open(seed,mode,changes);
  $('pickGame').onsubmit = e => {
    e.preventDefault();
    const n = $('runSeed').valueAsNumber;
    if (!playing) start(n,mode,n === seed ? changes : {},true);
  };
  $('compare').onclick = () => start(seed,compareMode,{},true);
  $('nextGame').onclick = () => start(seed%100000+1,mode,{},true);
  $('jump').onclick = () => $('rail').scrollIntoView({block:'start'});
  $('inspect').onclick = () => {
    panel.close();
    inspect(seed,mode,changes);
  };
  panel.addEventListener('close',unload);
  window.addEventListener('pagehide',()=>{
    if (panel.open) panel.close();
    unload();
  });
  return {open};
};
