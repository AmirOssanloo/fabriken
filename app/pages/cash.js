// Cash & runway: when is cash lowest, and what is the money spent on?
import { state, F, set, passMarks, lowestMonth } from '../store.js';
import { timeChart, COLORS as C } from '../charts.js';
import { msek, sek, cal, esc, niceTicks, group, spare, LOW_CASH } from '../format.js';
import { card, cardHead, field, tag, legend, icon, registerCsv, injectCss, selectBox, exHead } from '../ui.js';
import { TIPS } from '../tips.js';
import { updating, loading, isChanged, typical } from './common.js';

injectCss('cash', `
.cash-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.cash-tiles .stat-tile { gap: 2px; padding: 14px 16px 16px; }
.cash-tiles .v { display: flex; align-items: baseline; gap: 6px; }
.cash-tiles .v b { font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -0.2px; }
.ev-list { display: flex; flex-wrap: wrap; gap: 10px 22px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 13px; line-height: 18px; }
.ev-list .ev { display: inline-flex; align-items: center; gap: 8px; }
.ev-list .n { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; background: var(--brand); color: #fff; font-size: 10px; font-weight: 600; }
.ev-list .d { font-weight: 500; }
.ev-list .t { color: var(--muted-foreground); }
.legend .vdash { width: 0; height: 12px; border-left: 1.5px dashed var(--muted-foreground); }
.wf { display: flex; flex-direction: column; gap: 8px; }
.wf .r { display: grid; grid-template-columns: 150px 1fr 96px; gap: 12px; align-items: center; font-size: 13px; line-height: 18px; }
.wf .r.h { font-weight: 500; margin-top: 6px; }
.wf .r.h:first-child { margin-top: 0; }
.wf .r .bar { height: 14px; position: relative; }
.wf .r .bar span { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px; min-width: 2px; }
.wf .r .val { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
.wf .end { display: flex; justify-content: space-between; padding-top: 14px; border-top: 1px solid var(--border); font-weight: 500; margin-top: 8px; }
.cover-box { background: var(--muted); border-radius: var(--radius-lg); padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
.cover-box b { font-size: 14px; line-height: 20px; font-weight: 500; }
.cover-res { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; }
.cover-res .big { display: flex; align-items: baseline; gap: 8px; }
.cover-res .big b { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -0.4px; }
.in-rows { display: flex; flex-direction: column; }
.in-rows .hd, .in-rows .rw { display: grid; gap: 12px; align-items: center; }
.in-rows .hd { font-size: 12px; line-height: 16px; color: var(--subtle-foreground); padding-bottom: 6px; border-bottom: 1px solid var(--border); }
.in-rows .rw { padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.in-rows .r { text-align: right; }
.in-rows .field { width: 100%; }
.in-rows .field.text input { width: 100%; }
.in-add { padding-top: 8px; }
.fix-rows .hd, .fix-rows .rw { grid-template-columns: 1fr 150px 28px; max-width: 448px; }
.cap-rows .hd, .cap-rows .rw { grid-template-columns: 1fr 100px 80px 120px 28px; max-width: 560px; }
.select.month-sel { min-width: 0; width: 84px; height: 32px; }
.inputs-card .lever:first-of-type { border-top: 0; padding-top: 4px; }
.mbm-wrap { max-height: 480px; overflow: auto; border: 1px solid var(--border); border-radius: var(--radius-lg); }
.mbm-wrap .table th { position: sticky; top: 0; background: var(--card); z-index: 1; white-space: nowrap; }
.mbm-wrap .table td { padding: 6px 12px; white-space: nowrap; }
.mbm-wrap .table tr.cur td { background: #fff4ec; }
`);

// text inputs (labels, roles): committed on change; one listener for every page that uses data-text
if (!window.__textInputs) {
  window.__textInputs = true;
  document.addEventListener('change', e => {
    const t = e.target.closest && e.target.closest('input[data-text]');
    if (t) set(t.dataset.text, t.value.trim() || t.defaultValue);
  });
}
const textField = (path, value, label, w = '') => `<span class="field text ${w}"><input type="text" data-text="${path}" aria-label="${esc(label)}" value="${esc(value)}"></span>`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const curMonth = () => Math.min(state.month, state.ex.R.H);
const m1 = v => (v / 1e6).toFixed(1);

// chart scale shared with timeChart, so markers can be drawn on top
function scaleOf(w, h, n, vals, refs = []) {
  let lo = 0, hi = 0;
  for (const v of vals.concat(refs)) if (v != null && isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi === lo) hi = lo + 1;
  const ticks = niceTicks(lo, hi, 4), Y = { lo: ticks[0], hi: ticks[ticks.length - 1], ticks };
  const L = 36, R = 8, T = 34, B = 22, pw = w - L - R, ph = h - T - B;
  return { Y, x: m => L + (n <= 1 ? 0 : (m - 1) / (n - 1) * pw), y: v => T + ph - (v - Y.lo) / (Y.hi - Y.lo) * ph, T, ph, L, R };
}
const inject = (html, extra) => html.replace('<line class="hover-line"', extra + '<line class="hover-line"');

// ---------- this month
function monthTiles() {
  const { S, ex } = state, R = ex.R, m = curMonth(), r = R.months[m - 1], gone = R.summary.woundUpAt;
  const raised = S.capital.filter(c => +c.month <= m).reduce((a, c) => a + (+c.amount || 0), 0) + (r.raisedSoFar || 0);
  const next = S.capital.filter(c => +c.month > m).sort((a, b) => a.month - b.month)[0];
  let runway, runSub;
  if (gone && m >= gone) { runway = 'None'; runSub = `Closed in ${cal(S, gone)}`; }
  else if (r.net >= 0) { runway = 'No limit'; runSub = 'Income covers costs this month'; }
  else { const n = Math.floor(r.cash / -r.net); runway = `${n} months`; runSub = next ? `At this loss, before ${esc(next.label || 'the next raise')}` : 'At this loss'; }
  // the one figure here that is for the whole forecast: how low cash would go on the money raised alone
  const typ = state.fut ? `${spare(state.fut.minCash[1])} in the typical future` : '';
  let gap = spare(R.summary.minCash), gapSub = `In this example, whole forecast. ${typ}`, gapTone = '';
  if (gone) { const need = throughNeed(); gap = need > 0 ? `${msek(need)} short` : gap; gapSub = `Out of money in ${cal(S, gone)}`; gapTone = 'danger'; }
  else if (R.summary.capitalNeed > 0) { gap = `${msek(R.summary.capitalNeed)} short`; gapSub = `In this example, whole forecast. ${typ}`; gapTone = 'warning'; }
  const tile = (l, v, unit, sub, tone = '') => `<div class="stat-tile ${tone}"><span class="t-caption muted">${l}</span><span class="v"><b class="num">${v}</b>${unit ? `<span class="t-caption muted">${unit}</span>` : ''}</span>${sub ? `<span class="t-caption subtle">${sub}</span>` : ''}</div>`;
  return card(exHead(`In ${cal(S, m)}, month ${m}`, 'The first five follow the month picked on the timeline at the bottom of the page. The last is for the whole forecast.', { tip: TIPS.month, menu: false }) +
    `<div class="cash-tiles">
      ${tile('Cash', msek(r.cash), '', `${Math.round(raised / 1e6)} MSEK raised so far`, r.cash < passMarks(S).cash ? 'warning' : '')}
      ${tile('Result', msek(r.net), 'this month', '', r.net < 0 ? '' : '')}
      ${tile('Runway', runway, '', runSub)}
      ${tile('Income from companies', money(r.grossProfit), 'this month', '')}
      ${tile('Costs', money(r.costs), 'this month', '')}
      ${tile(LOW_CASH, gap, '', gapSub, gapTone)}
    </div>`);
}
const money = v => (Math.abs(v) >= 1e6 ? msek(v, 2) : sek(v));
// money the plan would need on top to never run out: one extra run with the shortfall carried
let needCache = { key: '', v: 0 };
function throughNeed() {
  const key = JSON.stringify([state.ex.k, state.S.capital, state.S.rev, state.ex.R.summary.endCash]);
  if (needCache.key !== key) { try { needCache = { key, v: F.run(state.ex.S, { through: true }).summary.capitalNeed }; } catch (e) { needCache = { key, v: 0 }; } }
  return needCache.v;
}

// ---------- Factory cash with numbered events
function events() {
  const { S, ex } = state, R = ex.R, sm = R.summary, H = R.H, gone = sm.woundUpAt, out = [];
  const ok = m => m >= 1 && m <= H && !(gone && m > gone);
  S.capital.forEach(c => { const m = Math.round(+c.month); if (ok(m) && +c.amount > 0) out.push({ m, text: `${esc(c.label || 'Raise')}, ${Math.round(+c.amount / 1e6)} MSEK` }); });
  sm.raises.forEach(x => ok(x.m) && out.push({ m: x.m, text: `Later raise, ${Math.round(x.amount / 1e6)} MSEK` }));
  const low = lowestMonth(R);
  if (low && !gone) out.push({ m: low.m, text: `Lowest cash in the bank, ${money(low.cash)}` });
  if (sm.breakEven && ok(sm.breakEven)) out.push({ m: sm.breakEven, text: 'Income covers the costs from here on' });
  (sm.stakeSales || []).forEach(x => ok(x.m) && out.push({ m: x.m, text: `Stakes sold to cover a shortfall, ${msek(x.amount)}` }));
  // every month a company is sold or the owners are paid; when there are too many to number, the largest are kept
  const extra = [];
  R.months.forEach((r, i) => {
    if (!ok(i + 1)) return;
    if (r.exits > 0) extra.push({ m: i + 1, v: r.exits, text: `Company sold, ${msek(r.exits)}` });
    if (r.dist > 0) extra.push({ m: i + 1, v: r.dist, text: `Paid to owners, ${money(r.dist)}` });
  });
  const room = Math.max(0, EVENT_MAX - out.length - (gone ? 1 : 0));
  const left = extra.length - room;
  extra.sort((a, b) => b.v - a.v).slice(0, room).forEach(e => out.push(e));
  if (gone) out.push({ m: gone, text: 'Out of money, the Factory is closed', bad: true });
  out.sort((a, b) => a.m - b.m);
  out.left = Math.max(0, left);
  return out;
}
const EVENT_MAX = 16;
function cashFullCard(W) {
  const { S, ex, futFull } = state, R = ex.R, H = R.H, P = passMarks(S), gone = R.summary.woundUpAt;
  const w = W.full, h = 260;
  const cash = R.months.map((m, i) => (gone && i + 1 > gone ? null : m.cash));
  const band = futFull && futFull.cashByMonth;
  const vals = cash.concat(band ? band.map(b => b[0]).concat(band.map(b => b[2])) : []);
  const sc = scaleOf(w, h, H, vals, [P.cash]);
  const layers = [];
  if (band) layers.push({ type: 'band', lo: band.map(r => r[0]), hi: band.map(r => r[2]), color: C.band });
  layers.push({ type: 'line', values: cash, color: C.ink, width: 1.6 });
  const evs = events();
  const dots = evs.map((e, i) => { const x = sc.x(e.m).toFixed(1), y = sc.y(R.months[e.m - 1].cash).toFixed(1), col = e.bad ? '#dc2626' : C.cursor;
    return `<circle cx="${x}" cy="${y}" r="7" fill="${col}" stroke="#fff" stroke-width="1.5"/><text x="${x}" y="${(+y + 3.5).toFixed(1)}" text-anchor="middle" style="fill:#fff;font-size:10px;font-weight:600">${i + 1}</text>`; }).join('');
  const chart = timeChart({
    id: 'cashfull', w, h, n: H, S, yUnit: 'MSEK', cursor: curMonth(), layers, yDomain: sc.Y,
    refs: [{ y: P.cash, label: `Pass mark ${Math.round(P.cash / 1e6)} MSEK`, right: true }],
    shade: gone ? { from: gone, label: 'Closed' } : null, label: 'Factory cash by month',
    hover: m => {
      const r = R.months[m - 1];
      if (gone && m > gone) return `<div class="tt-title">${cal(S, m)}</div><div>The Factory was closed in ${cal(S, gone)}</div>`;
      const ev = evs.filter(e => e.m === m).map(e => `<div>${e.text}</div>`).join('');
      return `<div class="tt-title">${cal(S, m)}, month ${m}</div><div>Cash ${msek(r.cash)}</div>${ev}${band ? `<div class="tt-muted">8 in 10 futures between ${msek(band[m - 1][0])} and ${msek(band[m - 1][2])}</div>` : ''}<div class="tt-muted">Click to move the timeline here</div>`;
    },
  });
  const alert = gone ? `<div class="alert danger" style="padding:8px 12px">${icon('triangle-alert')}<div class="body"><span class="t t-small-strong">Out of money in ${cal(S, gone)}. ${R.summary.stakeSales.length ? 'Stakes sold at ' + F.windUpOf(S).recover + '% of their value.' : 'The Factory is wound up.'}</span></div></div>` : '';
  const list = evs.length ? `<div class="ev-list">${evs.map((e, i) => `<span class="ev"><span class="n" ${e.bad ? 'style="background:#dc2626"' : ''}>${i + 1}</span><span class="d">${cal(S, e.m)}</span><span class="t">${e.text}</span></span>`).join('')}</div>` : '';
  const marked = evs.left ? `with the ${evs.length} largest events marked. ${evs.left} smaller sales and payouts are in the month table below` : 'with every raise, sale and payout marked';
  return card(exHead('Factory cash', `Cash at the end of each month in the example future, ${marked}. The band is the range across eight futures in ten.`, { tip: TIPS.cashFull }) +
    alert + inject(chart, dots) + list +
    legend([{ label: 'Example future', color: C.ink, kind: 'ln' }, { label: 'Eight futures in ten', color: C.band }, { label: 'Pass mark', color: C.mid, kind: 'dash' }, { label: 'Month on the timeline', color: C.mid, kind: 'vdash' }]),
  { csv: 'cash' });
}

// ---------- monthly costs by type against income
const COST_TYPES = [
  { key: 'team', label: 'Team', color: C.blue, of: r => r.partners + r.staff },
  { key: 'co', label: 'Company costs', color: C.teal, of: r => r.coPeople + r.coOther + r.coAcq + r.windDown },
  { key: 'fixed', label: 'Fixed costs', color: '#e8559a', of: r => r.fixed },
  { key: 'share', label: 'Founders’ share of profit', color: C.gold, of: r => r.founderShare },
  { key: 'funding', label: 'Money to outside companies', color: '#ef7d3c', of: r => r.funding },
];
function costsCard(W) {
  const { S, ex } = state, R = ex.R, H = R.H, gone = R.summary.woundUpAt;
  const w = W.full, h = 250;
  const cut = (v, i) => (gone && i + 1 > gone ? null : v);
  const types = COST_TYPES.filter(t => R.months.some(r => t.of(r) > 0));
  let base = R.months.map(() => 0);
  const layers = types.map(t => { const vals = R.months.map((r, i) => cut(t.of(r), i)); const l = { type: 'area', values: vals.map(v => v || 0), base: base.slice(), color: t.color }; base = base.map((b, i) => b + (vals[i] || 0)); return l; });
  const income = R.months.map((r, i) => cut(r.grossProfit, i));
  layers.push({ type: 'line', values: income, color: C.ink, width: 1.6 });
  const sc = scaleOf(w, h, H, base.concat(income));
  const be = R.summary.breakEven;
  let extra = '';
  const labels = [];
  if (be) {
    const x = sc.x(be).toFixed(1);
    extra = `<line x1="${x}" x2="${x}" y1="${sc.T}" y2="${sc.T + sc.ph}" stroke="${C.ink}" stroke-dasharray="2 2"/>`;
    labels.push({ x: be, y: sc.Y.hi, dy: 14, text: `Income covers costs from ${cal(S, be)}`, anchor: be > H * 0.6 ? 'end' : 'start' });
  }
  const chart = timeChart({
    id: 'costsincome', w, h, n: H, S, yUnit: 'MSEK a month', cursor: curMonth(), layers, labels, yDomain: sc.Y,
    shade: gone ? { from: gone, label: 'Closed' } : null, label: 'Monthly costs by type and income from companies',
    hover: m => {
      const r = R.months[m - 1];
      if (gone && m > gone) return `<div class="tt-title">${cal(S, m)}</div><div>The Factory was closed in ${cal(S, gone)}</div>`;
      return `<div class="tt-title">${cal(S, m)}, month ${m}</div>${types.map(t => `<div>${t.label} ${money(t.of(r))}</div>`).join('')}<div class="tt-muted">Costs ${money(r.costs)}</div><div>Income from companies ${money(r.grossProfit)}</div>`;
    },
  });
  // labels sit inside the plot; nudge the break-even label off the dashed line
  const html = inject(chart, extra).replace(/(<text class="dark" x=")([\d.]+)(" y="[\d.]+" text-anchor="(start|end)">Income covers)/, (s, a, x, b, anc) => a + (+x + (anc === 'start' ? 6 : -6)) + b);
  return card(exHead('Monthly costs and income', 'What the Factory spends each month, by type, against its income from companies, in the example future.', { tip: TIPS.costsIncome }) +
    html + legend(types.map(t => ({ label: t.label, color: t.color })).concat([{ label: 'Income from companies', color: C.ink, kind: 'ln' }])), { csv: 'costsincome' });
}
registerCsv('costsincome', () => {
  const { S, ex } = state;
  return [['Month', 'Date', ...COST_TYPES.map(t => t.label + ' (SEK)'), 'Costs in total', 'Income from companies'],
    ...ex.R.months.map((r, i) => [i + 1, cal(S, i + 1), ...COST_TYPES.map(t => t.of(r)), r.costs, r.grossProfit])];
});

// ---------- where the money went, over the whole plan
function flows() {
  const t = state.ex.R.summary.totals;
  const ins = [['Money raised', t.capital + t.raised], ['Income from companies', t.grossProfit], ['Stakes sold', t.exits + t.stakeSale + t.liquidation]];
  const outs = [['Company costs', t.coPeople + t.coOther + t.coAcq + t.windDown], ['Founders’ share of profit', t.founderShare], ['Team', t.partners + t.staff],
    ['Paid to owners', t.dist], ['Fixed costs', t.fixed], ['Money to outside companies', t.funding]].sort((a, b) => b[1] - a[1]);
  return { ins, outs };
}
function waterfallCard() {
  const { S, ex } = state, R = ex.R, gone = R.summary.woundUpAt, { ins, outs } = flows();
  const sIn = ins.reduce((a, r) => a + r[1], 0), sOut = outs.reduce((a, r) => a + r[1], 0), max = Math.max(1, ...ins.map(r => r[1]), ...outs.map(r => r[1]));
  const row = ([l, v], col) => `<div class="r" data-tip="${esc(l)}: ${esc(msek(v))}"><span>${l}</span><span class="bar"><span style="width:${(v / max * 100).toFixed(2)}%;background:${col}"></span></span><span class="val">${m1(v)}</span></div>`;
  return card(exHead('Where the money went', `Everything that came in and went out over ${S.years} years, in the example future.`, { tip: TIPS.waterfall }) +
    `<div class="wf"><div class="r h"><span>Money in</span><span></span><span class="val">${msek(sIn)}</span></div>${ins.filter(r => r[1] > 0).map(r => row(r, C.blue)).join('')}
      <div class="r h"><span>Money out</span><span></span><span class="val">${msek(sOut)}</span></div>${outs.filter(r => r[1] > 0).map(r => row(r, C.red)).join('')}
      <div class="end"><span>Left at the end</span><span class="num">${msek(R.summary.endCash)}</span></div></div>
    <p class="t-caption subtle" style="margin-top:auto">${gone ? `Money in minus money out is the cash left when the Factory is closed in ${cal(S, gone)}.` : `Money in minus money out is the cash left in ${cal(S, R.H)}.`}</p>`,
  { csv: 'waterfall' });
}
registerCsv('waterfall', () => {
  const { ins, outs } = flows();
  return [['Flow', 'Direction', 'SEK over the plan'], ...ins.map(r => [r[0], 'in', r[1]]), ...outs.map(r => [r[0], 'out', r[1]]), ['Left at the end', '', state.ex.R.summary.endCash]];
});

// ---------- what it takes to cover costs
function coverCard() {
  const { S, ex } = state, n = F.needs(S), mrr = state.view.calcMrr != null ? state.view.calcMrr : 300000, r = n.forMrr(mrr), m = curMonth(), running = ex.R.months[m - 1].nActive;
  const res = r.count === Infinity
    ? `<div class="cover-res"><div class="big"><b>No number of companies</b></div><p class="t-small muted">At ${sek(mrr)} a month a company does not cover its own costs, so it brings the Factory nothing. It needs more than ${sek(n.coBreakEvenMrr)}.</p></div>`
    : `<div class="cover-res"><div class="big"><b class="num">${r.count} ${r.count === 1 ? 'company' : 'companies'}</b><span class="t-small muted">${r.count === 1 ? 'has' : 'have'} to run at once</span></div>
      <p class="t-small muted">Each gives the Factory ${sek(r.each)} a month, its ${S.factoryShare}% of the profit. In the example future ${running} run in ${cal(S, m)}.</p></div>`;
  return card(cardHead('What it takes to cover costs', 'How many companies have to run at once for their profit to pay for the Factory.', { tip: TIPS.cover }) +
    `<div class="cover-box"><span class="t-caption muted">The Factory costs</span><b class="num">${sek(n.base)} a month</b><span class="t-caption subtle">Team ${group(n.team)} and fixed costs ${group(n.fixed)}</span></div>
    <div class="cover-box"><span class="t-caption muted">A company costs</span><b class="num">${sek(n.perCo)} a month</b><span class="t-caption subtle">It covers itself at ${sek(n.coBreakEvenMrr)} in revenue</span></div>
    <div class="sentence"><span>If a company makes</span>${field('calcMrr', { view: 'calcMrr', value: mrr, min: 0, max: 100e6, int: true, w: 'w104', label: 'Revenue of one company, SEK a month' })}<span>SEK a month in revenue</span></div>
    ${res}`, { csv: 'cover' });
}
registerCsv('cover', () => {
  const S = state.S, n = F.needs(S), mrr = state.view.calcMrr != null ? state.view.calcMrr : 300000, r = n.forMrr(mrr);
  return [['Measure', 'Value'], ['Factory cost a month (SEK)', n.base], ['Team', n.team], ['Fixed costs', n.fixed], ['Cost of one company a month', n.perCo],
    ['Revenue where a company covers itself', n.coBreakEvenMrr], ['Revenue of one company (entered)', mrr], ['What one company gives the Factory a month', r.each], ['Companies needed at once', isFinite(r.count) ? r.count : '']];
});

// ---------- inputs on this page
function lever(name, desc, controls, changed) {
  return `<div class="lever"><div class="about"><div class="name">${changed ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>${name}</span>${tag('lever')}</div><p>${desc}</p></div><div class="controls">${controls}</div></div>`;
}
function inputsCard() {
  const S = state.S, H = S.years * 12;
  const caps = S.capital, capTotal = caps.reduce((a, c) => a + (+c.amount || 0), 0);
  const capRows = caps.map((c, i) => `<div class="rw">${textField(`capital.${i}.label`, c.label || '', `Raise ${i + 1} name`)}
    ${field(`capital.${i}.month`, { min: 1, max: H, int: true, w: 'w72', label: `Raise ${i + 1} month` })}<span class="t-caption subtle">${cal(S, +c.month)}</span>
    ${field(`capital.${i}.amount`, { scale: 1e6, min: 0, max: 10000, w: 'w104', unit: 'MSEK', label: `Raise ${i + 1} amount, MSEK` })}
    ${caps.length > 1 ? `<button class="icon-btn sm" data-action="remove-row" data-list="capital" data-i="${i}" aria-label="Remove ${esc(c.label || 'raise')}" data-tip="Remove this raise">${icon('x', 's14')}</button>` : '<span></span>'}</div>`).join('');
  const nextCap = { label: 'Raise ' + (caps.length + 1), month: Math.min(H, (+(caps[caps.length - 1] || {}).month || 1) + 12), amount: 20e6 };
  const capital = lever('Money raised', 'Each raise is a name, the month it comes in and the amount. The Overview edits the same raises.',
    `<div class="in-rows cap-rows"><div class="hd"><span>Raise</span><span class="r">Month</span><span></span><span class="r">Amount</span><span></span></div>${capRows}</div>
    <div class="in-add"><button class="btn ghost sm" data-action="add-row" data-list="capital" data-row='${esc(JSON.stringify(nextCap))}'>${icon('plus', 's14')}Add a raise</button></div>
    <p class="note">${Math.round(capTotal / 1e6)} MSEK in total. Investors own ${(F.ownOf(S) * 100).toFixed(1)}% of the Factory.</p>`, isChanged(['capital']));

  const fx = S.fixed, fxTotal = fx.reduce((a, f) => a + (+f.amount || 0), 0);
  const fxRows = fx.map((f, i) => `<div class="rw">${textField(`fixed.${i}.label`, f.label || '', `Fixed cost ${i + 1} name`)}
    ${field(`fixed.${i}.amount`, { min: 0, max: 100e6, int: true, w: 'w104', label: `${f.label || 'Fixed cost'}, SEK a month` })}
    <button class="icon-btn sm" data-action="remove-row" data-list="fixed" data-i="${i}" aria-label="Remove ${esc(f.label || 'cost')}" data-tip="Remove this cost">${icon('x', 's14')}</button></div>`).join('');
  const fixed = lever('Fixed costs', 'What the Factory pays each month whatever happens, apart from the team. The cost of each person over the seats, set on Team & seats, is added on top.',
    `<div class="in-rows fix-rows"><div class="hd"><span>Cost</span><span class="r">SEK a month</span><span></span></div>${fxRows}</div>
    <div class="in-add"><button class="btn ghost sm" data-action="add-row" data-list="fixed" data-row='${esc(JSON.stringify({ label: 'New cost', amount: 10000 }))}'>${icon('plus', 's14')}Add a fixed cost</button></div>
    <p class="note">${sek(fxTotal)} a month in total.</p>`, isChanged(['fixed']));

  const inv = F.investorsOf(S), own = F.ownOf(S), per100 = Math.min(+inv.distPct || 0, +S.factoryShare || 0) * own;
  const share = lever('Profit share', 'How a company’s profit is split. The Factory keeps its part to cover costs and passes the rest on to its owners.',
    `<div class="sentence"><span>The Factory gets</span>${field('factoryShare', { min: 0, max: 100, w: 'w72', unit: '%', label: 'Factory share of company profit, %' })}<span>of a company’s profit and passes</span>${field('investors.distPct', { min: 0, max: 100, w: 'w104', unit: 'points', label: 'Points passed on to the owners' })}<span>on to its owners</span></div>
    <p class="note">Investors own ${(own * 100).toFixed(1)}% of the Factory, so they get ${per100.toFixed(1)} of every 100 kronor of company profit.</p>
    ${+inv.distPct > +S.factoryShare ? '<p class="note warn">The owners can only get what the Factory keeps, so only ' + S.factoryShare + ' points are passed on.</p>' : ''}`, isChanged(['factoryShare', 'investors.distPct']));

  const RS = Object.assign({ pauseBelow: 0, sell: false, sellFor: 6 }, S.response), sm = state.ex.R.summary;
  const shortRule = lever('When cash runs short', 'What the Factory does before it runs out. First it stops starting new companies. If that is not enough it sells part of what it owns in its companies, at a low price. Only then is it closed.',
    `<div class="sentence"><span>Stop starting new companies when cash covers fewer than</span>${field('response.pauseBelow', { value: RS.pauseBelow, min: 0, max: 60, int: true, w: 'w88', unit: 'months', label: 'New companies pause when cash covers fewer months of losses than' })}<span>of recent losses</span></div>
    <div class="sentence"><label class="check"><input type="checkbox" data-path="response.sell" ${RS.sell ? 'checked' : ''}>Then sell stakes to cover the gap and</label>${field('response.sellFor', { value: RS.sellFor, min: 0, max: 60, int: true, w: 'w88', unit: 'months', label: 'Months of losses a forced stake sale covers' })}<span>more of losses</span></div>
    <p class="note">${state.fut ? `New companies are paused at some point in ${Math.round(state.fut.pPaused * 100)}% of futures. The companies that never start because of this rule number ${typical(state.fut.skipped)}. ` : ''}In the example future ${sm.skipped ? `${sm.skipped} companies never start because of this rule` : 'no company is held back by this rule'}${sm.stakeSales && sm.stakeSales.length ? ` and stakes are sold ${sm.stakeSales.length === 1 ? "once" : sm.stakeSales.length === 2 ? "twice" : sm.stakeSales.length + " times"} to keep going` : ''}. At 0 months new companies never pause. The price of a forced sale is set on the <a class="link plain" href="#/investors?at=windUp.recover">Investors</a> page.</p>`,
    isChanged(['response']));

  const time = lever('Time', 'When the Factory starts and how far ahead the model looks.',
    `<div class="sentence"><span>Start in</span>${selectBox('startMonth', MONTHS.map((l, i) => [i + 1, l]), S.startMonth, 'month-sel')}${yearField(S)}<span>and look</span>${field('years', { min: 1, max: 30, int: true, w: 'w88', unit: 'years', label: 'Years ahead' })}<span>ahead</span></div>
    <p class="note">Ends in ${cal(S, H)}, ${H} months.</p>`, isChanged(['startYear', 'startMonth', 'years']));

  return card(cardHead('Inputs on this page', 'The assumptions behind the numbers above. Change one and everything updates.', { menu: false }) + `<div>${capital}${fixed}${share}${shortRule}${time}</div>`, { cls: 'inputs-card' });
}

// the start year without a thousands space
function yearField(S) {
  const inv = state.invalid.startYear;
  return `<span class="field w72${inv ? ' invalid' : ''}" ${inv ? `data-tip="${esc(inv.message)}"` : ''}><input type="text" inputmode="numeric" aria-label="Start year" data-path="startYear" data-scale="1" data-min="2000" data-max="2100" data-int="1" value="${esc(inv ? inv.value : S.startYear)}"></span>`;
}

// ---------- month by month table
const MBM = [
  ['Cash', r => r.cash], ['Result', r => r.net], ['Income from companies', r => r.grossProfit], ['Costs', r => r.costs],
  ['Team', r => r.partners + r.staff], ['Company costs', r => r.coPeople + r.coOther + r.coAcq + r.windDown], ['Fixed costs', r => r.fixed],
  ['Founders’ share of profit', r => r.founderShare], ['Money to outside companies', r => r.funding], ['Capital in', r => r.capital + r.raised], ['Stakes sold', r => r.exits + r.stakeSale + r.liquidation], ['Paid to owners', r => r.dist],
];
function monthByMonth() {
  const { S, ex, view } = state, H = ex.R.H, open = !!view.cashTable, m = curMonth();
  const head = exHead('Month by month', `Every cost and income line for all ${H} months, in a table.`, { menu: open, extra: `<button class="btn outline sm" data-action="cash-table">${open ? 'Hide table' : 'Show table'}</button>` });
  if (!open) return card(head, { csv: 'cashmonths' });
  const rows = ex.R.months.map((r, i) => `<tr class="${i + 1 === m ? 'cur' : ''}"><td>${i + 1}</td><td>${cal(S, i + 1)}</td>${MBM.map(([, f]) => `<td class="r">${sek(f(r), false)}</td>`).join('')}</tr>`).join('');
  return card(head + `<div class="mbm-wrap"><table class="table"><thead><tr><th>Month</th><th>Date</th>${MBM.map(([l]) => `<th class="r">${l}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="t-caption subtle">SEK, example future. The month on the timeline is highlighted.</p>`, { csv: 'cashmonths' });
}
registerCsv('cashmonths', () => {
  const { S, ex } = state;
  return [['Month', 'Date', ...MBM.map(([l]) => l + ' (SEK)')], ...ex.R.months.map((r, i) => [i + 1, cal(S, i + 1), ...MBM.map(([, f]) => f(r))])];
});

export default {
  key: 'cash', title: 'Cash & runway', icon: 'cash', desc: 'When is cash lowest, and what is the money spent on?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      monthTiles(),
      cashFullCard(W),
      costsCard(W),
      `<div class="row2">${waterfallCard()}${coverCard()}</div>`,
      inputsCard(),
      monthByMonth(),
    ].join('');
  },
  actions: {
    'cash-table': (el, e, { view, setView }) => setView('cashTable', !view.cashTable),
    'select:startMonth': s => set('startMonth', +s.value),
  },
};
