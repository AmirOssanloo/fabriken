// Compare: this plan against another, side by side.
import * as store from '../store.js';
import { state, F, otherPlan, exampleOf, planLabel } from '../store.js';
import { barChart, timeChart, COLORS as C } from '../charts.js';
import { msek, sek, cal, mult, pct, esc } from '../format.js';
import { card, cardHead, selectBox, legend, registerCsv, injectCss, icon, dialog, toast } from '../ui.js';
import { TIPS } from '../tips.js';
import { loading, emptyState } from './common.js';

injectCss('compare', `
.cmp-pickers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
.cmp-pickers .lab { display: flex; align-items: center; gap: 8px; height: 16px; margin-bottom: 6px; font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.cmp-pickers .select { width: 100%; height: 32px; }
.cmp-key { width: 16px; height: 0; border-top: 2px solid ${C.blue}; }
.cmp-key.base { border-top: 2px dashed ${C.mid}; }
.cmp-third { width: 100%; height: 32px; border: 1px dashed var(--input); border-radius: var(--radius-md); background: transparent; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; font-weight: 500; }
.cmp-third:hover { background: var(--muted); }
.cmp-table { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 18px; table-layout: fixed; }
.cmp-table th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--subtle-foreground); padding: 0 16px 6px 0; border-bottom: 1px solid var(--border); }
.cmp-table td { padding: 9px 16px 9px 0; border-bottom: 1px solid var(--border); vertical-align: top; }
.cmp-table td:first-child { font-weight: 500; }
.cmp-table tr:last-child td { border-bottom: 0; }
.cmp-table td.worse { color: var(--destructive); }
.cmp-note { font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.cmp-empty { padding: 8px 0; }
.chart text.cmp-out { fill: var(--destructive); }
.cmp-empty .text { max-width: 480px; }
`);

// ---------- the two sides
const planCache = {};
const planOfKey = k => planCache[k] || (planCache[k] = F.planOf(k));
const capText = S => S.capital.filter(c => +c.amount > 0).map(c => Math.round(+c.amount / 1e6)).join(' + ') + ' MSEK';
const baseLabel = () => (state.baselineKey === 'saved' ? 'Saved baseline' : planLabel(state.baselineKey));
function currentLabel() {
  if (state.fileName && !state.edited) return state.fileName;
  if (!state.edited) return planLabel(state.origin);
  return 'This plan';
}
let baseEx = { key: '', ex: null };
function baseExample() {
  const f = state.baseFut;
  if (!f) return null;
  const k = f.examples && f.examples.middle ? f.examples.middle.k : 1, key = JSON.stringify([k, state.baseS]);
  if (baseEx.key !== key) baseEx = { key, ex: exampleOf(state.baseS, k) };
  return baseEx.ex;
}
function side(kind) {
  if (kind === 'current') return { kind, name: currentLabel(), S: state.S, fut: state.fut, ex: state.ex, pending: state.futPending };
  if (kind === 'base' || (kind === state.baselineKey)) return { kind, name: baseLabel(), S: state.baseS, fut: state.baseFut, ex: baseExample(), pending: state.basePending || !state.baseFut };
  const o = otherPlan(kind);
  return { kind, name: planLabel(kind), S: planOfKey(kind), fut: o.fut, ex: o.ex, pending: o.pending };
}
const optName = (name, S) => `${name}, ${capText(S)}`;
function choices() {
  const a = [['base', optName(baseLabel(), state.baseS)]];
  ['deck', 'custom'].forEach(k => { if (k !== state.baselineKey) a.push([k, optName(planLabel(k), planOfKey(k))]); });
  const b = [['current', optName(currentLabel(), state.S)]];
  ['deck', 'custom'].forEach(k => { if (state.edited || state.fileName || k !== state.origin) b.push([k, optName(planLabel(k), planOfKey(k))]); });
  return { a, b };
}
const valid = (v, list, d) => (list.some(o => o[0] === v) ? v : d);
let last = null;   // the sides drawn last, for the CSV downloads

// ---------- plans card
function plansCard(ch, A, B) {
  return card(cardHead('Plans', 'The baseline is what every change is measured against. Open a saved plan file to add a third.', { menu: false }) +
    `<div class="cmp-pickers">
      <div><div class="lab"><span class="cmp-key base"></span>Baseline</div>${selectBox('cmpA', ch.a, A)}</div>
      <div><div class="lab"><span class="cmp-key"></span>Plan</div>${selectBox('cmpB', ch.b, B)}</div>
      <div><div class="lab">Third plan</div><button class="cmp-third" data-action="cmp-open" data-tip="Opens a saved plan file as the plan being worked on, compared here with the baseline">${icon('folder-open', 's14')}Open a saved plan</button></div>
    </div>`);
}

// ---------- the five numbers
const notWithin = S => `Not within ${S.years} years`;
function fiveRows(a, b) {
  const fa = a.fut, fb = b.fut, rows = [];
  const pts = Math.round((fb.pWoundUp - fa.pWoundUp) * 100);
  rows.push(['Runs out of money', `${pct(fa.pWoundUp)} of futures`, `${pct(fb.pWoundUp)} of futures`,
    pts === 0 ? 'The same' : `${Math.abs(pts)} ${Math.abs(pts) === 1 ? 'point' : 'points'} ${pts < 0 ? 'less often, better' : 'more often, worse'}`, pts > 0]);
  const lc = fb.minCash[1] - fa.minCash[1];
  rows.push(['Lowest cash, typical future', msek(fa.minCash[1]), msek(fb.minCash[1]),
    Math.abs(lc) < 0.05e6 ? 'The same' : `${msek(Math.abs(lc))} ${lc > 0 ? 'higher, better' : 'lower, worse'}`, lc < -0.05e6]);
  const ta = fa.inv.tvpi, tb = fb.inv.tvpi, rng = t => `${mult(t[0]).replace('×', '')}–${mult(t[2])}`;
  const lo = tb[0] - ta[0], hi = tb[2] - ta[2], e = 0.005;
  const tTxt = Math.abs(lo) < e && Math.abs(hi) < e ? 'The same' : lo >= -e && hi >= -e ? 'Higher at both ends, better' : lo <= e && hi <= e ? 'Lower at both ends, worse'
    : lo < 0 ? 'Wider, a lower bottom and a higher top' : 'Narrower, a higher bottom and a lower top';
  rows.push(['Investors’ multiple, 8 in 10', rng(ta), rng(tb), tTxt, lo <= e && hi <= e && !(Math.abs(lo) < e && Math.abs(hi) < e)]);
  const d = fb.inv.dpi[1] - fa.inv.dpi[1];
  rows.push(['Cash back to investors, typical', mult(fa.inv.dpi[1]), mult(fb.inv.dpi[1]),
    Math.abs(d) < e ? 'The same' : `${mult(Math.abs(d))} ${d > 0 ? 'more, better' : 'less, worse'}`, d < -e]);
  const fin = v => (v && isFinite(v) ? v : 0), ba = fin(fa.breakEven[1]), bb = fin(fb.breakEven[1]);
  const bTxt = !ba && !bb ? 'Neither gets there' : !ba ? `Within the ${b.S.years} years, better` : !bb ? `Not within the ${b.S.years} years, worse`
    : ba === bb ? 'The same' : `${Math.abs(bb - ba)} months ${bb < ba ? 'earlier, better' : 'later, worse'}`;
  rows.push(['Factory covers its costs', ba ? `${cal(a.S, ba)}, typical` : notWithin(a.S), bb ? `${cal(b.S, bb)}, typical` : notWithin(b.S), bTxt, !bb && ba || (ba && bb && bb > ba)]);
  return rows;
}
function fiveCard(a, b) {
  const head = cardHead('The five numbers that decide it', 'The verdict strip for each plan, and what the change does.', { tip: TIPS.compareHeader, extra: '<span class="badge info">All futures</span>' });
  if (!a.fut || !b.fut) return card(head + loading());
  const rows = fiveRows(a, b);
  return card(head + `<table class="cmp-table"><colgroup><col style="width:25%"><col style="width:18%"><col style="width:18%"><col></colgroup>
    <thead><tr><th>Number</th><th>${esc(a.name)}</th><th>${esc(b.name)}</th><th>The change</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="${r[4] ? 'worse' : ''}">${r[3]}</td></tr>`).join('')}</tbody></table>`,
  { csv: 'cmp-five', updating: a.pending || b.pending });
}
registerCsv('cmp-five', () => {
  const { a, b } = last;
  return [['Number', a.name, b.name, 'The change'], ...fiveRows(a, b).map(r => r.slice(0, 4))];
});

// ---------- what differs
const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const salaries = l => (l || []).reduce((s, p) => s + (+p.salary || 0), 0);
const INPUTS = [
  { label: 'Money in', paths: ['capital'], fmt: S => S.capital.filter(c => +c.amount > 0).map(c => `${msek(+c.amount, 0)} in ${cal(S, +c.month)}`).join(' and ') || 'None' },
  { label: 'New companies a year', paths: ['intake.y1', 'intake.later'], fmt: S => (S.intake.y1 === S.intake.later ? String(S.intake.y1) : `${S.intake.y1} in year one, then ${S.intake.later}`) },
  { label: 'Years with new companies', paths: ['intake.years'], fmt: S => `${S.intake.years} years` },
  { label: 'Odds', paths: ['intake.success', 'intake.breakout', 'intake.noTraction'], fmt: S => `${S.intake.success}% succeed, ${S.intake.breakout}% of those break out, ${S.intake.noTraction}% of failures never get a customer` },
  { label: 'Review a company after', paths: ['rules.reviewMonth'], fmt: S => `${S.rules.reviewMonth} months` },
  { label: 'Revenue bar at the review', paths: ['rules.reviewMrr'], fmt: S => `${sek(S.rules.reviewMrr)} a month` },
  { label: 'Stop with no customer after', paths: ['rules.noCustomer'], fmt: S => `${S.rules.noCustomer} months` },
  { label: 'Spin off at revenue of', paths: ['spin.mrr'], fmt: S => `${sek(F.spinOf(S).mrr)} a month` },
  { label: 'Seats', paths: ['seatCap'], fmt: S => String(S.seatCap) },
  { label: 'Partners', paths: ['partners'], fmt: S => `${S.partners.length}, ${sek(salaries(S.partners))} a month in salaries` },
  { label: 'Staff', paths: ['staff'], fmt: S => `${S.staff.length}, ${sek(salaries(S.staff))} a month in salaries` },
  { label: 'Fixed costs', paths: ['fixed'], fmt: S => `${sek(S.fixed.reduce((s, f) => s + (+f.amount || 0), 0))} a month` },
  { label: 'Factory’s share of profit', paths: ['factoryShare'], fmt: S => `${S.factoryShare}%` },
  { label: 'Company value multiples', paths: ['val'], fmt: S => ['strong', 'average', 'weak'].map(k => mult(F.multipleOf(S, k), 1)).join(', ') },
  { label: 'Investors', paths: ['investors'], fmt: S => `${(F.ownOf(S) * 100).toFixed(1)}% of the Factory${F.investorsOf(S).preMoney ? `, ${msek(F.investorsOf(S).preMoney, 0)} before the money` : ''}` },
  { label: 'Forecast', paths: ['years', 'startYear', 'startMonth'], fmt: S => `${S.years} years from ${cal(S, 1)}` },
];
const OTHER = { spin: 'Spin-off rules', exit: 'Sales of spin-offs', raise: 'Further raises', windUp: 'Wind-up', response: 'When money runs short', beliefs: 'Beliefs drawn per future',
  founder: 'Founder pay', newCompany: 'New company costs', profiles: 'Company profiles', loadPct: 'Overhead on salaries', perOperator: 'Companies per operator', seats: 'Going over the seats',
  autoStaff: 'Hiring operators', salaryGrowth: 'Salary growth', calcMrr: 'Revenue for the cost check', pass: 'Pass marks' };
const handled = new Set(['capital', 'intake', 'rules', 'seatCap', 'partners', 'staff', 'fixed', 'factoryShare', 'val', 'investors', 'years', 'startYear', 'startMonth', 'companies', 'drawn', 'version', 'rev']);
function leaves(o, pre, out) {
  if (o == null || typeof o !== 'object') { out[pre] = o; return out; }
  for (const k of Object.keys(o)) leaves(o[k], pre ? pre + '.' + k : k, out);
  return out;
}
function diffRows(A, B) {
  const rows = INPUTS.filter(i => i.paths.some(p => !same(get(A, p), get(B, p)))).map(i => [i.label, i.fmt(A), i.fmt(B)]);
  // anything else that differs, shown as its changed values
  const keys = new Set([...Object.keys(A), ...Object.keys(B)]);
  keys.forEach(k => {
    if (handled.has(k) || same(A[k], B[k])) return;
    const la = leaves(A[k], '', {}), lb = leaves(B[k], '', {});
    const covered = new Set(INPUTS.flatMap(i => i.paths));
    const ch = [...new Set([...Object.keys(la), ...Object.keys(lb)])].filter(p => !same(la[p], lb[p]) && !covered.has(p ? k + '.' + p : k));
    if (!ch.length) return;
    const show = l => ch.slice(0, 3).map(p => `${p || k} ${l[p] == null ? 'not set' : typeof l[p] === 'number' ? group(l[p]) : String(l[p])}`).join(', ') + (ch.length > 3 ? ` and ${ch.length - 3} more` : '');
    rows.push([OTHER[k] || k, show(la), show(lb)]);
  });
  const kept = S => (S.companies || []).filter(c => c.keep).length;
  if (kept(A) !== kept(B) || !same((A.companies || []).filter(c => c.keep), (B.companies || []).filter(c => c.keep))) rows.push(['Companies entered by hand', String(kept(A)), String(kept(B))]);
  return rows;
}
const group = n => (Math.abs(n) >= 10000 ? sek(n, false) : String(Math.round(n * 100) / 100));
function diffCard(a, b) {
  const rows = diffRows(a.S, b.S);
  return card(cardHead('What differs', 'Only the inputs that are not the same. Everything else is identical.') +
    (rows.length ? `<table class="cmp-table"><colgroup><col style="width:25%"><col style="width:28.5%"><col></colgroup>
    <thead><tr><th>Input</th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table>`
      : emptyState('No inputs differ', 'Only the companies drawn differ.')), { csv: 'cmp-diff' });
}
registerCsv('cmp-diff', () => { const { a, b } = last; return [['Input', a.name, b.name], ...diffRows(a.S, b.S)]; });

// ---------- outcome distributions
const BASE_COL = '#52525b';
const the = s => (s.name === 'This plan' ? 'this plan' : 'the ' + s.name);
const The = s => { const t = the(s); return t.charAt(0).toUpperCase() + t.slice(1); };
const binLab = b => (b.hi == null || !isFinite(b.hi) ? `${b.lo}×+` : b.lo === 0 ? `<${b.hi}×` : `${b.lo}–${b.hi}×`);
const lossShare = f => f.inv.hist.filter(b => b.hi != null && isFinite(b.hi) && b.hi <= 1).reduce((s, b) => s + b.p, 0);
function distCard(a, b, W) {
  const head = cardHead('How the futures end for investors', `Share of futures by investors’ multiple after ${b.S.years} years, on the same scale for both plans.`,
    { tip: TIPS.dist, extra: '<span class="badge info">All futures</span>' });
  if (!a.fut || !b.fut) return card(head + loading());
  const yMax = Math.max(...a.fut.inv.hist.map(x => x.p), ...b.fut.inv.hist.map(x => x.p));
  const w = (W.full - 32) / 2;
  const one = (s, id, color) => {
    const hist = s.fut.inv.hist, at = hist.findIndex(x => x.lo >= 1), n = s.fut.n;
    return `<div class="stack" style="gap:8px"><span class="t-small-strong">${esc(s.name)}</span>` + barChart({ id, w, h: 190, yMax, label: `Outcome distribution, ${s.name}`,
      bars: hist.map(x => ({ label: binLab(x), p: x.p, color, top: x.p >= 0.005 ? Math.round(x.p * 100) + '%' : '' })), ref: { at, label: 'Money back' },
      hover: i => `<div class="tt-title">${esc(s.name)}, ${binLab(hist[i])}</div><div>${pct(hist[i].p)} of futures, about ${Math.round(hist[i].p * n)} of ${n}</div>` }) + '</div>';
  };
  const note = `${The(a)} loses money for investors in ${pct(lossShare(a.fut))} of futures and at least doubles it in ${pct(a.fut.inv.pTvpi[2])}. ${The(b)} loses money in ${pct(lossShare(b.fut))} and at least doubles it in ${pct(b.fut.inv.pTvpi[2])}.`;
  return card(head + `<div class="row2" style="gap:32px">${one(a, 'cmp-dist-a', BASE_COL)}${one(b, 'cmp-dist-b', C.blue)}</div><p class="cmp-note">${esc(note)}</p>`,
    { csv: 'cmp-dist', updating: a.pending || b.pending });
}
registerCsv('cmp-dist', () => {
  const { a, b } = last;
  return [['Multiple band', `Share of futures, ${a.name}`, `Share of futures, ${b.name}`], ...a.fut.inv.hist.map((x, i) => [binLab(x), x.p, b.fut.inv.hist[i] ? b.fut.inv.hist[i].p : ''])];
});

// ---------- cash of both example futures
const cashLine = s => { const R = s.ex.R, gone = R.summary.woundUpAt; return R.months.map((m, i) => (gone && i + 1 > gone ? null : m.cash)); };
function cashCard(a, b, W) {
  const head = cardHead('Factory cash', 'Cash at the end of each month in each plan’s example future.',
    { tip: 'Each plan’s example future is its middle future by investors’ multiple. A line stops in the month that plan runs out of money.', extra: '<span class="badge">Example future</span>' });
  if (!a.ex || !b.ex) return card(head + loading('Working out the example futures'));
  const la = cashLine(a), lb = cashLine(b), n = Math.max(la.length, lb.length);
  const pad = l => l.concat(Array(n - l.length).fill(null));
  const marks = [], labels = [];
  [[a, la], [b, lb]].forEach(([s, l]) => {
    const gone = s.ex.R.summary.woundUpAt;
    if (!gone) return;
    marks.push({ x: gone, y: l[gone - 1], color: '#dc2626' });
    labels.push({ x: Math.min(gone + 2, n - 1), y: l[gone - 1], dy: -6, text: `${s.name} out of money, ${cal(s.S, gone)}`, anchor: gone > n * 0.75 ? 'end' : 'start', cls: 'cmp-out' });
  });
  const S = b.S;
  const chart = timeChart({ id: 'cmp-cash', w: W.full, h: 260, n, S, yUnit: 'MSEK', label: 'Factory cash in both example futures',
    layers: [{ type: 'line', values: pad(la), color: BASE_COL, dash: '4 3', width: 1.5 }, { type: 'line', values: pad(lb), color: C.blue, width: 1.6 }], marks, labels,
    click: () => {},
    hover: m => {
      const v = (s, l) => { const g = s.ex.R.summary.woundUpAt; return l[m - 1] != null ? msek(l[m - 1]) : g && m > g ? `out of money since ${cal(s.S, g)}` : '–'; };
      return `<div class="tt-title">${cal(S, m)}, month ${m}</div><div>${esc(a.name)} ${v(a, la)}</div><div>${esc(b.name)} ${v(b, lb)}</div>`;
    } });
  const gones = [a, b].filter(s => s.ex.R.summary.woundUpAt);
  const note = gones.length ? `${gones.length > 1 ? 'Both lines stop' : The(gones[0]) + '’s line stops'} when ${gones.length > 1 ? 'each plan runs' : 'it runs'} out of money. Later months are blank, not zero.`
    : 'Neither example future runs out of money.';
  return card(head + chart + legend([{ label: a.name, color: BASE_COL, kind: 'dash' }, { label: b.name, color: C.blue, kind: 'ln' }]) + `<p class="cmp-note">${esc(note)}</p>`, { csv: 'cmp-cash' });
}
registerCsv('cmp-cash', () => {
  const { a, b } = last, la = cashLine(a), lb = cashLine(b), n = Math.max(la.length, lb.length), rows = [];
  for (let i = 0; i < n; i++) rows.push([i + 1, cal(b.S, i + 1), la[i] == null ? '' : la[i], lb[i] == null ? '' : lb[i]]);
  return [['Month', 'Date', `Cash, ${a.name} example future (SEK)`, `Cash, ${b.name} example future (SEK)`], ...rows];
});

// ---------- empty state
function emptyCard(a) {
  return card(`<div class="cmp-empty">${emptyState('Nothing to compare yet', `<span class="text" style="display:block;margin:0 auto">Save the plan you are working on, or open a saved plan file. Its numbers then appear here next to ${esc(the(a))}.</span>`,
    `<div class="hstack" style="margin-top:4px"><button class="btn primary" data-action="save-file">Save this plan</button><button class="btn outline" data-action="cmp-open">${icon('folder-open', 's14')}Open a saved plan</button></div>`)}</div>`);
}

// ---------- opening a saved plan file
async function openPlanFile() {
  if (state.edited) {
    const v = await dialog({ title: 'Keep your changes?', body: 'This plan has changes that are not saved in a file. Opening another plan replaces them. Undo can bring them back during this session.',
      actions: [{ label: 'Cancel', value: null }, { label: 'Open anyway', value: 'open', kind: 'primary' }] });
    if (v !== 'open') return;
  }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    try { store.importPlan(await f.text(), f.name); toast('Opened ' + f.name); }
    catch (err) { await dialog({ title: 'This file cannot be opened', body: esc(err.message) + ' Nothing has changed. Pick a file saved with Save file.', actions: [{ label: 'OK', value: 1, kind: 'primary' }] }); }
  };
  inp.click();
}

export default {
  key: 'compare', title: 'Compare', icon: 'compare', desc: 'What changes between two plans, and what it does to the outcome?',
  render({ W, view }) {
    if (!state.ex) return loading('Working out the plan');
    const ch = choices();
    const A = valid(view.cmpA, ch.a, 'base'), B = valid(view.cmpB, ch.b, 'current');
    const a = side(A), b = side(B);
    last = { a, b };
    const out = [plansCard(ch, A, B)];
    if (same(a.S, b.S)) out.push(emptyCard(a));
    else out.push(fiveCard(a, b), diffCard(a, b), distCard(a, b, W), cashCard(a, b, W));
    return out.join('');
  },
  actions: {
    'cmp-open': () => openPlanFile(),
  },
};
