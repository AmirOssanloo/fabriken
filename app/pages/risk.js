// Risk & sensitivity: how the plan fails, and which assumptions decide it.
import { state, F, wantSens, stressCases, passMarks, wantGrid } from '../store.js';
import { tornado, timeChart, COLORS as C } from '../charts.js';
import { msek, cal, calYear, mult, pct, esc, axisM, spare } from '../format.js';
import { card, cardHead, selectBox, legend, registerCsv, injectCss, allHead, exHead } from '../ui.js';
import { TIPS } from '../tips.js';
import { updating, loading, emptyState } from './common.js';
import { MEASURES, sensRows } from './overview.js';

injectCss('risk', `
.rk-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.rk-tile { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; }
.rk-tile .v { display: flex; gap: 6px; align-items: baseline; }
.rk-tile .v .val { font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -0.2px; }
.rk-tile.warn { background: var(--warning-subtle); border-color: #fde68a; }
.rk-tile.warn .val, .rk-tile.warn .lab { color: var(--warning); }
.rk-table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 18px; }
.rk-table th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--subtle-foreground); padding: 0 0 6px; border-bottom: 1px solid var(--border); white-space: nowrap; }
.rk-table td { padding: 9px 0; border-bottom: 1px solid var(--border); vertical-align: middle; }
.rk-table th + th, .rk-table td + td { padding-left: 16px; }
.rk-table .r { text-align: right; font-variant-numeric: tabular-nums; }
.rk-table td.bad { color: var(--destructive); }
.rk-table tr:last-child td { border-bottom: 0; }
.rk-note { font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.rk-gapbar { display: inline-block; height: 6px; border-radius: 1px; background: ${C.red}; vertical-align: middle; margin-right: 8px; }
.rk-progress { height: 4px; border-radius: 2px; background: var(--muted); overflow: hidden; width: 160px; }
.rk-progress span { display: block; height: 100%; background: var(--chart-1); }
.rk-soon { border-style: dashed; box-shadow: none; }
.rk-soon .box { background: var(--muted); border-radius: var(--radius-lg); padding: 28px 16px; text-align: center; display: flex; flex-direction: column; gap: 4px; }
.rk-measure { min-width: 240px; }
.rk-grid { width: 100%; border-collapse: separate; border-spacing: 4px; margin-top: 4px; font-size: 13px; }
.rk-grid th { font-weight: 500; text-align: left; color: var(--muted-foreground); white-space: nowrap; padding: 6px 8px 6px 0; }
.rk-grid thead th { text-align: center; padding: 0 0 4px; }
.rk-grid td { text-align: center; padding: 10px 4px; border-radius: var(--radius-md); font-weight: 600; font-variant-numeric: tabular-nums; }
.rk-grid td.ok { background: #dcfce7; color: var(--success); } .rk-grid td.bad { background: #fef3c7; color: var(--warning); }
.rk-grid td.wait { background: var(--muted); color: var(--subtle-foreground); } .rk-grid td.cur { outline: 2px solid var(--foreground); outline-offset: -2px; }
.rk-sweep { display: grid; grid-template-columns: 280px 1fr; gap: 16px; align-items: start; padding-top: 12px; border-top: 1px solid var(--border); }
`);

const yrs = () => state.S.years;
const calOr = (S, m, never) => (m && isFinite(m) ? cal(S, m) : never);

// ---------- across all futures
function headerCard() {
  const fut = state.fut, S = state.S;
  const title = 'Across all futures';
  if (!fut) return card(cardHead(title, '', { tip: TIPS.riskHeader }) + loading());
  const P = passMarks(S), wu = fut.woundUpAt || [], gap = fut.gap || [0, 0, 0], co = fut.cashOutAt || [], fp = fut.firstPauseAt || [], be = fut.breakEven || [];
  const lowBad = fut.minCash[0], lowMid = fut.minCash[1];
  const desc = `Out of money in ${pct(fut.pWoundUp)} of futures${fut.pWoundUp > 0 && wu[1] ? `, usually in ${calYear(S, wu[1])}` : ''}. ` +
    (lowBad < 0 ? `One future in ten needs ${msek(-lowBad)} more than the plan raises.` : 'Even a bad future needs no more money than the plan raises.');
  const tile = (label, value, unit, subs, warn, tip) => `<div class="rk-tile${warn ? ' warn' : ''}" ${tip ? `data-tip="${esc(tip)}"` : ''}><span class="t-caption muted lab">${label}</span>
    <span class="v"><span class="val num">${value}</span>${unit ? `<span class="t-caption muted">${unit}</span>` : ''}</span>${subs.filter(Boolean).map(s => `<span class="t-caption subtle">${s}</span>`).join('')}</div>`;
  const tiles = [
    tile('Runs out of money', pct(fut.pWoundUp), 'of futures',
      fut.pWoundUp > 0 && wu[1] ? [`Typically in ${cal(S, wu[1])}`, `8 in 10 of those between ${cal(S, wu[0])} and ${cal(S, wu[2])}`] : ['The Factory is closed in no future'],
      fut.pWoundUp > P.out, `Pass mark at most ${pct(P.out)} of futures.`),
    tile('Lowest cash in a bad future', spare(lowBad), '', ['Before stake sales. One future in ten is here or worse', `${spare(lowMid)} in the typical future`], false,
      'How low cash would go on the money raised alone, with no stakes sold and no new money. New companies are still paused when cash is short. The worst tenth of futures are at least this short.'),
    tile('Money raised stops covering costs', pct(fut.pCashOut), 'of futures', [fut.pCashOut > 0 && co[1] ? `Typically from ${cal(S, co[1])}` : 'Never in these futures'], false,
      'Futures in which the money raised runs short at some point, so new companies are paused or stakes are sold to keep going.'),
    tile('New companies paused', pct(fut.pPaused), 'of futures', [fut.pPaused > 0 && fp[1] ? `First pause typically in ${cal(S, fp[1])}` : 'Never paused'], false,
      'Futures in which no new companies start for a while because cash is short.'),
    tile('Stakes sold to keep going', pct(fut.pSold), 'of futures', ['Sold below their value to cover a shortfall'], false,
      `Futures in which stakes are sold to cover costs. When the Factory is closed they fetch ${F.windUpOf(S).recover}% of their value.`),
    tile('Factory covers its costs', calOr(S, be[1], 'Never'), 'typical future', [`Never in ${pct(fut.pNeverProfit)} of futures`], false, ''),
  ].join('');
  return card(allHead(title, desc, { tip: TIPS.riskHeader }) + `<div class="rk-tiles">${tiles}</div>`, { csv: 'risk-head', updating: updating() });
}
registerCsv('risk-head', () => {
  const f = state.fut, S = state.S;
  const d = m => (m ? cal(S, m) : '');
  return [['Figure', 'Value', 'Low tenth', 'Middle', 'High tenth'],
    ['Share of futures where the Factory is closed', f.pWoundUp, '', '', ''],
    ['Month the Factory is closed (of those futures)', '', d(f.woundUpAt[0]), d(f.woundUpAt[1]), d(f.woundUpAt[2])],
    ['More money needed (SEK)', '', f.gap[0], f.gap[1], f.gap[2]],
    ['Share of futures where money raised stops covering costs', f.pCashOut, '', '', ''],
    ['Share of futures with new companies paused', f.pPaused, '', '', ''],
    ['Share of futures with stakes sold', f.pSold, '', '', ''],
    ['Factory covers its costs', '', d(f.breakEven[0]), d(f.breakEven[1]), d(f.breakEven[2])],
    ['Share of futures never covering costs', f.pNeverProfit, '', '', '']];
});

// ---------- which assumptions matter most
const yFmtOf = measure => (measure === 'pWoundUp' || measure === 'pOne' ? v => Math.round(v * 100) + '%' : measure === 'minCash' ? axisM : v => (Math.round(v * 10) / 10) + '×');
function sweepPanel(measure, M, W) {
  const sw = state.sweep;
  if (!sw) return '';
  const pts = sw.values.map(v => sw.points[v]);
  const head = `<div class="stack" style="gap:4px"><span class="t-small-strong">New companies a year, tried at each number</span><span class="t-caption muted">From ${sw.values[0]} to ${sw.values[sw.values.length - 1]} a year, everything else as set.</span>`;
  if (pts.some(p => !p)) return `<div class="rk-sweep">${head}</div><span class="t-caption subtle" style="padding-top:2px">Testing ${pts.filter(Boolean).length} of ${sw.values.length}…</span></div>`;
  const getv = p => (measure === 'tvpi' || measure === 'dpi' ? p[measure][1] : p[measure]);
  const ys = pts.map(getv);
  const lo = Math.min(...ys), hi = Math.max(...ys), bestI = M.better === 'lower' ? ys.indexOf(lo) : ys.indexOf(hi);
  const cur = state.S.intake.later, ci = sw.values.reduce((b, v, i) => (Math.abs(v - cur) < Math.abs(sw.values[b] - cur) ? i : b), 0);
  const marks = [{ x: bestI, y: ys[bestI], color: C.blue, label: `${M.better === 'lower' ? 'Lowest' : 'Highest'} at ${sw.values[bestI]}` }];
  if (ci !== bestI) marks.push({ x: ci, y: ys[ci], label: `${cur} as set`, below: true });
  const chart = timeChart({ id: 'risk-sweep', w: W.full - 296, h: 150, cats: sw.values.map(String), layers: [{ type: 'line', values: ys, color: C.ink, width: 1.6 }],
    marks, yFmt: yFmtOf(measure), zero: measure !== 'minCash' ? true : undefined, label: 'New companies a year, tried at each number',
    hover: i => `<div class="tt-title">${sw.values[i]} new companies a year</div><div>${M.label} ${M.fmt(ys[i])}</div>` });
  return `<div class="rk-sweep">${head}<span class="t-caption subtle" style="margin-top:6px">${M.fmt(ys[0])} at ${sw.values[0]}, ${M.fmt(ys[ys.length - 1])} at ${sw.values[sw.values.length - 1]}.</span></div>${chart}</div>`;
}
function sensCard(W) {
  wantSens();
  const measure = state.view.sensMeasure && MEASURES[state.view.sensMeasure] ? state.view.sensMeasure : 'pWoundUp', s = state.sens, M = MEASURES[measure];
  const extra = `<span class="t-small muted" style="align-self:center">Measured on</span>${selectBox('sensMeasure', Object.entries(MEASURES).map(([k, m]) => [k, m.label]), measure, 'rk-measure')}<span style="width:8px"></span>`;
  const head = allHead('Which assumptions matter most', 'Each assumption set lower and higher, everything else as set. Longest bar first.', { tip: TIPS.sens, extra });
  if (!s || !s.base) return card(head + loading('Testing each assumption'), { csv: 'risk-sens' });
  const baseV = s.base[measure];
  const { rows } = sensRows(measure);
  const labelW = 280, trackW = Math.max(200, W.full - labelW - 60 - 240 - 30);
  const rowsTxt = rows.map(r => {
    if (r.pending) return r;
    const none = Math.abs(r.lov - baseV) < 1e-9 && Math.abs(r.hiv - baseV) < 1e-9;
    r = Object.assign({}, r, { label: fixCase(r.label) });
    return Object.assign({}, r, none ? { text: 'No effect', sub: `${r.lo} to ${r.hi}` } : { text: `${M.fmt(r.lov)} to ${M.fmt(r.hiv)}`, sub: `${r.lo} to ${r.hi}` },
      { tip: `${r.label}. ${r.lo} gives ${M.fmt(r.lov)}, ${r.hi} gives ${M.fmt(r.hiv)}. As set ${M.fmt(baseV)}.` });
  });
  const done = s.done >= s.of;
  const progress = done ? '' : `<div class="hstack"><div class="rk-progress"><span style="width:${Math.round(s.done / s.of * 100)}%"></span></div><span class="t-caption muted">Testing ${s.done} of ${s.of}…</span></div>`;
  const ready = rowsTxt.filter(r => !r.pending), top = ready[0], levers = ready.slice(0, 5).filter(r => r.kind === 'lever').length;
  const flat = ready.filter(r => r.spread < 1e-9).map(r => low(r.label));
  const note = done && top ? `${top.label} moves it most, from ${M.fmt(top.lov)} to ${M.fmt(top.hiv)}. ${levers === 1 ? 'One of the top five is a decision' : `${levers ? levers : 'None'} of the top five are decisions`} the partners control.${flat.length ? ` ${cap(listOf(flat))} ${flat.length > 1 ? 'do' : 'does'} not move it at all.` : ''} Each test draws ${s.n} futures, so the middle can differ a little from the five numbers at the top.` : '';
  return card(head + progress + `<div style="position:relative;padding-top:20px"><span class="t-caption" style="position:absolute;top:0;left:${labelW + 70 + baseX(rowsTxt, baseV, trackW)}px;transform:translateX(-50%);white-space:nowrap">${M.fmt(baseV)} as set</span>
    ${tornado(rowsTxt, { base: baseV, better: M.better, trackW, labelW })}</div>` +
    legend([{ label: 'Worse than as set', color: C.red }, { label: 'Better', color: C.blue }, { label: `As set, ${M.fmt(baseV)}`, color: C.ink, kind: 'ln' }]) +
    sweepPanel(measure, M, W) + (note ? `<p class="rk-note">${esc(note)}</p>` : ''),
  { csv: 'risk-sens' });
}
// where tornado() puts the as-set line, so its label sits over it
function baseX(rows, base, W) {
  const vals = rows.filter(r => !r.pending).flatMap(r => [r.lov, r.hiv]).concat([base]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!(hi > lo)) { lo = base - 1; hi = base + 1; }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  return Math.round((base - lo) / (hi - lo) * W);
}
const listOf = a => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const low = t => t.charAt(0).toLowerCase() + t.slice(1);
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
registerCsv('risk-sens', () => {
  const s = state.sens, ks = Object.keys(MEASURES);
  const rows = sensRows(state.view.sensMeasure && MEASURES[state.view.sensMeasure] ? state.view.sensMeasure : 'pWoundUp').rows.filter(r => !r.pending);
  const out = [['Assumption', 'Kind', 'Low end', 'High end', ...ks.flatMap(k => [MEASURES[k].label + ' at low', MEASURES[k].label + ' at high'])]];
  if (s && s.base) out.push(['As set', '', '', '', ...ks.flatMap(k => [s.base[k], s.base[k]])]);
  rows.forEach(r => out.push([r.label, r.kind, r.lo, r.hi, ...ks.flatMap(k => [r.loRes[k], r.hiRes[k]])]));
  const sw = state.sweep;
  if (sw) sw.values.forEach(v => { const p = sw.points[v]; if (p) out.push([`New companies a year = ${v}`, 'lever', '', '', ...ks.flatMap(k => { const x = k === 'tvpi' || k === 'dpi' ? p[k][1] : p[k]; return [x, x]; })]); });
  return out;
});

// ---------- if one thing changes
// the engine's names for its cases and assumptions, put into the words used on the pages
const fixCase = t => t.replace(/\bfactory\b/g, 'Factory').replace(/^As set up$/, 'As set').replace(/^Strong companies turn out average$/, 'Breakout companies turn out steady')
  .replace(/^No company grows past its Factory ceiling$/, 'No spin-off grows beyond its size in the Factory').replace(/^No intake after/, 'No new companies after')
  .replace(/^Spin-offs that grow 10× past the ceiling$/, 'Spin-offs that grow to 10 times their size in the Factory').replace(/Strong and Average/, 'Breakout and Steady')
  .replace(/^Growth above the Factory ceiling$/, 'Growth after leaving the Factory').replace(/follow-on round/, 'later raise').replace(/^Spin-offs sold per year$/, 'Spin-offs sold a year');
function stressCard() {
  const S = state.S, list = stressCases();
  const head = exHead('If one thing changes', 'Named cases, each on the example future with everything else as set.',
    { tip: 'Each case changes one thing in the example future and runs it again. More money needed is how much more the case would need to never run short.' });
  if (!list) return card(head + loading('Working out the example future'));
  const maxNeed = Math.max(1, ...list.map(x => x.summary.capitalNeed || 0));
  const rows = list.map(x => {
    const sm = x.summary, out = sm.woundUpAt, need = sm.capitalNeed || 0;
    return `<tr><td>${esc(fixCase(x.label))}</td><td class="r${out ? ' bad' : ''}">${out ? cal(S, out) : 'No'}</td><td class="r">${calOr(S, sm.breakEven, `Not within ${yrs()} years`)}</td>
      <td class="r${out ? ' bad' : ''}">${need > 0 ? `<span class="rk-gapbar" style="width:${Math.max(4, Math.round(need / maxNeed * 90))}px;${out ? '' : 'background:#d4d4d8'}"></span>${msek(need)}` : '0'}</td>
      <td class="r${x.tvpi < 1 ? ' bad' : ''}">${mult(x.tvpi)}</td></tr>`;
  }).join('');
  const asSet = list[0], cases = list.slice(1), outs = cases.filter(x => x.summary.woundUpAt), lasts = cases.filter(x => !x.summary.woundUpAt);
  const q = x => `“${fixCase(x.label)}”`;
  const worst = cases.reduce((m, x) => (!m || x.tvpi < m.tvpi ? x : m), null);
  let note = asSet.summary.woundUpAt
    ? (lasts.length ? `The example future runs out of money as set. It lasts only with ${listOf(lasts.map(q))}.` : 'The example future runs out of money as set, and in every case.')
    : (outs.length ? `${outs.length === 1 ? 'One case runs' : `${outs.length} cases run`} the example future out of money.` : 'No single change runs the Factory out of money in the example future.');
  if (worst && worst.tvpi < asSet.tvpi - 0.005) note += ` The lowest multiple, ${mult(worst.tvpi)} against ${mult(asSet.tvpi)} as set, comes with ${q(worst)}.`;
  return card(head + `<table class="rk-table"><thead><tr><th>Case</th><th class="r">Runs out of money</th><th class="r">Covers its costs from</th><th class="r">More money needed</th><th class="r">Multiple</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="rk-note">${esc(note)}</p>`, { csv: 'risk-stress' });
}
registerCsv('risk-stress', () => {
  const S = state.S, list = stressCases() || [];
  return [['Case', 'Factory closed', 'Covers its costs from', 'More money needed (SEK)', 'Lowest cash (SEK)', 'Investors multiple', 'Cash back multiple'],
    ...list.map(x => [fixCase(x.label), x.summary.woundUpAt ? cal(S, x.summary.woundUpAt) : 'No', x.summary.breakEven ? cal(S, x.summary.breakEven) : '', x.summary.capitalNeed || 0, x.summary.minCash, x.tvpi, x.dpi])];
});

// ---------- second-release placeholders
const soon = (title, desc) => card(cardHead(title, desc, { menu: false, extra: '<span class="badge">Not built yet</span>' }) +
  `<div class="box"><span class="t-small-strong muted">Not built yet</span><span class="t-caption subtle">The simulator cannot work this out yet.</span></div>`, { cls: 'rk-soon' });

// ---------- capital against odds
function gridCard() {
  wantGrid();
  const S = state.S, g = state.grid, P = passMarks(S);
  const head = allHead('Money raised against the odds', 'How often the money runs out, for each pairing of money raised and share of companies that succeed. Everything else as set.',
    { tip: `Each cell runs the plan across 200 futures with that much money raised and that success rate. Every raise is scaled alike, so the timing stays. With 200 futures a cell can be a few points off.` });
  if (!g || !(g.total > 0)) return card(head + loading(g ? 'No money is raised in this plan' : 'Waiting for the main figures'), { csv: 'risk-grid' });
  const cell = (o, c) => { const r = g.cells[o + ':' + c]; if (!r) return '<td class="wait">…</td>'; const ok = r.pWoundUp <= P.out; return `<td class="${ok ? 'ok' : 'bad'}${o === g.base && c === g.caps[1] ? ' cur' : ''}">${pct(r.pWoundUp)}</td>`; };
  const rows = g.odds.map(o => `<tr><th>${o}% succeed${o === g.base ? ', as set' : ''}</th>${g.caps.map(c => cell(o, c)).join('')}</tr>`).join('');
  const done = g.done >= g.of;
  let line = `Testing ${g.done} of ${g.of}…`;
  if (done) {
    const at = c => g.cells[g.base + ':' + c], pass = g.caps.filter(c => at(c).pWoundUp <= P.out);
    const need = g.need === undefined ? ' Working out the smallest raise that meets it…' : g.need == null ? '' : g.need <= g.total ? '' : ` The smallest raise that meets it is about ${msek(g.need, 0)}, ${msek(g.need - g.total, 0)} more than planned.`;
    line = at(g.caps[1]).pWoundUp <= P.out ? `At the odds as set, the money planned keeps running out at or under the pass mark of ${pct(P.out)}.`
      : pass.length ? `At the odds as set, the money planned does not meet the pass mark of at most ${pct(P.out)}.${need}`
        : `At the odds as set, no amount in this table meets the pass mark of at most ${pct(P.out)}.${need}`;
    const worse = g.cells[g.odds[0] + ':' + g.caps[1]];
    if (worse && g.odds[0] !== g.base) line += ` If only ${g.odds[0]}% of companies succeed, the money planned runs out in ${pct(worse.pWoundUp)} of futures.`;
  }
  return card(head + `<table class="rk-grid"><thead><tr><th></th>${g.caps.map((c, i) => `<th>${msek(c, 0)}${i === 1 ? ', as set' : ''}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p class="rk-note">${esc(line)}</p>` + legend([{ label: `Meets the pass mark, at most ${pct(P.out)}`, color: '#dcfce7' }, { label: 'Does not', color: '#fef3c7' }]), { csv: 'risk-grid', updating: !done });
}
registerCsv('risk-grid', () => { const g = state.grid; return !g ? [] : [['Companies that succeed, %', ...g.caps.map(c => `Runs out with ${Math.round(c / 1e6)} MSEK raised`)], ...g.odds.map(o => [o, ...g.caps.map(c => (g.cells[o + ':' + c] ? g.cells[o + ':' + c].pWoundUp : ''))])]; });

// ---------- why futures fail
const BELIEF_NAMES = { success: 'Companies that succeed', breakout: 'Breakouts among them', tail: 'Spin-offs that grow to 10 times their size in the Factory', multiple: 'Value per krona of yearly revenue',
  price: 'Prices', growth: 'Monthly growth, Breakout and Steady', hire: 'Revenue per extra hire', spingrowth: 'Growth after leaving the Factory', exit: 'Spin-offs sold a year' };
const pos = q => (q == null ? '–' : q <= -0.5 ? 'Near the low end' : q < -0.15 ? 'Below as set' : q >= 0.5 ? 'Near the high end' : q > 0.15 ? 'Above as set' : 'Close to as set');
function whyCard() {
  const fut = state.fut, S = state.S;
  const head = allHead('Why futures fail', 'Futures that run out of money against futures that last, typical of each.',
    { tip: 'The futures are split into those where the Factory is closed and those where it lasts. Each figure is the middle value within each group. Beliefs show where the drawn value typically sat in its range.', extra: '' });
  if (!fut) return card(head + loading());
  const w = fut.whyFail;
  if (!w.n[0]) return card(head + emptyState('No future runs out of money', 'Every future lasts the full forecast, so there is nothing to compare.'), { csv: 'risk-why', updating: updating() });
  if (!w.n[1]) return card(head + emptyState('Every future runs out of money', 'No future lasts the full forecast, so there is nothing to compare.'), { csv: 'risk-why', updating: updating() });
  const row = (label, a, b, bad) => `<tr><td>${label}</td><td class="r${bad ? ' bad' : ''}">${a}</td><td class="r">${b}</td></tr>`;
  const fmtN = v => (v == null ? '–' : String(Math.round(v)));
  const bel = Object.entries(w.beliefs || {}).filter(([, v]) => v[0] != null && v[1] != null).sort((a, b) => Math.abs(b[1][0] - b[1][1]) - Math.abs(a[1][0] - a[1][1])).slice(0, 2);
  const rows = row('Companies that succeed', pct(w.success[0]), pct(w.success[1]), w.success[0] < w.success[1]) +
    row('Companies spun off', fmtN(w.spun[0]), fmtN(w.spun[1]), w.spun[0] < w.spun[1]) +
    row('Month cash is lowest', calOr(S, w.minCashMonth[0], '–'), calOr(S, w.minCashMonth[1], '–'), true) +
    bel.map(([k, v]) => row(`${BELIEF_NAMES[k] || k}, drawn`, pos(v[0]), pos(v[1]), false)).join('');
  const sp = w.spun[0] > 0 ? w.spun[1] / w.spun[0] : null;
  const spTxt = w.spun[1] > (w.spun[0] || 0) ? (sp && sp >= 1.5 ? `spin off ${sp >= 2.5 ? Math.round(sp) + ' times as many' : 'more'} companies` : sp == null ? `spin off ${fmtN(w.spun[1])} companies where those that run out spin off none` : 'spin off more companies') : '';
  const succTxt = w.success[1] > w.success[0] ? `have more good companies, ${pct(w.success[1])} against ${pct(w.success[0])}` : '';
  const belTxt = bel.length ? `${bel[0][0] in BELIEF_NAMES ? BELIEF_NAMES[bel[0][0]] : bel[0][0]} differs most among the beliefs.` : '';
  const note = (succTxt || spTxt ? `Futures that last ${[succTxt, spTxt].filter(Boolean).join(', and ')}. ` : '') + belTxt;
  return card(head + `<table class="rk-table"><thead><tr><th></th><th class="r">Futures that run out, ${w.n[0]}</th><th class="r">Futures that last, ${w.n[1]}</th></tr></thead><tbody>${rows}</tbody></table>
    ${note ? `<p class="rk-note">${esc(note)}</p>` : ''}`, { csv: 'risk-why', updating: updating() });
}
registerCsv('risk-why', () => {
  const w = state.fut.whyFail, S = state.S;
  return [['Figure', 'Futures that run out', 'Futures that last'], ['Number of futures', w.n[0], w.n[1]], ['Companies that succeed (share)', w.success[0], w.success[1]],
    ['Companies spun off', w.spun[0], w.spun[1]], ['Month cash is lowest', calOr(S, w.minCashMonth[0], ''), calOr(S, w.minCashMonth[1], '')],
    ...Object.entries(w.beliefs || {}).map(([k, v]) => [`${BELIEF_NAMES[k] || k}, drawn position (-1 low end, 0 as set, +1 high end)`, v[0], v[1]])];
});

export default {
  key: 'risk', title: 'Risk & sensitivity', icon: 'risk', desc: 'How likely is the plan to fail, and which assumptions matter most?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      headerCard(),
      sensCard(W),
      stressCard(),
      `<div class="row2">${gridCard()}${soon('Break points', 'For each of the main beliefs, how far it can fall before the Factory runs out of money in more than one future in ten.')}</div>`,
      whyCard(),
    ].join('');
  },
};
