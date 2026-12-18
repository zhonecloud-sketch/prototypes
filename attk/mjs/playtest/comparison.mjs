import {Game, activeRulers} from '../strategy.mjs?v=60';
import {configurePlayers, provinceCount, stepAI, styles} from './players.mjs';

export const monthOptions = [3, 12, 36, 120, 360];

export function canCompare(s) {
  return !s.campaignEnded && !s.battle && !s.journey && !s.triumph &&
    !s.captiveDecisions.length && !s.successorDecisions.length &&
    !s.allyDecisions.length && !s.spoils.length;
}

function trial({state, rules, terrains, ruler, months}, style, seed, progress) {
  const copy = structuredClone(state);
  copy.humanRulers = [];
  copy.settings.battleView = 'personal'; // With no humans this uses abstract battles.
  copy.monthlyReview = null;
  copy.paused = false;
  copy.seed = seed;
  const players = (copy.playtest?.players ?? []).filter(p =>
    p.id !== ruler && activeRulers(copy).some(r => r.id === p.id));
  configurePlayers(copy, [...players, {id: ruler, style}], true);
  copy.playtest.notes = [];
  const game = new Game(copy, rules, terrains);
  const start = copy.turn, initial = provinceCount(copy, ruler);
  let steps = 0, firstGain = null, lastTurn = start, turnSteps = 0;
  const result = (status, error) => ({
    style, seed, steps, status, error, firstGain,
    provinces: provinceCount(game.s, ruler), elapsed: game.s.turn - start,
    victor: game.s.victor ?? null
  });
  try {
    while (!game.s.campaignEnded && game.s.turn - start < months) {
      if (game.s.turn !== lastTurn) {
        turnSteps = 0;
        lastTurn = game.s.turn;
        progress(lastTurn - start);
      }
      if (++turnSteps > 1000) throw Error('No month change after 1,000 actions.');
      steps++;
      if (game.s.triumph) game.acknowledgeTriumph();
      else if (game.s.journey?.proposal) game.answerProposal(false);
      else if (game.s.journey?.interception) game.interceptJourney('free');
      else stepAI(game);
      if (game.s.monthlyReview) {
        game.s.monthlyReview = null;
        game.resumeWars();
      }
      if (firstGain === null && provinceCount(game.s, ruler) > initial)
        firstGain = game.s.turn - start + 1;
    }
    return result(game.s.victor === ruler ? 'win' : game.s.campaignEnded ? 'loss' : 'limit');
  } catch (error) {
    return result('error', 'Month ' + (game.s.turn - start + 1) + ' · ' +
      game.ruler().name + ' · ' + error.message);
  }
}

// Reuse the exact state, turn order and seed for each style within a pair.
// Trials never run the live scheduler or train/change an AI profile.
export function compareStrategies(input, onProgress = () => {}) {
  const {state, ruler, months, samples} = input;
  if (!canCompare(state) || !activeRulers(state).some(r => r.id === ruler))
    throw Error('Compare from a live province turn with no decisions pending.');
  if (!monthOptions.includes(months) || ![1, 3, 5].includes(samples))
    throw Error('Invalid comparison length.');
  const rows = [];
  for (let i = 0; i < samples; i++) {
    const seed = (state.seed + i * 104729) >>> 0;
    for (const style of Object.keys(styles)) {
      const update = month => onProgress({style, sample: i + 1, month});
      update(0);
      rows.push(trial(input, style, seed, update));
    }
  }
  return {ruler, months, samples, start: provinceCount(state, ruler),
    year: state.year, month: state.month, rows};
}

export function summarize(rows) {
  return Object.keys(styles).map(style => {
    const trials = rows.filter(row => row.style === style && row.status !== 'error');
    const wins = trials.filter(row => row.status === 'win');
    const mean = data => data.length ? data.reduce((n, v) => n + v, 0) / data.length : null;
    return {
      style, runs: trials.length, wins: wins.length,
      fastest: wins.length ? Math.min(...wins.map(row => row.elapsed + 1)) : null,
      gain: mean(trials.map(row => row.firstGain).filter(x => x !== null)),
      provinces: mean(trials.map(row => row.provinces))
    };
  });
}
