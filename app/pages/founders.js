// Founders: what a founder gets, against a job.
import { state, F } from '../store.js';
import { COLORS as C } from '../charts.js';
import { msek, sek, group, pct, esc, niceTicks } from '../format.js';
import { card, cardHead, field, tag, segmented, registerCsv, injectCss } from '../ui.js';
import { TIPS } from '../tips.js';
import { changedLine, isChanged, updating, loading, emptyState } from './common.js';

export const OUTCOME = {
  none: { label: 'Stopped without a customer', color: '#d2ae94' },
  review: { label: 'Stopped at the review', color: '#a6643c' },
  closed: { label: 'Inside when the Factory ran out of money', color: '#ec8585' },
  running: { label: 'Still inside at the end', color: C.blue },
  spun: { label: 'Spun off, still held', color: C.teal },
  sold: { label: 'Spun off and sold', color: '#74d5c1' },
  failed: { label: 'Spun off, then shut down', color: '#a1a1aa' },
};
const ORDER = ['none', 'review', 'closed', 'running', 'spun', 'sold', 'failed'];
const NO_EQUITY = ['none', 'review', 'closed', 'running', 'failed'], EQUITY = ['spun', 'sold'];
const LOCAL_TIPS = {
  table: 'Averages per founder in each outcome across all futures, in thousand SEK. Equity sold is the founder’s part of a sold company. Equity on paper is the part still held at the end, at the multiples set.',
  list: 'Every founder in the example future, one per company. Equity deals are left out, because their founders’ terms are their own.',
  deal: 'Where each part of the founder’s deal is set in the plan.',
};
const badge = all => `<span class="badge ${all ? 'info' : ''}">${all ? 'All futures' : 'Example future'}</span>`;

injectCss('founders', `
.fd-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.fd-tile { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; }
.fd-tile .lab { font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.fd-tile .v { display: flex; align-items: baseline; gap: 6px; }
.fd-tile .v b { font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -0.2px; font-variant-numeric: tabular-nums; }
.fd-tile .v span { font-size: 12px; color: var(--muted-foreground); }
.fd-tile .sub { font-size: 12px; line-height: 16px; color: var(--subtle-foreground); }
.fd-note { font-size: 12px; line-height: 18px; color: var(--muted-foreground); }
.fd-bar { display: flex; height: 28px; border-radius: var(--radius-sm); overflow: hidden; gap: 2px; }
.fd-bar span { display: flex; align-items: center; padding: 0 8px; color: #fff; font-size: 12px; font-weight: 500; min-width: 0; overflow: hidden; white-space: nowrap; }
.fd-legend { display: flex; flex-wrap: wrap; gap: 8px 20px; font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.fd-legend .it { display: inline-flex; align-items: center; gap: 6px; }
.fd-legend .it b { font-weight: 500; color: var(--foreground); margin-left: 4px; }
.fd-gain { display: flex; flex-direction: column; }
.fd-gain .grp { display: grid; grid-template-columns: 240px 1fr 140px; align-items: end; padding: 14px 0 6px; border-bottom: 1px solid var(--border); }
.fd-gain .grp:first-child { padding-top: 0; }
.fd-gain .grp .t { font-size: 13px; line-height: 18px; font-weight: 500; }
.fd-gain .axis { position: relative; height: 16px; }
.fd-gain .axis span { position: absolute; transform: translateX(-50%); font-size: 12px; line-height: 16px; color: var(--subtle-foreground); white-space: nowrap; }
.fd-gain .row { display: grid; grid-template-columns: 240px 1fr 140px; align-items: center; min-height: 34px; border-bottom: 1px solid var(--border); }
.fd-gain .row .l { font-size: 13px; line-height: 18px; padding: 6px 12px 6px 0; }
.fd-gain .fd-track { position: relative; height: 100%; min-height: 34px; }
.fd-gain .fd-track .gl { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--border); }
.fd-gain .fd-track .gl.zero { background: #a1a1aa; }
.fd-gain .fd-track .rg { position: absolute; top: 50%; height: 6px; margin-top: -3px; border-radius: 3px; opacity: .45; }
.fd-gain .fd-track .dt { position: absolute; top: 50%; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; }
.fd-gain .row .v { text-align: right; font-size: 13px; line-height: 18px; font-weight: 500; font-variant-numeric: tabular-nums; }
.fd-pos { color: var(--success); } .fd-neg { color: var(--destructive); }
.fd-table th { background: none; }
.fd-table th, .fd-table td { padding-left: 8px; padding-right: 8px; }
.fd-deal { display: flex; flex-direction: column; }
.fd-deal .r { display: grid; grid-template-columns: 260px 1fr auto; gap: 16px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border); font-size: 13px; line-height: 18px; }
.fd-deal .r .k { color: var(--muted-foreground); }
.fd-deal .r .v { font-weight: 500; }
.fd-deal .r a { font-size: 12px; color: var(--subtle-foreground); text-decoration: none; }
.fd-deal .r a:hover { color: var(--foreground); text-decoration: underline; }
.fd-sw { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 8px; vertical-align: 0; }
`);

const tile = (label, value, unit, sub) => `<div class="fd-tile"><span class="lab">${label}</span><span class="v"><b>${value}</b>${unit ? `<span>${unit}</span>` : ''}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
const line = (sum, k) => sum.by.find(b => b.key === k) || { key: k, n: 0, share: 0, months: 0, salary: 0, profit: 0, cash: 0, paper: 0, job: 0, gain: 0, gainCash: 0, range: [0, 0, 0], ahead: 0 };
// SEK with sign: "−160 000", "+96.8 MSEK"
const signedMoney = v => (v > 0 ? '+' : '') + (Math.abs(v) >= 1e6 ? msek(v) : sek(v, false));
const kSek = v => (v < 0 ? '−' : '') + group(Math.abs(v) / 1000);
const equityNames = () => (state.S.companies || []).filter(c => c.deal === 'equity').map(c => c.name);

// ---------- header across all futures
function header() {
  const { S, futFull } = state, alt = +S.founder.altSalary || 0;
  const head = desc => cardHead(`Founders after ${S.years} years`, desc, { tip: TIPS.foundersHeader, menu: !!(futFull && futFull.founders), extra: badge(true) });
  if (!futFull || !futFull.founders) return card(head('') + loading());
  const fs = futFull.founders, a = fs.all, typ = a.range[1];
  const eq = ['spun', 'sold', 'failed'].reduce((s, k) => s + line(fs, k).share, 0);
  const early = line(fs, 'none').share + line(fs, 'review').share, run = line(fs, 'running');
  const names = equityNames();
  const desc = `${pct(a.ahead)} of founders end ahead of what a ${sek(alt)} job would have paid. The typical founder ends ${sek(Math.abs(typ))} ${typ < 0 ? 'behind' : 'ahead'}.`;
  const tiles = [
    tile('Ahead of a job', pct(a.ahead), 'of founders', 'Salary, profit share and equity together'),
    tile('The typical founder', signedMoney(typ).replace(' MSEK', ''), Math.abs(typ) >= 1e6 ? 'MSEK against a job' : 'SEK against a job', 'Half end better, half worse'),
    tile('Get equity', pct(eq), 'of founders', 'Their company is spun off'),
    tile('Stopped early', pct(early), 'of founders', 'Without a customer, or at the review'),
    tile('Still inside at the end', pct(run.share), 'of founders', run.n ? `${pct(run.ahead)} of them are ahead of a job` : ''),
    tile('Founders', Math.round(fs.n / (futFull.n || 1)), 'in a typical future', names.length ? `Equity deals like ${esc(names.slice(0, 2).join(' and '))} are not counted` : 'One per company'),
  ];
  return card(head(desc) + `<div class="fd-tiles">${tiles.join('')}</div>`, { csv: 'fd-header', updating: updating() });
}
registerCsv('fd-header', () => {
  const fs = state.futFull.founders, a = fs.all;
  return [['Measure', 'Value'], ['Founders, all futures', fs.n], ['Ahead of a job, share', a.ahead], ['Typical gain against a job (SEK)', a.range[1]], ['Low tenth', a.range[0]], ['High tenth', a.range[2]],
    ...ORDER.map(k => ['Share ' + OUTCOME[k].label, line(fs, k).share])];
});

// ---------- how it ends for founders (example future)
function outcomeCard() {
  const { ex } = state, sum = F.founderSummary(ex.rows);
  const head = cardHead('How it ends for founders', 'Every founder, by how their company ends.', { tip: TIPS.foundersByOutcome, extra: badge(false) });
  if (!sum.n) return card(head + emptyState('No founders yet', 'No company starts in the example future.'));
  const parts = ORDER.map(k => ({ k, l: line(sum, k) })).filter(p => p.l.n > 0);
  const bar = `<div class="fd-bar">${parts.map(p => `<span style="flex:${p.l.n} 1 0;background:${OUTCOME[p.k].color}" data-tip="${esc(OUTCOME[p.k].label)}: ${p.l.n} of ${sum.n} founders, ${pct(p.l.share)}">${p.l.share >= 0.04 ? pct(p.l.share) : ''}</span>`).join('')}</div>`;
  const leg = `<div class="fd-legend">${parts.map(p => `<span class="it"><span class="fd-sw" style="background:${OUTCOME[p.k].color};margin-right:0"></span>${OUTCOME[p.k].label}<b>${pct(p.l.share)}</b></span>`).join('')}</div>`;
  const early = line(sum, 'none').share + line(sum, 'review').share, eq = line(sum, 'spun').share + line(sum, 'sold').share + line(sum, 'failed').share;
  const firstYear = ex.rows.filter(r => (r.outcome === 'none' || r.outcome === 'review') && r.months <= 12).length / sum.n;
  const note = (early >= 0.5 ? `Most founders stop${firstYear >= early * 0.8 ? ' within the first year' : ' early'}. ` : `${pct(early)} of founders stop early. `) +
    (eq > 0 ? `Only the ${pct(eq)} whose company is spun off get equity.` : 'No company is spun off in the example future, so no founder gets equity.');
  return card(head + bar + leg + `<p class="fd-note">${note}</p>`, { csv: 'fd-outcome' });
}
registerCsv('fd-outcome', () => {
  const sum = F.founderSummary(state.ex.rows);
  return [['Outcome', 'Founders', 'Share'], ...ORDER.map(k => [OUTCOME[k].label, line(sum, k).n, line(sum, k).share])];
});

// ---------- ahead of a job, or behind (all futures)
function gainGroup(title, keys, fs) {
  const ls = keys.map(k => line(fs, k)).filter(l => l.n > 0);
  if (!ls.length) return '';
  const lo = Math.min(0, ...ls.map(l => l.range[0])), hi = Math.max(0, ...ls.map(l => l.range[2]));
  const ticks = niceTicks(lo, hi === lo ? lo + 1e6 : hi, 6), a = ticks[0], b = ticks[ticks.length - 1];
  const x = v => ((v - a) / (b - a) * 100).toFixed(2) + '%';
  const tl = v => (v > 0 ? '+' : v < 0 ? '−' : '') + (Math.abs(v) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, ' ') + ' MSEK';
  const axis = `<div class="axis">${ticks.map(t => `<span style="left:${x(t)}">${tl(t)}</span>`).join('')}</div>`;
  const grid = ticks.map(t => `<span class="gl${t === 0 ? ' zero' : ''}" style="left:${x(t)}"></span>`).join('');
  const rows = ls.map(l => {
    const o = OUTCOME[l.key], [r0, r1, r2] = l.range;
    const tip = `${o.label}: typical founder ${signedMoney(r1)} SEK against a job, 8 in 10 between ${signedMoney(r0)} and ${signedMoney(r2)}. ${pct(l.ahead)} end ahead. ${pct(l.share)} of founders.`;
    return `<div class="row" data-tip="${esc(tip.replace(/ MSEK SEK/g, ' MSEK'))}"><span class="l">${o.label}</span><span class="fd-track">${grid}
      <span class="rg" style="left:${x(r0)};width:calc(${x(r2)} - ${x(r0)});background:${o.color}"></span><span class="dt" style="left:${x(r1)};background:${o.color}"></span></span>
      <span class="v ${r1 >= 0 ? 'fd-pos' : 'fd-neg'}">${signedMoney(Math.abs(r1) >= 1e6 ? r1 : Math.round(r1 / 1000) * 1000)}</span></div>`;
  }).join('');
  return `<div class="grp"><span class="t">${title}</span>${axis}<span></span></div>${rows}`;
}
function gainCard() {
  const { S, futFull } = state, alt = +S.founder.altSalary || 0;
  const head = cardHead('Ahead of a job, or behind', `What each founder ends with against a ${sek(alt)} job, by outcome. Typical founder as a dot, and the range 8 in 10 fall in.`, { tip: TIPS.gain, menu: !!(futFull && futFull.founders), extra: badge(true) });
  if (!futFull || !futFull.founders) return card(head + loading());
  const fs = futFull.founders;
  const g1 = gainGroup('Without equity', NO_EQUITY, fs), g2 = gainGroup('With equity', EQUITY, fs);
  return card(head + `<div class="fd-gain">${g1}${g2}</div><p class="fd-note">${g1 && g2 ? 'The two groups use different scales, because equity is worth far more than the rest. ' : ''}SEK, typical founder in each outcome.</p>`, { csv: 'fd-gain', updating: updating() });
}
registerCsv('fd-gain', () => {
  const fs = state.futFull.founders;
  return [['Outcome', 'Founders, all futures', 'Gain against a job, low tenth (SEK)', 'Typical', 'High tenth', 'Share ahead'], ...ORDER.map(k => { const l = line(fs, k); return [OUTCOME[k].label, l.n, ...l.range, l.ahead]; })];
});

// ---------- what founders get, on average (all futures)
function avgCard() {
  const { futFull } = state;
  const head = cardHead('What founders get, on average', 'Per founder in each outcome, thousand SEK.', { tip: LOCAL_TIPS.table, menu: !!(futFull && futFull.founders), extra: badge(true) });
  if (!futFull || !futFull.founders) return card(head + loading());
  const fs = futFull.founders, ls = ORDER.map(k => line(fs, k)).filter(l => l.n > 0);
  const td = v => `<td class="r">${kSek(v)}</td>`;
  const body = `<div class="scroll-x"><table class="table fd-table"><thead><tr><th>Outcome</th><th class="r">Months</th><th class="r">Salary</th><th class="r">Profit share</th><th class="r">Equity sold</th><th class="r">Equity on paper</th><th class="r">A job instead</th><th class="r">Ahead by</th></tr></thead>
    <tbody>${ls.map(l => `<tr><td><span class="fd-sw" style="background:${OUTCOME[l.key].color}"></span>${OUTCOME[l.key].label}</td><td class="r">${Math.round(l.months)}</td>${td(l.salary)}${td(l.profit)}${td(l.cash)}${td(l.paper)}${td(l.job)}<td class="r ${l.gain >= 0 ? 'fd-pos' : 'fd-neg'}">${l.gain > 0 ? '+' : ''}${kSek(l.gain)}</td></tr>`).join('')}
    <tr class="total"><td>All founders</td><td class="r">${Math.round(fs.all.months)}</td>${td(fs.all.salary)}${td(fs.all.profit)}${td(fs.all.cash)}${td(fs.all.paper)}${td(fs.all.job)}<td class="r ${fs.all.gain >= 0 ? 'fd-pos' : 'fd-neg'}">${fs.all.gain > 0 ? '+' : ''}${kSek(fs.all.gain)}</td></tr></tbody></table></div>
    <p class="t-caption subtle">Averages, so a few large outcomes pull them up. The chart above shows the typical founder.</p>`;
  return card(head + body, { csv: 'fd-avg', updating: updating() });
}
registerCsv('fd-avg', () => {
  const fs = state.futFull.founders;
  return [['Outcome', 'Founders', 'Months', 'Salary (SEK)', 'Profit share', 'Equity sold', 'Equity on paper', 'A job instead', 'Ahead by'],
    ...ORDER.map(k => line(fs, k)).concat([fs.all]).map(l => [l.key === 'all' ? 'All founders' : OUTCOME[l.key].label, l.n, l.months, l.salary, l.profit, l.cash, l.paper, l.job, l.gain])];
});

// ---------- every founder in the example future
function listCard() {
  const { ex, view } = state, filter = view.fdFilter || 'all', showAll = view.fdAll === '1';
  const rows = ex.rows.map((r, i) => ({ r, i })).filter(({ r }) => filter === 'all' || (filter === 'equity' ? EQUITY.includes(r.outcome) : filter === 'ahead' ? r.gain > 0 : r.gain <= 0))
    .sort((a, b) => b.r.gain - a.r.gain);
  const shown = showAll ? rows : rows.slice(0, 10);
  const head = cardHead('Every founder', `One per company in the example future, best first. ${ex.rows.length} founders.`, { tip: LOCAL_TIPS.list, extra: badge(false) });
  const seg = `<div>${segmented('fdFilter', [['all', 'All'], ['ahead', 'Ahead of a job'], ['behind', 'Behind'], ['equity', 'With equity']], filter)}</div>`;
  const m = v => (Math.abs(v) >= 1e6 ? msek(v) : sek(v));
  const body = rows.length ? `<div class="scroll-x"><table class="table fd-table"><thead><tr><th>Company</th><th>Outcome</th><th class="r">Months</th><th class="r">Salary</th><th class="r">Profit share</th><th class="r">Equity</th><th class="r">A job instead</th><th class="r">Ahead by</th></tr></thead>
    <tbody>${shown.map(({ r }) => `<tr><td>${esc(r.name)}</td><td><span class="fd-sw" style="background:${OUTCOME[r.outcome].color}"></span>${OUTCOME[r.outcome].label}</td><td class="r">${r.months}</td><td class="r">${m(r.salary)}</td><td class="r">${m(r.profit)}</td><td class="r">${r.cash ? m(r.cash) + ' sold' : r.paper ? m(r.paper) + ' paper' : '0'}</td><td class="r">${m(r.job)}</td><td class="r ${r.gain > 0 ? 'fd-pos' : 'fd-neg'}">${signedMoney(r.gain)}</td></tr>`).join('')}</tbody></table></div>
    ${rows.length > 10 ? `<div><button class="btn ghost sm" data-action="fd-all">${showAll ? 'Show the first 10' : `Show all ${rows.length}`}</button></div>` : ''}`
    : emptyState('No founders here', 'No founder in the example future fits this filter.');
  return card(head + seg + body, { csv: 'fd-list' });
}
registerCsv('fd-list', () => [['Company', 'Profile', 'Outcome', 'Months', 'Salary (SEK)', 'Profit share', 'Equity sold', 'Equity on paper', 'A job instead', 'Ahead by', 'Ahead by in cash'],
  ...state.ex.rows.map(r => [r.name, r.profile, OUTCOME[r.outcome].label, r.months, r.salary, r.profit, r.cash, r.paper, r.job, r.gain, r.gainCash])]);

// ---------- the deal
function dealCard() {
  const S = state.S, SP = F.spinOf(S);
  const rows = [['Salary while inside the Factory', `${sek(S.newCompany.salary)} a month`, 'Set in A new company, on Companies', 'companies'],
    ['Profit share while inside', `${100 - S.factoryShare}% of the company’s profit`, 'Set in Profit share, on Cash & runway', 'cash'],
    ['At a spin-off', `${100 - SP.own}% of the company, then diluted by its funding rounds`, 'Set in Spin-off, on Investors', 'investors']];
  return card(cardHead('The deal', 'What a founder gets, and where each part is set.', { tip: LOCAL_TIPS.deal, menu: false }) +
    `<div class="fd-deal">${rows.map(([k, v, w, go]) => `<div class="r"><span class="k">${k}</span><span class="v">${v}</span><a href="#/${go}">${w}</a></div>`).join('')}</div>`);
}

function inputs() {
  const { S, baseS } = state;
  const ctl = `<div class="sentence"><span>A job would pay</span>${field('founder.altSalary', { min: 0, max: 1e6, int: true, w: 'w120', unit: 'SEK', label: 'A job would pay, SEK a month' })}<span>a month</span></div>
    <p class="note">Salary, profit share and the spin-off stake have one home each, listed in The deal above.</p>
    ${changedLine(['founder.altSalary'], `The baseline compares with a ${sek(baseS.founder.altSalary)} job.`)}`;
  return card(cardHead('Inputs on this page', 'What founders are compared with. Change it and everything updates.', { menu: false }) +
    `<div><div class="lever"><div class="about"><div class="name">${isChanged(['founder.altSalary']) ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>A job instead</span>${tag('belief')}</div><p>What the same person would earn in a normal job, for the same months.</p></div><div class="controls">${ctl}</div></div></div>`);
}

export default {
  key: 'founders', title: 'Founders', icon: 'founders', desc: 'Does the deal beat a job for the founder?',
  render() {
    if (!state.ex) return loading('Working out the plan');
    return [header(), outcomeCard(), gainCard(), avgCard(), listCard(), dealCard(), inputs()].join('');
  },
  actions: {
    'fd-all': (el, e, { view, setView }) => setView('fdAll', view.fdAll === '1' ? '0' : '1'),
  },
};
