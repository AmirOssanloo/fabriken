// The frame around every page: sidebar, top bar, verdict strip, timeline. Routing and event handling.
import * as store from './store.js';
import { state, F } from './store.js';
import { h, icon, morph, openMenu, closeMenu, dialog, toast, download, tipFor, hideTip, showTip, parseInput, csvBuilders, cardImage, widths, toCsv } from './ui.js';
import { charts, chartPick } from './charts.js';
import { msek, mult, pct, cal, esc, sek, money, spare, LOW_CASH } from './format.js';
import { PAGES, NAV } from './pages/index.js';

export const view = state.view;   // page-level choices: segments, filters, selections
export function setView(k, v) { view[k] = v; sessionStorage.setItem('factory-view', JSON.stringify(view)); render(); }

let route = 'overview', routeAt = '';
function readRoute() {
  // with no page named, a visitor lands on the guide
  const [r, q] = (location.hash.replace(/^#\/?/, '') || 'start').split('?');
  route = PAGES[r] ? r : 'overview';
  routeAt = q && q.startsWith('at=') ? decodeURIComponent(q.slice(3)) : '';
}
// a link that names one input opens the page at that box
function landOnInput() {
  if (!routeAt) { window.scrollTo(0, 0); return; }
  const at = routeAt.replace(/["\\]/g, '');
  requestAnimationFrame(() => {
    const el = document.querySelector(`[data-path="${at}"], [data-pf="${at}"]`);
    if (!el) { window.scrollTo(0, 0); return; }
    el.scrollIntoView({ block: 'center' });
    el.focus({ preventScroll: true }); if (el.select) el.select();
    setTimeout(() => { if (document.activeElement === el) el.scrollIntoView({ block: 'center' }); }, 600);   // again once the cards have filled
  });
}

// ---------- sidebar
function sidebar() {
  const counts = { cash: store.warningCount('cash'), team: store.warningCount('team') };
  return `<div class="wordmark"><span>Factory</span><span>economics</span></div>` + NAV.map(g => `<nav class="nav-group" aria-label="${g.label}"><div class="nav-label t-overline">${g.label}</div>
    ${g.items.map(k => { const p = PAGES[k]; const c = counts[k]; return `<a class="nav-item${route === k ? ' active' : ''}${p.later ? ' later' : ''}" href="#/${k}" ${route === k ? 'aria-current="page"' : ''}>${icon('nav-' + p.icon)}<span class="label">${p.nav || p.title}</span>${c ? `<span class="count">${c}</span>` : ''}</a>`; }).join('')}</nav>`).join('')
    // not a page of the simulator: a plain page of text that an AI agent can read without running anything
    + `<nav class="nav-group" aria-label="For agents"><div class="nav-label t-overline">For agents</div>
    <a class="nav-item" href="for-agents.html" data-tip="Everything on these pages written out as text. Give this link to an AI agent and ask it questions.">${icon('sparkles')}<span class="label">Everything as text</span></a></nav>`;
}

// ---------- top bar
function oddsLabel() {
  const S = state.S, src = F.SOURCES.find(s => s.key === S.intake.source);
  const name = src ? (src.key === 'factory' ? 'Own estimate' : src.name.split(':')[0]) : 'Own odds';
  return `${name}, ${S.intake.success}% succeed`;
}
const oddsTip = () => { const I = state.S.intake; return `Of every 100 companies started, ${I.success} succeed. Of those that succeed, ${I.breakout}% break out and grow fast. Of those that fail, ${I.noTraction}% never get a customer.`; };
function topbar() {
  return h`<div class="setup">
    <div class="picker"><span class="t-small muted">Plan</span><button class="chip" data-action="plan-menu" aria-haspopup="menu">${esc(store.planName())}${icon('chevron-down', 's14')}</button></div>
    <div class="picker"><span class="t-small muted">Odds</span><button class="chip" data-action="odds-menu" aria-haspopup="menu" data-tip="${esc(oddsTip())}">${esc(oddsLabel())}${icon('chevron-down', 's14')}</button></div>
    <div class="picker"><span class="t-small muted">Futures</span><button class="chip" data-action="futures-menu" aria-haspopup="menu">${nText(state.n)}${icon('chevron-down', 's14')}</button></div>
    <button class="btn ghost sm" data-action="glossary" data-tip="What the words on these pages mean">${icon('info', 's14')}Words explained</button>
    ${runningHtml()}${state.futError ? `<span class="badge danger" data-tip="${esc(state.futError)}">Could not run the futures</span>` : ''}
  </div>
  <button class="icon-btn" data-action="undo" aria-label="Undo" data-tip="Undo the last change" ${state.undo.length ? '' : 'disabled'}>${icon('undo-2')}</button>
  <button class="btn outline" data-action="save-file">${icon('download')}Save file</button>`;
}

// What is still being worked out. The sign stays until every card is final.
function runningHtml() {
  const sp = store.sensProgress();
  const text = state.futPending || state.basePending ? `Running ${nText(state.n)} futures` : sp ? `Testing ${sp.done} of ${sp.of}` : '';
  const tip = sp && !(state.futPending || state.basePending) ? 'The five numbers are final. The simulator is now trying each assumption low and high, and the bars under “What decides the result” fill in as it goes.' : 'The figures are being worked out. Wait until this text is gone before you read them.';
  return text ? `<span class="running" role="status" data-tip="${esc(tip)}"><span class="spinner" aria-hidden="true"></span>${text}</span>` : '';
}

// ---------- verdict strip
export function verdict(fut, base, S, opt = {}) {
  const P = store.passMarks(S);
  const was = (cur, old, fmt, lowerBetter) => {
    if (opt.noWas) return '';
    if (opt.updating) return `<p class="t-caption" style="color:var(--brand-foreground)">Updating…</p>`;
    if (old == null) return `<p class="t-caption subtle">&nbsp;</p>`;
    if (cur === old || (cur != null && old != null && (Math.abs(cur - old) < 1e-9 || fmt(cur) === fmt(old)))) return `<p class="t-caption subtle">same as ${store.baselineName()}</p>`;
    const better = cur == null ? false : old == null ? true : lowerBetter ? cur < old : cur > old;
    return `<p class="t-caption subtle">was ${fmt(old)}, ${better ? 'better' : 'worse'}</p>`;
  };
  // a range has two ends: say better or worse only when both moved the same way
  const wasRange = (cur, old) => {
    if (opt.noWas) return '';
    if (opt.updating) return `<p class="t-caption" style="color:var(--brand-foreground)">Updating…</p>`;
    if (!old) return `<p class="t-caption subtle">&nbsp;</p>`;
    const txt = r => `${mult(r[0])}–${mult(r[2])}`.replace(/×–/, '–');
    if (txt(cur) === txt(old)) return `<p class="t-caption subtle">same as ${store.baselineName()}</p>`;
    const up = cur[0] >= old[0] && cur[2] >= old[2], down = cur[0] <= old[0] && cur[2] <= old[2];
    return `<p class="t-caption subtle">was ${txt(old)}${up ? ', better' : down ? ', worse' : ''}</p>`;
  };
  if (!fut) return [1, 2, 3, 4, 5].map(() => `<div class="tile" aria-busy="true"><div class="skel" style="width:60%"></div><div class="skel" style="width:40%;height:18px;margin-top:6px"></div><div class="skel" style="width:70%;margin-top:6px"></div></div>`).join('');
  const b = base || null, yrs = S.years;
  const out = fut.pWoundUp, outWarn = out > P.out;
  const lc = fut.minCash[1], lcWarn = lc < P.cash;
  const tv = fut.inv.tvpi, p1 = fut.inv.pTvpi[1], tvWarn = p1 < P.back;
  const dpi = fut.inv.dpi[1], pd1 = fut.inv.pDpi[1], dpWarn = P.cashBack > 0 && pd1 < P.cashBack;
  // "covers its costs" is a date only when most futures get there: when half or more never do, the honest answer is never
  const H = yrs * 12, fin = m => (m && isFinite(m) ? m : null), beOf = f => store.coversCostsAt(f, S) || null, be = beOf(fut);
  const beTxt = m => (m ? cal(S, m) : 'Never');
  // a click explains the number; the explanation carries the link to the page behind it
  const tile = (key, warn, label, value, unit, pass, wasHtml, tip, go) => `<button class="tile${warn ? ' warn' : ''}${opt.updating ? ' stale' : ''}" data-tip-verdict="${key}" data-action="verdict-info" data-key="${key}" data-go="${go}" aria-label="${esc(label)}, ${esc(value)}. What this means" style="text-align:left;border:0;background:none;font:inherit;color:inherit;cursor:pointer">
    <div class="row lab">${warn ? icon('triangle-alert', 's12') : ''}<span class="t-caption ${warn ? '' : 'muted'}">${label}</span>${icon('info', 's12 hint')}</div>
    <div class="vrow"><span class="t-stat val num">${value}</span><span class="t-caption muted">${unit}</span></div>
    <p class="t-caption pass ${warn ? '' : 'subtle'}">${pass}</p>${wasHtml}</button>`;
  const n = fut.n, bl = store.baselineName(), wasT = (old, fmt, cur) => (b && !opt.noWas && old != null && (cur === undefined || fmt(old) !== fmt(cur)) ? ` It was ${fmt(old)} in ${bl}.` : '');
  const who = P.agreed ? `The pass marks were agreed by ${P.agreed}.` : 'The pass marks are the simulator’s starting values and are not marked as agreed. They are set at the bottom of the Overview.', rec = F.windUpOf(S).recover;
  verdictTips = {
    out: `In ${pct(out)} of futures, ${Math.round(out * n)} of ${n}, the money runs out. The Factory is then closed, what it owns in its companies is sold at ${rec}% of its value, and investors get what is left.${wasT(b && b.pWoundUp, pct, out)} The pass mark is at most ${pct(P.out)}. ${who} In ${pct(fut.pCashOut)} of futures the money raised stops covering costs at some point, so new companies are paused or stakes are sold cheaply to keep going.`,
    cash: `This is not a bank balance. It is how low cash would go in the typical future if the Factory sold no stakes and raised no new money. New companies are still paused when cash runs short, which happens in ${pct(fut.pPaused)} of futures. ${lc < 0 ? `${msek(-lc)} short is not the extra money the plan needs. With more money fewer companies are paused, so more is spent. Risk & sensitivity shows how much money would be enough` : `${msek(lc)} spare means the money raised is never used up`}.${wasT(b && b.minCash[1], spare, lc)} One future in ten is ${spare(fut.minCash[0])}. The pass mark is at least ${msek(P.cash, 0)} spare, a year of the Factory's own costs. ${who} The cash graphs show the bank after stakes are sold, so they stop at zero.`,
    tvpi: `What investors end with for every krona put in, counting cash paid out and the paper value of what is not sold. Eight futures in ten end between ${mult(tv[0])} and ${mult(tv[2])}, the typical one at ${mult(tv[1])}.${wasT(b && b.inv.tvpi[1], mult, tv[1]).replace('It was', 'The typical one was')} Most of it is paper. In cash the typical future pays ${mult(dpi)}. Money comes back, on paper or in cash, in ${pct(p1)} of futures, and the pass mark is ${pct(P.back)}. ${who}`,
    dpi: `Cash only. In the typical future investors have been paid ${mult(dpi)} of their money after ${yrs} years.${wasT(b && b.inv.dpi[1], mult, dpi)} They get all of it back in cash in ${pct(pd1)} of futures. ${P.cashBack > 0 ? `The pass mark is at least ${pct(P.cashBack)}. ${who}` : 'No pass mark is set for cash. One can be set at the bottom of the Overview.'}`,
    be: `${be ? `In the typical future the Factory's income from its companies first covers its costs in ${cal(S, be)}.` : `In ${pct(fut.pNeverProfit)} of futures the Factory's income from its companies never covers its costs within the ${yrs} years, so the typical future does not get there.`}${wasT(b && (beOf(b) || 'never'), v => (v === 'never' ? 'never' : cal(S, v)), be || 'never')} ${be ? 'Until then the gap' : 'The gap'} is paid from the money raised and from selling stakes. This is before the share of profit owed to the owners.`,
  };
  verdictInfo = {
    out: { title: 'Runs out of money', go: 'risk', page: 'Risk & sensitivity' }, cash: { title: LOW_CASH, go: 'cash', page: 'Cash & runway' },
    tvpi: { title: 'Investors’ multiple, cash and paper together', go: 'investors', page: 'Investors' }, dpi: { title: 'Cash back to investors', go: 'investors', page: 'Investors' },
    be: { title: 'Factory covers its costs', go: 'cash', page: 'Cash & runway' },
  };
  return [
    tile('out', outWarn, 'Runs out of money', pct(out), 'of futures', `Pass mark at most ${pct(P.out)}`, was(out, b && b.pWoundUp, pct, true), '', 'risk'),
    tile('cash', lcWarn, LOW_CASH, spare(lc), 'typical future', `Pass mark at least ${msek(P.cash, 0)} spare`, was(lc, b && b.minCash[1], spare, false), '', 'cash'),
    tile('tvpi', tvWarn, "Investors' multiple, with paper", `${mult(tv[0])}–${mult(tv[2])}`.replace(/×–/, '–'), '8 in 10', `Money back in ${pct(p1)}, need ${pct(P.back)}`, wasRange(tv, b && b.inv.tvpi), '', 'investors'),
    tile('dpi', dpWarn, 'Cash back to investors', mult(dpi), `after ${yrs} years`, P.cashBack > 0 ? `All back in ${pct(pd1)}, need ${pct(P.cashBack)}` : `Reaches 1× in ${pct(pd1)} of futures`, was(dpi, b && b.inv.dpi[1], mult, false), '', 'investors'),
    tile('be', false, 'Factory covers its costs', beTxt(be), 'typical future', `Never in ${pct(fut.pNeverProfit)} of futures`, was(be || 1e9, b ? (beOf(b) || 1e9) : null, v => (v >= 1e9 ? 'never' : cal(S, v)), true), '', 'cash'),
  ].join('');
}
let verdictTips = {}, verdictInfo = {};
// Every word a first-time reader had to guess at, in one place that can be opened from any page.
function glossary() {
  const S = state.S, I = S.intake, n = state.n === 2500 ? '2,500' : state.n, rec = F.windUpOf(S).recover;
  const words = [
    ['The Factory', 'Starts new companies, pays their costs while they look for customers, and keeps a share of each.'],
    ['Plan', 'The set of numbers being tested, such as the money raised, the companies started a year, the team, and the rules for stopping a company.'],
    ['Odds', `How the companies turn out. Of every 100 started, ${I.success} succeed. Of those that succeed, ${I.breakout}% break out and grow fast. Of those that fail, ${I.noTraction}% never get a customer.`],
    ['Future', `One play of the ${S.years} years with its own luck. The simulator plays ${n} of them.`],
    ['Typical future', 'The one in the middle. Half of the futures are better and half are worse.'],
    ['Example future', 'One future followed month by month, so that single companies and months can be seen. It is picked to be close to typical on the cash paid back to investors.'],
    ['Pass mark', 'A limit a plan should stay inside to be worth backing.'],
    ['You decide, You assume', 'A number marked You decide is a choice the partners make. A number marked You assume is a belief about the world that nobody controls.'],
    ['MSEK', 'Million Swedish kronor.'],
    ['×, multiple', 'Times the money put in. 2× means two kronor back for every krona put in.'],
    ['Stake', 'The share the Factory owns in a company.'],
    ['Paper value', 'What a stake would be worth at today’s prices. It is not money until the company is sold.'],
    ['Seat', 'A place in the office for one person working in a company.'],
    ['Spin-off', 'A company that has grown large enough to leave the Factory and run on its own. The Factory keeps a stake in it.'],
    ['Runs out of money', `The Factory is closed, and its stakes are sold at ${rec}% of their value.`],
  ];
  hideTip();
  dialog({ title: 'Words explained', wide: true, body: `<span class="gloss">${words.map(([w, t]) => `<b>${esc(w)}</b><span>${esc(t)}</span>`).join('')}</span>`, actions: [{ label: 'Close', value: null, kind: 'primary' }] });
}
// What "All futures" and "Example future" mean, and how far the example is from the typical future.
async function explainScope(all) {
  const { S, fut, ex } = state, n = state.n === 2500 ? '2,500' : state.n, yrs = S.years;
  hideTip();
  if (all) { await dialog({ title: 'All futures', body: esc(`This card counts all ${n} futures together. A future is one play of the ${yrs} years with its own luck: which companies win customers, which are stopped and which are sold. A share such as 18% of futures means 18 in every 100 plays. The typical future is the one in the middle.`), actions: [{ label: 'Close', value: null, kind: 'primary' }] }); return; }
  let body = `This card follows one future month by month, so that a single company, month or krona can be traced. It is one play out of the ${n}, not an average.`;
  if (fut && ex) {
    const e = ex.I.end, gone = ex.R.summary.woundUpAt;
    body += ` In it ${gone ? `the Factory runs out of money in ${cal(S, gone)}` : `investors end at ${mult(e.tvpi)}, with ${mult(e.dpi)} in cash`}, and the lowest cash before stake sales is ${spare(ex.R.summary.minCash)}. In the typical future investors end at ${mult(fut.inv.tvpi[1])}, with ${mult(fut.inv.dpi[1])} in cash, and the lowest cash before stake sales is ${spare(fut.minCash[1])}.`;
    body += store.exampleIsMiddle() ? ' It is the future closest to typical on the cash paid back to investors, among the futures that end the way most do.' : ' It was the future closest to typical when the plan was opened. The same future is kept while the plan is changed, so that a change shows its own effect and not different luck.';
  }
  const actions = [{ label: 'Close', value: null, kind: store.exampleIsMiddle() ? 'primary' : 'ghost' }];
  if (!store.exampleIsMiddle()) actions.push({ label: 'Use the typical future now', value: 'mid', kind: 'primary' });
  const v = await dialog({ title: 'Example future', body: esc(body), actions });
  if (v === 'mid') store.useMiddleExample();
}
async function explainVerdict(key) {
  const info = verdictInfo[key];
  if (!info) return;
  hideTip();
  const v = await dialog({ title: info.title, body: esc(verdictTips[key] || ''), actions: [{ label: 'Close', value: null, kind: 'ghost' }, { label: `Open ${info.page}`, value: 'go', kind: 'primary' }] });
  if (v === 'go') location.hash = '#/' + info.go;
}

// ---------- timeline
function timelineMarks() {
  const ex = state.ex;
  if (!ex) return [];
  const S = state.S, R = ex.R, sm = R.summary, out = [];
  S.capital.forEach(c => { if (+c.amount > 0) out.push({ m: +c.month, label: 'Capital in', tip: `${msek(+c.amount, 0)} raised in ${cal(S, +c.month)}` }); });
  const over = R.months.findIndex(m => m.nFounders > S.seatCap);
  if (over >= 0) out.push({ m: over + 1, label: 'Seats over', tip: `People pass the ${S.seatCap} seats in ${cal(S, over + 1)}` });
  const low = store.lowestMonth(R);
  if (low) out.push({ m: low.m, label: 'Lowest in the bank', tip: `Cash in the bank is lowest in ${cal(S, low.m)}: ${money(low.cash)}` });
  const firstSpin = R.companies.filter(c => c.spunAt).map(c => c.spunAt).sort((a, b) => a - b)[0];
  if (firstSpin) out.push({ m: firstSpin, label: 'Spin-off', tip: `First spin-off in ${cal(S, firstSpin)}` });
  const firstSale = R.companies.filter(c => c.soldAt).map(c => c.soldAt).sort((a, b) => a - b)[0];
  if (firstSale) out.push({ m: firstSale, label: 'Sale', tip: `First company sold in ${cal(S, firstSale)}` });
  if (sm.woundUpAt) out.push({ m: sm.woundUpAt, label: 'Out of money', bad: true, tip: `The Factory is closed in ${cal(S, sm.woundUpAt)}` });
  return out.sort((a, b) => a.m - b.m);
}
function timeline() {
  const S = state.S, H = S.years * 12, m = state.month, ex = state.ex;
  const W = 440, x = mm => (mm - 1) / (H - 1) * W;
  const row = ex && ex.R.months[m - 1];
  const gone = ex && ex.R.summary.woundUpAt;
  const marks = timelineMarks();
  let lastLabel = -1e9;
  const markHtml = marks.map((k, i) => {
    const px = x(k.m);
    const showLabel = px - lastLabel > 76 && px < W - 40;
    if (showLabel) lastLabel = px;
    return `<button class="mark${k.bad ? ' bad' : ''}" style="left:${px - 1}px" data-action="set-month" data-m="${k.m}" data-tip="${esc(k.tip)}" aria-label="${esc(k.label)}, ${cal(S, k.m)}"></button>${showLabel ? `<span class="mark-label" style="left:${px}px">${esc(k.label)}</span>` : ''}`;
  }).join('');
  const result = row ? row.net : 0, after = gone && m > gone;
  return h`<button class="icon-btn outline" data-action="play" aria-label="${state.playing ? 'Pause' : 'Play'}">${icon(state.playing ? 'pause' : 'play')}</button>
    <div class="month"><span class="t-small-strong">${cal(S, m)}</span><span class="t-caption muted">month ${m} of ${H}</span></div>
    <div class="track" tabindex="0" role="slider" aria-label="Month" aria-valuemin="1" aria-valuemax="${H}" aria-valuenow="${m}" aria-valuetext="${cal(S, m)}" data-track>
      <div class="rail${gone ? ' gone' : ''}" style="${gone ? `--gone:${x(gone)}px` : ''}"></div><div class="elapsed" style="width:${x(gone ? Math.min(m, gone) : m)}px"></div>${markHtml}<div class="thumb" style="left:${x(m)}px"></div></div>
    <div class="spacer"></div>
    <div class="metrics">${after ? `<span class="t-small muted">The Factory was closed in ${cal(S, gone)}</span>` : row ? [
      ['Cash', msek(row.cash), ''],
      ['Result', msek(result), result < 0 ? 'danger' : ''],
      ['Companies', String(row.nActive), ''],
      ['Seats used', `${row.nFounders} of ${S.seatCap}`, row.nFounders > S.seatCap ? 'warn' : ''],
      ['Revenue / mo', sek(row.revenue), ''],
    ].map(([l, v, c]) => `<div class="stat"><span class="lab">${l}</span><span class="val num ${c}">${v}</span></div>`).join('') : ''}</div>`;
}

// ---------- render
let shell = null;
export function render() {
  if (!shell) return;
  const page = PAGES[route];
  document.title = page.title + ' · Factory economics';
  morph(shell.side, sidebar());
  morph(shell.top, topbar());
  const baseFut = state.baseFut && state.fut && state.baseFut.n === state.fut.n ? state.baseFut : null;
  morph(shell.verdict, verdict(state.fut, baseFut, state.S, { updating: (state.futPending || (state.basePending && !baseFut)) && !!state.fut }));
  let body;
  try { body = page.render({ state, S: state.S, ex: state.ex, fut: state.fut, view, W: widths(), setView }); }
  catch (e) { console.error(e); body = `<div class="alert danger">${icon('triangle-alert')}<div class="body"><span class="t">This page could not be drawn</span><p>${esc(e.message)}</p></div></div>`; }
  const head = `<header class="page-header"><div class="text"><h1 class="t-display">${page.title}</h1><p>${page.desc}</p></div>
    ${page.month !== false ? `<button class="month-chip" data-action="focus-timeline" data-tip="The month picked on the timeline. Every figure marked 'this month' is for its end.">${icon('calendar')}${cal(state.S, state.month)}, month ${state.month}</button>` : ''}${page.headExtra ? page.headExtra({ state, view }) : ''}</header>`;
  const banner = fileError ? `<div class="alert danger" role="alert" style="align-items:center">${icon('triangle-alert')}<div class="body" style="flex-direction:row;gap:8px;flex-wrap:wrap">${fileError}</div><button class="icon-btn sm" data-action="close-file-error" aria-label="Dismiss" style="color:inherit">${icon('x')}</button></div>` : '';
  morph(shell.content, banner + head + body);
  morph(shell.timeline, timeline());
  shell.verdict.hidden = shell.timeline.hidden = !!page.bare;   // the guide shows no results of its own
}

// ---------- events
function onClick(e) {
  if (!e.target || !e.target.closest) return;
  const a = e.target.closest('[data-action]');
  if (!a || a.disabled) return;
  const act = a.dataset.action, page = PAGES[route];
  if (page.actions && page.actions[act]) { page.actions[act](a, e, { state, view, setView, render }); return; }
  switch (act) {
    case 'close-file-error': fileError = ''; render(); break;
    case 'goto': location.hash = '#/' + a.dataset.go; break;
    case 'verdict-info': explainVerdict(a.dataset.key); break;
    case 'scope-info': explainScope(a.dataset.all === '1'); break;
    case 'glossary': glossary(); break;
    case 'set-month': stopPlay(); store.setMonth(+a.dataset.m); break;
    case 'undo': doUndo(); break;
    case 'save-file': saveFile(); break;
    case 'play': state.playing ? stopPlay() : startPlay(); break;
    case 'focus-timeline': document.querySelector('[data-track]').focus(); break;
    case 'plan-menu': planMenu(a); break;
    case 'odds-menu': oddsMenu(a); break;
    case 'futures-menu': futuresMenu(a); break;
    case 'card-menu': cardMenu(a); break;
    case 'seg': setView(a.dataset.name, a.dataset.value); break;
    case 'reset-path': store.resetPath(a.dataset.path); break;
    case 'add-row': store.update(S => { const list = a.dataset.list.split('.').reduce((o, k) => o[k], S); list.push(JSON.parse(a.dataset.row)); }); break;
    case 'remove-row': store.update(S => { const list = a.dataset.list.split('.').reduce((o, k) => o[k], S); list.splice(+a.dataset.i, 1); }); break;
  }
}
function onChangeSelect(e) {
  const s = e.target.closest('select[data-action="select"]');
  if (s) {
    const page = PAGES[route];
    if (page.actions && page.actions['select:' + s.dataset.name]) page.actions['select:' + s.dataset.name](s, { state, view, setView, render });
    else setView(s.dataset.name, s.value);
  }
  const c = e.target.closest('input[type=checkbox][data-path]');
  if (c) store.set(c.dataset.path, c.checked);
  // text fields (labels, roles, names): data-text plus data-path, committed on change
  const t = e.target.closest('input[data-text][data-path], textarea[data-text][data-path]');
  if (t) store.set(t.dataset.path, t.value.trim());
}

// number fields: checked as typed, committed after a pause or on Enter/blur
const pending = new Map();
function checkValue(input) {
  const raw = input.value, v = parseInput(raw);
  if (raw.trim() === '') return { err: 'Enter a number' };
  if (!isFinite(v)) return { err: 'Enter a number, like 12 or 2.5' };
  const min = input.dataset.min, max = input.dataset.max;
  if (input.dataset.int && !Number.isInteger(v)) return { err: 'Use a whole number' };
  if (min != null && v < +min) return { err: `Use ${min} or more` };
  if (max != null && v > +max) return { err: `Use ${max} or less` };
  return { v: v * +(input.dataset.scale || 1) };
}
function commit(input) {
  clearTimeout(pending.get(input));
  pending.delete(input);
  const path = input.dataset.path, r = checkValue(input);
  if (r.err) { state.invalid[path] = { value: input.value, message: r.err }; render(); return; }
  if (input.dataset.view) { store.clearInvalid(path); setView(input.dataset.view, Math.round(r.v * 1e6) / 1e6); return; }
  store.set(path, Math.round(r.v * 1e6) / 1e6);
}
function onInput(e) {
  const input = e.target.closest('input[data-path]');
  if (!input || input.type === 'checkbox' || input.hasAttribute('data-text')) return;
  const r = checkValue(input), path = input.dataset.path;
  const wrap = input.closest('.field');
  if (r.err) { wrap && wrap.classList.add('invalid'); wrap && wrap.setAttribute('data-tip', r.err); }
  else { wrap && wrap.classList.remove('invalid'); wrap && wrap.removeAttribute('data-tip'); if (state.invalid[path]) delete state.invalid[path]; }
  clearTimeout(pending.get(input));
  pending.set(input, setTimeout(() => commit(input), 500));
}
function onKey(e) {
  if (!e.target || !e.target.closest) return;
  const input = e.target.closest('input[data-path]:not([data-text])');
  if (input && e.key === 'Enter') { commit(input); input.select(); }
  if (input && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    const v = parseInput(input.value);
    if (isFinite(v)) { e.preventDefault(); const step = e.shiftKey ? 10 : 1; input.value = String(v + (e.key === 'ArrowUp' ? step : -step)); commit(input); }
  }
  const track = e.target.closest('[data-track]');
  if (track) {
    const k = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1, PageUp: 12, PageDown: -12 }[e.key];
    if (k) { e.preventDefault(); stopPlay(); store.setMonth(state.month + k); }
    if (e.key === 'Home') store.setMonth(1);
    if (e.key === 'End') store.setMonth(state.S.years * 12);
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.target.closest('input')) { e.preventDefault(); doUndo(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveFile(); }
}

function doUndo() {
  const a = document.activeElement;
  if (a && a.matches && a.matches('input[data-path]')) { if (pending.has(a)) commit(a); a.blur(); }
  store.undo();
}

// timeline drag
let dragging = false;
function trackMonth(clientX) {
  const t = document.querySelector('[data-track]'), r = t.getBoundingClientRect(), H = state.S.years * 12;
  return Math.round(Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (H - 1)) + 1;
}
function onPointerDown(e) {
  const t = e.target.closest('[data-track]');
  if (t && !e.target.closest('.mark')) { dragging = true; stopPlay(); store.setMonth(trackMonth(e.clientX)); e.preventDefault(); }
}
let play = 0;
function startPlay() {
  if (state.month >= state.S.years * 12) store.setMonth(1);
  state.playing = true;
  play = setInterval(() => {
    const H = state.S.years * 12, gone = state.ex && state.ex.R.summary.woundUpAt;
    if (state.month >= H || (gone && state.month >= gone)) { stopPlay(); return; }
    store.setMonth(state.month + 1);
  }, 110);
  render();
}
function stopPlay() { if (!state.playing) return; state.playing = false; clearInterval(play); render(); }

// hover: tooltips and chart cursors
let hoverSvg = null;
function onMove(e) {
  if (dragging) { store.setMonth(trackMonth(e.clientX)); return; }
  const svg = e.target.closest && e.target.closest('svg[data-chart]');
  if (svg) {
    const c = charts[svg.getAttribute('data-chart')];
    const v = chartPick(svg, e.clientX);
    if (c && v != null && c.hover) {
      const html = c.hover(v);
      const line = svg.querySelector('.hover-line');
      if (line && !c.cats) { const x = c.xScale(v); line.setAttribute('x1', x); line.setAttribute('x2', x); line.setAttribute('visibility', 'visible'); }
      if (html) showTip(html, e.clientX, e.clientY, html.length > 160); else hideTip();
      svg.style.cursor = c.click || !c.cats ? 'pointer' : 'default';
      hoverSvg = svg;
      return;
    }
  }
  if (hoverSvg) { const l = hoverSvg.querySelector('.hover-line'); if (l) l.setAttribute('visibility', 'hidden'); hoverSvg = null; hideTip(); }
}
function onOver(e) {
  if (!e.target || !e.target.closest) return;
  const v = e.target.closest('[data-tip-verdict]');
  if (v) { const r = v.getBoundingClientRect(); showTip(esc(verdictTips[v.dataset.tipVerdict] || ''), r.left - 4, r.bottom - 6, true); return; }
  const el = e.target.closest('[data-tip], [data-tip-html]');
  if (el && el.getAttribute('data-tip')) tipFor(el);
}
function onOut(e) {
  if (!e.target || !e.target.closest) return;
  const el = e.target.closest('[data-tip], [data-tip-html], [data-tip-verdict]');
  if (el && !el.contains(e.relatedTarget)) hideTip();
}
function onChartClick(e) {
  const svg = e.target.closest('svg[data-chart]');
  if (!svg) return;
  const c = charts[svg.getAttribute('data-chart')], v = chartPick(svg, e.clientX);
  if (!c || v == null) return;
  if (c.click) c.click(v);
  else if (!c.cats) { stopPlay(); store.setMonth(v); }
}

// ---------- menus and files
async function confirmDiscard(name) {
  if (!state.edited) return true;
  const from = state.fileName || (state.origin === 'custom' ? 'Custom plan' : 'Investor presentation plan');
  const v = await dialog({ title: `Open ${name} without saving?`, body: `You have changes to the ${esc(from)} that are not saved. Opening ${name.endsWith('.json') ? 'the file' : 'it'} replaces them.`,
    actions: [{ label: 'Cancel', value: null, kind: 'ghost' }, { label: 'Save first', value: 'save', icon: 'save' }, { label: 'Open without saving', value: 'discard', kind: 'primary' }] });
  if (v === 'save') { saveFile(); return true; }
  return v === 'discard';
}
function planMenu(a) {
  const S = state.S, own = state.edited || !!state.fileName;
  const named = F.PLANS.map(p => ({ label: store.PLAN_NAMES[p.key], name: p.label, value: p.key, desc: store.planLine(F.planOf(p.key)), checked: own ? undefined : state.origin === p.key }));
  const items = own ? [{ label: state.edited ? 'Custom (your changes)' : state.fileName, desc: store.planLine(S, true), value: 'current', checked: true }, { label: 'Start again from', heading: true }, ...named] : named;
  items.push({ sep: true }, { label: 'Open saved file…', value: 'open', icon: 'folder-open' });
  openMenu(a, items, async it => {
    if (it.value === 'current') return;
    if (it.value === 'open') { openFile(); return; }
    if (!own && it.value === state.origin) return;
    if (await confirmDiscard(it.name)) store.resetTo(it.value);
  }, { width: 400, header: { title: 'Plan', desc: 'All the levers together. Picking a starting plan replaces every lever.' } });
}
function oddsMenu(a) {
  const I = state.S.intake, src = F.SOURCES.find(s => s.key === I.source);
  const row = s => ({ label: s.key === 'factory' ? 'The Factory\u2019s own estimate' : s.name.replace(/: (the|all) /, ', ').replace(' based in ', ' in '), value: s.key, checked: !!src && s.key === src.key, trail: `${s.success} / ${s.breakout} / ${s.noTraction}` });
  const own = F.SOURCES.filter(s => s.key === 'factory'), rest = F.SOURCES.filter(s => s.key !== 'factory');
  openMenu(a, [...own.map(row), { sep: true }, ...rest.map(row), { sep: true },
    { label: 'Custom', value: 'hand', checked: !src, trail: src ? 'set on Companies' : `${I.success} / ${I.breakout} / ${I.noTraction}` }],
  it => { if (it.value === 'hand') { location.hash = '#/companies'; return; } if (!src || it.value !== src.key) store.applySource(it.value); },
  { width: 400, header: { title: 'Success odds', desc: `How many companies succeed, how many of those break out, and how many failures never find a customer. Used in all ${nText(state.n)} futures.` },
    footer: 'Numbers are % succeed / % of those that break out / % of failures with no customer.' });
}
const nText = n => (n === 2500 ? '2,500' : '500');
function futuresMenu(a) {
  const about = (n, fallback) => { const ms = state.took[n]; const s = ms ? Math.max(1, Math.round(ms / 1000)) : fallback; return `about ${s} second${s === 1 ? '' : 's'}`; };
  openMenu(a, [{ label: '500, quick', value: 500, checked: state.n === 500, trail: about(500, 2) }, { label: '2,500, precise', value: 2500, checked: state.n === 2500, trail: about(2500, 9) }],
    it => store.setN(it.value),
    { width: 320, header: { title: 'Futures per run', desc: 'Each future plays the plan out once with a new draw of companies. More futures give steadier numbers but take longer.' },
      footer: 'Use 2,500 to check a plan that is close to a pass mark.' });
}
function saveFile() {
  const name = (state.fileName || (state.edited ? 'factory-plan' : state.origin + '-plan')) + '.json';
  download(name, store.exportPlan(), 'application/json');
  store.markSaved(state.fileName || name.replace(/\.json$/, ''));
  toast('Saved ' + name);
}
function openFile() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    let text = '';
    try { text = await f.text(); } catch (e) { /* unreadable, handled below */ }
    if (!(await confirmDiscard(f.name))) return;
    try { store.importPlan(text, f.name); fileError = ''; toast('Opened ' + f.name); }
    catch (err) { fileError = `<span class="t-small-strong">${esc(f.name)} could not be opened</span><span class="t-small">${/JSON/.test(err.message) || /not a Factory/.test(err.message) ? 'It is not a Factory plan file. Open a .json file saved from this tool.' : esc(err.message)} Your plan is unchanged.</span>`; render(); }
  };
  inp.click();
}
let fileError = '';
function cardMenu(a) {
  const card = a.closest('.card');
  const csv = card && card.dataset.csv;
  const title = card ? card.querySelector('h3').textContent : 'card';
  openMenu(a, [{ label: 'Download the numbers (CSV file)', value: 'csv', icon: 'download', disabled: !csv || !csvBuilders[csv] }, { label: 'Copy as image', value: 'img', icon: 'copy' }], async it => {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (it.value === 'csv') { download(slug + '.csv', toCsv(csvBuilders[csv]()), 'text/csv'); return; }
    try {
      const blob = await cardImage(card);
      if (navigator.clipboard && window.ClipboardItem) { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Copied as image'); }
      else { download(slug + '.png', blob); toast('Saved as image'); }
    } catch (err) { toast('Could not copy the image'); console.error(err); }
  }, { alignRight: true });
}

// ---------- start
function start() {
  document.body.innerHTML = `<div class="app"><aside class="sidebar" aria-label="Pages"></aside><div class="main"><header class="topbar"></header><div class="verdict" aria-label="The five headline numbers"></div>
    <main class="content" id="content"></main><footer class="timeline" aria-label="Timeline"></footer></div></div>`;
  shell = { side: document.querySelector('.sidebar'), top: document.querySelector('.topbar'), verdict: document.querySelector('.verdict'), content: document.querySelector('#content'), timeline: document.querySelector('.timeline') };
  readRoute();
  store.subscribe(render);
  store.init();
  document.addEventListener('click', onClick);
  document.addEventListener('click', onChartClick);
  document.addEventListener('change', onChangeSelect);
  document.addEventListener('input', onInput);
  document.addEventListener('focusout', e => { const i = e.target.closest && e.target.closest('input[data-path]:not([data-text])'); if (i && pending.has(i)) commit(i); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointerup', () => { dragging = false; });
  document.addEventListener('pointermove', onMove);
  document.addEventListener('mouseover', onOver);
  document.addEventListener('mouseout', onOut);
  window.addEventListener('hashchange', () => { readRoute(); closeMenu(); hideTip(); render(); landOnInput(); });
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 100); });
  render();
  landOnInput();
}
start();
