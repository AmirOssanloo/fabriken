// Builds the text an AI agent can read: app/for-agents.md, app/for-agents.html, llms.txt, and the same text inside app/index.html
// (shown only to readers that do not run scripts).  Run: node data/build_agents.js   It takes about five minutes.
//
// Why: the simulator draws its pages in the browser, so a program that only fetches the page's text sees an empty page.
// This writes everything the pages show for the plan the simulator opens with, worked out by the same engine with the same draws.
// Run it again after any change to the engine, to a built-in plan, or to the rules in app/store.js that are copied below.
const fs = require('fs'), path = require('path'), F = require('../engine.js');
const ROOT = path.join(__dirname, '..'), N = 500, SN = 200;
const log = t => process.stderr.write(t + '\n');

// ---------- formats, as on the pages
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const cal = (S, m) => { const i = (S.startMonth - 1) + (m - 1); return `${MONTHS[i % 12]} ${S.startYear + Math.floor(i / 12)}`; };
const grp = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const sek = v => `${grp(v)} SEK`;
const msek = (v, d = 1) => `${(v / 1e6).toFixed(d).replace('-', '−')} MSEK`;
const pct = v => `${Math.round(v * 100)}%`;
const mult = v => `${v.toFixed(2)}×`;
const spare = v => (v < 0 ? `${msek(-v)} short` : `${msek(v)} spare`);
const clone = o => JSON.parse(JSON.stringify(o));
const kind = k => (k === 'belief' ? 'You assume' : 'You decide');

// ---------- rules the pages apply on top of the engine (copied from app/store.js; keep the two in step)
const passMarks = S => { const n = F.needs(S), P = Object.assign({ out: 10, cashMonths: 12, back: 80, cashBack: 0, agreed: '' }, S.pass);
  return { out: P.out / 100, cash: P.cashMonths * n.base, back: P.back / 100, cashBack: +P.cashBack > 0 ? P.cashBack / 100 : 0, agreed: String(P.agreed || '').trim(), raw: P }; };
const coversCostsAt = (fut, S) => { const m = fut.breakEven[1], H = S.years * 12; return fut.pNeverProfit >= 0.5 || !m || !isFinite(m) || m >= H ? 0 : m; };
function typicalK(rows) {
  const n = rows.length, gone = rows.filter(r => r.woundUp).length * 2 > n;
  const rank = key => { const m = new Map(); rows.slice().sort((a, b) => a[key] - b[key]).forEach((r, i) => m.set(r.k, n > 1 ? i / (n - 1) : 0.5)); return m; };
  const rd = rank('dpi'), rt = rank('tvpi'), rc = rank('minCash');
  let best = 0, least = Infinity;
  for (const r of rows) { if (!!r.woundUp !== gone) continue; const d = Math.abs(rd.get(r.k) - 0.5) + 0.5 * Math.abs(rt.get(r.k) - 0.5) + 0.5 * Math.abs(rc.get(r.k) - 0.5); if (d < least) { least = d; best = r.k; } }
  return best;
}
const DRIVER_NAMES = { tail: 'Spin-offs that grow to 10 times their size in the Factory', growth: 'Monthly growth, Breakout and Steady',
  spingrowth: 'Growth after leaving the Factory', premium: 'Price when more money is raised later', exit: 'Spin-offs sold a year' };
const futuresOf = (S, n = N) => { const rows = F.futureRows(S, 1, n, { light: true }), fut = F.summarise(S, rows); fut.exK = typicalK(rows); return fut; };
const withIntake = (S, f) => { const s = clone(S); f(s); s.companies = F.generateCompanies(Object.assign({}, s, { companies: (s.companies || []).filter(c => c.keep) })); return s; };

// ---------- markdown helpers
const out = [];
const P = (...t) => out.push(t.join(' '), '');
const H2 = t => out.push('## ' + t, '');
const H3 = t => out.push('### ' + t, '');
const UL = items => { items.forEach(i => out.push('- ' + i)); out.push(''); };
const TABLE = (head, rows) => { out.push('| ' + head.join(' | ') + ' |', '| ' + head.map(() => '---').join(' | ') + ' |'); rows.forEach(r => out.push('| ' + r.map(c => String(c).replace(/\|/g, '/')).join(' | ') + ' |')); out.push(''); };

// ---------- the opening plan
const S = F.planOf('deck'), H = S.years * 12, PM = passMarks(S), I = S.intake, total = F.capitalOf(S), needs = F.needs(S), mix = F.outcomeMix(I);
const today = new Date().toISOString().slice(0, 10);
log('The opening plan across 500 futures');
const fut = futuresOf(S), inv = fut.inv, be = coversCostsAt(fut, S);
const headline = f => ({ out: f.pWoundUp, low: f.minCash[1], lowBad: f.minCash[0], back: f.inv.pTvpi[1], tv: f.inv.tvpi, dpi: f.inv.dpi[1], cashBack: f.inv.pDpi[1], paused: f.pPaused, short: f.pCashOut, skipped: f.skipped[1] });
const row5 = (name, h) => [name, pct(h.out), spare(h.low), pct(h.back), mult(h.dpi), pct(h.cashBack)];

const marks = [
  ['The money runs out', `in ${pct(fut.pWoundUp)} of futures`, `at most ${pct(PM.out)}`, fut.pWoundUp <= PM.out],
  ['Lowest cash, before stake sales', `${spare(fut.minCash[1])} in the typical future`, `at least ${msek(PM.cash, 0)} spare`, fut.minCash[1] >= PM.cash],
  ['Investors get their money back, counting paper', `in ${pct(inv.pTvpi[1])} of futures`, `at least ${pct(PM.back)}`, inv.pTvpi[1] >= PM.back],
];
const fails = marks.filter(m => !m[3]).length, words = ['none', 'one', 'two', 'all three'];

out.push('# Factory economics: everything on these pages, as text', '');
P(`Worked out on ${today} by the simulator's own engine. This text is for AI agents and for anyone who wants the content of the simulator without opening it.`,
  'It covers the plan the simulator opens with. The live pages are at `index.html` in this folder and need a browser that runs scripts.');

H2('1. If you are an AI agent, read this first');
UL([
  '**What this is.** "Factory economics" is a simulator for a company called the Factory. The Factory raises money from investors, starts many small software companies, pays their costs while they look for customers, and keeps a share of each. The simulator asks one question: does this plan survive, and does it pay the investors back?',
  '**Who is asking you.** Most likely a partner in the Factory, or someone they have shown it to. Assume no background in finance. Answer in everyday words, give the number, and say what it means for them.',
  '**Nothing here has happened.** Every figure is the result of playing the plan forward with made-up luck. There are no real sales or real customers in it. Two companies carry real names (Andrum and ArcadeForge), and their numbers are plans too.',
  `**You are reading a snapshot.** These figures are for the plan the simulator opens with, on ${today}. If the person has changed a number in their own browser, you cannot see it. Ask them to read you the five numbers at the top of the page, or to press "Save file" and give you the file.`,
  '**Use the words in section 4.** The pages use a small set of words in a fixed way ("future", "typical future", "example future", "pass mark", "stake", "paper"). Keep to them, and explain each the first time you use it.',
  '**Say how sure a figure is.** Shares such as "18% of futures" come from 500 plays and can move a point or two by chance. Figures marked "200 futures" can move a few points. Do not read meaning into a one-point difference.',
  '**If the answer is not in this text, say so.** Do not fill gaps with general knowledge about start-up funds and present it as what the simulator says.',
]);

H2('2. The short answer');
P(`**The plan the simulator opens with fails ${words[fails]} of its three pass marks.** It raises ${msek(total, 0)}, starts ${I.later} new companies a year for ${S.years} years, and is judged like this:`);
TABLE(['Pass mark', 'Result', 'Limit', 'Verdict'], marks.map(m => [m[0], m[1], m[2], m[3] ? 'Passes' : 'Fails']).concat([['Investors get their money back in cash alone', `in ${pct(inv.pDpi[1])} of futures`, 'no limit set', 'Not judged']]));
UL([
  `**The money runs out in about one future in ${Math.round(1 / fut.pWoundUp)}.** When that happens the Factory is closed and what it owns is sold at ${F.windUpOf(S).recover}% of its value.`,
  `**Investors mostly end with paper, not cash.** They put in ${msek(total, 0)}. In the typical future they get ${msek(inv.back[1], 0)} back in cash over ${S.years} years (${mult(inv.dpi[1])}) and hold a share worth ${msek(inv.paper[1], 0)} on paper. Paper is the price the simulator puts on companies nobody has bought.`,
  `**The one pass is narrow.** Money back in ${pct(inv.pTvpi[1])} of futures against a limit of ${pct(PM.back)}, and only when paper is counted. In cash alone it is ${pct(inv.pDpi[1])}.`,
  `**The result already counts on the Factory holding back.** New companies are paused at some point in ${pct(fut.pPaused)} of futures, and ${Math.round(fut.skipped[1])} of the ${S.companies.length} planned never start in the typical future. In ${pct(fut.pCashOut)} of futures the money raised stops covering the costs, and the Factory then sells stakes cheaply or is closed.`,
  `**The Factory's income from its companies ${be ? `first covers its costs for good in ${cal(S, be)} in the typical future` : `never covers its costs within the ${S.years} years in ${pct(fut.pNeverProfit)} of futures, so the typical future does not get there`}.**`,
]);
P('Sections 6 and 7 show what would change this. Section 9 shows a second built-in plan that meets one more pass mark.');

H2('3. The Factory and its plan, in plain words');
P('The Factory is a company that builds companies. Its partners pick ideas, put one founder on each, and pay that founder a salary and the running costs until the company either earns its keep or is stopped.');
out.push('```',
  'Investors put in money',
  '        |',
  '        v',
  'The Factory starts a new company (one founder, a salary, running costs)',
  '        |',
  '        +--> no customer after ' + S.rules.noCustomer + ' months ........ stopped',
  '        +--> under ' + grp(S.rules.reviewMrr) + ' SEK a month at month ' + S.rules.reviewMonth + ' ... stopped',
  '        +--> earns, stays inside ................ the Factory gets ' + S.factoryShare + '% of its profit',
  '        +--> reaches ' + grp(F.spinOf(S).mrr) + ' SEK a month ....... leaves as its own company ("spin-off"),',
  '                                                 the Factory keeps ' + F.spinOf(S).own + '% of it',
  '                    |',
  '                    +--> sold later ............ the Factory\'s share becomes cash',
  '                    +--> shut down ............. worth nothing',
  '```', '');
UL([
  `**Money in.** ${S.capital.map(c => `${msek(c.amount, 0)} in ${cal(S, c.month)}`).join(' and ')}. Nothing more is raised later in this plan. Investors own ${(F.ownOf(S) * 100).toFixed(1)}% of the Factory, which is valued at ${msek(F.investorsOf(S).preMoney, 0)} before their money comes in.`,
  `**The team.** ${S.partners.length} partners at ${sek(S.partners[0].salary)} a month each, plus ${S.loadPct}% on top for employer costs. Fixed costs are ${sek(needs.fixed)} a month. The Factory's own costs are about ${sek(needs.base)} a month once all partners have started, which is ${msek(needs.base * 12, 0)} a year.`,
  `**A new company costs** ${sek(needs.perCo)} a month: one founder at ${sek(S.newCompany.salary)}, the same ${S.loadPct}% on top, and ${sek(S.newCompany.other)} in other costs. A company adds a hire for every ${sek(S.newCompany.hireMrr)} of monthly revenue.`,
  `**The odds.** Of every 100 companies started, ${I.success} succeed. Of those that succeed, ${I.breakout}% break out and grow fast. Of those that fail, ${I.noTraction}% never get a customer. That gives, of 100 companies: ${Math.round(mix.strong * 100)} breakouts, ${Math.round(mix.average * 100)} steady, ${Math.round(mix.weak * 100)} weak and ${100 - Math.round(mix.strong * 100) - Math.round(mix.average * 100) - Math.round(mix.weak * 100)} with no customer. These odds are the partners' own judgement, not a count.`,
  `**When cash runs short.** First the Factory stops starting new companies, when cash covers fewer than ${F.responseOf(S).pauseBelow} months of recent losses. If the bank still cannot pay, it sells part of its stakes in spun-off companies at ${F.windUpOf(S).recover}% of their value, enough for the gap and ${F.responseOf(S).sellFor} more months. If nothing is left to sell, the Factory is closed.`,
  `**Paying the owners.** Once a year the Factory pays out ${F.investorsOf(S).distPct} of every 100 kronor of company profit it has received, and ${F.exitOf(S).payout}% of the money from selling a company, but only from cash above ${F.investorsOf(S).reserve} months of its own costs. Investors get their share of each payout.`,
]);

H2('4. Words explained');
TABLE(['Word', 'What it means on these pages'], [
  ['The Factory', 'The company that starts the companies. Also called "the studio" in older notes.'],
  ['Plan', 'The set of numbers being tested: money raised, companies started a year, the team, and the rules for stopping a company.'],
  ['Investor presentation plan', `The plan the simulator opens with: ${msek(total, 0)} raised, ${I.later} companies a year. The numbers come from the Factory's presentation to investors. Older text calls it the "Deck plan".`],
  ['Custom plan', 'The second built-in plan: 60 MSEK at the start and 50 MSEK two years later, 10 companies a year.'],
  ['Odds', 'How the companies turn out: how many succeed, how many of those break out, and how many failures never get a customer.'],
  ['Future', `One play of the ${S.years} years with its own luck: which companies win customers, which are stopped, which are sold. The simulator plays ${N} of them.`],
  ['Typical future', 'The one in the middle. Half of the futures are better and half are worse. Used for every "typical" figure.'],
  ['Example future', 'One single future followed month by month, so that individual companies and months can be shown. It is picked to be close to typical on the cash paid back to investors. Cards that show it carry the tag "Example future".'],
  ['All futures', 'A tag on cards whose figures count all 500 futures together.'],
  ['8 in 10', 'The range that eight futures in ten fall inside. One in ten is below it and one in ten above.'],
  ['Pass mark', 'A limit a plan should stay inside to be worth backing. There are three, and a fourth for cash can be switched on.'],
  ['You decide', 'A number the partners choose, such as how many companies to start.'],
  ['You assume', 'A belief about the world that nobody controls, such as how many companies succeed.'],
  ['MSEK', 'Million Swedish kronor. SEK is Swedish kronor.'],
  ['×, multiple', 'Times the money put in. 2× means two kronor back for every krona put in. Below 1× means a loss.'],
  ['Stake', 'The share the Factory owns in a company.'],
  ['Paper, paper value', 'What a stake would be worth at an assumed price. It is not money until the company is sold.'],
  ['Cash back', 'Money that has really been paid to investors.'],
  ['Runs out of money', 'The Factory cannot pay its bills and has nothing left to sell. It is closed and its stakes are sold at half value.'],
  ['Lowest cash, before stake sales', 'How low cash would go if the Factory sold no stakes and raised no new money. New companies are still paused when cash runs short. "Short" means below zero. It is not a bank balance, and it is not the extra money the plan needs.'],
  ['Stakes sold to cover a shortfall', 'A forced sale. When the bank cannot pay the month\'s bills, the Factory sells part of what it owns in spun-off companies, at half its value, to keep going.'],
  ['Runway', 'How many months the cash in the bank lasts at the current monthly loss.'],
  ['Spin-off', 'A company that has grown large enough to leave the Factory and run on its own. The Factory keeps a stake in it.'],
  ['Inside', 'A company still run within the Factory, before a spin-off.'],
  ['Stopped', 'A company the Factory has closed because it failed one of the two stop rules.'],
  ['Review', `The check in a company's month ${S.rules.reviewMonth}. Below ${sek(S.rules.reviewMrr)} a month in revenue, it is stopped.`],
  ['Profile', 'One of four kinds of company the simulator draws: Breakout, Steady, Weak and No customer. Each has its own growth, price and ceiling. Older text says Strong and Average for Breakout and Steady.'],
  ['Seat', 'A place in the office for one person working in a company. Each person over the seats costs extra.'],
  ['Operator', 'A member of the Factory\'s own team who looks after companies. Each partner or operator can look after a set number at a time.'],
  ['Owners', 'Everyone who owns part of the Factory: the investors and the partners.'],
  ['Points', 'Percentage points. From 18% to 8% is 10 points.'],
  ['Real', 'A tag on the two companies that exist outside the simulator, Andrum and ArcadeForge. Their figures are still plans.'],
  ['Outside company', 'A company the Factory funds for a share but did not start itself. Andrum and ArcadeForge are these.'],
  ['On the Factory\'s books', 'Revenue of the companies still inside. Revenue of spun-off companies is not the Factory\'s.'],
  ['Income from companies', 'What the customers of the inside companies pay, less the direct cost of serving them.'],
  ['Factory covers its costs', 'The month from which the Factory\'s income from its companies covers its costs and keeps doing so. "Never" means half the futures or more do not get there.'],
]);

// ---------- what the result leans on
log('What the result leans on: seven more runs of 500 futures');
const base = headline(fut);
const variants = [
  ['The plan as it opens', base],
  ['New companies are never paused, so all ' + I.later + ' start every year', headline(futuresOf(Object.assign(clone(S), { response: Object.assign({}, S.response, { pauseBelow: 0 }) })))],
  ['Stakes cannot be sold when cash is short', headline(futuresOf(Object.assign(clone(S), { response: Object.assign({}, S.response, { sell: false }) })))],
  [`Only ${I.success - 10}% of companies succeed, not ${I.success}%`, headline(futuresOf(withIntake(S, s => { s.intake.success = I.success - 10; })))],
  [`${Math.round(total * 1.25 / 1e6)} MSEK is raised, not ${Math.round(total / 1e6)}`, headline(futuresOf(Object.assign(clone(S), { capital: S.capital.map(c => Object.assign({}, c, { amount: c.amount * 1.25 })) })))],
  [`${Math.round(total * 1.5 / 1e6)} MSEK is raised`, headline(futuresOf(Object.assign(clone(S), { capital: S.capital.map(c => Object.assign({}, c, { amount: c.amount * 1.5 })) })))],
  ['12 new companies a year, not ' + I.later, headline(futuresOf(withIntake(S, s => { s.intake.y1 = 12; s.intake.later = 12; })))],
];
H2('5. The five headline numbers');
P('These five sit at the top of every page. The values are for the opening plan.');
TABLE(['Number', 'Value', 'What it tells you'], [
  ['Runs out of money', `${pct(fut.pWoundUp)} of futures. Pass mark at most ${pct(PM.out)}`, `In ${Math.round(fut.pWoundUp * N)} of ${N} futures the Factory is closed. ${fut.woundUpAt && fut.woundUpAt[1] ? `When it happens it is typically in ${cal(S, Math.round(fut.woundUpAt[1]))}.` : ''}`],
  ['Lowest cash, before stake sales', `${spare(fut.minCash[1])} in the typical future. Pass mark at least ${msek(PM.cash, 0)} spare`, `One future in ten is ${spare(fut.minCash[0])}. The pass mark is ${PM.raw.cashMonths} months of the Factory's own costs.`],
  ["Investors' multiple, with paper", `${mult(inv.tvpi[0])} to ${mult(inv.tvpi[2])} in 8 futures of 10, typical ${mult(inv.tvpi[1])}`, `Cash paid out plus the paper value of what is not sold, per krona put in. Money back in ${pct(inv.pTvpi[1])} of futures, pass mark ${pct(PM.back)}.`],
  ['Cash back to investors', `${mult(inv.dpi[1])} after ${S.years} years, typical`, `Cash only. All of it back in ${pct(inv.pDpi[1])} of futures. No pass mark is set for cash.`],
  ['Factory covers its costs', be ? `${cal(S, be)}, typical` : 'Never, typical', `Never in ${pct(fut.pNeverProfit)} of futures.`],
]);
P(`**Who set the pass marks.** ${PM.agreed ? `They were agreed by ${PM.agreed}.` : 'They are the simulator\'s starting values and are not marked as agreed by anyone.'} They can be changed at the bottom of the Overview page, under "Pass marks". A fourth pass mark, for money back in cash alone, is there too and starts switched off.`);

H2('6. What the result leans on');
P('The same plan with one thing changed each time, across 500 futures.');
TABLE(['If', 'Money runs out', 'Lowest cash, before stake sales', 'Money back, counting paper', 'Cash back, typical', 'All money back in cash'], variants.map(([n, h]) => row5(n, h)));
UL([
  `**The plan carried out in full is far shorter of money than the headline says.** The headline figure of ${spare(base.low)} is worked out with new companies paused whenever cash is short. With no pausing it is ${spare(variants[1][1].low)}.`,
  `**The ${pct(base.out)} leans on always finding a buyer.** If stakes cannot be sold at short notice, the money runs out in ${pct(variants[2][1].out)} of futures.`,
  '**More money helps a lot, fewer companies helps too.** See the next section for how much money is enough.',
]);

// ---------- what decides the result
log('What decides the result: about eighty runs of 200 futures');
const sens = F.sensitivity(S, SN);
const extra = (label, lo, hi, flo, fhi) => { const run = f => { const s = clone(S); f(s); return F.sensitivityOf(s, null, SN); }; return { label, kind: 'lever', lo: Object.assign({ label: lo }, run(flo)), hi: Object.assign({ label: hi }, run(fhi)) }; };
const rowsS = sens.rows.map(r => Object.assign({}, r, { label: DRIVER_NAMES[r.key] || r.label })).concat([
  extra('Money raised', msek(total * 0.75, 0), msek(total * 1.25, 0), s => s.capital.forEach(c => { c.amount *= 0.75; }), s => s.capital.forEach(c => { c.amount *= 1.25; })),
  extra('Seats in the office', `${Math.round(S.seatCap / 2)} seats`, `${S.seatCap * 2} seats`, s => { s.seatCap = Math.round(S.seatCap / 2); }, s => { s.seatCap = S.seatCap * 2; }),
  extra('Companies one partner or operator looks after', String(Math.round(S.perOperator / 2)), String(S.perOperator * 2), s => { s.perOperator = Math.round(S.perOperator / 2); }, s => { s.perOperator = S.perOperator * 2; }),
]).sort((a, b) => Math.abs(b.hi.pWoundUp - b.lo.pWoundUp) - Math.abs(a.hi.pWoundUp - a.lo.pWoundUp));
H2('7. What decides the result');
P(`Each assumption is set to the low end and the high end of a tested range while everything else stays as set. Each test uses ${SN} futures, so close rows can swap places. With everything as set these ${SN} futures give ${pct(sens.base.pWoundUp)} running out and a typical multiple of ${mult(sens.base.tvpi)}, a little different from the 500-future figures above. Longest swing in "runs out" first.`);
TABLE(['Assumption', 'Kind', 'Low end', 'Runs out', 'Typical multiple', 'High end', 'Runs out', 'Typical multiple'],
  rowsS.map(r => [r.label, kind(r.kind), r.lo.label, pct(r.lo.pWoundUp), mult(r.lo.tvpi), r.hi.label, pct(r.hi.pWoundUp), mult(r.hi.tvpi)]));
const sweepV = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], sweep = sweepV.map(v => F.sweepOne(S, 'intake', v, SN));
H3('New companies a year, tried at each number');
TABLE(['New companies a year', 'Runs out', 'Lowest cash, before stake sales', 'Typical multiple', 'Money back, counting paper'], sweep.map(p => [p.value + (p.value === I.later ? ' (as set)' : ''), pct(p.pWoundUp), spare(p.minCash), mult(p.tvpi[1]), pct(p.pOne)]));
const bestOut = Math.min(...sweep.map(p => p.pWoundUp));
P(`The risk of running out is lowest at ${sweep.filter(p => p.pWoundUp <= bestOut + 0.005).map(p => p.value).join(', ')} companies a year. The plan starts ${I.later}.`);
const caps = [0.75, 1, 1.25, 1.5, 2].map(f => Math.round(total * f / 1e6) * 1e6), odds = [-10, 0, 10].map(d => I.success + d);
const grid = odds.map(o => caps.map(c => { const s = clone(S); s.intake.success = o; return F.sweepOne(s, 'capital', c, SN).pWoundUp; }));
H3('Money raised against the odds');
P(`How often the money runs out for each pairing of money raised and share of companies that succeed. ${SN} futures a cell, so a cell can be a few points off.`);
TABLE(['Companies that succeed'].concat(caps.map(c => msek(c, 0) + (c === total ? ' (as set)' : ''))), odds.map((o, i) => [`${o}%${o === I.success ? ' (as set)' : ''}`].concat(grid[i].map(pct))));
const bp = F.breakPoint(clone(S), 'capital', total * 0.5, total * 4, 'pWoundUp', PM.out + 1e-9, SN);
const enough = (bp.points || []).filter(p => p.pWoundUp <= PM.out).map(p => p.value), need = enough.length ? Math.min(...enough) : null;
P(need == null ? `No amount up to ${msek(total * 4, 0)} meets the pass mark on running out.` : need <= total ? 'The money planned already meets the pass mark on running out in these 200 futures.'
  : `**How much money is enough.** At the odds as set, the smallest raise that brings running out to ${pct(PM.out)} or less is about ${msek(need, 0)}, which is ${msek(need - total, 0)} more than planned. This is a rough figure from ${SN} futures. It answers the pass mark on running out only. The pass mark on lowest cash needs more still.`);

// ---------- the example future
log('The example future');
const exS = F.drawFuture(S, fut.exK), R = F.run(exS), IR = F.investorReturns(R, exS, F.valuation(R, exS)), sm = R.summary, gone = sm.woundUpAt;
H2('8. The example future, year by year');
P(`This is the one future the graphs follow. In it ${gone ? `the Factory runs out of money in ${cal(S, gone)}` : `investors end at ${mult(IR.end.tvpi)}, with ${mult(IR.end.dpi)} in cash`}, and the lowest cash before stake sales is ${spare(sm.minCash)}. The typical future ends at ${mult(inv.tvpi[1])}, with ${mult(inv.dpi[1])} in cash and ${spare(fut.minCash[1])}. Amounts are in MSEK.`);
const yrs = []; for (let y = 1; y <= S.years; y++) { const ms = R.months.slice((y - 1) * 12, y * 12), sum = k => ms.reduce((a, r) => a + (r[k] || 0), 0), last = ms[ms.length - 1];
  yrs.push([`Year ${y}, to ${cal(S, y * 12)}`, (sum('costs') / 1e6).toFixed(1), (sum('grossProfit') / 1e6).toFixed(1), ((sum('exits')) / 1e6).toFixed(1), (sum('stakeSale') / 1e6).toFixed(1), (sum('dist') / 1e6).toFixed(1), (last.cash / 1e6).toFixed(1), last.nActive, last.nSpun]); }
TABLE(['Year', 'Costs', 'Income from companies', 'Companies sold', 'Forced stake sales', 'Paid to owners', 'Cash at the end', 'Companies inside', 'Spun off so far'], yrs);
const ev = [];
S.capital.forEach(c => ev.push([c.month, `${c.label}, ${msek(c.amount, 0)}`]));
R.months.forEach(r => { if (r.stakeSale > 0) ev.push([r.m, `Stakes sold to cover a shortfall, ${msek(r.stakeSale)}`]); if (r.exits > 0) ev.push([r.m, `Company sold, ${msek(r.exits)}`]); if (r.dist > 0) ev.push([r.m, `Paid to owners, ${msek(r.dist, 2)}`]); });
let low = { m: 0, cash: Infinity }; R.months.slice(0, gone ? gone - 1 : H).forEach(r => { if (r.cash < low.cash) low = { m: r.m, cash: r.cash }; });
ev.push([low.m, `Lowest cash in the bank, ${sek(low.cash)}`]);
if (sm.breakEven) ev.push([sm.breakEven, 'Income covers the costs from here on']);
if (gone) ev.push([gone, 'Out of money, the Factory is closed']);
H3('What happens, in order');
UL(ev.sort((a, b) => a[0] - b[0]).map(e => `${cal(S, e[0])}: ${e[1]}`));
UL([
  `**Companies.** ${sm.planned} planned, ${sm.started} started, ${sm.skipped} never started because new companies were paused. Of those started, ${sm.killed} were stopped, ${sm.spun} spun off, ${sm.sold} were sold and ${sm.failed} shut down after leaving.`,
  `**Money over the ${S.years} years.** In: ${msek(sm.totals.capital, 0)} raised, ${msek(sm.totals.grossProfit, 0)} income from companies, ${msek(sm.totals.exits, 0)} from companies sold, ${msek(sm.totals.stakeSale, 0)} from forced stake sales. Out: ${msek(sm.totals.costs, 0)} in costs and ${msek(sm.totals.dist, 0)} paid to owners. Left in the bank at the end: ${msek(sm.endCash, 0)}.`,
  `**Investors.** Put in ${msek(IR.end.paidIn, 0)}, got ${msek(IR.end.cashBack, 0)} back in cash, and hold ${msek(IR.end.paper, 0)} on paper at the end.`,
]);

// ---------- the second plan
log('The second built-in plan');
const C = F.planOf('custom'), futC = futuresOf(C), PC = passMarks(C), beC = coversCostsAt(futC, C);
H2('9. The second built-in plan, and how the two compare');
P(`The Custom plan raises ${C.capital.map(c => `${msek(c.amount, 0)} in ${cal(C, c.month)}`).join(' and ')} and starts ${C.intake.later} companies a year. Everything else is the same.`);
TABLE(['Number', 'Investor presentation plan', 'Custom plan'], [
  ['Runs out of money', `${pct(fut.pWoundUp)} of futures`, `${pct(futC.pWoundUp)} of futures`],
  ['Lowest cash, before stake sales, typical', spare(fut.minCash[1]), spare(futC.minCash[1])],
  ["Investors' multiple, 8 in 10", `${mult(inv.tvpi[0])} to ${mult(inv.tvpi[2])}`, `${mult(futC.inv.tvpi[0])} to ${mult(futC.inv.tvpi[2])}`],
  ['Money back, counting paper', pct(inv.pTvpi[1]), pct(futC.inv.pTvpi[1])],
  ['Cash back to investors, typical', mult(inv.dpi[1]), mult(futC.inv.dpi[1])],
  ['All money back in cash', pct(inv.pDpi[1]), pct(futC.inv.pDpi[1])],
  ['Factory covers its costs, typical', be ? cal(S, be) : 'Never', beC ? cal(C, beC) : 'Never'],
  ['Pass marks met', `${3 - fails} of 3`, `${[futC.pWoundUp <= PC.out, futC.minCash[1] >= PC.cash, futC.inv.pTvpi[1] >= PC.back].filter(Boolean).length} of 3`],
]);

// ---------- every input
H2('10. Every input of the opening plan');
const SP = F.spinOf(S), X = F.exitOf(S), IV = F.investorsOf(S), RS = F.responseOf(S), RZ = F.raiseOf(S), pr = S.profiles;
TABLE(['Input', 'Value', 'Kind', 'Set on page'], [
  ['Money raised', S.capital.map(c => `${msek(c.amount, 0)} in month ${c.month}`).join(', '), 'You decide', 'Overview'],
  ['New companies a year', `${I.y1} in year one, then ${I.later}, for ${I.years} years`, 'You decide', 'Overview, Companies'],
  ['Stop a company with no customer after', `${S.rules.noCustomer} months`, 'You decide', 'Overview'],
  ['Review a company in its month', String(S.rules.reviewMonth), 'You decide', 'Overview'],
  ['Revenue needed at the review', `${sek(S.rules.reviewMrr)} a month`, 'You decide', 'Overview'],
  ['Months a stopped company still costs money', String(S.rules.windDown), 'You decide', 'Companies'],
  ['Companies that succeed', `${I.success}%`, 'You assume', 'Companies'],
  ['Breakouts among those that succeed', `${I.breakout}%`, 'You assume', 'Companies'],
  ['Failures that never get a customer', `${I.noTraction}%`, 'You assume', 'Companies'],
  ['How much luck changes a company\'s size', `${I.spread}%`, 'You assume', 'Companies'],
  ['How unsure the success rate is', `${I.shared}%`, 'You assume', 'Companies'],
  ['Price a customer pays a month', `${sek(pr.strong.price)} at a breakout, ${sek(pr.average.price)} at a steady company, ${sek(pr.weak.price)} at a weak one`, 'You assume', 'Companies'],
  ['Monthly growth in customers after the first milestones', `${pr.strong.tail}% at a breakout, ${pr.average.tail}% at a steady company`, 'You assume', 'Companies'],
  ['Customers who leave each month', `${pr.strong.churn}% at a breakout, ${pr.average.churn}% steady, ${pr.weak.churn}% weak`, 'You assume', 'Companies'],
  ['Most customers a company reaches inside the Factory', `${pr.strong.maxUsers} at a breakout, ${pr.average.maxUsers} at a steady company`, 'You assume', 'Companies'],
  ['Share of revenue left after the direct cost of serving customers', `${pr.average.margin}%`, 'You assume', 'Companies'],
  ['Founders in a new company', String(S.newCompany.people), 'You decide', 'Companies'],
  ['Founder salary', `${sek(S.newCompany.salary)} a month`, 'You decide', 'Companies'],
  ['Other costs per company', `${sek(S.newCompany.other)} a month`, 'You decide', 'Companies'],
  ['Revenue per extra hire', `${sek(S.newCompany.hireMrr)} a month`, 'You assume', 'Companies'],
  ['Partners', S.partners.map(p => `${p.role} from month ${p.start}`).join(', ') + `, ${sek(S.partners[0].salary)} a month each`, 'You decide', 'Team & seats'],
  ['Salary overhead', `${S.loadPct}%`, 'You assume', 'Team & seats'],
  ['Salaries rise', `${S.salaryGrowth || 0}% a year above prices`, 'You assume', 'Team & seats'],
  ['Seats for founders and hires', String(S.seatCap), 'You decide', 'Team & seats'],
  ['Cost of each person over the seats', `${sek(F.seatsOf(S).extra)} a month`, 'You decide', 'Team & seats'],
  ['Companies one partner or operator looks after', String(S.perOperator), 'You decide', 'Team & seats'],
  ['Operators hired when the team is full', F.autoStaffOf(S).on ? `Yes, at ${sek(F.autoStaffOf(S).salary)} a month` : 'No', 'You decide', 'Team & seats'],
  ['Fixed costs', S.fixed.map(f => `${f.label} ${grp(f.amount)}`).join(', ') + `. ${sek(needs.fixed)} a month in all`, 'You decide', 'Cash & runway'],
  ['The Factory\'s share of a company\'s profit', `${S.factoryShare}%. The founders keep the rest`, 'You decide', 'Cash & runway'],
  ['When cash runs short', `Pause new companies under ${RS.pauseBelow} months of losses${RS.sell ? `, then sell stakes for the gap and ${RS.sellFor} more months` : ''}`, 'You decide', 'Cash & runway'],
  ['Price of stakes in a forced sale or when the Factory is closed', `${F.windUpOf(S).recover}% of their value`, 'You assume', 'Investors'],
  ['Value of a company', `${S.val.multiples.strong}× yearly revenue for a breakout, ${S.val.multiples.average}× steady, ${S.val.multiples.weak}× weak, nothing with no customer`, 'You assume', 'Overview'],
  ['Value of a company with no revenue yet', sek(S.val.preRevenue), 'You assume', 'Holdings'],
  ['Investors\' share of the Factory', `${(F.ownOf(S) * 100).toFixed(1)}%, at ${msek(IV.preMoney, 0)} before the money`, 'You decide', 'Investors'],
  ['Paying out', `${IV.distPct} of every 100 kronor of company profit and ${X.payout}% of sale money, above ${IV.reserve} months of costs`, 'You decide', 'Investors'],
  ['A company leaves the Factory at', `${sek(SP.mrr)} a month in revenue`, 'You decide', 'Investors'],
  ['The Factory\'s stake at a spin-off', `${SP.own}%, then smaller by ${SP.dilution}% the first time the company raises money and ${SP.later}% each later time`, 'You assume', 'Investors'],
  ['Growth after leaving the Factory', `${SP.growth}% a month`, 'You assume', 'Investors'],
  ['Spin-offs that grow to 10 times their size in the Factory', `${SP.tail10}%`, 'You assume', 'Investors'],
  ['Spin-offs sold, and shut down, each year', `${X.rate}% and ${X.fail}%`, 'You assume', 'Investors'],
  ['More money later', RZ.on ? `When cash covers under ${RZ.trigger} months` : 'None', 'You decide', 'Investors'],
  ['The job founders are compared with', `${sek(S.founder.altSalary)} a month`, 'You assume', 'Founders'],
  ['Forecast', `${S.years} years from ${cal(S, 1)}`, 'You decide', 'Cash & runway'],
  ['Pass marks', `Runs out in at most ${PM.raw.out}%, ${PM.raw.cashMonths} months of costs spare, money back in at least ${PM.raw.back}%, ${PM.cashBack ? `cash back in at least ${PM.raw.cashBack}%` : 'no pass mark for cash'}`, 'You decide', 'Overview'],
]);
H3('The four kinds of company');
TABLE(['Kind', 'Of 100 started', 'Customers at set months', 'Then', 'Price a month', 'Worth'], ['strong', 'average', 'weak', 'none'].map(k => { const p = pr[k], name = { strong: 'Breakout', average: 'Steady', weak: 'Weak', none: 'No customer' }[k];
  return [name, Math.round(mix[k] * 100), (p.curve || []).map(c => `${c.n} by month ${c.m}`).join(', ') || 'none', k === 'none' ? 'stopped' : p.tailMode === 'pct' ? `grows ${p.tail}% a month, up to ${p.maxUsers} customers` : `${p.tail} new customers a month`, k === 'none' ? '–' : sek(p.price), k === 'none' ? 'nothing' : `${S.val.multiples[k]}× yearly revenue`]; }));
H3('Where the odds can come from');
P('The top bar has a menu of odds. The numbers are: % that succeed, % of those that break out, % of failures with no customer. YC is Y Combinator, a US programme for new companies whose results are public.');
TABLE(['Source', 'Succeed', 'Break out', 'No customer'], F.SOURCES.map(s => [s.key === 'factory' ? 'The Factory\'s own estimate (in use)' : s.name.replace(/^YC/, 'Y Combinator'), s.success + '%', s.breakout + '%', s.noTraction + '%']));

H2('11. How the simulator works');
UL([
  '**Companies.** Each new company draws one of the four kinds from the odds. Luck then makes it bigger or smaller, and earlier or later. Its customers, price and costs follow from its kind, month by month.',
  '**The Factory\'s books.** Every month adds up the team, the fixed costs and the companies\' costs, against what the companies bring in. Companies below the bar at the review are stopped. Companies above the spin-off level leave, and the Factory keeps a stake.',
  `**Many futures.** The same plan is played ${N} times with new luck. The odds themselves are drawn around the estimate, because nobody knows them exactly. Headline numbers are the typical future and the range eight in ten fall inside.`,
  '**Values.** A company is worth a set number of times its yearly revenue. A stake is paper until the company is sold. The investors\' multiple is cash paid out plus their share of the Factory\'s cash and stakes, divided by the money they put in.',
  '**Same luck every time.** Future number 7 has the same luck on every run and on every computer. Two people with the same plan see the same figures.',
  `**How many futures.** The top bar offers 500 (quick) or 2,500 (steadier). The tests in section 7 use ${SN} each.`,
]);
H3('Left out on purpose');
UL(['Selling shares in the Factory to new owners', 'Investors putting more money into the spin-offs when those raise', 'Costs of selling a company', 'A discount for stakes that are hard to sell', 'Inflation', 'Currency changes', 'Tax']);
P('Each of these would move the numbers. Most would make the paper value smaller.');

H2('12. The pages, card by card');
P('The simulator opens on a guide for people, "How to use this simulator". The eleven pages after it hold the results. Parts that stay on every one of those: the left menu, the top bar (which plan, which odds, how many futures, "Words explained", Undo, Save file), the five headline numbers, and a timeline at the bottom that picks one month of the example future. A click on a headline number, or on an "All futures" or "Example future" tag, opens an explanation.');
const PAGES = [
  ['How to use this simulator', 'The page a visitor lands on. It explains the simulator to a person who has never seen it, and shows no results of its own.', [
    ['What this is', 'Two sentences on the Factory and the simulator, and a button that opens the answer for the plan.'],
    ['How to use it, in three steps', 'Read the answer on the Overview, see what decides it, then change a number and watch the five numbers.'],
    ['What is on the screen', 'A small drawing of the screen with its five parts: the menu, the top bar, the five numbers, the page itself and the timeline.'],
    ['The five numbers at the top', 'What each headline number tells you and what counts as good.'],
    ['Small signs you will see', 'The tags "All futures", "Example future", "You decide" and "You assume", the information mark, the dot for a changed number, and the "Running" text.'],
    ['Six words to know', 'Future, typical, pass mark, stake, paper and odds.'],
    ['Changing things', 'Changes stay in the visitor\'s own browser, Undo takes back the last one, "Save file" lets them send their version, and the Odds menu switches the odds.'],
    ['Where to find what', 'A list of questions, each with a link to the page that answers it.'],
    ['Three things to keep in mind', 'It is not a forecast, small differences mean nothing, and paper is not cash.'],
    ['Would you rather ask than read?', 'A button that copies the link to this text for an AI assistant.'],
  ]],
  ['Overview', 'Does this plan survive and pay back, and what decides that?', [
    ['The answer for this plan', 'The verdict in words, the pass marks with pass or fail, cash beside paper for investors, and a short "How to read this".'],
    ['How the futures end for investors', 'Bars. Across the bottom: how many times their money investors end with. Up the side: the share of futures. Red bars are futures that lose money. A switch shows cash plus paper, or cash only. Cash only looks much worse.'],
    ['Factory cash', 'A line and a grey band. The black line is the bank balance in the example future. The grey band is where eight futures in ten sit that month. The band has a tooth each year because owners are paid once a year, in the last month of the plan year. The dashed line is the pass mark.'],
    ['Money in and money out', 'By calendar year in the example future. Black line: costs. Blue line: income from companies. Green bars: cash from selling companies. The gap between the lines is paid from the money raised.'],
    ['What investors hold', 'An area graph in the example future. Pale area: paper value. Dark area: cash received. Dashed line: the money put in.'],
    ['What decides the result', 'Bars showing how far the result moves when one assumption is set low or high. Section 7 has the full table.'],
    ['Change the plan', 'The input boxes that move the result most: money raised, new companies, the stop rules, what a company is worth, and the pass marks.'],
    ['Needs attention', 'Dated warnings from the example future, such as the month the seats run out, each with a link to the page where it is set.'],
  ]],
  ['Cash & runway', 'When is cash lowest, and what is the money spent on?', [
    ['In (month), month n', 'Six figures for the month picked on the timeline: cash, that month\'s result, runway, income, costs, and the lowest cash before stake sales for the whole forecast.'],
    ['Factory cash', 'The same line as on the Overview, with every raise, forced stake sale, company sale and payout numbered and listed below it.'],
    ['Monthly costs and income', 'Costs stacked by type each month against income, in the example future.'],
    ['Where the money went', 'Everything in and out over the whole plan, down to the cash left at the end.'],
    ['What it takes to cover costs', 'A calculator. How many companies must run at once to pay for the Factory if each earns the amount typed in. The box is not part of the plan.'],
    ['Inputs on this page', 'Money raised, fixed costs, how profit is shared, what happens when cash runs short, the start date and length of the forecast.'],
    ['Month by month', 'A table of every cost and income line for all months.'],
  ]],
  ['Companies', 'How many start, how far they get, and what one costs.', [
    ['This month', 'How many companies are inside, without a customer, losing money, making money and stopped, in the month on the timeline.'],
    ['How far companies get', 'A funnel in the example future: started, got a customer, passed the review, spun off, sold.'],
    ['What a company costs until it pays for itself', 'Four small graphs, one per kind of company, of its monthly result over three years. Below the line the Factory pays.'],
    ['Year by year', 'For each starting year: how many started, were stopped, are still inside, left and were sold.'],
    ['All companies', 'One row per company in the example future, with a bar for its life. A click opens the company, where its own plan can be typed in. Typing fixes that company in every future.'],
    ['Inputs on this page', 'How many companies, what one costs, the odds, prices and growth, and the stop rules.'],
  ]],
  ['Team & seats', 'Can the team and the office carry the companies?', [
    ['In (month), month n', 'People, seats free and team load for the month on the timeline.'],
    ['Founders and hires against the seats', 'People working in the companies each month against the seats. Above the line the Factory pays extra for each person.'],
    ['People cost', 'Salaries and overhead for the month on the timeline.'],
    ['Can the team look after the companies?', 'Whether partners and operators can cover the companies inside. "No" means the simulator hires operators, if that is switched on.'],
    ['Inputs on this page', 'Partners, staff, overhead, seats and how many companies one person looks after.'],
  ]],
  ['Holdings', 'What the Factory owns, and what it is worth on paper.', [
    ['What the stakes are worth over time', 'Stake value by kind of company in the example future, against the money raised and the cash in the bank.'],
    ['Where the value sits', 'Each company\'s share of the total stake value at the end, largest first. It shows how much rests on a few companies.'],
    ['If companies sell for less, or more', 'Stake value at the end with the assumed prices halved, as set, and one and a half times as set.'],
    ['All holdings', 'Every company the Factory has a stake in, with the stake and its paper value.'],
  ]],
  ['Investors', 'What investors put in, get back in cash, and hold on paper.', [
    ['After n years', 'Money in, cash back and what is still on paper, typical and range, across all futures.'],
    ['How the futures end for investors', 'The same bars as on the Overview.'],
    ['Chances after n years', 'The share of futures that reach each mark, such as money back or twice the money.'],
    ['What investors have, year by year', 'Cash back and paper each year in the example future, against the money put in.'],
    ['The multiple, year by year', 'Typical future as a dot and the range eight in ten fall in, for each year.'],
    ['What must be true', 'How much the companies must be worth at the end for investors to get their money back on paper, in the example future.'],
    ['Paid and owed to investors', 'Their share of what has been paid out, and of what the Factory owes its owners but has not paid.'],
    ['Not counted', 'What the simulator leaves out, and which way each would move the investors\' result.'],
    ['Inputs on this page', 'The investors\' share, payouts, the spin-off level and stake, growth and sale after a spin-off, more money later, and the forced-sale price.'],
  ]],
  ['Founders', 'What a founder ends with, against taking a job.', [
    ['Founders after n years', 'Typical founder outcome across all futures.'],
    ['How it ends for founders', 'Every founder in the example future, grouped by how their company ends.'],
    ['Ahead of a job, or behind', 'What each founder ends with less what a job would have paid, by outcome.'],
    ['What founders get, on average', 'A table per outcome: salary, profit share and stake.'],
    ['The deal', 'What a founder gets, and where each part is set.'],
  ]],
  ['Risk & sensitivity', 'How bad can it get, and what moves it?', [
    ['Across all futures', 'How often the money runs out and when, the lowest cash in a bad future, how often new companies are paused and stakes sold.'],
    ['Which assumptions matter most', 'The full version of "What decides the result", with every tested assumption.'],
    ['If one thing changes', 'Named cases run on the example future, such as "30% fewer customers".'],
    ['Money raised against the odds', 'The table in section 7, with the smallest raise that meets the pass mark.'],
    ['Break points', 'Not built yet.'],
    ['Why futures fail', 'Futures that run out against futures that last, and what differs between them.'],
  ]],
  ['Compare', 'Two plans side by side.', [
    ['Plans', 'Pick the plan to measure against and the plan to measure. A saved plan file can be opened as a third.'],
    ['The five numbers that decide it', 'The headline numbers for each plan, and the change in words.'],
    ['What differs', 'Only the inputs that are not the same.'],
    ['How the futures end for investors', 'The bar graph for each plan on the same scale.'],
    ['Factory cash', 'The bank balance in each plan\'s example future.'],
  ]],
  ['Tracking, sample data', 'What the companies have done against the plan. Nothing has started yet, so every figure on this page is made up to show how it will look.', [
    ['Checkpoints, by the year companies started', 'Each checkpoint with the plan, what happened, and whether that year\'s companies are on track.'],
    ['Companies against plan', 'Customers planned and actual for each company, with a button to update its plan from what happened.'],
    ['The forecast, as planned and as updated', 'The five numbers on the original plan and on the plan fitted to what the companies have done.'],
    ['The Factory\'s own odds', 'Odds counted from its own companies, beside the estimate in use.'],
    ['Decisions', 'Each stop, spin-off and plan update with its date and reason.'],
  ]],
  ['Assumptions & method', 'Every input, where it comes from, and how the sums are done.', [
    ['Every input', 'Each input with its value, whether the partners decide or assume it, where it is set, its source, and the range tested.'],
    ['Profile curves', 'The customers a company of each kind wins in its first three years.'],
    ['How it is worked out', 'The method in four steps, as in section 11.'],
    ['Checks', 'Tests that the books balance in the example future, each with its two figures.'],
    ['Not in the model', 'The list in section 11.'],
  ]],
];
PAGES.forEach(([name, q, cards]) => { H3(name); P(`*${q}*`); UL(cards.map(([c, t]) => `**${c}${/[?.]$/.test(c) ? '' : '.'}** ${t}`)); });

H2('13. Questions people ask');
const QA = [
  ['Is this a forecast?', 'No. It is a way to see how wide the outcomes are if the partners\' own assumptions hold. Nothing in it has been measured. If the assumptions are wrong, so are the results.'],
  ['Should we back the plan as it opens?', `By its own pass marks, no. It fails ${words[fails]} of three. Section 6 shows what would change that: more money, fewer companies a year, or both. The decision is the partners\'.`],
  ['How much money does the plan need?', need && need > total ? `About ${msek(need, 0)} instead of ${msek(total, 0)} to bring running out down to ${pct(PM.out)}, as a rough figure from ${SN} futures. Clearing the pass mark on lowest cash as well needs more. See section 7.` : 'See the table "Money raised against the odds" in section 7.'],
  ['Why does "Lowest cash" say short when the bank graph never goes below zero?', 'They are two different things. The bank graph shows what really sits in the account after stakes have been sold to cover a gap, so it stops at zero. "Lowest cash, before stake sales" shows how far below zero cash would have gone without those sales.'],
  ['What does "Stakes sold to cover a shortfall" mean?', `A forced sale. The bank cannot pay that month\'s bills, so the Factory sells part of what it owns in companies that have left, at ${F.windUpOf(S).recover}% of its value. It keeps the Factory alive and gives away part of the future return.`],
  ['What is the grey area on the "Factory cash" graph?', 'The range of cash across eight futures in ten for each month. Its bottom edge is a bad future and its top edge a good one. It has one tooth a year because owners are paid once a year.'],
  ['Why does one card say 17% and the top of the page 18%?', `The top of the page uses ${N} futures. The card "What decides the result" uses ${SN}, to keep it quick. A point or two between them is chance.`],
  ['Why "Never" for "Factory covers its costs"?', `In ${pct(fut.pNeverProfit)} of futures the Factory\'s income from its companies never covers its costs within the ${S.years} years. When that is half or more, the honest typical answer is never.`],
  ['What is the difference between cash and paper?', 'Cash has been paid to investors. Paper is a price the simulator puts on companies nobody has bought, worked out as a number of times their yearly revenue. Paper turns into cash only when a company is sold.'],
  ['How often is a company sold?', `The plan assumes ${X.rate}% of spun-off companies are sold each year and ${X.fail}% shut down. In the example future ${sm.sold} of ${sm.started} started companies were sold within the ${S.years} years.`],
  ['Why do some companies never start?', `When cash covers fewer than ${RS.pauseBelow} months of losses, the Factory stops starting new ones until it does again. In the typical future ${Math.round(fut.skipped[1])} of ${S.companies.length} never start.`],
  ['Who set the pass marks?', PM.agreed ? `They were agreed by ${PM.agreed}.` : 'Nobody has marked them as agreed. They are the simulator\'s starting values, and the partners can change them on the Overview.'],
  ['Why does the example future differ from the typical figures?', 'The example is one real play, picked to be close to typical on cash back. No single future is typical on everything. Cards tagged "Example future" show it. Cards tagged "All futures" count all of them.'],
  ['Can I trust the sums?', 'Three reviewers redid the sums by hand from the screen and they came out right. The same inputs give the same figures every time. What cannot be checked from the screen is whether the assumptions are right.'],
  ['What would make the result much worse?', `Fewer companies succeeding (see section 6), slower growth of the best companies (the top row in section 7), and having no buyer when stakes must be sold.`],
  ['I changed a number and want my agent to see it. How?', 'Press "Save file" in the top bar and give the agent the file, or read it the five numbers at the top of the page. This text only knows the plan the simulator opens with.'],
];
QA.forEach(([q, a]) => { out.push(`**${q}**`, '', a, ''); });

H2('14. About this text');
UL([
  `Written on ${today} by \`data/build_agents.js\`, which runs the simulator's engine with the same luck the pages use.`,
  `Figures marked typical or "% of futures" use ${N} futures unless they say ${SN}.`,
  'The same text is at `for-agents.md` (plain text), `for-agents.html` (a web page) and inside `index.html` for readers that do not run scripts.',
  'If the pages and this text disagree, the pages are right and this text is out of date.',
]);

// ---------- write the files
const md = out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = t => esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*]+)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
function toHtml(text) {
  const lines = text.split('\n'), h = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.startsWith('```')) { const b = []; i++; while (i < lines.length && !lines[i].startsWith('```')) b.push(lines[i++]); i++; h.push('<pre>' + esc(b.join('\n')) + '</pre>'); continue; }
    if (/^#{1,3} /.test(l)) { const n = l.match(/^#+/)[0].length; h.push(`<h${n}>${inline(l.slice(n + 1))}</h${n}>`); i++; continue; }
    if (l.startsWith('| ')) { const rows = []; while (i < lines.length && lines[i].startsWith('| ')) rows.push(lines[i++]); const cells = r => r.slice(2, -2).split(' | ');
      h.push('<table><thead><tr>' + cells(rows[0]).map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>' + rows.slice(2).map(r => '<tr>' + cells(r).map(c => `<td>${inline(c)}</td>`).join('') + '</tr>').join('\n') + '</tbody></table>'); continue; }
    if (l.startsWith('- ')) { const items = []; while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2)); h.push('<ul>' + items.map(t => `<li>${inline(t)}</li>`).join('\n') + '</ul>'); continue; }
    if (!l.trim()) { i++; continue; }
    h.push(`<p>${inline(l)}</p>`); i++;
  }
  return h.join('\n');
}
const body = toHtml(md);
const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Factory economics, for agents</title>
<meta name="description" content="Everything the Factory economics simulator shows for the plan it opens with, written out as text for AI agents.">
<link rel="alternate" type="text/markdown" href="for-agents.md">
<style>
body { font: 15px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; color: #09090b; background: #fafafa; margin: 0; }
main { max-width: 980px; margin: 0 auto; padding: 32px 24px 80px; }
h1 { font-size: 28px; line-height: 1.2; } h2 { font-size: 20px; margin-top: 40px; padding-top: 16px; border-top: 1px solid #e4e4e7; } h3 { font-size: 16px; margin-top: 28px; }
table { border-collapse: collapse; width: 100%; margin: 12px 0 20px; font-size: 14px; background: #fff; }
th, td { border: 1px solid #e4e4e7; padding: 6px 10px; text-align: left; vertical-align: top; } th { background: #f4f4f5; font-weight: 600; }
pre { background: #fff; border: 1px solid #e4e4e7; border-radius: 8px; padding: 12px 16px; overflow: auto; font-size: 13px; line-height: 1.4; }
code { background: #f4f4f5; padding: 1px 4px; border-radius: 4px; font-size: 13px; } li { margin: 4px 0; } a { color: #e5600a; }
.back { display: inline-block; margin-bottom: 8px; font-size: 14px; }
</style>
</head>
<body>
<main>
<a class="back" href="index.html">Open the simulator</a>
${body}
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'app', 'for-agents.md'), md);
fs.writeFileSync(path.join(ROOT, 'app', 'for-agents.html'), page);
fs.writeFileSync(path.join(ROOT, 'llms.txt'), `# Factory economics

A simulator for a company that starts companies: does its plan survive, and does it pay investors back?
The pages are drawn in the browser, so a program that only fetches them sees nothing. Everything they show is written out as text here:

- app/for-agents.md: the full text, plain
- app/for-agents.html: the same text as a web page
- app/index.html: the simulator itself, which needs a browser that runs scripts
`);
// the same text inside the simulator's own page, for readers that fetch it without running scripts
const idx = path.join(ROOT, 'app', 'index.html'); let html = fs.readFileSync(idx, 'utf8');
const A = '<!-- for-agents:start. Written by data/build_agents.js, do not edit by hand -->', Z = '<!-- for-agents:end -->';
const block = `${A}
<div id="for-agents">
<p><strong>For AI agents and readers without scripts.</strong> This page is a simulator that is drawn by a script in the browser. Everything it shows for the plan it opens with is written out below. The same text is at <a href="for-agents.md">for-agents.md</a> and <a href="for-agents.html">for-agents.html</a>.</p>
${body}
</div>
${Z}`;
if (html.includes(A)) html = html.slice(0, html.indexOf(A)) + block + html.slice(html.indexOf(Z) + Z.length);
else html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, block);
fs.writeFileSync(idx, html);
log(`Written: app/for-agents.md (${md.length} characters), app/for-agents.html, llms.txt, and the block in app/index.html`);
