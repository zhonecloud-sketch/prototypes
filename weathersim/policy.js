/* SkySim • zhone. Deterministic replay analysis and a separate observation-only policy. */
(function (root) {
  'use strict';
  const weather = {sun:'Fair', cloud:'Cloudy', rain:'Rain', storm:'Storms', fog:'Fog'};
  const temperature = {same:'Same temperature', warmer:'Warmer', cooler:'Cooler'};
  const strategies = {max:'Maximise trust', steady:'Steady temperature', clues:'Clues only'};
  const arrow = {same:'=', warmer:'↑', cooler:'↓'};
  const valid = n => Number.isInteger(n) && n >= 1 && n <= 100000;
  const validChoice = c => c && Object.hasOwn(temperature,c.temp) && Object.hasOwn(weather,c.sky);
  const sign = n => (n > 0 ? '+' : '') + n;
  const category = c => ['rain','storm'].includes(c) ? 'wet' : c === 'fog' ? 'fog' : 'dry';

  // Rows are forecasts. Columns are actual outcomes in the same order as "weather".
  const points = {
    sun:   [ 2, -1, -4, -6, -3],
    cloud: [-1,  2, -4, -6, -3],
    rain:  [-2, -2,  2, -2, -2],
    storm: [-2, -2, -1,  2, -2],
    fog:   [-1, -1, -4, -6,  2]
  };
  function score(trust, choice, actual, big) {
    const mult = big ? 2 : 1;
    const skyPoints = points[choice.sky][Object.keys(weather).indexOf(actual.sky)] * mult;
    const tempPoints = (choice.temp === actual.temp ? 1 :
      choice.temp === 'same' || actual.temp === 'same' ? 0 : -1) * mult;
    const halve = category(choice.sky) !== category(actual.sky);
    const subtotal = Math.min(60,Math.max(0,trust + skyPoints + tempPoints));
    const after = halve ? Math.floor(subtotal/2) : subtotal;
    return {before:trust, after, delta:after-trust, halve, skyPoints, tempPoints};
  }

  // Weather is independent of forecasts. Later scores never decrease when starting
  // Trust increases. A maximum at each step is therefore a season maximum as well.
  function best(trust, actual, big, steady = false) {
    let first = null;
    for (const temp of steady ? ['same'] : Object.keys(temperature)) {
      for (const sky of Object.keys(weather)) {
        const choice = {temp,sky};
        const {after} = score(trust,choice,actual,big);
        const rank = after*4 + 2*(sky === actual.sky) + (temp === actual.temp);
        if (!first || rank > first.rank) first = {choice,rank};
      }
    }
    return first.choice;
  }

  // Only readings available from the 18:00 screen go into this decision.
  function clues({day, humidity:h, pressure:p, change:d, degrees:t, west:w, sky:shape}) {
    const pick = (sky,temp,reason) => ({sky,temp,reason});
    if (h >= 90 && shape === 'clear' && p >= 1015 && d > -1.5)
      return pick('fog','same','A clear, humid evening under high pressure favours morning fog.');
    if (shape === 'tower' && h === 66)
      return pick('storm',t >= 28 ? 'cooler' : 'same','Tall clouds have built up in the afternoon. Expect thunder.');
    if (h === 46 || h === 70 || h === 74 || d >= 3)
      return pick('sun',h === 46 ? 'warmer' : 'cooler',h === 46 ?
        'Dry air behind the front favours a clear day and a rebound in temperature.' :
        'The storm has passed. Pressure and drier air point to clearing skies.');
    if (shape === 'halo' || h === 76 || h === 88 || h === 97)
      return pick('rain','warmer','Thickening high cloud and falling pressure suggest a warm front.');
    if (h === 84 || h === 80 || shape === 'tower' || h === 95) {
      const clears = w === 'sun' && d < -2.5 || w === 'none' && d <= -3.9;
      return clears ? pick('sun','cooler','The front may pass overnight. Expect cooler, clearer air.') :
        pick('storm','cooler','Warm, humid air ahead of the front favours storms and a lower high.');
    }
    if (h === 58 || w === 'cloud' || (h === 72 && p === 1020 && day > 2))
      return pick('cloud','same','The first high clouds can arrive a day before the rain.');
    if (w === 'storm' || w === 'rain')
      return pick(w,w === 'storm' ? 'cooler' : 'warmer','Westbrook is reporting wet weather upstream.');
    return pick('sun',t <= 21 ? 'warmer' : 'same','No strong signal for rain or fog. The safer call is fair weather.');
  }

  function observe(rules, state) {
    const data = rules.today(state);
    const e = data.slots[2];
    return {
      day:state.day, degrees:e.temp, humidity:e.rh, pressure:Math.round(e.p),
      change:(data.baro[8]-data.baro[4])/10, west:data.tele.west,
      sky:e.halo ? 'halo' : e.cl.includes('Cb') ? 'tower' :
        e.cover <= 2 ? 'clear' : e.cl.includes('Ci') ? 'wisps' : 'clouds'
    };
  }

  // Read a separate schedule, never the active player's future. No actions are
  // submitted here. The ZIP supplies the constants, calendar and weather functions.
  function calendar(lib, seed) {
    if (!valid(seed)) throw Error('Choose a replay from 1 to 100,000.');
    const rules = lib.GAME_RULES;
    const engine = lib.GAKernel(rules);
    engine.api.reset(seed);
    const start = engine.api.state();
    if (start.tier !== 3 || start.days !== 16 || start.start !== 6 || start.target !== 24)
      throw Error('This version needs the standard 16-day game.');
    return Array.from({length:16}, (_,i) => {
      const day = i+1;
      const current = {...start,day};
      return {
        day, view:observe(rules,current), big:current.ev[day+1].big,
        actual:{sky:rules.dayCat(current,day+1),temp:rules.tempTrend(current,day)}
      };
    });
  }

  function recommend(strategy, current, trust) {
    if (strategy === 'clues') return clues(current.view);
    if (strategy !== 'steady' && strategy !== 'max') throw Error('Unknown strategy.');
    return best(trust,current.actual,current.big,strategy === 'steady');
  }

  function plan(days, strategy, edits = {}) {
    const rows = [];
    let trust = 6, flags = 0, temps = 0;
    for (const day of days) {
      if (trust === 0) break;
      const suggested = recommend(strategy,day,trust);
      const manual = edits[day.day];
      const edited = !!validChoice(manual) && (manual.temp !== suggested.temp || manual.sky !== suggested.sky);
      const choice = edited ? manual : suggested;
      const result = score(trust,choice,day.actual,day.big);
      rows.push({...day,choice,suggested,edited,...result});
      flags += choice.sky === day.actual.sky;
      temps += choice.temp === day.actual.temp;
      trust = result.after;
    }
    return {rows, strategy, trust, flags, temps, won:rows.length === 16 && trust >= 24};
  }
  const policy = {weather,temperature,strategies,arrow,valid,validChoice,sign,score,best,clues,
    observe,calendar,recommend,plan};
  if (typeof module !== 'undefined') module.exports = policy;
  else root.SkyPolicy = policy;
})(globalThis);
