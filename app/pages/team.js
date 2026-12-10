// Team & seats: who is employed, and do the founders and their hires fit in the seats?
import { state, F, set } from '../store.js';
import { timeChart, COLORS as C } from '../charts.js';
import { sek, cal, esc } from '../format.js';
import { card, cardHead, field, tag, legend, icon, registerCsv, injectCss, exHead } from '../ui.js';
import { TIPS } from '../tips.js';
import { loading, isChanged, typical } from './common.js';

injectCss('team', `
.team-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.team-tiles .stat-tile { gap: 2px; padding: 14px 16px 16px; }
.team-tiles .v { display: flex; align-items: baseline; gap: 6px; }
.team-tiles .v b { font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -0.2px; }
.seats-chart .chart text.mid { fill: var(--destructive); }
.legend .rdash { width: 14px; height: 0; border-top: 2px dashed var(--destructive); }
.pc-list { display: flex; flex-direction: column; border-top: 1px solid var(--border); }
.pc-list .r { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 13px; line-height: 18px; }
.pc-list .r.total { font-weight: 500; border-bottom: 0; }
.pc-bar { display: flex; gap: 2px; height: 8px; }
.pc-bar span { border-radius: 2px; min-width: 0; }
.answer { display: flex; align-items: baseline; gap: 10px; }
.answer b { font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -0.4px; }
.answer b.yes { color: var(--success); }
.answer b.no { color: var(--warning); }
.in-rows { display: flex; flex-direction: column; }
.in-rows .hd, .in-rows .rw { display: grid; gap: 12px; align-items: center; }
.in-rows .hd { font-size: 12px; line-height: 16px; color: var(--subtle-foreground); padding-bottom: 6px; border-bottom: 1px solid var(--border); }
.in-rows .rw { padding: 6px 0; border-bottom: 1px solid var(--border); }
.in-rows .r { text-align: right; }
.in-rows .field { width: 100%; }
.in-rows .field.text input { width: 100%; }
.in-add { padding-top: 8px; }
.par-rows .hd, .par-rows .rw { grid-template-columns: 200px 140px 110px 28px; }
.stf-rows .hd, .stf-rows .rw { grid-template-columns: 200px 140px 100px 100px 28px; }
.team-inputs .lever:first-of-type { border-top: 0; padding-top: 4px; }
.team-inputs .check { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
.team-inputs .check input { width: 16px; height: 16px; margin: 0; accent-color: var(--primary); }
`);

// text inputs (roles): committed on change; one listener for every page that uses data-text
if (!window.__textInputs) {
  window.__textInputs = true;
  document.addEventListener('change', e => {
    const t = e.target.closest && e.target.closest('input[data-text]');
    if (t) set(t.dataset.text, t.value.trim() || t.defaultValue);
  });
}
const textField = (path, value, label) => `<span class="field text"><input type="text" data-text="${path}" aria-label="${esc(label)}" value="${esc(value)}"></span>`;

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const word = (n, lower) => { const w = n < WORDS.length ? WORDS[n] : String(n); return lower ? w.toLowerCase() : w; };
const curMonth = () => Math.min(state.month, state.ex.R.H);
const load = S => 1 + S.loadPct / 100;
const ownCapacity = (S, r) => (r.nPartners + r.nStaff - r.nAuto) * S.perOperator;
const firstOver = (S, R) => R.months.findIndex(r => r.nFounders > S.seatCap) + 1;
const firstFull = (S, R) => R.months.findIndex(r => r.nFounders >= S.seatCap) + 1;

// ---------- this month
function monthTiles() {
  const { S, ex } = state, R = ex.R, m = curMonth(), r = R.months[m - 1];
  const free = S.seatCap - r.nFounders, full = firstFull(S, R);
  const own = r.nStaff - r.nAuto;
  const tile = (l, v, unit, sub, tone = '') => `<div class="stat-tile ${tone}"><span class="t-caption muted">${l}</span><span class="v"><b class="num">${v}</b>${unit ? `<span class="t-caption muted">${unit}</span>` : ''}</span>${sub ? `<span class="t-caption subtle">${sub}</span>` : ''}</div>`;
  const staffSub = r.nAuto ? `${r.nAuto} hired because the team was full` : own ? `${sek(r.staff)} a month with overhead` : S.staff.length ? 'None working this month' : 'None in the plan';
  return card(exHead(`In ${cal(S, m)}, month ${m}`, 'These follow the month picked on the timeline at the bottom of the page.', { tip: TIPS.month, menu: false }) +
    `<div class="team-tiles">
      ${tile('Partners', r.nPartners, '', `${sek(r.partners)} a month with overhead`)}
      ${tile('Other staff', r.nStaff, '', staffSub, r.nAuto ? 'warning' : '')}
      ${tile('Founders and hires', r.nFounders, `of ${S.seatCap} seats`, 'In the companies inside', r.nFounders > S.seatCap ? 'warning' : '')}
      ${tile('Companies inside', r.nActive, '', `${r.nPartners + r.nStaff} ${r.nPartners + r.nStaff === 1 ? 'person' : 'people'} can look after ${r.capacity}`, r.nActive > r.capacity ? 'warning' : '')}
      ${tile('People in total', r.nPartners + r.nStaff + r.nFounders, '', 'Partners, staff, founders and hires')}
      ${free >= 0 ? tile('Seats free', free, `of ${S.seatCap}`, full ? (full <= m ? `Full since ${cal(S, full)}` : `Full from ${cal(S, full)}`) : 'Never full in the example future')
        : tile('Seats free', 0, `of ${S.seatCap}`, `${-free} ${-free === 1 ? 'person' : 'people'} over the seats`, 'warning')}
    </div>`);
}

// ---------- founders and hires against the seats
function partnerStarts(S) {
  const by = {};
  S.partners.forEach(p => { const k = Math.max(1, +p.start || 1); by[k] = (by[k] || 0) + 1; });
  const ks = Object.keys(by).map(Number).sort((a, b) => a - b);
  if (!ks.length) return 'There are no partners in the plan.';
  const parts = ks.map((k, i) => `${word(by[k], i > 0)} ${i === 0 ? (by[k] === 1 ? 'starts' : 'start') + ' ' : ''}in ${cal(S, k)}`);
  const list = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
  return `Partners don’t use the seats, so they are not in the chart. ${list}.`;
}
function seatsCard(W) {
  const { S, ex } = state, R = ex.R, H = R.H, gone = R.summary.woundUpAt;
  const people = R.months.map((r, i) => (gone && i + 1 > gone ? null : r.nFounders));
  const over = firstOver(S, R), peak = Math.max(0, ...people.filter(v => v != null));
  const shade = over ? { from: over } : null;
  let chart = timeChart({
    id: 'seats', w: W.full, h: 260, n: H, S, yUnit: 'People', yFmt: v => String(Math.round(v)), cursor: curMonth(), label: 'Founders and hires against the seats',
    layers: [{ type: 'area', values: people.map(v => v || 0), color: C.teal }],
    refs: [{ y: S.seatCap, label: `${S.seatCap} seats`, color: '#dc2626' }], shade,
    hover: m => {
      const r = R.months[m - 1];
      if (gone && m > gone) return `<div class="tt-title">${cal(S, m)}</div><div>The Factory was closed in ${cal(S, gone)}</div>`;
      return `<div class="tt-title">${cal(S, m)}, month ${m}</div><div>Founders and hires ${r.nFounders} of ${S.seatCap} seats</div><div class="tt-muted">${r.nActive} companies inside</div>${r.nFounders > S.seatCap ? `<div>${r.nFounders - S.seatCap} over the seats${r.seatCost ? `, ${sek(r.seatCost)} extra this month` : ''}</div>` : ''}`;
    },
  });
  if (over) {
    // the stretch over the seats in red, labelled at its top left
    chart = chart.replace('fill="#f4f4f5"', 'fill="#fef2f2"');
    const m = chart.match(/<rect x="([\d.]+)" y="([\d.]+)" width="[\d.]+" height="[\d.]+" fill="#fef2f2"\/>/);
    if (m) chart = chart.replace('<line class="hover-line"', `<text class="mid" ${+m[1] > W.full * 0.55 ? `x="${(W.full - 16).toFixed(1)}" text-anchor="end"` : `x="${(+m[1] + 14).toFixed(1)}"`} y="${(+m[2] + 18).toFixed(1)}">Over the seats from ${cal(S, over)}, up to ${peak} people</text><line class="hover-line"`);
  }
  return card(exHead('Founders and hires against the seats', `People working in the companies each month, in the example future, against the ${S.seatCap} seats.${state.fut ? ` The most people at once number ${typical(state.fut.peak)}.` : ''}`, { tip: TIPS.seats }) +
    `<div class="seats-chart">${chart}</div>` +
    legend([{ label: 'Founders and hires', color: C.teal }, ...(over ? [{ label: 'Over the seats', color: '#fde2e2' }] : []), { label: 'Seats', color: '#dc2626', kind: 'rdash' }]) +
    `<p class="t-small muted">${partnerStarts(S)}</p>`, { csv: 'seats' });
}
registerCsv('seats', () => {
  const { S, ex } = state;
  return [['Month', 'Date', 'Founders and hires', 'Seats', 'Companies inside', 'Capacity of the team', 'Partners', 'Other staff', 'Operators hired automatically', 'Extra seat cost (SEK)'],
    ...ex.R.months.map((r, i) => [i + 1, cal(S, i + 1), r.nFounders, S.seatCap, r.nActive, r.capacity, r.nPartners, r.nStaff - r.nAuto, r.nAuto, r.seatCost])];
});

// ---------- people cost this month
function peopleCostCard() {
  const { S, ex } = state, m = curMonth(), r = ex.R.months[m - 1];
  const items = [['Partners', r.partners, C.blue], ['Other staff', r.staff, C.gold], ['Founders and hires in the companies', r.coPeople, C.teal]];
  const total = items.reduce((a, x) => a + x[1], 0) || 1;
  const share = v => Math.round(v / total * 100);
  return card(exHead(`People cost in ${cal(S, m)}`, `Salaries plus ${S.loadPct}% overhead, for the month on the timeline.`, {}) +
    `<div class="pc-list">${items.map(([l, v]) => `<div class="r"><span>${l}</span><span class="num">${sek(v)}</span></div>`).join('')}<div class="r total"><span>Total a month</span><span class="num">${sek(total === 1 ? 0 : total)}</span></div></div>
    <div class="pc-bar">${items.filter(x => x[1] > 0).map(([l, v, c]) => `<span style="flex:${v};background:${c}" data-tip="${esc(l)} ${share(v)}%"></span>`).join('')}</div>
    <p class="t-small muted">Partners ${share(items[0][1])}%, other staff ${share(items[1][1])}%, founders and hires ${share(items[2][1])}%.</p>`, { csv: 'peoplecost' });
}
registerCsv('peoplecost', () => {
  const { S, ex } = state;
  return [['Month', 'Date', 'Partners (SEK)', 'Other staff', 'Founders and hires in the companies', 'Total'],
    ...ex.R.months.map((r, i) => [i + 1, cal(S, i + 1), r.partners, r.staff, r.coPeople, r.partners + r.staff + r.coPeople])];
});

// ---------- can the team look after the companies
function capacityCard(W) {
  const { S, ex } = state, R = ex.R, H = R.H, gone = R.summary.woundUpAt;
  const live = R.months.filter((r, i) => !(gone && i + 1 > gone));
  const short = live.filter(r => r.nActive > ownCapacity(S, r));
  const firstShort = short.length ? short[0].m : 0;
  const peakCo = Math.max(0, ...live.map(r => r.nActive)), autoPeak = R.summary.autoStaffPeak, AS = F.autoStaffOf(S);
  const last = live[live.length - 1] || R.months[0], team = last.nPartners + last.nStaff - last.nAuto;
  let answer, text, note;
  if (!short.length) {
    answer = '<b class="yes">Yes</b><span class="t-small muted">in every month of the example future</span>';
    text = `${team} ${team === 1 ? 'person' : 'people'} can look after ${team * S.perOperator} companies at a time. The most the plan has inside at once is ${peakCo}.`;
    note = 'If the plan needs more, add a person under Other staff below.';
  } else {
    answer = `<b class="no">No</b><span class="t-small muted">from ${cal(S, firstShort)} in the example future</span>`;
    text = `The team can look after ${ownCapacity(S, short[0])} companies at a time, and the plan has up to ${peakCo} inside at once.`;
    note = AS.on && autoPeak ? `Up to ${autoPeak} operators are hired at ${sek(AS.salary)} a month to keep up. Add people under Other staff below to plan for them.` : 'Nobody is hired to keep up. Add people under Other staff below, or turn on hiring operators.';
  }
  const own = R.months.map((r, i) => (gone && i + 1 > gone ? null : ownCapacity(S, r)));
  const cos = R.months.map((r, i) => (gone && i + 1 > gone ? null : r.nActive));
  const layers = [{ type: 'area', values: cos.map(v => v || 0), color: C.blueSoft }, { type: 'step', values: own, color: C.ink, width: 1.5 }];
  if (autoPeak) layers.push({ type: 'step', values: R.months.map((r, i) => (gone && i + 1 > gone ? null : r.capacity)), color: C.gold, width: 1.5, dash: '4 3' });
  const chart = timeChart({
    id: 'capacity', w: W.half, h: 170, n: H, S, cursor: curMonth(), yUnit: 'Companies', yFmt: v => String(Math.round(v)), label: 'Companies inside against what the team can look after', layers,
    hover: m => { const r = R.months[m - 1]; return `<div class="tt-title">${cal(S, m)}, month ${m}</div><div>${r.nActive} companies inside</div><div>The team can look after ${ownCapacity(S, r)}</div>${r.nAuto ? `<div>${r.nAuto} operators hired, ${r.capacity} with them</div>` : ''}`; },
  });
  return card(exHead('Can the team look after the companies?', `Each partner or operator can look after ${S.perOperator} companies at a time.`, {}) +
    `<div class="answer">${answer}</div><p class="t-small">${text}</p>${chart}
    ${legend([{ label: 'Companies inside', color: C.blueSoft }, { label: 'What the team can look after', color: C.ink, kind: 'ln' }, ...(autoPeak ? [{ label: 'With operators hired', color: C.gold, kind: 'dash' }] : [])])}
    <p class="t-caption subtle">${note}</p>`, { csv: 'seats' });
}

// ---------- inputs
function lever(name, desc, controls, changed) {
  return `<div class="lever"><div class="about"><div class="name">${changed ? '<span class="dot" aria-label="Changed"></span>' : ''}<span>${name}</span>${tag('lever')}</div><p>${desc}</p></div><div class="controls">${controls}</div></div>`;
}
function inputsCard() {
  const S = state.S, H = S.years * 12, L = load(S);
  const P = S.partners;
  const pRows = P.map((p, i) => `<div class="rw">${textField(`partners.${i}.role`, p.role || '', `Partner ${i + 1} role`)}
    ${field(`partners.${i}.salary`, { min: 0, max: 10e6, int: true, w: 'w120', unit: 'SEK', label: `${p.role || 'Partner'} salary, SEK a month` })}
    ${field(`partners.${i}.start`, { min: 1, max: H, int: true, w: 'w104', label: `${p.role || 'Partner'} first month` })}
    ${P.length > 1 ? `<button class="icon-btn sm" data-action="remove-row" data-list="partners" data-i="${i}" aria-label="Remove ${esc(p.role || 'partner')}" data-tip="Remove this partner">${icon('x', 's14')}</button>` : '<span></span>'}</div>`).join('');
  const lastStart = Math.max(1, ...P.map(p => +p.start || 1)), pCost = P.reduce((a, p) => a + (+p.salary || 0) * L, 0);
  const partners = lever('Partners', 'The people who run the Factory. Salary before overhead, and the month each one starts.',
    `<div class="in-rows par-rows"><div class="hd"><span>Role</span><span class="r">SEK a month</span><span class="r">From month</span><span></span></div>${pRows}</div>
    <div class="in-add"><button class="btn ghost sm" data-action="add-row" data-list="partners" data-row='${esc(JSON.stringify({ role: 'Partner', salary: 120000, start: Math.min(H, lastStart) }))}'>${icon('plus', 's14')}Add a partner</button></div>
    <p class="note">${P.length} ${P.length === 1 ? 'partner' : 'partners'} from month ${lastStart}. With overhead ${P.length === 1 ? 'it costs' : 'they cost'} ${sek(pCost)} a month.</p>`, isChanged(['partners']));

  const St = S.staff;
  const sRows = St.map((p, i) => `<div class="rw">${textField(`staff.${i}.role`, p.role || '', `Staff ${i + 1} role`)}
    ${field(`staff.${i}.salary`, { min: 0, max: 10e6, int: true, w: 'w120', unit: 'SEK', label: `${p.role || 'Staff'} salary, SEK a month` })}
    ${field(`staff.${i}.start`, { min: 1, max: H, int: true, w: 'w104', label: `${p.role || 'Staff'} first month` })}
    ${field(`staff.${i}.end`, { value: +p.end || 0, min: 0, max: H, int: true, w: 'w104', label: `${p.role || 'Staff'} last month, 0 for none` })}
    <button class="icon-btn sm" data-action="remove-row" data-list="staff" data-i="${i}" aria-label="Remove ${esc(p.role || 'person')}" data-tip="Remove this person">${icon('x', 's14')}</button></div>`).join('');
  const sCost = St.reduce((a, p) => a + (+p.salary || 0) * L, 0);
  const staff = lever('Other staff', 'Operators and anyone else employed by the Factory. Each can look after companies too.',
    (St.length ? `<div class="in-rows stf-rows"><div class="hd"><span>Role</span><span class="r">SEK a month</span><span class="r">From month</span><span class="r">To month</span><span></span></div>${sRows}</div>` : '<p class="t-small">No other staff in the plan.</p>') +
    `<div class="in-add"><button class="btn ghost sm" data-action="add-row" data-list="staff" data-row='${esc(JSON.stringify({ role: 'Operator', salary: 60000, start: Math.min(H, 13), end: 0 }))}'>${icon('plus', 's14')}Add a person</button></div>
    ${St.length ? `<p class="note">${St.length} ${St.length === 1 ? 'person' : 'people'}. With overhead ${sek(sCost)} a month when all are working. To month 0 means they stay to the end.</p>` : ''}`, isChanged(['staff']));

  const seats = F.seatsOf(S), AS = F.autoStaffOf(S);
  const cap = lever('Cost and capacity', 'What a salary really costs, how many founders fit, and how many companies one person can look after.',
    `<div class="sentence"><span>Salary overhead</span>${field('loadPct', { min: 0, max: 200, w: 'w72', unit: '%', label: 'Salary overhead, %' })}<span>on every salary</span></div>
    <div class="sentence"><span>Salaries rise</span>${field('salaryGrowth', { value: +S.salaryGrowth || 0, min: -10, max: 20, w: 'w88', unit: '% a year', label: 'Salary rise above prices, % a year' })}<span>faster than prices</span></div>
    <div class="sentence"><span>Seats for founders and their hires</span>${field('seatCap', { min: 0, max: 2000, int: true, w: 'w104', unit: 'seats', label: 'Seats' })}</div>
    <div class="sentence"><span>Each person over the seats costs</span>${field('seats.extra', { value: seats.extra, min: 0, max: 1e6, int: true, w: 'w104', unit: 'SEK', label: 'Extra cost per person over the seats, SEK a month' })}<span>a month</span></div>
    <label class="check"><input type="checkbox" data-path="seats.wait" ${seats.wait ? 'checked' : ''}>New companies wait for a free seat</label>
    <div class="sentence"><span>Each partner or operator looks after</span>${field('perOperator', { min: 1, max: 200, int: true, w: 'w120', unit: 'companies', label: 'Companies per person' })}</div>
    <div class="sentence"><label class="check"><input type="checkbox" data-path="autoStaff.on" ${AS.on ? 'checked' : ''}>Hire operators when the team is full, at</label>${field('autoStaff.salary', { value: AS.salary, min: 0, max: 10e6, int: true, w: 'w120', unit: 'SEK', label: 'Salary of an operator hired automatically, SEK a month', disabled: !AS.on })}<span>a month</span></div>
    <p class="note">Overhead covers employer contributions (31.42%), pension and insurance. The investor presentation plans for about 35 seats and 10 to 15 companies a person.</p>`,
    isChanged(['loadPct', 'salaryGrowth', 'seatCap', 'seats', 'perOperator', 'autoStaff']));

  return card(cardHead('Inputs on this page', 'Who the Factory employs and how much room there is. Change one and everything updates.', { menu: false }) + `<div>${partners}${staff}${cap}</div>`, { cls: 'team-inputs' });
}

export default {
  key: 'team', title: 'Team & seats', icon: 'team', desc: 'Who is employed, and do the founders and their hires fit in the seats?',
  render({ W }) {
    if (!state.ex) return loading('Working out the plan');
    return [
      monthTiles(),
      seatsCard(W),
      `<div class="row2">${peopleCostCard()}${capacityCard(W)}</div>`,
      inputsCard(),
    ].join('');
  },
};
