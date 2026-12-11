import { twoSidedP, requiredN, exactPower, incBeta, betaQuantile } from './bias-math.js';

export const MODEL = Object.freeze({ version: 'insights-win-rate-2026-12-11', alpha: 0.05, monitorAlpha: 0.001, power: 0.8, minimumEffect: 0.05, veryLargeEffect: 0.10 });
const MAX_PLAN = 100_000_000;

function effectPlan(observed, p0, alpha, power) {
  const unavailable = { required: null, attainedPower: null };
  // Very small gaps can send the calculator beyond its supported search range.
  if (observed === p0 || exactPower(MAX_PLAN, observed, p0, alpha) < power) return unavailable;
  const required = requiredN(observed, p0, alpha, power);
  if (!Number.isSafeInteger(required) || required > MAX_PLAN) return unavailable;
  const attainedPower = exactPower(required, observed, p0, alpha);
  return attainedPower >= power ? { required, attainedPower } : unavailable;
}

export function evaluateBinomial(wins, n, p0, { alpha = MODEL.monitorAlpha, power = MODEL.power } = {}) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isSafeInteger(wins) || wins < 0 || wins > n ||
      !(p0 > 0 && p0 < 1) || !(alpha >= 0.000001 && alpha <= 0.5) || !(power >= 0.01 && power <= 0.99)) {
    throw new Error('Invalid Bias Calculator inputs.');
  }
  const minimumEffect = MODEL.minimumEffect;
  const lowerTarget = p0 >= minimumEffect ? p0 - minimumEffect : null;
  const upperTarget = p0 <= 1 - minimumEffect ? p0 + minimumEffect : null;
  const thresholds = { minimumEffect, lowerTarget, upperTarget };
  if (!n) return { n: 0, wins: 0, p0, alpha, power, ...thresholds, observed: null, gap: null, meetsEffectThreshold: false, veryLargeGap: false, required: null, remaining: null, status: 'empty', ready: false };
  const observed = wins / n;
  const gap = observed - p0;
  // Only absorb floating-point roundoff at the inclusive five-point boundary.
  const meetsEffectThreshold = Math.abs(gap) + 4 * Number.EPSILON >= minimumEffect;
  const veryLargeGap = Math.abs(gap) + 4 * Number.EPSILON >= MODEL.veryLargeEffect;
  const { required, attainedPower } = effectPlan(observed, p0, alpha, power);
  const p = twoSidedP(wins, n, p0);
  const ready = required !== null && n >= required;
  const status = !meetsEffectThreshold ? 'ordinary' : !ready ? 'insufficient' : p < alpha ? (gap > 0 ? 'advantage' : 'inverted') : 'ordinary';
  const a = wins + 1, b = n - wins + 1;
  return {
    n, wins, p0, observed, alpha, power, p, ready, status, ...thresholds, gap, meetsEffectThreshold, veryLargeGap,
    required, planningLimit: MAX_PLAN, remaining: required !== null ? Math.max(0, required - n) : null,
    attainedPower,
    interval: [betaQuantile(0.025, a, b), betaQuantile(0.975, a, b)],
    probabilityAbove: 1 - incBeta(a, b, p0), probabilityBelow: incBeta(a, b, p0),
  };
}

function pocketReturns(bets) {
  const gross = Array(37).fill(0);
  for (const bet of bets) {
    const payout = bet.amount * bet.gross;
    for (const pocket of bet.nums) gross[pocket] += payout;
  }
  return gross;
}

export function makeRecord({ owner, epoch, round, bets, sourceId, drawKey }) {
  if (!Number.isInteger(round.outcome) || round.outcome < 0 || round.outcome > 36) return null;
  const stake = bets.reduce((s, b) => s + b.amount, 0);
  const gross = pocketReturns(bets);
  if (!Number.isSafeInteger(stake) || gross.some(v => !Number.isSafeInteger(v))) throw new Error('Invalid recorded payoff.');
  const expected = gross.reduce((s, v) => s + v, 0) / 37 - stake;
  const variance = gross.reduce((s, v) => s + (v - stake - expected) ** 2, 0) / 37;
  return {
    id: `${owner}:${sourceId}:${round.id}`, scope: `${owner}:${epoch}`, owner, epoch,
    settledAt: round.start + 27_000, roundId: round.id, sourceId, drawKey,
    outcome: round.outcome, stake, returned: gross[round.outcome],
    net: gross[round.outcome] - stake, expected, variance,
    winningPockets: gross.filter(v => v > stake).length,
    breakEvenPockets: gross.filter(v => v === stake).length,
    bets: bets.map(({ id, label, amount, nums, gross: payout }) => ({ id, label, amount, nums, gross: payout })),
  };
}

const RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
export const PATTERNS = [
  ...Array.from({ length: 37 }, (_, n) => ({ name: `Number ${n}`, nums: [n] })),
  { name: 'Red', nums: RED }, { name: 'Black', nums: Array.from({ length: 36 }, (_, i) => i + 1).filter(n => !RED.includes(n)) },
  { name: 'Odd', nums: Array.from({ length: 18 }, (_, i) => 2*i+1) },
  { name: 'Even', nums: Array.from({ length: 18 }, (_, i) => 2*i+2) },
  { name: 'Low', nums: Array.from({ length: 18 }, (_, i) => i+1) },
  { name: 'High', nums: Array.from({ length: 18 }, (_, i) => i+19) },
  ...Array.from({ length: 3 }, (_, i) => ({ name: `Dozen ${i+1}`, nums: Array.from({ length: 12 }, (_, j) => 12*i+j+1) })),
  ...Array.from({ length: 3 }, (_, i) => ({ name: `Column ${i+1}`, nums: Array.from({ length: 12 }, (_, j) => 3*j+i+1) })),
  { name: 'Voisins du zéro', nums: [0,2,3,4,7,12,15,18,19,21,22,25,26,28,29,32,35] },
  { name: 'Tiers du cylindre', nums: [5,8,10,11,13,16,23,24,27,30,33,36] },
  { name: 'Orphelins', nums: [1,6,9,14,17,20,31,34] },
  { name: 'Jeu zéro', nums: [0,3,12,15,26,32,35] },
];

export function analyse(records, { sourceId = 'rng', pockets = null, alpha = MODEL.monitorAlpha, power = MODEL.power } = {}) {
  const selected = records.filter(r => r.sourceId === sourceId).sort((a, b) => a.settledAt - b.settledAt);
  const cohorts = new Map(), seen = new Set(), counts = Array(37).fill(0), mix = new Map();
  let stake = 0, returned = 0, expected = 0, variance = 0, wagered = 0, repeatDraws = 0, peak = 0, drawdown = 0;
  const outcomeCurve = [];
  let wins = 0, losses = 0, breakEven = 0;
  let winPockets = 0, evenPockets = 0;
  for (const r of selected) {
    if (r.stake) {
      stake += r.stake; returned += r.returned; expected += r.expected; variance += r.variance; wagered++;
      const net = returned - stake; peak = Math.max(peak, net); drawdown = Math.max(drawdown, peak - net);
      if (r.net > 0) wins++;
      else if (r.net < 0) losses++;
      else breakEven++;
      winPockets += r.winningPockets;
      evenPockets += r.breakEvenPockets ?? pocketReturns(r.bets).filter(gross => gross === r.stake).length;
      outcomeCurve.push({ round: wagered, wins, losses, breakEven, expectedWins: winPockets/37 });
      for (const b of r.bets) {
        const key = b.nums.length;
        const entry = mix.get(key) || { coverage: key, stake: 0, returned: 0 };
        entry.stake += b.amount; entry.returned += b.nums.includes(r.outcome) ? b.amount * b.gross : 0;
        mix.set(key, entry);
      }
    }
    if (seen.has(r.drawKey)) { repeatDraws++; continue; }
    seen.add(r.drawKey); counts[r.outcome]++;
    if (r.stake && r.winningPockets > 0 && r.winningPockets < 37) {
      const c = cohorts.get(r.winningPockets) || { pockets: r.winningPockets, n: 0, wins: 0 };
      c.n++; if (r.net > 0) c.wins++; cohorts.set(c.pockets, c);
    }
  }
  const groups = [...cohorts.values()].sort((a, b) => b.n - a.n);
  const chosen = cohorts.get(Number(pockets)) || cohorts.get(18) || groups[0];
  const evaluation = evaluateBinomial(chosen?.wins || 0, chosen?.n || 0, (chosen?.pockets || 18)/37, { alpha, power });
  const patterns = PATTERNS.map(p => {
    const wins = p.nums.reduce((s, n) => s + counts[n], 0);
    return { name: p.name, size: p.nums.length, wins, n: seen.size, p0: p.nums.length/37, p: twoSidedP(wins, seen.size, p.nums.length/37) };
  });
  const sorted = [...patterns].sort((a, b) => a.p - b.p);
  let adjusted = 0;
  sorted.forEach((p, i) => { adjusted = Math.max(adjusted, Math.min(1, p.p * (patterns.length - i))); p.adjustedP = adjusted; });
  return {
    sourceId, sources: [...new Set(records.map(r => r.sourceId))], groups, evaluation,
    stake, returned, net: returned - stake, expected, difference: returned - stake - expected,
    riskScore: variance > 0 ? (returned - stake - expected)/Math.sqrt(variance) : null,
    wagered, distinctDraws: seen.size, repeatDraws, drawdown,
    expectedOutcomes: { rounds: wagered, wins: winPockets/37, losses: (wagered*37-winPockets-evenPockets)/37, breakEven: evenPockets/37 },
    outcomeCurve: outcomeCurve.filter((_, i) => i % Math.max(1, Math.ceil(outcomeCurve.length/80)) === 0 || i === outcomeCurve.length-1),
    mix: [...mix.values()].sort((a, b) => b.stake - a.stake), patterns,
  };
}
