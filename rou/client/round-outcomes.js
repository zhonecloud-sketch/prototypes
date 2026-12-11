export const ROUND_OUTCOMES = [
  { key: 'wins', label: 'Wins', color: '#9ad8ba', dash: [] },
  { key: 'losses', label: 'Losses', color: '#efa99e', dash: [6, 4] },
  { key: 'breakEven', label: 'Break-even', color: '#d0bb7b', dash: [2, 4] },
];

const count = new Intl.NumberFormat('en-US');

export function roundOutcomeChart(curve) {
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
  const totals = ROUND_OUTCOMES.map(({ key, label, color }) => `<span style="color:${color}">${label} <strong>${count.format(last[key])}</strong></span>`).join(' &nbsp; ');
  return `<section class="club-chart"><div class="club-section-heading"><h2>Round outcomes</h2><span>${totals}</span></div>
    <svg viewBox="0 0 770 188" role="img" aria-label="Cumulative wins, losses and break-even rounds"><g fill="#a9b9b0" font-size="11">${grid}<text x="${left}" y="182">Record start</text><text x="${right}" y="182" text-anchor="end">Latest wager</text></g>${lines}</svg>
    <p class="club-small">Each settled wagered round counts once. Break-even rounds return exactly the stake.</p></section>`;
}
