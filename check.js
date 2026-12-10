// Checks of the arithmetic.  Run: node check.js
const F = require('./engine.js');
let failed = 0;
const ok = (name, cond, detail) => { if (!cond) failed++; console.log((cond ? '  ok    ' : '  FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); };
const kr = v => Math.round(v).toLocaleString('en-GB') + ' SEK';
const S = F.defaults(), R = F.run(S), s = R.summary;
const lbl = m => m ? 'month ' + m : 'never';

console.log('\nDefault scenario');
console.log('  companies started ' + s.started + ', stopped ' + s.killed);
console.log('  first revenue ' + lbl(s.firstRevenue) + ', companies self-funding from ' + lbl(s.companiesCarry) + ', factory profitable from ' + lbl(s.breakEven));
console.log('  first round runs out ' + lbl(s.cashOut) + ', lowest cash on it ' + kr(s.minCash) + ' in month ' + s.minCashMonth + ', cash at end ' + kr(s.endCashOwn) + (s.raises.length ? ' (before ' + s.raises.length + ' follow-on round(s) of ' + kr(s.raised) + ')' : ''));
console.log('  spun off ' + s.spun + ', sold ' + s.sold + ', shut down after spin-off ' + s.failed);
[12, 24, 36, 48, 60, 72, 84, 96].filter(m => m <= R.H).forEach(m => { const r = R.months[m - 1]; console.log('  month ' + m + ': cash ' + kr(r.cash) + ', revenue ' + kr(r.revenue) + '/mo, result ' + kr(r.net) + '/mo, companies ' + r.nActive + ' (profitable ' + r.nProfit + '), founders ' + r.nFounders); });

console.log('\nChecks');
for (const c of F.checks(R)) ok(c.text, c.ok);
const R2 = F.run(S);
ok('same input gives same result', R2.summary.endCash === s.endCash);
const empty = Object.assign(F.defaults(), { companies: [] }), RE = F.run(empty), n = F.needs(empty);
ok('without companies the factory costs exactly partners + staff + fixed costs', Math.abs(RE.months[59].net + n.base) < 1, kr(-RE.months[59].net) + ' vs ' + kr(n.base));
const fast = F.defaults(); fast.companies.forEach(c => F.scaleCurve(c, 1.5));
const RF = F.run(fast);
ok('50% more customers gives more value at the end (cash + stakes)', RF.summary.endCashOwn + RF.months[RF.H - 1].stake >= s.endCashOwn + R.months[R.H - 1].stake, kr(RF.summary.endCashOwn + RF.months[RF.H - 1].stake) + ' vs ' + kr(s.endCashOwn + R.months[R.H - 1].stake));
const one = Object.assign(F.defaults(), { companies: [{ id: 1, name: 'Test', profile: 'none', start: 1, killAt: 0, people: 1, salary: 50000, other: 0, curve: [] }], partners: [], staff: [], fixed: [], capital: [], autoStaff: { on: false } });
const R1 = F.run(one, { through: true }), t = R1.companies[0];   // no capital at all: carried at no cost, to see what the company costs
ok('company without a customer is stopped after ' + one.rules.noCustomer + ' months', t.killedAt === one.rules.noCustomer, 'month ' + t.killedAt);
ok('it costs ' + one.rules.noCustomer + ' + ' + one.rules.windDown + ' months of salary', Math.abs(R1.summary.endCashOwn + 50000 * 1.4 * (one.rules.noCustomer + one.rules.windDown)) < 1, kr(-R1.summary.endCashOwn));
// customer curves
const cc = { curve: [{ m: 1, n: 1 }, { m: 4, n: 10 }, { m: 12, n: 30 }], tailMode: 'add', tail: 5, churn: 0 };
const u = F.customersOf(cc, 14);
ok('milestones are hit exactly and joined by straight lines', u[1] === 1 && u[4] === 10 && u[2] === 4 && u[12] === 30 && Math.abs(u[8] - 20) < 1e-9, [u[1], u[2], u[4], u[8], u[12]].join(', '));
ok('after the last milestone the tail adds customers', u[13] === 35 && u[14] === 40);
const ch = F.customersOf({ curve: [{ m: 1, n: 100 }], tailMode: 'add', tail: 10, churn: 10 }, 60);
ok('churn gives a ceiling at new customers ÷ churn', Math.abs(ch[60] - 100) < 1e-6, ch[60].toFixed(2));
const e = F.earnings({ payShare: 100, introN: 10, introPrice: 3490, price: 4690, margin: 78 }, 30);
ok('founding price applies to the first customers only', Math.abs(e.revenue - (10 * 3490 + 20 * 4690)) < 1e-6, kr(e.revenue));
const fm = F.earnings({ payShare: 4, price: 250, otherRev: 1, userCost: 1.5, margin: 50 }, 5000);
ok('freemium: payers × price + other revenue, minus cost of every user', Math.abs(fm.revenue - 55000) < 1e-6 && Math.abs(fm.gp - (27500 - 7500)) < 1e-6, kr(fm.revenue) + ' revenue, ' + kr(fm.gp) + ' gross profit');
const M = F.migrate({ version: 2, years: 5, margin: 70, companies: [{ id: 1, name: 'A', profile: 'average', start: 3, firstCust: 6, mrr0: 8000, growth: 10, cap: 400000, people: 1, salary: 45000, other: 15000 }, { id: 2, name: 'B', profile: 'weak', start: 4, firstCust: 8, mrr0: 5000, growth: 4, cap: 60000, people: 1, salary: 45000, other: 15000 }, { id: 3, name: 'C', profile: 'average', start: 5, firstCust: 6, mrr0: 8000, growth: 10, cap: 400000, people: 1, salary: 45000, other: 15000 }] });
const mt = F.companyPath(M.companies[2], M);
ok('old saved scenarios are upgraded', M.companies[0].name === 'Andrum' && M.companies[2].curve.length > 2 && Math.abs(mt.mrr[5 + 6 - 1] - 8000) < 1, "company C first revenue " + kr(mt.mrr[5 + 6 - 1]));
// success rate and luck
const big = F.defaults(); Object.assign(big.intake, { y1: 2000, later: 0, years: 1 }); big.companies = F.generateCompanies(Object.assign({}, big, { companies: [] }));
const share = k => big.companies.filter(c => c.profile === k).length / big.companies.length, mx = F.outcomeMix(big.intake);
ok('profiles are drawn in the set proportions', F.PROFILE_KEYS.every(k => Math.abs(share(k) - mx[k]) < 0.03), F.PROFILE_KEYS.map(k => k + ' ' + Math.round(share(k) * 100) + '% (set ' + Math.round(mx[k] * 100) + '%)').join(', '));
const lucks = big.companies.filter(c => c.profile !== 'none').map(c => c.luck), meanLuck = lucks.reduce((a, b) => a + b, 0) / lucks.length;
ok('luck averages out to 1', Math.abs(meanLuck - 1) < 0.04, meanLuck.toFixed(3));
const firstCust = big.companies.filter(c => c.curve.length).map(c => Math.min(...c.curve.map(p => p.m)));
ok('every company that gets customers has its first one in months 4–6', firstCust.every(m => m >= 4 && m <= 6), firstCust.length + ' companies, months ' + Math.min(...firstCust) + '–' + Math.max(...firstCust));
const Y = F.defaults(), yc = Y.companies.filter(c => c.yc), tierN = k => yc.filter(c => c.profile === k).length;
ok('the YC sample has 50 companies, 26 succeeding (9 Strong, 17 Average)', yc.length === 50 && tierN('strong') === 9 && tierN('average') === 17 && tierN('weak') === 10 && tierN('none') === 14, ['strong', 'average', 'weak', 'none'].map(k => k + ' ' + tierN(k)).join(', '));
const a1 = JSON.stringify(F.generateCompanies(F.defaults())), a2 = JSON.stringify(F.generateCompanies(F.defaults()));
const rr = F.defaults(); rr.intake.seed = 2;
ok('same seed gives the same companies, a new seed different ones', a1 === a2 && a1 !== JSON.stringify(F.generateCompanies(rr)));
// companies files
const fs = require('fs'), path = require('path');
const X = F.defaults(), ex = F.exportCompanies(X), back = F.importCompanies(X, JSON.parse(JSON.stringify(ex)));
ok('export then import gives the same companies', back.companies.length === X.companies.length && F.run(Object.assign({}, X, { companies: back.companies })).summary.endCash === s.endCash && back.replaced === 2 && back.skipped === 0, back.added + ' added, ' + back.replaced + ' real companies replaced by the file');
const r1 = F.importCompanies(X, [{ name: 'Old', status: 'Active', team: 60, year: 2019 }, { name: 'Young', status: 'Active', team: 9, year: 2025 }, { name: 'Gone', status: 'Inactive', team: 3, year: 2021 }]);
const pf = n => r1.companies.find(c => c.name === n).profile;
ok('research records map by outcome, with bars scaled to age', pf('Old') === 'strong' && pf('Young') === 'strong' && pf('Gone') === 'none', ['Old', 'Young', 'Gone'].map(n => n + ' ' + pf(n)).join(', '));
let bad = ''; try { F.importCompanies(X, { foo: 1 }); } catch (err) { bad = err.message; }
ok('a file without companies is refused with a message', !!bad, bad);
const dir = path.join(__dirname, 'data');
for (const f of fs.readdirSync(dir).filter(f => /^yc-(\d{4}|top50)\.json$/.test(f)).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), r = F.importCompanies(F.defaults(), d), yc = r.companies.filter(c => c.yc), R = F.run(Object.assign(F.defaults(), { companies: r.companies }));
  ok(f + ': ' + d.companies.length + ' companies imported', yc.length === d.companies.length && r.unplaced === 0,
    ['strong', 'average', 'weak', 'none'].map(k => k + ' ' + yc.filter(c => c.profile === k).length).join(', ') + '; cash at end ' + kr(R.summary.endCashOwn) + ', spun off ' + R.summary.spun + ', sold ' + R.summary.sold);
}

console.log('\nSpin-offs, exits, follow-on rounds, investors and founders');
const mini = o => Object.assign(F.defaults(), { partners: [], staff: [], fixed: [], capital: [{ label: 'c', month: 1, amount: 50000000 }], companies: [] }, o);
const co = o => Object.assign({ id: 1, name: 'T', profile: 'strong', start: 1, killAt: 0, keep: true, rules: true, people: 1, salary: 50000, other: 0 }, F.curveDefaults({ curve: [{ m: 1, n: 100 }], tailMode: 'pct', tail: 10, churn: 0, maxUsers: 200, price: 10000, margin: 100 }), o);
// hiring: one more person per 300k of monthly revenue
const h = F.companyPath(co({}), mini({ spin: { mrr: 0 } }));
ok('a company hires one more person for every 300,000 SEK of monthly revenue', h.heads[1] === 1 + 3 && h.mrr[1] === 1000000 && Math.abs(h.people[1] - 4 * 50000 * 1.4) < 1, h.heads[1] + ' people at ' + kr(h.mrr[1]) + '/mo');
// spin-off, growth past the ceiling, later rounds, sale
const sp = mini({ companies: [co({ potential: 5, exitAfter: 24, failAfter: 0 })] }), Rs = F.run(sp), ts = Rs.companies[0], SPs = F.spinOf(sp);
ok('past the threshold the company is spun off the month after, and the factory holds ' + SPs.own + '% less the ' + SPs.dilution + '% round', ts.spunAt === 1 && ts.off[2] === 1 && Math.abs(ts.own[2] - 0.4 * Math.pow(0.85, Math.log(ts.mrr[2] / ts.mrr[1]) / Math.log(3))) < 1e-9, 'stake ' + (ts.own[2] * 100).toFixed(1) + '% in month 2');
const peak = Math.max(...ts.users);
ok('after the spin-off it grows past its factory ceiling, up to ceiling × potential', peak > 200 && peak <= 1000 + 1e-9, 'ceiling 200, potential 5, peak ' + Math.round(peak) + ' customers');
const soldM = ts.soldAt, before = Rs.months[soldM - 2], at = Rs.months[soldM - 1];
ok('it is sold 24 months after the spin-off and the factory gets its stake in cash', soldM === 25 && Math.abs(ts.exitCash[soldM] - ts.own[soldM] * ts.mrr[soldM] * 12 * F.multipleOf(sp, ts.profile)) < 1 && Math.abs(at.exits - ts.exitCash[soldM]) < 1 && ts.lastMonth === soldM && at.stake === 0, kr(ts.exitCash[soldM]) + ' for ' + (ts.own[soldM] * 100).toFixed(1) + '%');
ok('each tripling of revenue after the spin-off costs another 15% dilution', ts.own[soldM] < ts.own[2] && Math.abs(ts.own[soldM] - 0.4 * Math.pow(0.85, Math.log(ts.mrr[soldM] / ts.mrr[1]) / Math.log(3))) < 1e-9, (ts.own[2] * 100).toFixed(1) + '% → ' + (ts.own[soldM] * 100).toFixed(1) + '%');
for (const c of F.checks(Rs)) if (!c.ok) ok(c.text, false);
const Is = F.investorReturns(Rs, sp);
ok('money from the sale is paid to the cap table at the next year end, and investors get their share', Is.end.cashBack > 0 && Math.abs(Rs.summary.totals.dist + Rs.summary.owedAtEnd - Rs.summary.totals.exits - Rs.summary.totals.capTable) < 1 && Math.abs(Is.end.cashBack - Rs.summary.totals.dist * F.ownOf(sp)) < 1, kr(Is.end.cashBack) + ' to investors of ' + kr(Rs.summary.totals.dist) + ' paid out');
const fl = F.run(mini({ companies: [co({ potential: 1, exitAfter: 0, failAfter: 12 })] })).companies[0];
ok('a spun-off company that shuts down is worth nothing from then on', fl.failedAt === 13 && fl.phase[13] === 'failed' && fl.lastMonth === 13 && !fl.soldAt);
// the fate draws
const many = F.defaults(); Object.assign(many.intake, { y1: 4000, later: 0, years: 1 }); many.years = 30;
const fates = F.generateCompanies(Object.assign({}, many, { companies: [] })).map(c => F.fateOf(c, many)), sh = f => fates.filter(f).length / fates.length;
const med = fates.map(x => x.potential).sort((a, b) => a - b)[fates.length >> 1];
ok('potential follows the power law: ' + many.spin.tail10 + '% reach 10×, half stay under 2×, none pass ' + many.spin.maxPotential + '×', Math.abs(sh(x => x.potential >= 10) - 0.10) < 0.02 && Math.abs(med - 2) < 0.15 && fates.every(x => x.potential >= 1 && x.potential <= 100), Math.round(sh(x => x.potential >= 10) * 100) + '% at 10×+, median ' + med.toFixed(2) + '×');
const p10y = 1 - Math.pow(1 - 0.05, 10) * Math.pow(1 - 0.015, 10);
ok('sales and shutdowns come at the yearly odds set', Math.abs(sh(x => (x.exitAfter && x.exitAfter <= 120) || (x.failAfter && x.failAfter <= 120)) - p10y) < 0.03 && Math.abs(sh(x => x.exitAfter && x.exitAfter <= 120) / sh(x => x.failAfter && x.failAfter <= 120) - Math.log(0.95) / Math.log(0.985)) < 0.6 && fates.every(x => !(x.exitAfter && x.failAfter)),
  Math.round(sh(x => x.exitAfter && x.exitAfter <= 120) * 100) + '% sold and ' + Math.round(sh(x => x.failAfter && x.failAfter <= 120) * 100) + '% shut down within 10 years');
// follow-on rounds
// (these compare a run with follow-on rounds against one without, so the same companies must start in both: intake is never paused)
const poor = F.defaults(); poor.capital = [{ label: 'c', month: 1, amount: 40000000 }]; poor.raise.on = true; poor.response.pauseBelow = 0;
const Rp = F.run(poor), rz = Rp.summary.raises[0], Ip = F.investorReturns(Rp, poor);
ok('a follow-on round is raised before the money runs out, and cash never goes below zero', Rp.summary.raises.length >= 1 && Rp.months.every(r => r.cash >= 0) && Rp.summary.cashOut > rz.m, Rp.summary.raises.map(x => kr(x.amount) + ' in month ' + x.m + ' for ' + Math.round(x.sold * 100) + '%').join('; '));
for (const c of F.checks(Rp)) if (!c.ok) ok(c.text, false);
const mr = Rp.months[rz.m - 1], ownB = Ip.months[rz.m - 2].own, ownA = Ip.months[rz.m - 1].own;
ok('priced at the model\'s value, the round changes investors\' share but not what it is worth that month', Math.abs(ownA - ownB * (1 - rz.sold)) < 1e-12 && Math.abs(ownA * (mr.cash + mr.stake) - ownB * (mr.cash - mr.raised + mr.stake)) < 1, (ownB * 100).toFixed(1) + '% → ' + (ownA * 100).toFixed(1) + '%');
const off = F.defaults(); off.capital = poor.capital; off.raise.on = false; off.response.pauseBelow = 0;
const Ro = F.run(off, { through: true });
ok('follow-on money is never paid out: with rounds on, or with the shortfall carried at no cost, the payouts, the gap and the cash on the planned capital are the same', Ro.summary.raises.length === 0 && Ro.summary.cashOut === Rp.summary.cashOut && Math.abs(Ro.summary.capitalNeed - Rp.summary.capitalNeed) < 1 && Math.abs(Ro.summary.endCashOwn - Rp.summary.endCashOwn) < 1 && Rp.months.every((r, k) => Math.abs(r.dist - Ro.months[k].dist) < 1 && Math.abs(r.cashOwn - Ro.months[k].cash) < 1),
  'gap ' + kr(Ro.summary.capitalNeed) + ' vs ' + kr(Rp.summary.capitalNeed) + ', paid out ' + kr(Ro.summary.totals.dist) + ' vs ' + kr(Rp.summary.totals.dist));
// the same on the realistic file over ten years, where a company is sold and there is money to pay out
const realDoc = JSON.parse(fs.readFileSync(path.join(dir, 'factory-realistic.json'), 'utf8'));
const realS = on => { const s = F.defaults(), r = F.importCompanies(s, realDoc); s.companies = r.companies; Object.assign(s.intake, r.intake); s.years = 10; s.raise.on = on; s.response.pauseBelow = 0; return s; };
const Ron = F.run(realS(true)), Roff = F.run(realS(false), { through: true });
ok('realistic file, ten years: payouts and the gap do not depend on whether a follow-on round is raised', Ron.summary.raises.length > 0 && Math.abs(Ron.summary.totals.dist - Roff.summary.totals.dist) < 1 && Math.abs(Ron.summary.capitalNeed - Roff.summary.capitalNeed) < 1 && Math.abs(Ron.summary.endCashOwn - Roff.summary.endCash) < 1,
  'gap ' + kr(Ron.summary.capitalNeed) + ', paid out ' + kr(Ron.summary.totals.dist) + ', owed ' + kr(Ron.summary.owedAtEnd));
for (const c of F.checks(Ron)) if (!c.ok) ok(c.text, false);
const lowRes = realS(true); lowRes.investors.reserve = 0; lowRes.exit.rate = 30;
const Rl = F.run(lowRes);
ok('even with no reserve, a payout never leaves so little that a round is raised straight after', Rl.summary.totals.dist > 0 && Rl.months.every(r => !(r.dist > 0 && Rl.summary.raises.some(x => x.m > r.m && x.m <= r.m + 3))), kr(Rl.summary.totals.dist) + ' paid out, rounds in months ' + (Rl.summary.raises.map(x => x.m).join(', ') || 'none'));
// planned capital in tranches
const tr = F.defaults(); tr.raise.on = true; tr.response.pauseBelow = 0; tr.capital = [{ label: 'a', month: 1, amount: 50000000 }, { label: 'b', month: 30, amount: 50000000 }];
const Rt = F.run(tr), late = F.defaults(); late.raise.on = true; late.capital = [{ label: 'a', month: 13, amount: 100000000 }];
const Rlate = F.run(late), trOff = F.defaults(); trOff.capital = tr.capital; trOff.raise.on = false; trOff.response.pauseBelow = 0;
const short = -Math.min(0, ...F.run(trOff, { through: true }).months.slice(0, 29).map(r => r.cash)), bridge = Rt.summary.raises.filter(x => x.m < 30).reduce((a, x) => a + x.amount, 0);
ok('a second tranche that is already planned is waited for: only a bridge to it is raised, sized from the burn at the time', bridge <= short + 10000000 && bridge >= short - 1 && Rt.summary.raises.filter(x => x.m < 30).length === 1 && Rt.months.every(r => r.cash >= 0), 'the first tranche falls ' + kr(short) + ' short before month 30; bridge ' + (Rt.summary.raises.filter(x => x.m < 30).map(x => kr(x.amount) + ' in month ' + x.m).join(', ') || 'none'));
ok('no round is raised before the first planned capital has come in', Rlate.summary.raises.every(x => x.m >= 13) && Rlate.summary.cashOut === 1);
// long periods
const long = F.defaults(); long.years = 15;
const Rg = F.run(long), Ig = F.investorReturns(Rg, long);
ok('IRR is found for a 15-year period', Ig.irr != null && isFinite(Ig.irr) && Ig.irr > -1 && Ig.irr < 1, (Ig.irr * 100).toFixed(1) + '% a year at ' + Ig.end.tvpi.toFixed(2) + '×');
// edges of the spin-off settings
const all10 = F.defaults(); all10.spin.tail10 = 100;
ok('outliers set to 100% means every spin-off is one, not none', F.generateCompanies(all10).filter(c => !c.keep).every(c => F.fateOf(c, all10).potential > 10));
const open0 = mini({ companies: [co({ maxUsers: 0, curve: [{ m: 1, n: 100 }, { m: 12, n: 120 }], tailMode: 'add', tail: 3, potential: 1 })] }), Ropen = F.run(open0), plain = F.customersOf(open0.companies[0], 96);
ok('a spun-off company without a ceiling just follows its own curve', Ropen.companies[0].spunAt === 1 && Ropen.companies[0].users.every((v, m) => m < 1 || Math.abs(v - plain[m]) < 1e-9), Math.round(Ropen.companies[0].users[96]) + ' customers at month 96');
const edge = mini({ companies: [co({ curve: [{ m: 1, n: 10 }, { m: 95, n: 80 }, { m: 96, n: 90 }], tail: 0, potential: 1 })] }), Redge = F.run(edge), te = Redge.companies[0], fe = F.founders(Redge, edge)[0];
ok('a spin-off in the very last month still gives the founder their part', te.spunAt === 96 && Math.abs(fe.paper - te.mrr[96] * 12 * F.multipleOf(edge, te.profile) * 0.5 * 0.8) < 1, kr(fe.paper) + ' on paper');
const noOwn = mini({ spin: Object.assign({}, F.defaults().spin, { own: 0 }), companies: [co({ potential: 1, exitAfter: 12, failAfter: 0 })] }), Rno = F.run(noOwn), fno = F.founders(Rno, noOwn)[0];
ok('if the factory keeps nothing at a spin-off, the founder gets the whole sale less the rounds', Rno.summary.totals.exits === 0 && fno.cash > 0 && Math.abs(fno.cash - Rno.companies[0].mrr[13] * 12 * F.multipleOf(noOwn, Rno.companies[0].profile) * Rno.companies[0].dil[13]) < 1, kr(fno.cash));
// the spin-off itself must not make a stake worth less
const cross = mini({ companies: [co({ curve: [{ m: 1, n: 60 }, { m: 12, n: 84 }], tailMode: 'pct', tail: 3, potential: 2 })] }), Rc = F.run(cross), tc = Rc.companies[0];
ok('crossing the spin-off threshold does not cut the value of the factory\'s stake', tc.spunAt > 1 && Rc.months[tc.spunAt].stake >= Rc.months[tc.spunAt - 1].stake * 0.97, 'spun off in month ' + tc.spunAt + ': stake ' + kr(Rc.months[tc.spunAt - 1].stake) + ' → ' + kr(Rc.months[tc.spunAt].stake));
// stress: late customers must not look like good news
const stS = F.defaults(); stS.response.pauseBelow = 0;   // with a pause, fewer companies would start, and so fewer be stopped
const stt = F.stress(stS);
ok('customers coming 3 months later costs money and stops no extra companies', stt[1].summary.minCash < stt[0].summary.minCash && stt[1].summary.killed === stt[0].summary.killed, 'lowest cash ' + kr(stt[1].summary.minCash) + ' vs ' + kr(stt[0].summary.minCash) + ', stopped ' + stt[1].summary.killed + ' vs ' + stt[0].summary.killed);
// founders
const fr = F.founders(R, S), fs0 = F.founderSummary(fr);
ok('one founder row per factory company, and the parts add up', fr.length === R.companies.filter(t => !t.equity && t.start <= R.H).length && fr.every(x => Math.abs(x.gain - (x.salary + x.profit + x.cash + x.paper - x.job)) < 1e-6) && Math.abs(fr.reduce((a, x) => a + x.profit, 0) - s.totals.founderShare) < 1 && Math.abs(fs0.by.reduce((a, x) => a + x.share, 0) - 1) < 1e-9,
  fs0.by.filter(x => x.n).map(x => x.key + ' ' + x.n).join(', '));
// actuals
const ac = co({ curve: [{ m: 1, n: 1 }, { m: 6, n: 5 }, { m: 12, n: 20 }], tailMode: 'add', tail: 2, actuals: [{ m: 3, n: 4 }, { m: 6, n: 10 }] }), A0 = F.actualsOf(ac), ff = F.fitToActuals(ac), ua = F.customersOf(ac, 13);
ok('re-planning from actuals: months with actuals become the real numbers, earlier ones stay, later ones scale by (actual + 3) ÷ (planned + 3)', A0.planned === 5 && ff === 13 / 8 && ua[1] === 1 && ua[3] === 4 && ua[6] === 10 && ua[12] === 32.5 && ua[13] === 35.75, 'plan 5, actual 10 at month 6: month 12 goes 20 → ' + ua[12]);
const onPlan = co({ curve: [{ m: 1, n: 1 }, { m: 4, n: 4 }, { m: 7, n: 9 }, { m: 12, n: 18 }], tailMode: 'add', tail: 3, actuals: [{ m: 7, n: 9 }] }), u0 = F.customersOf(onPlan, 24); F.fitToActuals(onPlan);
ok('an actual exactly on plan changes nothing', F.customersOf(onPlan, 24).every((v, m) => Math.abs(v - u0[m]) < 1e-9));
const zero = co({ curve: [{ m: 4, n: 1 }, { m: 6, n: 3 }, { m: 14, n: 15 }], actuals: [{ m: 5, n: 0 }] }); F.fitToActuals(zero);
ok('one month without customers lowers the plan but does not wipe it out', F.customersOf(zero, 14)[14] > 5 && F.customersOf(zero, 14)[14] < 15, 'month 14: 15 → ' + F.customersOf(zero, 14)[14]);
// sensitivity
const sn = F.sensitivity(F.defaults(), 12);
ok('the sensitivity run covers every driver, low and high', sn.rows.length === F.drivers(F.defaults()).length && sn.rows.every(x => isFinite(x.lo.tvpi) && isFinite(x.hi.tvpi) && isFinite(x.lo.minCash) && isFinite(x.hi.minCash)),
  sn.rows.slice().sort((a, b) => Math.abs(b.hi.tvpi - b.lo.tvpi) - Math.abs(a.hi.tvpi - a.lo.tvpi)).slice(0, 3).map(x => x.label + ' ' + x.lo.tvpi.toFixed(2) + '–' + x.hi.tvpi.toFixed(2) + '×').join('; '));
// the defaults against what YC's directory shows
const calib = JSON.parse(fs.readFileSync(path.join(dir, 'yc-calibration.json'), 'utf8')), tens = calib.groups.map(g => g.timesTheBarPct['10']), old = calib.groups[0].of20PeoplePct;
ok('the calibration table in the engine is the one in data/yc-calibration.json', F.YC_CALIBRATION.asOf === calib.asOf && F.YC_CALIBRATION.groups.every((g, k) => { const d = calib.groups[k]; return g.batches === d.batches && g.companies === d.companies && g.strong === d.reachedStrongBar && g.tail10 === d.timesTheBarPct['10'] && g.sized === d.reached20People && g.sold === d.of20PeoplePct.soldOrListed && g.shut === d.of20PeoplePct.shutDown && g.private === d.of20PeoplePct.stillPrivate; }));
ok('by default no follow-on round is raised, and the team joins in steps', F.defaults().raise.on === false && s.raises.length === 0 && [1, 5, 6, 7, 9, 12].map(m => R.months[m - 1].nPartners + R.months[m - 1].nStaff).join() === '2,3,4,5,6,7' && Math.abs(R.months[11].partners - 4 * 120000 * 1.4) < 1 && Math.abs(R.months[11].staff - 3 * 60000 * 1.4) < 1, 'partners and staff in months 1, 5, 6, 7, 9, 12: 2, 3, 4, 5, 6, 7');
const DS = F.defaults(), sold7 = 100 * (1 - Math.pow(1 - DS.exit.rate / 100, 7)), shut7 = 100 * (1 - Math.pow(1 - DS.exit.fail / 100, 7));
ok('the outlier setting lies inside what YC batches show', DS.spin.tail10 >= Math.min(...tens) && DS.spin.tail10 <= Math.max(...tens), 'set ' + DS.spin.tail10 + '%; YC ' + calib.groups.map(g => g.batches + ': ' + g.timesTheBarPct['10'] + '%').join(', '));
ok('the exit and shutdown odds give about what YC\'s 2014–2017 companies show after seven years at size', Math.abs(sold7 - old.soldOrListed) < 6 && Math.abs(shut7 - old.shutDown) < 4, 'model ' + Math.round(sold7) + '% sold, ' + Math.round(shut7) + '% shut down; YC ' + old.soldOrListed + '% and ' + old.shutDown + '%');

// out of money
const dry = F.defaults(); dry.capital = [{ label: 'c', month: 1, amount: 40000000 }]; dry.response.sell = false;   // the wind-up itself: no stakes sold first
const Rd = F.run(dry), Rfree = F.run(dry, { through: true }), W = Rd.summary.woundUpAt, Id = F.investorReturns(Rd, dry), fd = F.founders(Rd, dry);
ok('with no follow-on round, the month the factory cannot pay its costs it is wound up, and that is the month the cash would have gone below zero', W > 0 && W === Rfree.summary.cashOut && !Rfree.summary.woundUpAt && Rfree.months[W - 1].cash < 0 && Rd.summary.cashOut === W, 'month ' + W);
for (const c of F.checks(Rd)) ok(c.text, c.ok);
ok('the gap still says how much more capital the plan needed', Math.abs(Rd.summary.capitalNeed - Rfree.summary.capitalNeed) < 1 && Rd.summary.capitalNeed > 0 && Rd.summary.minCashMonth === Rfree.summary.minCashMonth, kr(Rd.summary.capitalNeed));
ok('after the wind-up the investors hold nothing on paper: what they got in cash is all they get', Id.end.paper === 0 && Math.abs(Id.end.tvpi - Id.end.dpi) < 1e-12 && Math.abs(Id.end.cashBack - Rd.summary.totals.dist * F.ownOf(dry)) < 1 && Rd.summary.breakEven === 0, 'multiple ' + Id.end.tvpi.toFixed(2) + '× against ' + F.investorReturns(Rfree, dry).end.tvpi.toFixed(2) + '× if the shortfall cost nothing');
const dry0 = JSON.parse(JSON.stringify(dry)); dry0.windUp.recover = 0; const dry1 = JSON.parse(JSON.stringify(dry)); dry1.windUp.recover = 100;
const R0 = F.run(dry0), R100 = F.run(dry1);
ok('what the owners get at the wind-up is the sale of the stakes less the unpaid bills', R0.summary.totals.windUp === 0 && R0.summary.endCash < 0 && R100.summary.totals.windUp > Rd.summary.totals.windUp && Math.abs(R100.summary.totals.liquidation - 2 * Rd.summary.totals.liquidation) < 1 && Math.abs(Rd.summary.totals.windUp - Math.max(0, Math.floor(Rd.summary.totals.liquidation + R0.summary.endCash))) < 1,
  'stakes sold for ' + kr(Rd.summary.totals.liquidation) + ', bills ' + kr(-R0.summary.endCash) + ', owners ' + kr(Rd.summary.totals.windUp));
const born = Rd.companies.filter(t => !t.equity && !t.unborn);
ok('companies inside are closed, later ones never start, and spun-off founders keep their part', Rd.summary.closed > 0 && Rd.companies.some(t => t.unborn && !t.skipped) && Rd.companies.filter(t => t.unborn && !t.skipped).every(t => t.start > W && t.phase.every(x => !x)) && Rd.companies.filter(t => t.skipped).every(t => t.skipped === t.start && t.start <= W) && fd.length === born.length && fd.filter(x => x.outcome === 'closed').length === Rd.summary.closed && Rd.summary.started === Rd.companies.filter(t => !t.unborn).length &&
  Rd.companies.filter(t => t.spunAt).every(t => t.spunAt <= W) && fd.filter(x => x.outcome === 'spun').every(x => x.paper > 0),
  Rd.summary.closed + ' closed, ' + Rd.companies.filter(t => t.unborn && !t.skipped).length + ' never started, ' + Rd.summary.skipped + ' not started while intake was paused, ' + Rd.summary.spun + ' spun off before');
const dryOn = JSON.parse(JSON.stringify(dry)); dryOn.raise.on = true;
ok('with a follow-on round switched on the factory is not wound up', !F.run(dryOn).summary.woundUpAt && F.run(dryOn).summary.raises.length > 0);
ok('a factory whose money lasts is not touched by any of this', !s.woundUpAt && s.totals.liquidation === 0 && F.run(S, { through: true }).summary.endCash === s.endCash);
// the optimised plan
const OP = F.optimalPlan(), Rop = F.run(OP), fop = F.futures(OP, 300, { light: true }), capOp = OP.capital.reduce((a, k) => a + k.amount, 0);
const asFound = S => Object.assign(S, { response: { pauseBelow: 0, sell: false }, beliefs: { draw: false }, seats: { extra: 0, wait: false }, autoStaff: { on: false } });   // the rules the search ran under
const fopOld = F.futures(asFound(F.optimalPlan()), 300, { light: true });
const defPlan = F.defaults(); F.applySource(defPlan, 'factory'); defPlan.companies = defPlan.companies.filter(c => c.keep);
const fpl = F.futures(defPlan, 300, { light: true }), fplOld = F.futures(asFound(JSON.parse(JSON.stringify(defPlan))), 300, { light: true }), Oc = require('./data/optimise.js'), fb = F.futures(Oc.build({ capital: 110, y1: 10, later: 22, years: 3, review: 8, lean: true, raise: 0 }, F.OPTIMAL.seed), 300, { light: true });
ok('the optimised plan is the one the search found: 110 MSEK at 200 MSEK before the money, on the factory\'s own odds', capOp === 110e6 && Math.abs(OP.investors.own - 100 * 110 / 310) < 0.05 && F.sourceOf(OP).key === 'factory' && !OP.raise.on && OP.companies.filter(c => c.keep).length === 2 && Math.abs(fb.inv.tvpi[1] - fop.inv.tvpi[1]) < 1e-9 && fb.pWoundUp === fop.pWoundUp,
  OP.companies.length + ' companies, investors ' + OP.investors.own + '%');
for (const c of F.checks(Rop)) if (!c.ok) ok(c.text, false);
ok('on the terms it was found (every belief at the value set) it lasts on its own money, fits the seats and stays within what the team can support', !Rop.summary.woundUpAt && fopOld.pWoundUp <= 0.10 && fopOld.peak[1] <= OP.seatCap && fopOld.pOver <= 0.10 && Rop.months.every(r => r.nActive <= r.capacity),
  'wound up in ' + Math.round(fopOld.pWoundUp * 100) + '% of 300 futures, people at most ' + fopOld.peak[1] + ' in the typical one, lowest cash ' + kr(Rop.summary.minCash));
console.log('  note  under the rules the tool now runs on (beliefs drawn, intake paused and stakes sold when short) the same plan is paused in ' + Math.round(fop.pPaused * 100) + '% of 300 futures, sells stakes in ' + Math.round(fop.pSold * 100) + '% and is wound up in ' + Math.round(fop.pWoundUp * 100) + '%; its multiple is ' +
  fop.inv.tvpi.map(v => v.toFixed(2)).join('/') + '× against ' + fpl.inv.tvpi.map(v => v.toFixed(2)).join('/') + '× for the default plan. It is no longer clearly the best: the search should be run again (node data/optimise.js)');
ok('on those terms it does far better than the default plan on the same odds', fopOld.inv.tvpi[1] > 3 * fplOld.inv.tvpi[1] && fopOld.inv.tvpi[0] > 1 && fopOld.pWoundUp < fplOld.pWoundUp,
  'multiple ' + fopOld.inv.tvpi.map(v => v.toFixed(2)).join('/') + '× against ' + fplOld.inv.tvpi.map(v => v.toFixed(2)).join('/') + '×; this draw ' + F.investorReturns(Rop, OP).end.tvpi.toFixed(2) + '×');
// sources of the odds
const src0 = F.sourceOf(F.defaults()), ycS = F.defaults().companies.filter(c => c.yc), nOf = k => ycS.filter(c => c.profile === k).length;
ok('the default odds are the YC sample\'s, counted from its 50 companies', src0 && src0.key === 'yc-w19-b2b' && src0.sample && src0.success === Math.round(100 * (nOf('strong') + nOf('average')) / 50) && src0.breakout === Math.round(100 * nOf('strong') / (nOf('strong') + nOf('average'))) && src0.noTraction === Math.round(100 * nOf('none') / (nOf('weak') + nOf('none'))), src0 && src0.success + '/' + src0.breakout + '/' + src0.noTraction);
const pickS = F.defaults();
ok('every source sets the three odds, and changing one by hand makes it custom', F.SOURCES.every(x => { const q = F.applySource(pickS, x.key), m = F.sourceOf(pickS); return q === x && m === x && [x.success, x.breakout, x.noTraction].every(v => v >= 0 && v <= 100) && x.name && x.note; }) && new Set(F.SOURCES.map(x => x.key)).size === F.SOURCES.length && (pickS.intake.success += 1, F.sourceOf(pickS) === null) && F.applySource(pickS, 'nope') === null,
  F.SOURCES.map(x => x.key + ' ' + x.success + '/' + x.breakout + '/' + x.noTraction).join(', '));

const t0 = Date.now(), fu = F.futures(F.defaults(), 200);
ok('the many futures give ranges for investors and founders', fu.pWoundUp <= fu.pCashOut && fu.pSold <= fu.pCashOut && fu.pCashOut <= fu.pSold + fu.pWoundUp + 1e-9 && fu.inv.tvpi[0] <= fu.inv.tvpi[1] && fu.inv.tvpi[1] <= fu.inv.tvpi[2] && Math.abs(fu.inv.hist.reduce((a, x) => a + x.p, 0) - 1) < 1e-9 && fu.inv.byYear.length === F.defaults().years && fu.founders.n > 0,
  'total multiple ' + fu.inv.tvpi.map(v => v.toFixed(2)).join('/') + '×, ' + Math.round(fu.inv.pTvpi[1] * 100) + '% of futures at 1× or more');
console.log('  200 futures in ' + (Date.now() - t0) + ' ms: the factory runs out of money and is wound up in ' + Math.round(fu.pCashOut * 100) + '%, gap P10/50/90 ' + fu.gap.map(v => Math.round(v / 1e6) + 'M').join('/') + ', profitable month P10/50/90 ' + fu.breakEven.join('/') + ', success ' + fu.success.map(v => Math.round(v * 100) + '%').join('/'));
// value multiples per profile, the example future, cash by month and why futures fail
{
  const M = F.defaults();
  ok('each profile has its own multiple, and a plan without them uses the single multiple', F.multipleOf(M, 'strong') === 8 && F.multipleOf(M, 'average') === 4 && F.multipleOf(M, 'weak') === 2 && F.multipleOf(M, 'none') === 5 && F.multipleOf(Object.assign({}, M, { val: { multiple: 5 } }), 'strong') === 5);
  const fx = F.futures(M, 41), ex = F.drawFuture(M, fx.example.k), Rx = F.run(ex), Ix = F.investorReturns(Rx, ex);
  ok('the example future is drawn again from its number and is the middle future by the total multiple', Math.abs(Ix.end.tvpi - fx.example.tvpi) < 1e-12 && Math.abs(fx.example.tvpi - fx.inv.tvpi[1]) < 1e-12, fx.example.tvpi.toFixed(2) + '×');
  ok('cash by month gives a low, middle and high value for every month', fx.cashByMonth.length === M.years * 12 && fx.cashByMonth.every(q => q[0] <= q[1] && q[1] <= q[2]));
  ok('why futures fail splits the futures into those that are wound up and those that last', fx.whyFail.n[0] + fx.whyFail.n[1] === 41 && fx.whyFail.n[0] === Math.round(fx.pWoundUp * 41), fx.whyFail.n.join(' wound up, ') + ' last');
  const so = F.sensitivityOf(M, null, 21);
  ok('the sensitivity ranking also gives the chance of running out', so.pOut >= 0 && so.pOut <= 1, Math.round(so.pOut * 100) + '%');
}

console.log('\nThe two plans in the design');
{
  const d = F.planOf('deck'), c = F.planOf('custom');
  ok('both plans run 12 years with no staff beyond the partners', d.years === 12 && c.years === 12 && !d.staff.length && !c.staff.length);
  ok('the deck plan raises 100 MSEK, the custom plan 110 MSEK in two tranches', d.capital.reduce((a, k) => a + k.amount, 0) === 100e6 && c.capital.length === 2 && c.capital.reduce((a, k) => a + k.amount, 0) === 110e6);
  const fd = F.futures(d, 60, { light: true }), fc = F.futures(c, 60, { light: true });
  ok('the deck plan runs out of money more often than the custom plan', fd.pCashOut > fc.pCashOut, Math.round(fd.pCashOut * 100) + '% against ' + Math.round(fc.pCashOut * 100) + '%');
}

console.log('\nRules added for the new design');
{
  const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-6 : tol);
  const off = S => Object.assign(S, { response: { pauseBelow: 0, sell: false }, beliefs: { draw: false }, seats: { extra: 0, wait: false }, autoStaff: { on: false } });
  const bare = S => { for (const k of ['response', 'beliefs', 'seats', 'autoStaff', 'salaryGrowth']) delete S[k]; S.investors = { own: S.investors.own, distPct: S.investors.distPct, reserve: S.investors.reserve }; return S; };

  // a plan saved before these rules existed
  const A = bare(F.planOf('custom')), B = off(F.planOf('custom')); B.investors.preMoney = 0;
  const fa = F.futures(A, 30, { light: true }), fb = F.futures(B, 30, { light: true });
  ok('a plan saved before the new rules existed runs as it did: every new rule is off unless the plan sets it', JSON.stringify(fa) === JSON.stringify(fb) && fa.pPaused === 0 && fa.rows.every(r => !Object.keys(r.beliefs).length) && near(F.ownOf(A), 0.33));

  // the price
  const P = F.defaults(), P2 = F.defaults(); P2.capital = [{ label: 'a', month: 1, amount: 100e6 }, { label: 'b', month: 24, amount: 100e6 }];
  const P0 = F.defaults(); P0.investors.preMoney = 0; P0.capital = P2.capital;
  ok('investors\' share follows from the price: 100 MSEK at 200 MSEK before the money is a third, 200 MSEK is a half', near(F.ownOf(P), 100 / 300) && near(F.ownOf(P2), 0.5) && near(F.investorReturns(F.run(P2), P2).own, 0.5) && near(F.ownOf(P0), 0.33),
    (F.ownOf(P) * 100).toFixed(1) + '% and ' + (F.ownOf(P2) * 100).toFixed(1) + '%; with no price set the share stays ' + (F.ownOf(P0) * 100).toFixed(0) + '%');

  // short of money: intake pauses
  const Q = F.planOf('deck'), Rq = F.run(Q, { through: true }), Q0 = F.planOf('deck'); Q0.response.pauseBelow = 0; const Rq0 = F.run(Q0, { through: true });
  const skippedIn = m => Rq.companies.filter(t => t.skipped === m).length;
  ok('short of money, the factory stops taking in companies: in a paused month none start, and nothing of their path happens', Rq.summary.paused > 0 && Rq.summary.firstPause > 0 && Rq.summary.skipped > 0 &&
    Rq.months.every(r => r.skipped === skippedIn(r.m) && (r.skipped === 0 || r.paused === 1)) && Rq.companies.filter(t => t.skipped).every(t => t.unborn && t.skipped === t.start && t.phase.every(x => !x) && t.mrr.every(v => !v) && t.toFactory.every(v => !v)) &&
    Rq.summary.started + Rq.summary.skipped === Rq.summary.planned && Rq.months.filter(r => r.paused).every(r => Rq.companies.every(t => t.start !== r.m || t.equity || t.skipped)),
    'first pause in month ' + Rq.summary.firstPause + ', ' + Rq.summary.paused + ' months paused, ' + Rq.summary.skipped + ' of ' + Rq.summary.planned + ' companies not started');
  ok('the pause saves money, and with it switched off every planned company starts', Rq.summary.capitalNeed < Rq0.summary.capitalNeed && Rq0.summary.paused === 0 && Rq0.summary.skipped === 0 && Rq0.summary.started === Rq0.summary.planned,
    'more capital needed: ' + kr(Rq.summary.capitalNeed) + ' with the pause, ' + kr(Rq0.summary.capitalNeed) + ' without');
  for (const c of F.checks(Rq)) if (!c.ok) ok(c.text, false);
  for (const c of F.checks(F.run(Q))) if (!c.ok) ok(c.text, false);
  const rich = F.planOf('custom'); rich.capital[0].amount = 500e6;
  // short all the same: stakes are sold before it comes to a wind-up
  let ks = 0, Rs1, Ss1; for (let k = 1; k <= 60 && !ks; k++) { Ss1 = F.drawFuture(F.planOf('custom'), k); Rs1 = F.run(Ss1); if (Rs1.summary.stakeSales.length && !Rs1.summary.woundUpAt) ks = k; }
  const sale = Rs1.summary.stakeSales[0], mS = sale.m, Sn = JSON.parse(JSON.stringify(Ss1)); Sn.response.sell = false; const Rn = F.run(Sn), Rthr = F.run(Ss1, { through: true });
  const heldBefore = Rthr.companies.reduce((a, t, i) => a + (t.off[mS] ? t.own[mS] * t.mrr[mS] * 12 * F.multipleOf(Ss1, t.profile) : 0), 0);
  ok('if the cash still runs out, part of every stake in a spun-off company is sold at the forced-sale price, and the factory lives on', ks > 0 && !Rs1.summary.woundUpAt && Rn.summary.woundUpAt === mS && Rs1.summary.cashOut === mS && Rs1.months.every(r => r.cash >= -1e-6) &&
    near(sale.amount, sale.share * heldBefore * Ss1.windUp.recover / 100, 1) && near(Rs1.months[mS - 1].stakeSale, sale.amount) && Rs1.companies.every((t, i) => !t.off[mS] || near(t.own[mS], Rthr.companies[i].own[mS] * (1 - sale.share), 1e-9)) &&
    near(Rs1.summary.totals.stakeSale, Rs1.summary.stakeSales.reduce((a, x) => a + x.amount, 0), 1) && Rs1.summary.capitalNeed === Rthr.summary.capitalNeed && Rs1.months[mS - 1].paused === 1,
    'future ' + ks + ': in month ' + mS + ' it sells ' + (sale.share * 100).toFixed(1) + '% of its spun-off stakes for ' + kr(sale.amount) + '; without that it is wound up that month');
  for (const c of F.checks(Rs1)) if (!c.ok) ok(c.text, false);
  const Iy = F.investorReturns(Rs1, Ss1), In = F.investorReturns(Rn, Sn), Ithr = F.investorReturns(Rthr, Ss1);
  ok('selling stakes cheaply costs the owners, but far less than a wind-up', Iy.end.tvpi > In.end.tvpi && Iy.end.tvpi < Ithr.end.tvpi, 'multiple ' + Iy.end.tvpi.toFixed(2) + '× with the sale, ' + In.end.tvpi.toFixed(2) + '× wound up, ' + Ithr.end.tvpi.toFixed(2) + '× had the shortfall cost nothing');
  const poorS = F.planOf('deck'); poorS.capital[0].amount = 20e6; const Rpoor = F.run(poorS);
  ok('with no spun-off stakes to sell, or too few, it is wound up as before', Rpoor.summary.woundUpAt > 0 && Rpoor.summary.stakeSales.length === 0 && Rpoor.summary.cashOut === Rpoor.summary.woundUpAt, 'month ' + Rpoor.summary.woundUpAt);
  ok('a factory with plenty of money never pauses', F.run(rich).summary.paused === 0 && F.run(rich).summary.skipped === 0);
  const Qn = F.planOf('deck'); Qn.response.sell = false; const Rw = F.run(Qn), Ww = Rw.summary.woundUpAt, Rf = F.run(Qn, { through: true });
  ok('a wound-up run is the same as the run that carries the shortfall, up to the month the money runs out', Ww > 0 && Rw.months.slice(0, Ww - 1).every((r, k) => JSON.stringify(r) === JSON.stringify(Rf.months[k])) && Rw.companies.every(t => !t.skipped || t.skipped <= Ww) && Rw.summary.paused === Rw.months.filter(r => r.paused).length,
    'wound up in month ' + Ww);

  // beliefs drawn per future
  const Bf = F.planOf('custom'), before = JSON.stringify(Bf), keys = ['breakout', 'tail', 'multiple', 'price', 'growth', 'hire', 'spingrowth', 'exit'];
  const qs = []; for (let k = 1; k <= 3000; k++) qs.push(F.drawFuture(Object.assign({}, Bf, { intake: Object.assign({}, Bf.intake, { y1: 0, later: 0 }) }), k).drawn.beliefs);
  const qt = (key, p) => { const a = qs.map(q => q[key]).sort((x, y) => x - y); return a[Math.round(p * (a.length - 1))]; };
  const corr = (x, y) => { const mx = qs.reduce((a, q) => a + q[x], 0) / qs.length, my = qs.reduce((a, q) => a + q[y], 0) / qs.length; let sxy = 0, sx = 0, sy = 0; for (const q of qs) { sxy += (q[x] - mx) * (q[y] - my); sx += (q[x] - mx) ** 2; sy += (q[y] - my) ** 2; } return sxy / Math.sqrt(sx * sy); };
  ok('each belief is drawn per future so that 8 futures in 10 fall inside the range tested, around the value set', keys.every(key => near(qt(key, 0.1), -1, 0.1) && near(qt(key, 0.9), 1, 0.1) && near(qt(key, 0.5), 0, 0.08)) && JSON.stringify(Bf) === before,
    keys.map(key => key + ' ' + qt(key, 0.1).toFixed(2) + '..' + qt(key, 0.9).toFixed(2)).slice(0, 3).join(', ') + ', …');
  ok('sales follow the market, and the other beliefs are drawn on their own', near(corr('exit', 'multiple'), 0.7, 0.05) && Math.abs(corr('price', 'growth')) < 0.06 && Math.abs(corr('hire', 'multiple')) < 0.06, 'correlation of sales with prices ' + corr('exit', 'multiple').toFixed(2));
  const d5 = F.drawFuture(Bf, 5), q5 = d5.drawn.beliefs;
  ok('a drawn future carries its beliefs: the plan it returns has them set, and the plan it came from is untouched', near(d5.val.multiples.strong, 8 * F.beliefAt('multiple', 1, q5.multiple)) && near(d5.profiles.strong.price, Bf.profiles.strong.price * F.beliefAt('price', 1, q5.price)) && near(d5.exit.rate, Math.min(99, F.beliefAt('exit', Bf.exit.rate, q5.exit))) &&
    near(d5.newCompany.hireMrr, F.beliefAt('hire', Bf.newCompany.hireMrr, q5.hire)) && near(d5.profiles.average.tail, Math.max(0, Bf.profiles.average.tail + F.beliefAt('growth', 0, q5.growth))) && JSON.stringify(Bf) === before && near(F.beliefAt('multiple', 8, -1), 4.8) && near(F.beliefAt('multiple', 8, 1), 12.8) && near(F.beliefAt('growth', 7, -1), 4));
  const half = F.planOf('custom'); half.beliefs.width = 50; const fixed = F.planOf('custom'); fixed.beliefs.draw = false; const pin = F.planOf('custom'); pin.beliefs.fixed = { price: true };
  ok('the width scales the ranges, draw: false keeps every belief as set, and a belief can be held still', near(F.drawFuture(half, 5).drawn.beliefs.price, q5.price / 2) && !Object.keys(F.drawFuture(fixed, 5).drawn.beliefs).length && F.drawFuture(fixed, 5).profiles === fixed.profiles &&
    F.drawFuture(pin, 5).drawn.beliefs.price === undefined && F.drawFuture(pin, 5).profiles.strong.price === pin.profiles.strong.price && near(F.drawFuture(pin, 5).drawn.beliefs.growth, q5.growth));
  const fDraw = F.futures(Bf, 200, { light: true }), fFix = F.futures(fixed, 200, { light: true });
  ok('with the beliefs drawn the futures spread wider than with every belief at the value set', fDraw.inv.tvpi[2] - fDraw.inv.tvpi[0] > fFix.inv.tvpi[2] - fFix.inv.tvpi[0],
    'multiple ' + fDraw.inv.tvpi.map(v => v.toFixed(2)).join('/') + '× drawn, ' + fFix.inv.tvpi.map(v => v.toFixed(2)).join('/') + '× fixed; wound up in ' + Math.round(fDraw.pWoundUp * 100) + '% against ' + Math.round(fFix.pWoundUp * 100) + '%');
  const dr = F.drivers(Bf), sm = F.sensitivityOf(Bf, dr.find(d => d.key === 'multiple'), 40), sk = F.sensitivityByKey(Bf, 'multiple', 40);
  ok('every driver says whose it is, the beliefs drawn are the ones with a range, and a driver can be run by its key', dr.every(d => (d.kind === 'belief' || d.kind === 'lever') && d.drawn === (d.key in F.BELIEFS)) && dr.filter(d => d.kind === 'lever').map(d => d.key).join() === 'intake,cocost,team,rules,spin' &&
    sm.hi.tvpi > sm.lo.tvpi && JSON.stringify(sm) === JSON.stringify(sk) && sm.kind === 'belief' && F.sensitivityByKey(Bf, 'nope', 5) === null, 'multiples at the low and high end: ' + sm.lo.tvpi.toFixed(2) + '× and ' + sm.hi.tvpi.toFixed(2) + '×');

  // seats and team
  const T1 = F.planOf('custom'), Rt1 = F.run(T1, { through: true }), T0 = F.planOf('custom'); T0.seats.extra = 0; const Rt0 = F.run(T0, { through: true });
  const overSeats = Rt1.months.reduce((a, r) => a + Math.max(0, r.nFounders - T1.seatCap), 0);
  ok('people above the seats cost money: ' + T1.seats.extra + ' SEK a month each, as part of the fixed costs', overSeats > 0 && near(Rt1.summary.totals.seatCost, overSeats * T1.seats.extra, 1) && Rt0.summary.totals.seatCost === 0 && Rt1.months.every(r => near(r.seatCost, Math.max(0, r.nFounders - T1.seatCap) * T1.seats.extra)) && Rt1.summary.totals.fixed > Rt0.summary.totals.fixed,
    kr(Rt1.summary.totals.seatCost) + ' over the period');
  const Tw = F.planOf('custom'); Tw.seats.wait = true; Tw.response.pauseBelow = 0; const Rtw = F.run(Tw, { through: true });
  ok('with seats.wait no company starts while every seat is taken', Rtw.summary.skipped > 0 && Rtw.companies.filter(t => t.skipped).every(t => /seat/.test(t.reason) && Rtw.months[t.skipped - 2].nFounders >= Tw.seatCap) && Rtw.months.every((r, k) => k === 0 || Rtw.months[k - 1].nFounders < Tw.seatCap || Rtw.companies.every(t => t.equity || t.start !== r.m || t.skipped)),
    Rtw.summary.skipped + ' companies not started for want of a seat');
  const U1 = F.planOf('deck'); U1.response.pauseBelow = 0; const Ru1 = F.run(U1, { through: true }), U0 = F.planOf('deck'); U0.response.pauseBelow = 0; U0.autoStaff.on = false; const Ru0 = F.run(U0, { through: true });
  const load = 1 + U1.loadPct / 100;
  ok('when the companies outnumber what the team can support, operators are hired, and let go when no longer needed', Ru1.summary.autoStaffPeak > 0 && Ru1.months.every(r => r.nActive <= r.capacity && near(r.staff, r.nAuto * U1.autoStaff.salary * load) && r.nAuto === Math.max(0, Math.ceil(r.nActive / U1.perOperator) - r.nPartners - (r.nStaff - r.nAuto))) &&
    Ru0.months.some(r => r.nActive > r.capacity) && Ru0.summary.autoStaffPeak === 0, 'up to ' + Ru1.summary.autoStaffPeak + ' operators hired; without them the team is short in ' + Ru0.months.filter(r => r.nActive > r.capacity).length + ' months');
  const Wg = F.planOf('custom'); Wg.salaryGrowth = 2; Wg.response.pauseBelow = 0; const Wg0 = F.planOf('custom'); Wg0.response.pauseBelow = 0;   // no pause, so the same companies start in both
  const Rwg = F.run(Wg, { through: true }), Rw0 = F.run(Wg0, { through: true });
  ok('salaries that rise faster than prices cost more every year', near(Rwg.months[12].partners, Rw0.months[12].partners * 1.02, 1) && near(Rwg.months[0].partners, Rw0.months[0].partners) && near(Rwg.months[120].partners, Rw0.months[120].partners * Math.pow(1.02, 10), 1) && Rwg.summary.totals.coPeople > Rw0.summary.totals.coPeople);

  // rules that are off unless set
  const mini = o => Object.assign(off(F.defaults()), { partners: [], staff: [], fixed: [], capital: [{ label: 'c', month: 1, amount: 500e6 }], companies: [] }, o);
  const co = o => Object.assign({ id: 1, name: 'T', profile: 'average', start: 1, killAt: 0, keep: true, rules: true, people: 1, salary: 50000, other: 0 }, F.curveDefaults({ curve: [{ m: 1, n: 10 }, { m: 13, n: 22 }], tailMode: 'add', tail: 1, churn: 10, price: 10000, margin: 100 }), o);
  const Sc = mini({ companies: [co({ cac: 20000 })] }), Rc = F.run(Sc), tc = Rc.companies[0], Rc0 = F.run(mini({ companies: [co({})] }));
  ok('winning a customer costs `cac`: the growth in the month plus those that replace the ones who left', near(tc.acq[1], 10 * 20000) && near(tc.acq[2], (11 - 10 * 0.9) * 20000) && near(Rc.months[1].coAcq, tc.acq[2]) && near(Rc.summary.totals.coAcq, tc.acq.reduce((a, b) => a + b, 0), 1) &&
    near(Rc0.summary.endCash - Rc.summary.endCash, (Rc.summary.totals.coAcq - (Rc0.summary.totals.founderShare - Rc.summary.totals.founderShare)) - (Rc0.summary.totals.dist - Rc.summary.totals.dist), 1) && Rc0.summary.totals.coAcq === 0, kr(Rc.summary.totals.coAcq) + ' over the period');
  for (const c of F.checks(Rc)) if (!c.ok) ok(c.text, false);
  const S2 = mini({ companies: [co({})] }); S2.rules.review2Month = 24; S2.rules.review2Mrr = 400000; const t2 = F.run(S2).companies[0];
  const S2b = mini({ companies: [co({})] }); S2b.rules.review2Month = 24; S2b.rules.review2Mrr = 100000;
  ok('a second review stops a company that passed the first but stayed small', t2.killedAt === 24 && /second review/.test(t2.reason) && t2.mrr[12] >= S2.rules.reviewMrr && !F.run(S2b).companies[0].killedAt && !Rc0.companies[0].killedAt, 'stopped in month ' + t2.killedAt + ' at ' + kr(t2.mrr[24]) + ' a month');
  const S3 = mini({ companies: [co({ u: [0.5, 0.5, 0.5, 0.5] })] }); S3.rules.failYearly = 20; const t3 = F.run(S3).companies[0], due = S3.rules.reviewMonth + Math.round(Math.log(0.5) / Math.log(0.8) * 12);
  const many3 = off(F.defaults()); Object.assign(many3.intake, { y1: 3000, later: 0, years: 1, success: 100, breakout: 0 }); many3.years = 6; many3.rules.failYearly = 20; many3.spin.mrr = 0; many3.companies = F.generateCompanies(Object.assign({}, many3, { companies: [] }));
  const paths3 = many3.companies.map(c => F.companyPath(c, many3)), lost3 = paths3.filter(t => /Lost its customers/.test(t.reason) && t.killedAt - t.start + 1 <= many3.rules.reviewMonth + 36).length / paths3.length;
  ok('with a yearly chance of failing, a company inside the factory loses its customers at that rate from its first review on', t3.killedAt === due && /Lost its customers/.test(t3.reason) && near(lost3, 1 - Math.pow(0.8, 3), 0.03) && !Rc0.companies[0].killedAt,
    'a company with a middling draw is lost in month ' + t3.killedAt + '; ' + Math.round(lost3 * 100) + '% of 3,000 are lost within three years of the review (set: ' + Math.round((1 - Math.pow(0.8, 3)) * 100) + '%)');
  const flat = co({ profile: 'strong', curve: [{ m: 1, n: 100 }], tail: 10, churn: 10 }), grow = co({ profile: 'strong', curve: [{ m: 1, n: 100 }, { m: 49, n: 500 }], tail: 0, churn: 0 }), weak = co({ profile: 'weak', curve: [{ m: 1, n: 100 }], tail: 10, churn: 10 });
  const Sm = k => { const s = mini({ companies: [k] }); s.spin.mrr = 0; s.val.mature = 3; s.val.fullGrowth = 50; return s; }, stakeOf = (s, m) => F.run(s).months[m - 1].stake / 0.4 / (F.run(s).companies[0].mrr[m] * 12);
  const g25 = F.run(Sm(grow)).companies[0], gr = g25.mrr[36] / g25.mrr[24] - 1;
  ok('a company that has stopped growing is valued at the mature multiple, a fast-growing one at its profile\'s, and it never raises a multiple', near(stakeOf(Sm(flat), 30), 3) && near(stakeOf(Sm(flat), 12), 8) && near(stakeOf(Sm(grow), 36), 3 + 5 * Math.min(1, gr / 0.5)) && near(stakeOf(Sm(grow), 14), 8) && near(stakeOf(Sm(weak), 30), 2) && near(stakeOf(mini({ companies: [flat], spin: Object.assign({}, F.defaults().spin, { mrr: 0 }) }), 30), 8),
    'no growth 3×, growing ' + Math.round(gr * 100) + '% a year ' + stakeOf(Sm(grow), 36).toFixed(1) + '×, growing over 50% a year 8×');

  // the many futures in pieces
  const C = F.planOf('custom'), all = F.futures(C, 60), parts = F.summarise(C, F.futureRows(C, 31, 60).concat(F.futureRows(C, 1, 30)).sort((a, b) => a.k - b.k));
  ok('the futures can be run in pieces, in any order, and summarised afterwards: future k is the same wherever it is run', JSON.stringify(all) === JSON.stringify(parts) && all.rows.length === 60 && all.rows.every(r => !('cash' in r) && !('founders' in r)) && JSON.stringify(F.futureRow(C, 17)) === JSON.stringify(F.futureRows(C, 17, 17)[0]));
  const E = all.examples, again = e => { const s = F.drawFuture(C, e.k), R = F.run(s); return F.investorReturns(R, s).end.tvpi; };
  ok('four example futures: a bad one, the middle one, a good one, and the typical one that runs out of money, each drawn again from its number', E.bad.tvpi <= E.middle.tvpi && E.middle.tvpi <= E.good.tvpi && near(E.bad.tvpi, all.inv.tvpi[0]) && near(E.good.tvpi, all.inv.tvpi[2]) && E.middle.k === all.example.k &&
    ['bad', 'middle', 'good', 'out'].every(k => E[k] && near(again(E[k]), E[k].tvpi, 1e-12)) && E.out.woundUp > 0, ['bad', 'middle', 'good', 'out'].map(k => k + ' ' + E[k].tvpi.toFixed(2) + '×').join(', '));
  ok('the futures also spread over cash back alone, and say how often something has to be done', near(all.inv.histDpi.reduce((a, x) => a + x.p, 0), 1, 1e-9) && near(all.inv.histDpi.filter(x => x.lo >= 1).reduce((a, x) => a + x.p, 0), all.inv.pDpi[1], 1e-9) && all.pAction >= all.pWoundUp && all.pAction >= all.pPaused && all.pAction <= all.pWoundUp + all.pPaused + all.pSold + 1e-9 && all.pCashOut >= all.pSold && all.pCashOut >= all.pWoundUp &&
    Object.keys(all.whyFail.beliefs).length === 8, 'intake paused in ' + Math.round(all.pPaused * 100) + '%, stakes sold in ' + Math.round(all.pSold * 100) + '%, wound up in ' + Math.round(all.pWoundUp * 100) + '%, any of them in ' + Math.round(all.pAction * 100) + '%');
  const Rv = F.run(C), Vv = F.valuation(Rv, C);
  ok('the stakes on the factory\'s books each month are the ones Holdings adds up', Rv.months.every((r, k) => near(r.stake, Vv.months[k].stake, 1e-3)) && JSON.stringify(F.investorReturns(Rv, C)) === JSON.stringify(F.investorReturns(Rv, C, Vv)));

  // one lever across a range
  const sw = F.sweep(C, 'capital', [60e6, 110e6, 220e6], 60), si = F.sweepOne(C, 'intake', 4, 30);
  ok('a lever can be swept: more money means running out less often, and at a set price a larger share for investors', sw[0].pWoundUp >= sw[1].pWoundUp && sw[1].pWoundUp >= sw[2].pWoundUp && sw[0].pWoundUp > sw[2].pWoundUp && sw[0].own < sw[1].own && sw[1].own < sw[2].own && near(sw[1].own, 110 / 310) && near(sw[2].own, 220 / 420) && si.started <= 4 * 12 + 2 && JSON.stringify(C) === JSON.stringify(F.planOf('custom')),
    sw.map(x => Math.round(x.value / 1e6) + ' MSEK: wound up in ' + Math.round(x.pWoundUp * 100) + '%, investors own ' + (x.own * 100).toFixed(1) + '%').join('; '));
  // a belief is swept by position, held there while the others are drawn: the low end is the sensitivity ranking's low end
  const gLo = F.sweepOne(C, 'growth', -1, 60), gSens = F.sensitivityByKey(C, 'growth', 60, 'lo').lo, g0 = F.sweepOne(C, 'growth', 0, 60), bg = F.breakPoint(C, 'growth', -2, 1, 'pWoundUp', 0.10, 60);
  ok('a belief can be swept too, and a sweep and the ranking mean the same by the same names', near(gLo.pWoundUp, gSens.pWoundUp) && near(gLo.pShort, gSens.pShort) && gSens.pOut === gSens.pShort && near(gLo.minCash, gSens.minCash, 1) && near(gLo.tvpi[1], gSens.tvpi) && gLo.pWoundUp > g0.pWoundUp &&
    bg.value != null && bg.value > -2 && bg.value <= 1 && bg.points.find(x => x.value === bg.hi).pWoundUp < 0.1 && bg.points.find(x => x.value === bg.lo).pWoundUp >= 0.1,
    'growth at the low end of its range: wound up in ' + Math.round(gLo.pWoundUp * 100) + '% against ' + Math.round(g0.pWoundUp * 100) + '% as set; under one in ten from position ' + bg.value.toFixed(2) + ', which is ' + F.beliefAt('growth', +C.profiles.strong.tail, bg.value).toFixed(1) + '% a month for a breakout');
  const bp = F.breakPoint(C, 'capital', 60e6, 400e6, 'pWoundUp', 0.10, 60), none = F.breakPoint(C, 'capital', 60e6, 70e6, 'pWoundUp', 0.0001, 20);
  ok('a break point is found by halving: the least money that brings the chance of a wind-up under one in ten', bp.value > 60e6 && bp.value <= 400e6 && bp.hi - bp.lo <= F.SWEEPS.capital.step + 1 && bp.points.find(x => x.value === bp.hi).pWoundUp < 0.10 && bp.points.find(x => x.value === bp.lo).pWoundUp >= 0.10 && none.value === null,
    Math.round(bp.value / 1e6) + ' MSEK (in 60 futures), after ' + bp.points.length + ' runs');

  const t1 = Date.now(); F.futureRows(F.planOf('custom'), 1, 500); const tc5 = Date.now() - t1, t2s = Date.now(); F.futureRows(F.planOf('deck'), 1, 500); const td5 = Date.now() - t2s;
  console.log('  500 futures on one thread: custom plan ' + tc5 + ' ms, deck plan ' + td5 + ' ms');
}

console.log('\nThe types file');
{
  // engine.d.ts is read as text: the names it lists for each shape must be the names the engine really returns
  const dts = fs.readFileSync(path.join(__dirname, 'engine.d.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const fieldsOf = name => {
    const at = dts.search(new RegExp('interface ' + name + '\\b[^{]*{')), open = dts.indexOf('{', at), names = [];
    const take = part => { const m = part.match(/^\s*([A-Za-z_$][\w$]*)\??\s*[:(]/); if (m) names.push(m[1]); };
    let depth = 0, part = '';
    for (let i = open + 1; i < dts.length; i++) {
      const ch = dts[i];
      if (ch === '}' && depth === 0) break;
      if ('{<(['.includes(ch)) depth++; else if ('}>)]'.includes(ch) && !(ch === '>' && dts[i - 1] === '=')) depth--;
      if (ch === ';' && depth === 0) { take(part); part = ''; } else part += ch;
    }
    take(part);   // the last name of a one-line shape has no semicolon after it
    return names;
  };
  const C = F.planOf('custom'), Rt = F.run(C), same = (name, obj, optional) => { const want = fieldsOf(name), have = Object.keys(obj), miss = have.filter(k => !want.includes(k)), extra = want.filter(k => !have.includes(k) && !(optional || []).includes(k)); return { ok: !miss.length && !extra.length, why: (miss.length ? 'not in the types: ' + miss.join(', ') : '') + (extra.length ? ' not in the engine: ' + extra.join(', ') : '') }; };
  const tests = [['Engine', F], ['Month', Rt.months[0]], ['Summary', Rt.summary], ['CompanyPath', Rt.companies[0]], ['RunResult', Rt], ['InvestorReturns', F.investorReturns(Rt, C)], ['InvestorMonth', F.investorReturns(Rt, C).end],
    ['FutureRow', F.futureRow(C, 1)], ['FuturesSummary', F.futures(C, 4)], ['FounderRow', F.founders(Rt, C)[0]], ['SweepPoint', F.sweepOne(C, 'pause', 9, 3)], ['SensitivityPoint', F.sensitivityOf(C, null, 3), ['label']],
    ['Plan', F.defaults(), ['drawn']], ['Curve', F.curveDefaults({})]].map(([name, obj, optional]) => [name, same(name, obj, optional)]);
  ok('engine.d.ts names exactly what the engine exports and returns', tests.every(t => t[1].ok), tests.filter(t => !t[1].ok).map(t => t[0] + ': ' + t[1].why).join('; ') || tests.length + ' shapes compared');
}

console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll checks passed');
process.exit(failed ? 1 : 0);
