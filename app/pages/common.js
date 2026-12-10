// Pieces more than one page uses.
import { state, passMarks, F, lowestMonth } from '../store.js';
import { timeChart, COLORS as C } from '../charts.js';
import { msek, sek, cal, calYear, mult, pct, esc, money } from '../format.js';
import { card, cardHead, legend, registerCsv, icon, stat, exHead } from '../ui.js';
import { TIPS } from '../tips.js';

export const PROFILE = {
  strong: { label: 'Breakouts', color: '#338ced' },
  average: { label: 'Steady', color: '#9cc6f4' },
  weak: { label: 'Weak', color: '#cfe3fa' },
  none: { label: 'No customer', color: '#e4e4e7' },
};
export const PROFILE_KEYS = ['strong', 'average', 'weak', 'none'];

// Whole-plan cards show "Updating" while the futures for a changed plan are still running.
export const updating = () => state.futPending && !!state.fut;
// A count across all futures in words: "54 in the typical future, between 31 and 70 in eight futures out of ten".
export const typical = r => { const v = r.map(x => Math.round(x)); return v[0] === v[2] ? `${v[1]} in every future` : `${v[1]} in the typical future, between ${v[0]} and ${v[2]} in eight futures out of ten`; };

// group months into calendar years: returns [{ year, months: [rows] }]
export function byYear(S, months) {
  const out = [];
  months.forEach((r, i) => {
    const y = calYear(S, i + 1);
    let g = out[out.length - 1];
    if (!g || g.year !== y) { g = { year: y, months: [] }; out.push(g); }
    g.months.push(r);
  });
  if (out.length > 1 && out[out.length - 1].months.length < 12) out.pop();   // the plan's last, partial year
  return out;
}
export const sum = (rows, k) => rows.reduce((s, r) => s + (r[k] || 0), 0);

// ---------- Factory cash: example line, band of futures, pass mark, events
export function cashChart({ id, w, h = 200, marks = true }) {
  const { S, ex, futFull } = state;
  const R = ex.R, H = R.H, P = passMarks(S), gone = R.summary.woundUpAt;
  const cash = R.months.map((m, i) => (gone && i + 1 > gone ? null : m.cash));
  const band = futFull && futFull.cashByMonth;
  const layers = [];
  if (band) layers.push({ type: 'band', lo: band.map(r => r[0]), hi: band.map(r => r[2]), color: C.band });
  layers.push({ type: 'line', values: cash, color: C.ink, width: 1.6 });
  const mk = [];
  if (marks) {
    S.capital.forEach(c => { const m = +c.month; if (m > 1 && m <= H && !(gone && m > gone)) mk.push({ x: m, y: R.months[m - 1].cash, label: `+${Math.round(+c.amount / 1e6)} in month ${m}` }); });
    const low = lowestMonth(R);
    if (low && !gone) mk.push({ x: low.m, y: low.cash, label: `Lowest, ${money(low.cash)} in ${cal(S, low.m)}`, below: true });
    if (gone) mk.push({ x: gone, y: R.months[gone - 1].cash, label: `Out of money, ${cal(S, gone)}`, color: '#dc2626' });
  }
  return timeChart({
    id, w, h, n: H, S, yUnit: 'MSEK', cursor: state.month, layers, marks: mk,
    refs: [{ y: P.cash, label: `Pass mark ${Math.round(P.cash / 1e6)} MSEK` }],
    shade: gone ? { from: gone, label: 'Closed' } : null,
    label: 'Factory cash by month',
    hover: m => {
      const r = R.months[m - 1];
      if (gone && m > gone) return `<div class="tt-title">${cal(S, m)}</div><div>The Factory was closed in ${cal(S, gone)}</div>`;
      return `<div class="tt-title">${cal(S, m)}, month ${m}</div><div>Cash ${msek(r.cash)}</div>${band ? `<div class="tt-muted">8 in 10 futures between ${msek(band[m - 1][0])} and ${msek(band[m - 1][2])}</div>` : ''}<div class="tt-muted">Click to move the timeline here</div>`;
    },
  });
}
registerCsv('cash', () => {
  const { S, ex, futFull } = state, band = futFull && futFull.cashByMonth;
  return [['Month', 'Date', 'Cash, example future (SEK)', 'Low tenth of futures', 'Middle', 'High tenth'],
    ...ex.R.months.map((r, i) => [i + 1, cal(S, i + 1), r.cash, band ? band[i][0] : '', band ? band[i][1] : '', band ? band[i][2] : ''])];
});
export function cashCard(w, opt = {}) {
  const { S, ex } = state, gone = ex.R.summary.woundUpAt;
  const alert = gone ? `<div class="alert danger" style="padding:8px 12px">${icon('triangle-alert')}<div class="body"><span class="t t-small-strong">Out of money in ${cal(S, gone)}. ${ex.R.summary.stakeSales.length ? 'Stakes sold at ' + F.windUpOf(S).recover + '% of their value.' : 'The Factory is wound up.'}</span></div></div>` : '';
  return card(exHead(opt.title || 'Factory cash', opt.desc || 'Cash at the end of each month in the example future. The band is the range across eight futures in ten.', { tip: opt.tip || TIPS.cashOverview }) + alert + cashChart({ id: opt.id || 'cash', w, h: opt.h || 210 }), { csv: 'cash', updating: false });
}

// ---------- money in and money out by calendar year
export function moneyInOut({ id, w, h = 230 }) {
  const { S, ex } = state, R = ex.R, gone = R.summary.woundUpAt;
  const yrs = byYear(S, R.months);
  const goneIdx = gone ? yrs.findIndex(g => g.year === calYear(S, gone)) : -1;
  const cut = (v, i) => (goneIdx >= 0 && i > goneIdx ? null : v);
  const costs = yrs.map((g, i) => cut(sum(g.months, 'costs'), i));
  const income = yrs.map((g, i) => cut(sum(g.months, 'grossProfit'), i));
  const sales = yrs.map((g, i) => cut(sum(g.months, 'exits') + sum(g.months, 'stakeSale'), i) || 0);
  const cross = income.findIndex((v, i) => v != null && costs[i] != null && v >= costs[i] && (i === 0 || income[i - 1] < costs[i - 1]));
  const labels = [], marks = [];
  if (cross > 0) { marks.push({ x: cross, y: income[cross], color: C.blue }); labels.push({ x: cross, y: income[cross], dy: -26, text: `Income passes costs in ${yrs[cross].year}`, anchor: 'end' }); }
  const gapAt = Math.min(2, yrs.length - 1);
  // the gap between the lines is explained in the card's own text: a label there was struck through by both lines
  const shade = goneIdx >= 0 ? { from: goneIdx + 1, label: `Out of money in ${cal(S, gone)}. ${cross > 0 && cross <= goneIdx ? '' : 'Income never caught up with costs.'}` } : null;
  return timeChart({
    id, w, h, cats: yrs.map(g => String(g.year)), yUnit: 'MSEK a year', label: 'Money in and money out by year',
    layers: [{ type: 'bars', values: sales, color: C.teal }, { type: 'line', values: costs, color: C.ink, width: 1.8 }, { type: 'line', values: income, color: C.blue, width: 1.8 }],
    marks, labels, shade,
    hover: i => (costs[i] == null ? '' : `<div class="tt-title">${yrs[i].year}</div><div>Costs ${msek(costs[i])}</div><div>Income from companies ${msek(income[i])}</div>${sales[i] ? `<div>Sales of stakes ${msek(sales[i])}</div>` : ''}`),
  });
}
registerCsv('moneyinout', () => {
  const { S, ex } = state;
  return [['Year', 'Costs (SEK)', 'Income from companies', 'Sales of stakes', 'Capital in', 'Paid to owners'],
    ...byYear(S, ex.R.months).map(g => [g.year, sum(g.months, 'costs'), sum(g.months, 'grossProfit'), sum(g.months, 'exits') + sum(g.months, 'stakeSale'), sum(g.months, 'capital'), sum(g.months, 'dist')])];
});

// ---------- what investors hold
export function invHoldChart({ id, w, h = 210 }) {
  const { S, ex } = state, I = ex.I, H = ex.R.H, gone = ex.R.summary.woundUpAt;
  const cashBack = I.months.map(r => r.cashBack), paper = I.months.map(r => r.paper), paidIn = I.months.map(r => r.paidIn);
  const labels = [];
  if (gone && ex.R.summary.stakeSales.length) labels.push({ x: Math.min(H - 10, gone + 2), y: cashBack[gone - 1], dy: -8, text: `Stakes sold at ${F.windUpOf(S).recover}% of value, ${cal(S, gone)}`, anchor: 'start' });
  return timeChart({
    id, w, h, n: H, S, yUnit: 'MSEK', cursor: state.month, label: 'What investors hold',
    layers: [{ type: 'area', values: cashBack, color: C.gold }, { type: 'area', values: paper, base: cashBack, color: C.goldSoft }, { type: 'step', values: paidIn, color: C.mid, dash: '3 3', width: 1.2 }],
    labels,
    hover: m => { const r = I.months[m - 1]; return `<div class="tt-title">${cal(S, m)}</div><div>Cash received ${msek(r.cashBack)}</div><div>Paper value ${msek(r.paper)}</div><div class="tt-muted">Money put in ${msek(r.paidIn)}, multiple ${mult(r.tvpi)}</div>`; },
  });
}
export const invHoldLegend = () => legend([{ label: 'Cash received', color: C.gold }, { label: 'Paper value', color: '#e4c98a' }, { label: 'Money put in', color: C.mid, kind: 'dash' }]);
registerCsv('invhold', () => {
  const { S, ex } = state;
  return [['Month', 'Date', 'Money put in (SEK)', 'Cash received', 'Paper value', 'Total multiple', 'Cash multiple'],
    ...ex.I.months.map(r => [r.m, cal(S, r.m), r.paidIn, r.cashBack, r.paper, r.tvpi, r.dpi])];
});

// ---------- the "This month" card: figures for the month picked on the timeline
export function monthCard(items, opt = {}) {
  return card(exHead('This month', `End of ${cal(state.S, state.month)}, month ${state.month}, example future.`, { tip: TIPS.month, menu: false }) +
    `<div class="stats${opt.cols ? ' c' + opt.cols : ''}" style="grid-template-columns:repeat(${items.length},1fr)">${items.map(([l, v, sub, tone]) => `<div class="stat-tile ${tone || ''}"><span class="t-caption muted">${l}</span><span class="val num" style="font-size:20px;line-height:28px">${v}</span>${sub ? `<span class="t-caption subtle">${sub}</span>` : ''}</div>`).join('')}</div>`);
}
export const monthRow = () => state.ex.R.months[state.month - 1];

// a lever's "changed" line: shown when the plan differs from the baseline at these paths
export function changedLine(paths, text, opt = {}) {
  const { S, baseS } = state;
  const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  const diff = paths.some(p => JSON.stringify(get(S, p)) !== JSON.stringify(get(baseS, p)));
  if (!diff) return '';
  return `<p class="changed"><span>Changed. ${text}</span><button class="link" data-action="${opt.action || 'reset-path'}" data-path="${paths[0]}" ${opt.extra || ''}>Reset to the ${esc(baseName())}</button></p>`;
}
export const isChanged = paths => {
  const { S, baseS } = state;
  const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  return paths.some(p => JSON.stringify(get(S, p)) !== JSON.stringify(get(baseS, p)));
};
export const baseName = () => (state.baselineKey === 'saved' ? 'saved plan' : state.baselineKey === 'custom' ? 'Custom plan' : 'investor presentation plan');

export function emptyState(title, text, action) {
  return `<div class="empty"><span class="t-small-strong" style="color:var(--foreground)">${title}</span><span class="t-small">${text}</span>${action || ''}</div>`;
}
export function loading(text = 'Running the futures') {
  return `<div class="empty"><span class="t-small">${text}…</span></div>`;
}
