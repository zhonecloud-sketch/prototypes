// Liu Bei optimiser · zhone
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = n => n.toLocaleString('en-US');
  const validSeed = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const randomGame = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const goal = $('summary').textContent;
  let board, E, W, session, timer, gameNumber;
  let mode = 'ready', records = [], buffer = [];
  const active = () => mode === 'playing' || mode === 'fast';
  const date = day => {
    const d = E.date(session.s, day);
    return d.day + ' ' + months[d.month - 1] + ' ' + d.year;
  };
  function element(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  }
  function splash(title, text, link = false) {
    $('splash').hidden = false;
    $('splashTitle').textContent = title;
    $('splashText').textContent = text;
    $('local').hidden = !link;
    $('status').textContent = 'Offline';
  }
  function tab(orders) {
    $('ordersTab').setAttribute('aria-pressed', orders);
    $('planTab').setAttribute('aria-pressed', !orders);
    $('orders').hidden = !orders;
    $('plan').hidden = orders;
  }
  function add(day, kind, title, text = '', peace = false) {
    buffer.push({day, kind, title, text, peace});
  }
  function flush() {
    const list = document.createDocumentFragment();
    // Keep every action in the CSV. Group simultaneous requests in the visible log.
    const sorted = buffer.sort((a, b) => a.day - b.day);
    records.push(...sorted);
    const items = [];
    for (const row of sorted) {
      const previous = items.at(-1);
      if (row.peace && previous?.peace && row.day === previous.day && row.text === previous.text) {
        previous.count++;
        previous.title = 'Seek peace with ' + previous.count + ' courts';
      } else items.push({...row, count:1});
    }
    for (const row of items) {
      const item = document.createElement('li');
      item.dataset.kind = row.kind;
      item.append(element('small', date(row.day) + ' · Day ' + fmt(row.day)), element('b', row.title));
      if (row.text) item.append(element('p', row.text));
      list.prepend(item);
    }
    buffer = [];
    $('events').prepend(list);
    $('orders').scrollTop = 0;
  }
  function order(s, type, action) {
    if (type === 'battle') {
      const name = {rush:'Rush', siege:'Siege', reserve:'Reserve', withdraw:'Withdraw', ambush:'Ambush'};
      if (!action.attacking && !action.road) Object.assign(name, {rush:'Sortie', siege:'Fortify'});
      add(s.day, type, name[action.order] + (action.road ? ' on the road to ' : ' at ') + action.city, action.reason);
    } else if (type === 'offer') {
      add(s.day, type, action.rival + ' · ' + action.answer, action.terms + ' ' + action.reason);
    } else if (action.stance) {
      const choice = action.stance === 'peace' ? 'Seek peace with ' : 'Order war with ';
      add(s.day, type, choice + s.factions[action.rival].ruler, action.reason, action.stance === 'peace');
    } else {
      const changes = Object.entries(action).filter(([key]) => key !== 'reason')
        .map(([key, value]) => key + ' → ' + value);
      add(s.day, type, action.reason, changes.join(' · '));
    }
  }
  function month() {
    const before = session.s.serial;
    const s = session.step();
    for (const e of s.events.slice().reverse()) {
      if (e.id <= before || ![e.owner, e.other].includes(s.player)) continue;
      if (e.type === 'capture') {
        const gain = e.owner === s.player;
        add(e.day, gain ? 'gain' : 'loss', s.cities[e.city].name + (gain ? ' captured' : ' lost'), e.text);
      } else if (e.type === 'development' || (e.type === 'treaty' && e.city >= 0 && e.owner === s.player)) {
        add(e.day, 'gain', e.text);
      }
    }
    if (session.done) add(s.day, session.won ? 'win' : 'loss', verdict(), conclusion());
  }
  function verdict() {
    const {s} = session;
    if (session.won) return s.result.reason === 'mandate' ? 'Mandate won' : 'China united';
    if (!s.result) return 'Time ran out';
    return s.result.reason === 'eliminated' ? 'Realm lost' : 'Rival victory';
  }
  function conclusion() {
    const {s} = session, f = s.factions[s.player];
    if (!s.result) return 'Liu Bei held ' + f.cities + ' districts on the last day before succession. The campaign ended without a win.';
    if (session.won) return 'Liu Bei won on ' + date(s.day) + ' CE with ' + f.cities + ' districts after ' + fmt(s.day) + ' days.';
    if (s.result.reason === 'eliminated') return 'Liu Bei lost his last district on ' + date(s.day) + ' CE.';
    return s.factions[s.result.winner].ruler + ' won on ' + date(s.day) + ' CE. Liu Bei held ' + f.cities + ' districts.';
  }
  function describeStrategy() {
    const {s, advice} = session, v = HanCampaign.observe(s, E);
    const panel = $('plan');
    const title = (label, text) => panel.append(element('h3', label), element('p', text));
    const list = document.createElement('dl');
    const stat = (label, text, highlight = false) => {
      const row = document.createElement('div');
      if (highlight) row.className = 'current';
      row.append(element('dt', label), element('dd', text));
      list.append(row);
    };
    panel.replaceChildren();
    if (session.done) title(verdict(), conclusion());
    else if (!advice) title('Live decisions', 'Start the clock to call the council. It will review the borders every five days and respond to each envoy and battle.');
    else {
      const front = v.front, enemy = v.courts.find(g => g.incoming.length);
      const detail = v.low ? 'Grain or gold is low. Rebuild supplies before the next campaign.' :
        front ? front.from + ' to ' + front.to + '. ' + front.reason :
        enemy ? enemy.ruler + ' is approaching ' + enemy.incoming[0].city + '.' :
        v.recovery && !advice.parallel ? 'The army needs ' + fmt(v.recovery) + ' more days to regroup.' :
        'The council checks troops, grain and commanders before it opens a front.';
      title(advice.objective, detail);
    }
    stat('Troops', fmt(v.troops));
    stat('Farmers', fmt(v.farmers));
    stat('Traditional cities', E.unification(s).held + ' / 41');
    stat('Supply status', v.low ? 'Low' : 'Adequate');
    stat('Officers', v.officers);
    if (advice && !session.done) stat('Army recovery', advice.parallel ? 'By district' : 'Realm-wide');
    panel.append(list);
    const borders = v.courts.filter(g => g.borders.length);
    if (borders.length) {
      title('Border courts', 'Each row shows the size of a neighbouring realm and our current orders.');
      const allies = v.courts[s.player].allies;
      const table = document.createElement('dl');
      for (const g of borders) {
        const row = document.createElement('div');
        const status = g.outgoing.length ? 'Advancing' : g.incoming.length ? 'Under attack' :
          g.locked ? 'Truce locked' : g.stance === 'war' ? 'Muster' :
          g.wars.includes(s.player) ? 'At war' : allies.includes(g.id) ? 'Alliance' : 'At peace';
        if (g.incoming.length || g.outgoing.length || g.stance === 'war') row.className = 'current';
        row.append(element('dt', g.ruler + ' · ' + g.cities), element('dd', fmt(g.troops) + ' troops · ' + status));
        table.append(row);
      }
      panel.append(table);
    }
    if (advice && !session.done && advice.nextReview < HanCampaign.SUCCESSION) {
      const names = advice.candidates.join(', ');
      title('Diplomatic review on day ' + fmt(advice.nextReview), names ?
        'Courts that may offer allegiance include ' + names + '.' :
        'No neighbour currently meets the council’s criteria for seeking allegiance.');
    }
  }
  function render(changed = false) {
    const {s} = session;
    const f = s.factions[s.player];
    const done = session.done;
    const failed = mode === 'error';
    const label = {ready:'Ready', paused:'Paused', playing:'Autoplay', fast:'Finishing', won:'Victory', ended:s.result ? 'Defeat' : 'Deadline', error:'Stopped'}[mode];
    document.body.dataset.state = active() ? 'playing' : mode;
    $('status').textContent = label;
    $('day').textContent = 'Day ' + fmt(s.day) + ' / ' + fmt(HanCampaign.SUCCESSION - 1);
    $('cities').textContent = f.cities;
    $('held').textContent = f.holdDays;
    $('land').value = f.cities;
    $('streak').value = f.holdDays;
    $('objective').textContent = done ? verdict() : 'Mandate of Heaven';
    $('summary').textContent = done ? conclusion() : goal;
    $('playLabel').textContent = active() ? 'Pause' : done ? 'Replay' : mode === 'ready' ? 'Autoplay' : 'Resume';
    $('play').disabled = failed;
    $('finish').disabled = failed || mode === 'fast';
    $('step').disabled = active() || failed;
    $('step').hidden = $('finish').hidden = done;
    $('next').hidden = !done;
    $('verdict').hidden = !s.result;
    $('reset').disabled = !s.day && !active() && !failed;
    $('speed').disabled = mode === 'fast';
    $('overview').disabled = $('choose').disabled = false;
    $('export').disabled = !records.length;
    $('verification').textContent = failed ? 'Clock stopped' : done ? 'Campaign complete' :
      session.advice?.objective || 'Live council · Liu Bei';
    if (!$('plan').hidden) describeStrategy();
    board.draw(label, changed);
  }
  function stop() {
    clearTimeout(timer);
    if (active()) mode = 'paused';
  }
  function pause() {
    if (!active()) return;
    stop();
    render();
  }
  function schedule() {
    clearTimeout(timer);
    if (active()) timer = setTimeout(advance, mode === 'fast' ? 0 : 250 / Number($('speed').value));
  }
  function advance() {
    if (!session || session.done || mode === 'error') return;
    try {
      board.dismiss();
      const start = performance.now();
      do {
        month();
      } while (mode === 'fast' && !session.done && performance.now() - start < 42);
      if (session.done) mode = session.won ? 'won' : 'ended';
      flush();
      render(true);
      if (session.done) {
        if (session.s.result) board.outcome();
        if (!$('plan').hidden) $('plan').scrollTop = 0;
      }
      schedule();
    } catch (error) {
      stop();
      mode = 'error';
      $('error').hidden = false;
      $('error').textContent = error.message;
      render();
    }
  }
  function toggle(fast = false) {
    if (!session || mode === 'error' || document.querySelector('dialog[open]')) return;
    if (active() && !fast) return pause();
    if (session.done) begin(gameNumber);
    board.dismiss();
    mode = fast ? 'fast' : 'playing';
    render();
    schedule();
  }
  function begin(id) {
    stop();
    gameNumber = id;
    session = new HanCampaign.Campaign(E, W, gameNumber, order, board.attach);
    mode = 'ready';
    $('seed').textContent = gameNumber;
    $('error').hidden = true;
    records = [];
    buffer = [];
    $('events').replaceChildren();
    add(0, 'gain', 'Liu Bei takes command at Xinye', 'One district and 10,800 troops. The first priority is to keep Cao Cao out of Xinye.');
    flush();
    tab(true);
    render(true);
    history.replaceState(null, '', '#seed=' + gameNumber);
  }
  function exportLog() {
    const rows = [['seed', 'day', 'date', 'type', 'decision_or_event', 'detail']];
    for (const r of records) rows.push([gameNumber, r.day, date(r.day), r.kind, r.title, r.text]);
    const quote = v => '"' + String(v).replaceAll('"', '""') + '"';
    const csv = rows.map(cells => cells.map(quote).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', csv], {type:'text/csv;charset=utf-8'}));
    link.download = 'liu-bei-' + gameNumber + '-day-' + session.s.day + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function library() {
    pause();
    $('input').value = gameNumber;
    $('library').showModal();
  }
  function choose(id) {
    if (!validSeed(id)) return;
    $('library').close();
    begin(id);
  }
  function connect() {
    const frame = document.createElement('iframe');
    let retry = true;
    frame.title = 'ATTK III · Council of the Han';
    frame.onload = () => {
      try {
        const game = frame.contentWindow;
        board = game.HanBoard;
        E = game.HanEngine;
        W = game.HanWorld;
        // A browser can fail to initialise a canvas during the first map paint.
        // Retry the frame once before any campaign has started.
        if (!board && game.HanMap && retry && !session) {
          retry = false;
          frame.src = 'game/?retry';
          return;
        }
        if (!board || !E || !W) throw Error('Check the game version and the local launcher.');
        board.onInspect = pause;
        board.onToggle = () => toggle();
        const requested = new URLSearchParams(location.hash.slice(1)).get('seed');
        begin(requested && validSeed(Number(requested)) ? Number(requested) : randomGame());
        $('splash').hidden = true;
      } catch (error) {
        splash('Could not open ATTK III', error.message);
      }
    };
    frame.src = 'game/';
    $('board').append(frame);
  }
  async function boot() {
    if (location.protocol === 'file:') {
      splash('Start the local game', 'In the attk3 folder, double-click Start Liu Bei.command. Keep its Terminal window open.', true);
      for (const port of [8745, 8746]) {
        const url = 'http://127.0.0.1:' + port + '/';
        try {
          const res = await fetch(url + 'runtime', {signal:AbortSignal.timeout(1200), credentials:'omit'});
          if (await res.text() === 'attk3-liu-bei-6') return location.replace(url + location.hash);
        } catch {}
      }
      return;
    }
    try {
      const res = await fetch('runtime');
      if (res.ok && await res.text() === 'attk3-liu-bei-6') return connect();
    } catch {}
    splash('Start the local game', 'Open the attk3 folder and double-click Start Liu Bei.command.', true);
  }
  $('play').onclick = () => toggle();
  $('step').onclick = () => { mode = 'paused'; advance(); };
  $('finish').onclick = () => toggle(true);
  $('reset').onclick = () => begin(gameNumber);
  $('speed').onchange = schedule;
  $('verdict').onclick = () => board.outcome();
  $('overview').onclick = () => { board.dismiss(); board.overview(); };
  $('next').onclick = () => { begin(randomGame()); toggle(); };
  $('random').onclick = () => choose(randomGame());
  $('selectGame').onsubmit = event => {
    event.preventDefault();
    choose($('input').valueAsNumber);
  };
  $('ordersTab').onclick = () => tab(true);
  $('planTab').onclick = () => { if (session) { describeStrategy(); tab(false); } };
  $('export').onclick = exportLog;
  $('choose').onclick = library;
  $('help').onclick = () => { pause(); $('instructions').showModal(); };
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && !e.target.closest('button,select,input,dialog')) {
      e.preventDefault();
      if (!e.repeat) toggle();
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', stop);
  boot();
})();
