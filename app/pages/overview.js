// Overview: does this plan survive and pay back, and what decides that?
import { state, F, wantSens, sensRanked, warnings, passMarks } from '../store.js';
import { barChart, tornado, tornadoScale, COLORS as C, spark } from '../charts.js';
import { msek, sek, cal, mult, pct, esc, int } from '../format.js';
import { card, cardHead, field, tag, segmented, selectBox, legend, icon, registerCsv } from '../ui.js';
import { TIPS } from '../tips.js';
import { cashCard, moneyInOut, invHoldChart, invHoldLegend, changedLine, isChanged, baseName, updating, PROFILE, loading, emptyState } from './common.js';

// ---------- quick levers
function lever(name, kind, desc, controls, changed) {
  return `<div class="lever"><div class="about"><div class="name">${changed ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>${name}</span>${tag(kind)}</div><p>${desc}</p></div><div class="controls">${controls}</div></div>`;
}
function levers() {
  const { S, ex, baseS } = state, R = ex.R;
  const bn = baseName();
  // money raised
  const caps = S.capital;
  const total = caps.reduce((s, c) => s + (+c.amount || 0), 0);
  const own = F.ownOf(S), pre = F.investorsOf(S).preMoney;
  const capRows = caps.map((c, i) => `<div class="sentence"><span style="min-width:52px">Raise ${i + 1}:</span>${field(`capital.${i}.amount`, { scale: 1e6, min: 0, max: 10000, w: 'w72', label: `Raise ${i + 1} amount, MSEK` })}<span>MSEK in month</span>${field(`capital.${i}.month`, { min: 1, max: S.years * 12, int: true, w: 'w56', label: `Raise ${i + 1} month` })}<span class="t-caption subtle">${cal(S, +c.month)}</span>
    ${caps.length > 1 ? `<button class="icon-btn sm" data-action="remove-row" data-list="capital" data-i="${i}" aria-label="Remove raise ${i + 1}" data-tip="Remove this raise">${icon('x', 's14')}</button>` : ''}</div>`).join('');
  const baseCaps = baseS.capital.map(c => `${Math.round(c.amount / 1e6)} MSEK in month ${c.month}`).join(' and ');
  const money = lever('Money raised', 'lever', 'Each raise is an amount and the month it comes in. There are no raises beyond these, so the Factory has to last on this money.',
    capRows + `<div><button class="btn ghost sm" data-action="add-row" data-list="capital" data-row='${JSON.stringify({ label: 'Raise ' + (caps.length + 1), month: Math.min(S.years * 12, (+caps[caps.length - 1].month || 1) + 12), amount: 20e6 })}'>${icon('plus', 's14')}Add a raise</button></div>
    <p class="note">${Math.round(total / 1e6)} MSEK in total. Investors own ${(own * 100).toFixed(1)}% at a ${Math.round(pre / 1e6)} MSEK valuation before the money.</p>
    ${changedLine(['capital'], `The ${bn} raises ${baseCaps}.`)}`, isChanged(['capital']));
  // new companies
  const I = S.intake, yrs = Math.min(I.years, S.years);
  const planned = R.summary.planned, peakRunning = R.months.reduce((a, m) => Math.max(a, m.nActive), 0);
  const peakPeople = R.months.reduce((a, m) => Math.max(a, m.nFounders), 0);
  const intake = lever('New companies', 'lever', 'How many companies start each year. New companies keep starting every year until the forecast ends.',
    `<div class="sentence">${field('intake.y1', { min: 0, max: 200, int: true, w: 'w56', label: 'Companies in year one' })}<span>in year one, then</span>${field('intake.later', { min: 0, max: 200, int: true, w: 'w56', label: 'Companies a year after that' })}<span>a year after that</span></div>
    <p class="note">${planned} companies by ${cal(S, yrs * 12)}, up to ${peakRunning} running at once.${R.summary.skipped ? ` ${R.summary.skipped} never start in the example future because intake pauses when cash is short.` : ''}</p>
    ${peakPeople > S.seatCap ? `<p class="note warn">Warning. At the peak ${peakPeople} people need a seat, and there are ${S.seatCap}.</p>` : ''}
    ${changedLine(['intake.y1', 'intake.later'], `The ${bn} starts ${baseS.intake.y1 === baseS.intake.later ? baseS.intake.y1 + ' companies a year' : baseS.intake.y1 + ' in year one and ' + baseS.intake.later + ' a year after'}.`, { action: 'reset-intake' })}`, isChanged(['intake.y1', 'intake.later']));
  // stop rules
  const started = R.summary.started || 1, killed = R.summary.killed, share = Math.round(killed / started * 10);
  const atReview = R.companies.filter(c => c.killedAt && /review/i.test(c.reason || '')).length;
  const stop = lever('Stopping companies', 'lever', 'The two rules that stop a company that is not working. A stopped company’s costs end.',
    `<div class="sentence"><span>Stop a company with no customer after</span>${field('rules.noCustomer', { min: 1, max: 60, int: true, w: 'w56', label: 'Months without a customer' })}<span>months</span></div>
    <div class="sentence"><span>or with less than</span>${field('rules.reviewMrr', { min: 0, max: 10e6, int: true, w: 'w104', label: 'Revenue bar at review, SEK a month' })}<span>SEK a month in revenue at its review in month</span>${field('rules.reviewMonth', { min: 1, max: 60, int: true, w: 'w56', label: 'Review month' })}</div>
    <p class="note">In the example future about ${share} in 10 companies are stopped${atReview > killed / 2 ? ', most at the review' : ''}.</p>
    ${changedLine(['rules.noCustomer', 'rules.reviewMrr', 'rules.reviewMonth'], `The ${bn} stops at ${baseS.rules.noCustomer} months, ${sek(baseS.rules.reviewMrr)} and reviews in month ${baseS.rules.reviewMonth}.`, { action: 'reset-rules' })}`, isChanged(['rules.noCustomer', 'rules.reviewMrr', 'rules.reviewMonth']));
  // company value
  const mix = F.outcomeMix(S.intake);
  const box = k => {
    const p = PROFILE[k], n = Math.round(mix[k] * 100);
    if (k === 'none') return `<div class="profile-card"><div class="hstack t-small-strong"><span class="swatch" style="background:${p.color};border:1px solid #d4d4d8"></span>${p.label}</div><span class="t-small muted" style="height:32px;display:flex;align-items:center">Worth nothing</span><span class="t-caption subtle" style="margin-top:auto">${n} in 100 companies</span></div>`;
    return `<div class="profile-card"><div class="hstack t-small-strong"><span class="swatch" style="background:${p.color}"></span>${p.label}</div>${field(`val.multiples.${k}`, { value: F.multipleOf(S, k), min: 0, max: 100, w: 'w72', unit: '×', label: p.label + ' multiple' })}<span class="t-small muted">times its yearly revenue</span><span class="t-caption subtle">${n} in 100 companies</span></div>`;
  };
  const value = lever('Company value', 'belief', 'What a company is worth, as a multiple of its yearly revenue. Faster-growing companies sell for more. Sets the paper value and the price when a company is sold.',
    `<div class="profiles">${['strong', 'average', 'weak', 'none'].map(box).join('')}</div>
    <p class="note">The split comes from the odds picked at the top. A breakout with 1 MSEK a year in revenue is worth ${Math.round(F.multipleOf(S, 'strong'))} MSEK.</p>
    ${changedLine(['val.multiples'], `The ${bn} uses ${['strong', 'average', 'weak'].map(k => F.multipleOf(baseS, k) + '×').join(', ')}.`)}`, isChanged(['val.multiples']));
  return card(cardHead('Quick levers', 'The decisions that move the result most. Change a number and everything updates.', { menu: false }) + `<div>${money}${intake}${stop}${value}</div>`, { cls: 'levers-card' });
}

// ---------- outcome distribution
function distCard(W) {
  const fut = state.fut, mode = state.view.distMode || 'total';
  if (!fut) return card(cardHead('How the futures end for investors', 'Share of all futures by investors’ total multiple after ' + state.S.years + ' years.', { tip: TIPS.dist }) + loading());
  const hist = mode === 'cash' ? fut.inv.histDpi : fut.inv.hist;
  const lab = b => (b.hi == null || !isFinite(b.hi) ? `${b.lo}×+` : b.lo === 0 ? `<${b.hi}×` : `${b.lo}–${b.hi}×`);
  const bars = hist.map(b => ({ label: lab(b), p: b.p, color: b.hi != null && isFinite(b.hi) && b.hi <= 1 ? C.red : C.blue }));
  const at = hist.findIndex(b => b.lo >= 1);
  const below = hist.filter(b => b.hi != null && isFinite(b.hi) && b.hi <= 1).reduce((s, b) => s + b.p, 0);
  const n = fut.n;
  return card(cardHead('How the futures end for investors', `Share of all futures by investors’ ${mode === 'cash' ? 'cash' : 'total'} multiple after ${state.S.years} years. The dashed line is money back.`, { tip: TIPS.dist }) +
    `<div>${segmented('distMode', [['total', 'Cash + paper'], ['cash', 'Cash only']], mode)}</div>` +
    barChart({ id: 'dist', w: W.half, h: 210, bars, ref: { at, label: '1× money back' }, label: 'Outcome distribution',
      hover: i => `<div class="tt-title">${bars[i].label}</div><div>${pct(hist[i].p)} of futures, about ${Math.round(hist[i].p * n)} of ${n}</div>` }) +
    `<div class="kv"><div class="stat"><span class="lab">Below 1×</span><span class="t-small-strong">${pct(below)} of futures</span></div><div class="stat"><span class="lab">1× or more</span><span class="t-small-strong">${pct(1 - below)} of futures</span></div></div>`,
  { csv: 'dist', updating: updating() });
}
registerCsv('dist', () => {
  const f = state.fut;
  return [['Band', 'Share of futures, cash + paper', 'Share of futures, cash only'], ...f.inv.hist.map((b, i) => [`${b.lo}-${b.hi == null ? '' : b.hi}`, b.p, f.inv.histDpi[i].p])];
});

// ---------- what decides the result
const MEASURES = {
  pWoundUp: { label: 'Chance of running out', fmt: v => pct(v), better: 'lower', base: f => f.pWoundUp },
  tvpi: { label: "Investors' typical multiple", fmt: v => mult(v), better: 'higher' },
  pOne: { label: 'Chance of money back', fmt: v => pct(v), better: 'higher' },
  minCash: { label: 'Lowest cash, typical future', fmt: v => msek(v), better: 'higher' },
  dpi: { label: 'Cash back to investors', fmt: v => mult(v), better: 'higher' },
};
export { MEASURES };
function sweepRow(measure, M, trackW) {
  const sw = state.sweep;
  if (!sw) return '';
  const pts = sw.values.map(v => sw.points[v]).filter(Boolean);
  const getv = p => (measure === 'tvpi' || measure === 'dpi' ? p[measure][1] : p[measure]);
  if (pts.length < sw.values.length) return `<div style="display:grid;grid-template-columns:190px 60px ${trackW}px 1fr;gap:10px;align-items:center;min-height:44px"><span class="t-small">Companies per year</span>${tag('lever')}<span class="t-caption subtle">Testing ${pts.length} of ${sw.values.length}</span><span></span></div>`;
  const ys = pts.map(getv), lo = Math.min(...ys), hi = Math.max(...ys);
  const bestI = M.better === 'lower' ? ys.indexOf(lo) : ys.indexOf(hi);
  const ties = sw.values.filter((v, i) => Math.abs(ys[i] - ys[bestI]) <= Math.abs(hi - lo) * 0.03);
  const h = 30, x = i => i / (ys.length - 1) * trackW, y = v => h - (v - lo) / ((hi - lo) || 1) * (h - 4) - 2;
  const cur = state.S.intake.later, ci = Math.max(0, Math.min(ys.length - 1, Math.round((cur - sw.values[0]) / (sw.values[1] - sw.values[0]))));
  const path = ys.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return `<div style="display:grid;grid-template-columns:190px 60px ${trackW}px 1fr;gap:10px;align-items:start;min-height:52px" data-tip="Companies per year swept from ${sw.values[0]} to ${sw.values[sw.values.length - 1]}, everything else as set. ${sw.points[sw.values[0]] ? '' : ''}">
    <span class="t-small" style="padding-top:6px">Companies per year</span><span style="padding-top:6px">${tag('lever')}</span>
    <span><svg width="${trackW}" height="${h}" style="background:var(--muted);border-radius:2px;display:block"><path d="${path}" fill="none" stroke="${C.red}" stroke-width="1.5"/><circle cx="${x(ci)}" cy="${y(ys[ci])}" r="3" fill="${C.ink}"/></svg>
      <span class="t-caption subtle" style="display:flex;justify-content:space-between"><span>${sw.values[0]}</span><span>${sw.values[sw.values.length - 1]} a year</span></span></span>
    <span class="stack" style="gap:0"><span class="t-small-strong">${M.better === 'lower' ? 'Lowest' : 'Highest'} at ${ties.length > 1 ? ties[0] + ' to ' + ties[ties.length - 1] : ties[0]}</span><span class="t-caption subtle">${M.fmt(ys[0])} at ${sw.values[0]}, ${M.fmt(ys[ys.length - 1])} at ${sw.values[sw.values.length - 1]}</span></span></div>`;
}
export function sensRows(measure, count) {
  const M = MEASURES[measure], rows = sensRanked(measure).filter(r => r.key !== 'intake' || count == null);
  return { M, rows: count ? rows.slice(0, count) : rows };
}
function sensCard(W) {
  wantSens();
  const measure = state.view.sensMeasure || 'pWoundUp', s = state.sens;
  const M = MEASURES[measure];
  const head = cardHead('What decides the result', 'The five assumptions that move it most. Each bar runs from the outcome at one end of the tested range to the other.', { tip: TIPS.sens });
  const select = `<div class="hstack"><span class="t-small muted">Measured on</span>${selectBox('sensMeasure', Object.entries(MEASURES).map(([k, m]) => [k, m.label]), measure, 'w')}</div>`;
  if (!s || !s.base) return card(head + select + loading('Testing each assumption'), { csv: 'sens' });
  const baseV = measure === 'pWoundUp' ? s.base.pWoundUp : s.base[measure];
  const { rows } = sensRows(measure, 5);
  const trackW = Math.max(110, W.half - 190 - 60 - 140 - 30);
  const rowsTxt = rows.map(r => r.pending ? r : Object.assign({}, r, { text: `${M.fmt(Math.min(r.lov, r.hiv))} to ${M.fmt(Math.max(r.lov, r.hiv))}`, sub: `${r.lo}, ${r.hi}`,
    tip: `${r.label}: ${r.lo} gives ${M.fmt(r.lov)}, ${r.hi} gives ${M.fmt(r.hiv)}. As set: ${M.fmt(baseV)}.` }));
  const levers = rows.filter(r => r.kind === 'lever').length;
  const done = s.done >= s.of;
  return card(head + select + `<div style="position:relative;padding-top:20px"><span class="t-caption" style="position:absolute;top:0;left:${190 + 80 + tornadoScale(rows, baseV, trackW)(baseV)}px;transform:translateX(-50%);white-space:nowrap">${M.fmt(baseV)} for this plan</span>
    <div class="stack" style="gap:8px">${sweepRow(measure, M, trackW)}${tornado(rowsTxt, { base: baseV, better: M.better, trackW, labelW: 190 })}</div></div>
    <div class="hstack" style="margin-top:auto"><span class="t-caption muted">${done ? `${levers} of these ${rows.length} are decisions the partners control.` : `Testing ${s.done} of ${s.of}…`}</span><span class="spacer"></span><a class="btn ghost sm" href="#/risk">${icon('chevron-right', 's14')}See all ${s.drivers.length} assumptions</a></div>`,
  { csv: 'sens', updating: !done });
}
registerCsv('sens', () => {
  const rows = sensRanked('tvpi');
  return [['Assumption', 'Kind', 'Low end', 'High end', 'Multiple at low', 'Multiple at high', 'Running out at low', 'Running out at high', 'Lowest cash at low', 'Lowest cash at high'],
    ...rows.filter(r => !r.pending).map(r => [r.label, r.kind, r.lo, r.hi, r.loRes.tvpi, r.hiRes.tvpi, r.loRes.pWoundUp, r.hiRes.pWoundUp, r.loRes.minCash, r.hiRes.minCash])];
});

// ---------- needs attention
function attention() {
  const S = state.S, list = warnings();
  const rows = list.map(w => `<div class="warning-row${w.tone === 'danger' ? ' danger' : ''}">${icon('triangle-alert')}<span class="when">${cal(S, w.m)}</span><span class="what">${esc(w.what)}</span><span class="cons">${esc(w.cons)}</span>
    <button class="btn outline sm" data-action="goto" data-go="${w.go}">${esc(w.action)}</button></div>`).join('');
  return card(cardHead('Needs attention', '', { tip: TIPS.attention, menu: false }) + (rows ? `<div>${rows}</div>` : emptyState('Nothing needs attention', 'The example future stays inside every limit.')));
}

export default {
  key: 'overview', title: 'Overview', icon: 'overview', desc: 'Does this plan survive and pay back, and what decides that?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      levers(),
      `<div class="row2">${distCard(W)}${cashCard(W.half)}</div>`,
      card(cardHead('Money in and money out', 'What the Factory spends each year against what comes in, in the example future. Each year’s new companies are a cost before the older ones pay back.', { tip: TIPS.moneyInOut }) +
        moneyInOut({ id: 'inout', w: W.full }) + legend([{ label: 'Costs', color: C.ink, kind: 'ln' }, { label: 'Income from companies', color: C.blue, kind: 'ln' }, { label: 'Sales of stakes', color: C.teal }]), { csv: 'moneyinout' }),
      `<div class="row2">${card(cardHead('What investors hold', 'Cash received and paper value, against the money put in (dashed).', { tip: TIPS.invHold }) + invHoldChart({ id: 'invhold', w: W.half }) + invHoldLegend(), { csv: 'invhold' })}${sensCard(W)}</div>`,
      attention(),
    ].join('');
  },
  actions: {
    'reset-intake': () => resetMany(['intake.y1', 'intake.later']),
    'reset-rules': () => resetMany(['rules.noCustomer', 'rules.reviewMrr', 'rules.reviewMonth']),
  },
};
import { update } from '../store.js';
function resetMany(paths) {
  update(S => paths.forEach(p => {
    const ks = p.split('.'); let o = S, b = state.baseS;
    for (let i = 0; i < ks.length - 1; i++) { o = o[ks[i]]; b = b[ks[i]]; }
    o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(b[ks[ks.length - 1]]));
  }));
}
