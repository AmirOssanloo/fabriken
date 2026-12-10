// Small UI toolkit: pages are rendered as HTML strings and patched into the DOM with morph(),
// so a re-render keeps focus, caret and scroll. Events are handled by delegation in main.js.
import { esc } from './format.js';
import { state } from './store.js';

export const h = String.raw;
export const icon = (name, cls = '') => `<span class="icon ${cls}" style="--src:url(icons/${name}.svg)" aria-hidden="true"></span>`;
export const attr = o => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => v === true ? k : `${k}="${esc(v)}"`).join(' ');

// ---------- morph: patch `el`'s children to match `html`
export function morph(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchChildren(el, t.content);
}
function same(a, b) {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== 1) return true;
  if (a.nodeName !== b.nodeName) return false;
  const ka = a.getAttribute('data-key'), kb = b.getAttribute('data-key');
  return ka === kb;
}
function patchChildren(from, to) {
  let a = from.firstChild, b = to.firstChild;
  while (b) {
    const nextB = b.nextSibling;
    if (!a) { from.appendChild(b); b = nextB; continue; }
    if (same(a, b)) { patch(a, b); a = a.nextSibling; }
    else { from.insertBefore(b, a); }
    b = nextB;
  }
  while (a) { const n = a.nextSibling; from.removeChild(a); a = n; }
}
function patch(a, b) {
  if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.hasAttribute && a.hasAttribute('data-keep') && b.getAttribute('data-keep') === a.getAttribute('data-keep')) return;
  // attributes
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') {
    const v = b.getAttribute('value') || '';
    if (document.activeElement !== a && a.value !== v) a.value = v;
    if (a.type === 'checkbox') a.checked = b.hasAttribute('checked');
    return;
  }
  if (a.nodeName === 'SELECT') { patchChildren(a, b); const v = b.getAttribute('data-value'); if (v != null && a.value !== v) a.value = v; return; }
  if (a.nodeName === 'TEXTAREA') { if (document.activeElement !== a) a.value = b.value; return; }
  patchChildren(a, b);
}

// ---------- widths, so charts can be drawn at their real size
export function widths() {
  const main = Math.max(1400, document.documentElement.clientWidth) - 248, content = main - 48;
  const full = content, half = (content - 16) / 2, third = (content - 32) / 3;
  return { full: full - 42, half: half - 42, third: third - 42, content };
}

// ---------- building blocks
export function cardHead(title, desc, opt = {}) {
  return h`<div class="card-head"><div class="text"><h3 class="t-title">${title}</h3>${desc ? `<p>${desc}</p>` : ''}</div>
    <div class="actions">${opt.extra || ''}${opt.tip ? `<button class="icon-btn sm" data-tip="${esc(opt.tip)}" aria-label="About this card">${icon('info')}</button>` : ''}
    ${opt.menu !== false ? `<button class="icon-btn sm" data-action="card-menu" aria-label="Card menu">${icon('ellipsis')}</button>` : ''}</div></div>`;
}
// Every card that shows results says which it shows: all futures counted together, or the one example future followed
// month by month. A click on the tag explains it.
export const scopeTag = all => `<button class="badge ${all ? 'info' : ''} scope" data-action="scope-info" data-all="${all ? 1 : 0}" aria-label="${all ? 'All futures' : 'Example future'}. What this means">${all ? 'All futures' : 'Example future'}</button>`;
const scoped = all => (title, desc, opt = {}) => cardHead(title, desc, Object.assign({}, opt, { extra: scopeTag(all) + (opt.extra || '') }));
export const allHead = scoped(true), exHead = scoped(false);
// a card; opt.csv names a CSV builder registered with registerCsv
export function card(inner, opt = {}) {
  const upd = opt.updating ? ' updating' : '';
  return `<section class="card${upd}${opt.cls ? ' ' + opt.cls : ''}" ${opt.csv ? `data-csv="${opt.csv}"` : ''} ${opt.id ? `id="${opt.id}"` : ''} ${opt.style ? `style="${opt.style}"` : ''}>
    ${opt.updating ? `<span class="badge updating-badge">Updating</span>` : ''}${inner}</section>`;
}
export const tag = kind => `<span class="tag${kind === 'belief' ? ' belief' : ''}">${kind === 'belief' ? 'You assume' : 'You decide'}</span>`;
export const legend = items => `<div class="legend">${items.map(i => `<span class="it"><span class="${i.kind || 'sw'}" style="${i.kind === 'dash' ? `border-color:${i.color}` : `background:${i.color}`}"></span>${i.label}</span>`).join('')}</div>`;
export function stat(label, value, sub, cls = '') {
  return `<div class="stat ${cls}"><span class="lab">${label}</span><span class="val num">${value}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
}
export function statTile(label, value, sub, tone = '') {
  return `<div class="stat-tile ${tone}"><span class="t-caption muted">${label}</span><span class="val num">${value}</span>${sub ? `<span class="t-caption subtle">${sub}</span>` : ''}</div>`;
}
export function segmented(name, options, value) {
  return `<div class="segmented" role="tablist">${options.map(([v, l]) => `<button role="tab" class="${v === value ? 'on' : ''}" data-action="seg" data-name="${name}" data-value="${v}">${l}</button>`).join('')}</div>`;
}
export function selectBox(name, options, value, cls = '') {
  return `<label class="select ${cls}"><select data-action="select" data-name="${name}" data-value="${esc(value)}">${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${icon('chevron-down', 's14')}</label>`;
}

// A number field bound to a path in the plan.
//   scale: the plan holds value × scale (1e6 for MSEK, 1 for SEK)
//   min, max, int: checks; unit: text inside the field; w: width class
export function field(path, opt = {}) {
  const inv = state.invalid[path];
  const scale = opt.scale || 1;
  let v = opt.value != null ? opt.value : getPath(state.S, path);
  let shown = inv ? inv.value : v == null ? '' : fmtInput(v / scale, opt.dec);
  const cls = ['field', opt.w || 'w72', inv ? 'invalid' : '', opt.disabled ? 'disabled' : ''].join(' ');
  // a refused entry stays in its box, with the reason and the value still in use written beside it
  const msg = inv ? `<span class="field-msg" role="alert">${esc(inv.message)}. Still using ${esc(v == null ? 'the last value' : fmtInput(v / scale, opt.dec))}.</span>` : '';
  return `<span class="${cls}"><input type="text" inputmode="decimal" aria-label="${esc(opt.label || path)}" data-path="${path}" ${opt.view ? `data-view="${opt.view}"` : ''}
    data-scale="${scale}" ${opt.min != null ? `data-min="${opt.min}"` : ''} ${opt.max != null ? `data-max="${opt.max}"` : ''} ${opt.int ? 'data-int="1"' : ''} ${opt.disabled ? 'disabled' : ''} ${inv ? 'aria-invalid="true"' : ''}
    value="${esc(shown)}">${opt.unit ? `<span class="unit">${opt.unit}</span>` : ''}</span>${msg}`;
}
export function fmtInput(x, dec) {
  if (x == null || !isFinite(x)) return '';
  const r = dec != null ? +x.toFixed(dec) : Math.round(x * 100) / 100;
  const [i, f] = String(Math.abs(r)).split('.');
  return (r < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? '.' + f : '');
}
export function parseInput(s) {
  const t = String(s).replace(/[\s  ]/g, '').replace(/−/g, '-').replace(',', '.');
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return NaN;
  return +t;
}
export function getPath(o, path) { return path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o); }

// ---------- tooltips: any element with data-tip, and charts through their hover handler
let tipEl = null;
export function showTip(html, x, y, wide) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tooltip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
  tipEl.className = 'tooltip' + (wide ? ' wide' : '');
  tipEl.innerHTML = html;
  tipEl.style.display = 'block';
  const r = tipEl.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
  let left = x + 12, top = y + 14;
  if (left + r.width > W - 8) left = x - r.width - 12;
  if (top + r.height > H - 8) top = y - r.height - 10;
  tipEl.style.left = Math.max(8, left) + 'px';
  tipEl.style.top = Math.max(8, top) + 'px';
}
export function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
export function tipFor(el) {
  const r = el.getBoundingClientRect();
  const html = el.getAttribute('data-tip-html') ? tipHtml[el.getAttribute('data-tip-html')] : esc(el.getAttribute('data-tip'));
  if (!html) return;
  showTip(html, r.left, r.bottom - 6, html.length > 120);
}
export const tipHtml = {};

// ---------- menus
let menuEl = null, menuClose = null;
export function openMenu(anchor, items, onPick, opt = {}) {
  closeMenu();
  menuEl = document.createElement('div');
  menuEl.className = 'menu';
  menuEl.setAttribute('role', 'menu');
  // Rows: { sep }, { label, heading } (group label), or an item { label, desc, trail, icon, checked, disabled }.
  // opt.header { title, desc } and opt.footer are the fixed text at the top and bottom of the setup menus.
  const row = (it, i) => it.sep ? '<div class="menu-sep"><span></span></div>' : it.heading ? `<div class="menu-label">${esc(it.label)}</div>`
    : `<button class="menu-item${it.checked ? ' checked' : ''}${it.desc ? ' two' : ''}" role="menuitem${it.checked != null ? 'radio' : ''}" ${it.checked != null ? `aria-checked="${!!it.checked}"` : ''} data-i="${i}" ${it.disabled ? 'disabled' : ''}>
      <span class="line">${it.icon ? icon(it.icon) : ''}<span class="label">${esc(it.label)}</span>${it.trail || it.checked ? `<span class="trail">${esc(it.trail || '')}${it.checked ? `${it.trail ? '\u2002' : ''}\u2713` : ''}</span>` : ''}</span>
      ${it.desc ? `<span class="desc">${esc(it.desc)}</span>` : ''}</button>`;
  menuEl.innerHTML = (opt.header ? `<div class="menu-header"><span class="t">${esc(opt.header.title)}</span><span class="d">${esc(opt.header.desc)}</span></div><div class="menu-sep"><span></span></div>` : '')
    + items.map(row).join('')
    + (opt.footer ? `<div class="menu-sep"><span></span></div><div class="menu-footer">${esc(opt.footer)}</div>` : '');
  document.body.appendChild(menuEl);
  const r = anchor.getBoundingClientRect();
  menuEl.style.position = 'fixed';
  menuEl.style.top = (r.bottom + 6) + 'px';
  const mw = Math.max(opt.width || 220, menuEl.offsetWidth);
  menuEl.style.left = (opt.alignRight ? Math.max(8, r.right - mw) : Math.min(r.left, window.innerWidth - mw - 8)) + 'px';
  if (opt.width) menuEl.style.width = opt.width + 'px';
  menuEl.addEventListener('click', e => {
    const b = e.target.closest('.menu-item');
    if (!b || b.disabled) return;
    const it = items[+b.dataset.i];
    closeMenu();
    onPick(it);
  });
  const first = menuEl.querySelector('.menu-item.checked') || menuEl.querySelector('.menu-item');
  if (first) first.focus({ preventScroll: true });
  menuEl.addEventListener('keydown', e => {
    const bs = [...menuEl.querySelectorAll('.menu-item:not([disabled])')], i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (bs[i + 1] || bs[0]).focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (bs[i - 1] || bs[bs.length - 1]).focus(); }
  });
  setTimeout(() => {
    menuClose = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !menuEl.contains(e.target)) { closeMenu(); if (e.type === 'keydown') anchor.focus(); } };
    document.addEventListener('mousedown', menuClose);
    document.addEventListener('keydown', menuClose);
  });
}
export function closeMenu() {
  if (menuEl) { menuEl.remove(); menuEl = null; }
  if (menuClose) { document.removeEventListener('mousedown', menuClose); document.removeEventListener('keydown', menuClose); menuClose = null; }
}

// ---------- dialogs and toasts
export function dialog({ title, body, actions, wide }) {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'dialog-back';
    back.innerHTML = `<div class="dialog${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><div class="stack" style="gap:6px"><h2 class="t-title" id="dlg-t">${esc(title)}</h2><div class="t-small muted">${body}</div></div>
      <div class="actions">${actions.map((a, i) => `<button class="btn ${a.kind || 'outline'}" data-i="${i}">${a.icon ? icon(a.icon) : ''}${esc(a.label)}</button>`).join('')}</div></div>`;
    document.body.appendChild(back);
    const done = v => { back.remove(); document.removeEventListener('keydown', key); resolve(v); };
    const key = e => { if (e.key === 'Escape') done(null); };
    document.addEventListener('keydown', key);
    back.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) done(actions[+b.dataset.i].value); else if (e.target === back) done(null); });
    const primary = back.querySelector('.btn.primary') || back.querySelector('button');
    primary.focus();
  });
}
let toastT = 0;
export function toast(text) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = text;
  el.style.display = 'block';
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.style.display = 'none'; }, 2600);
}

// ---------- export
export function download(name, text, type = 'text/plain') {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}
export function toCsv(rows) {
  return rows.map(r => r.map(v => {
    const s = v == null ? '' : typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
}
export const csvBuilders = {};
export function registerCsv(key, fn) { csvBuilders[key] = fn; return key; }

// Copy a card as a PNG: the card is drawn into an SVG foreignObject with its computed styles inlined.
export async function cardImage(cardEl) {
  const clone = cardEl.cloneNode(true);
  clone.querySelectorAll('.actions, .updating-badge').forEach(n => n.remove());
  inlineStyles(cardEl, clone);
  const w = cardEl.offsetWidth, hgt = cardEl.offsetHeight, scale = 2;
  const css = await fontCss();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${hgt * scale}"><foreignObject width="100%" height="100%" style="transform:scale(${scale});transform-origin:0 0">
    <div xmlns="http://www.w3.org/1999/xhtml"><style>${css}</style>${new XMLSerializer().serializeToString(clone)}</div></foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w * scale; c.height = hgt * scale;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
function inlineStyles(src, dst) {
  const cs = getComputedStyle(src);
  let s = '';
  for (const p of ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'display', 'flex-direction', 'flex-wrap',
    'flex', 'align-items', 'justify-content', 'gap', 'padding', 'margin', 'border', 'border-top', 'border-bottom', 'border-left', 'border-right', 'border-radius', 'width', 'height', 'min-width',
    'grid-template-columns', 'white-space', 'text-align', 'opacity', 'box-sizing', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'overflow', 'position', 'top', 'left', 'right', 'bottom',
    'font-variant-numeric', '-webkit-mask', 'mask', 'background'])
    s += `${p}:${cs.getPropertyValue(p)};`;
  dst.setAttribute('style', s);
  for (let i = 0; i < src.children.length; i++) if (dst.children[i]) inlineStyles(src.children[i], dst.children[i]);
}
let fontCssCache = null;
async function fontCss() {
  if (fontCssCache != null) return fontCssCache;
  try {
    const buf = await (await fetch('fonts/InterVariable.woff2')).arrayBuffer();
    let bin = ''; const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    fontCssCache = `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2')}`;
  } catch (e) { fontCssCache = ''; }
  return fontCssCache;
}

// Page-specific styles: injectCss('companies', `...`) once at module load, so pages do not edit styles.css.
export function injectCss(id, css) {
  if (document.getElementById('css-' + id)) return;
  const el = document.createElement('style');
  el.id = 'css-' + id;
  el.textContent = css;
  document.head.appendChild(el);
}
