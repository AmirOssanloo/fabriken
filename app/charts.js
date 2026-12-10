// Hand-written SVG charts. Each returns a string; hover and click go through the `charts` registry,
// which main.js reads on mousemove and click.
import { niceTicks, axisM, cal, esc } from './format.js';

export const charts = {};
const C = {
  ink: '#09090b', mid: '#52525b', subtle: '#a1a1aa', grid: '#e4e4e7', cursor: '#ff7a1a',
  blue: '#338ced', blueSoft: '#9cc6f4', teal: '#00a888', gold: '#d28e05', goldSoft: '#efdcb0', red: '#e55c5c', band: '#ececee',
};
export const COLORS = C;
const f1 = v => Math.round(v * 10) / 10;

function yDomain(vals, refs, opt) {
  let lo = opt.yMin != null ? opt.yMin : Infinity, hi = opt.yMax != null ? opt.yMax : -Infinity;
  for (const v of vals) if (v != null && isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (const r of refs) if (r != null && isFinite(r)) { if (r < lo) lo = r; if (r > hi) hi = r; }
  if (opt.zero !== false) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (!isFinite(lo)) { lo = 0; hi = 1; }
  if (hi === lo) hi = lo + 1;
  const ticks = niceTicks(lo, hi, opt.ticks || 4);
  return { lo: ticks[0], hi: ticks[ticks.length - 1], ticks };
}

// Time series by month (x = 1..n) or by category (opt.cats).
// layers: band {lo, hi}, area {values, base}, line {values}, bars {values}, step {values}
export function timeChart(opt) {
  const { id, w } = opt, h = opt.h || 200;
  const cats = opt.cats, n = cats ? cats.length : opt.n;
  const L = opt.left != null ? opt.left : 36, R = opt.right != null ? opt.right : 8, T = opt.top != null ? opt.top : (opt.cursor != null || opt.yUnit ? 34 : 12), B = 22;
  const pw = w - L - R, ph = h - T - B;
  const all = [];
  for (const l of opt.layers) {
    if (l.type === 'band') { all.push(...l.lo, ...l.hi); }
    else if (l.type === 'area' && l.base) { l.values.forEach((v, i) => all.push(v + (l.base[i] || 0))); }
    else all.push(...l.values);
  }
  const refs = (opt.refs || []).map(r => r.y);
  const Y = opt.yDomain || yDomain(all, refs, opt);
  const yScale = v => T + ph - (v - Y.lo) / (Y.hi - Y.lo) * ph;
  const xScale = cats ? i => L + (i + 0.5) * pw / n : m => L + (n <= 1 ? 0 : (m - 1) / (n - 1) * pw);
  const xi = cats ? (i => i) : (i => i + 1);   // value index -> x domain
  const yf = opt.yFmt || axisM;
  let s = `<svg width="${w}" height="${h}" data-chart="${id}" role="img" aria-label="${esc(opt.label || '')}">`;
  // grid and y labels
  for (const t of Y.ticks) {
    const y = f1(yScale(t));
    s += `<line class="${t === 0 && Y.lo < 0 ? 'zero' : 'grid'}" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/>`;
    s += `<text x="${L - 8}" y="${y + 4}" text-anchor="end">${yf(t)}</text>`;
  }
  if (opt.yUnit) s += `<text x="0" y="${T - 20}" text-anchor="start">${opt.yUnit}</text>`;
  // x labels
  if (cats) {
    const every = Math.max(1, Math.ceil(n * 44 / pw));
    cats.forEach((c, i) => { if (i % every === 0) s += `<text x="${f1(xScale(i))}" y="${h - 4}" text-anchor="middle">${esc(c)}</text>`; });
  } else if (opt.S) {
    const S = opt.S, years = Math.ceil(n / 12), every = Math.max(1, Math.ceil(years * 48 / pw));
    for (let m = 1; m <= n; m++) {
      const mi = (S.startMonth - 1 + m - 1) % 12;
      if (mi === 0) {
        const yr = S.startYear + Math.floor((S.startMonth - 1 + m - 1) / 12);
        if ((yr - S.startYear) % every === 0 || every === 1) s += `<text x="${f1(xScale(m))}" y="${h - 4}" text-anchor="middle">${yr}</text>`;
      }
    }
  }
  // shaded stretch, e.g. after the Factory is wound up
  if (opt.shade) {
    const x0 = cats ? L + opt.shade.from * pw / n : xScale(opt.shade.from);
    s += `<rect x="${f1(x0)}" y="${T}" width="${f1(w - R - x0)}" height="${ph}" fill="#f4f4f5"/>`;
    if (opt.shade.label) s += `<text class="mid" x="${f1((x0 + w - R) / 2)}" y="${f1(T + ph * (opt.shade.at || 0.45))}" text-anchor="middle">${esc(opt.shade.label)}</text>`;
  }
  // layers
  const pts = (vals, base) => vals.map((v, i) => v == null ? null : [f1(xScale(xi(i))), f1(yScale(v + (base ? base[i] || 0 : 0)))]);
  const path = p => { let d = '', pen = false; for (const q of p) { if (!q) { pen = false; continue; } d += (pen ? 'L' : 'M') + q[0] + ' ' + q[1]; pen = true; } return d; };
  for (const l of opt.layers) {
    if (l.type === 'band') {
      const top = pts(l.hi), bot = pts(l.lo);
      const seg = [];
      for (let i = 0; i < top.length; i++) if (top[i] && bot[i]) seg.push(i);
      if (seg.length) s += `<path d="M${seg.map(i => top[i].join(' ')).join('L')}L${seg.slice().reverse().map(i => bot[i].join(' ')).join('L')}Z" fill="${l.color || C.band}" opacity="${l.opacity || 1}"/>`;
    } else if (l.type === 'area') {
      const top = pts(l.values, l.base), bot = l.base ? pts(l.base) : l.values.map((v, i) => [f1(xScale(xi(i))), f1(yScale(0))]);
      const idx = top.map((q, i) => q ? i : -1).filter(i => i >= 0);
      if (idx.length) s += `<path d="M${idx.map(i => top[i].join(' ')).join('L')}L${idx.slice().reverse().map(i => bot[i].join(' ')).join('L')}Z" fill="${l.color}" opacity="${l.opacity || 1}"/>`;
    } else if (l.type === 'line' || l.type === 'step') {
      let p = pts(l.values);
      if (l.type === 'step') { const q = []; p.forEach((pt, i) => { if (!pt) { q.push(null); return; } if (i && p[i - 1]) q.push([pt[0], p[i - 1][1]]); q.push(pt); }); p = q; }
      s += `<path d="${path(p)}" fill="none" stroke="${l.color || C.ink}" stroke-width="${l.width || 1.5}" ${l.dash ? `stroke-dasharray="${l.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
    } else if (l.type === 'bars') {
      const bw = l.barW || Math.max(2, Math.min(28, pw / n * (cats ? 0.45 : 0.7)));
      l.values.forEach((v, i) => {
        if (!v) return;
        const x = xScale(xi(i)) - bw / 2 + (l.offset || 0), y0 = yScale(l.base ? l.base[i] || 0 : 0), y1 = yScale(v + (l.base ? l.base[i] || 0 : 0));
        s += `<rect x="${f1(x)}" y="${f1(Math.min(y0, y1))}" width="${f1(bw)}" height="${f1(Math.max(1, Math.abs(y1 - y0)))}" fill="${Array.isArray(l.color) ? l.color[i] : l.color}" rx="1"/>`;
      });
    }
  }
  // reference lines
  for (const r of opt.refs || []) {
    const y = f1(yScale(r.y));
    s += `<line x1="${L}" x2="${w - R}" y1="${y}" y2="${y}" stroke="${r.color || C.mid}" stroke-dasharray="3 3"/>`;
    if (r.label) s += r.right ? `<text class="mid" x="${w - R - 4}" y="${y - 5}" text-anchor="end">${esc(r.label)}</text>` : `<text class="mid" x="${L + 6}" y="${y + (r.below ? 14 : -5)}">${esc(r.label)}</text>`;
  }
  // marks
  for (const mk of opt.marks || []) {
    const x = f1(xScale(mk.x)), y = f1(yScale(mk.y));
    s += `<circle cx="${x}" cy="${y}" r="3.5" fill="#fff" stroke="${mk.color || C.ink}" stroke-width="1.5"/>`;
    if (mk.label) {
      const anchor = x > w - 120 ? 'end' : x < L + 60 ? 'start' : 'middle';
      const below = mk.below && y + 16 < T + ph - 2;
      s += `<text class="dark" x="${x + (anchor === 'start' ? 6 : anchor === 'end' ? -6 : 0)}" y="${below ? y + 16 : y - 8}" text-anchor="${anchor}" ${mk.color && mk.color !== C.ink ? `style="fill:${mk.color}"` : ''}>${esc(mk.label)}</text>`;
    }
  }
  // labels placed freely
  for (const lb of opt.labels || []) s += `<text class="${lb.cls || 'dark'}" x="${f1(xScale(lb.x))}" y="${f1(yScale(lb.y)) + (lb.dy || 0)}" text-anchor="${lb.anchor || 'middle'}">${esc(lb.text)}</text>`;
  // month cursor
  if (opt.cursor != null && !cats) {
    const x = f1(xScale(opt.cursor));
    s += `<line x1="${x}" x2="${x}" y1="${T - 12}" y2="${T + ph}" stroke="${C.mid}" stroke-dasharray="2 3"/>`;
    if (opt.S) {
      const t = cal(opt.S, opt.cursor), tw = t.length * 6.6 + 12;
      const tx = Math.min(Math.max(L, x - tw / 2), w - R - tw);
      s += `<rect class="month-tag" x="${f1(tx)}" y="${T - 30}" width="${f1(tw)}" height="18" rx="4"/><text class="month-tag-text" x="${f1(tx + tw / 2)}" y="${T - 17}" text-anchor="middle">${t}</text>`;
    }
  }
  s += `<line class="hover-line" x1="0" x2="0" y1="${T}" y2="${T + ph}" stroke="${C.subtle}" visibility="hidden"/>`;
  s += `<rect class="hit" x="${L}" y="${T}" width="${pw}" height="${ph}"/></svg>`;
  charts[id] = { L, pw, n, cats: !!cats, hover: opt.hover, click: opt.click, xScale };
  return `<div class="chart">${s}</div>`;
}

// x position (client) -> domain value (month 1..n or category index)
export function chartPick(svg, clientX) {
  const c = charts[svg.getAttribute('data-chart')];
  if (!c) return null;
  const r = svg.getBoundingClientRect(), x = clientX - r.left - c.L;
  if (c.cats) return Math.max(0, Math.min(c.n - 1, Math.floor(x / c.pw * c.n)));
  return Math.max(1, Math.min(c.n, Math.round(x / c.pw * (c.n - 1)) + 1));
}

// Vertical bars with labels on top, e.g. the outcome distribution.
//   bars: [{ label, p, color }], ref: { at: index boundary, label }
export function barChart(opt) {
  const { id, w, bars } = opt, h = opt.h || 200, L = 36, R = 4, T = 18, B = 22, pw = w - L - R, ph = h - T - B;
  const max = Math.max(opt.yMax || 0, ...bars.map(b => b.p));
  const ticks = niceTicks(0, max || 0.1, 4), top = ticks[ticks.length - 1];
  const y = v => T + ph - v / top * ph, bw = pw / bars.length, gap = Math.min(10, bw * 0.16);
  let s = `<svg width="${w}" height="${h}" data-chart="${id}" role="img" aria-label="${esc(opt.label || '')}">`;
  for (const t of ticks) s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${f1(y(t))}" y2="${f1(y(t))}"/><text x="${L - 8}" y="${f1(y(t)) + 4}" text-anchor="end">${(opt.yFmt || (v => Math.round(v * 100) + '%'))(t)}</text>`;
  bars.forEach((b, i) => {
    const x = L + i * bw + gap / 2, yy = y(b.p);
    s += `<rect x="${f1(x)}" y="${f1(yy)}" width="${f1(bw - gap)}" height="${f1(Math.max(b.p > 0 ? 1 : 0, T + ph - yy))}" fill="${b.color}" rx="1" data-i="${i}"/>`;
    s += `<text class="mid" x="${f1(x + (bw - gap) / 2)}" y="${f1(yy) - 5}" text-anchor="middle">${b.top != null ? b.top : Math.round(b.p * 100) + '%'}</text>`;
    s += `<text x="${f1(x + (bw - gap) / 2)}" y="${h - 4}" text-anchor="middle">${esc(b.label)}</text>`;
  });
  if (opt.ref) {
    const x = f1(L + opt.ref.at * bw);
    s += `<line x1="${x}" x2="${x}" y1="${T - 12}" y2="${T + ph}" stroke="${C.ink}" stroke-dasharray="2 2"/><text class="dark" x="${x + 6}" y="${T - 2}">${esc(opt.ref.label)}</text>`;
  }
  s += `<rect class="hit" x="${L}" y="${T}" width="${pw}" height="${ph}"/></svg>`;
  charts[id] = { L, pw, n: bars.length, cats: true, hover: opt.hover, click: opt.click };
  return `<div class="chart">${s}</div>`;
}

// Horizontal bar list in HTML: rows [{ label, value, display, color, sub }]
export function hbars(rows, opt = {}) {
  const max = opt.max || Math.max(...rows.map(r => Math.abs(r.value)), 1e-9);
  return `<div class="stack" style="gap:${opt.gap || 10}px">${rows.map(r => `<div style="display:grid;grid-template-columns:${opt.labelW || 160}px 1fr ${opt.valueW || 96}px;gap:12px;align-items:center" ${r.tip ? `data-tip="${esc(r.tip)}"` : ''}>
    <span class="t-small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r.label}</span>
    <span style="height:${opt.barH || 10}px;background:var(--muted);border-radius:2px;position:relative"><span style="position:absolute;left:0;top:0;bottom:0;width:${Math.max(0, Math.abs(r.value) / max * 100)}%;background:${r.color || C.blue};border-radius:2px"></span></span>
    <span class="t-small num" style="text-align:right">${r.display}${r.sub ? `<span class="t-caption subtle" style="display:block">${r.sub}</span>` : ''}</span></div>`).join('')}</div>`;
}

// Tornado: rows [{ label, kind, lov, hiv, loLabel, hiLabel, value text }], base value; better = 'higher' | 'lower'
export function tornadoScale(rows, base, W) {
  const vals = rows.filter(r => !r.pending).flatMap(r => [r.lov, r.hiv]).concat([base]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!(hi > lo)) { lo = base - 1; hi = base + 1; }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  return v => (v - lo) / (hi - lo) * W;
}
export function tornado(rows, opt) {
  const base = opt.base, W = opt.trackW || 160, x = tornadoScale(rows, base, W), bx = x(base);
  const good = v => (opt.better === 'lower' ? v < base : v > base);
  return `<div class="tornado" style="display:flex;flex-direction:column;gap:8px;position:relative">${rows.map(r => {
    if (r.pending) return `<div style="display:grid;grid-template-columns:${opt.labelW || 160}px 60px ${W}px 1fr;gap:10px;align-items:center;min-height:32px"><span class="t-small">${esc(r.label)}</span>${tagHtml(r.kind)}<span class="skel" style="height:10px;border-radius:2px;background:var(--muted)"></span><span class="t-caption subtle">Testing</span></div>`;
    const seg = v => { const a = Math.min(x(v), bx), b = Math.max(x(v), bx); return `<span style="position:absolute;top:0;bottom:0;left:${f1(a)}px;width:${f1(Math.max(1, b - a))}px;background:${good(v) ? C.blue : C.red};${good(v) ? '' : 'opacity:.9'}"></span>`; };
    return `<div style="display:grid;grid-template-columns:${opt.labelW || 160}px 60px ${W}px 1fr;gap:10px;align-items:center;min-height:32px" data-tip="${esc(r.tip || '')}">
      <span class="t-small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.label)}</span>${tagHtml(r.kind)}
      <span style="position:relative;height:14px;background:var(--muted);border-radius:2px">${seg(r.lov)}${seg(r.hiv)}</span>
      <span class="stack" style="gap:0"><span class="t-small-strong num">${r.text}</span><span class="t-caption subtle">${esc(r.sub || '')}</span></span></div>`;
  }).join('')}<span style="position:absolute;top:-6px;bottom:-6px;left:${(opt.labelW || 160) + 80 + f1(bx) - 0.75}px;width:1.5px;background:${C.ink}"></span></div>`;
}
const tagHtml = kind => `<span class="tag${kind === 'belief' ? ' belief' : ''}">${kind === 'belief' ? 'Belief' : 'Lever'}</span>`;

// small sparkline
export function spark(values, w = 120, h = 28, color = C.blue) {
  const v = values.filter(x => x != null && isFinite(x));
  if (!v.length) return '';
  const lo = Math.min(0, ...v), hi = Math.max(...v, lo + 1);
  const p = values.map((x, i) => `${i ? 'L' : 'M'}${f1(i / (values.length - 1 || 1) * w)} ${f1(h - (x - lo) / (hi - lo) * h)}`).join('');
  return `<svg width="${w}" height="${h}"><path d="${p}" fill="none" stroke="${color}" stroke-width="1.5"/></svg>`;
}
