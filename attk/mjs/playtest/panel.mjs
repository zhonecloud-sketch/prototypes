import {activeRulers} from '../strategy.mjs?v=60';
import {portraitFrame} from '../portraits.mjs?v=56';
import {addNote, availableRulers, configurePlayers, provinceCount, styles} from './players.mjs';
import {canCompare, monthOptions, summarize} from './comparison.mjs';

const $ = id => document.getElementById(id);
const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function select(label, entries, value, attrs) {
  return `<select data-themed="true" aria-label="${label}" ${attrs}>${entries.map(([id, name]) =>
    `<option value="${id}" ${value === id ? 'selected' : ''}>${esc(name)}</option>`
  ).join('')}</select>`;
}

const strategyOptions = Object.entries(styles).map(([key, s]) => [key, s.name]);
export const nextPlayer = (rulers, players) => {
  const ruler = rulers.find(r => !players.some(p => p.id === r.id));
  if (ruler) return {id: ruler.id, style: strategyOptions[players.length % strategyOptions.length][0]};
};

export function rosterEditor(root, state, humans, config, onChange) {
  const rulers = availableRulers(state, humans);
  function paint() {
    const {players, fast} = config;
    const next = nextPlayer(rulers, players);
    root.innerHTML = `
      <div class="lab-heading"><h3>AI players</h3>
        <button id="addAI" ${!next ? 'disabled' : ''}>+ Add AI</button>
      </div>
      ${players.map(({id, style}, i) => {
        const ruler = rulers.find(r => r.id === id);
        const frame = portraitFrame(state.officers[ruler.leader], state.year);
        const options = rulers.filter(r => r.id === id || !players.some(p => p.id === r.id));
        return `<div class="seat">
          <canvas data-atlas="${frame.atlas}" data-cell="${frame.cell}" aria-hidden="true"></canvas>
          ${select('AI ruler ' + (i+1), options.map(r => [r.id, r.name]), id, 'data-ai-ruler="'+i+'"')}
          ${select('Strategy ' + (i+1), strategyOptions, style, 'data-ai-style="'+i+'"')}
          <button data-remove-ai="${i}" aria-label="Remove ${esc(ruler.name)}">×</button>
        </div>`;
      }).join('')}
      <p class="lab-hint">${players.length
        ? 'Rush attacks earlier. Steady trains longer. Balanced takes the middle ground. All three use 90 intelligence.'
        : 'Assign a strategy to a computer ruler. Other rulers keep their usual AI.'}</p>
      <label class="fast-choice"><input id="fastAI" type="checkbox" ${fast ? 'checked' : ''}>Fast AI turns</label>
      <p class="lab-hint">Skip routine AI messages. Battles and your decisions still stop play.</p>`;
    function update(focus) {
      onChange();
      paint();
      root.querySelector(focus)?.focus({preventScroll: true});
    }
    root.querySelector('#addAI').onclick = () => {
      if (!next) return;
      players.push(next);
      update('[data-ai-ruler="' + (players.length-1) + '"]');
      root.querySelector('.seat:last-of-type')?.scrollIntoView?.({block:'nearest'});
    };
    root.querySelectorAll('[data-ai-ruler]').forEach(el => el.onchange = () => {
      players[el.dataset.aiRuler].id = Number(el.value);
      update('[data-ai-ruler="' + el.dataset.aiRuler + '"]');
    });
    root.querySelectorAll('[data-ai-style]').forEach(el => el.onchange = () => {
      players[el.dataset.aiStyle].style = el.value;
      update('[data-ai-style="' + el.dataset.aiStyle + '"]');
    });
    root.querySelectorAll('[data-remove-ai]').forEach(el => el.onclick = () => {
      players.splice(Number(el.dataset.removeAi), 1);
      update('#addAI');
    });
    root.querySelector('#fastAI').onchange = e => {
      config.fast = e.target.checked;
      onChange();
    };
  }
  paint();
}

function resultTable(report, ruler) {
  const scores = summarize(report.rows);
  const fmt = value => value === null ? '—' : String(Number(value.toFixed(1)));
  const errors = report.rows.filter(r => r.status === 'error');
  return `<h3>${esc(ruler.name)} · ${report.month}/${report.year} · ${report.months} months</h3>
    <p class="lab-hint">Started with ${report.start} of 41 provinces. Times are in game months.</p>
    <table><thead><tr><th>Style</th><th>Wins</th><th>Fastest win</th><th>First gain</th><th>Held</th></tr></thead>
    <tbody>${scores.map(r => `<tr><th>${styles[r.style].name}</th><td>${r.wins}/${r.runs}</td>
      <td>${fmt(r.fastest)}</td><td>${fmt(r.gain)}</td><td>${fmt(r.provinces)}</td></tr>`).join('')}</tbody></table>
    <p class="lab-hint">${scores.every(r => !r.wins) ? 'No unification in these trials. ' : ''}
      First gain averages trials that gained territory. Held averages provinces at the end. A dash means no result.</p>
    ${errors.map(row => `<p class="form-error">${styles[row.style].name} · seed ${row.seed} · ${esc(row.error)}</p>`).join('')}`;
}

export function playtestPanel({game, dialog, close, save, refresh, scheduleAI, step, context}) {
  let worker, lastReport, trialState;
  function stop() {
    worker?.terminate();
    worker = null;
  }
  function open() {
    const s = game.s;
    const current = activeRulers(s);
    const config = {
      players: structuredClone(s.playtest?.players ?? []).filter(p => current.some(r => r.id === p.id)),
      fast: s.playtest?.fast ?? false
    };
    const canStep = !s.campaignEnded && !s.monthlyReview &&
      (s.battle ? !game.battleHuman() : !game.isHuman());
    dialog('AI Lab', `<div class="lab-tabs">
      <button data-lab="players">Players</button><button data-lab="compare">Compare</button>
      <button data-lab="report">Reports</button></div><div id="labPage"></div>`,
      `<button id="labStep" ${canStep ? '' : 'disabled'}>One step</button>
      <button id="labPause" ${s.campaignEnded ? 'disabled' : ''}>${s.paused ? 'Resume AI' : 'Pause AI'}</button>
      <button id="labDone" class="gold-button">Done</button>`, 'LOCAL PLAYTEST');
    $('dialog').addEventListener('close', stop, {once:true});
    const page = $('labPage');
    function tab(key) {
      stop();
      document.querySelectorAll('[data-lab]').forEach(el =>
        el.setAttribute('aria-pressed', String(key === el.dataset.lab)));
      $('dialogBody').scrollTop = 0;
      if (key === 'compare') return compare();
      if (key === 'report') return report();
      page.innerHTML = `<p class="lab-hint">Play is suspended here. Roster changes save immediately.</p>
        <div class="roster"></div><h3>Provinces held</h3><div id="standings"></div>`;
      function standings() {
        const ranked = current.map(r => ({...r, count: provinceCount(s, r.id)}))
          .sort((a,b) => b.count - a.count);
        $('standings').innerHTML = ranked.map(r => {
          const seat = config.players.find(p => p.id === r.id);
          const role = game.isHuman(r.id) ? 'Human' : seat ? styles[seat.style].name : 'Default';
          return `<div class="standing"><strong>${esc(r.name)}</strong><span>${role}</span>
            <meter min="0" max="41" value="${r.count}" aria-label="Provinces"></meter>${r.count}</div>`;
        }).join('');
      }
      rosterEditor(page.querySelector('.roster'), s, s.humanRulers, config, () => {
        configurePlayers(s, config.players, config.fast);
        standings();
        save();
      });
      standings();
    }
    function compare() {
      const entries = current.map(r => [r.id, r.name]);
      const available = canCompare(s);
      page.innerHTML = `<h3>Race to 41 provinces</h3>
        <p class="lab-hint">Try all three strategies from this position with matching seeds. AI plays every ruler in separate copies with automatic battles. Your game stays unchanged.</p>
        <div class="trial-options">
          <label>Ruler${select('Test ruler', entries, s.humanRulers[0] ?? s.player, 'id="testRuler"')}</label>
          <label>Months${select('Months', monthOptions.map(n=>[n,n]), 3, 'id="testMonths"')}</label>
          <label>Seeds${select('Seeds', [1,3,5].map(n=>[n,n]), 1, 'id="testSeeds"')}</label>
        </div>
        <button id="runTrials" class="gold-button" ${available ? '' : 'disabled'}>Run comparison</button>
        <p id="trialStatus" role="status">${available ? '' : 'Return to a live province turn and finish pending decisions first.'}</p>
        <div id="trialResult">${lastReport ? resultTable(lastReport, game.ruler(lastReport.ruler)) : ''}</div>`;
      const run = $('runTrials'), status = $('trialStatus');
      const durationNotice = () => {
        if (available) status.textContent = Number($('testMonths').value) >= 120
          ? 'Long trials can take several minutes. Keep AI Lab open or stop at any time.' : '';
      };
      $('testMonths').onchange = durationNotice;
      const finish = message => {
        stop();
        run.textContent = 'Run comparison';
        status.textContent = message;
        page.querySelectorAll('select').forEach(el => el.disabled = false);
      };
      run.onclick = () => {
        if (worker) return finish('Stopped. No changes to your game.');
        const ruler = Number($('testRuler').value), months = Number($('testMonths').value);
        const samples = Number($('testSeeds').value);
        const snapshot = structuredClone(s);
        try {
          worker = new Worker(new URL('./worker.mjs', import.meta.url), {type:'module'});
          run.textContent = 'Stop comparison';
          status.textContent = 'Starting trials…';
          page.querySelectorAll('select').forEach(el => el.disabled = true);
          $('trialResult').replaceChildren();
          worker.onerror = () => finish('The simulation worker could not start.');
          worker.onmessage = ({data}) => {
            if (data.error) return finish(data.error);
            if (data.progress) {
              const {sample, style, month} = data.progress;
              status.textContent = `Seed ${sample}/${samples} · ${styles[style].name} · ${month}/${months} months`;
              return;
            }
            lastReport = data.report;
            trialState = snapshot;
            $('trialResult').innerHTML = resultTable(lastReport, game.ruler(ruler));
            finish('Trials complete. Download the results in Reports.');
          };
          worker.postMessage({state:snapshot, rules:game.rules, terrains:game.terrains, ruler, months, samples});
        } catch (error) { finish(error.message); }
      };
    }
    function report() {
      page.innerHTML = `<h3>Record an issue</h3>
        <p class="lab-hint">${esc(context())}</p>
        <textarea id="issue" rows="3" maxlength="500" placeholder="What happened? What did you expect?" aria-label="Issue description"></textarea>
        <div class="report-actions"><button id="addNote">Save note</button>
        <button id="exportTest">Export JSON</button></div>
        <p class="lab-hint">Includes this save, the last 30 notes, recent events and any comparison from this session. Load the JSON in Load Game to revisit this position.</p>
        <div id="noteList" role="status"></div>
        <h3>Recent events</h3>${s.log.slice(0, 25).map(e => `<p class="lab-entry"><small>${e.month}/${e.year} · ${esc(e.actor == null ? 'Realm' : game.ruler(e.actor)?.name ?? 'Realm')}</small>${esc(e.text)}</p>`).join('')}`;
      function notes() {
        $('noteList').innerHTML = (s.playtest?.notes ?? []).map(n =>
          `<p class="lab-entry"><small>${esc(n.context)}</small>${esc(n.text)}</p>`).join('');
      }
      notes();
      $('addNote').onclick = () => {
        const text = $('issue').value.trim();
        if (!text) return $('issue').focus();
        addNote(s, context(), text);
        $('issue').value = '';
        notes();
        save();
      };
      $('exportTest').onclick = () => {
        const data = {format:'attk-playtest-v1', context:context(), campaign:s, comparison:lastReport, comparisonStart:trialState};
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
        link.download = `attk-playtest-${s.year}-${s.month}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      };
    }
    document.querySelectorAll('[data-lab]').forEach(el => el.onclick = () => tab(el.dataset.lab));
    $('labDone').onclick = () => { close(); refresh(); scheduleAI(); };
    $('labPause').onclick = () => { s.paused = !s.paused; $('labDone').click(); };
    $('labStep').onclick = () => { s.paused = true; close(); refresh(); step(); };
    tab('players');
  }
  return {open, stop};
}
