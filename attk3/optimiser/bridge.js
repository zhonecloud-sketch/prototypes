// zhone · serve.py loads this inside the embedded game UI's private scope.
// The unmodified engine owns every game state and determines the result.
{
  const readOnly = new Set(('close back city district voyage force plans filter older stop end locate ' +
    'register chapter guide history tab relations treaties rival world side log track layer itinerary ' +
    'visit maplayer replay pauseFilm plus minus home realm armies strategy').split(' '));
  const keepReadOnly = () => {
    for (const button of document.querySelectorAll('button[data-do]')) {
      if (!readOnly.has(button.dataset.do)) button.disabled = true;
    }
    for (const control of panel.querySelectorAll('input,select')) control.disabled = true;
  };
  keepReadOnly();
  new MutationObserver(() => {
    keepReadOnly();
    if (panel.open && !s.result) window.HanBoard.onInspect?.();
  }).observe(panel, {childList:true, subtree:true, attributes:true, attributeFilter:['open']});
  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && !panel.open && !e.target.closest('button')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) window.HanBoard.onToggle?.();
    }
  }, true);

  window.HanBoard = {
    attach(state) {
      if (panel.open) close();
      s = state;
      started = true;
      running = false;
      selection = s.player;
      scenario = s.scenario;
      filter = 'own';
      tab = 'cities';
      side = 'all';
      lastNews = '';
      storyUntil = 0;
      // Use both native Ask me switches in the same order as the benchmark.
      action('autoBattle', 'off');
      action('autoDiplomacy', 'off');
      map.start();
      map.layer = 'terrain';
      map.centre(s.cities[me().capital], Math.min(93, Math.max(46, innerWidth / 11)));
      hud(true);
    },
    dismiss() { if (panel.open) close(); },
    outcome() { if (s.result) open('end', '', true); },
    draw(status, changed) {
      hud(true);
      $('date').querySelector('small').textContent = E.date(s).season + ' · ' + status;
      if (changed) {
        gameLast = performance.now();
        map.refresh();
      }
    },
    overview() {
      map.layer = 'powers';
      map.centre({lon:110.7, lat:32.7}, Math.min(39, Math.max(15, Math.min(innerWidth / 25, (innerHeight - 120) / 20))));
    }
  };
}
