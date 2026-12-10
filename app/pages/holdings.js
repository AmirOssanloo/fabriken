// Holdings: what the Factory owns, what it is worth, and how much rests on a few companies.
import { state, F, update } from '../store.js';
import { timeChart, COLORS as C } from '../charts.js';
import { msek, sek, cal, mult, esc, group } from '../format.js';
import { card, cardHead, field, tag, segmented, legend, icon, registerCsv, injectCss } from '../ui.js';
import { TIPS } from '../tips.js';
import { PROFILE, monthCard, changedLine, isChanged, baseName, loading, emptyState } from './common.js';

const PROFILE_ONE = { strong: 'Breakout', average: 'Steady', weak: 'Weak', none: 'No customer' };
const PAGE_SIZE = 20;
const m1 = v => (v / 1e6).toFixed(1);
const sm1 = v => { const x = +m1(v); return x > 0 ? '+' + x.toFixed(1) : x < 0 ? '−' + (-x).toFixed(1) : '0.0'; };

injectCss('holdings', `
.hd-conc { display: flex; flex-direction: column; gap: 6px; }
.hd-conc .cr { display: grid; grid-template-columns: 130px 1fr 56px 72px; gap: 12px; align-items: center; font-size: 13px; line-height: 18px; }
.hd-conc .bar { height: 14px; position: relative; }
.hd-conc .bar span { position: absolute; left: 0; top: 0; bottom: 0; background: ${C.blue}; border-radius: 2px; min-width: 2px; }
.hd-mult { display: flex; flex-direction: column; gap: 10px; }
.hd-mult .opt { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 12px 14px; display: flex; gap: 12px; align-items: center; }
.hd-mult .opt.on { background: var(--muted); }
.hd-mult .opt .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.hd-flip { transform: rotate(180deg); }
.hd-table td { padding-top: 9px; padding-bottom: 9px; }
`);

// ---------- valuation helpers
const H = () => state.ex.R.H;
let atCache = { key: null, m: 0, rows: null };
function at(m) {
  const V = state.ex.V;
  if (atCache.key !== V || atCache.m !== m) atCache = { key: V, m, rows: V.at(m) };
  return atCache.rows;
}
const held = m => at(m).filter(r => r.stake > 0).sort((a, b) => b.stake - a.stake);
const statusOf = r => (r.sold ? 'Sold' : r.failed ? 'Shut down' : r.spun ? 'Spun off' : r.stopped ? 'Stopped' : 'Inside');

// stake value at the end with every multiple scaled by f
let multCache = { key: null, res: null };
function scaled() {
  const ex = state.ex;
  if (multCache.key === ex.V) return multCache.res;
  const res = [0.5, 1, 1.5].map(f => {
    const s = JSON.parse(JSON.stringify(ex.S)), mm = {};
    for (const p of ['strong', 'average', 'weak']) mm[p] = F.multipleOf(ex.S, p) * f;
    s.val.multiples = mm; s.val.multiple = (+ex.S.val.multiple || 5) * f;
    const V = f === 1 ? ex.V : F.valuation(ex.R, s);
    return { f, mm, stake: V.months[ex.R.H - 1].stake };
  });
  multCache = { key: ex.V, res };
  return res;
}

// capital put in so far, month by month: planned capital plus any later raises
function moneyIn() {
  let t = 0;
  return state.ex.R.months.map(r => (t += (r.capital || 0) + (r.raised || 0)));
}

// ---------- this month
function monthTiles() {
  const { ex, S } = state, V = ex.V, m = state.month, h = H();
  const now = V.months[m - 1], end = V.months[h - 1];
  const nNow = held(m).length, endRows = held(h), totEnd = end.stake;
  const top3 = endRows.slice(0, 3).reduce((s, r) => s + r.stake, 0);
  const raised = moneyIn()[h - 1] || F.capitalOf(ex.S);
  const back = now.paidIn - end.paidIn;
  return monthCard([
    ['Stake value now', msek(now.stake), `In ${nNow} ${nNow === 1 ? 'company' : 'companies'}`],
    ['Stake value at the end', msek(end.stake), `${cal(S, h)}, paper value`],
    ['Paid into companies', msek(now.paidIn), back > 0 ? `They pay back ${msek(back)} more by the end` : `${msek(end.paidIn)} by the end`],
    ['Stake against money raised', mult(raised ? totEnd / raised : 0), `${msek(totEnd, 0)} on ${msek(raised, 0)} raised`],
    ['Top three companies', totEnd ? Math.round(top3 / totEnd * 100) + '%' : '–', totEnd ? `At the end. The largest holds ${Math.round(endRows[0].stake / totEnd * 100)}%` : 'No stake value at the end'],
    ['Companies with value', String(endRows.length), `${nNow} now`],
  ]);
}

// ---------- stake over time
function stakeCard(W) {
  const { S, ex } = state, V = ex.V, R = ex.R, h = R.H;
  const wk = V.months.map(r => r.prof.weak || 0), av = V.months.map(r => r.prof.average || 0), st = V.months.map(r => r.prof.strong || 0);
  const wa = wk.map((v, i) => v + av[i]);
  const cash = R.months.map(r => r.cash), raised = moneyIn();
  const end = V.months[h - 1].stake;
  const gone = R.summary.woundUpAt;
  const chart = timeChart({
    id: 'hd-stake', w: W.full, h: 280, n: h, S, yUnit: 'MSEK', cursor: state.month, label: 'Stake value by profile',
    layers: [{ type: 'area', values: wk, color: PROFILE.weak.color }, { type: 'area', values: av, base: wk, color: '#7fb5f1' }, { type: 'area', values: st, base: wa, color: C.blue },
      { type: 'line', values: cash, color: C.ink, width: 1.4 }, { type: 'step', values: raised, color: C.mid, dash: '3 3', width: 1.2 }],
    labels: end > 0 ? [{ x: h, y: end, dy: -8, text: msek(end, 0), anchor: 'end' }] : [],
    shade: gone ? { from: gone, label: `Wound up in ${cal(S, gone)}` } : null,
    hover: m => { const r = V.months[m - 1]; return `<div class="tt-title">${cal(S, m)}, month ${m}</div><div>Stake value ${msek(r.stake)}</div><div class="tt-muted">Breakouts ${msek(st[m - 1])}, steady ${msek(av[m - 1])}, weak ${msek(wk[m - 1])}</div><div class="tt-muted">Cash ${msek(cash[m - 1])}, money raised ${msek(raised[m - 1])}</div>`; },
  });
  return card(cardHead('What the stakes are worth over time', 'The Factory’s stakes by profile, in the example future, against the money raised and the cash in the bank.', { tip: TIPS.stake }) + chart +
    legend([{ label: 'Breakouts', color: C.blue }, { label: 'Steady', color: '#7fb5f1' }, { label: 'Weak', color: PROFILE.weak.color }, { label: 'Cash', color: C.ink, kind: 'ln' }, { label: 'Money raised', color: C.mid, kind: 'dash' }]) +
    `<p class="t-caption subtle">Paper value, not cash. A stake turns into cash only when a company is sold.</p>`, { csv: 'hd-stake' });
}
registerCsv('hd-stake', () => {
  const { S, ex } = state;
  return [['Month', 'Date', 'Stake value (SEK)', 'Breakouts', 'Steady', 'Weak', 'Company value, all', 'Companies with value', 'Paid into companies', 'Cash', 'Money raised'],
    ...ex.V.months.map((r, i) => [r.m, cal(S, r.m), r.stake, r.prof.strong || 0, r.prof.average || 0, r.prof.weak || 0, r.total, r.n, r.paidIn, ex.R.months[i].cash, moneyIn()[i]])];
});

// ---------- concentration
function concCard() {
  const rows = held(H()), tot = rows.reduce((s, r) => s + r.stake, 0);
  const head = cardHead('Where the value sits', 'Each company’s share of the stake value at the end, largest first.', { tip: TIPS.concentration });
  if (!tot) return card(head + emptyState('No stake value at the end', state.ex.R.summary.woundUpAt ? `The Factory is wound up in ${cal(state.S, state.ex.R.summary.woundUpAt)} in the example future and its stakes are sold.` : 'The Factory holds nothing of value at the end of the example future.'), { csv: 'hd-conc' });
  const top = rows.slice(0, 10), rest = rows.slice(10), max = top[0].stake;
  let run = 0;
  const line = top.map(r => { run += r.stake; return `<div class="cr"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}</span><span class="bar"><span style="width:${(r.stake / max * 100).toFixed(1)}%"></span></span><span class="num" style="text-align:right">${(r.stake / tot * 100).toFixed(1)}%</span><span class="t-caption subtle num" style="text-align:right">${Math.round(run / tot * 100)}% so far</span></div>`; }).join('');
  const restV = rest.reduce((s, r) => s + r.stake, 0);
  const s3 = Math.round(rows.slice(0, 3).reduce((s, r) => s + r.stake, 0) / tot * 100), s1 = Math.round(max / tot * 100);
  return card(head + `<div class="hd-conc">${line}${rest.length ? `<div class="cr" style="margin-top:6px"><span class="muted">${rest.length} others</span><span></span><span class="num" style="text-align:right">${(restV / tot * 100).toFixed(1)}%</span><span class="t-caption subtle" style="text-align:right">100%</span></div>` : ''}</div>
    <p class="t-caption muted">${rows.length >= 3 ? `Three companies hold ${s3}% of the value and one holds ${s1}%.` : `${rows.length === 1 ? 'One company holds all' : 'Two companies hold all'} of the value.`}${s1 >= 15 ? ' If the largest does badly, much of the paper value goes with it.' : ''}</p>`, { csv: 'hd-conc' });
}
registerCsv('hd-conc', () => {
  const rows = held(H()), tot = rows.reduce((s, r) => s + r.stake, 0);
  let run = 0;
  return [['Company', 'Profile', 'Stake at the end (SEK)', 'Share', 'Running share'], ...rows.map(r => { run += r.stake; return [r.name, PROFILE_ONE[r.profile], r.stake, tot ? r.stake / tot : 0, tot ? run / tot : 0]; })];
});

// ---------- other multiples
function multCard() {
  const { S } = state, res = scaled();
  const names = ['Lower', 'As set', 'Higher'];
  const xs = r => `Breakouts, steady and weak at ${['strong', 'average', 'weak'].map(p => mult(r.mm[p], 1)).join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
  return card(cardHead('If companies sell for less, or more', 'Stake value at the end with lower or higher multiples than the ones in the example future.', { tip: TIPS.multiples }) +
    `<div class="hd-mult">${res.map((r, i) => `<div class="opt${r.f === 1 ? ' on' : ''}"><div class="t"><span class="t-small-strong">${names[i]}${r.f !== 1 ? `, ${r.f === 0.5 ? 'half' : 'one and a half times'}` : ''}</span><span class="t-caption muted">${xs(r)}</span></div><span class="t-small-strong num">${msek(r.stake, 0)}</span></div>`).join('')}</div>
    <p class="t-caption subtle">The multiples are a belief. The example future draws them around the ones set in Company value on the <a class="link plain" href="#/overview">Overview</a>, now ${['strong', 'average', 'weak'].map(p => mult(F.multipleOf(S, p), 0)).join(', ')}.</p>`,
  { csv: 'hd-mult' });
}
registerCsv('hd-mult', () => [['Case', 'Breakout multiple', 'Steady multiple', 'Weak multiple', 'Stake value at the end (SEK)'], ...scaled().map((r, i) => [['Lower', 'As set', 'Higher'][i], r.mm.strong, r.mm.average, r.mm.weak, r.stake])]);

// ---------- the table
function tableCard() {
  const { S, view } = state, h = H(), when = view.hdAt === 'month' ? 'month' : 'end', m = when === 'end' ? h : state.month;
  const rows = held(m), pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE)), pg = Math.min(pages - 1, Math.max(0, +view.hdPage || 0));
  const shown = rows.slice(pg * PAGE_SIZE, (pg + 1) * PAGE_SIZE);
  const sum = k => rows.reduce((s, r) => s + r[k], 0);
  const head = cardHead('All holdings', `Every company the Factory has a stake in at the end${when === 'end' ? ',' : ' of'} ${cal(S, m)}, largest first.`, { extra: segmented('hdAt', [['end', 'At the end'], ['month', 'This month']], when) });
  if (!rows.length) return card(head + emptyState('No holdings', state.ex.R.summary.woundUpAt && m >= state.ex.R.summary.woundUpAt ? `The Factory is wound up in ${cal(S, state.ex.R.summary.woundUpAt)} in the example future and holds nothing after that.` : `The Factory holds no stake with value in ${cal(S, m)} in the example future.`), { csv: 'hd-table' });
  const pager = pages > 1 ? `<span class="t-caption muted">${pg * PAGE_SIZE + 1}–${Math.min(rows.length, (pg + 1) * PAGE_SIZE)} of ${rows.length}</span>
    <button class="icon-btn sm outline" data-action="hd-page" data-p="${pg - 1}" aria-label="Previous page" ${pg === 0 ? 'disabled' : ''}>${icon('chevron-right', 's14 hd-flip')}</button>
    <button class="icon-btn sm outline" data-action="hd-page" data-p="${pg + 1}" aria-label="Next page" ${pg >= pages - 1 ? 'disabled' : ''}>${icon('chevron-right', 's14')}</button>` : '';
  const cashTo = r => -r.paid;
  return card(head + `<table class="table hd-table"><thead><tr><th>Company</th><th>Profile</th><th>Status</th><th class="r">Yearly revenue</th><th class="r">Company value</th><th class="r">Factory owns</th><th class="r">Stake</th><th class="r">Cash to the Factory</th><th class="r">Share</th></tr></thead>
    <tbody>${shown.map(r => `<tr><td style="font-weight:500">${esc(r.name)}</td><td>${PROFILE_ONE[r.profile]}</td><td>${statusOf(r)}</td><td class="r">${m1(r.arr)}</td><td class="r">${m1(r.value)}</td><td class="r">${Math.round(r.own * 100)}%</td><td class="r">${m1(r.stake)}</td>
      <td class="r ${+m1(cashTo(r)) < 0 ? 'danger' : ''}">${sm1(cashTo(r))}</td><td class="r">${(r.share * 100).toFixed(1)}%</td></tr>`).join('')}
    <tr class="total"><td>All ${rows.length}</td><td></td><td></td><td class="r">${m1(sum('arr'))}</td><td class="r">${group(sum('value') / 1e6)}</td><td></td><td class="r">${group(sum('stake') / 1e6)}</td><td class="r">${sm1(-sum('paid'))}</td><td class="r">100%</td></tr></tbody></table>
    <div class="hstack"><span class="t-caption subtle">MSEK. Cash to the Factory is what a company has paid the Factory, less what the Factory put in.</span><span class="spacer"></span>${pager}</div>`,
  { csv: 'hd-table' });
}
registerCsv('hd-table', () => {
  const m = state.view.hdAt === 'month' ? state.month : H();
  return [['Company', 'Profile', 'Status', 'Yearly revenue (SEK)', 'Company value', 'Factory owns', 'Stake', 'Cash to the Factory', 'Share of stake value'],
    ...held(m).map(r => [r.name, PROFILE_ONE[r.profile], statusOf(r), r.arr, r.value, r.own, r.stake, -r.paid, r.share])];
});

// ---------- inputs
function inputsCard() {
  const { S, baseS, ex } = state, bn = baseName();
  const sp = F.spinOf(S), after = Math.round((+sp.own || 0) * (1 - (+sp.dilution || 0) / 100) * 10) / 10;
  const ctl = `<div class="sentence"><span>A company with no revenue yet is worth</span>${field('val.preRevenue', { min: 0, max: 1e9, w: 'w120', unit: 'SEK', label: 'Value before revenue' })}</div>
    <div class="sentence"><span>The Factory owns</span>${field('val.own', { min: 0, max: 100, w: 'w72', unit: '%', label: 'Factory’s share while inside' })}<span>of a company while it is inside</span></div>
    <p class="note">${+S.val.own > 0 ? '' : `At 0 the Factory counts the stake it keeps after a spin-off, now ${after}%. `}The multiples per profile are in Company value on the <a class="link plain" href="#/overview">Overview</a>. Stakes after a spin-off are set on the <a class="link plain" href="#/investors">Investors</a> page.</p>
    ${changedLine(['val.preRevenue', 'val.own'], `The ${bn} values a company with no revenue at ${sek(baseS.val.preRevenue)} and uses ${baseS.val.own}% while inside.`, { action: 'hd-reset' })}`;
  return card(cardHead('Inputs on this page', 'How stakes are valued. Change one and everything updates.', { menu: false }) +
    `<div><div class="lever"><div class="about"><div class="name">${isChanged(['val.preRevenue', 'val.own']) ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>Valuation</span>${tag('belief')}</div><p>What a company is worth before it has revenue, and how much of it the Factory owns while it is inside.</p></div><div class="controls">${ctl}</div></div></div>`,
  { cls: 'levers-card' });
}

export default {
  key: 'holdings', title: 'Holdings', icon: 'holdings', desc: 'What are the stakes worth, and how concentrated is that value?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      monthTiles(),
      stakeCard(W),
      `<div class="row2" style="grid-template-columns:1.45fr 1fr">${concCard()}${multCard()}</div>`,
      tableCard(),
      inputsCard(),
    ].join('');
  },
  actions: {
    seg: (a, e, { setView, view }) => { if (a.dataset.name === 'hdAt') view.hdPage = 0; setView(a.dataset.name, a.dataset.value); },
    'hd-page': (a, e, { setView }) => setView('hdPage', +a.dataset.p),
    'hd-reset': () => {
      update(S => { S.val.preRevenue = state.baseS.val.preRevenue; S.val.own = state.baseS.val.own; });
    },
  },
};
