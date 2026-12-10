// Investors: what investors put in, and what they get back, in cash and on paper.
import { state, F } from '../store.js';
import { timeChart, barChart, charts, COLORS as C } from '../charts.js';
import { msek, msekN, cal, calYear, mult, pct, esc, niceTicks } from '../format.js';
import { card, cardHead, field, tag, segmented, legend, registerCsv, injectCss, scopeTag } from '../ui.js';
import { TIPS } from '../tips.js';
import { invHoldChart, invHoldLegend, changedLine, isChanged, updating, loading, baseName } from './common.js';

const BROWN = '#a0410d';
const LOCAL_TIPS = {
  years: 'Investors’ cash received and their share of what the Factory holds, at the end of each plan year, in the example future. Stakes are valued at yearly revenue times the multiple for each profile. The dashed line is the money they put in.',
  multiple: 'The multiple at the end of each plan year across all futures. The dot is the middle future and the bar runs from the lowest tenth to the highest tenth. Blue counts cash and paper, green cash only.',
  chances: 'The share of futures in which investors reach each multiple after the last year of the plan.',
  mustBeTrue: 'Works back from the money still owed to investors in the example future. Their share of the Factory’s cash is taken off, the rest has to come from the stakes, at the Factory’s average share of its companies and the average multiple of their revenue.',
  paidOwed: 'Paid is investors’ share of every payout so far. Owed is their share of profit share and sale money the Factory has earned for its owners but not paid yet, because it keeps its reserve first. Example future.',
  table: 'Investors at the end of each plan year in the example future. Paper value is their share of the stakes and of the cash in the bank.',
};
const badge = scopeTag;

injectCss('investors', `
.inv-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.inv-tile { border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; }
.inv-tile .lab { font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.inv-tile .v { display: flex; align-items: baseline; gap: 6px; }
.inv-tile .v b { font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -0.2px; font-variant-numeric: tabular-nums; }
.inv-tile .v span { font-size: 12px; color: var(--muted-foreground); }
.inv-tile .sub { font-size: 12px; line-height: 16px; color: var(--subtle-foreground); }
.inv-row-wide { display: grid; grid-template-columns: 2fr 1fr; gap: 16px; }
.inv-row-must { display: grid; grid-template-columns: 1fr 2fr; gap: 16px; }
.inv-note { font-size: 12px; line-height: 18px; color: var(--muted-foreground); }
.inv-chances { display: flex; flex-direction: column; }
.inv-chances h4 { font-size: 13px; line-height: 18px; font-weight: 500; margin: 6px 0 4px; }
.inv-chances .r { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13px; line-height: 18px; }
.inv-chances .r:last-child { border-bottom: 0; }
.inv-chances .r b { font-weight: 500; font-variant-numeric: tabular-nums; }
.inv-must .big { display: flex; align-items: baseline; gap: 8px; }
.inv-must .big b { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -0.4px; }
.inv-must .calc { background: var(--muted); border-radius: var(--radius-lg); padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; font-size: 12px; line-height: 16px; }
.inv-must .calc div { display: flex; justify-content: space-between; color: var(--muted-foreground); }
.inv-must .calc div b { font-weight: 500; color: var(--foreground); font-variant-numeric: tabular-nums; }
.inv-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 18px; }
.inv-list li::before { content: '–'; color: var(--subtle-foreground); margin-right: 8px; }
.inv-table td.strong { font-weight: 600; }
.inv-table th, .inv-table td { padding-left: 8px; padding-right: 8px; }
.inv-table th { background: none; }
.inv-check { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; line-height: 18px; cursor: pointer; }
.inv-check input { width: 16px; height: 16px; accent-color: var(--primary); margin: 0; }
`);

// share as words where it reads better: "a third", "half"
function shareWord(p) {
  if (Math.abs(p - 1 / 3) < 0.004) return 'a third';
  if (Math.abs(p - 0.25) < 0.004) return 'a quarter';
  if (Math.abs(p - 0.5) < 0.004) return 'half';
  return pct(p);
}
const theirShare = p => shareWord(p).replace(/^a /, '');
const mRange = (r, d = 0) => `${msekN(r[0], d)} and ${msek(r[2], d)}`;
const wide = W => Math.floor((W.content - 16) * 2 / 3 - 42);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function tile(label, value, unit, sub) {
  return `<div class="inv-tile"><span class="lab">${label}</span><span class="v"><b>${value}</b>${unit ? `<span>${unit}</span>` : ''}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
}

// ---------- figures for the example future, by plan year
function yearRows() {
  const { ex } = state, S = ex.S, I = ex.I, R = ex.R, gone = R.summary.woundUpAt, Y = Math.floor(R.H / 12), out = [];
  for (let y = 1; y <= Y; y++) {
    const m = y * 12, r = I.months[m - 1], prev = y > 1 ? I.months[m - 13] : null, rm = R.months[m - 1];
    let moneyIn = 0;
    for (let k = m - 11; k <= m; k++) moneyIn += I.months[k - 1].in;
    const out_ = gone && m >= gone;
    const stakes = out_ ? 0 : Math.max(0, r.own * rm.stake), cashPaper = out_ ? 0 : Math.max(0, r.paper - stakes);
    out.push({ y, m, label: cal(S, m), year: calYear(S, m), moneyIn, cashYear: r.cashBack - (prev ? prev.cashBack : 0), cashBack: r.cashBack, paper: r.paper, stakes, cashPaper,
      owed: out_ ? 0 : rm.owed * r.own, paidIn: r.paidIn, dpi: r.dpi, tvpi: r.tvpi });
  }
  return out;
}

// ---------- header: typical figures across all futures
function header() {
  const { S, fut } = state, Y = S.years, H = Y * 12;
  const head = (desc) => cardHead(`After ${Y} years, in ${cal(S, H)}`, desc, { tip: TIPS.invHeader, menu: !!fut, extra: badge(true) });
  if (!fut) return card(head('') + loading());
  const inv = fut.inv, capital = F.capitalOf(S), own = F.ownOf(S), pre = F.investorsOf(S).preMoney, RZ = F.raiseOf(S);
  const caps = S.capital.filter(c => +c.month >= 1 && +c.month <= H && +c.amount > 0);
  const capTxt = caps.length > 1 ? caps.map(c => `${Math.round(c.amount / 1e6)} in ${cal(S, +c.month)}`).join(caps.length > 2 ? ', ' : ' and ').replace(/, ([^,]*)$/, ' and $1') : caps.length ? `In ${cal(S, +caps[0].month)}` : 'Nothing planned';
  const raisedMid = fut.raised ? fut.raised[1] : 0, ownEnd = fut.own ? fut.own[1] : own;
  const desc = `Investors put in ${msek(capital, 0)}. The typical future pays back ${msek(inv.back[1], 0)} in cash and leaves them ${shareWord(ownEnd)} of the Factory, worth ${msek(inv.paper[1], 0)} on paper but not sold.`;
  const tiles = [
    tile('Money in', msek(capital, 0), '', capTxt + (RZ.on ? `. Later raises add ${msek(raisedMid, 0)} more in the typical future` : '')),
    tile('Cash back', msek(inv.back[1], 0), 'typical', `${mult(inv.dpi[1])} the money in. 8 in 10 between ${mRange(inv.back)}`),
    tile('Still on paper', msek(inv.paper[1], 0), 'typical', `Not sold. 8 in 10 between ${mRange(inv.paper)}`),
    tile('Cash and paper together', mult(inv.tvpi[1]), 'typical', `8 in 10 between ${mult(inv.tvpi[0])} and ${mult(inv.tvpi[2])}`),
    tile('Yearly return, cash and paper', pct(inv.irr[1], 1), 'typical', `8 in 10 between ${pct(inv.irr[0])} and ${pct(inv.irr[2])}`),
    tile('Share of the Factory', pct(own), RZ.on && Math.abs(ownEnd - own) > 0.005 ? `at the start, ${pct(ownEnd)} at the end` : '', pre > 0 ? `Bought for ${msek(capital, 0)} at a ${msek(pre, 0)} price` : `A fixed share for ${msek(capital, 0)}`),
  ];
  return card(head(desc) + `<div class="inv-tiles">${tiles.join('')}</div>`, { csv: 'inv-header', updating: updating() });
}
registerCsv('inv-header', () => {
  const f = state.fut.inv;
  return [['Measure', 'Low tenth of futures', 'Middle', 'High tenth'], ['Cash back (SEK)', ...f.back], ['Still on paper (SEK)', ...f.paper], ['Cash multiple', ...f.dpi], ['Total multiple', ...f.tvpi], ['Yearly return', ...f.irr],
    ['Money in (SEK)', F.capitalOf(state.S), F.capitalOf(state.S), F.capitalOf(state.S)], ['Investors’ share at the end', ...(state.fut.own || [])]];
});

// ---------- how the futures end, and the chances of each mark
function distCard(W) {
  const { S, fut } = state, Y = S.years;
  const head = cardHead('How the futures end for investors', `Share of futures by investors’ multiple after ${Y} years, cash and paper together.`, { tip: TIPS.dist, menu: !!fut, extra: badge(true) });
  if (!fut) return card(head + loading());
  const hist = fut.inv.hist, n = fut.n;
  const fin = b => b.hi != null && isFinite(b.hi);
  const lab = b => (!fin(b) ? `${b.lo}× or more` : b.lo === 0 ? `Under ${b.hi}×` : `${b.lo}–${b.hi}×`);
  const bars = hist.map(b => ({ label: lab(b), p: b.p, color: fin(b) && b.hi <= 1 ? BROWN : C.blue }));
  const at = hist.findIndex(b => b.lo >= 1);
  const below = hist.filter(b => fin(b) && b.hi <= 1).reduce((s, b) => s + b.p, 0), two = fut.inv.pTvpi[2];
  return card(head + barChart({ id: 'inv-dist', w: wide(W), h: 220, bars, ref: at > 0 ? { at, label: 'Money back' } : null, label: 'How the futures end for investors',
    hover: i => `<div class="tt-title">${bars[i].label}</div><div>${pct(hist[i].p)} of futures, about ${Math.round(hist[i].p * n)} of ${n}</div>` }) +
    `<p class="inv-note">Left of the line, investors get back less than they put in, in ${pct(below)} of futures. ${pct(two)} at least double their money, and ${pct(Math.max(0, 1 - below - two))} land in between.</p>`,
  { csv: 'inv-dist', updating: updating() });
}
registerCsv('inv-dist', () => {
  const f = state.fut;
  return [['Band', 'Share of futures, cash + paper', 'Share of futures, cash only'], ...f.inv.hist.map((b, i) => [`${b.lo}-${b.hi == null ? '' : b.hi}`, b.p, f.inv.histDpi[i].p])];
});

function chancesCard() {
  const { S, fut } = state;
  const head = cardHead(`Chances after ${S.years} years`, 'Share of futures that reach each mark.', { tip: LOCAL_TIPS.chances, menu: !!fut, extra: badge(true) });
  if (!fut) return card(head + loading());
  const t = fut.inv.pTvpi, d = fut.inv.pDpi, own = F.ownOf(S), RZ = F.raiseOf(S);
  const r = (l, p) => `<div class="r"><span>${l}</span><b>${pct(p)}</b></div>`;
  const wound = fut.pWoundUp;
  const note = (wound > 0.005 ? `In the ${pct(wound)} of futures where the Factory runs out of money, it is wound up. Investors get their share of what is left, and the paper is worth nothing after that. ` : '') +
    (RZ.on ? `This plan raises new money when cash runs low, so their ${pct(own)} shrinks, to ${pct(fut.own[1])} in the typical future.` : `This plan raises no new money, so their share stays ${pct(own)}.`);
  return card(head + `<div class="inv-chances"><h4>Cash and paper together</h4>${r('Money back, 1× or more', t[1])}${r('2× or more', t[2])}${r('3× or more', t[3])}${r('5× or more', t[5])}
    <h4 style="margin-top:14px">Cash only</h4>${r('Any cash back', d.any)}${r('Half back, 0.5× or more', d.half)}${r('Money back, 1× or more', d[1])}</div>
    <p class="inv-note" style="margin-top:auto">${note}</p>`, { csv: 'inv-chances', updating: updating() });
}
registerCsv('inv-chances', () => {
  const t = state.fut.inv.pTvpi, d = state.fut.inv.pDpi;
  return [['Mark', 'Share of futures'], ['Cash and paper, 1x', t[1]], ['Cash and paper, 2x', t[2]], ['Cash and paper, 3x', t[3]], ['Cash and paper, 5x', t[5]], ['Any cash back', d.any], ['Cash, 0.5x', d.half], ['Cash, 1x', d[1]]];
});

// ---------- what investors have, year by year (example future)
function yearsCard(W) {
  const { ex, view } = state, S = ex.S, I = ex.I, mode = view.invHold || 'year';
  const own = I.own;
  // new raises shrink the first investors' share, so "a third" is only right when it stays a third
  const shareTxt = I.end && Math.abs(I.end.own - own) > 0.004 ? `share (${pct(own)} at the start, ${pct(I.end.own)} at the end)` : theirShare(own);
  const head = cardHead('What investors have, year by year', `Their cash back and their ${shareTxt} of the Factory on paper, in the example future, against the money they put in.`, { tip: mode === 'year' ? LOCAL_TIPS.years : TIPS.invHold, extra: badge(false) });
  const seg = `<div>${segmented('invHold', [['year', 'By year'], ['month', 'By month']], mode)}</div>`;
  let body;
  if (mode === 'month') body = invHoldChart({ id: 'inv-hold', w: W.full, h: 260 }) + invHoldLegend();
  else {
    const rows = yearRows(), last = rows[rows.length - 1];
    const cash = rows.map(r => r.cashBack), stakes = rows.map(r => r.stakes), cp = rows.map(r => r.cashPaper);
    const base2 = rows.map(r => r.cashBack + r.stakes);
    const paid = rows.map(r => r.paidIn);
    const labels = [];
    if (last) labels.push({ x: rows.length - 1, y: last.cashBack + last.stakes + last.cashPaper, dy: -8, text: `${msek(last.cashBack + last.paper, 0)}, ${mult(last.tvpi)}`, anchor: 'end' });
    const lastRaise = rows.findIndex(r => r.paidIn >= last.paidIn - 1);
    if (lastRaise >= 0) labels.push(lastRaise >= 2 ? { x: lastRaise - 0.55, y: last.paidIn, dy: -6, text: `${msek(last.paidIn, 0)} put in`, anchor: 'end' } : { x: lastRaise + 0.4, y: last.paidIn, dy: -6, text: `${msek(last.paidIn, 0)} put in`, anchor: 'start' });
    body = timeChart({ id: 'inv-years', w: W.full, h: 280, cats: rows.map(r => String(r.year)), yUnit: 'MSEK', label: 'What investors have, year by year',
      layers: [{ type: 'bars', values: cash, color: C.teal, barW: 44 }, { type: 'bars', values: stakes, base: cash, color: C.blue, barW: 44 }, { type: 'bars', values: cp, base: base2, color: C.blueSoft, barW: 44 },
        { type: 'step', values: paid, color: C.ink, dash: '4 3', width: 1.2 }],
      labels,
      hover: i => { const r = rows[i]; return `<div class="tt-title">Year to ${r.label}</div><div>Cash back so far ${msek(r.cashBack)}</div><div>Stakes on paper ${msek(r.stakes)}</div><div>Factory cash on paper ${msek(r.cashPaper)}</div><div class="tt-muted">Money put in ${msek(r.paidIn)}, multiple ${mult(r.tvpi)}</div>`; } }) +
      legend([{ label: 'Cash back', color: C.teal }, { label: 'Stakes on paper', color: C.blue }, { label: 'Factory cash on paper', color: C.blueSoft }, { label: 'Money put in', color: C.ink, kind: 'dash' }]);
  }
  const end = I.end, gone = I.woundUpAt;
  const passTxt = gone ? `In this future the Factory runs out of money in ${cal(S, gone)} and is wound up. Investors end with ${msek(end.cashBack)} in cash, ${mult(end.dpi)}.`
    : I.tvpiOne ? `In this future investors pass their money on paper in ${cal(S, I.tvpiOne)}, ${I.dpiOne ? `and in cash in ${cal(S, I.dpiOne)}. By ${cal(S, ex.R.H)} ${msek(end.cashBack)} has come back as cash, ${mult(end.dpi)}.` : `but by ${cal(S, ex.R.H)} only ${msek(end.cashBack)} has come back as cash, ${mult(end.dpi)}.`}`
      : `In this future investors do not get their money back, even on paper. By ${cal(S, ex.R.H)} ${msek(end.cashBack)} has come back as cash, ${mult(end.dpi)}.`;
  const mx = ['strong', 'average', 'weak'].map(k => +F.multipleOf(state.S, k).toFixed(1) + '×');
  const X = F.exitOf(state.S);
  const note2 = `Paper value is investors’ ${shareTxt} of the Factory’s stakes and cash. Stakes are valued at ${mx[0]}, ${mx[1]} or ${mx[2]} yearly revenue by profile, set in Company value on the Overview. They become cash only when a company is sold, a ${X.rate}% chance each year.`;
  return card(head + seg + body + `<p class="inv-note">${passTxt}</p><p class="inv-note">${note2}</p>`, { csv: mode === 'month' ? 'invhold' : 'inv-years' });
}
registerCsv('inv-years', () => [['Year to', 'Money put in so far (SEK)', 'Cash back so far', 'Stakes on paper', 'Factory cash on paper', 'Total multiple'],
  ...yearRows().map(r => [r.label, r.paidIn, r.cashBack, r.stakes, r.cashPaper, r.tvpi])]);

// ---------- the multiple, year by year: dot and 8-in-10 bar per year, two series
function rangeDots({ id, w, h, cats, series, ref, hover }) {
  const L = 36, R = 8, T = 12, B = 22, pw = w - L - R, ph = h - T - B, n = cats.length;
  const top = Math.max(1.2, ...series.flatMap(s => s.hi));
  // square-root scale, so the early years stay readable next to the wide later ranges
  const cand = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500], hi = cand.find(c => c >= top) || top, ticks = cand.filter(c => c <= hi && (c !== 1 || hi <= 2));
  const y = v => T + ph - Math.sqrt(Math.max(0, v) / hi) * ph, x = i => L + (i + 0.5) * pw / n, f = v => Math.round(v * 10) / 10;
  let s = `<svg width="${w}" height="${h}" data-chart="${id}" role="img" aria-label="The multiple, year by year">`;
  for (const t of ticks) s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${f(y(t))}" y2="${f(y(t))}"/><text x="${L - 8}" y="${f(y(t)) + 4}" text-anchor="end">${t}×</text>`;
  const every = Math.max(1, Math.ceil(n * 44 / pw));
  cats.forEach((c, i) => { if (i % every === 0) s += `<text x="${f(x(i))}" y="${h - 4}" text-anchor="middle">${esc(c)}</text>`; });
  if (ref != null) s += `<line x1="${L}" x2="${w - R}" y1="${f(y(ref))}" y2="${f(y(ref))}" stroke="${C.mid}" stroke-dasharray="3 3"/><text class="mid" x="${L + 6}" y="${f(y(ref)) - 5}">Money back</text>`;
  const gap = Math.min(10, pw / n / 5);
  series.forEach((sr, k) => {
    const off = (k - (series.length - 1) / 2) * gap;
    cats.forEach((c, i) => {
      const cx = f(x(i) + off);
      s += `<rect x="${f(cx - 2)}" y="${f(y(sr.hi[i]))}" width="4" height="${f(Math.max(1, y(sr.lo[i]) - y(sr.hi[i])))}" rx="2" fill="${sr.soft}"/>`;
      s += `<circle cx="${cx}" cy="${f(y(sr.mid[i]))}" r="3.5" fill="${sr.color}"/>`;
    });
  });
  s += `<rect class="hit" x="${L}" y="${T}" width="${pw}" height="${ph}"/></svg>`;
  charts[id] = { L, pw, n, cats: true, hover };
  return `<div class="chart">${s}</div>`;
}
function multipleCard(W) {
  const { S, fut } = state;
  const head = cardHead('The multiple, year by year', 'Typical future as a dot, and the range 8 in 10 futures fall in. The scale is stretched near the bottom.', { tip: LOCAL_TIPS.multiple, menu: !!fut, extra: badge(true) });
  if (!fut) return card(head + loading());
  const by = fut.inv.byYear, cats = by.map(b => String(calYear(S, b.y * 12)));
  const chart = rangeDots({ id: 'inv-multiple', w: W.full, h: 240, cats, ref: 1,
    series: [{ lo: by.map(b => b.tvpi[0]), mid: by.map(b => b.tvpi[1]), hi: by.map(b => b.tvpi[2]), color: C.blue, soft: '#b9d7f7' },
      { lo: by.map(b => b.dpi[0]), mid: by.map(b => b.dpi[1]), hi: by.map(b => b.dpi[2]), color: C.teal, soft: '#a6e2d5' }],
    hover: i => { const b = by[i]; return `<div class="tt-title">Year to ${cal(S, b.y * 12)}</div><div>Cash and paper ${mult(b.tvpi[1])}, 8 in 10 between ${mult(b.tvpi[0])} and ${mult(b.tvpi[2])}</div><div>Cash only ${mult(b.dpi[1])}, 8 in 10 between ${mult(b.dpi[0])} and ${mult(b.dpi[2])}</div>`; } });
  const pass = by.find(b => b.tvpi[1] >= 1), passCash = by.find(b => b.dpi[1] >= 1), last = by[by.length - 1];
  const note = (pass ? `The typical future passes money back on paper in ${calYear(S, pass.y * 12)}. ` : 'The typical future never gets the money back, even on paper. ') +
    (passCash ? `In cash it gets there in ${calYear(S, passCash.y * 12)}.` : `Cash comes back slowly, and the typical future has ${mult(last.dpi[1])} back in cash after ${S.years} years.`);
  return card(head + chart + legend([{ label: 'Cash and paper', color: C.blue }, { label: 'Cash only', color: C.teal }]) + `<p class="inv-note">${note}</p>`, { csv: 'inv-multiple', updating: updating() });
}
registerCsv('inv-multiple', () => [['Plan year', 'Year to', 'Total multiple, low tenth', 'Middle', 'High tenth', 'Cash multiple, low tenth', 'Middle', 'High tenth'],
  ...state.fut.inv.byYear.map(b => [b.y, cal(state.S, b.y * 12), ...b.tvpi, ...b.dpi])]);

// ---------- what must be true for money back on paper
function mustFigures() {
  const { ex } = state, S = ex.S, R = ex.R, H = R.H, I = ex.I, end = I.end, gone = I.woundUpAt;
  const held = ex.V.at(H).filter(c => c.started && !c.sold && !c.failed && !c.stopped && c.value > 0);
  const arr = held.reduce((a, c) => a + c.arr, 0), value = held.reduce((a, c) => a + c.value, 0), stake = held.reduce((a, c) => a + c.stake, 0);
  const cash = Math.max(0, R.months[H - 1].cash);
  const still = end.paidIn - end.cashBack, cashPart = end.own * cash, left = still - cashPart;
  const share = value > 0 ? stake / value : F.spinOf(S).own / 100, multiple = arr > 0 ? value / arr : F.multipleOf(S, 'average');
  const stakesNeeded = left / end.own, valueNeeded = stakesNeeded / share, revNeeded = valueNeeded / multiple;
  return { gone, still, cashPart, left, stakesNeeded, valueNeeded, revNeeded, share, multiple, arr, own: end.own };
}
function mustCard() {
  const { ex, fut } = state, S = ex.S;
  const head = cardHead('What must be true', 'For investors to get their money back on paper at the end, in the example future.', { tip: LOCAL_TIPS.mustBeTrue, extra: badge(false) });
  const g = mustFigures();
  const cashLine = fut ? `<p class="t-small">On cash alone, investors get all their money back in ${pct(fut.inv.pDpi[1])} of futures.</p>` : '';
  if (g.gone) return card(head + `<p class="t-small">In this future the Factory is closed in ${cal(S, g.gone)}, so nothing is left on paper at the end. Investors end with what was paid out.</p>` + cashLine, { csv: 'inv-must' });
  if (g.still <= 0) return card(head + `<div class="inv-must"><div class="big"><b>${mult(ex.I.end.dpi)}</b><span class="t-small muted">in cash</span></div></div><p class="t-small">In this future cash alone already pays investors back, so the stakes do not need to be worth anything.</p>` + cashLine, { csv: 'inv-must' });
  const covered = g.left <= 0, times = covered ? 0 : g.arr / g.revNeeded;
  const reach = covered ? `In this future their share of the Factory’s cash at the end already covers the ${msek(g.still)} still to get back, so the stakes need not be worth anything. The companies the Factory holds reach ${msek(g.arr, 0)} in yearly revenue.`
    : g.arr > 0 ? `in the companies the Factory holds. In this future they reach ${msek(g.arr, 0)}, ${times >= 1.5 ? `about ${Math.round(times)} times that` : times >= 0.95 ? 'about that' : `${pct(times)} of it`}.` : 'in the companies the Factory holds. In this future it holds no companies with revenue at the end.';
  const rows = [['Still to get back', g.still], [`Less their ${theirShare(g.own)} of the Factory’s cash`, g.cashPart], ['Left for the stakes to cover', Math.max(0, g.left)]];
  if (!covered) rows.push([`Factory stakes needed, investors own ${pct(g.own)}`, g.stakesNeeded], [`Company value needed, the Factory owns ${pct(g.share)}`, g.valueNeeded], [`Yearly revenue needed, at ${g.multiple.toFixed(1)}× on average`, g.revNeeded]);
  return card(head + `<div class="inv-must stack" style="gap:10px"><div class="big"><b>${covered ? 'Covered' : msek(g.revNeeded, 0)}</b><span class="t-small muted">${covered ? 'by cash' : 'yearly revenue'}</span></div>
    <p class="t-small">${reach}</p>
    <div class="calc">${rows.map(([l, v]) => `<div><span>${l}</span><b>${msek(v)}</b></div>`).join('')}</div></div>` + cashLine, { csv: 'inv-must' });
}
registerCsv('inv-must', () => {
  const g = mustFigures();
  return [['Step', 'SEK'], ['Still to get back', g.still], ['Their share of the Factory cash', g.cashPart], ['Left for the stakes', g.left], ['Factory stakes needed', g.stakesNeeded], ['Company value needed', g.valueNeeded], ['Yearly revenue needed', g.revNeeded], ['Yearly revenue held at the end', g.arr]];
});

// ---------- paid and owed (example future, by month)
function paidCard(W) {
  const { ex } = state, S = ex.S, I = ex.I, R = ex.R, H = R.H, gone = R.summary.woundUpAt;
  const paid = I.months.map(r => r.cashBack), owed = I.months.map((r, i) => (gone && i + 1 >= gone ? 0 : R.months[i].owed * r.own));
  const chart = timeChart({ id: 'inv-paid', w: wide(W), right: 72, h: 230, n: H, S, yUnit: 'MSEK', cursor: state.month, label: 'Paid and owed to investors',
    layers: [{ type: 'line', values: owed, color: BROWN, width: 1.5 }, { type: 'line', values: paid, color: C.teal, width: 1.5 }],
    labels: (() => {
      const p = paid[H - 1], o = owed[H - 1], top = Math.max(1, ...paid, ...owed), near = Math.abs(p - o) < top * 0.08;
      const dyLow = v => (near && v / top > 0.08 ? 12 : -4);
      const lp = { x: H, y: p, dy: p >= o ? -4 : dyLow(p), text: `${msekN(p)} paid`, anchor: 'start', cls: 'mid' };
      const lo = { x: H, y: o, dy: o > p ? -4 : dyLow(o), text: `${msekN(o)} owed`, anchor: 'start', cls: 'mid' };
      return gone ? [lp] : [lp, lo];
    })(),
    hover: m => `<div class="tt-title">${cal(S, m)}</div><div>Paid so far ${msek(paid[m - 1])}</div><div>Owed, not paid yet ${msek(owed[m - 1])}</div><div class="tt-muted">Click to move the timeline here</div>` });
  const P = F.investorsOf(S), owedAll = gone ? 0 : R.months[H - 1].owed, cashEnd = R.months[H - 1].cash;
  const note = `The Factory pays once a year and keeps ${P.reserve} months of costs in the bank first, so what investors have earned piles up. ` +
    (gone ? `The Factory is closed in ${cal(S, gone)}, and what was owed is settled from what is left.` :
      `The ${msekN(owed[H - 1])} owed is already inside the paper value, not on top of it. At the end the Factory owes its owners ${msek(owedAll)} and has ${msek(cashEnd, 0)} in the bank${owedAll > cashEnd ? ', so it could not pay it all today' : ''}.`);
  return card(cardHead('Paid and owed to investors', 'Investors’ share of the money the Factory has paid out, and of what it owes but has not paid yet.', { tip: LOCAL_TIPS.paidOwed, extra: badge(false) }) +
    chart + legend([{ label: 'Paid so far', color: C.teal, kind: 'ln' }, { label: 'Owed, not paid yet', color: BROWN, kind: 'ln' }]) + `<p class="inv-note">${note}</p>`, { csv: 'inv-paid' });
}
registerCsv('inv-paid', () => {
  const { ex } = state, S = ex.S, R = ex.R, gone = R.summary.woundUpAt;
  return [['Month', 'Date', 'Paid to investors in the month (SEK)', 'Paid so far', 'Owed, not paid yet'], ...ex.I.months.map((r, i) => [r.m, cal(S, r.m), r.toInv, r.cashBack, gone && i + 1 >= gone ? 0 : R.months[i].owed * r.own])];
});

function notCounted() {
  const items = ['Tax, which lowers it', 'Costs of selling a company, which lower it', 'A discount for stakes that are hard to sell, which lowers the paper value', 'Inflation, which makes later kronor worth less',
    'Investors selling their share of the Factory, which would turn paper into cash', 'Investors putting more money into the spin-offs when those raise'];
  return card(cardHead('Not counted', 'Left out of the model, and which way each would move what investors get.', { menu: false }) + `<ul class="inv-list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`);
}

function tableCard() {
  const rows = yearRows(), n1 = v => msekN(v), last = rows[rows.length - 1];
  const share = last ? theirShare(last.paper > 0 ? state.ex.I.end.own : state.ex.I.own) : '';
  const head = cardHead('Year by year', 'Investors in the example future, MSEK.', { tip: LOCAL_TIPS.table, extra: badge(false) });
  const body = `<div class="scroll-x"><table class="table inv-table"><thead><tr><th>Year to</th><th class="r">Money in</th><th class="r">Cash back in the year</th><th class="r">Cash back so far</th><th class="r">Paper value</th><th class="r">Owed, not paid</th><th class="r">Cash multiple</th><th class="r">Total multiple</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${r.label}</td><td class="r">${n1(r.moneyIn)}</td><td class="r">${n1(r.cashYear)}</td><td class="r">${n1(r.cashBack)}</td><td class="r">${n1(r.paper)}</td><td class="r">${n1(r.owed)}</td><td class="r">${mult(r.dpi)}</td><td class="r strong">${mult(r.tvpi)}</td></tr>`).join('')}</tbody></table></div>
    <p class="t-caption subtle">Paper value is investors’ ${share} of the stakes and the cash in the bank.</p>`;
  return card(head + body, { csv: 'inv-years-table' });
}
registerCsv('inv-years-table', () => [['Year to', 'Money in (SEK)', 'Cash back in the year', 'Cash back so far', 'Paper value', 'Owed, not paid', 'Cash multiple', 'Total multiple'],
  ...yearRows().map(r => [r.label, r.moneyIn, r.cashYear, r.cashBack, r.paper, r.owed, r.dpi, r.tvpi])]);

// ---------- inputs on this page
function section(name, kind, desc, controls, changed) {
  return `<div class="lever"><div class="about"><div class="name">${changed ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>${name}</span>${tag(kind)}</div><p>${desc}</p></div><div class="controls">${controls}</div></div>`;
}
function inputs() {
  const { S, baseS } = state, I = F.investorsOf(S), SP = F.spinOf(S), X = F.exitOf(S), RZ = F.raiseOf(S), WU = F.windUpOf(S);
  const capital = F.capitalOf(S), own = F.ownOf(S), bI = F.investorsOf(baseS), bSP = F.spinOf(baseS), bX = F.exitOf(baseS), bRZ = F.raiseOf(baseS);
  const raise = section('The raise', 'lever', 'The price investors pay. Their share follows from it and the money planned.',
    `<div class="sentence"><span>The Factory is valued at</span>${field('investors.preMoney', { value: I.preMoney, scale: 1e6, min: 0, max: 100000, w: 'w88', unit: 'MSEK', label: 'Valuation before the money, MSEK' })}<span>before the money</span></div>
    <p class="note">${I.preMoney > 0 ? `So ${msek(capital, 0)} buys investors ${pct(own, 1)} of the Factory.` : `At 0 investors own a fixed ${pct(own, 1)} whatever is raised.`} The money raised is set on the Overview.</p>
    ${changedLine(['investors.preMoney'], `The ${baseName()} values the Factory at ${msek(bI.preMoney, 0)}.`)}`, isChanged(['investors.preMoney']));
  const payouts = section('Paying out', 'lever', 'What the owners get, and when money actually reaches them.',
    `<div class="sentence"><span>Owners get</span>${field('investors.distPct', { value: I.distPct, min: 0, max: 100, w: 'w88', unit: 'kronor', label: 'Kronor of every 100 of company profit' })}<span>of every 100 kronor of company profit</span></div>
    <div class="sentence"><span>and</span>${field('exit.payout', { value: X.payout, min: 0, max: 100, w: 'w72', unit: '%', label: 'Share of sale money paid out, %' })}<span>of the money from selling a stake</span></div>
    <div class="sentence"><span>Paid once a year, after keeping</span>${field('investors.reserve', { value: I.reserve, min: 0, max: 60, w: 'w88', unit: 'months', label: 'Months of costs kept in the bank' })}<span>of costs in the bank</span></div>
    <p class="note">What cannot be paid yet is owed and paid later. Owners get at most the Factory’s ${S.factoryShare}% share of profit.</p>
    ${changedLine(['investors.distPct', 'investors.reserve', 'exit.payout'], `The ${baseName()} pays ${bI.distPct} of every 100 kronor and ${bX.payout}% of sale money, after ${bI.reserve} months of costs.`, { action: 'inv-reset', extra: 'data-paths="investors.distPct,investors.reserve,exit.payout"' })}`,
    isChanged(['investors.distPct', 'investors.reserve', 'exit.payout']));
  const spin = section('Spin-off', 'lever', 'When a company leaves the Factory, and how much of it the Factory keeps.',
    `<div class="sentence"><span>A company spins off when its revenue reaches</span>${field('spin.mrr', { value: SP.mrr, min: 0, max: 100e6, int: true, w: 'w120', unit: 'SEK', label: 'Spin-off revenue, SEK a month' })}<span>a month</span></div>
    <div class="sentence"><span>The Factory keeps</span>${field('spin.own', { value: SP.own, min: 0, max: 100, w: 'w72', unit: '%', label: 'Factory share at spin-off, %' })}<span>of it, the founders the rest</span></div>
    ${changedLine(['spin.mrr', 'spin.own'], `The ${baseName()} spins off at ${msek(bSP.mrr, 2)} a month and keeps ${bSP.own}%.`, { action: 'inv-reset', extra: 'data-paths="spin.mrr,spin.own"' })}`, isChanged(['spin.mrr', 'spin.own']));
  const after = section('After a spin-off', 'belief', 'What happens to a company once it has left the Factory.',
    `<div class="sentence"><span>The first time it raises money the Factory’s share shrinks by</span>${field('spin.dilution', { value: SP.dilution, min: 0, max: 95, w: 'w72', unit: '%', label: 'Shrinks at the first raise, %' })}<span>and each later time by</span>${field('spin.later', { value: SP.later, min: 0, max: 95, w: 'w72', unit: '%', label: 'Shrinks at each later raise, %' })}</div>
    <div class="sentence">${field('spin.tail10', { value: SP.tail10, min: 0, max: 99, w: 'w72', unit: '%', label: 'Spin-offs that grow 10 times, %' })}<span>of spin-offs grow to ten times their size in the Factory, at</span>${field('spin.growth', { value: SP.growth, min: 0, max: 50, w: 'w72', unit: '%', label: 'Growth a month after spin-off, %' })}<span>a month</span></div>
    <p class="note">It raises money again each time its revenue triples.</p>
    ${changedLine(['spin.dilution', 'spin.later', 'spin.tail10', 'spin.growth'], `The ${baseName()} shrinks the stake by ${bSP.dilution}% then ${bSP.later}%, with ${bSP.tail10}% growing ten times at ${bSP.growth}% a month.`, { action: 'inv-reset', extra: 'data-paths="spin.dilution,spin.later,spin.tail10,spin.growth"' })}`,
    isChanged(['spin.dilution', 'spin.later', 'spin.tail10', 'spin.growth']));
  const sales = section('Sales', 'belief', 'How a spun-off company ends. Only a sale turns a stake into cash.',
    `<div class="sentence"><span>Each year a spun-off company has</span>${field('exit.rate', { value: X.rate, min: 0, max: 100, w: 'w72', unit: '%', label: 'Yearly chance of a sale, %' })}<span>chance of being sold and</span>${field('exit.fail', { value: X.fail, min: 0, max: 100, w: 'w72', unit: '%', label: 'Yearly chance of shutting down, %' })}<span>of shutting down</span></div>
    ${changedLine(['exit.rate', 'exit.fail'], `The ${baseName()} uses ${bX.rate}% and ${bX.fail}%.`, { action: 'inv-reset', extra: 'data-paths="exit.rate,exit.fail"' })}`, isChanged(['exit.rate', 'exit.fail']));
  const follow = section('More money later', 'lever', 'Whether the Factory raises new money when cash runs low, or is closed.',
    `<label class="inv-check"><input type="checkbox" data-path="raise.on" ${RZ.on ? 'checked' : ''}>Raise new money when cash runs low</label>
    ${RZ.on ? `<div class="sentence"><span>When cash covers less than</span>${field('raise.trigger', { value: RZ.trigger, min: 0, max: 60, int: true, w: 'w88', unit: 'months', label: 'Trigger, months of burn' })}<span>of costs, raise</span>${field('raise.months', { value: RZ.months, min: 1, max: 120, int: true, w: 'w88', unit: 'months', label: 'Months of burn raised' })}<span>more</span></div>
      <div class="sentence"><span>at</span>${field('raise.premium', { value: RZ.premium, min: 0, max: 1000, w: 'w72', unit: '%', label: 'Price as share of value, %' })}<span>of what the Factory is worth in the model</span></div>
      <p class="note">Everyone who owned the Factory before then owns a smaller share.</p>`
    : `<div class="sentence"><span>If the money runs out, stakes are sold for</span>${field('windUp.recover', { value: WU.recover, min: 0, max: 100, w: 'w72', unit: '%', label: 'Forced sale price, % of value' })}<span>of their value and the Factory is closed</span></div>`}
    ${changedLine(['raise', 'windUp.recover'], `The ${baseName()} ${bRZ.on ? 'raises new money' : `raises no new money and sells stakes at ${F.windUpOf(baseS).recover}%`}.`, { action: 'inv-reset', extra: 'data-paths="raise,windUp.recover"' })}`,
    isChanged(['raise', 'windUp.recover']));
  return card(cardHead('Inputs on this page', 'What investors own and how they are paid. Change one and everything updates.', { menu: false }) + `<div>${raise}${payouts}${spin}${after}${sales}${follow}</div>`);
}

export default {
  key: 'investors', title: 'Investors', icon: 'investors', desc: 'What do investors put in, and what do they get back, in cash and on paper?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      header(),
      `<div class="inv-row-wide">${distCard(W)}${chancesCard()}</div>`,
      yearsCard(W),
      multipleCard(W),
      `<div class="inv-row-must">${mustCard()}${paidCard(W)}</div>`,
      notCounted(),
      tableCard(),
      inputs(),
    ].join('');
  },
  actions: {
    'inv-reset': el => resetMany(el.dataset.paths.split(',')),
  },
};
import { update } from '../store.js';
function resetMany(paths) {
  update(S => paths.forEach(p => {
    const ks = p.split('.'); let o = S, b = state.baseS;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; b = b == null ? undefined : b[ks[i]]; }
    const v = b == null ? undefined : b[ks[ks.length - 1]];
    if (v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v));
  }));
}
