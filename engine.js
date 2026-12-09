/*
 * The Factory's own economy, month by month.
 *
 * One run has no randomness: every company follows exactly the values given, so every number can be checked by hand.
 * Randomness only enters when companies are drawn (generateCompanies) and in the many futures built from those draws.
 * Covers the factory's books, spin-offs, sales of spun-off companies, follow-on rounds and what investors and founders get.
 *
 * Used by index.html (plain script, works from file://) and by Node (`node check.js`).
 * All amounts are SEK per month unless stated otherwise. Month 1 is the factory's first month.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FactoryModel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PROFILE_KEYS = ['strong', 'average', 'weak', 'none'];

  function defaults() {
    const S = {
      version: 5,
      rev: 4,                // 2: the default period became 8 years; 3: a company inside the factory is valued at the stake left after a spin-off;
                             // 4: no follow-on round, and the team joins in steps (CEO month 6, CMO month 12, operators months 5, 7, 9)
                             // (the page moves a saved scenario that still has the old default to the new one, once)
      // Eight years: long enough to see spin-offs grow and the first of them sold. Five shows the spending but little of the return.
      startYear: 2027, startMonth: 3, years: 8,
      loadPct: 40,           // employer contributions, pension and insurance on top of salary
      seatCap: 35,           // seats for founders (deck: ~35)
      perOperator: 12,       // companies one partner or operator can support (deck: 10–15)
      // The CTO and CFO are there from the start; the CEO joins in month 6 and the CMO in month 12.
      partners: [
        { role: 'CTO', salary: 120000, start: 1 },
        { role: 'CFO', salary: 120000, start: 1 },
        { role: 'CEO', salary: 120000, start: 6 },
        { role: 'CMO', salary: 120000, start: 12 },
      ],
      // Operators join after 4, 6 and 8 months, so their first months are 5, 7 and 9.
      staff: [
        { role: 'Operator 1', salary: 60000, start: 5, end: 0 },
        { role: 'Operator 2', salary: 60000, start: 7, end: 0 },
        { role: 'Operator 3', salary: 60000, start: 9, end: 0 },
      ],
      capital: [{ label: 'Initial capital', month: 1, amount: 100000000 }],
      fixed: [
        { label: 'Office', amount: 80000 },
        { label: 'Legal and accounting', amount: 40000 },
        { label: 'Tools, licences and AI', amount: 40000 },
        { label: 'Scouting and intake', amount: 40000 },
        { label: 'Other', amount: 50000 },
      ],
      factoryShare: 60,      // factory's share of a company's profit (deck: cap table 30% + factory 30%)
      rules: { noCustomer: 7, reviewMonth: 12, reviewMrr: 10000, windDown: 1 },
      // A profile is a ready-made customer curve plus pricing. Milestones are in the company's own months.
      profiles: {
        // First paying customer in months 4–6. Strong reaches about $1M ARR (~830k SEK/mo) around company month 36,
        // in line with the top fifth of YC; ChartMogul finds 13% of all SaaS companies get there within 3 years.
        strong: Object.assign({ name: 'Strong' }, curveDefaults({ curve: [{ m: 4, n: 1 }, { m: 6, n: 3 }, { m: 10, n: 8 }, { m: 14, n: 15 }], tailMode: 'pct', tail: 10, churn: 1, maxUsers: 200, price: 10000 })),
        average: Object.assign({ name: 'Average' }, curveDefaults({ curve: [{ m: 5, n: 1 }, { m: 8, n: 2 }, { m: 14, n: 5 }], tailMode: 'pct', tail: 7, churn: 1.5, maxUsers: 60, price: 8000 })),
        weak: Object.assign({ name: 'Weak' }, curveDefaults({ curve: [{ m: 6, n: 1 }, { m: 12, n: 1 }], tail: 0.2, churn: 3, price: 6000 })),
        none: Object.assign({ name: 'No customer' }, curveDefaults({ curve: [], tail: 0, churn: 0, price: 8000 })),
      },
      // One more person for every `hireMrr` SEK of monthly revenue: a company with real revenue is not run by one person.
      newCompany: { people: 1, salary: 45000, other: 15000, hireMrr: 300000 },
      // Each generated company draws its outcome: success (strong or average) or failure (weak or no customer),
      // then a luck factor that makes it bigger or smaller than its profile, and a timing shift.
      // Odds from the YC Winter 2019 sample below: 26 of 50 succeeded, 9 of those broke out, 14 of the 24 failures never got going.
      // `shared` is only used in the many futures: nobody knows the factory's true success rate, so each future draws its own
      // around the one set here (a spread of 25% means 35% could really be about 26% or 46%).
      intake: { y1: 20, later: 20, years: 3, success: 52, breakout: 35, noTraction: 58, spread: 35, shared: 25, seed: 1, source: 'yc-w19-b2b' },
      calcMrr: 300000,
      // Investors (deck, slides 15, 19, 20): 100 MSEK for 33% of the factory; 30 of every 100 kronor of product profit go to the
      // factory's cap table as cash, shared by owners pro rata. Paid once a year, and only from cash above `reserve` months of the factory's costs:
      // a board does not pay out money the factory needs to keep going. What cannot be paid yet is owed and paid later.
      investors: { own: 33, distPct: 30, reserve: 12 },
      // Spin-off (deck, slide 15): a factory company whose monthly revenue reaches the threshold leaves the factory. The factory keeps 50%
      // and raises its Series A, which dilutes that stake. 830k SEK/mo ≈ $1M ARR, a usual Series A bar.
      // After the spin-off the company is no longer held to what one person in the factory can run: its ceiling is multiplied by
      // its `potential`, drawn from a power law. `tail10` is the share that grows 10× past the factory ceiling. YC companies with
      // 51+ people (the Strong bar), 2018–2020 batches: 8–10% are 10× that size, 17% in the 2014–2017 batches (data/yc-calibration.json).
      // Above the factory ceiling it grows `growth` % a month (6% ≈ doubling every year). Each time its revenue triples it raises
      // another round that dilutes everyone by `later` %.
      spin: { mrr: 830000, own: 50, dilution: 20, growth: 6, tail10: 10, maxPotential: 100, later: 15 },
      // Exits: each year a spun-off company has a `rate` % chance of being sold or listed (the factory's stake becomes cash) and
      // a `fail` % chance of shutting down. YC companies that reached 20+ people, 2014–2017 batches, 9–12 years on: 29% sold or
      // listed, 9% shut down, 62% still private. `payout` % of the proceeds is owed to the cap table, paid like the profit share.
      exit: { rate: 5, fail: 1.5, payout: 100 },
      // Follow-on round. Off: the partners do not want a second investment into the factory, so it has to live on the first round,
      // and a scenario whose cash goes below zero does not work as set up. Switched on, the factory raises `months` months of its
      // burn from new investors when cash covers less than `trigger` months of it, at `premium` % of its value in the model
      // (cash + stakes), and everyone who owned the factory before is diluted.
      raise: { on: false, trigger: 6, months: 24, premium: 100 },
      // Out of money. With no follow-on round, the month the factory cannot pay its costs is its last: it is wound up.
      // Companies inside it are closed, its stakes (spun-off companies, equity deals, and what a buyer pays for the companies inside)
      // are sold for `recover` % of their value in the model, unpaid bills are settled first and the rest goes to the owners.
      // 50% is a judgement: a forced sale of minority stakes in private companies fetches well under their value.
      windUp: { recover: 50 },
      // What a founder could earn in a job instead (Founders tab).
      founder: { altSalary: 65000 },
      // Value of the factory's stakes: annual revenue run rate × multiple. Stopped companies are worth nothing.
      // `multiples` sets the multiple per profile (breakout, steady, weak); a profile without one, and a plan saved before
      // multiples per profile existed, uses `multiple`. 8×, 4× and 2× is the partners' judgement (Dec 2026).
      // `own` is the factory's share of a company still inside the factory. 0 = what it will hold after a spin-off and its round
      // (spin.own less spin.dilution: 40%). The founder can demand that spin-off, so a company is not valued above it while it waits.
      val: { multiple: 5, multiples: { strong: 8, average: 4, weak: 2 }, own: 0, preRevenue: 0 },
      companies: [],
    };
    S.companies = ycCompanies(Object.assign({}, S, { companies: realCompanies(S) }));
    return S;
  }

  // 50 B2B companies from Y Combinator's Winter 2019 batch: the first 50 with industry "B2B", alphabetically.
  // Status and team size as listed in YC's directory on 2026-11-27, via the yc-oss mirror
  // (https://yc-oss.github.io/api/batches/winter-2019.json). Team size is self-reported and can be stale.
  const YC_SOURCE = 'https://yc-oss.github.io/api/batches/winter-2019.json';
  const YC_W19 = [
    ['AllSome Fulfillment', 'Active', 18, 'Fulfillment for SE Asia e-commerce'], ['Allure Systems', 'Acquired', 18, 'AI fashion images for e-commerce'],
    ['Ascen', 'Acquired', 30, 'Employer of record for staffing'], ['Ashby', 'Active', 110, 'Recruiting platform'], ['Askdata', 'Acquired', 17, 'Analytics'],
    ['Aura Vision', 'Active', 10, 'In-store analytics for retail'], ['Avalanche', 'Inactive', 1, 'Referral program SDK'], ['Avo', 'Active', 10, 'Product analytics data quality'],
    ['AXDRAFT', 'Acquired', 34, 'Legal document drafting'], ['Basilica', 'Inactive', 2, 'Embeddings API'], ['Bensen', 'Inactive', 2, 'Restaurant ordering'],
    ['BlitzIQ', 'Inactive', 0, 'Notes for B2B sales teams'], ['Capture', 'Inactive', 4, 'Notes and tasks workspace'], ['Caribou', 'Active', 10, 'Transfer pricing software'],
    ['Chaser', 'Inactive', 2, 'No-code app builder'], ['Cherry', 'Inactive', 2, 'Employee perks'], ['Comradery', 'Inactive', 1, 'White-label community platform'],
    ['Convex', 'Acquired', 110, 'Software for commercial services'], ['Cosmic', 'Active', 5, 'Headless CMS'], ['Coursedog', 'Acquired', 100, 'Higher-ed operations software'],
    ['Dagger', 'Active', 22, 'CI/CD pipelines as code'], ['Datamode', 'Inactive', 1, 'Engineering diagnostics'], ['Deel', 'Active', 7000, 'Global HR and payroll'],
    ['Demodesk', 'Active', 25, 'AI sales coaching'], ['DevFlight', 'Inactive', 2, 'Data pipelines for manufacturers'], ['Dockup', 'Active', 4, 'Test environments'],
    ['Docucharm', 'Inactive', 2, 'Documents to structured data'], ['Doppler', 'Acquired', 25, 'Secrets management'], ['Dyneti Technologies', 'Active', 3, 'Payment fraud reduction'],
    ['Elph', 'Acquired', 5, 'Payments infrastructure'], ['Emi Labs', 'Active', 50, 'Frontline hiring'], ['Evo.Do', 'Inactive', 2, 'QA bots for games'],
    ['FIRST', 'Active', 12, 'Delivery for any business'], ['Flockjay', 'Active', 10, 'Sales team coaching'], ['Forage', 'Acquired', 65, 'Job simulations'],
    ['Frubana', 'Inactive', 384, 'Restaurant supply, LATAM'], ['Fuzzbuzz', 'Acquired', 0, 'Fuzzing as a service'], ['Geosite', 'Acquired', 40, 'Spatial data SaaS'],
    ['Glide', 'Active', 46, 'Spreadsheets to apps'], ['GoLinks', 'Active', 70, 'Short links for teams'], ['Hatch', 'Acquired', 73, 'AI customer service (Yelp)'],
    ['Herald', 'Inactive', 2, 'User feedback repository'], ['InterPrime', 'Acquired', 3, 'Business cash management'], ['JuziBot', 'Active', 34, 'Intercom for WeChat'],
    ['Keynua', 'Active', 15, 'E-signatures, LatAm'], ['Landed', 'Active', 50, 'Frontline hiring'], ['Latchel', 'Active', 0, 'Maintenance for property managers'],
    ['Maitian.ai', 'Inactive', 5, 'Autonomous stores'], ['Memfault', 'Acquired', 80, 'IoT reliability'], ['Middesk', 'Active', 140, 'Business verification'],
  ];
  // Outcome seven years on → profile in the factory:
  //   51+ people, active or acquired, or public → Strong (it reached real scale);
  //   11–50 people, or size unknown while active → Average (a solid business);
  //   1–10 people, active or a small acquisition → Weak (alive but small: the factory would stop it at the review);
  //   inactive → No customer (never got going). Frubana grew to 384 people before shutting down, so it counts as Average.
  // Younger companies have had less time to grow, so the team-size bars shrink with age: a company `age` years after
  // its batch needs age/7 of the people (2025 batch, one year on: 8+ people is Strong, 2+ Average).
  // Within a profile, team size sets the size of the company: luck = (team ÷ typical team)^0.25, between 0.6 and 2.
  function ycTier(st, team, age) {
    const f = Math.min(1, Math.max(1, +age || 7) / 7);
    if (st === 'Inactive') return team >= 50 * f ? 'average' : 'none';
    if (st === 'Public' || team >= Math.ceil(51 * f)) return 'strong';
    if (team >= Math.ceil(11 * f) || (st === 'Active' && !team)) return 'average';
    return 'weak';
  }
  // What YC's whole directory shows about tails and exits (a copy of data/yc-calibration.json, checked by check.js):
  // companies per group of batches, how many reached the Strong bar of 51 people and what share of those are 10× that size,
  // how many reached 20 people and what became of them (%).
  const YC_CALIBRATION = {"asOf": "2026-11-30", "groups": [{"batches": "2014–2017", "companies": 831, "strong": 199, "strongPct": 23.9, "tail10": 17.1, "sized": 334, "sold": 29.3, "shut": 8.7, "private": 62.0}, {"batches": "2018–2019", "companies": 645, "strong": 137, "strongPct": 21.2, "tail10": 10.2, "sized": 266, "sold": 14.7, "shut": 6.0, "private": 79.3}, {"batches": "2020–2021", "companies": 1163, "strong": 183, "strongPct": 15.7, "tail10": 3.3, "sized": 445, "sold": 8.5, "shut": 7.0, "private": 84.5}]};
  const AS_OF_YEAR = 2026;
  function ycCompanies(S) {
    return fromRecords(S, YC_W19.map(([name, status, team, what]) => ({ name, status, team, what, batch: 'Winter 2019', year: 2019 })), { source: YC_SOURCE, asOf: AS_OF_YEAR });
  }

  // Turns research records ({ name, status, team, what, batch, year }) into companies, mapped to profiles as above.
  // They are spread over the intake years in the order given, the way the intake setting asks for (y1, then later per year);
  // the last intake year takes whatever is left. A record with its own `start` keeps it.
  // Companies marked "keep" (and any in `fixed`) stay and count towards their year's intake.
  function fromRecords(S, recs, o) {
    o = o || {};
    const H = S.years * 12, I = S.intake, Y = Math.max(1, +I.years), asOf = +o.asOf || AS_OF_YEAR;
    const fixed = (S.companies || []).filter(c => c.keep).concat(o.fixed || []), out = fixed.slice();
    let id = fixed.reduce((m, c) => Math.max(m, +c.id || 0), 0);
    const typical = { strong: 80, average: 25, weak: 6 };
    const make = (r, start) => {
      const st = String(r.status || 'Active'), team = Math.max(0, +r.team || 0), age = r.year ? asOf - +r.year : 7, f = Math.min(1, Math.max(1, age) / 7);
      const key = ycTier(st, team, age);
      const luck = key === 'none' || !team ? 1 : Math.round(Math.max(0.6, Math.min(2, Math.pow(team / (typical[key] * f), 0.25))) * 100) / 100;
      const v = profileValues(S.profiles[key]);
      if (key !== 'none') {
        v.curve = v.curve.map(p => ({ m: p.m, n: Math.round(p.n * luck * 10) / 10 }));
        if (+v.maxUsers > 0) v.maxUsers = Math.round(v.maxUsers * luck);
        if (v.tailMode !== 'pct') v.tail = Math.round(v.tail * luck * 100) / 100;
      }
      const batch = r.batch ? String(r.batch) : '', src = r.yc || o.source || '';
      // after a spin-off: its real size against the Strong bar sets how far past the factory ceiling it grows;
      // one that was acquired or listed is sold four years after its spin-off (the real date is not in the data), the rest are still held
      const maxP = Math.max(1, +spinOf(S).maxPotential || 1), potential = key === 'strong' && team ? Math.round(Math.max(1, Math.min(maxP, team / (51 * f))) * 10) / 10 : 1;
      const fate = { potential, exitAfter: st === 'Acquired' || st === 'Public' ? 48 : 0, failAfter: 0 };
      return Object.assign({ id: ++id, name: String(r.name), profile: key, start, killAt: 0, keep: false, rules: true, luck, shift: 0, yc: st, batch }, fate,
        { people: +S.newCompany.people, salary: +S.newCompany.salary, other: +S.newCompany.other }, v,
        { notes: (batch ? 'YC ' + batch + ', ' : '') + (r.what || '') + '. Today: ' + st + (team ? ', ' + team + ' people' : ', team size unknown') +
          (r.rank ? '. Ranked #' + r.rank + (o.title ? ' in ' + o.title : '') : '') + '. Mapped to the ' + S.profiles[key].name + ' profile' +
          (age < 7 ? ' (bars scaled for ' + Math.max(1, age) + ' year' + (Math.max(1, age) === 1 ? '' : 's') + ' since YC)' : '') +
          (key === 'none' ? '' : ', sized ×' + luck + ' by team size') + (potential > 1 ? '; after a spin-off it can grow to ' + potential + '× its factory ceiling (its real team against the Strong bar)' : '') + '.' + (src ? ' Source: ' + src + '.' : '') +
          ' Revenue is the profile curve, not this company\'s real revenue, which is not public.' });
    };
    const placed = recs.filter(r => +r.start >= 1), queue = recs.filter(r => !(+r.start >= 1));
    for (const r of placed) out.push(make(r, Math.round(+r.start)));
    const startsIn = y => out.filter(c => Math.floor((+c.start - 1) / 12) === y).length;
    let k = 0;
    for (let y = 0; y < Y && k < queue.length; y++) {
      const room = Math.max(0, (y === 0 ? +I.y1 : +I.later) - startsIn(y)), count = y === Y - 1 ? queue.length - k : Math.min(room, queue.length - k);
      for (let i = 0; i < count; i++, k++) {
        const start = 1 + y * 12 + Math.floor(i * 12 / count);
        if (start > H) break;
        out.push(make(queue[k], start));
      }
    }
    return out;
  }

  // ---------- companies files (.json)
  // A companies file: { format: 'factory-companies', version: 1, title, source, asOf, companies: [...] }.
  // Each entry is either a full company as exported (it has a `curve`), brought back exactly as it was,
  // or a research record ({ name, status, team, what, batch, year, rank }), mapped to a profile by its outcome.
  // A bare array of entries, or a saved scenario, also works.
  // An optional `intake` object (the Company settings: y1, later, years, success, breakout, noTraction, spread, shared, seed) is returned
  // for the page to apply, so Draw companies and the possible futures use the same odds as the file.
  const FILE_FORMAT = 'factory-companies', INTAKE_KEYS = ['y1', 'later', 'years', 'success', 'breakout', 'noTraction', 'spread', 'shared', 'seed'];
  function exportCompanies(S, title) {
    return { format: FILE_FORMAT, version: 1, title: title || 'Factory companies', exported: new Date().toISOString().slice(0, 10),
      intake: S.intake ? Object.assign({}, S.intake) : undefined, companies: JSON.parse(JSON.stringify(S.companies || [])) };
  }
  // Returns { companies, added, replaced, skipped, unplaced, title, intake }. Throws an Error with a readable message if the file is not a companies file.
  // Companies marked "keep" stay. A full company in the file with the same name as one of them replaces it (the file's version wins);
  // a research record with such a name is skipped.
  // Research records are placed in name order, so a ranked file does not put all its best companies in year one.
  function importCompanies(S, data) {
    const list = Array.isArray(data) ? data : data && Array.isArray(data.companies) ? data.companies : null;
    if (!list) throw new Error('No company list in that file. Expected a "companies" array.');
    const nameOf = e => String(e.name).trim().toLowerCase();
    const fullNames = new Set(list.filter(e => e && typeof e === 'object' && e.name != null && Array.isArray(e.curve)).map(nameOf));
    const allKept = (S.companies || []).filter(c => c.keep), kept = allKept.filter(c => !fullNames.has(nameOf(c)));
    const keptNames = new Set(kept.map(nameOf));
    let id = allKept.reduce((m, c) => Math.max(m, +c.id || 0), 0), skipped = 0;
    const full = [], recs = [];
    for (const e of list) {
      if (!e || typeof e !== 'object' || e.name == null || String(e.name).trim() === '') { skipped++; continue; }
      if (keptNames.has(nameOf(e))) { skipped++; continue; }
      if (Array.isArray(e.curve)) {
        const c = Object.assign({ profile: 'average', start: 1, killAt: 0, keep: false, rules: true,
          people: +S.newCompany.people, salary: +S.newCompany.salary, other: +S.newCompany.other }, curveDefaults({}), e);
        if (!PROFILE_KEYS.includes(c.profile)) c.profile = 'average';
        c.curve = e.curve.filter(p => p && isFinite(+p.m) && isFinite(+p.n)).map(p => ({ m: +p.m, n: +p.n }));
        c.id = ++id; c.name = String(c.name);
        full.push(c);
      } else recs.push(e);
    }
    if (!full.length && !recs.length) throw new Error('The file has no companies that could be read.');
    recs.sort((a, b) => String(a.name).localeCompare(String(b.name), 'en', { sensitivity: 'base' }));
    const meta = Array.isArray(data) ? {} : data, asOf = +String(meta.asOf || '').slice(0, 4) || AS_OF_YEAR;
    // full companies keep their own start and, like kept ones, count towards their year's intake
    let intake = null;
    if (meta.intake && typeof meta.intake === 'object') {
      intake = Object.assign({}, S.intake);
      for (const k of INTAKE_KEYS) if (isFinite(+meta.intake[k]) && meta.intake[k] !== '' && meta.intake[k] != null) intake[k] = +meta.intake[k];
    }
    const companies = fromRecords(Object.assign({}, S, { companies: kept, intake: intake || S.intake }), recs, { fixed: full, source: meta.source, asOf, title: meta.title });
    const added = companies.length - kept.length;
    return { companies, added, replaced: allKept.length - kept.length, skipped, unplaced: full.length + recs.length - added, title: meta.title ? String(meta.title) : '', intake };
  }

  // Where the success odds can come from. Each source gives the intake's three odds (success, breakout, noTraction).
  // The YC ones are counted from YC's whole directory (data/build_sources.js, 2026-12-01) with the same rule as the sample (ycTier):
  // all of them land near 52% succeeding, so which part of YC is used matters little; whether the factory matches YC matters a lot.
  // `sample` also loads the 50 real companies instead of drawing made-up ones.
  // No venture studio publishes what became of each of its companies, so none can be counted this way.
  // To add one, put a line here with its odds and where they come from.
  const SOURCES = [
    { key: 'yc-w19-b2b', name: 'YC Winter 2019: the 50 B2B companies', n: 50, success: 52, breakout: 35, noTraction: 58, sample: true,
      note: 'The 50 real companies in the list, each with the profile its outcome earned. 18% of all broke out.' },
    { key: 'yc-2018-2019', name: 'YC 2018–2019: all 645 companies', n: 645, success: 52, breakout: 41, noTraction: 50,
      note: 'Every company in the four batches, seven to eight years on. 21% of all broke out.' },
    { key: 'yc-2014-2017', name: 'YC 2014–2017: all 831 companies', n: 831, success: 52, breakout: 47, noTraction: 59,
      note: 'Older batches with more time to grow. 24% of all broke out.' },
    { key: 'yc-europe', name: 'YC 2014–2021: the 240 based in Europe', n: 240, success: 58, breakout: 37, noTraction: 40,
      note: 'YC companies listed with a European base. 22% of all broke out. Still YC-selected and YC-funded.' },
    // The factory's own estimate, December 2026 (before: 35 / 25 / 50, 9% of all breaking out).
    // Start from YC (52% succeed, 18–24% of all break out) and take off for what the factory's companies lack: a co-founder,
    // venture money, YC's 1% selection and the US market. That gave 35 / 25. Then add what building with AI changes, and only that:
    //   more product attempts inside the first year, so a few more founders find something customers pay for: 35 → 40;
    //   the winners get to revenue sooner (Stripe: the top AI companies reach $1M a year in 11.5 months, earlier top SaaS in about 15),
    //     so more of the successes cross the Strong bar inside three years: 25 → 30, which is 12% of all;
    //   a product exists within weeks, so fewer failures never get a pilot at all: 50 → 45.
    // It is not raised further because the same tools are open to every competitor and to YC's own companies, so they do not
    // close the gap to YC; more products are chasing the same buyers (new App Store apps up 84% in a year, downloads flat);
    // and no cohort anywhere yet shows a higher share succeeding, only faster winners. Replace it with the factory's own
    // count as soon as the first cohort has been through its review.
    { key: 'factory', name: 'The factory\'s own estimate', n: 0, success: 40, breakout: 30, noTraction: 45,
      note: 'A judgement, not a count. YC, less what a one-person Nordic company without venture money lacks, plus what building with AI adds: more attempts in year one and faster winners. 12% of all break out. Until December 2026 it was 35 / 25 / 50.' },
  ];
  // The source the intake's odds match: the one named in `intake.source` if its odds are still the ones set, else any with the same odds, else none (custom).
  function sourceOf(S) {
    const I = S.intake || {}, same = x => +I.success === x.success && +I.breakout === x.breakout && +I.noTraction === x.noTraction;
    return SOURCES.find(x => x.key === I.source && same(x)) || SOURCES.find(same) || null;
  }
  // Sets the intake's odds from a source. Returns the source, or null if the key is unknown.
  function applySource(S, key) {
    const x = SOURCES.find(q => q.key === key); if (!x) return null;
    Object.assign(S.intake, { success: x.success, breakout: x.breakout, noTraction: x.noTraction, source: x.key });
    return x;
  }

  // The plan that came out best when data/optimise.js ran 30,240 plans through many futures on the factory's own odds (December 2026).
  // It searched decisions only: how much to raise, how many companies and when, when to review, the team after the last cohort,
  // and whether to raise again. Salaries, prices, growth and the odds stay as set. What it found:
  //   capital   110 MSEK at the deck's price (200 MSEK before the money, so investors get 35.5%). 100 is wound up in about one future
  //             in five; above 115 the extra money only dilutes. Called in two tranches: the multiple is the same, the yearly return higher.
  //   intake    10 companies in year one (Andrum and ArcadeForge are two of them), 22 a year in years two and three, then none.
  //             More companies is what pays, up to the seats; a fourth year of intake cannot be carried on this money.
  //   review    month 8 instead of 12. It hardly changes the return; it frees seats sooner, which is what lets 22 a year fit in 35 seats.
  //   team      once the last cohort has had its review (month 48) the first round pays for two partners and one operator.
  //             Keeping the whole team to the end is wound up in about one future in four. A new cohort needs a new round.
  //   no second round: it is not needed; switched on as a backstop it changes nothing in the typical future.
  // In 1,500 futures: the first investors' multiple after 8 years is 2.2× in the typical one, 1.2× in a bad one (1 in 10), 3.6× in a
  // good one; wound up in 1%. `seed` is a draw with the expected mix of outcomes and a typical result.
  const OPTIMAL = { preMoney: 200e6, tranches: [['First tranche', 1, 60e6], ['Second tranche', 24, 50e6]], y1: 10, later: 22, years: 3, review: 8, leanFrom: 48, seed: 1419 };
  function optimalPlan() {
    const S = defaults(), O = OPTIMAL, total = O.tranches.reduce((a, t) => a + t[2], 0);
    applySource(S, 'factory');
    S.capital = O.tranches.map(([label, month, amount]) => ({ label, month, amount }));
    S.investors.own = Math.round(1000 * total / (O.preMoney + total)) / 10;
    Object.assign(S.intake, { y1: O.y1, later: O.later, years: O.years, seed: O.seed });
    S.rules.reviewMonth = O.review;
    S.partners.forEach((p, i) => { if (i >= 2) p.end = O.leanFrom; });
    S.staff.forEach((p, i) => { if (i >= 1) p.end = O.leanFrom; });
    S.companies = generateCompanies(Object.assign({}, S, { companies: S.companies.filter(c => c.keep) }));
    return S;
  }

  // The two plans drawn in the design (Dec 2026). Twelve years, the Factory's own odds, the four partners and no other staff.
  //   deck    100 MSEK in month 1, 20 companies a year, review in month 12. Runs out of money in about 92% of futures.
  //   custom  60 MSEK in month 1 and 50 MSEK in month 24, 10 companies a year, review in month 8. Runs out in about 40%.
  // The tool opens on deck, which is the baseline.
  function planOf(key) {
    const S = defaults();
    S.years = 12;
    applySource(S, 'factory');
    S.raise = Object.assign({}, S.raise, { on: false });
    S.staff = [];
    S.partners.forEach(p => { delete p.end; });
    if (key === 'custom') {
      S.capital = [{ label: 'Raise 1', month: 1, amount: 60e6 }, { label: 'Raise 2', month: 24, amount: 50e6 }];
      Object.assign(S.intake, { y1: 10, later: 10, years: 12 });
      S.rules.reviewMonth = 8;
    } else {
      S.capital = [{ label: 'Raise 1', month: 1, amount: 100e6 }];
      Object.assign(S.intake, { y1: 20, later: 20, years: 12 });
      S.rules.reviewMonth = 12;
    }
    S.companies = generateCompanies(Object.assign({}, S, { companies: S.companies.filter(c => c.keep) }));
    return S;
  }
  const PLANS = [{ key: 'deck', label: 'Deck plan', baseline: true }, { key: 'custom', label: 'Custom plan' }];

  function windUpOf(S) { return Object.assign({ recover: 50 }, S.windUp); }
  function spinOf(S) { return Object.assign({ mrr: 0, own: 50, dilution: 20, growth: 6, tail10: 10, maxPotential: 100, later: 15 }, S.spin); }
  function investorsOf(S) { return Object.assign({ own: 33, distPct: 30, reserve: 12 }, S.investors); }
  function exitOf(S) { return Object.assign({ rate: 0, fail: 0, payout: 100 }, S.exit); }
  function raiseOf(S) { return Object.assign({ on: false, trigger: 6, months: 24, premium: 100 }, S.raise); }
  const pct01 = v => Math.max(0, Math.min(100, +v || 0)) / 100;
  // What a running company is worth: annual revenue run rate × the multiple for its profile (val.multiples), else val.multiple.
  function multipleOf(S, profile) { const V = Object.assign({ multiple: 5 }, S.val), M = V.multiples || {}; return M[profile] != null && M[profile] !== '' ? +M[profile] || 0 : +V.multiple || 0; }
  function worthOf(S) { const V = Object.assign({ preRevenue: 0 }, S.val); return (mrr, profile) => Math.max(+V.preRevenue || 0, mrr * 12 * multipleOf(S, profile)); }

  // Everything that describes how a company earns money. Shared by profiles and companies.
  const CURVE_KEYS = ['tailMode', 'tail', 'churn', 'maxUsers', 'price', 'payShare', 'introN', 'introPrice', 'otherRev', 'userCost', 'margin'];
  function curveDefaults(o) {
    return Object.assign({ curve: [], tailMode: 'add', tail: 0, churn: 0, maxUsers: 0, price: 8000, payShare: 100,
      introN: 0, introPrice: 0, otherRev: 0, userCost: 0, margin: 75 }, o);
  }
  function profileValues(p) {
    const o = { curve: (p.curve || []).map(x => ({ m: +x.m, n: +x.n })) };
    for (const k of CURVE_KEYS) o[k] = p[k];
    return o;
  }

  // The two companies the partners already know about: a base case for each, the most likely path rather than the hoped-for one.
  // Prices at about 10 SEK per USD. Sources: Factory/docs/andrum-studio-plan.md and arcadeforge-studio-plan.md (Nov 2026).
  function realCompanies(S) {
    const base = { killAt: 0, keep: true, rules: true };
    return [
      Object.assign({ id: 1, name: 'Andrum', profile: 'average', start: 1, people: 2, salary: 50000, other: 20000, own: 22, deal: 'equity', fundMonths: 18, fundCap: 2500000 }, base, curveDefaults({
        curve: [{ m: 1, n: 1 }, { m: 4, n: 4 }, { m: 7, n: 9 }, { m: 12, n: 18 }, { m: 18, n: 32 }, { m: 24, n: 48 }], tailMode: 'add', tail: 3, churn: 2,
        price: 5000, margin: 78,
        notes: 'AI support for Shopify merchants. Base case. The pilot (one of Sweden\'s fastest-growing e-commerce companies) is live from January 2027 and pays ~6,000 SEK/mo; ' +
          'the named pipeline gives 3–5 more early (andrum-studio-plan.md). Team: a hired CEO and a founding engineer at 50k each plus ~20k running costs, ~160k/mo, as in the plan; Amir steps back to chair. ' +
          'Customers: 9 by month 7 once the pilot has proven itself and its CEO/CMO promotes it to peers; 18 at month 12, 48 at month 24 (about 2 new a month from a CEO selling to Nordic Shopify merchants), ' +
          'then 3 new a month less 2% churn, which levels out near 150. The pilot brand\'s reach is mostly consumers, not merchants, so it is modelled as a strong reference, not a flood. ' +
          'Deal (andrum-studio-plan.md): the studio owns 22% (fully diluted, no further rounds assumed) and funds Andrum\'s losses for 18 months, up to 2.5M SEK, in tranches. It takes no share of profit: profit stays in Andrum. Price 5,000 SEK/mo: between the list average of $469 and the pilot\'s 6,000. Margin 78% after AI costs. Churn 2%/mo: mid-sized merchants churn less than small shops (3–5%). ' +
          'Covers its own costs at about 37 customers, around month 20. Competition: Gorgias, Zendesk, Intercom Fin, Siena, Yuma. Upside if the endorsement converts: roughly double the curve.',
      })),
      Object.assign({ id: 2, name: 'ArcadeForge', profile: 'average', start: 4, people: 1, salary: 50000, other: 25000, own: 42.5, deal: 'equity', fundMonths: 18, fundCap: 1500000 }, base, curveDefaults({
        curve: [{ m: 3, n: 300 }, { m: 6, n: 1500 }, { m: 12, n: 4000 }, { m: 18, n: 7000 }, { m: 24, n: 10000 }], tailMode: 'pct', tail: 4, churn: 3,
        price: 220, payShare: 5, otherRev: 0.5, userCost: 1.5, margin: 50,
        notes: 'No-code 2D game editor with an AI assistant and an art marketplace. Base case: the median outcome, not the hit. ' +
          'Deal (arcadeforge-studio-plan.md): the studio owns 42.5% (50% at the deal, diluted by a 15% CEO and team pool; no further rounds assumed) and funds it through validation: 18 months, up to 1.5M SEK (the plan leaves the amount open). No profit share. After that it must cover its own losses or raise. Joins in month 4 (June 2027), after the studio round closes and a validation sprint, with a recruited games-industry CEO (arcadeforge-studio-plan.md); Amir stays technical lead on his partner salary. ' +
          'Public beta in company month 3. Customers are all monthly active creators, free ones included: 1,500 at month 6, 4,000 at month 12, 10,000 at month 24, then +4% a month less 3% churn. ' +
          'Strong branding lowers the cost of getting creators in, but does not fix retention or the three-sided cold start, which is where most creator platforms stall. ' +
          '5% of monthly active creators pay about 220 SEK/mo (Creator $19, Studio $39): freemium tools convert 2–5% of free users and the best 6–8%, and active creators on an AI tool with metered credits sit at the upper end; the marketplace cut is ~0.5 SEK per creator; free credits and hosting cost ~1.5 SEK per creator; 50% margin on paid revenue because credits are compute. ' +
          'Passes the first-year review but does not cover its own costs: the partners should set the validation gates in the plan (section 5) and decide go/kill on them. ' +
          'A hit (say 100,000 creators by month 24) is perhaps a 1-in-10 outcome and would turn it into the portfolio\'s biggest company; scale the curve to see it.',
      })),
    ];
  }

  // Upgrades a saved version-2 scenario: each company's old growth curve becomes customer milestones.
  function migrate(old) {
    if (!old || old.version !== 2 || !Array.isArray(old.companies)) return null;
    const S = defaults(), H = (+old.years || 5) * 12;
    for (const k of ['startYear', 'startMonth', 'years', 'loadPct', 'seatCap', 'perOperator', 'partners', 'staff', 'capital', 'fixed', 'factoryShare', 'calcMrr']) if (old[k] != null) S[k] = old[k];
    S.newCompany = Object.assign(S.newCompany, old.newCompany);
    const margin = +old.margin || 75;
    for (const k of PROFILE_KEYS) S.profiles[k].margin = margin;
    S.companies = old.companies.map((c, idx) => {
      const out = { id: c.id, name: c.name, profile: PROFILE_KEYS.includes(c.profile) ? c.profile : 'average', start: c.start, killAt: c.killAt || 0,
        people: c.people, salary: c.salary, other: c.other, keep: false, rules: true };
      const price = +c.mrr0 || 8000, pts = [];
      let mrr = 0;
      for (let age = 1; age <= H; age++) {
        if (+c.firstCust > 0 && age === +c.firstCust) mrr = +c.mrr0;
        else if (mrr > 0) mrr *= 1 + (+c.growth / 100) * (+c.cap > 0 ? Math.max(0, 1 - mrr / +c.cap) : 1);
        if (mrr > 0 && [0, 3, 6, 12, 24, 36].includes(age - +c.firstCust)) pts.push({ m: age, n: Math.round(mrr / price * 10) / 10 });
      }
      return Object.assign(out, curveDefaults({ curve: pts, tailMode: 'pct', tail: Math.round(+c.growth / 2 * 10) / 10, price, margin, maxUsers: +c.cap > 0 ? Math.round(+c.cap / price) : 0 }));
    });
    // companies 1 and 2 become the two real companies
    const real = realCompanies(S);
    real.forEach((r, k) => { if (S.companies[k]) S.companies[k] = Object.assign(r, { id: S.companies[k].id }); else S.companies.push(r); });
    return S;
  }

  // Customers (all users, paying or not) in each month of the company's life.
  // Milestones are reached by straight lines; after the last one the tail rule applies, less churn.
  function customersOf(c, months) {
    const seen = new Map();
    for (const p of c.curve || []) { const m = Math.round(+p.m); if (m >= 1 && isFinite(+p.n)) seen.set(m, Math.max(0, +p.n)); }
    const pts = [...seen.entries()].sort((a, b) => a[0] - b[0]), out = new Array(months + 1).fill(0);
    if (!pts.length) return out;
    const last = pts[pts.length - 1], cap = +c.maxUsers > 0 ? +c.maxUsers : Infinity;
    let k = 0;
    for (let age = 1; age <= months; age++) {
      let u;
      if (age < pts[0][0]) u = 0;
      else if (age <= last[0]) {
        while (k + 1 < pts.length && pts[k + 1][0] <= age) k++;
        const a = pts[k], b = pts[k + 1];
        u = !b || age === a[0] ? a[1] : a[1] + (b[1] - a[1]) * (age - a[0]) / (b[0] - a[0]);
      } else {
        const prev = out[age - 1];
        u = prev + (c.tailMode === 'pct' ? prev * (+c.tail || 0) / 100 : (+c.tail || 0)) - prev * (+c.churn || 0) / 100;
      }
      out[age] = Math.max(0, Math.min(cap, u));
    }
    return out;
  }
  // Revenue and gross profit for a number of customers.
  function earnings(c, users) {
    const payers = users * (c.payShare == null ? 100 : +c.payShare) / 100, introN = Math.max(0, +c.introN || 0);
    const revenue = Math.min(payers, introN) * (+c.introPrice || 0) + Math.max(0, payers - introN) * (+c.price || 0) + users * (+c.otherRev || 0);
    const direct = revenue * (1 - (c.margin == null ? 75 : +c.margin) / 100) + users * (+c.userCost || 0);
    return { payers, revenue, direct, gp: revenue - direct };
  }

  // Share of new companies per profile, from the intake's success settings.
  function outcomeMix(I) {
    const cl = v => Math.max(0, Math.min(100, +v || 0)) / 100, s = cl(I.success), b = cl(I.breakout), nt = cl(I.noTraction);
    return { strong: s * b, average: s * (1 - b), weak: (1 - s) * (1 - nt), none: (1 - s) * nt };
  }
  // Seeded random numbers, so the same seed always gives the same companies.
  function rng(seed) {
    let a = (Math.floor(+seed) || 1) * 2654435761 >>> 0;
    const u = () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const normal = () => { let x = 0; while (!x) x = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u()); };
    return { u, normal };
  }

  // Builds the company list from the intake. Each new company draws its profile from the outcome mix,
  // then luck: a size factor (average 1) on its customers and a shift of about a month in its timing.
  // Companies start evenly spread over each year. Companies marked "keep" stay and count towards their year's intake.
  // Each company also gets three random numbers `u` that decide its life after a spin-off (see fateOf). They come from a
  // second stream, so the profile and luck draws are the same as before they existed.
  // `opt.shared` (used by the many futures) multiplies the success rate: the factory as a whole doing better or worse than assumed.
  function generateCompanies(S, opt) {
    const H = S.years * 12, I = S.intake, g = opt && +opt.shared > 0 ? +opt.shared : 1;
    const mix = outcomeMix(g === 1 ? I : Object.assign({}, I, { success: Math.min(95, (+I.success || 0) * g) }));
    const R = rng(I.seed), R2 = rng((Math.floor(+I.seed) || 1) * 7919 + 17), sd = Math.max(0, +I.spread || 0) / 100;
    const kept = (S.companies || []).filter(c => c.keep), out = kept.map(c => c);
    let id = kept.reduce((m, c) => Math.max(m, +c.id || 0), 0);
    for (let y = 0; y < I.years; y++) {
      const keptHere = kept.filter(c => Math.floor((+c.start - 1) / 12) === y).length;
      const count = Math.max(0, (y === 0 ? +I.y1 : +I.later) - keptHere);
      for (let i = 0; i < count; i++) {
        const start = 1 + y * 12 + Math.floor(i * 12 / count);
        if (start > H) break;
        id++;
        let u = R.u(), key = 'none';
        for (const k of PROFILE_KEYS) { if (u < mix[k]) { key = k; break; } u -= mix[k]; }
        const luck = Math.exp(R.normal() * sd - sd * sd / 2), shift = Math.round(R.normal() * 0.8 * Math.min(1, sd / 0.35));
        const fate = [R2.u(), R2.u(), R2.u()].map(x => Math.round(x * 1e5) / 1e5);
        const v = profileValues(S.profiles[key]);
        if (key !== 'none') {
          // first customer stays in months 4–6, the factory's promise for companies that make it
          const f0 = v.curve.length ? Math.min(...v.curve.map(p => p.m)) : 5, sh = Math.max(4 - f0, Math.min(6 - f0, shift));
          v.curve = v.curve.map(p => ({ m: Math.max(1, p.m + sh), n: Math.round(p.n * luck * 10) / 10 }));
          if (+v.maxUsers > 0) v.maxUsers = Math.round(v.maxUsers * luck);
          if (v.tailMode !== 'pct') v.tail = Math.round(v.tail * luck * 100) / 100;
        }
        out.push(Object.assign({ id, name: 'Company ' + id, profile: key, start, killAt: 0, keep: false, rules: true,
          luck: Math.round(luck * 100) / 100, shift, u: fate },
          { people: +S.newCompany.people, salary: +S.newCompany.salary, other: +S.newCompany.other }, v));
      }
    }
    return out;
  }

  // A company's life after a spin-off:
  //   potential: how many times past its factory ceiling it can grow. A power law: P(potential ≥ x) = x^-a, with a set so that
  //     `spin.tail10` % reach 10× (at 10%: half stay under 2×, one in ten passes 10×, one in a hundred reaches 100×);
  //   exitAfter: months after the spin-off until it is sold or listed (0 = not within 30 years);
  //   failAfter: months after the spin-off until it shuts down (0 = it does not).
  // Sale and failure race each other at the yearly odds in `exit`; whichever comes first happens.
  // The draws are the company's `u` (or, for a company without them, numbers fixed by its id and the seed), so changing the odds
  // changes every company's fate at once. A company's own `potential`, `exitAfter` or `failAfter` overrides the draw.
  function fateOf(c, S) {
    const SP = spinOf(S), X = exitOf(S);
    let u = c.u;
    if (!Array.isArray(u) || u.length < 3) { const r = rng(((Math.floor(+S.intake.seed) || 1) * 7919 + 17) + (Math.floor(+c.id) || 0) * 104729); u = [r.u(), r.u(), r.u()]; }
    const p10 = Math.min(0.99, pct01(SP.tail10)), maxP = Math.max(1, +SP.maxPotential || 1), has = v => v != null && v !== '' && isFinite(+v);
    const potential = +c.potential > 0 ? +c.potential : p10 > 0 ? Math.min(maxP, Math.pow(Math.max(1e-9, u[0]), 1 / Math.log10(p10))) : 1;
    const months = (yearly, x) => { const p = Math.min(0.99, pct01(yearly)); return p > 0 ? -Math.log(Math.max(1e-9, x)) / -Math.log(1 - p) * 12 : Infinity; };
    const te = months(X.rate, u[1]), tf = months(X.fail, u[2]), own = has(c.exitAfter) || has(c.failAfter);
    const exitAfter = own ? Math.max(0, Math.round(+c.exitAfter || 0)) : te <= tf && te <= 360 ? Math.max(6, Math.round(te)) : 0;
    const failAfter = own ? (exitAfter ? 0 : Math.max(0, Math.round(+c.failAfter || 0))) : tf < te && tf <= 360 ? Math.max(6, Math.round(tf)) : 0;
    return { potential, exitAfter, failAfter };
  }

  // One company's path through the factory, month by month.
  //
  // Two kinds of deal:
  //   factory (the default): the company runs inside the factory. The factory books its revenue and costs, covers every loss,
  //     and keeps `factoryShare` % of every profit; the founder gets the rest.
  //   equity (deal: 'equity'): a company of its own that the factory has invested in, like Andrum and ArcadeForge.
  //     The factory funds its losses for `fundMonths` company months (0 = no limit), up to `fundCap` SEK in all (0 = no limit),
  //     and takes no profit: profit stays in the company. Losses beyond that are `outside`: money the company must find
  //     elsewhere (a round, its founders). Its revenue and costs are not on the factory's books; only the funding is.
  //
  // People: the company starts with `people` and adds one for every `newCompany.hireMrr` SEK of monthly revenue.
  //
  // A factory company whose revenue reaches `spin.mrr` is spun off the month after. From then on it is off the factory's books:
  //   it may grow past its factory ceiling (maxUsers × potential), at `spin.growth` % a month above that ceiling;
  //   the factory's stake (`own`) starts at spin.own × (1 − spin.dilution) and shrinks by `spin.later` % each time revenue triples;
  //   it ends by being sold (`exitCash`: the factory's stake turned into money, phase 'sold') or shutting down (phase 'failed'),
  //   or it is still held at the end of the period.
  function companyPath(c, S) {
    const H = S.years * 12, load = 1 + S.loadPct / 100, share = S.factoryShare / 100, R = S.rules, rulesOn = c.rules !== false;
    const perHead = (+c.salary) * load, hireMrr = Math.max(0, +(S.newCompany || {}).hireMrr || 0), other = +c.other, start = Math.round(+c.start);
    const equity = c.deal === 'equity', fundMonths = Math.max(0, +c.fundMonths || 0), fundCap = Math.max(0, +c.fundCap || 0);
    const SP = spinOf(S), I = investorsOf(S), capShare = Math.min(+I.distPct || 0, +S.factoryShare || 0) / 100;
    const later = pct01(SP.later), worth = worthOf(S), fate = fateOf(c, S);
    const z = () => new Array(H + 1).fill(0);
    const t = { id: c.id, name: c.name, profile: c.profile, start, equity, phase: new Array(H + 1).fill(''),
      mrr: z(), gp: z(), users: z(), payers: z(), people: z(), other: z(), windDown: z(), toFounder: z(), toFactory: z(), heads: z(),
      funding: z(), outside: z(), retained: z(), off: z(), toCapTable: z(), own: z(), dil: z(), exitCash: z(),
      killedAt: 0, reason: '', firstRevenue: 0, firstProfit: 0, lastMonth: 0, funded: 0, fundingEnds: 0,
      spunAt: 0, spunMrr: 0, soldAt: 0, failedAt: 0, potential: fate.potential, salary: +c.salary || 0,
      gone: 0, closedAt: 0, unborn: false };   // set if the factory is wound up (closeFactory)
    // equity deals: how much of a loss the factory covers this company month
    const cover = (loss, age) => {
      if (loss <= 0 || (fundMonths && age > fundMonths)) return 0;
      const c = Math.min(loss, fundCap ? Math.max(0, fundCap - t.funded) : Infinity);
      t.funded += c; return c;
    };
    const cust = customersOf(c, H), cap0 = +c.maxUsers > 0 ? +c.maxUsers : 0, ceiling = cap0 * fate.potential;
    const netGrowth = 1 + (+SP.growth || 0) / 100 - (+c.churn || 0) / 100;
    let lastCost = 0, topMrr = 0;
    for (let m = Math.max(1, start); m <= H; m++) {
      const age = m - start + 1;
      if (t.killedAt) {
        // wind-down: salaries run during the notice period, nothing else
        if (m > t.killedAt + R.windDown) break;
        t.phase[m] = 'wind'; t.windDown[m] = lastCost; t.lastMonth = m;
        if (equity) { const f = cover(lastCost, age); t.funding[m] = f; t.outside[m] = lastCost - f; t.toFactory[m] = -f; }
        else t.toFactory[m] = -lastCost;
        continue;
      }
      // customers: the company's own curve. Once spun off, a company that has reached its factory ceiling keeps growing above it.
      // A company without a ceiling (Max customers 0) just follows its curve.
      let users = cust[age];
      if (t.spunAt && cap0 > 0 && users >= cap0) users = Math.min(ceiling, Math.max(cap0, t.users[m - 1] * netGrowth));
      const e = earnings(c, users), mrr = e.revenue, gp = e.gp;
      const heads = (+c.people) + (hireMrr > 0 ? Math.floor(mrr / hireMrr) : 0), peopleCost = heads * perHead, result = gp - peopleCost - other;
      t.users[m] = users; t.payers[m] = e.payers; t.mrr[m] = mrr; t.lastMonth = m;
      if (t.spunAt) {
        topMrr = Math.max(topMrr, mrr);
        // what is left of a stake after the spin-off round and the later ones; the factory and the founder are diluted alike
        const dil = (1 - pct01(SP.dilution)) * Math.pow(1 - later, t.spunMrr > 0 ? Math.max(0, Math.log(topMrr / t.spunMrr) / Math.log(3)) : 0), own = pct01(SP.own) * dil;
        t.dil[m] = dil;
        if (fate.failAfter && m >= t.spunAt + fate.failAfter) { t.phase[m] = 'failed'; t.failedAt = m; t.reason = 'Shut down after its spin-off'; t.mrr[m] = 0; t.users[m] = 0; t.payers[m] = 0; break; }
        if (fate.exitAfter && m >= t.spunAt + fate.exitAfter) { t.phase[m] = 'sold'; t.soldAt = m; t.own[m] = own; t.exitCash[m] = own * worth(mrr, t.profile); break; }
        // spun off: its own company now, off the factory's books; the factory keeps a stake
        t.phase[m] = result < 0 ? 'loss' : 'profit';
        t.gp[m] = gp; t.people[m] = peopleCost; t.other[m] = other; t.heads[m] = heads;
        t.off[m] = 1; t.own[m] = own; t.retained[m] = Math.max(0, result); t.outside[m] = Math.max(0, -result);
        continue;
      }
      t.phase[m] = mrr <= 0 ? 'build' : result < 0 ? 'loss' : 'profit';
      t.gp[m] = gp; t.people[m] = peopleCost; t.other[m] = other; t.heads[m] = heads; lastCost = peopleCost;
      if (equity) {
        const f = cover(-result, age);
        t.funding[m] = f; t.outside[m] = result < 0 ? -result - f : 0; t.retained[m] = Math.max(0, result); t.toFactory[m] = -f;
        if (f > 0) t.fundingEnds = m;
      } else {
        const toFounder = result > 0 ? result * (1 - share) : 0;
        t.toFounder[m] = toFounder; t.toFactory[m] = result - toFounder; t.toCapTable[m] = Math.max(0, result) * capShare;
      }
      if (mrr > 0 && !t.firstRevenue) t.firstRevenue = m;
      if (result > 0 && !t.firstProfit) t.firstProfit = m;
      // spin-off: a factory company whose revenue reaches the threshold leaves the factory from next month (deck: the founder's right)
      if (!equity && SP.mrr > 0 && mrr >= SP.mrr) { t.spunAt = m; t.spunMrr = mrr; topMrr = mrr; continue; }
      // rules are tested at the end of the month
      let why = '';
      if (+c.killAt > 0 && age >= +c.killAt) why = 'Stopped manually in company month ' + c.killAt;
      else if (rulesOn && mrr <= 0 && R.noCustomer > 0 && age >= R.noCustomer) why = 'No customer after ' + R.noCustomer + ' months';
      else if (rulesOn && R.reviewMonth > 0 && age === +R.reviewMonth && mrr < R.reviewMrr) why = 'Below ' + Math.round(R.reviewMrr).toLocaleString('en-GB') + ' SEK/month at review';
      if (why) { t.killedAt = m; t.reason = why; }
    }
    return t;
  }

  // The factory's share of each company and what each company is worth, shared by the run (which prices follow-on rounds) and Holdings.
  // Inside the factory a company is valued at `val.own` % (0 = the stake the factory will hold after a spin-off and its round),
  // unless the company has its own `own` % (above 0), as Andrum and ArcadeForge do.
  // A spun-off company is held at the stake left after its rounds; a company that is stopped, sold or shut down is worth nothing.
  function stakeFns(cos, S) {
    const V = Object.assign({ multiple: 5, own: 0, preRevenue: 0 }, S.val), SP = spinOf(S), worth = worthOf(S);
    const own = +V.own > 0 ? pct01(V.own) : pct01(SP.own) * (1 - pct01(SP.dilution));
    const ownSet = cos.map((t, i) => { const c = (S.companies || [])[i], o = c ? +c.own : 0; return o > 0 ? Math.min(100, o) / 100 : own; });
    // from the month the factory is wound up its stakes are sold: it holds nothing
    const ownAt = (i, m) => cos[i].gone && m >= cos[i].gone ? 0 : cos[i].off[m] || cos[i].phase[m] === 'sold' ? cos[i].own[m] : ownSet[i];
    const worthAt = (t, m) => { const ph = t.phase[m]; return !ph || ph === 'wind' || ph === 'sold' || ph === 'failed' ? 0 : worth(t.mrr[m], t.profile); };
    return { V, own, ownAt, worthAt };
  }

  // What the companies are worth, month by month, and the factory's part of it.
  // `prof` is the factory's stake per profile; `share` (in `at`) is the company's part of all the stakes.
  function valuation(R, S) {
    const K = stakeFns(R.companies, S), V = K.V, H = S.years * 12, own = K.own, ownAt = K.ownAt, worth = K.worthAt;
    const SP = spinOf(S), spunOwn = pct01(SP.own) * (1 - pct01(SP.dilution));
    const months = [];
    let paidIn = 0;
    for (let m = 1; m <= H; m++) {
      let total = 0, stake = 0, n = 0;
      const prof = {};
      R.companies.forEach((t, i) => { const w = worth(t, m), st = w * ownAt(i, m); total += w; stake += st; if (w > 0) n++; prof[t.profile] = (prof[t.profile] || 0) + st; paidIn -= t.toFactory[m] + t.exitCash[m]; });
      months.push({ m, total, stake, n, prof, paidIn });
    }
    const at = m => {
      const rows = R.companies.map((t, i) => {
        let paid = 0; for (let k = 1; k <= m; k++) paid -= t.toFactory[k] + t.exitCash[k];
        const value = worth(t, m), sold = !!t.soldAt && t.soldAt <= m, failed = !!t.failedAt && t.failedAt <= m;
        const o = sold ? t.own[t.soldAt] : ownAt(i, m);
        return { i, name: t.name, profile: t.profile, arr: value || (t.phase[m] && t.phase[m] !== 'wind' && !sold && !failed) ? t.mrr[m] * 12 : 0, value, own: o, ownSet: o !== own, spun: !!t.off[m],
          sold, failed, proceeds: sold ? t.exitCash[t.soldAt] : 0, potential: t.potential, stake: value * o, paid, stopped: t.killedAt && t.killedAt < m, started: t.start <= m };
      });
      const all = rows.reduce((a, x) => a + x.stake, 0);
      rows.forEach(x => { x.share = all ? x.stake / all : 0; });
      return rows;
    };
    return { months, at, own, spunOwn, multiple: +V.multiple || 0, multiples: Object.assign({}, V.multiples) };
  }

  // The factory's books, month by month.
  //   revenue: every company's, the factory's own and those it only holds a stake in; revenueOwn: only companies on the factory's books.
  //   exits: money from selling stakes in spun-off companies. It is not part of the operating result (net).
  //   raised: a follow-on round from new investors (see `raise` in defaults); `sold` is the share of the factory they get.
  //     No round is raised before the first planned capital has come in, or while planned capital arrives before the cash is gone.
  //   capTable: the cap table's share of product profit; with `exit.payout` % of exit money it is owed to the owners and
  //     paid out once a year. Owners are paid only from cash the factory would have had without follow-on rounds (`cashOwn`),
  //     above the reserve: `reserve` months of costs (not counting founders' profit share, which is only paid out of profit),
  //     and never less than a year more than the runway that would trigger a round, so that the factory does not pay its owners
  //     and then have to raise before the next payout.
  // So the payouts are the same with follow-on rounds on or off, as long as the factory lasts.
  //
  // Out of money: with no follow-on round, the first month the factory cannot pay its costs it is wound up (see `windUp` in defaults)
  // and nothing more happens on its books. The summary's `woundUpAt` is that month. Its minCash, minCashMonth and capitalNeed
  // still say how much more capital the plan would have needed: they come from the same run with the shortfall carried at no cost
  // (`run(S, { through: true })`), which is also what a run with follow-on rounds on is measured against.
  function run(S, opt) {
    const free = runCore(S, false);
    if ((opt && opt.through) || raiseOf(S).on || !free.summary.cashOut) return free;
    const R = runCore(S, true), a = free.summary;
    Object.assign(R.summary, { minCash: a.minCash, minCashMonth: a.minCashMonth, capitalNeed: a.capitalNeed });
    return R;
  }
  // The factory is wound up in month m: what that does to each company's path.
  //   not started yet: it never starts;
  //   inside the factory: closed that month (`closedAt`), unless it had already been stopped;
  //   spun off: it goes on as its own company (its founder still has their part), but the factory's stake is sold;
  //   equity deal: it goes on too, and has to find the money the factory would have put in.
  const PATH_KEYS = ['mrr', 'gp', 'users', 'payers', 'people', 'other', 'windDown', 'toFounder', 'toFactory', 'heads', 'funding', 'outside', 'retained', 'off', 'toCapTable', 'own', 'dil', 'exitCash'];
  function closeFactory(cos, m, H) {
    for (const t of cos) {
      t.gone = m;
      if (t.equity && t.start <= m) {
        for (let k = m + 1; k <= H; k++) { t.outside[k] += t.funding[k]; t.funded -= t.funding[k]; t.funding[k] = 0; t.toFactory[k] = 0; }
        if (t.fundingEnds > m) t.fundingEnds = m;
        continue;
      }
      if (t.spunAt && t.spunAt <= m) { for (let k = m + 1; k <= H; k++) { t.exitCash[k] = 0; t.own[k] = 0; } continue; }
      for (let k = m + 1; k <= H; k++) { for (const key of PATH_KEYS) t[key][k] = 0; t.phase[k] = ''; }
      for (const key of ['killedAt', 'spunAt', 'soldAt', 'failedAt', 'firstRevenue', 'firstProfit']) if (t[key] > m) t[key] = 0;
      if (!t.spunAt) t.spunMrr = 0;
      if (t.start > m) { t.unborn = true; t.lastMonth = 0; t.reason = ''; continue; }
      t.lastMonth = Math.min(t.lastMonth, m);
      if (!t.killedAt) { t.closedAt = m; t.reason = 'The factory ran out of money'; }
    }
  }
  function runCore(S, stop) {
    const H = S.years * 12, load = 1 + S.loadPct / 100;
    const cos = S.companies.map(c => companyPath(c, S)), K = stakeFns(cos, S);
    const months = [], raises = [], reserveMonths = Math.max(0, +investorsOf(S).reserve || 0), X = exitOf(S), RZ = raiseOf(S);
    const payout = pct01(X.payout), premium = Math.max(0, +RZ.premium || 0) / 100;
    let cash = 0, owed = 0, raisedSoFar = 0, capitalSoFar = 0, woundUpAt = 0;
    const burns = [], capMonths = S.capital.filter(k => (+k.amount || 0) > 0).map(k => Math.round(+k.month));
    for (let m = 1; m <= H; m++) {
      const r = { m, liquidation: 0, windUp: 0, nClosed: 0, costs: 0, net: 0, capacity: 0, capital: 0, partners: 0, staff: 0, fixed: 0, coPeople: 0, coOther: 0, windDown: 0, founderShare: 0, funding: 0, outside: 0,
        revenue: 0, revenueOwn: 0, grossProfit: 0, coContribution: 0, nPartners: 0, nStaff: 0, nFounders: 0, nActive: 0,
        nBuild: 0, nLoss: 0, nProfit: 0, nWind: 0, nSpun: 0, killedSoFar: 0, startedSoFar: 0, capTable: 0, dist: 0, owed: 0,
        exits: 0, raised: 0, pre: 0, sold: 0, stake: 0 };
      if (woundUpAt) {
        // wound up: nothing more happens
        const z = months[woundUpAt - 1];
        months.push(Object.assign(r, { cash, raisedSoFar, cashOwn: cash - raisedSoFar, owed, killedSoFar: z.killedSoFar, startedSoFar: z.startedSoFar }));
        continue;
      }
      for (const k of S.capital) if (Math.round(+k.month) === m) r.capital += +k.amount || 0;
      for (const p of S.partners) if (m >= +p.start && (!+p.end || m <= +p.end)) { r.partners += +p.salary * load; r.nPartners++; }
      for (const p of S.staff) if (m >= +p.start && (!+p.end || m <= +p.end)) { r.staff += +p.salary * load; r.nStaff++; }
      for (const f of S.fixed) r.fixed += +f.amount || 0;
      cos.forEach((t, i) => {
        if (t.start <= m) r.startedSoFar++;
        if (t.killedAt && t.killedAt < m) r.killedSoFar++;
        const ph = t.phase[m];
        if (!ph) return;
        r.stake += K.worthAt(t, m) * K.ownAt(i, m);
        if (ph === 'sold') { r.exits += t.exitCash[m]; return; }
        if (ph === 'failed') return;
        r.revenue += t.mrr[m]; r.coContribution += t.toFactory[m];
        if (t.equity) { r.funding += t.funding[m]; r.outside += t.outside[m]; }
        else if (t.off[m]) { r.outside += t.outside[m]; r.nSpun++; return; }   // spun off: not in the factory any more
        else { r.revenueOwn += t.mrr[m]; r.coPeople += t.people[m]; r.coOther += t.other[m]; r.windDown += t.windDown[m]; r.founderShare += t.toFounder[m]; r.grossProfit += t.gp[m]; r.capTable += t.toCapTable[m]; }
        if (ph === 'wind') r.nWind++;
        else { r.nActive++; r.nFounders += t.heads[m]; if (ph === 'build') r.nBuild++; else if (ph === 'loss') r.nLoss++; else r.nProfit++; }
      });
      r.capacity = (r.nPartners + r.nStaff) * S.perOperator;
      r.costs = r.partners + r.staff + r.fixed + r.coPeople + r.coOther + r.windDown + r.founderShare + r.funding;
      r.net = r.grossProfit - r.costs;   // factory result for the month, excluding capital, exits and payouts
      owed += r.capTable + r.exits * payout;
      let now = cash + r.capital + r.net + r.exits;
      if (stop && now < 0) {
        // out of money: the stakes are sold, unpaid bills come first and the owners get what is left
        woundUpAt = m;
        r.liquidation = pct01(windUpOf(S).recover) * r.stake; r.stake = 0;
        now += r.liquidation;
        r.windUp = r.dist = Math.max(0, Math.floor(now));
        cash = now - r.dist;
        r.owed = owed; r.cash = cash; r.raisedSoFar = raisedSoFar; r.cashOwn = cash - raisedSoFar;
        months.push(r);
        closeFactory(cos, m, H);
        r.nClosed = cos.filter(t => t.closedAt).length;
        continue;
      }
      // follow-on round: raised while there is still some runway left, sized from the burn of the last six months
      burns.push(Math.max(0, -r.net)); if (burns.length > 6) burns.shift();
      const burn = burns.reduce((a, b) => a + b, 0) / burns.length;
      capitalSoFar += r.capital;
      const trigger = Math.max(0, +RZ.trigger || 0), nextCap = capMonths.filter(x => x > m && x <= H).reduce((a, x) => Math.min(a, x), Infinity);
      const bridged = isFinite(nextCap) && now >= burn * (nextCap - m);   // planned capital arrives before the cash is gone
      if (RZ.on && m < H && burn > 0 && capitalSoFar > 0 && !bridged && now < burn * trigger) {
        // enough for `months` of the burn, or only a bridge to the next planned capital if some is still to come
        const amount = Math.max(1e6, Math.ceil((isFinite(nextCap) ? burn * (nextCap - m) - Math.max(0, now) : burn * Math.max(1, +RZ.months || 0)) / 1e6) * 1e6);
        const pre = Math.max(amount / 9, (now + r.stake) * premium);   // new investors never get more than 90%
        r.raised = amount; r.pre = pre; r.sold = amount / (pre + amount);
        raises.push({ m, amount, pre, sold: r.sold }); now += amount; raisedSoFar += amount;
      }
      // payouts to the cap table: once a year (each 12th month and the last month), from the factory's own cash above the reserve
      const keep = Math.max((r.costs - r.founderShare) * reserveMonths, burn * (trigger + 12));
      if (m % 12 === 0 || m === H) { r.dist = Math.min(owed, Math.max(0, Math.floor(now - raisedSoFar - keep))); owed -= r.dist; }
      r.owed = owed;
      cash = now - r.dist;
      r.cash = cash; r.raisedSoFar = raisedSoFar; r.cashOwn = cash - raisedSoFar;
      months.push(r);
    }
    const firstWhere = f => { for (const r of months) if (f(r)) return r.m; return 0; };
    // first month from which the condition holds until the end of the period
    const fromThenOn = f => { let last = 0; for (const r of months) if (!f(r)) last = r.m; return last < H ? last + 1 : 0; };
    const sum = k => months.reduce((s, r) => s + r[k], 0);
    let minCash = Infinity, minCashMonth = 0;
    for (const r of months) if (r.cashOwn < minCash) { minCash = r.cashOwn; minCashMonth = r.m; }
    const upTo = k => cos.filter(t => t[k] && (!woundUpAt || t[k] <= woundUpAt)).length;
    const summary = {
      woundUpAt, cashOut: woundUpAt || firstWhere(r => r.cashOwn < 0),
      firstRevenue: firstWhere(r => r.revenue > 0),
      // a factory that is wound up never carries itself
      companiesCarry: woundUpAt ? 0 : fromThenOn(r => r.revenue > 0 && r.coContribution >= 0),
      breakEven: woundUpAt ? 0 : fromThenOn(r => r.net >= 0),
      minCash, minCashMonth, capitalNeed: Math.max(0, -minCash), endCash: cash, endCashOwn: cash - raisedSoFar,
      raises, raised: raisedSoFar, keptAfterRaises: raises.reduce((a, x) => a * (1 - x.sold), 1),
      totals: { capital: sum('capital'), revenue: sum('revenue'), revenueOwn: sum('revenueOwn'), grossProfit: sum('grossProfit'), costs: sum('costs'),
        partners: sum('partners'), staff: sum('staff'), fixed: sum('fixed'), coPeople: sum('coPeople'), coOther: sum('coOther'),
        windDown: sum('windDown'), founderShare: sum('founderShare'), funding: sum('funding'), outside: sum('outside'), capTable: sum('capTable'), dist: sum('dist'),
        exits: sum('exits'), raised: raisedSoFar, liquidation: sum('liquidation'), windUp: sum('windUp') },
      owedAtEnd: owed, spun: upTo('spunAt'), sold: upTo('soldAt'), failed: upTo('failedAt'),
      started: cos.filter(t => !t.unborn && t.start >= 1 && t.start <= H).length,
      killed: cos.filter(t => t.killedAt).length, closed: cos.filter(t => t.closedAt).length,
    };
    return { S, H, months, companies: cos, summary };
  }

  // What it takes for the factory to carry itself once everyone is hired.
  function needs(S) {
    const load = 1 + S.loadPct / 100, margin = (+S.profiles.average.margin || 75) / 100, share = S.factoryShare / 100, H = S.years * 12;
    const team = S.partners.reduce((s, p) => s + +p.salary * load, 0)
      + S.staff.filter(p => !+p.end || +p.end >= H).reduce((s, p) => s + +p.salary * load, 0);
    const fixed = S.fixed.reduce((s, f) => s + (+f.amount || 0), 0);
    const base = team + fixed;
    const perCo = +S.newCompany.people * +S.newCompany.salary * load + +S.newCompany.other;
    const forMrr = mrr => { const each = (mrr * margin - perCo) * share; return { each, count: each > 0 ? Math.ceil(base / each) : Infinity }; };
    return { team, fixed, base, perCo, coBreakEvenMrr: perCo / margin, profitNeeded: base / share, revenueNeeded: base / share / margin, margin, share, forMrr };
  }

  function scaleCurve(c, f) {
    (c.curve || []).forEach(p => { p.n = +p.n * f; });
    if (c.tailMode !== 'pct') c.tail = +c.tail * f;
    if (+c.maxUsers > 0) c.maxUsers = +c.maxUsers * f;
  }

  // The same factory when one thing goes worse (or better). `tvpi` is the first investors' total multiple at the end.
  function stress(S) {
    const clone = () => JSON.parse(JSON.stringify(S));
    const avg = S.profiles.average;
    const V = [
      ['As set up', s => s],
      // the deadlines move too: otherwise late customers only get more companies stopped, which looks like saving money
      ['Customers come 3 months later, and the factory waits 3 months longer', s => { s.companies.forEach(c => { (c.curve || []).forEach(p => { p.m = +p.m + 3; }); });
        if (+s.rules.noCustomer > 0) s.rules.noCustomer = +s.rules.noCustomer + 3; if (+s.rules.reviewMonth > 0) s.rules.reviewMonth = +s.rules.reviewMonth + 3; return s; }],
      ['30% fewer customers', s => { s.companies.forEach(c => scaleCurve(c, 0.7)); return s; }],
      ['Strong companies turn out average', s => { s.companies.forEach(c => { if (c.profile === 'strong') { c.profile = 'average'; Object.assign(c, profileValues(avg)); } }); return s; }],
      ['No company grows past its factory ceiling', s => { s.spin = Object.assign({}, s.spin, { tail10: 0 }); s.companies.forEach(c => { delete c.potential; }); return s; }],
      ['No spun-off company is sold', s => { s.exit = Object.assign({}, s.exit, { rate: 0 }); s.companies.forEach(c => { if (+c.exitAfter > 0) c.exitAfter = 0; }); return s; }],
      ['No intake after year one', s => { s.companies = s.companies.filter(c => +c.start <= 12); return s; }],
      ['30% more customers', s => { s.companies.forEach(c => scaleCurve(c, 1.3)); return s; }],
    ];
    return V.map(([label, f]) => { const s = f(clone()), R = run(s), I = investorReturns(R, s); return { label, summary: R.summary, tvpi: I.end.tvpi, dpi: I.end.dpi, own: I.end.own }; });
  }

  // What the factory's first investors get, and when. All planned capital is taken to be their money for `investors.own` % of the factory.
  //   own: their share of the factory. It starts at `investors.own` and shrinks with every follow-on round sold to new investors;
  //   cash: their share of each payout to the cap table (profit share and money from sold spin-offs);
  //   paper value: their share of the factory itself, cash plus its stakes in companies (Holdings), which only turns into money at a sale;
  //   DPI = cash back ÷ money in; TVPI = (cash back + paper value) ÷ money in; IRR counts the paper value at the end as if sold then.
  function investorReturns(R, S, V) {
    V = V || valuation(R, S);
    const I = investorsOf(S), own0 = pct01(I.own), H = R.H, months = [], gone = R.summary.woundUpAt;
    let paidIn = 0, cashBack = 0, own = own0;
    const flows = [];
    for (let m = 1; m <= H; m++) {
      const r = R.months[m - 1], v = V.months[m - 1];
      if (r.sold > 0) own *= 1 - r.sold;
      const toInv = r.dist * own;
      paidIn += r.capital; cashBack += toInv;
      // once the factory is wound up the owners have had what was left: nothing remains on paper, and unpaid bills are not theirs to cover
      const paper = gone && m >= gone ? 0 : own * (r.cash + v.stake);
      months.push({ m, in: r.capital, toInv, paidIn, cashBack, paper, own, dpi: paidIn ? cashBack / paidIn : 0, tvpi: paidIn ? (cashBack + paper) / paidIn : 0 });
      flows.push(toInv - r.capital + (m === H ? paper : 0));
    }
    // annual IRR from monthly flows, by bisection on the monthly rate
    const npv = q => flows.reduce((a, f, k) => a + f / Math.pow(1 + q, k + 1), 0);
    let irr = null;
    if (flows.some(f => f < 0) && flows.some(f => f > 0)) {
      let lo = -0.5, hi = 1;   // monthly; a lower bound nearer −1 underflows over long periods
      if (npv(lo) * npv(hi) < 0) { for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; } irr = Math.pow(1 + (lo + hi) / 2, 12) - 1; }
    }
    const end = months[H - 1], first = months.find(x => x.toInv > 0), even = months.find(x => x.paidIn > 0 && x.tvpi >= 1), back = months.find(x => x.paidIn > 0 && x.dpi >= 1);
    return { own: own0, months, end, irr, firstPayout: first ? first.m : 0, tvpiOne: even ? even.m : 0, dpiOne: back ? back.m : 0, owed: gone ? 0 : R.summary.owedAtEnd * end.own, raises: R.summary.raises, woundUpAt: gone || 0 };
  }

  // What each founder gets over the period. One founder per company; people hired later are employees.
  // Equity deals (Andrum, ArcadeForge) are left out: their founders' terms are their own.
  //   salary: the founder's own pay for every month the company runs (the same pay is assumed after a spin-off);
  //   profit: the founder's share of profit while the company is inside the factory;
  //   equity: at a spin-off the founder holds the part of the company the factory does not (deck: 50/50), diluted by the same rounds.
  //     `cash` if the company was sold, `paper` if it is still held at the end;
  //   job: what the same months would have paid at `founder.altSalary`.
  // Outcomes: none (stopped without a customer), review (stopped at the review or by hand), running (still inside the factory),
  // closed (inside the factory when it ran out of money), spun (spun off and still held), sold, failed (shut down after the spin-off).
  // A company that had not started when the factory was wound up has no founder.
  const FOUNDER_OUTCOMES = ['none', 'review', 'closed', 'running', 'spun', 'sold', 'failed'];
  function founders(R, S) {
    const SP = spinOf(S), mine = 1 - pct01(SP.own), first = 1 - pct01(SP.dilution), alt = Math.max(0, +(S.founder || {}).altSalary || 0), worth = worthOf(S), H = R.H;
    return R.companies.filter(t => !t.equity && !t.unborn && t.start >= 1 && t.start <= H).map(t => {
      let months = 0, profit = 0;
      for (let m = 1; m <= H; m++) { const ph = t.phase[m]; if (ph && ph !== 'sold' && ph !== 'failed') months++; profit += t.toFounder[m]; }
      // the founder's part of the company × what the rounds have left of it (a spin-off in the very last month has had only its first round)
      const cash = t.soldAt ? worth(t.mrr[t.soldAt], t.profile) * mine * t.dil[t.soldAt] : 0;
      const paper = t.spunAt && !t.soldAt && !t.failedAt ? worth(t.mrr[H], t.profile) * mine * (t.dil[H] || first) : 0;
      const outcome = t.failedAt ? 'failed' : t.soldAt ? 'sold' : t.spunAt ? 'spun' : t.closedAt ? 'closed' : t.killedAt ? (/^No customer/.test(t.reason) ? 'none' : 'review') : 'running';
      const salary = months * t.salary, job = months * alt;
      return { name: t.name, profile: t.profile, outcome, months, salary, profit, cash, paper, job, gain: salary + profit + cash + paper - job, gainCash: salary + profit + cash - job };
    });
  }
  function quantile(arr, p) { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))]; }
  // Founders grouped by outcome: how common each is, the average of each part, and the range of the gain over a job.
  function founderSummary(rows) {
    const mean = (a, k) => a.length ? a.reduce((s, x) => s + x[k], 0) / a.length : 0;
    const line = (key, a) => ({ key, n: a.length, share: rows.length ? a.length / rows.length : 0, months: mean(a, 'months'), salary: mean(a, 'salary'), profit: mean(a, 'profit'),
      cash: mean(a, 'cash'), paper: mean(a, 'paper'), job: mean(a, 'job'), gain: mean(a, 'gain'), gainCash: mean(a, 'gainCash'),
      range: [0.1, 0.5, 0.9].map(p => quantile(a.map(x => x.gain), p)), ahead: a.length ? a.filter(x => x.gain > 0).length / a.length : 0 });
    return { n: rows.length, by: FOUNDER_OUTCOMES.map(k => line(k, rows.filter(x => x.outcome === k))), all: line('all', rows) };
  }

  // The same factory in many possible futures: the generated companies are drawn again with other seeds, and in each future
  // the factory's true success rate is drawn around the one set (`intake.shared`), because nobody knows it yet.
  // Real companies and every other setting stay as they are.
  // `opt.light` leaves out the founders (used by the sensitivity runs).
  function futures(S, n, opt) {
    const H = S.years * 12, Y = Math.ceil(H / 12), out = [], light = opt && opt.light;
    let people = [];
    const cash = [];
    for (let k = 1; k <= n; k++) {
      const s = drawFuture(S, k), seed = s.intake.seed;
      const R = run(s), V = valuation(R, s), I = investorReturns(R, s, V), gen = R.companies.filter((t, j) => !s.companies[j].keep && t.start >= 1 && t.start <= H);
      const yearEnd = []; for (let y = 1; y <= Y; y++) { const x = I.months[Math.min(H, y * 12) - 1]; yearEnd.push({ dpi: x.dpi, tvpi: x.tvpi }); }
      // in a future where the factory is wound up, the companies it never got to judge count by the profile they drew
      const made = t => R.summary.woundUpAt ? t.profile === 'strong' || t.profile === 'average' : !t.killedAt;
      if (!light) cash.push(R.months.map(r => r.cash));
      out.push({ k, seed, minCashMonth: R.summary.minCashMonth, cashOut: R.summary.cashOut, woundUp: R.summary.woundUpAt, gap: R.summary.capitalNeed, minCash: R.summary.minCash, breakEven: R.summary.breakEven, endCash: R.summary.endCashOwn,
        success: gen.length ? gen.filter(made).length / gen.length : 0,
        raised: R.summary.raised, own: I.end.own, tvpi: I.end.tvpi, dpi: I.end.dpi, irr: I.irr == null ? -1 : I.irr, back: I.end.cashBack, paper: I.end.paper,
        spun: R.summary.spun, sold: R.summary.sold, yearEnd,
        // most people on the factory's books at once, and whether there were ever more companies than the team can support
        peak: R.months.reduce((a, r) => Math.max(a, r.nFounders), 0), over: R.months.some(r => r.nActive > r.capacity) });
      if (!light) people = people.concat(founders(R, s));
    }
    const col = k => out.map(r => r[k]), q3 = arr => [0.1, 0.5, 0.9].map(p => quantile(arr, p)), be = out.map(r => r.breakEven || Infinity);
    // the example future: the middle one by the investors' total multiple, from these same draws (drawFuture(S, example.k) gives it back)
    const mid = out.slice().sort((a, b) => a.tvpi - b.tvpi)[Math.floor((n - 1) / 2)];
    // why futures fail: futures that are wound up against those that last, the typical value of each
    const gone = out.filter(r => r.woundUp), kept = out.filter(r => !r.woundUp), med = (a, key) => a.length ? quantile(a.map(r => r[key]), 0.5) : null;
    const whyFail = { n: [gone.length, kept.length], success: [med(gone, 'success'), med(kept, 'success')], spun: [med(gone, 'spun'), med(kept, 'spun')], minCashMonth: [med(gone, 'minCashMonth'), med(kept, 'minCashMonth')] };
    const share = f => out.filter(f).length / n;
    // how the futures spread over the total multiple
    const edges = [0.5, 1, 1.5, 2, 3, 5, 10], hist = edges.concat([Infinity]).map((hi, i) => ({ lo: i ? edges[i - 1] : 0, hi, p: share(r => r.tvpi >= (i ? edges[i - 1] : -Infinity) && r.tvpi < hi) }));
    return { n, example: mid ? { k: mid.k, seed: mid.seed, tvpi: mid.tvpi } : null, whyFail,
      // cash at the end of each month across the futures: [P10, P50, P90]; a wound-up future keeps the cash it had left
      cashByMonth: light ? null : Array.from({ length: H }, (x, m) => q3(cash.map(c => c[m]))),
      pCashOut: share(r => r.cashOut), pWoundUp: share(r => r.woundUp), woundUpAt: q3(out.filter(r => r.woundUp).map(r => r.woundUp)), cashOutAt: q3(out.filter(r => r.cashOut).map(r => r.cashOut)), peak: q3(col('peak')), pOver: share(r => r.over), gap: q3(col('gap')), minCash: q3(col('minCash')), pNeverProfit: share(r => !r.breakEven),
      breakEven: q3(be), success: q3(col('success')), endCash: q3(col('endCash')),
      raised: q3(col('raised')), own: q3(col('own')), spun: q3(col('spun')), sold: q3(col('sold')),
      inv: { tvpi: q3(col('tvpi')), dpi: q3(col('dpi')), irr: q3(col('irr')), back: q3(col('back')), paper: q3(col('paper')),
        pTvpi: { 1: share(r => r.tvpi >= 1), 2: share(r => r.tvpi >= 2), 3: share(r => r.tvpi >= 3), 5: share(r => r.tvpi >= 5) },
        pDpi: { any: share(r => r.back > 0), half: share(r => r.dpi >= 0.5), 1: share(r => r.dpi >= 1) }, hist,
        byYear: Array.from({ length: Y }, (x, y) => ({ y: y + 1, dpi: q3(out.map(r => r.yearEnd[y].dpi)), tvpi: q3(out.map(r => r.yearEnd[y].tvpi)) })) },
      founders: light ? null : founderSummary(people) };
  }

  // Future number k of the many futures: the generated companies drawn again with seed base + k, at a true success rate
  // drawn around the one set (intake.shared). Real companies and every other setting stay. futures() uses the same draws.
  function drawFuture(S, k) {
    const base = (+S.intake.seed || 1) * 1000, sdS = Math.max(0, +S.intake.shared || 0) / 100, seed = base + k;
    const shared = sdS > 0 ? Math.exp(rng(seed * 31 + 7).normal() * sdS - sdS * sdS / 2) : 1;
    const s = Object.assign({}, S, { intake: Object.assign({}, S.intake, { seed }) });
    s.companies = generateCompanies(s, { shared });
    return s;
  }

  // The assumptions that could be wrong, each with a low and a high value. Used to rank what the result depends on most.
  // The ranges are judgement, except where a source is named: wide enough to be plausible, not the worst case.
  function drivers(S) {
    const I = S.intake, P = S.profiles, SP = spinOf(S), X = exitOf(S), V = Object.assign({ multiple: 5 }, S.val), RZ = raiseOf(S);
    const pts = (v, d) => Math.max(0, Math.min(100, (+v || 0) + d)), r1 = v => Math.round(v * 10) / 10;
    const scale = (keys, f) => s => { for (const k of PROFILE_KEYS) for (const key of keys) if (s.profiles[k][key] != null) s.profiles[k][key] = +s.profiles[k][key] * f; };
    const D = (key, label, lo, hi) => ({ key, label, lo: { label: lo[0], f: lo[1] }, hi: { label: hi[0], f: hi[1] } });
    return [
      D('success', 'Companies that succeed', [pts(I.success, -10) + '%', s => { s.intake.success = pts(I.success, -10); }], [pts(I.success, 10) + '%', s => { s.intake.success = pts(I.success, 10); }]),
      D('breakout', 'Breakouts among them', [pts(I.breakout, -10) + '%', s => { s.intake.breakout = pts(I.breakout, -10); }], [pts(I.breakout, 10) + '%', s => { s.intake.breakout = pts(I.breakout, 10); }]),
      D('tail', 'Spin-offs that grow 10× past the ceiling', ['3%', s => { s.spin.tail10 = 3; }], ['17%', s => { s.spin.tail10 = 17; }]),
      D('multiple', 'Value per krona of yearly revenue', ...(() => { const M = V.multiples || {}, ks = Object.keys(M), lab = f => ks.length ? ks.map(k => r1(+M[k] * f) + '×').join(', ') : r1(V.multiple * f) + '×';
        const set = f => s => { s.val.multiple = V.multiple * f; if (ks.length) { s.val.multiples = {}; ks.forEach(k => { s.val.multiples[k] = +M[k] * f; }); } };
        return [[lab(0.6), set(0.6)], [lab(1.6), set(1.6)]]; })()),
      D('price', 'Prices', ['−30%', scale(['price'], 0.7)], ['+30%', scale(['price'], 1.3)]),
      D('growth', 'Monthly growth, Strong and Average', ['−3 points', s => { for (const k of ['strong', 'average']) if (s.profiles[k].tailMode === 'pct') s.profiles[k].tail = Math.max(0, +P[k].tail - 3); }], ['+3 points', s => { for (const k of ['strong', 'average']) if (s.profiles[k].tailMode === 'pct') s.profiles[k].tail = +P[k].tail + 3; }]),
      D('intake', 'New companies a year', ['−40%', s => { s.intake.y1 = Math.round(+I.y1 * 0.6); s.intake.later = Math.round(+I.later * 0.6); }], ['+40%', s => { s.intake.y1 = Math.round(+I.y1 * 1.4); s.intake.later = Math.round(+I.later * 1.4); }]),
      D('cocost', 'Cost of running a company', ['+25%', s => { s.newCompany.salary = +S.newCompany.salary * 1.25; s.newCompany.other = +S.newCompany.other * 1.25; }], ['−25%', s => { s.newCompany.salary = +S.newCompany.salary * 0.75; s.newCompany.other = +S.newCompany.other * 0.75; }]),
      D('team', 'Partner and staff salaries', ['+25%', s => { s.partners.forEach(p => { p.salary = +p.salary * 1.25; }); s.staff.forEach(p => { p.salary = +p.salary * 1.25; }); }], ['−25%', s => { s.partners.forEach(p => { p.salary = +p.salary * 0.75; }); s.staff.forEach(p => { p.salary = +p.salary * 0.75; }); }]),
      D('hire', 'Revenue per extra hire', [Math.round(+S.newCompany.hireMrr / 2000) + 'k SEK/mo', s => { s.newCompany.hireMrr = +S.newCompany.hireMrr / 2; }], [Math.round(+S.newCompany.hireMrr * 2 / 1000) + 'k SEK/mo', s => { s.newCompany.hireMrr = +S.newCompany.hireMrr * 2; }]),
      D('rules', 'Stopping a company that is not working', ['6 months late', s => { if (+s.rules.noCustomer > 0) s.rules.noCustomer = +s.rules.noCustomer + 6; if (+s.rules.reviewMonth > 0) s.rules.reviewMonth = +s.rules.reviewMonth + 6; }], ['on time', s => {}]),
      D('spin', 'Spin-off threshold', [Math.round(+SP.mrr / 2000) + 'k SEK/mo', s => { s.spin.mrr = +SP.mrr / 2; }], [Math.round(+SP.mrr * 2 / 1000) + 'k SEK/mo', s => { s.spin.mrr = +SP.mrr * 2; }]),
      D('spingrowth', 'Growth above the factory ceiling', [Math.max(0, +SP.growth - 2) + '%/mo', s => { s.spin.growth = Math.max(0, +SP.growth - 2); }], [(+SP.growth + 2) + '%/mo', s => { s.spin.growth = +SP.growth + 2; }]),
      D('exit', 'Spin-offs sold per year', [r1(+X.rate / 2) + '%', s => { s.exit.rate = +X.rate / 2; }], [r1(+X.rate * 2) + '%', s => { s.exit.rate = +X.rate * 2; }]),
    ].concat(RZ.on ? [D('premium', 'Price of a follow-on round', [Math.round(+RZ.premium * 0.6) + '% of value', s => { s.raise.premium = +RZ.premium * 0.6; }], [Math.round(+RZ.premium * 1.4) + '% of value', s => { s.raise.premium = +RZ.premium * 1.4; }])] : []);
  }
  // One driver: the typical (median) future with the low and with the high value, on the same draws.
  //   minCash: lowest cash on the planned capital (below zero = more capital needed); tvpi, dpi: first investors' multiples at the end;
  //   pOut: share of futures that run out of money.
  // `side` ('lo' or 'hi') runs only that half, so a page can do the work in small steps.
  function sensitivityOf(S, d, n, side) {
    const go = f => { const s = JSON.parse(JSON.stringify(S)); for (const k of ['spin', 'exit', 'raise', 'val']) s[k] = Object.assign({}, s[k]); if (f) f(s); const r = futures(s, n, { light: true });
      return { minCash: r.minCash[1], tvpi: r.inv.tvpi[1], dpi: r.inv.dpi[1], pOne: r.inv.pTvpi[1], pOut: r.pCashOut }; };
    if (!d) return go(null);
    const out = { key: d.key, label: d.label };
    if (side !== 'hi') out.lo = Object.assign({ label: d.lo.label }, go(d.lo.f));
    if (side !== 'lo') out.hi = Object.assign({ label: d.hi.label }, go(d.hi.f));
    return out;
  }
  function sensitivity(S, n) { return { n, base: sensitivityOf(S, null, n), rows: drivers(S).map(d => sensitivityOf(S, d, n)) }; }

  // ---------- real numbers against the plan
  // A company can carry `actuals`: [{ m, n }], the customers it really had in company month m.
  // actualsOf compares the latest one with the curve; fitToActuals re-plans the company from what happened:
  // milestones between the first and the latest actual become the actual numbers, and every later milestone is scaled.
  function actualsOf(c) {
    const a = (c.actuals || []).filter(p => p && +p.m >= 1 && isFinite(+p.n) && p.n !== '' && p.n != null).map(p => ({ m: Math.round(+p.m), n: Math.max(0, +p.n) })).sort((x, y) => x.m - y.m);
    if (!a.length) return null;
    const last = a[a.length - 1], planned = customersOf(c, last.m)[last.m];
    return { points: a, last, planned, ratio: planned > 0 ? last.n / planned : null };
  }
  // The scale for later milestones is damped, (actual + 3) ÷ (planned + 3): the plan counts as three customers' worth of evidence,
  // so one early customer more or fewer does not multiply or wipe out the whole curve. With hundreds of customers it is the plain ratio.
  // Milestones before the first actual stay as planned: nothing is known about those months.
  function fitToActuals(c) {
    const A = actualsOf(c); if (!A) return null;
    const f = (A.last.n + 3) / (A.planned + 3), seen = new Map(), first = A.points[0].m;
    for (const p of A.points) seen.set(p.m, p.n);
    const round = p => ({ m: Math.round(+p.m), n: +p.n });
    const before = (c.curve || []).map(round).filter(p => p.m >= 1 && p.m < first);
    const later = (c.curve || []).map(round).filter(p => p.m > A.last.m).map(p => ({ m: p.m, n: Math.round(p.n * f * 10) / 10 }));
    c.curve = before.concat([...seen.entries()].map(([m, n]) => ({ m, n })), later);
    if (c.tailMode !== 'pct') c.tail = Math.round((+c.tail || 0) * f * 100) / 100;
    return f;
  }

  // Checks showing that the books balance.
  function checks(res) {
    const S = res.S, T = res.summary.totals, share = S.factoryShare / 100, out = [];
    const close = (a, b) => Math.abs(a - b) < 1;
    const fmt = v => Math.round(v).toLocaleString('en-GB') + ' SEK';
    const idEnd = T.capital + T.raised + T.grossProfit + T.exits + T.liquidation - T.costs - T.dist, W = res.summary.woundUpAt;
    out.push({ ok: close(res.summary.endCash, idEnd), text: 'Cash in the last month (' + fmt(res.summary.endCash) + ') = all capital + follow-on rounds + all gross profit + money from sold stakes' + (W ? ' + stakes sold at the wind-up' : '') + ' − all costs − payouts to the cap table (' + fmt(idEnd) + ')' });
    if (W) {
      const after = res.months.slice(W).every(r => !r.costs && !r.net && !r.revenue && !r.dist && !r.exits && !r.capital && !r.stake && r.cash === res.months[W - 1].cash);
      const left = res.companies.filter(t => !t.equity && !(t.spunAt && t.spunAt <= W)).every(t => t.lastMonth <= W && t.phase.slice(W + 1).every(x => !x));
      out.push({ ok: after && left && res.months[W - 1].cash < 1, text: 'The factory ran out of money in month ' + W + ': stakes sold for ' + fmt(T.liquidation) + ', ' + fmt(T.windUp) + ' left for the owners' + (res.months[W - 1].cash < -1 ? ', ' + fmt(-res.months[W - 1].cash) + ' of bills unpaid' : '') + ', and nothing happens on its books afterwards' });
    }
    const toOwners = T.capTable + T.exits * pct01(exitOf(S).payout);
    out.push({ ok: close(toOwners, T.dist - T.windUp + res.summary.owedAtEnd), text: 'Owed to the cap table, profit share and sold stakes (' + fmt(toOwners) + ') = paid out (' + fmt(T.dist - T.windUp) + ') + still owed at the end (' + fmt(res.summary.owedAtEnd) + ')' });
    let contrib = 0, posResults = 0, founder = 0, afterEnd = 0, gaps = 0, exits = 0, ownUp = 0, afterSale = 0;
    for (const t of res.companies) {
      for (let m = 1; m <= res.H; m++) {
        contrib += t.toFactory[m]; founder += t.toFounder[m]; exits += t.exitCash[m];
        if (!t.equity && !t.off[m] && t.phase[m] && t.phase[m] !== 'wind' && t.phase[m] !== 'sold' && t.phase[m] !== 'failed') posResults += Math.max(0, t.gp[m] - t.people[m] - t.other[m]);
        if (t.killedAt && m > t.killedAt + S.rules.windDown && (t.people[m] || t.other[m] || t.windDown[m])) afterEnd++;
        if (m >= Math.max(1, t.start) && m <= t.lastMonth && !t.phase[m]) gaps++;
        if (t.off[m] && t.off[m - 1] && t.own[m] > t.own[m - 1] + 1e-12) ownUp++;
        if ((t.soldAt && m > t.soldAt || t.failedAt && m > t.failedAt) && (t.phase[m] || t.mrr[m])) afterSale++;
      }
    }
    const fromRows = T.grossProfit - T.coPeople - T.coOther - T.windDown - T.founderShare - T.funding;
    out.push({ ok: close(contrib, fromRows), text: 'Company contribution summed company by company (' + fmt(contrib) + ') = the same from the monthly totals (' + fmt(fromRows) + ')' });
    out.push({ ok: close(founder, posResults * (1 - share)), text: 'Founders\' share (' + fmt(founder) + ') = ' + Math.round((1 - share) * 100) + '% of all positive company results (' + fmt(posResults * (1 - share)) + ')' });
    let overFunded = 0;
    S.companies.forEach((c, i) => { const t = res.companies[i]; if (!t || !t.equity) return;
      if (+c.fundCap > 0 && t.funded > +c.fundCap + 1) overFunded++;
      for (let m = 1; m <= res.H; m++) if (t.funding[m] > 0 && +c.fundMonths > 0 && m - t.start + 1 > +c.fundMonths) overFunded++; });
    out.push({ ok: overFunded === 0, text: 'Equity deals: the factory funds no more, and no longer, than agreed (' + fmt(T.funding) + ' in all)' + (overFunded ? ' (' + overFunded + ' errors)' : '') });
    out.push({ ok: afterEnd === 0, text: 'No costs for a company after it has been wound down' + (afterEnd ? ' (' + afterEnd + ' errors)' : '') });
    out.push({ ok: gaps === 0, text: 'Every company has exactly one state each month from start to end' + (gaps ? ' (' + gaps + ' gaps)' : '') });
    out.push({ ok: close(exits, T.exits) && afterSale === 0, text: 'Money from sold stakes, company by company (' + fmt(exits) + ') = the monthly totals (' + fmt(T.exits) + '), and nothing happens to a company after it is sold or shut down' });
    out.push({ ok: ownUp === 0, text: 'The factory\'s stake in a spun-off company never grows: later rounds only dilute it' + (ownUp ? ' (' + ownUp + ' errors)' : '') });
    const kept = res.summary.raises.reduce((a, x) => a * (1 - x.sold), 1), badRaise = res.summary.raises.filter(x => !(x.sold > 0 && x.sold <= 0.9 + 1e-9 && x.amount > 0)).length;
    out.push({ ok: badRaise === 0 && close(res.summary.raised, res.summary.raises.reduce((a, x) => a + x.amount, 0)), text: 'Follow-on rounds: ' + res.summary.raises.length + ', ' + fmt(res.summary.raised) + ' in all; earlier owners keep ' + (Math.round(kept * 1000) / 10) + '% of what they had' });
    const capRows = S.capital.filter(k => Math.round(+k.month) >= 1 && Math.round(+k.month) <= res.H).reduce((s, k) => s + (+k.amount || 0), 0);
    out.push({ ok: close(capRows, T.capital), text: 'All capital within the period is included (' + fmt(T.capital) + ')' });
    return out;
  }

  return { SOURCES, sourceOf, applySource, windUpOf, OPTIMAL, optimalPlan, PLANS, planOf, valuation, investorReturns, founders, founderSummary, FOUNDER_OUTCOMES, spinOf, investorsOf, exitOf, raiseOf, fateOf, drivers, sensitivity, sensitivityOf, actualsOf, fitToActuals,
    PROFILE_KEYS, CURVE_KEYS, YC_W19, YC_SOURCE, YC_CALIBRATION, ycTier, ycCompanies, fromRecords, exportCompanies, importCompanies, defaults, migrate, outcomeMix, futures, drawFuture, multipleOf, curveDefaults, generateCompanies, profileValues, customersOf, earnings, companyPath, scaleCurve, run, needs, stress, checks };
});
