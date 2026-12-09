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
const one = Object.assign(F.defaults(), { companies: [{ id: 1, name: 'Test', profile: 'none', start: 1, killAt: 0, people: 1, salary: 50000, other: 0, curve: [] }], partners: [], staff: [], fixed: [], capital: [] });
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
ok('money from the sale is paid to the cap table at the next year end, and investors get their share', Is.end.cashBack > 0 && Math.abs(Rs.summary.totals.dist + Rs.summary.owedAtEnd - Rs.summary.totals.exits - Rs.summary.totals.capTable) < 1 && Math.abs(Is.end.cashBack - Rs.summary.totals.dist * 0.33) < 1, kr(Is.end.cashBack) + ' to investors of ' + kr(Rs.summary.totals.dist) + ' paid out');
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
const poor = F.defaults(); poor.capital = [{ label: 'c', month: 1, amount: 40000000 }]; poor.raise.on = true;
const Rp = F.run(poor), rz = Rp.summary.raises[0], Ip = F.investorReturns(Rp, poor);
ok('a follow-on round is raised before the money runs out, and cash never goes below zero', Rp.summary.raises.length >= 1 && Rp.months.every(r => r.cash >= 0) && Rp.summary.cashOut > rz.m, Rp.summary.raises.map(x => kr(x.amount) + ' in month ' + x.m + ' for ' + Math.round(x.sold * 100) + '%').join('; '));
for (const c of F.checks(Rp)) if (!c.ok) ok(c.text, false);
const mr = Rp.months[rz.m - 1], ownB = Ip.months[rz.m - 2].own, ownA = Ip.months[rz.m - 1].own;
ok('priced at the model\'s value, the round changes investors\' share but not what it is worth that month', Math.abs(ownA - ownB * (1 - rz.sold)) < 1e-12 && Math.abs(ownA * (mr.cash + mr.stake) - ownB * (mr.cash - mr.raised + mr.stake)) < 1, (ownB * 100).toFixed(1) + '% → ' + (ownA * 100).toFixed(1) + '%');
const off = F.defaults(); off.capital = poor.capital; off.raise.on = false;
const Ro = F.run(off, { through: true });
ok('follow-on money is never paid out: with rounds on, or with the shortfall carried at no cost, the payouts, the gap and the cash on the planned capital are the same', Ro.summary.raises.length === 0 && Ro.summary.cashOut === Rp.summary.cashOut && Math.abs(Ro.summary.capitalNeed - Rp.summary.capitalNeed) < 1 && Math.abs(Ro.summary.endCashOwn - Rp.summary.endCashOwn) < 1 && Rp.months.every((r, k) => Math.abs(r.dist - Ro.months[k].dist) < 1 && Math.abs(r.cashOwn - Ro.months[k].cash) < 1),
  'gap ' + kr(Ro.summary.capitalNeed) + ' vs ' + kr(Rp.summary.capitalNeed) + ', paid out ' + kr(Ro.summary.totals.dist) + ' vs ' + kr(Rp.summary.totals.dist));
// the same on the realistic file over ten years, where a company is sold and there is money to pay out
const realDoc = JSON.parse(fs.readFileSync(path.join(dir, 'factory-realistic.json'), 'utf8'));
const realS = on => { const s = F.defaults(), r = F.importCompanies(s, realDoc); s.companies = r.companies; Object.assign(s.intake, r.intake); s.years = 10; s.raise.on = on; return s; };
const Ron = F.run(realS(true)), Roff = F.run(realS(false), { through: true });
ok('realistic file, ten years: payouts and the gap do not depend on whether a follow-on round is raised', Ron.summary.raises.length > 0 && Math.abs(Ron.summary.totals.dist - Roff.summary.totals.dist) < 1 && Math.abs(Ron.summary.capitalNeed - Roff.summary.capitalNeed) < 1 && Math.abs(Ron.summary.endCashOwn - Roff.summary.endCash) < 1,
  'gap ' + kr(Ron.summary.capitalNeed) + ', paid out ' + kr(Ron.summary.totals.dist) + ', owed ' + kr(Ron.summary.owedAtEnd));
for (const c of F.checks(Ron)) if (!c.ok) ok(c.text, false);
const lowRes = realS(true); lowRes.investors.reserve = 0; lowRes.exit.rate = 30;
const Rl = F.run(lowRes);
ok('even with no reserve, a payout never leaves so little that a round is raised straight after', Rl.summary.totals.dist > 0 && Rl.months.every(r => !(r.dist > 0 && Rl.summary.raises.some(x => x.m > r.m && x.m <= r.m + 3))), kr(Rl.summary.totals.dist) + ' paid out, rounds in months ' + (Rl.summary.raises.map(x => x.m).join(', ') || 'none'));
// planned capital in tranches
const tr = F.defaults(); tr.raise.on = true; tr.capital = [{ label: 'a', month: 1, amount: 50000000 }, { label: 'b', month: 30, amount: 50000000 }];
const Rt = F.run(tr), late = F.defaults(); late.raise.on = true; late.capital = [{ label: 'a', month: 13, amount: 100000000 }];
const Rlate = F.run(late), trOff = F.defaults(); trOff.capital = tr.capital; trOff.raise.on = false;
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
const stt = F.stress(F.defaults());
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
const dry = F.defaults(); dry.capital = [{ label: 'c', month: 1, amount: 40000000 }];
const Rd = F.run(dry), Rfree = F.run(dry, { through: true }), W = Rd.summary.woundUpAt, Id = F.investorReturns(Rd, dry), fd = F.founders(Rd, dry);
ok('with no follow-on round, the month the factory cannot pay its costs it is wound up, and that is the month the cash would have gone below zero', W > 0 && W === Rfree.summary.cashOut && !Rfree.summary.woundUpAt && Rfree.months[W - 1].cash < 0 && Rd.summary.cashOut === W, 'month ' + W);
for (const c of F.checks(Rd)) ok(c.text, c.ok);
ok('the gap still says how much more capital the plan needed', Math.abs(Rd.summary.capitalNeed - Rfree.summary.capitalNeed) < 1 && Rd.summary.capitalNeed > 0 && Rd.summary.minCashMonth === Rfree.summary.minCashMonth, kr(Rd.summary.capitalNeed));
ok('after the wind-up the investors hold nothing on paper: what they got in cash is all they get', Id.end.paper === 0 && Math.abs(Id.end.tvpi - Id.end.dpi) < 1e-12 && Math.abs(Id.end.cashBack - Rd.summary.totals.dist * 0.33) < 1 && Rd.summary.breakEven === 0, 'multiple ' + Id.end.tvpi.toFixed(2) + '× against ' + F.investorReturns(Rfree, dry).end.tvpi.toFixed(2) + '× if the shortfall cost nothing');
const dry0 = JSON.parse(JSON.stringify(dry)); dry0.windUp.recover = 0; const dry1 = JSON.parse(JSON.stringify(dry)); dry1.windUp.recover = 100;
const R0 = F.run(dry0), R100 = F.run(dry1);
ok('what the owners get at the wind-up is the sale of the stakes less the unpaid bills', R0.summary.totals.windUp === 0 && R0.summary.endCash < 0 && R100.summary.totals.windUp > Rd.summary.totals.windUp && Math.abs(R100.summary.totals.liquidation - 2 * Rd.summary.totals.liquidation) < 1 && Math.abs(Rd.summary.totals.windUp - Math.max(0, Math.floor(Rd.summary.totals.liquidation + R0.summary.endCash))) < 1,
  'stakes sold for ' + kr(Rd.summary.totals.liquidation) + ', bills ' + kr(-R0.summary.endCash) + ', owners ' + kr(Rd.summary.totals.windUp));
const born = Rd.companies.filter(t => !t.equity && !t.unborn);
ok('companies inside are closed, later ones never start, and spun-off founders keep their part', Rd.summary.closed > 0 && Rd.companies.some(t => t.unborn) && Rd.companies.filter(t => t.unborn).every(t => t.start > W && t.phase.every(x => !x)) && fd.length === born.length && fd.filter(x => x.outcome === 'closed').length === Rd.summary.closed && Rd.summary.started === Rd.companies.filter(t => !t.unborn).length &&
  Rd.companies.filter(t => t.spunAt).every(t => t.spunAt <= W) && fd.filter(x => x.outcome === 'spun').every(x => x.paper > 0),
  Rd.summary.closed + ' closed, ' + Rd.companies.filter(t => t.unborn).length + ' never started, ' + Rd.summary.spun + ' spun off before');
const dryOn = JSON.parse(JSON.stringify(dry)); dryOn.raise.on = true;
ok('with a follow-on round switched on the factory is not wound up', !F.run(dryOn).summary.woundUpAt && F.run(dryOn).summary.raises.length > 0);
ok('a factory whose money lasts is not touched by any of this', !s.woundUpAt && s.totals.liquidation === 0 && F.run(S, { through: true }).summary.endCash === s.endCash);
// the optimised plan
const OP = F.optimalPlan(), Rop = F.run(OP), fop = F.futures(OP, 300, { light: true }), capOp = OP.capital.reduce((a, k) => a + k.amount, 0);
const defPlan = F.defaults(); F.applySource(defPlan, 'factory'); defPlan.companies = defPlan.companies.filter(c => c.keep);
const fpl = F.futures(defPlan, 300, { light: true }), Oc = require('./data/optimise.js'), fb = F.futures(Oc.build({ capital: 110, y1: 10, later: 22, years: 3, review: 8, lean: true, raise: 0 }, F.OPTIMAL.seed), 300, { light: true });
ok('the optimised plan is the one the search found: 110 MSEK at 200 MSEK before the money, on the factory\'s own odds', capOp === 110e6 && Math.abs(OP.investors.own - 100 * 110 / 310) < 0.05 && F.sourceOf(OP).key === 'factory' && !OP.raise.on && OP.companies.filter(c => c.keep).length === 2 && Math.abs(fb.inv.tvpi[1] - fop.inv.tvpi[1]) < 1e-9 && fb.pWoundUp === fop.pWoundUp,
  OP.companies.length + ' companies, investors ' + OP.investors.own + '%');
for (const c of F.checks(Rop)) if (!c.ok) ok(c.text, false);
ok('it lasts on its own money, fits the seats and stays within what the team can support', !Rop.summary.woundUpAt && fop.pWoundUp <= 0.10 && fop.peak[1] <= OP.seatCap && fop.pOver <= 0.10 && Rop.months.every(r => r.nActive <= r.capacity),
  'wound up in ' + Math.round(fop.pWoundUp * 100) + '% of 300 futures, people at most ' + fop.peak[1] + ' in the typical one, lowest cash ' + kr(Rop.summary.minCash));
ok('it does far better than the default plan on the same odds', fop.inv.tvpi[1] > 3 * fpl.inv.tvpi[1] && fop.inv.tvpi[0] > 1 && fop.pWoundUp < fpl.pWoundUp,
  'multiple ' + fop.inv.tvpi.map(v => v.toFixed(2)).join('/') + '× against ' + fpl.inv.tvpi.map(v => v.toFixed(2)).join('/') + '×; this draw ' + F.investorReturns(Rop, OP).end.tvpi.toFixed(2) + '×');
// sources of the odds
const src0 = F.sourceOf(F.defaults()), ycS = F.defaults().companies.filter(c => c.yc), nOf = k => ycS.filter(c => c.profile === k).length;
ok('the default odds are the YC sample\'s, counted from its 50 companies', src0 && src0.key === 'yc-w19-b2b' && src0.sample && src0.success === Math.round(100 * (nOf('strong') + nOf('average')) / 50) && src0.breakout === Math.round(100 * nOf('strong') / (nOf('strong') + nOf('average'))) && src0.noTraction === Math.round(100 * nOf('none') / (nOf('weak') + nOf('none'))), src0 && src0.success + '/' + src0.breakout + '/' + src0.noTraction);
const pickS = F.defaults();
ok('every source sets the three odds, and changing one by hand makes it custom', F.SOURCES.every(x => { const q = F.applySource(pickS, x.key), m = F.sourceOf(pickS); return q === x && m === x && [x.success, x.breakout, x.noTraction].every(v => v >= 0 && v <= 100) && x.name && x.note; }) && new Set(F.SOURCES.map(x => x.key)).size === F.SOURCES.length && (pickS.intake.success += 1, F.sourceOf(pickS) === null) && F.applySource(pickS, 'nope') === null,
  F.SOURCES.map(x => x.key + ' ' + x.success + '/' + x.breakout + '/' + x.noTraction).join(', '));

const t0 = Date.now(), fu = F.futures(F.defaults(), 200);
ok('the many futures give ranges for investors and founders', fu.pWoundUp === fu.pCashOut && fu.inv.tvpi[0] <= fu.inv.tvpi[1] && fu.inv.tvpi[1] <= fu.inv.tvpi[2] && Math.abs(fu.inv.hist.reduce((a, x) => a + x.p, 0) - 1) < 1e-9 && fu.inv.byYear.length === F.defaults().years && fu.founders.n > 0,
  'total multiple ' + fu.inv.tvpi.map(v => v.toFixed(2)).join('/') + '×, ' + Math.round(fu.inv.pTvpi[1] * 100) + '% of futures at 1× or more');
console.log('  200 futures in ' + (Date.now() - t0) + ' ms: the factory runs out of money and is wound up in ' + Math.round(fu.pCashOut * 100) + '%, gap P10/50/90 ' + fu.gap.map(v => Math.round(v / 1e6) + 'M').join('/') + ', profitable month P10/50/90 ' + fu.breakEven.join('/') + ', success ' + fu.success.map(v => Math.round(v * 100) + '%').join('/'));
console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll checks passed');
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

process.exit(failed ? 1 : 0);
