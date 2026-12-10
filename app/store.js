// The plan, the results and the work that turns one into the other.
//   1. futures(S, n) in a worker feeds every whole-plan card.
//   2. The example future (the one closest to typical on cash back, see typicalK) runs here on the page: it takes a few milliseconds.
//   3. The sensitivity ranking runs in its own worker, one half of one assumption at a time.
// Nothing leaves the browser. The plan is kept in localStorage and saved to or opened from a file.

const F = window.FactoryModel;
export { F };

const KEY = 'factory-economics-v1';
const UNDO_MAX = 60;
const SENS_N = 200;

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
let notifyQueued = false;
export function notify() {
  if (notifyQueued) return;
  notifyQueued = true;
  requestAnimationFrame(() => { notifyQueued = false; listeners.forEach(fn => fn(state)); });
}

const clone = o => JSON.parse(JSON.stringify(o));
// The plan as it was opened, picked or saved. "Edited" means the plan differs from it, so typing a value back clears it.
let cleanKey = '';
const planKey = S => JSON.stringify(S, (k, v) => (k === 'calcMrr' ? undefined : v));   // an old what-if figure some stored plans carry
function markClean() { cleanKey = planKey(state.S); state.edited = false; }
function checkEdited() { state.edited = planKey(state.S) !== cleanKey; }
export function markSaved(name) { state.fileName = name; markClean(); save(); notify(); }
export const planLabel = k => (k === 'custom' ? 'Custom plan' : 'Investor presentation plan');
export const PLAN_NAMES = { deck: '100 MSEK: investor presentation', custom: '110 MSEK: Custom' };

export const state = {
  S: null,              // the plan being worked on
  origin: 'deck',       // which named plan it started from
  edited: false,        // changed since it was opened or reset
  fileName: '',         // set when the plan came from a file
  baselineKey: 'deck',  // the plan every change figure compares with
  baseS: null,
  n: 500,
  month: 12,
  invalid: {},          // path -> message for values that cannot be used
  undo: [],
  fut: null, futFull: null, futPending: false, futError: '',
  baseFut: null, basePending: false,
  ex: null,             // the example future: { k, S, R, V, I, rows }
  sens: null,           // { key, base, rows: { key: { lo, hi } }, done, of }
  other: {},            // futures and example for other named plans (Compare): key -> { fut, ex, pending }
  playing: false,
  took: {},             // how long the last run of 500 and of 2,500 futures took here, ms
  sweep: null,
  view: (() => { try { return JSON.parse(sessionStorage.getItem('factory-view') || '{}'); } catch (e) { return {}; } })(),   // page choices: segments, filters
};

// ---------- persistence
// A plan from an older version of the tool (version 2) is moved to the current shape; anything else is used as it is.
function upgrade(S) {
  if (!S || typeof S !== 'object' || !S.version) return null;
  const M = S.version === 2 ? F.migrate(S) : S;
  if (!M || !Array.isArray(M.capital) || !M.intake || !M.years || !M.profiles || !M.partners) return null;
  if (!Array.isArray(M.companies)) { try { M.companies = F.generateCompanies(Object.assign({}, M, { companies: [] })); } catch (e) { return null; } }
  return M;
}
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const S = raw && raw.S && upgrade(raw.S);
    if (S) {
      state.S = S;
      state.origin = raw.origin === 'custom' ? 'custom' : 'deck';
      state.fileName = raw.fileName || '';
      cleanKey = state.fileName && raw.clean ? raw.clean : planKey(F.planOf(state.origin));
      checkEdited();
      state.baselineKey = raw.baselineKey || 'deck';
      if (raw.baseS) state.baseS = raw.baseS;
      state.n = raw.n === 2500 ? 2500 : 500;
      state.month = +raw.month || 12;
      return true;
    }
  } catch (e) { /* a damaged store starts afresh */ }
  return false;
}
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ S: state.S, origin: state.origin, edited: state.edited, fileName: state.fileName, clean: state.fileName ? cleanKey : null,
        baselineKey: state.baselineKey, baseS: state.baselineKey === 'saved' ? state.baseS : null, n: state.n, month: state.month }));
    } catch (e) { /* storage full or blocked: the plan still works for this session */ }
  }, 200);
}

export function init() {
  if (!load()) { state.S = F.planOf('deck'); state.origin = 'deck'; markClean(); }
  if (!state.baseS || state.baselineKey !== 'saved') state.baseS = F.planOf(state.baselineKey === 'custom' ? 'custom' : 'deck');
  if (state.baselineKey === 'saved' && !state.baseS) { state.baselineKey = 'deck'; state.baseS = F.planOf('deck'); }
  state.month = Math.min(Math.max(1, state.month), state.S.years * 12);
  lastIntake = intakeKey(state.S);
  runExample(1 + Math.floor((state.n - 1) / 2));
  schedule(0);
}

// ---------- reading and writing inputs
export function get(path, S = state.S) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), S);
}
function setIn(S, path, v) {
  const ks = path.split('.');
  let o = S;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = v;
}
function pushUndo() {
  state.undo.push({ S: JSON.stringify(state.S), origin: state.origin, fileName: state.fileName, clean: cleanKey });
  if (state.undo.length > UNDO_MAX) state.undo.shift();
}
// Change one input. `check` returns an error message or ''. An invalid value is kept off the plan:
// the field shows it in red and the last good result stays on screen.
export function set(path, value, check) {
  const err = check ? check(value) : '';
  if (err) { state.invalid[path] = { value, message: err }; notify(); return false; }
  clearInvalid(path);
  if (get(path) === value) { notify(); return true; }
  pushUndo();
  setIn(state.S, path, value);
  // a pass mark changes how the results are judged, not the results: nothing has to run again
  if (/^pass\./.test(path)) { checkEdited(); save(); notify(); return true; }
  afterChange();
  return true;
}
// Several changes as one step (one undo, one run)
export function update(fn) {
  pushUndo();
  fn(state.S);
  afterChange();
}
// A refused entry is kept off the plan and shown in its box with the reason. It never holds back the figures.
export function clearInvalid(prefix) {
  for (const k of Object.keys(state.invalid)) if (!prefix || k === prefix || k.startsWith(prefix + '.')) delete state.invalid[k];
}
function afterChange() {
  state.month = Math.max(1, Math.min(state.month, state.S.years * 12));
  // the plan's companies are drawn from its intake: draw them again when the intake changes
  regenerate();
  checkEdited();
  save();
  runExample(state.ex ? state.ex.k : 1);
  schedule(300);
  notify();
}
let lastIntake = '';
const intakeKey = S => JSON.stringify([S.intake, S.years, S.startYear, S.startMonth, S.profiles]);
function regenerate() {
  const S = state.S, key = intakeKey(S);
  if (key === lastIntake) return;
  lastIntake = key;
  S.companies = F.generateCompanies(Object.assign({}, S, { companies: (S.companies || []).filter(c => c.keep) }));
}
export function hasInvalid() { return Object.keys(state.invalid).length > 0; }
export function undo() {
  const last = state.undo.pop();
  if (!last) return;
  state.S = JSON.parse(last.S); state.origin = last.origin; state.fileName = last.fileName; cleanKey = last.clean;
  checkEdited();
  state.month = Math.max(1, Math.min(state.month, state.S.years * 12));
  state.invalid = {};
  lastIntake = intakeKey(state.S);
  save(); runExample(state.ex ? state.ex.k : 1); schedule(0); notify();
}
export function resetTo(key) {
  pushUndo();
  state.S = F.planOf(key); state.origin = key; state.fileName = ''; state.invalid = {}; markClean();
  lastIntake = intakeKey(state.S);
  save(); pickExample = true; runExample(1 + Math.floor((state.n - 1) / 2)); schedule(0); notify();
}
// put one input back to what the baseline has
export function resetPath(path) {
  const v = get(path, state.baseS);
  pushUndo();
  setIn(state.S, path, clone(v));
  clearInvalid(path);
  afterChange();
}
export function setN(n) { if (state.n === n) return; state.n = n; save(); schedule(0); scheduleSens(true); notify(); }
export function setMonth(m) {
  const H = state.S.years * 12;
  m = Math.max(1, Math.min(H, Math.round(m)));
  if (m === state.month) return;
  state.month = m; save(); notify();
}
export function setBaseline(key) {
  if (key === 'current') { state.baselineKey = 'saved'; state.baseS = clone(state.S); }
  else { state.baselineKey = key; state.baseS = F.planOf(key); }
  state.baseFut = null; save(); schedule(0); notify();
}
export function baselineName() {
  return state.baselineKey === 'saved' ? 'the saved plan' : state.baselineKey === 'custom' ? 'the Custom plan' : 'the presentation plan';
}
export function planName() {
  if (state.fileName && !state.edited) return state.fileName;
  if (!state.edited) return PLAN_NAMES[state.origin];
  return 'Changed from ' + (state.fileName || PLAN_NAMES[state.origin]);
}

// A plan in one line, as the Plan menu shows it. `short` is for the plan being worked on: "60 + 50 MSEK, ...".
export function planLine(S, short) {
  const caps = S.capital.filter(c => +c.amount > 0), M = a => Math.round(a / 1e5) / 10;
  const money = short ? caps.map(c => M(+c.amount)).join(' + ') + ' MSEK'
    : caps.map((c, i) => `${M(+c.amount)}${i === 0 ? ' MSEK' : ''} in month ${c.month}`).join(caps.length === 2 ? ' and ' : ', ');
  const I = S.intake, intake = I.y1 === I.later ? `${I.y1} companies a year` : `${I.y1} then ${I.later} a year`;
  return `${money || 'No money raised'}, ${intake}, review in month ${S.rules.reviewMonth}`;
}

// odds source
export function applySource(key) {
  update(S => { F.applySource(S, key); });
}

// ---------- files
export function exportPlan() {
  return JSON.stringify({ format: 'factory-economics-plan', version: 1, saved: new Date().toISOString().slice(0, 10),
    origin: state.origin, plan: state.S }, null, 2);
}
export function importPlan(text, name) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('This file is not a plan. It could not be read as JSON.'); }
  const S = data && data.plan ? data.plan : data && data.S ? data.S : data;
  const M = upgrade(S);
  if (!M) throw new Error('This file is not a Factory economics plan.');
  pushUndo();
  state.S = M; state.origin = data.origin === 'custom' ? 'custom' : 'deck';
  state.fileName = String(name || 'Saved plan').replace(/\.json$/i, ''); state.invalid = {}; markClean();
  lastIntake = intakeKey(state.S);
  save(); pickExample = true; runExample(1 + Math.floor((state.n - 1) / 2)); schedule(0); notify();
}

// ---------- the example future
export function exampleOf(S, k) {
  const s = F.drawFuture(S, k), R = F.run(s), V = F.valuation(R, s), I = F.investorReturns(R, s, V);
  return { k, S: s, R, V, I, rows: F.founders(R, s) };
}
let pickExample = true;
const middleK = r => (r && r.examples && r.examples.typical ? r.examples.typical.k : r && r.examples && r.examples.middle ? r.examples.middle.k : r && r.example ? r.example.k : 0);
export const exampleKOf = fut => middleK(fut) || 1;
// true when the example shown is still the typical future of the plan as it is now
export function exampleIsMiddle() { const k = middleK(state.fut); return !k || !state.ex || state.ex.k === k; }
export function useMiddleExample() { const k = middleK(state.fut); if (k && state.ex && state.ex.k !== k) { runExample(k); notify(); } }
function runExample(k) {
  try { state.ex = exampleOf(state.S, k); } catch (e) { console.error(e); }
}

// The month with the least cash in the bank at its end, read from the month rows themselves so that every
// marker agrees with the month table. Stops at the wind-up.
export function lowestMonth(R) {
  const gone = R.summary.woundUpAt, last = gone ? gone - 1 : R.months.length;
  let m = 0, cash = Infinity;
  for (let i = 0; i < last; i++) if (R.months[i].cash < cash) { cash = R.months[i].cash; m = i + 1; }
  return m ? { m, cash } : null;
}

// ---------- workers
// A pool over ../engine.worker.js, which runs any engine call by name. Futures are split into slices, one per worker,
// and put back together with summarise() here: future k is the same on any thread.
class Pool {
  constructor(size) { this.size = size; this.idle = []; this.busy = new Map(); this.queue = []; this.n = 0; }
  spawn() { const w = new Worker('../engine.worker.js'); w.onmessage = e => this.done(w, e.data); w.onerror = e => this.done(w, { error: e.message || 'Worker failed' }); return w; }
  run(fn, args) {
    return new Promise((resolve, reject) => { this.queue.push({ fn, args, resolve, reject }); this.pump(); });
  }
  pump() {
    while (this.queue.length && (this.idle.length || this.busy.size < this.size)) {
      const job = this.queue.shift(), w = this.idle.pop() || this.spawn();
      job.id = ++this.n; this.busy.set(w, job);
      w.postMessage({ id: job.id, fn: job.fn, args: job.args });
    }
  }
  done(w, data) {
    const job = this.busy.get(w);
    this.busy.delete(w); this.idle.push(w);
    if (job) data.error ? job.reject(new Error(data.error)) : job.resolve(data.result);
    this.pump();
  }
  cancel() {
    this.queue.splice(0).forEach(j => j.reject(new Error('superseded')));
    for (const [w, job] of this.busy) { w.terminate(); job.reject(new Error('superseded')); }
    this.busy.clear();
  }
}
const cores = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
const futPool = new Pool(cores), sensPool = new Pool(Math.max(1, Math.min(3, cores - 1)));
// The example future is the one closest to typical on the cash paid back to investors, among the futures that end the way
// most do (the Factory closed, or not). What investors end with on paper and the lowest cash count half as much each, so it
// is not an odd one on those either. The engine's own pick, the middle by investors' multiple, paid twice the typical cash.
function typicalK(rows) {
  const n = rows.length;
  if (!n) return 0;
  const gone = rows.filter(r => r.woundUp).length * 2 > n;
  const rank = key => { const m = new Map(); rows.slice().sort((a, b) => a[key] - b[key]).forEach((r, i) => m.set(r.k, n > 1 ? i / (n - 1) : 0.5)); return m; };
  const rd = rank('dpi'), rt = rank('tvpi'), rc = rank('minCash');
  let best = 0, least = Infinity;
  for (const r of rows) {
    if (!!r.woundUp !== gone) continue;
    const d = Math.abs(rd.get(r.k) - 0.5) + 0.5 * Math.abs(rt.get(r.k) - 0.5) + 0.5 * Math.abs(rc.get(r.k) - 0.5);
    if (d < least) { least = d; best = r.k; }
  }
  return best;
}
function futuresIn(pool, S, n, light) {
  const parts = Math.min(pool.size, 8), per = Math.ceil(n / parts), jobs = [];
  for (let from = 1; from <= n; from += per) jobs.push(pool.run('futureRows', [S, from, Math.min(n, from + per - 1), { light }]));
  return Promise.all(jobs).then(chunks => {
    const rows = [].concat(...chunks), fut = F.summarise(S, rows), k = typicalK(rows);
    if (k) fut.examples = Object.assign({}, fut.examples, { typical: { k } });
    return fut;
  });
}
const cache = new Map();   // whole plans already worked out, so the baseline and Compare do not run twice
const ck = (S, n, light) => JSON.stringify([n, !!light, Object.assign({}, S, { pass: undefined, calcMrr: undefined })]);
function cached(S, n, light) {
  const key = ck(S, n, light);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  return futuresIn(futPool, S, n, light).then(r => { cache.set(key, r); if (cache.size > 16) cache.delete(cache.keys().next().value); return r; });
}

let timer = 0, gen = 0;
function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(go, delay);
  state.futPending = true;
}
function go() {
  futPool.cancel();
  for (const k in state.other) if (state.other[k].pending) delete state.other[k];
  const my = ++gen, S = clone(state.S), n = state.n, t0 = performance.now();
  state.futPending = true; state.futError = ''; notify();
  // 2,500 futures run light; the cash band and founder figures then come from the first 500, run in full
  const wasCached = cache.has(ck(S, n, n !== 500));
  const main = cached(S, n, n !== 500);
  const full = n === 500 ? main : cached(S, 500, false);
  main.then(r => {
    if (my !== gen) return;
    state.fut = r; if (!wasCached) state.took[n] = performance.now() - t0;
    // The example is the typical future when a plan is opened. After that it stays the same future, so that a change to
    // the plan shows its own effect and not the effect of looking at different luck.
    const k = middleK(r);
    if (k && pickExample) { pickExample = false; if (!state.ex || state.ex.k !== k) runExample(k); }
    notify();
  }).catch(err => { if (my === gen && err.message !== 'superseded') { state.futError = err.message; state.futPending = false; notify(); } });
  full.then(r => { if (my !== gen) return; state.futFull = r; notify(); }).catch(() => {});
  Promise.all([main, full]).then(() => { if (my !== gen) return; state.futPending = false; notify(); }).catch(() => {});
  state.basePending = true;
  if (state.baseFut && state.baseFut.n !== n) state.baseFut = null;
  cached(clone(state.baseS), n, n !== 500).then(r => { if (my !== gen) return; state.baseFut = r; state.basePending = false; notify(); })
    .catch(err => { if (err.message !== 'superseded') { state.basePending = false; notify(); } });
  state.sens = null;
  scheduleSens(false);
}

// ---------- other named plans (Compare)
export function otherPlan(key) {
  const S = F.planOf(key), n = state.n, k = ck(S, n, n !== 500);
  const o = state.other[key];
  if (o && o.k === k) return o;
  const rec = { k, fut: null, ex: null, pending: true };
  state.other[key] = rec;
  cached(S, n, n !== 500).then(r => {
    rec.fut = r; rec.pending = false;
    rec.ex = exampleOf(S, exampleKOf(r));
    notify();
  }).catch(err => { if (state.other[key] === rec) delete state.other[key]; if (err.message !== 'superseded') notify(); });
  return rec;
}

// ---------- sensitivity, on demand (Overview and Risk ask for it)
let sensWanted = false, sensTimer = 0, sensGen = 0;
export function wantSens() {
  sensWanted = true;
  if (!state.sens) scheduleSens(false);
}
function scheduleSens(force) {
  if (force) state.sens = null;
  if (!sensWanted) return;
  clearTimeout(sensTimer);
  sensTimer = setTimeout(runSens, 400);
}
// Plain names for the assumptions whose names in the engine use its own words.
const DRIVER_NAMES = { tail: 'Spin-offs that grow to 10 times their size in the Factory', growth: 'Monthly growth, Breakout and Steady',
  spingrowth: 'Growth after leaving the Factory', premium: 'Price when more money is raised later', exit: 'Spin-offs sold a year' };
// Three decisions the engine's own list leaves out, tested here the same way: the plan is run with the low and with the high value.
export function extraDrivers(S) {
  const total = F.capitalOf(S), seats = +S.seatCap || 0, per = +S.perOperator || 0, m = v => Math.round(v / 1e6) + ' MSEK';
  const scale = f => s => { s.capital.forEach(c => { c.amount = (+c.amount || 0) * f; }); };
  return [
    total > 0 && { key: 'x-capital', label: 'Money raised', kind: 'lever', lo: m(total * 0.75), hi: m(total * 1.25), f: { lo: scale(0.75), hi: scale(1.25) } },
    seats > 0 && { key: 'x-seats', label: 'Seats in the office', kind: 'lever', lo: `${Math.round(seats / 2)} seats`, hi: `${seats * 2} seats`, f: { lo: s => { s.seatCap = Math.round(seats / 2); }, hi: s => { s.seatCap = seats * 2; } } },
    per > 0 && { key: 'x-team', label: 'Companies one partner or operator looks after', kind: 'lever', lo: String(Math.max(1, Math.round(per / 2))), hi: String(per * 2),
      f: { lo: s => { s.perOperator = Math.max(1, Math.round(per / 2)); }, hi: s => { s.perOperator = per * 2; } } },
  ].filter(Boolean);
}
function runSens() {
  sensPool.cancel();
  const S = clone(state.S), my = ++sensGen;
  const extra = extraDrivers(S);
  const ds = F.drivers(S).map(d => ({ key: d.key, label: DRIVER_NAMES[d.key] || d.label, kind: d.kind, lo: d.lo.label, hi: d.hi.label }))
    .concat(extra.map(d => ({ key: d.key, label: d.label, kind: d.kind, lo: d.lo, hi: d.hi })));
  const sens = { n: SENS_N, base: null, rows: {}, drivers: ds, done: 0, of: ds.length * 2 + 1 };
  state.sens = sens; notify();
  const step = (key, side) => sensPool.run('sensitivityByKey', [S, key, SENS_N, side]).then(r => {
    if (my !== sensGen) return;
    if (!key) sens.base = r;
    else { const row = sens.rows[key] || (sens.rows[key] = { key }); row[side] = r[side]; }
    sens.done++; notify();
  }).catch(err => { if (err.message !== 'superseded' && my === sensGen) { sens.error = err.message; notify(); } });
  // an extra one runs the changed plan as it stands, which gives the same figures as a test of the engine's own
  const stepX = (d, side) => { const S2 = clone(S); d.f[side](S2); return sensPool.run('sensitivityByKey', [S2, null, SENS_N]).then(r => {
    if (my !== sensGen) return;
    const row = sens.rows[d.key] || (sens.rows[d.key] = { key: d.key }); row[side] = Object.assign({ label: d[side] }, r);
    sens.done++; notify();
  }).catch(err => { if (err.message !== 'superseded' && my === sensGen) { sens.error = err.message; notify(); } }); };
  step(null);
  ds.forEach(d => { if (!/^x-/.test(d.key)) { step(d.key, 'lo'); step(d.key, 'hi'); } });
  extra.forEach(d => { stepX(d, 'lo'); stepX(d, 'hi'); });
  // companies per year, swept from 2 to 24: the one lever drawn as a curve
  const sw = { key: 'intake', values: SWEEP_VALUES, points: {} };
  state.sweep = sw;
  SWEEP_VALUES.forEach(v => sensPool.run('sweepOne', [S, 'intake', v, SENS_N]).then(r => {
    if (my !== sensGen) return;
    sw.points[v] = r; notify();
  }).catch(() => {}));
}
const SWEEP_VALUES = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24];
// ---------- capital against odds, on demand (Risk asks for it)
// Each cell is the plan run with that much money raised and that share of companies succeeding, everything else as set.
// The last step looks for the smallest raise that meets the pass mark on running out, at the odds as set.
const GRID_CAP = [0.75, 1, 1.25, 1.5, 2], GRID_ODDS = [-10, 0, 10];
let gridGen = 0, gridKey = '';
export function wantGrid() {
  const S = state.S, key = JSON.stringify(Object.assign({}, S, { calcMrr: 0 }));
  if (gridKey === key && state.grid) return;
  if (state.futPending) return;            // wait for the main figures, so the page stays quick while a number is typed
  gridKey = key;
  const my = ++gridGen, total = F.capitalOf(S), base = +S.intake.success || 0, P = passMarks(S);
  const odds = GRID_ODDS.map(d => Math.max(1, Math.min(95, base + d))), caps = GRID_CAP.map(f => Math.round(total * f / 1e6) * 1e6);
  const grid = { caps, odds, base, total, cells: {}, done: 0, of: caps.length * odds.length, need: undefined };
  state.grid = grid;
  if (!(total > 0)) return;
  odds.forEach(o => caps.forEach(c => {
    const S2 = clone(S); S2.intake.success = o;
    sensPool.run('sweepOne', [S2, 'capital', c, SENS_N]).then(r => { if (my !== gridGen) return; grid.cells[o + ':' + c] = r; grid.done++; notify(); })
      .catch(() => { if (my === gridGen && state.grid === grid) { gridKey = ''; state.grid = null; gridGen++; notify(); } });   // stopped by a newer run of the tests: ask again
  }));
  // p[measure] >= target on one side and below it on the other: here, 1 − the share that runs out
  sensPool.run('breakPoint', [clone(S), 'capital', total * 0.5, total * 4, 'pWoundUp', P.out + 1e-9, SENS_N]).then(r => {
    if (my !== gridGen) return;
    const below = (r.points || []).filter(p => p.pWoundUp <= P.out).map(p => p.value);
    grid.need = below.length ? Math.min(...below) : null; notify();
  }).catch(() => {});
}
// How far the tests of the assumptions have come: null when none are running.
export function sensProgress() {
  const s = state.sens, sw = state.sweep;
  if (!sensWanted || !s || s.error) return null;
  const done = s.done + (sw ? Object.keys(sw.points).length : 0), of = s.of + SWEEP_VALUES.length;
  return done >= of ? null : { done, of };
}
// Rows ranked by the spread of one measure: 'pWoundUp' | 'pShort' | 'tvpi' | 'minCash' | 'dpi' | 'pOne'
export function sensRanked(measure) {
  const s = state.sens;
  if (!s) return [];
  return s.drivers.map(d => {
    const r = s.rows[d.key];
    if (!r || !r.lo || !r.hi) return Object.assign({ pending: true }, d);
    const lov = r.lo[measure], hiv = r.hi[measure];
    return Object.assign({}, d, { lov, hiv, spread: Math.abs(hiv - lov), loRes: r.lo, hiRes: r.hi });
  }).sort((a, b) => (b.spread == null ? -1 : b.spread) - (a.spread == null ? -1 : a.spread));
}

// ---------- stress cases ("If one thing changes"), on the example future
let stressCache = { key: '', res: null };
export function stressCases() {
  if (!state.ex) return null;
  const key = JSON.stringify([state.ex.k, state.S]);
  if (stressCache.key !== key) stressCache = { key, res: F.stress(state.ex.S) };
  return stressCache.res;
}

// ---------- warnings for the sidebar counts and Needs attention
export function warnings() {
  const out = [], ex = state.ex, S = state.S;
  if (!ex) return out;
  const R = ex.R, sm = R.summary, months = R.months;
  const firstOver = months.findIndex(m => m && m.nFounders > S.seatCap);
  if (firstOver >= 0) {
    const peak = months.reduce((a, m) => Math.max(a, m.nFounders), 0);
    out.push({ page: 'team', tone: 'warning', m: firstOver + 1, what: 'People pass the ' + S.seatCap + ' seats', cons: 'up to ' + peak + ' at once in the example future',
      action: 'Add seats or start fewer companies', go: 'team' });
  }
  const pass = passMarks(S).cash;
  if (sm.woundUpAt) out.push({ page: 'cash', tone: 'danger', m: sm.woundUpAt, what: 'The money runs out', cons: 'the Factory is closed in the example future', action: 'Open Cash & runway', go: 'cash' });
  else if (sm.cashOut) out.push({ page: 'cash', tone: 'warning', m: sm.cashOut, what: 'The money raised stops covering costs', cons: sm.stakeSales && sm.stakeSales.length ? 'stakes are sold to keep going in the example future' : 'new companies are paused in the example future', action: 'Open Cash & runway', go: 'cash' });
  else if (sm.minCash < pass) out.push({ page: 'cash', tone: 'warning', m: sm.minCashMonth, what: 'Cash falls to ' + Math.round(sm.minCash / 1e6) + ' MSEK',
      cons: 'under the ' + Math.round(pass / 1e6) + ' MSEK pass mark in the example future', action: 'Open Cash & runway', go: 'cash' });
  if (sm.autoStaffPeak > 0) { const i = months.findIndex(m => m.nAuto > 0); out.push({ page: 'team', tone: 'warning', m: i + 1, what: 'More companies than the team can support', cons: 'up to ' + sm.autoStaffPeak + ' operators are hired to keep up', action: 'Open Team & seats', go: 'team' }); }
  return out.sort((a, b) => a.m - b.m);
}
export function warningCount(page) { return warnings().filter(w => w.page === page).length; }

// pass marks (the three limits); kept on the plan so they save with it
// "Covers its costs" has one answer on every page: the month in the typical future, or 0 for never when half the futures
// or more never get there (the middle one then sits on the edge of the forecast, which is not a date anyone should read).
export function coversCostsAt(fut, S) {
  const m = fut.breakEven[1], H = S.years * 12;
  return fut.pNeverProfit >= 0.5 || !m || !isFinite(m) || m >= H ? 0 : m;
}
export function passMarks(S = state.S) {
  const n = F.needs(S);
  // cashBack is the pass mark for money back in cash alone: 0 means the partners have not set one
  const P = Object.assign({ out: 10, cashMonths: 12, back: 80, cashBack: 0, agreed: '' }, S.pass);
  return { out: P.out / 100, cash: P.cashMonths * n.base, back: P.back / 100, cashBack: +P.cashBack > 0 ? P.cashBack / 100 : 0, agreed: String(P.agreed || '').trim(), raw: P };
}
