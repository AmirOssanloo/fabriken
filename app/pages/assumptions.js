// Assumptions & method: every input with its value, kind, source and tested range; the profile curves; how the model works;
// the checks that the books balance; and what is left out.
import { state, F, extraDrivers, passMarks } from '../store.js';
import { timeChart, COLORS as C } from '../charts.js';
import { msek, sek, cal, pct, esc, group } from '../format.js';
import { card, cardHead, tag, legend, registerCsv, injectCss, scopeTag } from '../ui.js';
import { PROFILE, baseName, loading } from './common.js';

injectCss('assumptions', `
.asm-t { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 18px; }
.asm-t th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--subtle-foreground); padding: 0 14px 6px 0; border-bottom: 1px solid var(--border); white-space: nowrap; }
.asm-t td { padding: 8px 14px 8px 0; border-bottom: 1px solid var(--border); vertical-align: middle; }
.asm-t tr:last-child td { border-bottom: 0; }
.asm-t th:last-child, .asm-t td:last-child { padding-right: 0; }
.asm-t td.r, .asm-t th.r { text-align: right; font-variant-numeric: tabular-nums; }
.asm-t td.name { font-weight: 500; }
.asm-t td.was { font-weight: 500; }
.asm-t td.same, .asm-t td.nt { color: var(--subtle-foreground); }
.asm-t a.set { color: inherit; text-decoration: none; }
.asm-t a.set:hover { text-decoration: underline; }
.asm-steps { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; }
.asm-step { background: var(--muted); border-radius: var(--radius-lg); padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; }
.asm-step .h { font-size: 13px; line-height: 18px; font-weight: 500; display: flex; gap: 6px; }
.asm-step p { font-size: 13px; line-height: 18px; color: var(--muted-foreground); }
.asm-check { display: flex; align-items: center; gap: 14px; padding: 8px 0; border-top: 1px solid var(--border); font-size: 13px; line-height: 18px; }
.asm-check .badge { flex: none; }
.bdot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; display: inline-block; }
.asm-out { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 18px; }
.asm-out li { display: flex; gap: 8px; }
.asm-out li::before { content: '–'; color: var(--subtle-foreground); }
.asm-head-badge { margin-left: 8px; }
`);

// ---------- helpers
const perMonth = v => `${sek(v)} a month`;
const kSek = v => (v >= 1000 ? group(Math.round(v / 1000)) + 'k' : group(v));
const num = v => String(Math.round(v * 100) / 100);
const PAGE = { overview: 'Overview', cash: 'Cash & runway', companies: 'Companies', team: 'Team & seats', holdings: 'Holdings', investors: 'Investors', founders: 'Founders' };

function oddsSource(S, field) {
  const src = F.sourceOf(S);
  const yc = F.SOURCES.find(s => s.key === 'yc-w19-b2b');
  const counts = s => {
    const n = s.n, ok = Math.round(n * s.success / 100), bo = Math.round(ok * s.breakout / 100), fail = n - ok, nt = Math.round(fail * s.noTraction / 100);
    return field === 'success' ? `${ok} of ${n}` : field === 'breakout' ? `${bo} of ${ok}` : `${nt} of ${fail}`;
  };
  if (!src) return 'Set by hand';
  if (src.key === 'factory') return yc ? `Own estimate. Y Combinator, a US startup programme, had in its winter 2019 group ${counts(yc)}` : 'Own estimate';
  return `${src.name.split(':')[0]}, ${counts(src)}`;
}

// The tested range of a driver, in the words used on the page. null = not tested.
function rangeText(S, key) {
  if (/^x-/.test(key)) { const x = extraDrivers(S).find(e => e.key === key); return x ? `${x.lo.replace(/ (MSEK|seats)$/, '')} to ${x.hi}` : null; }
  const d = F.drivers(S).find(x => x.key === key);
  if (!d) return null;
  const lo = d.lo.label, hi = d.hi.label;
  const apply = side => { const s = JSON.parse(JSON.stringify(Object.assign({}, S, { companies: [] }))); d[side].f(s); return s; };
  switch (key) {
    case 'intake': return `${apply('lo').intake.later} to ${apply('hi').intake.later}`;
    case 'rules': return lo.replace(/late$/, 'later');
    case 'cocost': return `±${Math.abs(parseFloat(lo.replace('−', '-')))}% with other costs`;
    case 'team': return `±${Math.abs(parseFloat(lo.replace('−', '-')))}%`;
    case 'hire': return `${lo.replace(/ ?SEK\/mo/, '')} to ${hi.replace(/ ?SEK\/mo/, '')}`;
    case 'spin': return `${kSek(apply('lo').spin.mrr)} to ${kSek(apply('hi').spin.mrr)}`;
    case 'multiple': { const b = F.BELIEFS.multiple; return `${Math.round(b.lo * 100)}% to ${Math.round(b.hi * 100)}% of each`; }
    case 'growth': return `${lo.replace(' points', '')} to ${hi} a month`;
    case 'spingrowth': return `${lo.replace('/mo', '')} to ${hi.replace('/mo', '')} a month`;
    case 'exit': return `${lo} to ${hi} sold`;
    default: return `${lo} to ${hi}`;
  }
}

function moneyIn(S) {
  const caps = S.capital.filter(c => +c.amount > 0).slice().sort((a, b) => a.month - b.month);
  if (!caps.length) return 'None';
  if (caps.length === 1) return `${msek(caps[0].amount, 0)}${+caps[0].month <= 1 ? ' at once' : ' in ' + cal(S, caps[0].month)}`;
  return caps.map((c, i) => `${i ? 'then ' : ''}${msek(c.amount, 0)}${+c.month <= 1 ? '' : ' in ' + cal(S, c.month)}`).join(', ');
}
function partners(S) {
  const p = S.partners || [];
  if (!p.length) return 'None';
  const same = p.every(x => +x.salary === +p[0].salary);
  return same ? `${p.length} at ${perMonth(p[0].salary)}` : `${p.length}, ${perMonth(p.reduce((s, x) => s + +x.salary, 0))} in all`;
}
function multiples(S) {
  const m = ['strong', 'average', 'weak'].map(k => num(F.multipleOf(S, k)) + '×');
  return `${m[0]}, ${m[1]} and ${m[2]} yearly revenue`;
}
const profPrices = S => ['strong', 'average', 'weak'].map(k => kSek(+S.profiles[k].price)).join(', ') + ' SEK';
const profGrowth = S => ['strong', 'average'].map(k => { const p = S.profiles[k]; return p.tailMode === 'pct' ? `${num(+p.tail)}%` : `+${num(+p.tail)}`; }).join(' and ') + ' a month';

// value(S) gives the text in the Value column; it is also used for the baseline, so a change shows as "Was …"
const ROWS = [
  { label: 'Money in', kind: 'lever', page: 'overview', at: 'capital.0.amount', source: () => 'The partners', range: 'x-capital', value: moneyIn },
  { label: 'New companies a year', kind: 'lever', page: 'overview', at: 'intake.y1', source: () => 'The partners', range: 'intake',
    value: S => (+S.intake.y1 === +S.intake.later ? String(S.intake.later) : `${S.intake.y1} in year one, then ${S.intake.later}`) },
  { label: 'Stop with no customer after', kind: 'lever', page: 'overview', at: 'rules.noCustomer', source: () => 'The partners', value: S => `${S.rules.noCustomer} months` },
  { label: 'Review a company after', kind: 'lever', page: 'companies', at: 'rules.reviewMonth', source: () => 'The partners', range: 'rules', value: S => `${S.rules.reviewMonth} months` },
  { label: 'Revenue bar at the review', kind: 'lever', page: 'overview', at: 'rules.reviewMrr', source: () => 'The partners', value: S => perMonth(S.rules.reviewMrr) },
  { label: 'Companies that succeed', kind: 'belief', page: 'companies', at: 'intake.success', source: S => oddsSource(S, 'success'), range: 'success', value: S => `${num(S.intake.success)}%` },
  { label: 'Breakouts among them', kind: 'belief', page: 'companies', at: 'intake.breakout', source: S => oddsSource(S, 'breakout'), range: 'breakout', value: S => `${num(S.intake.breakout)}%` },
  { label: 'Failures with no customer', kind: 'belief', page: 'companies', at: 'intake.noTraction', source: S => oddsSource(S, 'noTraction'), value: S => `${num(S.intake.noTraction)}%` },
  { label: 'Prices, Breakout, Steady and Weak', kind: 'belief', page: 'companies', at: 'profiles.strong.price', source: () => 'The partners', range: 'price', value: profPrices },
  { label: 'Monthly growth, Breakout and Steady', kind: 'belief', page: 'companies', at: 'profiles.strong.tail', source: () => 'The partners', range: 'growth', value: profGrowth },
  { label: 'Founder salary', kind: 'lever', page: 'companies', at: 'newCompany.salary', source: () => 'The investor presentation', range: 'cocost', value: S => perMonth(S.newCompany.salary) },
  { label: 'Other costs per company', kind: 'lever', page: 'companies', at: 'newCompany.other', source: () => 'The partners', range: 'cocost', value: S => perMonth(S.newCompany.other) },
  { label: 'Revenue per extra hire', kind: 'belief', page: 'companies', at: 'newCompany.hireMrr', source: () => 'The partners', range: 'hire', value: S => perMonth(S.newCompany.hireMrr) },
  { label: 'Spin-off threshold', kind: 'lever', page: 'investors', at: 'spin.mrr', source: () => 'About $1M a year, the usual level for a first large raise', range: 'spin', value: S => perMonth(F.spinOf(S).mrr) },
  { label: 'Partners', kind: 'lever', page: 'team', at: 'partners.0.salary', source: () => 'The investor presentation', range: 'team', value: partners },
  { label: 'Salary overhead', kind: 'belief', page: 'team', at: 'loadPct', source: () => 'Employer contributions 31.42%, pension and insurance', value: S => `${num(S.loadPct)}%` },
  { label: 'Seats for founders and hires', kind: 'lever', page: 'team', at: 'seatCap', source: () => 'The investor presentation', range: 'x-seats', value: S => String(S.seatCap) },
  { label: 'Fixed costs', kind: 'lever', page: 'cash', at: 'fixed.0.amount', source: () => 'The partners', value: S => perMonth(S.fixed.reduce((s, f) => s + (+f.amount || 0), 0)) },
  { label: 'The Factory’s profit share', kind: 'lever', page: 'cash', at: 'factoryShare', source: () => 'The investor presentation', value: S => `${num(S.factoryShare)}%` },
  { label: 'When cash runs short', kind: 'lever', page: 'cash', at: 'response.pauseBelow', source: () => 'The partners',
    value: S => { const r = F.responseOf(S); return `Pause new companies under ${r.pauseBelow} months of costs${r.sell ? ', then sell stakes' : ''}`; } },
  { label: 'Price of stakes when the Factory is closed', kind: 'belief', page: 'investors', at: 'windUp.recover', source: () => 'The partners', value: S => `${num(F.windUpOf(S).recover)}% of their value` },
  { label: 'Value of a company', kind: 'belief', page: 'overview', at: 'val.multiples.strong', source: () => 'The partners', range: 'multiple', value: multiples },
  { label: 'Investors’ share', kind: 'lever', page: 'investors', at: 'investors.preMoney', source: () => 'The investor presentation, slides 15, 19 and 20', value: S => `${Math.round(F.ownOf(S) * 100)}% of the Factory` },
  { label: 'Paying out', kind: 'lever', page: 'investors', at: 'investors.distPct', source: () => 'The investor presentation',
    value: S => { const I = F.investorsOf(S); return `${num(I.distPct)} of 100 kronor, after ${num(I.reserve)} months of costs`; } },
  { label: 'Stake at a spin-off', kind: 'belief', page: 'investors', at: 'spin.own', source: () => 'The investor presentation, slide 15',
    value: S => { const p = F.spinOf(S); return `${num(p.own)}%, then smaller by ${num(p.dilution)}% and ${num(p.later)}% each time the company raises money`; } },
  { label: 'Spin-offs that grow to 10 times their size in the Factory', kind: 'belief', page: 'investors', at: 'spin.tail10', source: () => 'What Y Combinator’s yearly groups show', range: 'tail', value: S => `${num(F.spinOf(S).tail10)}%` },
  { label: 'Growth after a spin-off', kind: 'belief', page: 'investors', at: 'spin.growth', source: () => 'The partners', range: 'spingrowth', value: S => `${num(F.spinOf(S).growth)}% a month` },
  { label: 'Sold or shut down a year', kind: 'belief', page: 'investors', at: 'exit.rate', source: () => 'Y Combinator companies of 20+ people, 2014 to 2017', range: 'exit',
    value: S => { const x = F.exitOf(S); return `${num(x.rate)}% and ${num(x.fail)}%`; } },
  { label: 'A job instead', kind: 'belief', page: 'founders', at: 'founder.altSalary', source: () => 'The partners', value: S => perMonth(S.founder.altSalary) },
  { label: 'Pass marks', kind: 'lever', page: 'overview', at: 'pass.out', source: S => passMarks(S).agreed || 'The simulator’s starting values, not marked as agreed',
    value: S => { const p = passMarks(S).raw; return `Runs out in at most ${num(p.out)}%, ${num(p.cashMonths)} months of costs spare, money back in at least ${num(p.back)}%${+p.cashBack > 0 ? `, and in cash in at least ${num(p.cashBack)}%` : ', no pass mark for cash'}`; } },
  // inputs with a box on a page that were missing from this list
  { label: 'How far ahead the forecast looks', kind: 'lever', page: 'cash', at: 'years', source: () => 'No source recorded', value: S => `${S.years} years` },
  { label: 'Years that new companies keep starting', kind: 'lever', page: 'companies', at: 'intake.years', source: () => 'No source recorded', value: S => `${S.intake.years} years` },
  { label: 'Founders in a new company', kind: 'lever', page: 'companies', at: 'newCompany.people', source: () => 'No source recorded', value: S => String(S.newCompany.people) },
  { label: 'How much luck changes a company’s size', kind: 'belief', page: 'companies', at: 'intake.spread', source: () => 'No source recorded', value: S => `${num(+S.intake.spread || 0)}%` },
  { label: 'How unsure the success rate is', kind: 'belief', page: 'companies', at: 'intake.shared', source: () => 'No source recorded', value: S => `${num(+S.intake.shared || 0)}%` },
  { label: 'Months a stopped company still costs money', kind: 'lever', page: 'companies', at: 'rules.windDown', source: () => 'No source recorded', value: S => `${+S.rules.windDown || 0}` },
  { label: 'Companies one partner or operator looks after', kind: 'lever', page: 'team', at: 'perOperator', source: () => 'The investor presentation', range: 'x-team', value: S => String(S.perOperator) },
  { label: 'Operators hired when the team is full', kind: 'lever', page: 'team', at: 'autoStaff.salary', source: () => 'No source recorded',
    value: S => { const a = Object.assign({ on: false, salary: 0 }, S.autoStaff); return a.on ? `Yes, at ${perMonth(a.salary)}` : 'No'; } },
  { label: 'Salaries rise', kind: 'belief', page: 'team', at: 'salaryGrowth', source: () => 'No source recorded', value: S => `${num(+S.salaryGrowth || 0)}% a year above prices` },
  { label: 'Cost of each person over the seats', kind: 'lever', page: 'team', at: 'seats.extra', source: () => 'No source recorded',
    value: S => { const e = Object.assign({ extra: 0, wait: false }, S.seats); return `${perMonth(e.extra)}${e.wait ? ', and new companies wait for a seat' : ''}`; } },
  { label: 'More money later', kind: 'lever', page: 'investors', at: 'raise.on', source: () => 'No source recorded',
    value: S => { const r = F.raiseOf(S); return r.on ? `When cash covers under ${num(r.trigger)} months, raise ${num(r.months)} months of costs at ${num(r.premium)}% of the Factory’s value` : 'None'; } },
  { label: 'Share of sale money paid out', kind: 'lever', page: 'investors', at: 'exit.payout', source: () => 'No source recorded', value: S => `${num(F.exitOf(S).payout)}%` },
  { label: 'Value of a company with no revenue yet', kind: 'belief', page: 'holdings', at: 'val.preRevenue', source: () => 'No source recorded', value: S => sek(S.val.preRevenue) },
  { label: 'The Factory’s share while a company is inside', kind: 'lever', page: 'holdings', at: 'val.own', source: () => 'No source recorded', value: S => `${num(+S.val.own || 0)}%` },
];

function rowData(S, B) {
  return ROWS.map(r => {
    let v = '', b = '';
    try { v = r.value(S); } catch (e) { v = '–'; }
    try { b = B ? r.value(B) : v; } catch (e) { b = v; }
    return { r, value: v, kind: r.kind, page: PAGE[r.page], source: r.source(S), range: r.range ? rangeText(S, r.range) : null, was: b !== v ? b : null };
  });
}

function registerCard() {
  const S = state.S, rows = rowData(S, state.baseS), bn = baseName();
  const body = rows.map(d => `<tr><td class="name">${esc(d.r.label)}</td><td>${esc(d.value)}</td><td>${tag(d.kind)}</td>
    <td><a class="set" href="#/${d.r.page}${d.r.at ? '?at=' + d.r.at : ''}">${esc(d.page)}</a></td><td>${esc(d.source)}</td>
    <td class="${d.range ? '' : 'nt'}">${esc(d.range || 'Not tested')}</td><td class="${d.was ? 'was' : 'same'}">${d.was ? 'Was ' + esc(d.was) : 'Same'}</td></tr>`).join('');
  return card(cardHead('Every input', 'Value, kind, where it is set, where it comes from, and the range tested on Risk & sensitivity.',
    { tip: 'A lever is a decision the partners make. A belief is something the market decides. Beliefs with a range are drawn inside it in every future, and every tested range is run at both ends on Risk & sensitivity.' }) +
    `<table class="asm-t"><colgroup><col style="width:200px"><col style="width:204px"><col style="width:84px"><col style="width:134px"><col style="width:172px"><col style="width:144px"><col></colgroup>
    <thead><tr><th>Input</th><th>Value</th><th>Kind</th><th>Set on</th><th>Source</th><th>Range tested</th><th>Against the ${esc(bn)}</th></tr></thead><tbody>${body}</tbody></table>`,
  { csv: 'asm-inputs' });
}
registerCsv('asm-inputs', () => [['Input', 'Value', 'Kind', 'Set on', 'Source', 'Range tested', 'Against the ' + baseName()],
  ...rowData(state.S, state.baseS).map(d => [d.r.label, d.value, d.kind === 'belief' ? 'Belief' : 'Lever', d.page, d.source, d.range || 'Not tested', d.was ? 'Was ' + d.was : 'Same'])]);

// ---------- profile curves
const CURVE_MONTHS = 36;
const PK = ['strong', 'average', 'weak', 'none'];
function curves(S) { const out = {}; PK.forEach(k => { out[k] = F.customersOf(F.profileValues(S.profiles[k]), CURVE_MONTHS); }); return out; }
function profileRows(S) {
  return PK.map(k => {
    const p = F.profileValues(S.profiles[k]), cu = F.customersOf(p, 24);
    const first = cu.findIndex((v, i) => i > 0 && v > 0);
    const rev24 = F.earnings(p, cu[24]).revenue;
    return { k, label: PROFILE[k].label, first: first > 0 ? first : null, m12: cu[12], m24: cu[24],
      tail: p.curve.length ? (p.tailMode === 'pct' ? `${num(+p.tail)}% a month` : `${num(+p.tail)} a month`) : '–',
      churn: p.curve.length ? `${num(+p.churn)}%` : '–', cap: +p.maxUsers > 0 ? group(p.maxUsers) : 'None', price: +p.price, pay: +p.payShare, margin: +p.margin, rev24 };
  });
}
function profilesCard(W) {
  const S = state.S, cu = curves(S), rows = profileRows(S);
  const fmtN = v => (v >= 10 ? group(v) : num(Math.round(v * 10) / 10));
  const cats = Array.from({ length: CURVE_MONTHS }, (_, i) => String(i + 1));
  const chart = timeChart({
    id: 'asm-curves', w: W.full, h: 220, cats, yUnit: 'Customers', yFmt: v => group(v), label: 'Customers by company month for each profile',
    layers: ['weak', 'average', 'strong'].map(k => ({ type: 'line', values: cu[k].slice(1), color: k === 'weak' ? '#a9cdf6' : PROFILE[k].color, width: 1.8 })),
    hover: i => `<div class="tt-title">Company month ${i + 1}</div>${['strong', 'average', 'weak'].map(k => `<div>${PROFILE[k].label} ${fmtN(cu[k][i + 1])} customers</div>`).join('')}<div class="tt-muted">No customer stays at 0</div>`,
  });
  const body = rows.map(r => `<tr><td class="name"><span class="hstack"><span class="swatch" style="background:${PROFILE[r.k].color};${r.k === 'none' ? 'border:1px solid #d4d4d8' : ''}"></span>${r.label}</span></td>
    <td class="r">${r.first ? 'Month ' + r.first : 'Never'}</td><td class="r">${fmtN(r.m12)}</td><td class="r">${fmtN(r.m24)}</td><td>${r.tail}</td><td class="r">${r.churn}</td><td class="r">${r.cap}</td>
    <td class="r">${sek(r.price)}</td><td class="r">${num(r.pay)}%</td><td class="r">${num(r.margin)}%</td><td class="r">${sek(r.rev24)}</td></tr>`).join('');
  return card(cardHead('Profile curves', 'The customers a company of each profile wins in its first three years, before luck makes it bigger or smaller.',
    { tip: 'Customers follow straight lines between the milestones, then grow by the rule after the curve, less the customers who leave each month, up to the most customers it can reach. Revenue is paying customers times the price. Each company draws its own luck and timing around its profile.' }) +
    chart + legend(['strong', 'average', 'weak', 'none'].map(k => ({ label: PROFILE[k].label, color: k === 'weak' ? '#a9cdf6' : PROFILE[k].color }))) +
    `<table class="asm-t" style="margin-top:8px"><thead><tr><th>Profile</th><th class="r">First customer</th><th class="r">Customers, month 12</th><th class="r">Month 24</th><th>After the curve</th><th class="r">Customers leaving a month</th><th class="r">Most customers</th><th class="r">Price a month</th><th class="r">Paying</th><th class="r">Margin</th><th class="r">Revenue, month 24</th></tr></thead><tbody>${body}</tbody></table>`,
  { csv: 'asm-profiles' });
}
registerCsv('asm-profiles', () => {
  const S = state.S, cu = curves(S);
  return [['Company month', ...PK.map(k => PROFILE[k].label + ' customers')], ...Array.from({ length: CURVE_MONTHS }, (_, i) => [i + 1, ...PK.map(k => cu[k][i + 1])])];
});

// ---------- method
function methodCard() {
  const n = state.n === 2500 ? '2 500' : '500';
  const steps = [
    ['Companies', 'Each new company draws an outcome from the odds. Breakout, steady, weak or no customer. Then luck makes it bigger or smaller, and earlier or later. Its customers, prices and costs follow its profile month by month.'],
    ['The Factory’s books', 'Every month adds up the team, fixed costs and the companies’ costs, against their gross profit. Companies below the bar at the review are stopped. Companies above the spin-off threshold leave, and the Factory keeps a stake.'],
    ['Many futures', `The same plan is run ${n} times with new draws, and with the odds themselves drawn around the estimate. Headline numbers are the typical future and the range 8 in 10 fall in. The example future is the one closest to typical on the cash paid back to investors.`],
    ['Values', 'A company is worth a multiple of its yearly revenue. Stakes are paper value until a company is sold. Investors’ multiple is cash back plus their share of the Factory’s cash and stakes, divided by the money they put in.'],
  ];
  return card(cardHead('How it is worked out', 'The model in four steps.', { menu: false }) +
    `<div class="asm-steps">${steps.map(([h, p], i) => `<div class="asm-step"><span class="h"><span>${i + 1}</span><span>${h}</span></span><p>${p}</p></div>`).join('')}</div>`);
}

// ---------- checks: the engine's checks on the example future, in plain words
function checkText(c, R) {
  const S = R.S, sm = R.summary, t = c.text;
  const nums = [...t.matchAll(/\(([−-]?[\d,.]+) SEK/g)].map(m => msek(+m[1].replace(/,/g, '').replace('−', '-')));
  const errs = (t.match(/\((\d+) (errors|gaps)\)/) || [])[1];
  const tail = errs ? `. ${errs} ${/gaps/.test(t) ? 'gaps' : 'errors'}` : '';
  if (/^Cash in the last month/.test(t)) return `Cash at the end, ${nums[0]}, equals all money in and earned less all money out, ${nums[1]}`;
  if (/^The factory ran out of money/.test(t)) return `The Factory runs out of money in ${cal(S, sm.woundUpAt)}. Stakes are sold for ${msek(sm.totals.liquidation)}, ${msek(sm.totals.windUp)} is left for the owners, and nothing happens on its books afterwards`;
  if (/^Owed to the cap table/.test(t)) return `Owed to the owners, ${nums[0]}, equals what is paid, ${nums[1]}, plus what is still owed, ${nums[2]}`;
  if (/^Company contribution/.test(t)) return `Company contribution added up company by company, ${nums[0]}, equals the monthly totals, ${nums[1]}`;
  if (/^Founders/.test(t)) return `Founders’ share, ${nums[0]}, equals ${100 - S.factoryShare}% of all positive company results, ${nums[1]}`;
  if (/^Equity deals/.test(t)) return `Outside companies get no more funding, and for no longer, than agreed. ${nums[0]} in all${tail}`;
  if (/^No costs for a company/.test(t)) return `No costs for a company after it has been wound down${tail}`;
  if (/^Every company has exactly/.test(t)) return `Every company has exactly one state each month from start to end${tail}`;
  if (/^Money from sold stakes/.test(t)) return `Money from sold stakes company by company, ${nums[0]}, equals the monthly totals, ${nums[1]}`;
  if (/stake in a spun-off company never grows/.test(t)) return `The Factory’s stake in a spun-off company never grows, it only shrinks when the company raises money${tail}`;
  if (/^Follow-on rounds/.test(t)) {
    const r = sm.raises;
    if (!r.length) return 'No later raises, so earlier owners keep 100%';
    const kept = r.reduce((a, x) => a * (1 - x.sold), 1);
    return `${r.length} later ${r.length === 1 ? 'raise' : 'raises'}, ${msek(sm.raised)} in all. Earlier owners keep ${Math.round(kept * 1000) / 10}%`;
  }
  if (/^All capital/.test(t)) return `All capital within the ${S.years} years is counted, ${nums[0]}`;
  return t;
}
function checksCard() {
  const ex = state.ex;
  const head = cardHead('Checks', 'Tests that the books balance, run on every change. Each shows its two figures.',
    { extra: scopeTag(false), tip: 'The checks run on the example future each time the plan changes. A failed check means the numbers on the other pages cannot be trusted.' });
  if (!ex) return card(head + loading('Working out the plan'));
  const list = F.checks(ex.R);
  return card(head + `<div>${list.map(c => `<div class="asm-check"><span class="badge ${c.ok ? 'success' : 'danger'}"><span class="bdot"></span>${c.ok ? 'Passes' : 'Fails'}</span><span>${esc(checkText(c, ex.R))}</span></div>`).join('')}</div>`, { csv: 'asm-checks' });
}
registerCsv('asm-checks', () => [['Result', 'Check', 'Engine text'], ...F.checks(state.ex.R).map(c => [c.ok ? 'Passes' : 'Fails', checkText(c, state.ex.R), c.text])]);

function notInModel() {
  const items = ['Selling shares in the Factory to new owners', 'Investors putting more money into the spin-offs when those raise', 'Costs of selling a company',
    'A discount for stakes that are hard to sell', 'Inflation', 'Currency changes', 'Tax'];
  return card(cardHead('Not in the model', 'Left out on purpose. Each would move the numbers.', { menu: false }) + `<ul class="asm-out">${items.map(i => `<li>${i}</li>`).join('')}</ul>`);
}

export default {
  key: 'assumptions', title: 'Assumptions & method', icon: 'assumptions', desc: 'What goes into the model, where each input is set, and how the numbers are worked out.',
  render({ W }) {
    return [registerCard(), profilesCard(W), methodCard(), checksCard(), notInModel()].join('');
  },
};
