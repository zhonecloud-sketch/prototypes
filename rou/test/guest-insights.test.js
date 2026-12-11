import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { COLLECTIBLES } from '../client/catalogue.js';
import { analyse, makeRecord, MODEL } from '../client/insights-model.js';
import { roundOutcomeChart } from '../client/round-outcomes.js';

const clubSource = readFileSync(new URL('../client/club.js', import.meta.url), 'utf8')
  .replace(/^import .*\r?\n/gm, '').replace('export function', 'function')
  .replace('import.meta.url', "'https://example.test/client/club.js'");
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const flush = () => new Promise(setImmediate);
const bets = new Map([['n:1', { nums: [1], gross: 36 }]]);
const round = id => ({ id, start: id * 30000, source: 'rng', outcome: 1, bets: [{ id: 'n:1', amount: 25 }] });

function harness({ accountId = null, writes = [], preferences = new Map() } = {}) {
  const dialogs = [], reads = [];
  let player = { type: 'guest', sub: 'guest' };
  let profile = { epoch: 'legacy', resetAt: 0 };
  const document = {
    body: { append(dialog) { dialogs.push(dialog); } },
    createElement() {
      const elements = new Map();
      return {
        open: false, innerHTML: '', setAttribute() {},
        showModal() { this.open = true; }, close() { this.open = false; },
        addEventListener(name, listener) { this[name] = listener; },
        querySelector(selector) {
          if (!elements.has(selector)) elements.set(selector, { innerHTML: '' });
          return elements.get(selector);
        },
      };
    },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  const mount = vm.runInNewContext(clubSource + ';mountClub', {
    document, MODEL, crypto, makeRecord, roundOutcomeChart, URL, COLLECTIBLES, installAccountScroll() {},
    localStorage: { getItem: key => preferences.get(key), setItem: (key, value) => preferences.set(key, value) },
    readRecords(owner, epoch) {
      reads.push([owner, epoch]);
      return writes.filter(record => record.owner === owner && record.epoch === epoch);
    },
    saveRecord(record) { if (!writes.some(existing => existing.id === record.id)) writes.push(record); },
    Worker: class {
      postMessage({ id, records, options }) {
        queueMicrotask(() => this.onmessage({ data: { id, result: analyse(records, options) } }));
      }
    },
  });
  const club = mount({ user: () => player, profile: () => profile, soloAccountId: () => accountId, balance: () => 10000, hasWagers: () => false });
  const [dialog, confirm] = dialogs;
  return {
    club, reads, writes, preferences, dialog, confirm,
    setPlayer(next, nextProfile = profile) { player = next; profile = nextProfile; },
    markup: () => dialog.querySelector('#clubAnalysis').innerHTML,
    settle(id, group) {
      const result = round(id);
      if (group) result.bets[0].group = group;
      club.settled(result, bets);
    },
    click: action => dialog.click({ target: { closest: () => ({ dataset: { club: action } }) } }),
  };
}

test('the guest chart starts at the first wager and uses only in-memory session records', async () => {
  const h = harness();
  h.club.open('insights'); await flush();
  assert.match(h.markup(), /Your first settled wager starts this chart/);
  h.settle(1); await flush();
  assert.match(h.markup(), /Cumulative wins, losses and break-even rounds/);
  assert.match(h.markup(), /Observed wins \/ losses <strong[^>]*>1<\/strong> \/ <strong[^>]*>0<\/strong>/);
  assert.match(h.markup(), /<polyline points="32,160 752,16"/);
  assert.match(h.markup(), /1 total wagered rounds/);
  assert.match(h.markup(), /This estimate assumes the current 97\.30-point gap holds/);
  assert.deepEqual(h.reads, []);
  assert.deepEqual(h.writes, []);

  h.dialog.close();
  h.club.open('insights'); await flush();
  assert.match(h.markup(), /1 total wagered rounds/);
  h.setPlayer({ type: 'guest', sub: 'guest' });
  h.club.open('insights'); await flush();
  assert.match(h.markup(), /Your first settled wager starts this chart/);
  assert.deepEqual(h.reads, []);
});

test('guest resets are temporary and signed-in solo play saves its own record', async () => {
  const h = harness();
  h.club.open('insights');
  h.settle(1); await flush();
  await h.click('reset');
  await h.confirm.querySelector('#clubAccept').onclick(); await flush();
  assert.match(h.markup(), /0 total wagered rounds/);
  h.settle(2); await flush();
  h.setPlayer({ type: 'google', sub: 'player' }, { epoch: 'account', resetAt: 0 });
  h.club.open('insights'); await flush();
  assert.match(h.markup(), /0 total wagered rounds/);
  h.settle(3); await flush();
  assert.match(h.markup(), /1 total wagered rounds/);
  assert.deepEqual(h.reads, [['player', 'account'], ['player', 'account']]);
  assert.deepEqual(h.writes.map(record => [record.owner, record.roundId]), [['player', 3]]);
});

test('guest bankroll saves and restores without persisting completed spins', () => {
  const snapshot = index.match(/^ snapshot\(revision\).*?(?=,$)/m)[0];
  const readGuest = index.match(/^function readGuestBankroll\(\).*$/m)[0];
  const startGuest = index.match(/^function startGuestSession\(\).*$/m)[0];
  const profile = { items: [] };
  const pending = { id: 1, source: 'rng', outcome: 1, bets: [{ id: 'n:1', amount: 25 }] };
  const state = { user: { sub: 'guest', type: 'guest' }, club: profile, balance: 9975, round: pending, history: [2, 3] };
  let restored;
  const { drive, startGuestSession } = vm.runInNewContext(
    `const drive={${snapshot},validate(data){return data;}}; ${readGuest}; ${startGuest}; ({drive,startGuestSession})`, {
      CONFIG: { statisticsWindow: 222 },
      localStorage: { getItem: () => JSON.stringify({ bankroll: 9975, pending, recentSpins: [5, 6], club: profile }) },
      state, startSession: (...args) => { restored = args; },
    });
  const guestSave = drive.snapshot(0);
  assert.equal(guestSave.bankroll, 9975);
  assert.equal(guestSave.pending.bets[0].amount, 25);
  assert.equal('recentSpins' in guestSave, false);
  startGuestSession();
  assert.equal(restored[2].id, 1);
  assert.equal(restored[3].length, 0);
  state.user = { sub: 'player', type: 'google' };
  assert.deepEqual(drive.snapshot(1).recentSpins, [2, 3]);
});

test('a pending guest wager keeps its original record owner after registration and reload', () => {
  const snapshot = index.match(/^ snapshot\(revision\).*?(?=,$)/m)[0];
  const ownsRound = index.match(/^function ownsSoloRound\(round\)\{\n[^\n]+\n\}/m)[0];
  const round = { id: 1, source: 'rng', outcome: 1, soloAccountId: null, bets: [{ id: 'n:1', amount: 25 }] };
  const state = { user: { sub: 'guest', type: 'guest' }, soloHistoryOwner: null, round };
  const { drive, ownsSoloRound } = vm.runInNewContext(
    `const drive={${snapshot}}; ${ownsRound}; ({drive,ownsSoloRound})`, { state });
  assert.equal(ownsSoloRound(round), true);

  const pending = JSON.parse(JSON.stringify(drive.snapshot(0))).pending;
  state.soloHistoryOwner = 'new-account';
  assert.equal(pending.soloAccountId, null);
  assert.equal(ownsSoloRound(pending), false);
  assert.equal(ownsSoloRound({ ...pending, soloAccountId: 'new-account' }), true);
});

test('Atelier solo records survive a new mount and a Multiplayer reset, and belong to one account', async () => {
  const fixtures = { accountId: 'registered', writes: [], preferences: new Map() };
  const initial = harness(fixtures);
  initial.settle(1, 'first-wager');
  initial.settle(1, 'second-wager');
  initial.settle(1, 'first-wager');
  await flush();
  assert.equal(fixtures.writes.length, 2, 'distinct wagers in the same round are retained, retries are deduplicated');

  const reloaded = harness(fixtures);
  reloaded.setPlayer({ type: 'guest', sub: 'guest' }, { epoch: 'different', resetAt: Date.now() });
  reloaded.club.open('insights'); await flush();
  assert.match(reloaded.markup(), /2 total wagered rounds/);
  assert.deepEqual(reloaded.reads, [['atelier-solo:registered', 'initial']]);

  const other = harness({ ...fixtures, accountId: 'other' });
  other.club.open('insights'); await flush();
  assert.match(other.markup(), /0 total wagered rounds/);

  await reloaded.click('reset');
  await reloaded.confirm.querySelector('#clubAccept').onclick(); await flush();
  const afterReset = harness(fixtures);
  afterReset.club.open('insights'); await flush();
  assert.match(afterReset.markup(), /0 total wagered rounds/);
  assert.equal(fixtures.writes.length, 2, 'explicit reset archives the previous solo record');
  afterReset.settle(2, 'after-reset');
  await flush();
  assert.match(afterReset.markup(), /1 total wagered rounds/);
});
