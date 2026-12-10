// Overview: does this plan survive and pay back, and what decides that?
import { state, F, wantSens, sensRanked, warnings, passMarks, sensProgress } from '../store.js';
import { barChart, tornado, tornadoScale, COLORS as C, spark } from '../charts.js';
import { msek, sek, cal, mult, pct, esc, int, spare, LOW_CASH } from '../format.js';
import { card, cardHead, field, tag, segmented, selectBox, legend, icon, registerCsv, injectCss, allHead, exHead, scopeTag } from '../ui.js';

injectCss('overview', `
.ans h2 { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -0.4px; }
.ans-marks { display: grid; grid-template-columns: auto auto auto 1fr auto; align-items: stretch; margin-top: 16px; border-top: 1px solid var(--border); }
.ans-marks > * { padding: 10px 24px 10px 0; border-bottom: 1px solid var(--border); display: flex; align-items: center; }
.ans-marks > .cell-i { padding-right: 12px; } .ans-marks > :nth-child(5n) { padding-right: 0; }
.ans-marks .icon { padding: 0; border: 0; }
.ans-marks .ok { color: var(--success); } .ans-marks .bad { color: var(--warning); }
.ans-marks .v { font-weight: 600; }
.ans-two { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-top: 20px; }
.ans-two h3 { font-size: 14px; line-height: 20px; font-weight: 600; margin-bottom: 6px; }
.ans-money { display: grid; grid-template-columns: repeat(3, auto); gap: 4px 28px; justify-content: start; margin-bottom: 8px; }
.ans-money b { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -0.3px; }
`);
import { TIPS } from '../tips.js';
import { typical, cashCard, moneyInOut, invHoldChart, invHoldLegend, changedLine, isChanged, baseName, updating, PROFILE, loading, emptyState } from './common.js';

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
    <p class="note">${total > 0 ? `${Math.round(total / 1e6)} MSEK in total. Investors own ${(own * 100).toFixed(1)}% of the Factory, which is valued at ${Math.round(pre / 1e6)} MSEK before their money comes in.` : 'No money is raised, so there are no investors.'}</p>
    ${changedLine(['capital'], `The ${bn} raises ${baseCaps}.`)}`, isChanged(['capital']));
  // new companies
  const I = S.intake, yrs = Math.min(I.years, S.years);
  const planned = R.summary.planned;
  const peakPeople = R.months.reduce((a, m) => Math.max(a, m.nFounders), 0);
  const intake = lever('New companies', 'lever', 'How many companies start each year. New companies keep starting every year until the forecast ends.',
    `<div class="sentence">${field('intake.y1', { min: 0, max: 200, int: true, w: 'w56', label: 'Companies in year one' })}<span>in year one, then</span>${field('intake.later', { min: 0, max: 200, int: true, w: 'w56', label: 'Companies a year after that' })}<span>a year after that</span></div>
    <p class="note">${planned} companies by ${cal(S, yrs * 12)}, if all of them start. ${state.fut && state.fut.skipped[2] > 0 ? `New companies are paused when cash is short, so some never start. That is ${typical(state.fut.skipped)}.` : R.summary.skipped ? `${R.summary.skipped} never start in the example future because new companies are paused when cash is short.` : ''}</p>
    ${(state.fut ? state.fut.peak[1] : peakPeople) > S.seatCap ? `<p class="note warn">Warning. There are ${S.seatCap} seats. ${state.fut ? `At the peak ${Math.round(state.fut.peak[1])} people need one in the typical future, and between ${Math.round(state.fut.peak[0])} and ${Math.round(state.fut.peak[2])} in eight futures out of ten.` : `At the peak ${peakPeople} people need one in the example future.`}</p>` : ''}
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
  // pass marks: the partners' own limits, kept with the plan
  const P = passMarks(S), BP = passMarks(baseS), passChanged = JSON.stringify([P.raw.out, P.raw.cashMonths, P.raw.back, P.raw.cashBack || 0]) !== JSON.stringify([BP.raw.out, BP.raw.cashMonths, BP.raw.back, BP.raw.cashBack || 0]);
  const cashNow = state.fut ? ` Today cash alone pays investors back in ${pct(state.fut.inv.pDpi[1])} of futures.` : '';
  const pass = lever('Pass marks', 'lever', 'The limits a plan should stay inside to be worth backing. They change the verdict, not the figures.',
    `<div class="sentence"><span>The money may run out in at most</span>${field('pass.out', { value: P.raw.out, min: 0, max: 100, w: 'w72', unit: '%', label: 'Pass mark, the money runs out in at most, % of futures' })}<span>of futures</span></div>
    <div class="sentence"><span>The lowest cash, before stake sales, must leave at least</span>${field('pass.cashMonths', { value: P.raw.cashMonths, min: 0, max: 120, w: 'w104', unit: 'months', label: 'Pass mark, months of the Factory’s own costs to spare' })}<span>of the Factory’s own costs spare, now ${msek(P.cash, 0)}</span></div>
    <div class="sentence"><span>Investors must get their money back, counting paper, in at least</span>${field('pass.back', { value: P.raw.back, min: 0, max: 100, w: 'w72', unit: '%', label: 'Pass mark, money back counting paper in at least, % of futures' })}<span>of futures</span></div>
    <div class="sentence"><span>and in cash alone in at least</span>${field('pass.cashBack', { value: +P.raw.cashBack || 0, min: 0, max: 100, w: 'w72', unit: '%', label: 'Pass mark, money back in cash alone in at least, % of futures' })}<span>of futures</span></div>
    <p class="note">At 0 there is no pass mark for cash.${cashNow}</p>
    <div class="sentence"><span>Agreed by</span><span class="field text" style="width:360px"><input type="text" data-text="pass.agreed" aria-label="Who agreed the pass marks, and when" placeholder="Who agreed these, and when" value="${esc(P.agreed)}"></span></div>
    ${P.agreed ? '' : '<p class="note">Not marked as agreed. Until someone fills this in, the pages say these are the simulator’s starting values.</p>'}
    ${passChanged ? `<p class="changed"><span>Changed. The ${bn} uses at most ${BP.raw.out}%, ${BP.raw.cashMonths} months, at least ${BP.raw.back}%${+BP.raw.cashBack > 0 ? ` and ${BP.raw.cashBack}% in cash` : ' and no pass mark for cash'}.</span><button class="link" data-action="reset-pass">Reset to the ${esc(bn)}</button></p>` : ''}`, passChanged);
  return card(cardHead('Change the plan', 'The decisions that move the result most. Change a number and everything above updates.', { menu: false }) + `<div>${money}${intake}${stop}${value}${pass}</div>`, { cls: 'levers-card' });
}

// ---------- the answer, in words
function answer() {
  const { S, fut } = state;
  const head = t => `<div class="ans"><div class="hstack" style="margin-bottom:4px"><p class="t-caption muted">The answer for this plan</p><span class="spacer"></span>${scopeTag(true)}</div><h2>${t}</h2>`;
  if (!fut) return card(head('Working out the answer') + '</div>' + loading(), { cls: 'ans-card' });
  const P = passMarks(S), yrs = S.years, inv = fut.inv, capital = F.capitalOf(S), rec = F.windUpOf(S).recover;
  const marks = [
    { name: 'The money runs out', v: `in ${pct(fut.pWoundUp)} of futures`, mark: `Pass mark, at most ${pct(P.out)}`, ok: fut.pWoundUp <= P.out },
    { name: LOW_CASH, v: `${spare(fut.minCash[1])} in the typical future`, mark: `Pass mark, at least ${msek(P.cash, 0)} spare`, ok: fut.minCash[1] >= P.cash },
    { name: 'Investors get their money back, counting paper', v: `in ${pct(inv.pTvpi[1])} of futures`, mark: `Pass mark, at least ${pct(P.back)}`, ok: inv.pTvpi[1] >= P.back },
  ];
  if (P.cashBack > 0) marks.push({ name: 'Investors get their money back in cash alone', v: `in ${pct(inv.pDpi[1])} of futures`, mark: `Pass mark, at least ${pct(P.cashBack)}`, ok: inv.pDpi[1] >= P.cashBack });
  const nums = ['no', 'one', 'two', 'three', 'four'], all = nums[marks.length], fails = marks.filter(m => !m.ok).length;
  const title = !fails ? `This plan passes all ${all} pass marks` : fails === marks.length ? `This plan fails all ${all} pass marks` : `This plan fails ${nums[fails]} of the ${all} pass marks`;
  const rows = marks.map(m => `<span class="cell-i ${m.ok ? 'ok' : 'bad'}">${icon(m.ok ? 'circle-check' : 'triangle-alert', 's16')}</span><span class="t-small-strong">${m.name}</span><span class="v ${m.ok ? '' : 'bad'}">${m.v}</span><span class="t-small muted">${m.mark}</span><span class="t-small-strong ${m.ok ? 'ok' : 'bad'}">${m.ok ? 'Passes' : 'Fails'}</span>`).join('')
    + (P.cashBack > 0 ? '' : `<span class="cell-i muted">${icon('info', 's16')}</span><span class="t-small-strong">Investors get their money back in cash alone</span><span class="v">in ${pct(inv.pDpi[1])} of futures</span><span class="t-small muted">No pass mark is set for cash</span><span class="t-small muted">Not judged</span>`);
  const leans = `This result already counts on the Factory holding back. New companies are paused at some point in ${pct(fut.pPaused)} of futures, and ${Math.round(fut.skipped[1])} of the ${state.ex ? state.ex.R.summary.planned : ''} planned never start in the typical future. In ${pct(fut.pCashOut)} of futures the money raised stops covering the costs, and the Factory then sells stakes at ${rec}% of their value or is closed.`;
  const fig = (l, v, sub) => `<div class="stack" style="gap:0"><span class="t-caption muted">${l}</span><b class="num">${v}</b><span class="t-caption subtle">${sub}</span></div>`;
  return card(head(title) + `<p class="t-small muted">A pass mark is a limit a plan should stay inside to be worth backing. ${P.agreed ? `These were agreed by ${esc(P.agreed)}.` : 'These are the simulator’s starting values and are not marked as agreed.'} <a class="link plain" href="#/overview?at=pass.out">Change the pass marks</a></p>
    <div class="ans-marks">${rows}</div>
    <p class="t-small muted" style="margin-top:12px">${leans}</p>
    <div class="ans-two">
      <div><h3>What investors get in the typical future</h3>
        <div class="ans-money">${fig('They put in', msek(capital, 0), 'cash')}${fig(`Cash back in ${yrs} years`, msek(inv.back[1], 0), `${mult(inv.dpi[1])} of the money in`)}${fig('On paper, not sold', msek(inv.paper[1], 0), 'only cash if companies are sold')}</div>
        <p class="t-small muted">The paper value is the price put on companies that have not been sold. It rests on the multiples marked You assume further down.</p></div>
      <div><h3>How to read this</h3>
        <p class="t-small muted">The Factory starts new companies, pays their costs while they look for customers, and keeps a share of each. Nobody knows which companies will work, so the simulator plays the ${yrs} years ${state.n === 2500 ? '2,500' : state.n} times with different luck. Each play is called a future, and the typical future is the one in the middle. When the money runs out the Factory is closed and what it owns is sold at ${rec}% of its value. MSEK is million Swedish kronor.</p></div>
    </div></div>`, { cls: 'ans-card' });
}

// ---------- outcome distribution
function distCard(W) {
  const fut = state.fut, mode = state.view.distMode || 'total';
  if (!fut) return card(allHead('How the futures end for investors', 'Share of all futures by investors’ total multiple after ' + state.S.years + ' years.', { tip: TIPS.dist }) + loading());
  const hist = mode === 'cash' ? fut.inv.histDpi : fut.inv.hist;
  const lab = b => (b.hi == null || !isFinite(b.hi) ? `${b.lo}×+` : b.lo === 0 ? `<${b.hi}×` : `${b.lo}–${b.hi}×`);
  const bars = hist.map(b => ({ label: lab(b), p: b.p, color: b.hi != null && isFinite(b.hi) && b.hi <= 1 ? C.red : C.blue }));
  const at = hist.findIndex(b => b.lo >= 1);
  const below = hist.filter(b => b.hi != null && isFinite(b.hi) && b.hi <= 1).reduce((s, b) => s + b.p, 0);
  const n = fut.n;
  return card(allHead('How the futures end for investors', `Share of all futures by investors’ ${mode === 'cash' ? 'cash' : 'total'} multiple after ${state.S.years} years. The dashed line is money back.`, { tip: TIPS.dist }) +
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
  minCash: { label: LOW_CASH + ', typical future', fmt: v => spare(v), better: 'higher' },
  dpi: { label: 'Cash back to investors', fmt: v => mult(v), better: 'higher' },
};
export { MEASURES };
function sweepRow(measure, M, trackW) {
  const sw = state.sweep;
  if (!sw) return '';
  const pts = sw.values.map(v => sw.points[v]).filter(Boolean);
  const getv = p => (measure === 'tvpi' || measure === 'dpi' ? p[measure][1] : p[measure]);
  if (pts.length < sw.values.length) return `<div style="display:grid;grid-template-columns:190px 84px ${trackW}px 1fr;gap:10px;align-items:center;min-height:44px"><span class="t-small">Companies per year</span>${tag('lever')}<span class="t-caption subtle">Testing ${pts.length} of ${sw.values.length}</span><span></span></div>`;
  const ys = pts.map(getv), lo = Math.min(...ys), hi = Math.max(...ys);
  const bestI = M.better === 'lower' ? ys.indexOf(lo) : ys.indexOf(hi);
  const ties = sw.values.filter((v, i) => Math.abs(ys[i] - ys[bestI]) <= Math.abs(hi - lo) * 0.03);
  const h = 30, x = i => i / (ys.length - 1) * trackW, y = v => h - (v - lo) / ((hi - lo) || 1) * (h - 4) - 2;
  const cur = state.S.intake.later, ci = Math.max(0, Math.min(ys.length - 1, Math.round((cur - sw.values[0]) / (sw.values[1] - sw.values[0]))));
  const path = ys.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return `<div style="display:grid;grid-template-columns:190px 84px ${trackW}px 1fr;gap:10px;align-items:start;min-height:52px" data-tip="New companies a year tried from ${sw.values[0]} to ${sw.values[sw.values.length - 1]}, everything else as set. ${sw.points[sw.values[0]] ? '' : ''}">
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
  const head = allHead('What decides the result', 'New companies a year, then the five assumptions that move the result most. Each bar runs from the outcome at one end of the tested range to the other.', { tip: TIPS.sens });
  const select = `<div class="hstack"><span class="t-small muted">Measured on</span>${selectBox('sensMeasure', Object.entries(MEASURES).map(([k, m]) => [k, m.label]), measure, 'w')}</div>`;
  // the five are named only when every assumption has been tested, so the list does not change under the reader
  if (!s || !s.base || s.done < s.of) return card(head + select + loading(sensProgress() ? `Testing the assumptions, ${sensProgress().done} of ${sensProgress().of}` : 'Testing the assumptions'), { csv: 'sens', updating: !!s });
  const baseV = measure === 'pWoundUp' ? s.base.pWoundUp : s.base[measure];
  const { rows } = sensRows(measure, 5);
  const trackW = Math.max(110, W.half - 190 - 84 - 140 - 30);
  const rowsTxt = rows.map(r => r.pending ? r : Object.assign({}, r, { text: `${M.fmt(r.lov)} to ${M.fmt(r.hiv)}`, sub: `${r.lo} to ${r.hi}`,
    tip: `${r.label}: ${r.lo} gives ${M.fmt(r.lov)}, ${r.hi} gives ${M.fmt(r.hiv)}. As set: ${M.fmt(baseV)}.` }));
  const levers = rows.filter(r => r.kind === 'lever').length;
  const done = s.done >= s.of;
  return card(head + select + `<div style="position:relative;padding-top:20px"><span class="t-caption" style="position:absolute;top:0;left:${190 + 104 + tornadoScale(rows, baseV, trackW)(baseV)}px;transform:translateX(-50%);white-space:nowrap">${M.fmt(baseV)} in the 200 futures tested here</span>
    <div class="stack" style="gap:8px">${sweepRow(measure, M, trackW)}${tornado(rowsTxt, { base: baseV, better: M.better, trackW, labelW: 190 })}</div></div>
    <div class="hstack" style="margin-top:auto"><span class="t-caption muted">${done ? `${levers + 1} of these ${rows.length + 1} are decisions the partners control. The rest are beliefs about the world.` : `Testing ${s.done} of ${s.of}…`}</span><span class="spacer"></span><a class="btn ghost sm" href="#/risk">${icon('chevron-right', 's14')}See all ${s.drivers.length} assumptions</a></div>`,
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
  return card(exHead('Needs attention', '', { tip: TIPS.attention, menu: false }) + (rows ? `<div>${rows}</div>` : emptyState('Nothing needs attention', 'The example future stays inside every limit.')));
}

export default {
  key: 'overview', title: 'Overview', icon: 'overview', desc: 'Does this plan survive and pay back, and what decides that?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      answer(),
      `<div class="row2">${distCard(W)}${cashCard(W.half)}</div>`,
      card(exHead('Money in and money out', 'What the Factory spends each year against what comes in, in the example future. Each year’s new companies are a cost before the older ones pay back. The gap between the two lines is paid from the money raised.', { tip: TIPS.moneyInOut }) +
        moneyInOut({ id: 'inout', w: W.full }) + legend([{ label: 'Costs', color: C.ink, kind: 'ln' }, { label: 'Income from companies', color: C.blue, kind: 'ln' }, { label: 'Sales of stakes', color: C.teal }]), { csv: 'moneyinout' }),
      `<div class="row2">${card(exHead('What investors hold', 'Cash received and paper value, against the money put in (dashed).', { tip: TIPS.invHold }) + invHoldChart({ id: 'invhold', w: W.half }) + invHoldLegend(), { csv: 'invhold' })}${sensCard(W)}</div>`,
      levers(),
      attention(),
    ].join('');
  },
  actions: {
    'reset-intake': () => resetMany(['intake.y1', 'intake.later']),
    'reset-pass': () => update(S => { const b = state.baseS.pass, keep = S.pass && S.pass.agreed; if (b) S.pass = JSON.parse(JSON.stringify(b)); else delete S.pass; if (keep) S.pass = Object.assign({}, S.pass, { agreed: keep }); }),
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
