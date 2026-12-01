// Builds data/factory-realistic.json: the factory's most likely path, with five years of intake.  Run: node data/build_realistic.js
//
// Andrum and ArcadeForge: the base cases in engine.js (realCompanies).
// Intake: companies drawn by the engine with the factory's own odds below, from a seed chosen to be typical,
// so the file is one representative future rather than a lucky or unlucky one.
const fs = require('fs'), path = require('path'), F = require('../engine.js');

// How fast companies come in. Year 1 is light: the round closes in the first months, two partners (CEO, CFO) still
// run other companies, the CMO is not settled, and the CTO is handing Andrum over and building the factory kit.
// From year 2 the scouting pipeline, the kit and 4 partners + 3 operators can carry ~14 a year (~1 a month),
// which keeps live companies under the 35 founder seats and inside operator capacity (7 × 12).
//
// Odds. YC's Winter 2019 B2B sample: 52% succeeded, 18% of all broke out (see How it's calculated). Factory companies are
// one person with ~60k SEK a month and no venture round, picked from a Nordic pipeline rather than YC's ~1% acceptance rate,
// so fewer succeed and fewer break out. Against that: experienced operators, a working kit, a partner network with real
// distribution. That gave 35% succeeding and a quarter of those breaking out. Building with AI adds more product attempts in
// the first year and faster winners, but the same tools are open to every competitor, so the estimate is raised a little, not to YC's:
// 40% succeed, 30% of those break out (12% of all), and 45% of the failures never get a customer.
// The same odds as "The factory's own estimate" in engine.js (SOURCES), where the reasoning is written out.
const INTAKE = { y1: 6, later: 14, years: 5, success: 40, breakout: 30, noTraction: 45, spread: 35 };

const base = F.defaults();
Object.assign(base.intake, INTAKE);
// The draw is chosen on the intake years alone, so the file stays the same whatever period the page models.
base.years = INTAKE.years;
const real = base.companies.filter(c => c.keep);
// Andrum and ArcadeForge start in year one and take two of its places, as the engine counts them
const mix = F.outcomeMix(base.intake), total = F.generateCompanies(Object.assign({}, base, { companies: real })).length - real.length;
// expected count per profile, largest remainders
const exp = {}; let left = total;
for (const k of F.PROFILE_KEYS) { exp[k] = Math.floor(mix[k] * total); left -= exp[k]; }
F.PROFILE_KEYS.slice().sort((a, b) => (mix[b] * total % 1) - (mix[a] * total % 1)).slice(0, left).forEach(k => exp[k]++);

const runs = [];
for (let seed = 1; seed <= 3000; seed++) {
  const S = Object.assign({}, base, { intake: Object.assign({}, base.intake, { seed }), companies: real });
  const cos = F.generateCompanies(S), drawn = cos.filter(c => !c.keep);
  if (!F.PROFILE_KEYS.every(k => drawn.filter(c => c.profile === k).length === exp[k])) continue;
  // breakouts spread over the years like the rest: no more than half of them in years 1–2
  if (drawn.filter(c => c.profile === 'strong' && c.start <= 24).length > Math.ceil(exp.strong / 2)) continue;
  // cash at the end on the planned capital alone, before any follow-on round
  runs.push({ seed, cos, end: F.run(Object.assign({}, S, { companies: cos })).summary.endCashOwn });
}
if (!runs.length) throw new Error('no seed matched the expected mix');
runs.sort((a, b) => a.end - b.end);
const pick = runs[Math.floor(runs.length / 2)];

// intake companies get names that say when they start, e.g. "2028 #3"
const S0 = F.defaults(), yearOf = m => S0.startYear + Math.floor((S0.startMonth - 1 + m - 1) / 12), count = {};
const companies = pick.cos.map(c => {
  if (c.keep) return c;
  const y = yearOf(c.start); count[y] = (count[y] || 0) + 1;
  return Object.assign({}, c, { name: y + ' #' + count[y], notes: 'Drawn by the engine at the factory\'s odds (seed ' + pick.seed + '): ' + S0.profiles[c.profile].name + ' profile, luck ×' + c.luck + '. A placeholder for a company not yet chosen.' });
});

const doc = {
  format: 'factory-companies', version: 1,
  title: 'The factory: most likely path',
  description: 'Andrum and ArcadeForge on their base cases, plus ' + total + ' new companies over five years of intake (4 in year one beside them, then 14 a year) at the factory\'s own odds: ' +
    F.PROFILE_KEYS.map(k => exp[k] + ' ' + S0.profiles[k].name).join(', ') + '. The draw is the median of ' + runs.length + ' draws with exactly that mix, so it is a typical future, not a lucky one.',
  asOf: '2026-11-30',
  reasoning: [
    'Intake is slow in year one: the round closes in the first months, the CEO and CFO still run other companies, the CMO is undecided, and the CTO is handing Andrum over. From year two, about one company a month.',
    'Odds are below YC\'s (52% succeed, 18% break out): one-person companies without venture money, picked from a Nordic pipeline rather than YC\'s ~1% acceptance. Experienced partners, a working kit and real distribution offset part of that, and building with AI gives more attempts in the first year and faster winners. Result: 40% succeed, 12% break out.',
    'Andrum: a strong reference client, a named pipeline and a domain-expert founder, in a crowded market. Base case ~48 merchants at month 24, covering its own costs around month 20.',
    'ArcadeForge: no usage data yet. Strong branding helps acquisition, not retention. Base case is the median creator platform: it passes the review but does not pay its way. A hit is the upside, not the plan.',
  ],
  intake: Object.assign({ seed: pick.seed }, INTAKE),
  companies,
};
const out = path.join(__dirname, 'factory-realistic.json');
fs.writeFileSync(out, JSON.stringify(doc, null, 1) + '\n');
console.log('wrote', out, '| seed', pick.seed, 'of', runs.length, 'matching draws | mix', JSON.stringify(exp));
