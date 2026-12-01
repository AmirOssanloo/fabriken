// Counts the success odds behind the sources in engine.js (SOURCES) from YC's public directory.
// Run:  curl -s -o all.json https://yc-oss.github.io/api/companies/all.json
//       node data/build_sources.js all.json
// Each company gets a profile from its outcome with the engine's own rule (ycTier), so the odds mean the same as for the YC sample:
//   success = Strong + Average; breakout = Strong among those; noTraction = "No customer" among the failures.
const F = require('../engine.js'), all = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const AS_OF = 2026, year = c => { const m = /(\d{4})$/.exec(c.batch || ''); return m ? +m[1] : 0; };
const inEurope = c => (c.regions || []).some(r => /Europe/i.test(r));
const GROUPS = [
  ['yc-2018-2019', 'YC 2018–2019, all companies', c => year(c) >= 2018 && year(c) <= 2019],
  ['yc-2014-2017', 'YC 2014–2017, all companies', c => year(c) >= 2014 && year(c) <= 2017],
  ['yc-europe', 'YC 2014–2021, based in Europe', c => year(c) >= 2014 && year(c) <= 2021 && inEurope(c)],
  ['(not in the list) yc-2020-2021', 'YC 2020–2021, all companies', c => year(c) >= 2020 && year(c) <= 2021],
  ['(not in the list) yc-w19', 'YC Winter 2019, all companies', c => c.batch === 'Winter 2019'],
];
for (const [key, name, pick] of GROUPS) {
  const n = { strong: 0, average: 0, weak: 0, none: 0 }, cs = all.filter(c => year(c) && pick(c));
  for (const c of cs) n[F.ycTier(c.status, c.team_size || 0, AS_OF - year(c))]++;
  const ok = n.strong + n.average, bad = n.weak + n.none, r = v => Math.round(v * 100);
  console.log(key + ': ' + name + ', ' + cs.length + ' companies → success ' + r(ok / cs.length) + ', breakout ' + r(n.strong / ok) + ', noTraction ' + r(n.none / bad) + '  (' + r(n.strong / cs.length) + '% of all broke out)');
}
