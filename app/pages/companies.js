// Companies: how many start, how far they get, what a company costs, and every company in the example future.
import { state, F, update, applySource } from '../store.js';
import { timeChart, COLORS as C } from '../charts.js';
import { msek, sek, cal, calYear, pct, esc, group, niceTicks } from '../format.js';
import { card, cardHead, field, tag, segmented, selectBox, legend, icon, registerCsv, injectCss, fmtInput, parseInput, getPath, dialog, exHead } from '../ui.js';
import { TIPS } from '../tips.js';
import { PROFILE, PROFILE_KEYS, monthCard, monthRow, changedLine, isChanged, baseName, loading, emptyState } from './common.js';

const PROFILE_ONE = { strong: 'Breakout', average: 'Steady', weak: 'Weak', none: 'No customer' };
const PAGE_SIZE = 20;
const kfmt = v => { const r = Math.round(v / 1000); return r === 0 ? '0' : (r < 0 ? '−' : '') + group(Math.abs(r)) + 'k'; };

injectCss('companies', `
.co-funnel { display: flex; flex-direction: column; gap: 10px; }
.co-funnel .fr { display: grid; grid-template-columns: 150px 1fr 48px 260px; gap: 12px; align-items: center; font-size: 13px; line-height: 18px; }
.co-funnel .bar { height: 20px; background: transparent; position: relative; }
.co-funnel .bar span { position: absolute; left: 0; top: 0; bottom: 0; background: ${C.blue}; border-radius: 2px; min-width: 2px; }
.co-cost { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.co-cost .box { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 12px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.co-list td { padding-top: 8px; padding-bottom: 8px; }
.co-list tbody tr { cursor: pointer; }
.co-list tbody tr:hover td { background: var(--muted); }
.co-list .nm { display: inline-flex; gap: 8px; align-items: center; font-weight: 500; }
.co-list td.st-off { color: var(--subtle-foreground); }
.co-list .life svg { display: block; }
.co-tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.co-search { width: 200px; }
.co-tools .select { width: 150px; min-width: 0; height: 32px; }
.co-list .badge { height: 18px; }
.co-search input { text-align: left; }
.co-flip { transform: rotate(180deg); }
.co-pager { display: flex; gap: 8px; align-items: center; }
.drawer.co-drawer { width: 560px; }
.co-drawer .db { gap: 0; padding: 0 20px; }
.co-drawer .sec { padding: 20px 0; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 10px; }
.co-drawer .sec:last-child { border-bottom: 0; }
.co-drawer .sec h4 { margin: 0; font-size: 13px; line-height: 18px; font-weight: 600; }
.co-drawer .sec > p { font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.co-drawer .g2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.co-drawer .g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.co-drawer .lab { display: flex; flex-direction: column; gap: 4px; font-size: 12px; line-height: 16px; color: var(--muted-foreground); min-width: 0; }
.co-drawer .lab .field, .co-drawer .lab .select { width: 100%; min-width: 0; }
.co-drawer .lab .select select { min-width: 0; width: 100%; }
.co-drawer .select { height: 32px; }
.co-drawer .sentence .select { width: 88px; min-width: 0; flex: none; }
.co-drawer .ms { display: grid; grid-template-columns: 1fr 1fr 28px; gap: 8px 12px; align-items: center; }
.co-drawer .ms .hd { font-size: 12px; line-height: 16px; color: var(--subtle-foreground); }
.co-drawer textarea { width: 100%; min-height: 96px; border: 1px solid var(--input); border-radius: var(--radius-md); padding: 8px 10px; font: inherit; font-size: 13px; line-height: 18px; resize: vertical; }
.co-drawer textarea:focus { outline: 0; border: 2px solid var(--ring); padding: 7px 9px; }
.co-drawer .df { padding: 12px 20px; border-top: 1px solid var(--border); display: flex; align-items: center; }
.co-drawer .df .remove { color: var(--destructive); font-weight: 400; }
.co-chart text { font-size: 12px; fill: var(--subtle-foreground); }
`);

// ---------- one company in the example future
function statusAt(t, m) {
  if (t.unborn) return 'Never started';
  if (m < t.start) return 'Not started';
  if (t.soldAt && m >= t.soldAt) return 'Sold';
  if (t.failedAt && m >= t.failedAt) return 'Shut down';
  if (t.off[m]) return 'Spun off';
  const ph = t.phase[m];
  if (ph === 'wind') return 'Winding down';
  if (t.killedAt && m > t.killedAt) return 'Stopped';
  return { build: 'Building', loss: 'Loss-making', profit: 'Profitable' }[ph] || 'Stopped';
}
// Counted the same way on every card: inside means running in the Factory this month; a company that is winding down
// counts as stopped; a company that has left counts as spun off whether it is still held, sold or closed since.
const INSIDE = new Set(['Building', 'Loss-making', 'Profitable']);
const GONE = new Set(['Stopped', 'Winding down']);
const LEFT = new Set(['Spun off', 'Sold', 'Shut down']);
const RUNNING = new Set(['Building', 'Loss-making', 'Profitable', 'Winding down']);   // still has costs this month
const resultAt = (t, m) => (t.gp[m] || 0) - (t.people[m] || 0) - (t.other[m] || 0) - (t.acq[m] || 0);
const LIFE = { build: '#d4d4d8', loss: C.red, profit: C.blue, off: C.teal, wind: '#e4e4e7' };

function lifeBar(t, H, m, w) {
  const x = mm => (mm - 1) / (H - 1) * w;
  let s = `<svg width="${w}" height="14" aria-hidden="true"><line x1="0" x2="${w}" y1="7" y2="7" stroke="#e4e4e7"/>`;
  if (!t.unborn) {
    let a = t.start;
    const last = Math.min(H, t.lastMonth || H);
    const key = mm => (t.off[mm] ? 'off' : t.phase[mm]);
    while (a <= last) {
      const k = key(a); let b = a;
      while (b + 1 <= last && key(b + 1) === k) b++;
      if (LIFE[k]) s += `<rect x="${x(a).toFixed(1)}" y="2" width="${Math.max(2, x(b + 1) - x(a)).toFixed(1)}" height="10" rx="1" fill="${LIFE[k]}"/>`;
      a = b + 1;
    }
    if (t.killedAt && !t.spunAt) { const kx = Math.min(w - 3, x(t.killedAt) + 4); s += `<path d="M${kx - 2.5} 4.5l5 5M${kx + 2.5} 4.5l-5 5" stroke="${C.red}" stroke-width="1.2"/>`; }
  }
  s += `<line x1="${x(m).toFixed(1)}" x2="${x(m).toFixed(1)}" y1="0" y2="14" stroke="${C.mid}"/></svg>`;
  return s;
}

// ---------- the companies of the example future joined with the plan's
function rowsOf() {
  const { ex, S } = state, R = ex.R;
  const drawn = new Map(ex.S.companies.map(c => [c.id, c]));
  const plan = new Map((S.companies || []).map(c => [c.id, c]));
  return R.companies.map(t => ({ t, c: drawn.get(t.id) || {}, p: plan.get(t.id) || null }));
}

// ---------- this month
function monthTiles() {
  const r = monthRow();
  return monthCard([
    ['Inside', String(r.nActive), 'companies'],
    ['Building', String(r.nBuild), 'No customer yet'],
    ['Loss-making', String(r.nLoss), 'Revenue below costs'],
    ['Profitable', String(r.nProfit), 'After their own costs'],
    ['Stopped so far', String(r.killedSoFar), `Of ${r.startedSoFar} started`],
    ['Revenue', sek(r.revenue), `${sek(r.revenueOwn)} on the Factory’s books`],
  ]);
}

// ---------- funnel
function funnelData() {
  const { ex } = state, R = ex.R, H = R.H, S = ex.S, rv = +S.rules.reviewMonth || 0;
  const C0 = R.companies.filter(c => !c.unborn && c.start <= H);
  const cust = C0.filter(c => c.firstRevenue > 0);
  const old = C0.filter(c => H - c.start + 1 >= rv);
  const passed = old.filter(c => !(c.killedAt && c.killedAt - c.start + 1 <= rv));
  const spun = C0.filter(c => c.spunAt > 0), sold = C0.filter(c => c.soldAt > 0), closed = C0.filter(c => c.failedAt > 0 && !(c.soldAt > 0)).length;
  const share = (a, b) => (b ? Math.round(a / b * 100) + '%' : '–');
  return [
    ['Started', C0.length, 'Every company the Factory started'],
    ['Got a customer', cust.length, `${share(cust.length, C0.length)} of those started`],
    ['Passed the review', passed.length, `${share(passed.length, old.length)} of those old enough to reach it`],
    ['Spun off', spun.length, `${share(spun.length, passed.length)} of those that passed the review`],
    ['Sold', sold.length, `${share(sold.length, spun.length)} of those spun off${closed ? `. ${closed} more closed after leaving` : ''}`],
  ];
}
function funnelCard() {
  const S = state.S, rows = funnelData(), max = Math.max(1, rows[0][1]);
  const never = state.ex.R.companies.filter(c => c.unborn).length;
  return card(exHead('How far companies get', `All ${rows[0][1]} companies started over ${S.years} years in the example future, and how many reach each stage.${never ? ` ${never} more never start.` : ''}`, { tip: TIPS.funnel }) +
    `<div class="co-funnel">${rows.map(([l, n, sub]) => `<div class="fr"><span>${l}</span><span class="bar"><span style="width:${(n / max * 100).toFixed(1)}%"></span></span><span class="num" style="text-align:right">${n}</span><span class="t-caption muted">${sub}</span></div>`).join('')}</div>`,
  { csv: 'co-funnel' });
}
registerCsv('co-funnel', () => [['Stage', 'Companies', 'Note'], ...funnelData()]);

// ---------- what a typical company of each profile costs
let costCache = { key: '', res: null };
function typicalPaths() {
  const S = state.S, key = JSON.stringify([S.profiles, S.newCompany, S.rules, S.spin, S.loadPct, S.factoryShare, S.years]);
  if (costCache.key === key) return costCache.res;
  const res = {};
  for (const p of PROFILE_KEYS) {
    const c = Object.assign({}, F.profileValues(S.profiles[p] || {}), { id: -1, name: 'Typical', profile: p, start: 1, killAt: 0, keep: false, rules: true,
      people: S.newCompany.people, salary: S.newCompany.salary, other: S.newCompany.other });
    let P;
    try { P = F.companyPath(c, S); } catch (e) { P = null; }
    const vals = [], N = 36;
    let cover = 0, used = 0, end = N;
    if (P) {
      if (P.spunAt && P.spunAt <= N) end = P.spunAt - 1;
      if (P.killedAt && P.killedAt <= N) end = Math.min(end, P.killedAt);
      for (let m = 1; m <= N; m++) {
        const v = m <= end ? resultAt(P, m) : null;
        vals.push(v);
        if (v != null && !cover) { if (v >= 0 && used > 0) cover = m; else if (v < 0) used -= v; }
      }
    }
    res[p] = { vals, cover, used, killedAt: P ? P.killedAt : 0, spunAt: P ? P.spunAt : 0, reason: P ? P.reason : '' };
  }
  costCache = { key, res };
  return res;
}
function costCard(W) {
  const T = typicalPaths(), all = PROFILE_KEYS.flatMap(p => T[p].vals).filter(v => v != null);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all), 3), Y = { lo: ticks[0], hi: ticks[ticks.length - 1], ticks };
  const w = Math.floor((W.full - 36) / 4 - 26), rv = state.S.rules.reviewMonth;
  const box = p => {
    const d = T[p], marks = [];
    let line1, line2;
    if (d.cover) { marks.push({ x: d.cover, y: d.vals[d.cover - 1], color: '#16a34a' }); line1 = `Pays for itself in month ${d.cover}`; line2 = `Costs ${sek(d.used)} to get there`; }
    else if (d.killedAt && d.killedAt <= 36) { marks.push({ x: d.killedAt, y: d.vals[d.killedAt - 1] || 0, color: C.red }); line1 = `Stopped in month ${d.killedAt}`; line2 = `Costs ${sek(d.used)} first`; }
    else { line1 = 'Never in three years'; line2 = `Costs ${sek(d.used)} over three years`; }
    if (d.spunAt && d.spunAt <= 36) line1 += `, spun off in month ${d.spunAt}`;
    const chart = timeChart({ id: 'cocost-' + p, w, h: 150, n: 36, yDomain: Y, left: 40, top: 12, click: () => {},
      labels: [1, 12, 24, 36].map(m => ({ x: m, y: Y.lo, dy: 16, text: String(m), cls: '', anchor: m === 1 ? 'start' : m === 36 ? 'end' : 'middle' })),
      yFmt: v => (v > 0 ? '+' : '') + kfmt(v), label: `Monthly result of a typical ${PROFILE_ONE[p].toLowerCase()} company`,
      layers: [{ type: 'line', values: d.vals, color: C.ink, width: 1.6 }], marks,
      hover: m => (d.vals[m - 1] == null ? `<div class="tt-title">Company month ${m}</div><div>${d.killedAt && m >= d.killedAt ? 'Stopped' : 'Spun off'}</div>` : `<div class="tt-title">Company month ${m}</div><div>Result ${sek(d.vals[m - 1])} a month</div>`) });
    return `<div class="box"><span class="t-small-strong">${PROFILE[p].label}</span>${chart}<span class="t-small">${line1}</span><span class="t-caption muted">${line2}</span></div>`;
  };
  return card(cardHead('What a company costs until it pays for itself', 'Monthly result of a typical company in each profile, over its first three years. Below the line it costs the Factory money.', { tip: TIPS.coCost }) +
    `<div class="co-cost">${PROFILE_KEYS.map(box).join('')}</div><p class="t-caption subtle">Thousand SEK a month, by company month. The result is revenue after direct costs, minus the company’s people and other costs. Review in month ${rv}.</p>`,
  { csv: 'co-cost' });
}
registerCsv('co-cost', () => {
  const T = typicalPaths();
  return [['Company month', ...PROFILE_KEYS.map(p => PROFILE[p].label + ' (SEK a month)')], ...Array.from({ length: 36 }, (_, i) => [i + 1, ...PROFILE_KEYS.map(p => T[p].vals[i] == null ? '' : T[p].vals[i])])];
});

// ---------- cohorts
function cohortData() {
  const { S, ex } = state, R = ex.R, H = R.H, by = new Map();
  for (const t of R.companies) {
    if (t.unborn || t.start > H) continue;
    const y = calYear(S, t.start);
    const o = by.get(y) || { y, started: 0, stopped: 0, inside: 0, spun: 0, sold: 0 };
    o.started++;
    const st = statusAt(t, H);
    if (LEFT.has(st)) { o.spun++; if (st === 'Sold') o.sold++; } else if (GONE.has(st)) o.stopped++; else o.inside++;
    by.set(y, o);
  }
  const ys = [...by.keys()];
  if (!ys.length) return [];
  const out = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.push(by.get(y) || { y, started: 0, stopped: 0, inside: 0, spun: 0, sold: 0 });
  return out;
}
function cohortCard() {
  const S = state.S, rows = cohortData(), K = ['started', 'stopped', 'inside', 'spun', 'sold'];
  const tot = K.reduce((o, k) => (o[k] = rows.reduce((s, r) => s + r[k], 0), o), {});
  return card(exHead('Year by year', `What happened to the companies started each year, by the end of the forecast in ${cal(S, S.years * 12)}.`, { tip: TIPS.cohorts }) +
    `<table class="table"><thead><tr><th>Started in</th><th class="r">Started</th><th class="r">Stopped</th><th class="r">Still inside</th><th class="r">Spun off</th><th class="r">Of those, sold</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${r.y}</td>${K.map(k => `<td class="r">${r[k]}</td>`).join('')}</tr>`).join('')}
    <tr class="total"><td>All years</td>${K.map(k => `<td class="r">${tot[k]}</td>`).join('')}</tr></tbody></table>`,
  { csv: 'co-cohorts' });
}
registerCsv('co-cohorts', () => [['Started in', 'Started', 'Stopped', 'Still inside', 'Spun off', 'Of those, sold'], ...cohortData().map(r => [r.y, r.started, r.stopped, r.inside, r.spun, r.sold])]);

// ---------- the list
function listRows() {
  const m = state.month, v = state.view, q = (v.coSearch || '').trim().toLowerCase(), prof = v.coProfile || 'all', filt = v.coFilter || 'all';
  const all = rowsOf().map(r => Object.assign(r, { status: statusAt(r.t, m) }));
  const counts = { all: all.length, inside: all.filter(r => INSIDE.has(r.status)).length, spun: all.filter(r => LEFT.has(r.status)).length, stopped: all.filter(r => GONE.has(r.status)).length };
  const rows = all.filter(r => (filt === 'all' || (filt === 'inside' ? INSIDE.has(r.status) : filt === 'spun' ? LEFT.has(r.status) : GONE.has(r.status)))
    && (prof === 'all' || r.t.profile === prof) && (!q || r.t.name.toLowerCase().includes(q)));
  return { rows, counts };
}
function listCard(W) {
  const { S, ex, view } = state, m = state.month, H = ex.R.H;
  const { rows, counts } = listRows();
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE)), pg = Math.min(pages - 1, Math.max(0, +view.coPage || 0));
  const shown = rows.slice(pg * PAGE_SIZE, pg * PAGE_SIZE + PAGE_SIZE);
  const lifeW = Math.max(160, Math.round(W.full - 780));
  const filt = view.coFilter || 'all';
  const tools = `<div class="co-tools">${segmented('coFilter', [['all', `All ${counts.all}`], ['inside', `Inside ${counts.inside}`], ['spun', `Spun off ${counts.spun}`], ['stopped', `Stopped ${counts.stopped}`]], filt)}
    <span class="field text co-search">${icon('search', 's14')}<input type="text" data-co-search aria-label="Search companies" placeholder="Search" value="${esc(view.coSearch || '')}"></span>
    ${selectBox('coProfile', [['all', 'All profiles'], ...PROFILE_KEYS.map(k => [k, PROFILE_ONE[k]])], view.coProfile || 'all')}
    <span class="spacer"></span><button class="btn outline sm" data-action="co-add">${icon('plus', 's14')}Add a company</button></div>`;
  const body = shown.map(({ t, p, status }) => {
    const real = p && p.keep;
    const res = m >= t.start && RUNNING.has(status) ? resultAt(t, m) : 0;
    const live = RUNNING.has(status) || status === 'Spun off';
    return `<tr data-action="co-open" data-id="${t.id}" data-key="co${t.id}" tabindex="0"><td><span class="nm">${esc(t.name)}${real ? '<span class="badge">Real</span>' : ''}</span></td><td>${PROFILE_ONE[t.profile]}</td>
      <td>${t.unborn ? '–' : cal(S, t.start)}</td><td class="r">${m >= t.start ? group(t.payers[m] || 0) : '–'}</td><td class="r">${m >= t.start ? kfmt(t.mrr[m] || 0) : '–'}</td>
      <td class="r ${res < 0 ? 'danger' : ''}">${m >= t.start && RUNNING.has(status) ? kfmt(res) : '–'}</td><td class="${live ? '' : 'st-off'}">${status}</td><td class="life">${lifeBar(t, H, m, lifeW)}</td></tr>`;
  }).join('');
  const pager = pages > 1 ? `<div class="co-pager"><span class="t-caption muted">${pg * PAGE_SIZE + 1}–${Math.min(rows.length, (pg + 1) * PAGE_SIZE)} of ${rows.length}</span>
    <button class="icon-btn sm outline" data-action="co-page" data-p="${pg - 1}" aria-label="Previous page" ${pg === 0 ? 'disabled' : ''}>${icon('chevron-right', 's14 co-flip')}</button>
    <button class="icon-btn sm outline" data-action="co-page" data-p="${pg + 1}" aria-label="Next page" ${pg >= pages - 1 ? 'disabled' : ''}>${icon('chevron-right', 's14')}</button></div>` : '';
  return card(exHead('All companies', `Figures for ${cal(S, m)}. The bar shows each company’s life over the ${S.years} years. Click a row to edit the company.`) + tools +
    (shown.length ? `<table class="table co-list"><thead><tr><th>Company</th><th>Profile</th><th>Started</th><th class="r">Customers</th><th class="r">Revenue / mo</th><th class="r">Result / mo</th><th>Status</th><th>Life, ${S.startYear} to ${calYear(S, H)}</th></tr></thead><tbody>${body}</tbody></table>`
      : emptyState('No companies match', 'Try another filter or search.', `<button class="btn outline sm" data-action="co-clear">Clear the filters</button>`)) +
    `<div class="hstack">${legend([{ label: 'Building', color: LIFE.build }, { label: 'Loss-making', color: LIFE.loss }, { label: 'Profitable', color: LIFE.profit }, { label: 'Spun off', color: LIFE.off }, { label: 'Winding down', color: LIFE.wind }])}<span class="spacer"></span>${pager}</div>`,
  { csv: 'co-list' });
}
registerCsv('co-list', () => {
  const { S } = state, m = state.month;
  return [['Company', 'Real', 'Profile', 'Start month', 'Started', `Customers ${cal(S, m)}`, 'Revenue a month (SEK)', 'Result a month (SEK)', 'Status', 'Stopped in month', 'Reason', 'Spun off in month', 'Sold in month'],
    ...rowsOf().map(({ t, p }) => [t.name, p && p.keep ? 'yes' : '', PROFILE_ONE[t.profile], t.start, cal(S, t.start), m >= t.start ? t.payers[m] || 0 : '', m >= t.start ? t.mrr[m] || 0 : '', m >= t.start ? resultAt(t, m) : '',
      statusAt(t, m), t.killedAt || '', t.reason || '', t.spunAt || '', t.soldAt || ''])];
});

// ---------- inputs on this page
function lever(name, kind, desc, controls, changed) {
  return `<div class="lever"><div class="about"><div class="name">${changed ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>${name}</span>${tag(kind)}</div><p>${desc}</p></div><div class="controls">${controls}</div></div>`;
}
// a plan field handled here, so a change can do more than set one value (odds switch the source to own odds)
function pfield(path, opt = {}) {
  const inv = pInvalid[path], v = getPath(state.S, path);
  return `<span class="field ${opt.w || 'w72'} ${inv ? 'invalid' : ''}" ${inv ? `data-tip="${esc(inv.message)}"` : ''}><input type="text" inputmode="decimal" aria-label="${esc(opt.label || path)}" data-pf="${path}"
    ${opt.min != null ? `data-min="${opt.min}"` : ''} ${opt.max != null ? `data-max="${opt.max}"` : ''} ${opt.int ? 'data-int="1"' : ''} value="${esc(inv ? inv.value : fmtInput(v))}">${opt.unit ? `<span class="unit">${opt.unit}</span>` : ''}</span>`;
}
const pInvalid = {};
function inputsCard() {
  const { S, baseS } = state, I = S.intake, bn = baseName(), H = S.years * 12;
  const n = S.newCompany, load = (+S.loadPct || 0) / 100;
  const perCo = n.people * n.salary * (1 + load) + n.other;
  const mix = F.outcomeMix(I);
  const src = F.SOURCES.find(s => s.key === I.source);
  const intake = lever('New companies', 'lever', 'How many companies start each year, and for how many years new ones keep starting.',
    `<div class="sentence">${field('intake.y1', { min: 0, max: 200, int: true, w: 'w56', label: 'Companies in year one' })}<span>in year one, then</span>${field('intake.later', { min: 0, max: 200, int: true, w: 'w56', label: 'Companies a year after that' })}<span>a year, for</span>${field('intake.years', { min: 1, max: S.years, int: true, w: 'w56', label: 'Years companies keep starting' })}<span>years</span></div>
    <p class="note">${state.ex.R.summary.planned} companies by ${cal(S, Math.min(I.years, S.years) * 12)}.</p>
    ${changedLine(['intake.y1', 'intake.later', 'intake.years'], `The ${bn} starts ${baseS.intake.y1} in year one and ${baseS.intake.later} a year after, for ${baseS.intake.years} years.`, { action: 'co-reset', extra: 'data-paths="intake.y1,intake.later,intake.years"' })}`,
    isChanged(['intake.y1', 'intake.later', 'intake.years']));
  const newCo = lever('A new company', 'lever', 'What a company costs the Factory when it starts, and when it hires.',
    `<div class="sentence"><span>It starts with</span>${field('newCompany.people', { min: 0, max: 20, int: true, w: 'w56', label: 'People paid in a new company' })}<span>${n.people === 1 ? 'person' : 'people'} paid</span>${field('newCompany.salary', { min: 0, max: 1e6, w: 'w104', unit: 'SEK', label: 'Salary a month' })}<span>a month, plus</span>${field('newCompany.other', { min: 0, max: 1e7, w: 'w104', unit: 'SEK', label: 'Other costs a month' })}<span>in other costs</span></div>
    <div class="sentence"><span>It hires one more person for every</span>${field('newCompany.hireMrr', { min: 1000, max: 1e8, w: 'w120', unit: 'SEK', label: 'Monthly revenue per extra hire' })}<span>of monthly revenue</span></div>
    <p class="note">With ${Math.round(load * 100)}% salary overhead that is ${sek(perCo)} a month per company.</p>
    ${changedLine(['newCompany'], `The ${bn} starts with ${baseS.newCompany.people} at ${sek(baseS.newCompany.salary)} plus ${sek(baseS.newCompany.other)}.`)}`, isChanged(['newCompany']));
  const odds = lever('Success odds', 'belief', 'How many companies work out. These come from the Odds picked at the top. Changing a number switches Odds to own odds.',
    `<div class="sentence"><span>Odds from</span>${selectBox('oddsSource', [...F.SOURCES.map(s => [s.key, s.key === 'factory' ? 'Own estimate' : s.name]), ...(src ? [] : [['', 'Own odds']])], src ? src.key : '')}</div>
    <div class="sentence">${pfield('intake.success', { min: 0, max: 100, unit: '%', label: 'Share that succeed' })}<span>succeed, and</span>${pfield('intake.breakout', { min: 0, max: 100, unit: '%', label: 'Share of those that break out' })}<span>of those break out</span></div>
    <div class="sentence"><span>Of those that fail,</span>${pfield('intake.noTraction', { min: 0, max: 100, unit: '%', label: 'Share of failures with no customer' })}<span>never find a customer</span></div>
    <div class="sentence"><span>Size spread</span>${field('intake.spread', { min: 0, max: 100, unit: '%', label: 'Size spread' })}<span>and uncertainty of the success rate</span>${field('intake.shared', { min: 0, max: 100, unit: '%', label: 'Uncertainty of the success rate' })}</div>
    <p class="note">Of 100 companies, ${Math.round(mix.strong * 100)} break out, ${Math.round(mix.average * 100)} are steady, ${Math.round(mix.weak * 100)} are weak and ${100 - Math.round(mix.strong * 100) - Math.round(mix.average * 100) - Math.round(mix.weak * 100)} never find a customer.${src ? ` ${esc(src.note || '')}` : ''}</p>
    ${changedLine(['intake.success', 'intake.breakout', 'intake.noTraction', 'intake.spread', 'intake.shared'], `The ${bn} uses ${baseS.intake.success}/${baseS.intake.breakout}/${baseS.intake.noTraction}.`, { action: 'co-reset', extra: 'data-paths="intake.success,intake.breakout,intake.noTraction,intake.spread,intake.shared,intake.source"' })}`,
    isChanged(['intake.success', 'intake.breakout', 'intake.noTraction', 'intake.spread', 'intake.shared']));
  const stop = lever('Stopping a company', 'lever', 'The rules that stop a company that is not working, and how long a stopped company’s costs run on.',
    `<div class="sentence"><span>Stop a company with no customer after</span>${field('rules.noCustomer', { min: 1, max: 60, int: true, w: 'w56', label: 'Months without a customer' })}<span>months</span></div>
    <div class="sentence"><span>or with less than</span>${field('rules.reviewMrr', { min: 0, max: 10e6, int: true, w: 'w104', unit: 'SEK', label: 'Revenue bar at review, SEK a month' })}<span>a month in revenue at its review in month</span>${field('rules.reviewMonth', { min: 1, max: 60, int: true, w: 'w56', label: 'Review month' })}</div>
    <div class="sentence"><span>A stopped company’s costs run for</span>${field('rules.windDown', { min: 0, max: 24, int: true, w: 'w88', unit: +S.rules.windDown === 1 ? 'month' : 'months', label: 'Wind-down months' })}<span>more</span></div>
    ${changedLine(['rules.noCustomer', 'rules.reviewMrr', 'rules.reviewMonth', 'rules.windDown'], `The ${bn} stops at ${baseS.rules.noCustomer} months, ${sek(baseS.rules.reviewMrr)} at a review in month ${baseS.rules.reviewMonth}, with ${baseS.rules.windDown} month${baseS.rules.windDown === 1 ? '' : 's'} of costs after.`, { action: 'co-reset', extra: 'data-paths="rules.noCustomer,rules.reviewMrr,rules.reviewMonth,rules.windDown"' })}`,
    isChanged(['rules.noCustomer', 'rules.reviewMrr', 'rules.reviewMonth', 'rules.windDown']));
  // what a customer pays and how fast each kind of company grows: the beliefs that move the result most
  const P = S.profiles, BP = baseS.profiles, pct2 = k => P[k].tailMode === 'pct';
  const growthBox = (k, name) => `${field(`profiles.${k}.tail`, { min: 0, max: pct2(k) ? 100 : 1e6, w: 'w72', unit: pct2(k) ? '%' : '', label: `${name}: ${pct2(k) ? 'growth in customers a month, %' : 'new customers a month'}` })}<span>${pct2(k) ? '' : 'customers '}a month ${name}</span>`;
  const profPaths = ['profiles.strong.price', 'profiles.average.price', 'profiles.weak.price', 'profiles.strong.tail', 'profiles.average.tail'];
  const grow = lever('Prices and growth', 'belief', 'What one customer pays each month, and how fast the customers of a company grow once its first ones are in. Nobody knows these in advance. They are the partners’ own estimate and they move the result more than anything else.',
    `<div class="sentence"><span>A customer pays</span>${field('profiles.strong.price', { min: 0, max: 1e8, int: true, w: 'w104', unit: 'SEK', label: 'Price per customer at a breakout, SEK a month' })}<span>a month at a breakout,</span>${field('profiles.average.price', { min: 0, max: 1e8, int: true, w: 'w104', unit: 'SEK', label: 'Price per customer at a steady company, SEK a month' })}<span>at a steady company and</span>${field('profiles.weak.price', { min: 0, max: 1e8, int: true, w: 'w104', unit: 'SEK', label: 'Price per customer at a weak company, SEK a month' })}<span>at a weak one</span></div>
    <div class="sentence"><span>Customers grow by</span>${growthBox('strong', 'at a breakout')}<span>and by</span>${growthBox('average', 'at a steady company')}</div>
    <p class="note">Every future draws its own prices and growth around these. Risk &amp; sensitivity shows what 3 points of growth more or less does to the result.</p>
    ${changedLine(profPaths, `The ${bn} uses ${['strong', 'average', 'weak'].map(k => sek(+BP[k].price, false)).join(', ')} SEK and ${['strong', 'average'].map(k => fmtInput(+BP[k].tail) + (BP[k].tailMode === 'pct' ? '%' : '')).join(' and ')} a month.`, { action: 'co-reset', extra: `data-paths="${profPaths.join(',')}"` })}`,
    isChanged(profPaths));
  return card(cardHead('Inputs on this page', 'The assumptions behind the companies. Change one and everything updates.', { menu: false }) + `<div>${intake}${newCo}${odds}${grow}${stop}</div>`, { cls: 'levers-card' });
}

// ---------- the company editor
// A made-up company is shown as the example future has it, the same company as its row in the table.
// A company the partners have set (keep) is shown as the plan has it.
function shownCo(id) {
  const plan = (state.S.companies || []).find(x => x.id === id);
  if (!plan || plan.keep) return plan || null;
  return state.ex.S.companies.find(x => x.id === id) || plan;
}
// The first change to a made-up company fixes it as the example future has it, then applies the change.
function adopt(c) {
  if (c.keep) return;
  const d = state.ex.S.companies.find(x => x.id === c.id);
  if (d) Object.assign(c, JSON.parse(JSON.stringify(d)));
  c.keep = true;
}
const coInvalid = {};
function cfield(c, path, opt = {}) {
  const key = c.id + ':' + path, inv = coInvalid[key];
  let v = getPath(c, path);
  if (v == null && opt.fallback != null) v = opt.fallback;
  return `<span class="field ${opt.w || ''} ${inv ? 'invalid' : ''} ${opt.text ? 'text' : ''}" ${opt.w ? '' : 'style="width:100%"'} ${inv ? `data-tip="${esc(inv.message)}"` : ''}><input type="text" ${opt.text ? '' : 'inputmode="decimal"'} aria-label="${esc(opt.label || path)}"
    data-co-id="${c.id}" data-co-path="${path}" ${opt.text ? 'data-co-kind="text"' : ''} ${opt.min != null ? `data-min="${opt.min}"` : ''} ${opt.max != null ? `data-max="${opt.max}"` : ''} ${opt.int ? 'data-int="1"' : ''}
    value="${esc(inv ? inv.value : opt.text ? (v || '') : fmtInput(v))}">${opt.unit ? `<span class="unit">${opt.unit}</span>` : ''}</span>`;
}
function cselect(c, path, options, value, label) {
  return `<label class="select"><select data-co-id="${c.id}" data-co-path="${path}" data-co-kind="select" aria-label="${esc(label)}" data-value="${esc(value)}">${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${icon('chevron-down', 's14')}</label>`;
}
function customerChart(c, coverM) {
  const N = 48, w = 504, h = 150, L = 32, R = 8, T = 22, B = 20, pw = w - L - R, ph = h - T - B;
  const plan = F.customersOf(c, N).slice(1);
  const acts = (c.actuals || []).filter(a => a.m >= 1 && a.m <= N);
  const hi = Math.max(1, ...plan, ...acts.map(a => +a.n || 0));
  const ticks = niceTicks(0, hi, 3), top = ticks[ticks.length - 1];
  const x = m => L + (m - 1) / (N - 1) * pw, y = v => T + ph - v / top * ph;
  let s = `<svg class="co-chart" width="100%" viewBox="0 0 ${w} ${h}" style="display:block;max-width:${w}px" role="img" aria-label="Planned customers over the first four years">`;
  for (const t of ticks) s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="#e4e4e7"/><text x="${L - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${group(t)}</text>`;
  [1, 12, 24, 36, 48].forEach(m => { s += `<text x="${x(m).toFixed(1)}" y="${h - 4}" text-anchor="${m === 1 ? 'start' : m === 48 ? 'end' : 'middle'}">${m === 48 ? '48' : 'Month ' + m}</text>`; });
  if (coverM && coverM <= N) s += `<line x1="${x(coverM).toFixed(1)}" x2="${x(coverM).toFixed(1)}" y1="${T - 12}" y2="${T + ph}" stroke="#16a34a" stroke-dasharray="3 3"/><text x="${(x(coverM) + 5).toFixed(1)}" y="${T - 4}" style="fill:#16a34a" text-anchor="${coverM > 34 ? 'end' : 'start'}">Covers its own costs from month ${coverM}</text>`;
  s += `<path d="${plan.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join('')}" fill="none" stroke="${C.ink}" stroke-width="1.6"/>`;
  acts.forEach(a => { s += `<circle cx="${x(a.m).toFixed(1)}" cy="${y(+a.n || 0).toFixed(1)}" r="3.5" fill="${C.cursor}"><title>Month ${a.m}: ${a.n} customers</title></circle>`; });
  return s + '</svg>';
}
function drawer() {
  const { S, ex, view } = state, id = view.coEdit;
  if (id == null) return '';
  const c = shownCo(+id);
  if (!c) return '';
  const t = ex.R.companies.find(x => x.id === c.id);
  const m = state.month, H = S.years * 12;
  let P = null;
  try { P = F.companyPath(Object.assign({}, c, { start: 1 }), S); } catch (e) { P = null; }
  let cover = 0;
  if (P) for (let k = 1; k <= Math.min(H, 120); k++) { if (P.phase[k] && resultAt(P, k) >= 0 && (P.mrr[k] || 0) > 0) { cover = k; break; } }
  const status = t ? statusAt(t, m) : '';
  const sub = `${PROFILE_ONE[c.profile]} profile, starts ${cal(S, c.start)}.${t && !t.unborn && m >= t.start ? ` ${status} in ${cal(S, m)} in the example future.` : ''}`;
  const equity = c.deal === 'equity';
  const tailUnit = c.tailMode === 'pct' ? '% a month' : 'a month';
  const curve = c.curve || [], acts = c.actuals || [];
  const msRows = (list, kind) => list.map((p, i) => `${cfield(c, `${kind}.${i}.m`, { min: 1, max: 600, int: true, label: `Company month, row ${i + 1}` })}${cfield(c, `${kind}.${i}.n`, { min: 0, max: 1e9, label: `Customers, row ${i + 1}` })}
    <button class="icon-btn sm" data-action="co-rm" data-kind="${kind}" data-i="${i}" aria-label="Remove row ${i + 1}" data-tip="Remove this row" ${kind === 'curve' && list.length < 2 ? 'disabled' : ''}>${icon('x', 's14')}</button>`).join('');
  const sp = F.spinOf(S);
  const ownDefault = Math.round((ex.V.own || 0) * 1000) / 10;
  return `<div class="drawer-back" data-action="co-close"></div>
  <aside class="drawer co-drawer" role="dialog" aria-modal="true" aria-label="Edit ${esc(c.name)}">
    <div class="dh"><div class="stack" style="gap:2px;flex:1;min-width:0"><div class="hstack"><h2 class="t-title">${esc(c.name)}</h2>${c.keep ? '<span class="badge">Real</span>' : ''}</div><p class="t-small muted">${sub}</p></div>
      <button class="icon-btn sm" data-action="co-close" aria-label="Close">${icon('x')}</button></div>
    <div class="db">
      <div data-key="co-alert">${c.keep ? '' : `<div class="alert info" style="margin-top:16px">${icon('info')}<div class="body"><span class="t-small">This is a made-up company, shown as it turns out in the example future. In other futures it turns out differently. If you change anything here it becomes a fixed company and stays as you set it in every future.</span></div></div>`}</div>
      <div class="sec"><h4>Customers</h4><p>Planned customers over the first four years. The dots are what really happened.</p>${customerChart(c, cover)}</div>
      <div class="sec"><h4>Basics</h4>
        <div class="g3"><label class="lab">Name${cfield(c, 'name', { text: true, label: 'Name' })}</label>
          <label class="lab">Profile${cselect(c, 'profile', PROFILE_KEYS.map(k => [k, PROFILE_ONE[k]]), c.profile, 'Profile')}</label>
          <label class="lab">Starts in month${cfield(c, 'start', { min: 1, max: H, int: true, unit: cal(S, c.start), label: 'Start month' })}</label></div>
        <div class="g2"><label class="lab">Deal${cselect(c, 'deal', [['', 'Started in the Factory'], ['equity', 'Outside company, funded for a share']], equity ? 'equity' : '', 'Deal')}</label>
          <label class="lab">Factory’s stake${cfield(c, 'own', { min: 0, max: 100, unit: '%', fallback: ownDefault, label: 'Factory’s stake' })}</label></div>
        <div class="sentence ${equity ? '' : 'hidden'}"><span>The Factory pays its losses for</span>${cfield(c, 'fundMonths', { min: 0, max: 120, int: true, w: 'w88', unit: 'months', label: 'Months of losses paid' })}<span>up to</span>${cfield(c, 'fundCap', { min: 0, max: 1e9, w: 'w120', unit: 'SEK', label: 'Most the Factory pays' })}</div>
      </div>
      <div class="sec"><h4>Customer plan</h4><p>Paying customers by the company’s own month. In between, the line is drawn straight.</p>
        <div class="ms"><span class="hd">Company month</span><span class="hd">Customers</span><span></span>${msRows(curve, 'curve')}</div>
        <div><button class="btn ghost sm" data-action="co-add-row" data-kind="curve">${icon('plus', 's14')}Add a milestone</button></div>
        <div class="sentence"><span>After that,</span>${cselect(c, 'tailMode', [['add', 'add'], ['pct', 'grow']], c.tailMode || 'add', 'After the last milestone')}${cfield(c, 'tail', { min: 0, max: 1e6, w: 'w120', unit: tailUnit, label: 'Growth after the last milestone' })}<span>and lose</span>${cfield(c, 'churn', { min: 0, max: 100, w: 'w120', unit: '% a month', label: 'Customers lost a month' })}</div>
      </div>
      <div class="sec"><h4>Pricing</h4>
        <div class="g3"><label class="lab">Price per customer${cfield(c, 'price', { min: 0, max: 1e8, unit: 'SEK a month', label: 'Price per customer' })}</label>
          <label class="lab">Share that pays${cfield(c, 'payShare', { min: 0, max: 100, unit: '%', label: 'Share that pays' })}</label>
          <label class="lab">Margin${cfield(c, 'margin', { min: -100, max: 100, unit: '%', label: 'Margin' })}</label></div></div>
      <div class="sec"><h4>Team and costs</h4>
        <div class="g3"><label class="lab">People${cfield(c, 'people', { min: 0, max: 100, int: true, label: 'People' })}</label>
          <label class="lab">Salary each${cfield(c, 'salary', { min: 0, max: 1e6, unit: 'SEK', label: 'Salary each' })}</label>
          <label class="lab">Other costs${cfield(c, 'other', { min: 0, max: 1e8, unit: 'SEK a month', label: 'Other costs' })}</label></div></div>
      <div class="sec"><h4>What really happened</h4><p>Real customer numbers. When you add one, the plan after it is redrawn from what happened.</p>
        <div class="ms ${acts.length ? '' : 'hidden'}"><span class="hd">Company month</span><span class="hd">Customers</span><span></span>${msRows(acts, 'actuals')}</div>
        <div><button class="btn ghost sm" data-action="co-add-row" data-kind="actuals">${icon('plus', 's14')}Add a month</button></div></div>
      <div class="sec"><h4>After a spin-off</h4><p>If revenue passes ${sek(sp.mrr)} a month the company leaves the Factory. The Factory keeps a ${sp.own}% stake. These rules are shared by all companies and set on the <a class="link plain" href="#/investors">Investors</a> page.</p></div>
      <div class="sec"><h4>Notes</h4><textarea data-co-id="${c.id}" data-co-path="notes" data-co-kind="text" aria-label="Notes">${esc(c.notes || '')}</textarea></div>
    </div>
    <div class="df"><button class="btn ghost sm remove" data-action="co-remove">Remove company</button><span class="spacer"></span><button class="btn outline sm" data-action="co-close">Close</button></div>
  </aside>`;
}

// ---------- editing: inputs in the drawer and the odds fields commit here
function setIn(o, path, v) {
  const ks = path.split('.');
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = v;
}
function check(el) {
  const v = parseInput(el.value), min = el.dataset.min, max = el.dataset.max;
  if (el.value.trim() === '') return { err: 'Enter a number' };
  if (!isFinite(v)) return { err: 'Enter a number, like 12 or 2.5' };
  if (el.dataset.int && !Number.isInteger(v)) return { err: 'Use a whole number' };
  if (min != null && v < +min) return { err: `Use ${min} or more` };
  if (max != null && v > +max) return { err: `Use ${max} or less` };
  return { v };
}
const timers = new Map();
function markInvalid(el, err) {
  const wrap = el.closest('.field');
  if (!wrap) return;
  wrap.classList.toggle('invalid', !!err);
  if (err) wrap.setAttribute('data-tip', err); else wrap.removeAttribute('data-tip');
}
function commitCo(el) {
  clearTimeout(timers.get(el)); timers.delete(el);
  const id = +el.dataset.coId, path = el.dataset.coPath, kind = el.dataset.coKind, key = id + ':' + path;
  const plan = (state.S.companies || []).find(c => c.id === id);
  if (!plan) return;
  let v;
  if (kind === 'text') { v = el.value; if (path === 'name' && !v.trim()) { coInvalid[key] = { value: v, message: 'Give the company a name' }; markInvalid(el, coInvalid[key].message); return; } }
  else if (kind === 'select') v = el.value;
  else { const r = check(el); if (r.err) { coInvalid[key] = { value: el.value, message: r.err }; markInvalid(el, r.err); return; } v = r.v; }
  delete coInvalid[key]; markInvalid(el, '');
  const shown = shownCo(id), before = getPath(shown, path);
  if (before === v || (before == null && v === '')) return;
  update(S => {
    const c = S.companies.find(x => x.id === id);
    if (!c) return;
    adopt(c);
    setIn(c, path, v);
    if (path === 'tailMode') c.tail = v === 'pct' ? 3 : 2;
  });
}
const ODDS = ['intake.success', 'intake.breakout', 'intake.noTraction'];
function commitPf(el) {
  clearTimeout(timers.get(el)); timers.delete(el);
  const path = el.dataset.pf, r = check(el);
  if (r.err) { pInvalid[path] = { value: el.value, message: r.err }; markInvalid(el, r.err); return; }
  delete pInvalid[path]; markInvalid(el, '');
  if (getPath(state.S, path) === r.v) return;
  update(S => { setIn(S, path, r.v); if (ODDS.includes(path)) S.intake.source = ''; });
}
let rerender = null;
document.addEventListener('input', e => {
  const s = e.target.closest && e.target.closest('[data-co-search]');
  if (s) { state.view.coSearch = s.value; state.view.coPage = 0; clearTimeout(timers.get(s)); timers.set(s, setTimeout(() => rerender && rerender('coSearch', s.value), 150)); return; }
  const el = e.target.closest && e.target.closest('[data-co-path], [data-pf]');
  if (!el || el.tagName === 'SELECT') return;
  const isPf = el.hasAttribute('data-pf');
  if (el.dataset.coKind !== 'text') { const r = check(el); markInvalid(el, r.err || ''); }
  clearTimeout(timers.get(el));
  timers.set(el, setTimeout(() => (isPf ? commitPf(el) : commitCo(el)), el.dataset.coKind === 'text' ? 700 : 500));
});
document.addEventListener('change', e => { const el = e.target.closest && e.target.closest('select[data-co-path]'); if (el) commitCo(el); });
document.addEventListener('focusout', e => {
  const el = e.target.closest && e.target.closest('[data-co-path], [data-pf]');
  if (el && timers.has(el)) (el.hasAttribute('data-pf') ? commitPf(el) : commitCo(el));
});
document.addEventListener('keydown', e => {
  const el = e.target.closest && e.target.closest('input[data-co-path], input[data-pf]');
  if (el && e.key === 'Enter') (el.hasAttribute('data-pf') ? commitPf(el) : commitCo(el));
  if (e.key === 'Escape' && state.view.coEdit != null && location.hash.startsWith('#/companies') && !document.querySelector('.menu, .dialog-back')) rerender && rerender('coEdit', null);
  const row = e.target.closest && e.target.closest('tr[data-action="co-open"]');
  if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); row.click(); }
});

export default {
  key: 'companies', title: 'Companies', icon: 'companies', desc: 'How many companies get through each stage, and what does each cost?',
  render({ W, setView }) {
    rerender = setView;
    if (!state.ex) return loading('Working out the plan');
    return [
      monthTiles(),
      funnelCard(),
      costCard(W),
      cohortCard(),
      listCard(W),
      inputsCard(),
      drawer(),
    ].join('');
  },
  actions: {
    seg: (a, e, { setView, view }) => { if (a.dataset.name === 'coFilter') view.coPage = 0; setView(a.dataset.name, a.dataset.value); },
    'select:coProfile': (s, { view, setView }) => { view.coPage = 0; setView('coProfile', s.value); },
    'select:oddsSource': s => { if (s.value) applySource(s.value); },
    'co-page': (a, e, { setView }) => setView('coPage', +a.dataset.p),
    'co-clear': (a, e, { view, setView }) => { view.coSearch = ''; view.coProfile = 'all'; view.coPage = 0; setView('coFilter', 'all'); },
    'co-open': (a, e, { setView }) => setView('coEdit', +a.dataset.id),
    'co-close': (a, e, { setView }) => setView('coEdit', null),
    'co-add': (a, e, { setView }) => {
      const S = state.S, id = Math.max(0, ...(S.companies || []).map(c => +c.id || 0)) + 1, n = S.newCompany;
      const c = Object.assign(F.profileValues(JSON.parse(JSON.stringify(S.profiles.average))), { id, name: 'New company', profile: 'average', start: state.month, killAt: 0, keep: true, rules: true,
        people: n.people, salary: n.salary, other: n.other, deal: '' });
      update(P => { P.companies = P.companies || []; P.companies.push(c); });
      setView('coEdit', id);
    },
    'co-add-row': a => {
      const id = +state.view.coEdit, kind = a.dataset.kind;
      update(S => {
        const c = S.companies.find(x => x.id === id); if (!c) return;
        adopt(c);
        const list = c[kind] || (c[kind] = []), last = list[list.length - 1];
        const nm = last ? +last.m + (kind === 'curve' ? 6 : 1) : 1;
        list.push({ m: nm, n: kind === 'curve' ? (last ? +last.n : 1) : Math.round(F.customersOf(c, nm)[nm] || 0) });
      });
    },
    'co-rm': a => {
      const id = +state.view.coEdit, kind = a.dataset.kind, i = +a.dataset.i;
      Object.keys(coInvalid).forEach(k => { if (k.startsWith(id + ':' + kind + '.')) delete coInvalid[k]; });
      update(S => { const c = S.companies.find(x => x.id === id); if (!c) return; adopt(c); if (c[kind]) c[kind].splice(i, 1); });
    },
    'co-remove': async (a, e, { setView }) => {
      const id = +state.view.coEdit, c = state.S.companies.find(x => x.id === id);
      if (!c) return;
      const ok = await dialog({ title: `Remove ${c.name}?`, body: 'It leaves the plan and every future. Undo brings it back.', actions: [{ label: 'Cancel', value: null }, { label: 'Remove company', value: 1, kind: 'primary' }] });
      if (!ok) return;
      state.view.coEdit = null;
      update(S => { S.companies = S.companies.filter(x => x.id !== id); });
      setView('coEdit', null);
    },
    'co-reset': a => {
      const paths = a.dataset.paths.split(',');
      update(S => paths.forEach(p => setIn(S, p, JSON.parse(JSON.stringify(getPath(state.baseS, p) ?? null)))));
    },
  },
};
