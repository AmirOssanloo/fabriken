// Tracking (release 2): what the companies have done against what the plan assumed.
// There are no actuals before the Factory starts, so the page runs on sample data: the customers each company has in the
// example future up to the month on the timeline stand in for actuals. A company that carries real `actuals` uses those.
// The plan for an unknown company is the Steady curve; a real company is planned on its own curve.
import { state, F, notify, coversCostsAt } from '../store.js';
import { msek, sek, cal, mult, pct, esc, group, spare, LOW_CASH } from '../format.js';
import { card, cardHead, icon, registerCsv, injectCss, toast } from '../ui.js';
import { loading, emptyState } from './common.js';

injectCss('tracking', `
.trk-t { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 18px; table-layout: fixed; }
.trk-t th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--subtle-foreground); padding: 0 14px 6px 0; border-bottom: 1px solid var(--border); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trk-t td { padding: 8px 14px 8px 0; border-bottom: 1px solid var(--border); vertical-align: middle; }
.trk-t tr:last-child td { border-bottom: 0; }
.trk-t th:last-child, .trk-t td:last-child { padding-right: 0; }
.trk-t td.r, .trk-t th.r { text-align: right; font-variant-numeric: tabular-nums; }
.trk-t td.name { font-weight: 500; }
.trk-t td.gate, .trk-t th.gate { padding-left: 14px; }
.trk-t td.strong { font-weight: 500; }
.trk-t .bad { color: var(--destructive); }
.trk-t .good { color: var(--success); }
.trk-t .dim { color: var(--subtle-foreground); }
.trk-gate { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.bdot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; display: inline-block; }
.trk-row2 { display: grid; grid-template-columns: 460fr 664fr; gap: 20px; align-items: stretch; }
.trk-more { margin-top: 8px; }
.trk-note { font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.trk-replanned { color: var(--muted-foreground); }
`);

const sampleBadge = '<span class="badge warning">Sample data</span>';
const head = (title, desc, tip, opt = {}) => cardHead(title, desc, Object.assign({ tip, extra: sampleBadge }, opt));
const status = (tone, text) => `<span class="badge ${tone}"><span class="bdot"></span>${text}</span>`;
const clone = o => JSON.parse(JSON.stringify(o));
const round1k = v => group(Math.round(v / 1000) * 1000);

// ---------- the sample: one row per company started by the month on the timeline
let exIds = new WeakMap(), exN = 0;
const exId = ex => { if (!exIds.has(ex)) exIds.set(ex, ++exN); return exIds.get(ex); };
let memo = { key: '', val: null };

function overrides() { return state.view.trkRe || {}; }

function track() {
  const { S, ex } = state, now = state.month;
  const key = exId(ex) + ':' + now + ':' + JSON.stringify(overrides());
  if (memo.key === key) return memo.val;
  const R = ex.R, s = ex.S, rules = S.rules, steady = F.profileValues(S.profiles.average);
  const rows = [];
  R.companies.forEach((t, i) => {
    const c = s.companies[i];
    if (!c || t.unborn || t.skipped || !(t.start >= 1) || t.start > now) return;
    const cm = now - t.start + 1;
    const real = (S.companies || []).find(x => x.id === c.id && x.keep && Array.isArray(x.actuals) && x.actuals.length);
    const planC = clone(c.keep ? c : steady);
    let actuals = real ? real.actuals : [];
    if (!real) for (let m = t.start; m <= now; m++) actuals.push({ m: m - t.start + 1, n: Math.round(t.users[m] || 0) });
    const withA = Object.assign(planC, { actuals });
    const A = F.actualsOf(withA);
    const plannedAt = F.customersOf(withA, Math.max(1, cm));
    const actual = A ? A.last.n : 0, planned = A ? A.planned : plannedAt[cm];
    const ratio = A ? A.ratio : null;
    const stopped = t.killedAt && t.killedAt <= now ? t.killedAt : 0;
    const spun = t.spunAt && t.spunAt <= now ? t.spunAt : 0;
    const sold = t.soldAt && t.soldAt <= now ? t.soldAt : 0;
    const failed = t.failedAt && t.failedAt <= now ? t.failedAt : 0;
    const running = !stopped && !spun;
    // when the customers first left the 25% band around the plan: the month a re-plan would have been made
    let trigger = 0, trigRatio = null;
    if (!real) for (let mm = 1; mm <= cm; mm++) {
      const p = plannedAt[mm], a = Math.round(t.users[t.start + mm - 1] || 0);
      if (p >= 1 && a >= 1 && (a / p < 0.75 || a / p > 1.25)) { trigger = mm; trigRatio = a / p; break; }
    }
    const auto = running && ratio != null && actual >= 1 && trigger > 0 && (ratio < 0.75 || ratio > 1.25);
    const ov = overrides()[c.id];
    const replanned = running && ratio != null && (ov != null ? !!ov : auto);
    let fitted = null, factor = null;
    if (replanned) { fitted = clone(withA); factor = F.fitToActuals(fitted); }
    // months behind: how much earlier the plan had the customers the company has now
    let behind = 0;
    if (ratio != null && ratio < 1 && actual > 0) { const mm = plannedAt.findIndex((v, k) => k > 0 && v >= actual); behind = mm > 0 ? cm - mm : 0; }
    const firstCust = (() => { for (let m = t.start; m <= Math.min(now, t.lastMonth || now); m++) if ((t.users[m] || 0) > 0) return m - t.start + 1; return 0; })();
    rows.push({ i, c, t, cm, actual, planned, ratio, stopped, spun, sold, failed, running, replanned, auto, ov, factor, fitted, behind, firstCust, real: !!real,
      trigger: ov ? 0 : trigger, trigRatio, reason: t.reason || '' });
  });
  memo = { key, val: rows };
  return rows;
}

function nextGate(r) {
  const S = state.S, rv = S.rules.reviewMonth, g1 = S.rules.noCustomer, t = r.t, now = state.month;
  if (r.stopped) {
    const why = /No customer/i.test(r.reason) ? 'no customer' : /review/i.test(r.reason) ? 'below the bar at the review' : r.reason.toLowerCase();
    return `Stopped in ${cal(S, r.stopped)}, ${why}`;
  }
  if (r.sold) return `Spun off in ${cal(S, r.spun)}, sold in ${cal(S, r.sold)}`;
  if (r.failed) return `Spun off in ${cal(S, r.spun)}, shut down in ${cal(S, r.failed)}`;
  if (r.spun) return `Spun off in ${cal(S, r.spun)}`;
  const inN = n => (n <= 0 ? 'this month' : n === 1 ? 'in 1 month' : `in ${n} months`);
  if (!r.firstCust && r.cm <= g1) return `First customer by month ${g1}, ${inN(g1 - r.cm)}`;
  if (r.cm <= rv) return `Review in month ${rv}, ${inN(rv - r.cm)}${(t.mrr[now] || 0) >= S.rules.reviewMrr ? ', revenue already above the bar' : ', revenue below the bar so far'}`;
  const spinMrr = F.spinOf(S).mrr;
  if ((t.mrr[now] || 0) >= spinMrr / 2) return 'Review passed, heading for a spin-off';
  if (r.behind >= 2) return `Review passed, ${r.behind} months behind`;
  return 'Review passed';
}

// ---------- gates, cohort by cohort
function cohorts(rows) {
  const S = state.S, out = [], by = new Map();
  rows.forEach(r => {
    const i = (S.startMonth - 1) + r.t.start - 1, yr = S.startYear + Math.floor(i / 12), half = (i % 12) < 6 ? 'Spring' : 'Autumn';
    const k = yr * 2 + (half === 'Autumn' ? 1 : 0);
    if (!by.has(k)) { const g = { k, label: `${half} ${yr}`, rows: [] }; by.set(k, g); out.push(g); }
    by.get(k).rows.push(r);
  });
  return out.sort((a, b) => a.k - b.k);
}
function gateCells(g) {
  const S = state.S, now = state.month, mix = F.outcomeMix(S.intake), rv = S.rules.reviewMonth, g1 = S.rules.noCustomer;
  const N = g.rows.length, ageMin = Math.min(...g.rows.map(r => r.cm));
  // first customer
  const p1 = Math.round(N * (1 - mix.none)), a1 = g.rows.filter(r => r.firstCust && r.firstCust <= g1).length;
  const c1 = ageMin < g1 ? { text: `Plan ${p1} of ${N}, actual ${a1} of ${N}, month ${ageMin}`, tone: '', badge: 'Not due yet' }
    : { text: `Plan ${p1} of ${N}, actual ${a1} of ${N}`, tone: a1 >= p1 ? 'success' : 'warning', badge: a1 >= p1 ? 'On track' : 'Behind' };
  // review
  const p2 = Math.round(N * (mix.strong + mix.average));
  const passed = g.rows.filter(r => r.cm > rv && !(r.stopped && r.stopped - r.t.start + 1 <= rv)).length;
  const c2 = ageMin <= rv ? { text: `Review in month ${rv}${passed ? `, ${passed} of ${N} passed so far` : ''}`, tone: '', badge: 'Not due yet' }
    : { text: `Plan ${p2} of ${N}, actual ${passed} of ${N}`, tone: passed >= p2 ? 'success' : 'warning', badge: passed >= p2 ? 'On track' : 'Behind' };
  // cost per company a month, companies inside the Factory this month
  const planCost = F.needs(S).perCo;
  const act = g.rows.filter(r => { const ph = r.t.phase[now]; return ph && ph !== 'wind' && !r.t.off[now] && ['build', 'loss', 'profit'].includes(ph); });
  let c3;
  if (!act.length) c3 = { text: `Plan ${round1k(planCost)}, none running`, tone: '', badge: '' };
  else {
    const cost = act.reduce((s, r) => s + (r.t.people[now] || 0) + (r.t.other[now] || 0) + (r.t.acq[now] || 0), 0) / act.length, d = cost / planCost - 1;
    c3 = { text: `Plan ${round1k(planCost)}, actual ${round1k(cost)}`, tone: d > 0.05 ? 'warning' : 'success', badge: d > 0.05 ? `${pct(d)} over` : 'On track', cost };
  }
  // seats: the founders the plan expects still inside at this age, against everyone in a seat now
  const expect = ageMin <= g1 ? N : ageMin <= rv ? N - Math.round(N * mix.none) : Math.round(N * (mix.strong + mix.average));
  const p4 = expect * (+S.newCompany.people || 1), a4 = g.rows.reduce((s, r) => s + (r.t.heads[now] || 0), 0);
  const c4 = { text: `Plan ${p4}, actual ${a4}`, tone: a4 > p4 ? 'warning' : 'success', badge: a4 > p4 ? `${a4 - p4} over` : 'On track' };
  return [c1, c2, c3, c4];
}
function gatesCard(rows) {
  const S = state.S, all = cohorts(rows), showAll = state.view.trkCohAll === '1';
  const list = showAll ? all : all.slice(-4);
  const hd = head('Checkpoints, by the year companies started', 'Each checkpoint with the plan, what happened, and whether that year’s companies are on track.',
    'Companies are grouped by the half-year they started. The plan counts come from the odds in use. Cost and seats are for the companies inside the Factory this month.');
  if (!all.length) return card(hd + emptyState('No companies yet', `The first companies start in ${cal(S, 1)}.`), { csv: 'trk-gates' });
  const cell = c => `<td><div class="trk-gate"><span>${esc(c.text)}</span>${c.badge ? status(c.tone, c.badge) : ''}</div></td>`;
  const body = list.map(g => `<tr><td class="name" style="white-space:nowrap">${g.label}, ${g.rows.length} ${g.rows.length === 1 ? 'company' : 'companies'}</td>${gateCells(g).map(cell).join('')}</tr>`).join('');
  return card(hd + `<table class="trk-t"><colgroup><col style="width:208px"><col><col><col><col></colgroup>
    <thead><tr><th>Started in</th><th>First customer by month ${S.rules.noCustomer}</th><th>Passed the review</th><th>Cost per company a month</th><th>Seats in use</th></tr></thead><tbody>${body}</tbody></table>
    ${all.length > 4 ? `<div class="trk-more"><button class="btn ghost sm" data-action="seg" data-name="trkCohAll" data-value="${showAll ? '0' : '1'}">${showAll ? 'Show the latest 4 years' : `Show all ${all.length} years`}</button></div>` : ''}`,
  { csv: 'trk-gates' });
}
registerCsv('trk-gates', () => {
  const rows = track();
  return [['Started in', 'Companies', 'First customer', 'First customer status', 'Review', 'Review status', 'Cost per company a month', 'Cost status', 'Seats', 'Seats status'],
    ...cohorts(rows).map(g => { const c = gateCells(g); return [g.label, g.rows.length, c[0].text, c[0].badge, c[1].text, c[1].badge, c[2].text, c[2].badge, c[3].text, c[3].badge]; })];
});

// ---------- companies against plan
const fmtN = v => (v >= 10 || Number.isInteger(v) ? group(v) : String(Math.round(v * 10) / 10));
function ratioCell(r) {
  if (r.ratio == null) return `<td class="r dim">${r.actual > 0 || r.stopped ? (r.stopped ? '–' : 'Too early') : 'Too early'}</td>`;
  return `<td class="r ${r.ratio < 0.8 ? 'bad' : ''}">${r.ratio === 0 ? '0×' : mult(r.ratio)}</td>`;
}
function companiesCard(rows) {
  const S = state.S, showAll = state.view.trkCoAll === '1', CAP = 12;
  const list = showAll || rows.length <= CAP ? rows : rows.slice(-CAP);
  const hd = head('Companies against plan', 'Customers planned and actual at the latest month entered. Update a company’s plan to fit its curve to what happened.',
    'Planned is the customers on the company’s curve at its age. A company without a curve of its own is planned on the Steady profile. Updating keeps the months already seen and scales later milestones by what happened. The change is softened, so that one customer more or fewer does not swing the curve.');
  if (!rows.length) return card(hd + emptyState('No company has started', `The first companies start in ${cal(S, 1)}.`), { csv: 'trk-companies' });
  const btn = r => {
    if (!r.running || r.ratio == null) return '';
    if (r.replanned) return `<button class="btn ghost sm trk-replanned" data-action="trk-replan" data-id="${r.c.id}" data-on="0" data-tip="Plan updated, later milestones ×${(r.factor || 1).toFixed(2)}. Click to go back to the plan as it was.">${icon('undo-2', 's14')}Undo the update</button>`;
    return `<button class="btn outline sm" data-action="trk-replan" data-id="${r.c.id}" data-on="1">Update its plan</button>`;
  };
  const body = list.map(r => `<tr><td class="name">${esc(r.c.name)}</td><td>${cal(S, r.t.start)}</td><td class="r">${r.cm}</td><td class="r">${fmtN(Math.round(r.planned * 10) / 10)}</td><td class="r">${fmtN(r.actual)}</td>${ratioCell(r)}<td class="gate">${esc(nextGate(r))}</td><td class="r">${btn(r)}</td></tr>`).join('');
  return card(hd + `<table class="trk-t"><colgroup><col style="width:144px"><col style="width:104px"><col style="width:80px"><col style="width:110px"><col style="width:110px"><col style="width:90px"><col style="width:auto"><col style="width:164px"></colgroup>
    <thead><tr><th>Company</th><th>Started</th><th class="r">Month</th><th class="r">Planned</th><th class="r">Actual</th><th class="r">Ratio</th><th class="gate">Next checkpoint</th><th></th></tr></thead>
    <tbody>${body}</tbody></table>
    ${rows.length > CAP ? `<div class="trk-more"><button class="btn ghost sm" data-action="seg" data-name="trkCoAll" data-value="${showAll ? '0' : '1'}">${showAll ? `Show the latest ${CAP}` : `Show all ${rows.length} companies`}</button></div>` : ''}`,
  { csv: 'trk-companies' });
}
registerCsv('trk-companies', () => {
  const S = state.S;
  return [['Company', 'Started', 'Company month', 'Planned customers', 'Actual customers', 'Ratio', 'Next checkpoint', 'Plan updated', 'Factor on later milestones', 'Sample'],
    ...track().map(r => [r.c.name, cal(S, r.t.start), r.cm, r.planned, r.actual, r.ratio, nextGate(r), r.replanned ? 'Yes' : 'No', r.factor, r.real ? 'No' : 'Yes'])];
});

// ---------- the forecast as planned and re-planned
// The re-planned plan keeps the companies re-planned (fitted to their actuals) and the stops and spin-offs that happened.
// Every other company is drawn as in the plan. Its futures run in workers of their own, once per change.
function replannedPlan(rows) {
  const S = state.S, keep = new Map();
  rows.forEach(r => {
    if (r.stopped || r.spun) keep.set(r.c.id, Object.assign(clone(r.c), { keep: true }));
    else if (r.replanned && r.fitted) {
      const k = Object.assign(clone(r.c), { keep: true });
      F.CURVE_KEYS.forEach(f => { if (r.fitted[f] !== undefined) k[f] = clone(r.fitted[f]); });
      k.actuals = r.fitted.actuals;
      keep.set(r.c.id, k);
    }
  });
  if (!keep.size) return null;
  const S2 = clone(Object.assign({}, S, { companies: [] }));
  S2.companies = (S.companies || []).filter(c => c.keep && !keep.has(c.id)).map(clone).concat([...keep.values()]);
  return S2;
}
const fcache = new Map();
let fRun = null, fTimer = 0;
function forecastFor(key, S2) {
  if (fcache.has(key)) return fcache.get(key);
  if (fRun && fRun.key === key) return null;
  if (fRun) fRun.cancel();
  clearTimeout(fTimer);
  const run = { key, dead: false, workers: [], cancel() { this.dead = true; this.workers.forEach(w => w.terminate()); } };
  fRun = run;
  fTimer = setTimeout(() => {
    if (run.dead) return;
    const n = state.n, parts = 3, per = Math.ceil(n / parts), jobs = [];
    for (let from = 1; from <= n; from += per) {
      jobs.push(new Promise((res, rej) => {
        const w = new Worker('../engine.worker.js');
        run.workers.push(w);
        w.onmessage = e => { w.terminate(); e.data.error ? rej(new Error(e.data.error)) : res(e.data.result); };
        w.onerror = e => { w.terminate(); rej(new Error(e.message || 'Worker failed')); };
        w.postMessage({ id: 1, fn: 'futureRows', args: [S2, from, Math.min(n, from + per - 1), { light: true }] });
      }));
    }
    Promise.all(jobs).then(chunks => {
      if (run.dead) return;
      fcache.set(key, F.summarise(S2, [].concat(...chunks)));
      if (fcache.size > 8) fcache.delete(fcache.keys().next().value);
      if (fRun === run) fRun = null;
      notify();
    }).catch(err => { if (run.dead) return; if (fRun === run) fRun = null; fcache.set(key, { error: err.message }); notify(); });
  }, 700);
  return null;
}
// Two shares counted over n futures each differ by chance alone by up to about two standard errors.
// Fixing one company redraws the others in every future, so the two columns do not share their luck.
const byChance = (pa, pb, n) => Math.abs(pa - pb) < 2 * Math.sqrt((pa * (1 - pa) + pb * (1 - pb)) / Math.max(1, n));
function forecastRows(a, b) {
  const S = state.S;
  const tone = (better, txt) => (txt === 'Same' ? { txt, cls: 'dim' } : { txt, cls: better ? 'good' : 'bad' });
  const out = [];
  // runs out
  { const d = Math.round((b.pWoundUp - a.pWoundUp) * 100);
    out.push({ label: 'Runs out of money', a: `${pct(a.pWoundUp)} of futures`, b: `${pct(b.pWoundUp)} of futures`,
      ch: d === 0 ? tone(true, 'Same') : byChance(a.pWoundUp, b.pWoundUp, Math.min(a.n, b.n)) ? { txt: `${Math.abs(d)} ${Math.abs(d) === 1 ? 'point' : 'points'} ${d > 0 ? 'more' : 'less'} often. Too small to tell from chance with ${Math.min(a.n, b.n) === 2500 ? '2,500' : Math.min(a.n, b.n)} futures`, cls: 'dim' }
        : tone(d < 0, `${Math.abs(d)} ${Math.abs(d) === 1 ? 'point' : 'points'} ${d > 0 ? 'more often, worse' : 'less often, better'}`) }); }
  { const d = b.minCash[1] - a.minCash[1];
    out.push({ label: LOW_CASH + ', typical future', a: spare(a.minCash[1]), b: spare(b.minCash[1]),
      ch: Math.abs(d) < 0.05e6 ? tone(true, 'Same') : tone(d > 0, `${msek(Math.abs(d))} ${d > 0 ? 'higher, better' : 'lower, worse'}`) }); }
  { const r = v => `${mult(v[0]).replace('×', '')}–${mult(v[2])}`, lo = Math.round((b.inv.tvpi[0] - a.inv.tvpi[0]) * 100), hi = Math.round((b.inv.tvpi[2] - a.inv.tvpi[2]) * 100);
    const txt = !lo && !hi ? 'Same' : lo <= 0 && hi <= 0 ? 'Lower at both ends, worse' : lo >= 0 && hi >= 0 ? 'Higher at both ends, better' : lo < 0 ? 'Lower at the low end, higher at the high end' : 'Higher at the low end, lower at the high end';
    out.push({ label: 'Investors’ multiple, 8 in 10', a: r(a.inv.tvpi), b: r(b.inv.tvpi), ch: txt === 'Same' ? tone(true, txt) : /^Lower at both/.test(txt) ? tone(false, txt) : /^Higher at both/.test(txt) ? tone(true, txt) : { txt, cls: '' } }); }
  { const d = Math.round((b.inv.dpi[1] - a.inv.dpi[1]) * 100) / 100;
    out.push({ label: 'Cash back to investors, typical', a: mult(a.inv.dpi[1]), b: mult(b.inv.dpi[1]), ch: !d ? tone(true, 'Same') : tone(d > 0, `${mult(Math.abs(d))} ${d > 0 ? 'more, better' : 'less, worse'}`) }); }
  { const ma = coversCostsAt(a, S), mb = coversCostsAt(b, S), txtM = m => (m ? cal(S, m) : 'Never');
    let ch;
    if (ma === mb) ch = tone(true, 'Same');
    else if (!mb) ch = tone(false, 'Never, worse');
    else if (!ma) ch = tone(true, `By ${cal(S, mb)}, better`);
    else { const d = mb - ma; ch = tone(d < 0, `${Math.abs(d)} ${Math.abs(d) === 1 ? 'month' : 'months'} ${d > 0 ? 'later, worse' : 'earlier, better'}`); }
    out.push({ label: 'Factory covers its costs', a: txtM(ma), b: txtM(mb), ch }); }
  return out;
}
function forecastState(rows) {
  const fut = state.fut;
  if (!fut) return { fut: null };
  const S2 = replannedPlan(rows);
  if (!S2) return { fut, f2: fut, same: true };
  const sig = rows.filter(r => r.stopped || r.spun || r.replanned).map(r => r.c.id + (r.replanned ? '*' + (r.factor || 0).toFixed(3) : '')).join(',');
  const key = [exId(state.ex), state.month, state.n, sig].join('|');
  return { fut, f2: forecastFor(key, S2) };
}
function forecastCard(rows) {
  const hd = head('The forecast, as planned and as updated', 'The five numbers on the original plan, and on the plan fitted to what the companies have done.',
    'Updated keeps the companies whose plans were updated, with their fitted curves, and the stops and spin-offs that happened. Every other company is drawn afresh, so the two columns do not share their luck: with 500 futures a share can move about 5 points by chance alone.');
  const st = forecastState(rows);
  if (!st.fut) return card(hd + loading(), { csv: 'trk-forecast' });
  const err = st.f2 && st.f2.error;
  const f2 = st.f2 && !err ? st.f2 : null;
  const list = forecastRows(st.fut, f2 || st.fut);
  const wait = err ? '<span class="dim">Could not run</span>' : '<span class="dim">Working out…</span>';
  const body = list.map(r => `<tr><td class="strong">${r.label}</td><td>${r.a}</td><td>${f2 ? r.b : wait}</td><td class="${f2 ? r.ch.cls : ''}">${f2 ? r.ch.txt : ''}</td></tr>`).join('');
  return card(hd + `<table class="trk-t"><colgroup><col style="width:274px"><col style="width:214px"><col style="width:214px"><col></colgroup>
    <thead><tr><th>Number</th><th>As planned</th><th>Updated from what happened</th><th>The change</th></tr></thead><tbody>${body}</tbody></table>
    ${st.same ? '<p class="trk-note" style="margin-top:8px">No plan has been updated and no company stopped or spun off yet, so the two are the same.</p>' : ''}`,
  { csv: 'trk-forecast', updating: !!(state.futPending && state.fut) || (!f2 && !err && !st.same) });
}
registerCsv('trk-forecast', () => {
  const st = forecastState(track());
  const f2 = st.f2 && !st.f2.error ? st.f2 : null;
  return [['Number', 'As planned', 'Updated from what happened', 'The change'], ...forecastRows(st.fut, f2 || st.fut).map(r => [r.label, r.a, f2 ? r.b : '', f2 ? r.ch.txt : ''])];
});

// ---------- the Factory's own odds
function counted(rows) {
  const S = state.S, rv = S.rules.reviewMonth;
  const succ = rows.filter(r => r.spun || (r.cm > rv && !r.stopped));
  const fail = rows.filter(r => r.stopped);
  const bo = succ.filter(r => r.c.profile === 'strong').length;
  const nc = fail.filter(r => !r.firstCust).length;
  const n = succ.length + fail.length;
  const frac = (a, b) => (b ? `${a} of ${b}, ${pct(a / b)}` : '–');
  return { n, lines: [
    ['Companies that succeed', frac(succ.length, n), S.intake.success, succ.length, n],
    ['Breakouts among them', frac(bo, succ.length), S.intake.breakout, bo, succ.length],
    ['Failures with no customer', frac(nc, fail.length), S.intake.noTraction, nc, fail.length],
  ] };
}
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
function oddsCard(rows) {
  const k = counted(rows);
  const hd = head('The Factory’s own odds', 'Counted from its own companies, beside the estimate in use.',
    'A company has an outcome once it has passed its review, spun off or been stopped. Breakouts are counted among the companies that succeed, failures with no customer among those stopped.');
  const body = k.lines.map(([l, c, u]) => `<tr><td>${l}</td><td class="r strong">${c}</td><td class="r dim">${Math.round(u)}%</td></tr>`).join('');
  const nW = k.n <= 12 ? WORDS[k.n] : String(k.n);
  const note = !k.n ? 'No company has an outcome yet. Adopt the counted odds once at least 20 have one.' : k.n >= 20 ? `${k.n} companies have an outcome, enough to start trusting the count.`
    : `${nW} ${k.n === 1 ? 'company' : 'companies'} with an outcome ${k.n === 1 ? 'is' : 'are'} too few to trust. Adopt the counted odds once at least 20 have one.`;
  return card(hd + `<table class="trk-t"><colgroup><col><col style="width:124px"><col style="width:70px"></colgroup><thead><tr><th></th><th class="r">Counted</th><th class="r">In use</th></tr></thead><tbody>${body}</tbody></table>
    <p class="trk-note">${note}</p><div><button class="btn outline sm" data-action="trk-use-odds">Use the counted odds</button></div>`, { csv: 'trk-odds' });
}
registerCsv('trk-odds', () => [['Odds', 'Counted', 'Count', 'Out of', 'In use, %'], ...counted(track()).lines.map(([l, c, u, a, b]) => [l, c, a, b, u])]);

// ---------- decisions log
function decisions(rows) {
  const S = state.S, now = state.month, out = [];
  rows.forEach(r => {
    const name = r.c.name;
    if (r.replanned) {
      const m = r.ov || !r.trigger ? now : r.t.start + r.trigger - 1;
      const q = r.ov || !r.trigger ? r.ratio : r.trigRatio, at = r.ov || !r.trigger ? r.cm : r.trigger;
      const d = Math.round(Math.abs(q - 1) * 100);
      out.push({ m, what: `Updated the plan for ${name}`, why: !q ? `No customer yet at month ${at}, against a plan with some` : d === 0 ? `Customers on plan at month ${at}` : q < 1 ? `Customers ${d}% behind plan at month ${at}` : `Customers ${d}% ahead of plan at month ${at}` });
    }
    if (r.stopped) out.push({ m: r.stopped, what: `Stopped ${name}`, why: /No customer/i.test(r.reason) ? `No customer by month ${S.rules.noCustomer}` : /review/i.test(r.reason) ? `Under ${sek(S.rules.reviewMrr)} a month at the review in month ${S.rules.reviewMonth}` : r.reason });
    if (r.spun) out.push({ m: r.spun, what: `Spun off ${name}`, why: `Passed ${sek(F.spinOf(S).mrr)} a month in revenue` });
    if (r.sold) out.push({ m: r.sold, what: `Sold ${name}`, why: 'Sold after its spin-off' });
    if (r.failed) out.push({ m: r.failed, what: `Shut down ${name}`, why: 'Shut down after its spin-off' });
  });
  return out.sort((a, b) => b.m - a.m || a.what.localeCompare(b.what));
}
function decisionsCard(rows) {
  const S = state.S, list = decisions(rows), CAP = 7;
  const hd = head('Decisions', 'Each stop, spin-off and plan update, with its date and reason.', 'Stops and spin-offs follow the rules in the plan. A plan update is dated the month the customers first moved more than a quarter away from the plan.');
  if (!list.length) return card(hd + emptyState('No decisions yet', 'Stops, spin-offs and plan updates show here as they happen.'), { csv: 'trk-decisions' });
  const body = list.slice(0, CAP).map(d => `<tr><td>${cal(S, d.m)}</td><td class="strong">${esc(d.what)}</td><td>${esc(d.why)}</td></tr>`).join('');
  return card(hd + `<table class="trk-t"><colgroup><col style="width:94px"><col style="width:204px"><col></colgroup><tbody>${body}</tbody></table>
    ${list.length > CAP ? `<p class="trk-note">${list.length - CAP} earlier ${list.length - CAP === 1 ? 'decision' : 'decisions'} in the CSV.</p>` : ''}`, { csv: 'trk-decisions' });
}
registerCsv('trk-decisions', () => [['Date', 'Month', 'Decision', 'Reason'], ...decisions(track()).map(d => [cal(state.S, d.m), d.m, d.what, d.why])]);

export default {
  key: 'tracking', title: 'Tracking', icon: 'tracking', nav: 'Tracking, sample data', later: true, desc: 'What the companies have done, against what the plan assumed.',
  render() {
    const { S, ex } = state;
    if (!ex) return loading('Working out the plan');
    const rows = track();
    const real = rows.some(r => r.real);
    const alert = `<div class="alert info" style="padding:10px 14px;align-items:center">${icon('info')}<div class="body" style="flex-direction:row;gap:6px;flex-wrap:wrap"><span class="t">Sample data</span><span>The Factory starts in ${cal(S, 1)}, so nothing has really happened yet. These made-up figures${real ? ', beside the real figures entered,' : ''} show how the page will look in ${cal(S, state.month)}.</span></div></div>`;
    return [
      alert,
      gatesCard(rows),
      companiesCard(rows),
      forecastCard(rows),
      `<div class="trk-row2">${oddsCard(rows)}${decisionsCard(rows)}</div>`,
    ].join('');
  },
  actions: {
    'trk-replan': (el, e, { setView }) => {
      const o = Object.assign({}, state.view.trkRe || {});
      o[el.dataset.id] = el.dataset.on === '1';
      setView('trkRe', o);
    },
    'trk-use-odds': () => toast('Sample data. Once the counts are real, this sets the odds to the counted ones.'),
  },
};
