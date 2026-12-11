import { MODEL } from './insights-model.js?v=20261211-win-rate';

export const WIN_RATE_LINES = [
  { key: 'actual', label: 'Actual value', color: '#9ad8ba', dash: [] },
  { key: 'expected', label: 'Expected value (EV)', color: '#d0bb7b', dash: [6, 4] },
];
export const WIN_RATE_TICKS = [0, .25, .5, .75, 1];

const count = new Intl.NumberFormat('en-US');
const decimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function winRateSummary({ actual, expected }) {
  const gap = actual - expected;
  const threshold = Math.abs(gap) + 4 * Number.EPSILON >= MODEL.minimumEffect;
  const lines = WIN_RATE_LINES.map(({key,label,color}) => `<span><span style="color:${color}" aria-hidden="true">${key === 'actual' ? '━' : '┄'}</span> ${label} <strong>${rate.format(key === 'actual' ? actual : expected)}</strong></span>`).join('');
  return `${lines}<span>Win-rate gap <strong>${signed.format(gap * 100)} pp</strong> · ${threshold ? 'At or beyond' : 'Within'} ±${100 * MODEL.minimumEffect} pp</span>`;
}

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
  if (!curve.length) return '<section class="club-chart"><h2>Actual vs expected win rate</h2><p>Your first settled wager starts this chart.</p></section>';
  const last = curve.at(-1);
  const ratePoints = curve.map(({round,wins,expectedWins}) => ({round,actual:wins/round,expected:expectedWins/round}));
  const current = ratePoints.at(-1);
  const left = 42, right = 752;
  const x = round => left + (round - 1) / Math.max(1,last.round - 1) * (right - left);
  const y = value => 160 - value * 144;
  const grid = WIN_RATE_TICKS.map(value => `<line x1="${left}" y1="${y(value)}" x2="${right}" y2="${y(value)}" stroke="#ffffff20"/><text x="${left - 6}" y="${y(value)}" dy="0.32em" text-anchor="end">${value * 100}%</text>`).join('');
  const lines = WIN_RATE_LINES.map(({key,color,dash}) => {
    const coordinates = ratePoints.map(point => `${x(point.round)},${y(point[key])}`);
    if (ratePoints.length === 1) coordinates.push(`${right},${y(current[key])}`);
    return `<polyline points="${coordinates.join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="${dash.join(' ')}"/>`;
  }).join('');
  return `<section class="club-chart"><div class="club-section-heading"><h2>Actual vs expected win rate</h2></div>
    <div class="round-outcome-comparison">${winRateSummary(current)}</div>
    <svg viewBox="0 0 770 188" role="img" aria-label="Actual win rate and expected value"><g fill="#a9b9b0" font-size="11">${grid}<text x="${left}" y="182">First wager</text><text x="${right}" y="182" text-anchor="end">Latest wager</text></g>${lines}</svg>
    <p class="club-small">A profitable round earns one unit. A losing or break-even round earns zero. The chart covers the selected source; the sample-size estimate uses the selected bet profile and counts replayed draws once.</p>
    <div class="round-outcome-comparison club-small">${roundOutcomeSummary(last, expected, last.round)}</div></section>`;
}
