// Searches for the plan that gives the factory's owners the most, on the factory's own odds.  Run: node data/optimise.js [out.json]
//
// What is searched (decisions the partners can take, each with a real trade-off in the model):
//   capital     how much is raised at the start, at the deck's price: 200 MSEK before the money, so investors get capital ÷ (200 + capital)
//   intake      companies in year one, companies a year after, and for how many years
//   review      the month of the first review (earlier stops weak companies sooner but also some slow good ones)
//   lean        after the last cohort's review the first round pays for two partners and one operator, not the whole team
//   raise       no second round (the factory is wound up if the money runs out), or a follow-on round from new investors
//               when six months of runway are left, sized for 12 or 24 months, priced at the factory's value in the model
//
// What is not searched, because the model only knows their cost and so would always cut them: salaries, the number of operators
// while companies are coming in, fixed costs, what a company costs. Nor the odds, prices or growth: those are assumptions, not choices.
//
// A plan counts only if, across the futures:
//   without a second round it is wound up in at most 10% of them;
//   with one, the first round alone lasts 30 months in 9 of 10 (time to have something to show a new investor);
//   people on the factory's books peak at the seat cap or under in the typical future;
//   companies exceed what the team can support in at most 10%.
// Among those, the best is the highest typical (median) multiple for the first investors after 8 years. Because the price is fixed,
// that is also the plan worth most to the founders and advisors: both are the factory's value ÷ (200 MSEK + capital).
//
// Four passes: every plan in 40 futures, the best 400 in 300, the best 25 in 1,500 futures drawn from other seeds
// (so the winner is not just the plan that was luckiest in the futures it was picked on), and last a finer search around the
// winner: capital in steps of 5 MSEK and intake in steps of 2 companies. Plans whose typical multiple is within 0.05 of the
// best cannot be told apart at 1,500 futures, so among those the one that does best in a bad future (1 in 10) wins.
// The first pass takes about half an hour on 7 cores. To run only the last one:  node data/optimise.js --around '{"capital":100,...}'
const { fork } = require('child_process'), os = require('os'), fs = require('fs'), path = require('path');
const F = require('../engine.js');
const PRE = 200;   // MSEK before the money (deck: 100 for 33%)

function build(c, seed) {
  const S = F.defaults();
  F.applySource(S, 'factory');
  if (seed) S.intake.seed = seed;
  S.capital = [{ label: 'Initial capital', month: 1, amount: c.capital * 1e6 }];
  S.investors.own = Math.round(1000 * c.capital / (PRE + c.capital)) / 10;
  Object.assign(S.intake, { y1: c.y1, later: c.later, years: c.years });
  S.rules.reviewMonth = c.review;
  if (c.lean) {
    const end = c.years * 12 + 12;   // the last cohort has had its review
    S.partners.forEach((p, i) => { if (i >= 2) p.end = end; });
    S.staff.forEach((p, i) => { if (i >= 1) p.end = end; });
  }
  S.raise.on = c.raise > 0; if (c.raise) S.raise.months = c.raise;
  S.companies = S.companies.filter(x => x.keep);   // Andrum and ArcadeForge; the rest are drawn in each future
  return S;
}
function measure(c, n, seed) {
  const S = build(c, seed), f = F.futures(S, n, { light: true }), r2 = v => Math.round(v * 100) / 100;
  const early = f.pCashOut > 0.1 && f.cashOutAt[0] < 30;
  return { c, n, tvpi: f.inv.tvpi.map(r2), dpi: f.inv.dpi.map(r2), irr: f.inv.irr.map(v => Math.round(v * 1000) / 10), p1: r2(f.inv.pTvpi[1]), p3: r2(f.inv.pTvpi[3]),
    woundUp: r2(f.pWoundUp), peak: f.peak[1], over: r2(f.pOver), own: f.own.map(v => Math.round(v * 1000) / 10), raised: f.raised.map(v => Math.round(v / 1e6)),
    gap: f.gap.map(v => Math.round(v / 1e6)), spun: f.spun, ok: (c.raise ? !early : f.pWoundUp <= 0.10) && f.peak[1] <= S.seatCap && f.pOver <= 0.10 };
}

if (process.argv[2] === 'worker') {
  process.on('message', job => process.send(job.list.map(c => measure(c, job.n, job.seed))));
} else if (require.main === module) {
  const grid = [];
  for (const capital of [40, 50, 60, 70, 80, 90, 100, 120, 150]) for (const y1 of [4, 6, 8, 10, 12]) for (const later of [8, 10, 12, 14, 16, 20, 24])
    for (const years of [2, 3, 4, 5]) for (const review of [8, 9, 10, 12]) for (const lean of [false, true]) for (const raise of [0, 12, 24])
      grid.push({ capital, y1, later, years, review, lean, raise });
  const W = Math.max(1, os.cpus().length - 1), workers = Array.from({ length: W }, () => fork(__filename, ['worker']));
  const pass = (list, n, seed) => new Promise(done => {
    const out = [], size = Math.max(1, Math.ceil(list.length / (W * 12))); let next = 0, busy = 0;
    const give = w => { if (next >= list.length) { if (!busy) done(out); return; } busy++; w.send({ list: list.slice(next, next += size), n, seed }); };
    workers.forEach(w => { w.removeAllListeners('message'); w.on('message', res => { out.push(...res); busy--; give(w); }); give(w); });
  });
  const rank = a => a.slice().sort((x, y) => y.tvpi[1] - x.tvpi[1] || y.tvpi[0] - x.tvpi[0]);
  const show = x => `${String(x.c.capital).padStart(3)}M  ${String(x.c.y1).padStart(2)} then ${String(x.c.later).padStart(2)}/yr × ${x.c.years}y  review m${String(x.c.review).padStart(2)}  ${x.c.lean ? 'lean' : 'full'}  ${x.c.raise ? 'round+' + x.c.raise : 'one round'}`.padEnd(62) +
    ` | multiple ${x.tvpi.join(' / ')} | cash back ${x.dpi.join(' / ')} | IRR ${x.irr.join(' / ')}% | ≥1× ${Math.round(x.p1 * 100)}% ≥3× ${Math.round(x.p3 * 100)}% | wound up ${Math.round(x.woundUp * 100)}% | peak ${x.peak}` + (x.c.raise ? ` | follow-on ${x.raised.join('/')}M, share left ${x.own.join('/')}%` : '');
  // pass 4: around a winner, in finer steps
  const refine = async w => {
    const near = [];
    for (let capital = w.capital - 20; capital <= w.capital + 20; capital += 5) for (let y1 = Math.max(4, w.y1 - 6); y1 <= Math.min(12, w.y1 + 6); y1 += 2) for (let later = Math.max(8, w.later - 4); later <= Math.min(24, w.later + 4); later += 2)
      near.push(Object.assign({}, w, { capital, y1, later }));
    const d = (await pass(near, 1500, 77)).filter(x => x.ok), top = Math.max(...d.map(x => x.tvpi[1]));
    const best = d.filter(x => x.tvpi[1] >= top - 0.05).sort((x, y) => y.tvpi[0] - x.tvpi[0] || y.tvpi[1] - x.tvpi[1]);
    console.log('\nPass 4, around ' + JSON.stringify(w) + ': ' + d.length + ' of ' + near.length + ' within the limits. Within 0.05 of the best typical multiple (' + top + '), best in a bad future first:');
    best.slice(0, 10).forEach(x => console.log('  ' + show(x)));
    console.log('\nThe plan: ' + JSON.stringify(best[0].c));
    return d;
  };
  const around = process.argv.indexOf('--around');
  if (around > 0) { refine(JSON.parse(process.argv[around + 1])).then(() => workers.forEach(w => w.kill())); return; }
  (async () => {
    const t0 = Date.now(), log = s => console.log(s);
    log(`${grid.length} plans, ${W} workers`);
    const a = await pass(grid, 40, 1), fa = a.filter(x => x.ok || (!x.c.raise && x.woundUp <= 0.2 && x.peak <= 37));
    log(`pass 1 (40 futures): ${a.filter(x => x.ok).length} plans within the limits, ${Math.round((Date.now() - t0) / 1000)} s`);
    const b = await pass(rank(fa).slice(0, 400).map(x => x.c), 300, 1), fb = b.filter(x => x.ok);
    log(`pass 2 (300 futures): ${fb.length} of ${b.length} within the limits, ${Math.round((Date.now() - t0) / 1000)} s`);
    // the best of each family, so a single-round plan and a follow-on plan are both checked on fresh futures
    const top = rank(fb), pick = top.slice(0, 15).concat(top.filter(x => !x.c.raise).slice(0, 10), top.filter(x => x.c.raise).slice(0, 5), top.filter(x => !x.c.lean).slice(0, 5));
    const uniq = [...new Map(pick.map(x => [JSON.stringify(x.c), x.c])).values()];
    const c = await pass(uniq, 1500, 77), fc = rank(c.filter(x => x.ok));
    log(`pass 3 (1,500 fresh futures): ${fc.length} of ${c.length} within the limits, ${Math.round((Date.now() - t0) / 1000)} s\n`);
    log('Best plans on fresh futures (multiple, cash back and IRR are low / typical / high):');
    fc.slice(0, 12).forEach(x => log('  ' + show(x)));
    for (const [name, f] of [['one round', x => !x.c.raise], ['with a follow-on round', x => x.c.raise], ['whole team kept', x => !x.c.lean], ['one round, whole team kept', x => !x.c.raise && !x.c.lean]]) {
      const g = fc.filter(f); log(`\nBest ${name}:`); g.slice(0, 3).forEach(x => log('  ' + show(x))); if (!g.length) log('  none within the limits');
    }
    const base = (await pass([{ capital: 100, y1: 20, later: 20, years: 3, review: 12, lean: false, raise: 0 }, { capital: 100, y1: 6, later: 14, years: 5, review: 12, lean: false, raise: 0 }], 1500, 77)).sort((x, y) => x.c.years - y.c.years);
    log('\nFor comparison, on the same futures:'); log('  default plan      ' + show(base[0])); log('  most-likely plan  ' + show(base[1]));
    const d = await refine(fc[0].c);
    if (process.argv[2]) fs.writeFileSync(path.resolve(process.argv[2]), JSON.stringify({ pass1: a, pass2: b, pass3: c, pass4: d, base }, null, 0));
    workers.forEach(w => w.kill());
  })();
}
module.exports = { build, measure, PRE };
