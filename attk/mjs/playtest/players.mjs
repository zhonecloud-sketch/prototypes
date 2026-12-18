import {HAN_COUNT} from '../frontiers.mjs';
import {activeRulers} from '../strategy.mjs?v=60';
import {aiMode} from '../ai-profile.mjs?v=56';

// Only the computer's preferences vary. No resource bonuses or rule changes.
export const styles = {
  rush: {
    name: 'Rush', aggression: 100,
    governance: {attackStrengthRatio: 0.95, trainingTarget: 55, diplomacyChance: 0.01}
  },
  steady: {
    name: 'Steady', aggression: 30,
    governance: {attackStrengthRatio: 1.6, trainingTarget: 90, diplomacyChance: 0.12}
  },
  balanced: {
    name: 'Balanced', aggression: 60,
    governance: {attackStrengthRatio: 1.25, trainingTarget: 70, diplomacyChance: 0.07}
  }
};

export const availableRulers = (state, humans = state.humanRulers) =>
  activeRulers(state).filter(r => !humans.includes(r.id));

export function checkPlayers(state, players, loading = false) {
  const eligible = loading ? state.rulers : activeRulers(state);
  const taken = new Set(state.humanRulers);
  if (!Array.isArray(players) || players.length > eligible.length)
    throw Error('Invalid playtest roster.');
  for (const player of players) {
    if (!player || !eligible.some(r => r.id === player.id) || taken.has(player.id) ||
        typeof player.style !== 'string' || !Object.hasOwn(styles, player.style))
      throw Error('Each AI player needs a separate computer ruler and a valid strategy.');
    taken.add(player.id);
  }
}

export function validatePlaytest(state) {
  const lab = state.playtest;
  if (lab === undefined) return state;
  if (!lab || lab.version !== 1 || typeof lab.fast !== 'boolean' ||
      !Number.isInteger(lab.seed) || lab.seed < 0 || lab.seed > 0xffffffff ||
      !Array.isArray(lab.notes) || lab.notes.length > 30 ||
      lab.notes.some(n => !n || typeof n.text !== 'string' || n.text.length > 500 ||
        typeof n.context !== 'string' || n.context.length > 250))
    throw Error('Invalid playtest data.');
  checkPlayers(state, lab.players, true);
  return state;
}

export function configurePlayers(state, players, fast) {
  if (typeof fast !== 'boolean') throw Error('Invalid playtest speed.');
  checkPlayers(state, players);
  // Detached players revert to the campaign's own settings, including HUD edits.
  state.playtest = {
    version: 1, seed: state.playtest?.seed ?? (state.seed >>> 0),
    notes: state.playtest?.notes ?? [], fast, players: structuredClone(players)
  };
}

export function addNote(state, context, text) {
  if (!state.playtest) configurePlayers(state, [], false);
  state.playtest.notes.unshift({context: context.slice(0, 250), text: text.slice(0, 500)});
  state.playtest.notes.length = Math.min(30, state.playtest.notes.length);
}

export function stepAI(game) {
  const s = game.s;
  const id = game.battleOwner();
  if (s.battle ? game.battleHuman() : game.isHuman()) return false;
  const seat = s.playtest?.players.find(p => p.id === id);
  if (!seat || game.isHuman(id)) return game.aiStep();
  // A trained governance policy uses a different planner and would silently
  // ignore the selected invasion threshold.
  if (!s.battle && aiMode(game, 'governance', id) === 'trained')
    throw Error('Choose Legacy governance in HUD for this AI player, or remove it from AI Lab.');
  const style = styles[seat.style];
  const original = game.rules.ai;
  const prior = s.aiRulers[id];
  game.rules.ai = {...original, governance: {...original.governance, ...style.governance}};
  s.aiRulers[id] = {intelligence: 90, aggression: style.aggression};
  try {
    return game.aiStep();
  } finally {
    // A rejected order may replace game.s with a rollback copy.
    game.rules.ai = original;
    if (prior === undefined) delete game.s.aiRulers[id];
    else game.s.aiRulers[id] = prior;
  }
}

export const provinceCount = (state, id) =>
  state.provinces.slice(0,HAN_COUNT).filter(p => p.owner === id).length;
