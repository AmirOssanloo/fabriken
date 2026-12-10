// Number and date formatting, following the brief's rules for numbers:
// millions as "9.7 MSEK", thousands in full with a space ("78 000 SEK"), multiples with two decimals,
// shares of futures as whole percentages, months as calendar month plus count.

const MINUS = '−';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const sign = (v, s) => (v < 0 ? MINUS : '') + s;
export function group(n) {
  const s = String(Math.round(Math.abs(n)));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ').replace(/ /g, ' ');
}
// 9.7 MSEK; d decimals (1 by default)
export function msek(v, d = 1, unit = true) {
  if (v == null || !isFinite(v)) return '–';
  const x = Math.abs(v) / 1e6;
  const s = x >= 1000 ? group(x) : x.toFixed(d);
  return sign(v < 0 && +s !== 0 ? -1 : 1, s) + (unit ? ' MSEK' : '');
}
export const msekN = (v, d = 1) => msek(v, d, false);
// The lowest cash on the money raised alone, with no stakes sold (new companies are still paused when cash is short): "3.7 MSEK short" below zero, "12.0 MSEK spare" above.
// Written this way because it is not a bank balance: the bank never goes below zero, the Factory sells stakes or closes first.
export const spare = (v, d = 1) => (v == null || !isFinite(v) ? '–' : v < 0 ? `${msek(-v, d)} short` : `${msek(v, d)} spare`);
export const LOW_CASH = 'Lowest cash, before stake sales';
// 78 000 SEK
export function sek(v, unit = true) {
  if (v == null || !isFinite(v)) return '–';
  return sign(v < 0 && Math.round(Math.abs(v)) ? -1 : 1, group(v)) + (unit ? ' SEK' : '');
}
// money: picks MSEK above 1 million, else SEK
export const money = v => (Math.abs(v) >= 1e6 ? msek(v) : sek(v));
export function signed(v, f = msek) { return (v > 0 ? '+' : '') + f(v); }
export function mult(v, d = 2) {
  if (v == null || !isFinite(v)) return '–';
  return sign(v, Math.abs(v).toFixed(d)) + '×';
}
export function pct(p, d = 0) {
  if (p == null || !isFinite(p)) return '–';
  return sign(p < 0 ? -1 : 1, (Math.abs(p) * 100).toFixed(d)) + '%';
}
export const pctN = (n, d = 0) => pct(n / 100, d);
export function int(v) { return v == null || !isFinite(v) ? '–' : sign(v, group(v)); }

// month m (1 = the Factory's first month) to a calendar date
export function cal(S, m, opt) {
  if (!m || !isFinite(m)) return opt && opt.never != null ? opt.never : 'never';
  const i = (S.startMonth - 1) + Math.round(m) - 1;
  return MONTHS[((i % 12) + 12) % 12] + ' ' + (S.startYear + Math.floor(i / 12));
}
export function calYear(S, m) { return S.startYear + Math.floor(((S.startMonth - 1) + Math.round(m) - 1) / 12); }
export const monthsOf = S => S.years * 12;
export function calLong(S, m) { return cal(S, m) + ', month ' + Math.round(m); }

// text helpers
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function plural(n, one, many) { return n === 1 ? one : many || one + 's'; }
// "8 in 10", "about 6 in 10"
export function inTen(p) { return Math.round(p * 10) + ' in 10'; }

// axis ticks: nice round steps
export function niceStep(range, count = 4) {
  if (!(range > 0)) return 1;
  const raw = range / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}
export function niceTicks(lo, hi, count = 4) {
  if (lo === hi) { hi = lo + 1; }
  const st = niceStep(hi - lo, count), a = Math.floor(lo / st) * st, b = Math.ceil(hi / st) * st, out = [];
  for (let v = a; v <= b + st / 2; v += st) out.push(Math.round(v / st) * st);
  return out;
}
// axis label for a value in SEK shown in MSEK, without unit: 120, 40, 0, −40
export function axisM(v) { const x = v / 1e6; return sign(x, Math.abs(x) >= 10 || Number.isInteger(x) ? String(Math.round(Math.abs(x))) : Math.abs(x).toFixed(1)); }
export function axisK(v) { return v === 0 ? '0' : sign(v, Math.round(Math.abs(v) / 1000) + 'k'); }
