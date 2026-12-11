export const ROUND_OUTCOMES = [
  { key: 'wins', color: '#9ad8ba', dash: [] },
  { key: 'losses', color: '#efa99e', dash: [6, 4] },
  { key: 'breakEven', color: '#d0bb7b', dash: [2, 4] },
];

const count = new Intl.NumberFormat('en-US');
const decimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function roundOutcomeSummary(observed, expected, rounds) {
  const known = expected?.rounds || 0;
  const comparison = known ? `${decimal.format(expected.wins)} / ${decimal.format(expected.losses)}` : 'Unavailable';
  const coverage = known && known < rounds ? ` <small>Odds available for ${count.format(known)} of ${count.format(rounds)} rounds</small>` : '';
  const even = known ? ` · ${decimal.format(expected.breakEven)} expected` : '';
  const showBreakEven = observed.breakEven > 0 || expected?.breakEven > 0;
  return `<span>Observed wins / losses <strong style="color:#9ad8ba">${count.format(observed.wins)}</strong> / <strong style="color:#efa99e">${count.format(observed.losses)}</strong></span>
    <span>Expected wins / losses <strong>${comparison}</strong>${coverage}</span>
    ${showBreakEven ? `<span style="color:#d0bb7b">Break-even <strong>${count.format(observed.breakEven)}</strong> observed${even}</span>` : ''}`;
}

export function roundOutcomeChart(curve, expected) {
  if (!curve.length) return '<section class="club-chart"><h2>Round outcomes</h2><p>Your first settled wager starts this chart.</p></section>';
  const last = curve.at(-1);
  const points = [{ round: 0, wins: 0, losses: 0, breakEven: 0 }, ...curve];
  const maximum = Math.max(1, ...ROUND_OUTCOMES.map(({ key }) => last[key]));
  const left = Math.max(32, 12 + count.format(maximum).length * 7), right = 752;
  const x = round => left + round / last.round * (right - left);
  const y = total => 160 - total / maximum * 144;
  const ticks = [...new Set(Array.from({ length: 5 }, (_, i) => Math.floor(i * maximum / 4)))];
  const grid = ticks.map(total => `<line x1="${left}" y1="${y(total)}" x2="${right}" y2="${y(total)}" stroke="#ffffff20"/><text x="${left - 6}" y="${y(total)}" dy="0.32em" text-anchor="end">${count.format(total)}</text>`).join('');
  const lines = ROUND_OUTCOMES.map(({ key, color, dash }) => `<polyline points="${points.map(point => `${x(point.round)},${y(point[key])}`).join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="${dash.join(' ')}"/>`).join('');
  return `<section class="club-chart"><div class="club-section-heading"><h2>Round outcomes</h2></div>
    <div class="round-outcome-comparison">${roundOutcomeSummary(last, expected, last.round)}</div>
    <svg viewBox="0 0 770 188" role="img" aria-label="Cumulative wins, losses and break-even rounds"><g fill="#a9b9b0" font-size="11">${grid}<text x="${left}" y="182">Record start</text><text x="${right}" y="182" text-anchor="end">Latest wager</text></g>${lines}</svg>
    <p class="club-small">Expected counts use the fair-wheel odds of each round’s bets. A break-even round returns exactly the stake.</p></section>`;
}
