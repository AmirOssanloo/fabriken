/*
 * Types for engine.js: what a plan holds, and what each call gives back.
 * Amounts are SEK and per month unless a name says otherwise. Months count from 1, the factory's first month.
 * Arrays "by month" have one entry per month with index 0 unused, so `mrr[12]` is month 12.
 * Percentages in a plan are whole numbers (33 means 33%); shares in results are fractions (0.33).
 */

export type ProfileKey = 'strong' | 'average' | 'weak' | 'none';
export type Phase = '' | 'build' | 'loss' | 'profit' | 'wind' | 'sold' | 'failed';

/** How a company wins customers and earns money. Shared by profiles and companies. */
export interface Curve {
  /** Customers reached in company month m; straight lines in between. */
  curve: { m: number; n: number }[];
  /** After the last milestone: 'add' = `tail` new customers a month, 'pct' = `tail` % growth a month. */
  tailMode: 'add' | 'pct';
  tail: number;
  /** % of customers lost a month, after the last milestone. */
  churn: number;
  /** Ceiling on customers while inside the factory; 0 = none. */
  maxUsers: number;
  price: number;
  /** % of customers that pay. */
  payShare: number;
  introN: number;
  introPrice: number;
  /** Other revenue per customer. */
  otherRev: number;
  /** Cost per customer, paying or not. */
  userCost: number;
  /** Gross margin on revenue, %. */
  margin: number;
  /** Cost of winning one paying customer, SEK. 0 = off. */
  cac: number;
}

export interface Profile extends Curve { name: string }

export interface Company extends Curve {
  id: number;
  name: string;
  profile: ProfileKey;
  /** Factory month it starts. */
  start: number;
  /** Company month to stop it by hand; 0 = not. */
  killAt: number;
  /** A real company: stays when companies are drawn again. */
  keep: boolean;
  /** Stop rules apply. */
  rules: boolean;
  people: number;
  salary: number;
  other: number;
  /** 'equity': a company of its own that the factory has invested in. */
  deal?: 'equity' | '';
  /** Factory's stake, %, if the company sets its own. */
  own?: number;
  fundMonths?: number;
  fundCap?: number;
  luck?: number;
  shift?: number;
  /** Draws for its life after a spin-off (three) and for failing inside the factory (the fourth). */
  u?: number[];
  potential?: number;
  exitAfter?: number;
  failAfter?: number;
  /** Customers it really had, by company month. */
  actuals?: { m: number; n: number }[];
  notes?: string;
  yc?: string;
  batch?: string;
}

export interface Plan {
  version: number;
  rev: number;
  startYear: number;
  startMonth: number;
  years: number;
  /** Overhead on every salary, %. */
  loadPct: number;
  seatCap: number;
  perOperator: number;
  /** What going over the seats costs. Absent = only reported. */
  seats?: { extra: number; wait: boolean };
  /** Operators hired when the companies outnumber what the team can support. Absent = off. */
  autoStaff?: { on: boolean; salary: number };
  /** How much faster salaries rise than prices, % a year. */
  salaryGrowth?: number;
  partners: { role: string; salary: number; start: number; end?: number }[];
  staff: { role: string; salary: number; start: number; end?: number }[];
  capital: { label: string; month: number; amount: number }[];
  fixed: { label: string; amount: number }[];
  /** Factory's share of a company's profit, %. */
  factoryShare: number;
  rules: { noCustomer: number; reviewMonth: number; reviewMrr: number; windDown: number; review2Month?: number; review2Mrr?: number; failYearly?: number };
  profiles: Record<ProfileKey, Profile>;
  newCompany: { people: number; salary: number; other: number; hireMrr: number };
  intake: { y1: number; later: number; years: number; success: number; breakout: number; noTraction: number; spread: number; shared: number; seed: number; source?: string };
  calcMrr?: number;
  /** `preMoney` above 0: investors' share is planned capital ÷ (preMoney + planned capital). Otherwise `own` %. */
  investors: { own: number; preMoney?: number; distPct: number; reserve: number };
  spin: { mrr: number; own: number; dilution: number; growth: number; tail10: number; maxPotential: number; later: number };
  exit: { rate: number; fail: number; payout: number };
  raise: { on: boolean; trigger: number; months: number; premium: number };
  windUp: { recover: number };
  /** Short of money: pause intake, then sell stakes, then wind up. Absent = straight to the wind-up. */
  response?: { pauseBelow: number; sell?: boolean; sellFor?: number };
  /** Beliefs drawn per future. Absent = every belief stays at the value set. `fixed` holds beliefs still by key. */
  beliefs?: { draw: boolean; width?: number; fixed?: Partial<Record<BeliefKey, boolean>> };
  founder: { altSalary: number };
  val: { multiple: number; multiples?: Partial<Record<ProfileKey, number>>; own: number; preRevenue: number; mature?: number; fullGrowth?: number };
  companies: Company[];
  /** Set by drawFuture: which future this is and what was drawn. */
  drawn?: { k: number; shared: number; beliefs: Partial<Record<BeliefKey, number>> };
}

/** One company month by month. Every array is by month. */
export interface CompanyPath {
  id: number; name: string; profile: ProfileKey; start: number; equity: boolean;
  phase: Phase[];
  mrr: number[]; gp: number[]; users: number[]; payers: number[]; people: number[]; other: number[]; acq: number[]; windDown: number[];
  toFounder: number[]; toFactory: number[]; toCapTable: number[]; heads: number[];
  funding: number[]; outside: number[]; retained: number[];
  /** 1 in the months it is spun off and still held. */
  off: number[];
  /** Factory's share of the company after a spin-off. */
  own: number[];
  dil: number[];
  exitCash: number[];
  killedAt: number; reason: string; firstRevenue: number; firstProfit: number; lastMonth: number; funded: number; fundingEnds: number;
  spunAt: number; spunMrr: number; soldAt: number; failedAt: number; potential: number; salary: number;
  /** Month the factory was wound up, if it was. */
  gone: number;
  closedAt: number;
  /** Never started: the factory was wound up first, or see `skipped`. */
  unborn: boolean;
  /** The month it was to start but did not (intake paused or no free seat); 0 otherwise. */
  skipped: number;
  skipWhy: string;
}

/** One month on the factory's books. */
export interface Month {
  m: number;
  cash: number; cashOwn: number; raisedSoFar: number;
  capital: number; net: number; costs: number; grossProfit: number; revenue: number; revenueOwn: number; coContribution: number;
  partners: number; staff: number; fixed: number; seatCost: number; coPeople: number; coOther: number; coAcq: number; windDown: number; founderShare: number; funding: number; outside: number;
  capTable: number; dist: number; owed: number; exits: number;
  raised: number; pre: number; sold: number;
  /** Value of the factory's stakes this month. */
  stake: number;
  /** Money from stakes sold to cover a shortfall, and the part of every spun-off stake that went. */
  stakeSale: number; stakeSold: number;
  liquidation: number; windUp: number; nClosed: number;
  nPartners: number; nStaff: number; nAuto: number; nFounders: number; capacity: number;
  nActive: number; nBuild: number; nLoss: number; nProfit: number; nWind: number; nSpun: number;
  killedSoFar: number; startedSoFar: number;
  /** 1 if intake was paused this month; `skipped` companies were to start and did not. */
  paused: number; skipped: number;
}

export interface Summary {
  /** Month the factory was wound up; 0 = it was not. */
  woundUpAt: number;
  /** First month the planned capital did not cover the costs; 0 = never. */
  cashOut: number;
  firstRevenue: number; companiesCarry: number; breakEven: number;
  /** Lowest cash on the planned capital with any shortfall carried at no cost, and how much more capital that says the plan needs. */
  minCash: number; minCashMonth: number; capitalNeed: number;
  endCash: number; endCashOwn: number;
  raises: { m: number; amount: number; pre: number; sold: number }[]; raised: number; keptAfterRaises: number;
  stakeSales: { m: number; amount: number; share: number }[]; keptAfterSales: number;
  totals: Record<'capital' | 'revenue' | 'revenueOwn' | 'grossProfit' | 'costs' | 'partners' | 'staff' | 'fixed' | 'seatCost' | 'coPeople' | 'coOther' | 'coAcq' | 'windDown' | 'founderShare' | 'funding' | 'outside' | 'capTable' | 'dist' | 'exits' | 'raised' | 'liquidation' | 'windUp' | 'stakeSale', number>;
  owedAtEnd: number;
  spun: number; sold: number; failed: number; started: number; killed: number; closed: number;
  /** Months intake was paused, the first of them, companies never started because of it, and companies in the plan. */
  paused: number; firstPause: number; skipped: number; planned: number;
  autoStaffPeak: number;
}

export interface RunResult { S: Plan; H: number; months: Month[]; companies: CompanyPath[]; summary: Summary }

export interface InvestorMonth { m: number; in: number; toInv: number; paidIn: number; cashBack: number; paper: number; own: number; dpi: number; tvpi: number }
export interface InvestorReturns {
  own: number; months: InvestorMonth[]; end: InvestorMonth;
  /** Yearly; null if it cannot be worked out. */
  irr: number | null;
  firstPayout: number; tvpiOne: number; dpiOne: number; owed: number; raises: Summary['raises']; woundUpAt: number;
}

export type FounderOutcome = 'none' | 'review' | 'closed' | 'running' | 'spun' | 'sold' | 'failed';
export interface FounderRow { name: string; profile: ProfileKey; outcome: FounderOutcome; months: number; salary: number; profit: number; cash: number; paper: number; job: number; gain: number; gainCash: number }
export interface FounderLine { key: FounderOutcome | 'all'; n: number; share: number; months: number; salary: number; profit: number; cash: number; paper: number; job: number; gain: number; gainCash: number; range: Range; ahead: number }
export interface FounderSummary { n: number; by: FounderLine[]; all: FounderLine }

/** [1 future in 10 is below, the middle future, 1 in 10 is above]. */
export type Range = [number, number, number];

export type BeliefKey = 'success' | 'breakout' | 'tail' | 'multiple' | 'price' | 'growth' | 'hire' | 'spingrowth' | 'exit';

/** One future. */
export interface FutureRow {
  k: number; seed: number;
  /** Factor drawn on the success rate, and the position drawn for each belief (0 = as set, −1 and +1 = the ends of its range). */
  shared: number; beliefs: Partial<Record<BeliefKey, number>>;
  minCashMonth: number; cashOut: number; woundUp: number; gap: number; minCash: number; breakEven: number; endCash: number;
  success: number; raised: number; own: number;
  tvpi: number; dpi: number; irr: number; back: number; paper: number;
  spun: number; sold: number;
  yearEnd: { dpi: number; tvpi: number }[];
  peak: number; over: boolean;
  paused: number; firstPause: number; skipped: number; started: number; staffPeak: number;
  sales: number; saleCash: number; stakeSold: number;
  /** Left out with `light`. */
  cash?: number[];
  founders?: FounderRow[];
}

export interface ExampleFuture { k: number; seed: number; tvpi: number; dpi: number; woundUp: number }
export interface HistBar { lo: number; hi: number; p: number }

export interface FuturesSummary {
  n: number;
  example: { k: number; seed: number; tvpi: number } | null;
  /** A bad future (1 in 10 is worse), the middle one, a good one, and the typical one among those wound up. drawFuture(S, k) gives each back. */
  examples: { bad: ExampleFuture | null; middle: ExampleFuture | null; good: ExampleFuture | null; out: ExampleFuture | null };
  /** [wound up, lasting] for each. */
  whyFail: { n: [number, number]; success: [number | null, number | null]; spun: [number | null, number | null]; minCashMonth: [number | null, number | null]; beliefs: Record<string, [number | null, number | null]> };
  cashByMonth: Range[] | null;
  /** Shares of futures: the planned capital does not cover the costs; intake paused; stakes sold; wound up; any of them. */
  pCashOut: number; pPaused: number; pSold: number; pWoundUp: number; pAction: number;
  woundUpAt: Range; cashOutAt: Range; firstPauseAt: Range;
  paused: Range; skipped: Range; started: Range; staffPeak: Range; stakeSold: Range;
  peak: Range; pOver: number; gap: Range; minCash: Range; pNeverProfit: number;
  breakEven: Range; success: Range; endCash: Range; raised: Range; own: Range; spun: Range; sold: Range;
  inv: {
    tvpi: Range; dpi: Range; irr: Range; back: Range; paper: Range;
    pTvpi: Record<1 | 2 | 3 | 5, number>;
    pDpi: { any: number; half: number; 1: number };
    /** Futures by total multiple, and by cash back alone. */
    hist: HistBar[]; histDpi: HistBar[];
    byYear: { y: number; dpi: Range; tvpi: Range }[];
  };
  founders: FounderSummary | null;
  /** One line per future, without `cash` and `founders`. */
  rows: FutureRow[];
}

export interface Driver {
  key: string; label: string;
  /** 'belief': the market decides. 'lever': the partners decide. */
  kind: 'belief' | 'lever';
  /** Drawn per future in the many futures. */
  drawn: boolean;
  lo: { label: string; f: (s: Plan) => void };
  hi: { label: string; f: (s: Plan) => void };
}
/** pShort: the planned capital does not cover the costs. pWoundUp: wound up. The same names mean the same in SweepPoint. pOut is pShort under its old name. */
export interface SensitivityPoint { label?: string; minCash: number; tvpi: number; dpi: number; pOne: number; pOut: number; pShort: number; pWoundUp: number; pPaused: number; pSold: number }
export interface SensitivityRow { key: string; label: string; kind: 'belief' | 'lever'; lo?: SensitivityPoint; hi?: SensitivityPoint }

/** A lever, or a belief by its key: a belief is swept by position (0 = as set, −1 and +1 the ends of its range). */
export type SweepKey = 'intake' | 'capital' | 'review' | 'pause' | BeliefKey;
export interface SweepPoint {
  value: number;
  /** Shares of futures: wound up; planned capital does not cover the costs; stakes sold; intake paused; any of them. */
  pWoundUp: number; pShort: number; pSold: number; pPaused: number; pAction: number;
  minCash: number; tvpi: Range; dpi: Range; pOne: number; pDpiOne: number;
  /** Investors' share at this value. */
  own: number;
  started: number;
}

export interface Source { key: string; name: string; n: number; success: number; breakout: number; noTraction: number; sample?: boolean; note: string }
export interface Check { ok: boolean; text: string }

export interface Engine {
  // plans
  defaults(): Plan;
  optimalPlan(): Plan;
  planOf(key: 'deck' | 'custom'): Plan;
  PLANS: { key: 'deck' | 'custom'; label: string; baseline?: boolean }[];
  OPTIMAL: { preMoney: number; tranches: [string, number, number][]; y1: number; later: number; years: number; review: number; leanFrom: number; seed: number };
  migrate(old: unknown): Plan | null;

  // settings as the engine reads them, with what is missing filled in
  capitalOf(S: Plan): number;
  /** Investors' share as a fraction. */
  ownOf(S: Plan): number;
  investorsOf(S: Plan): Required<Plan['investors']>;
  responseOf(S: Plan): Required<NonNullable<Plan['response']>>;
  beliefsOf(S: Plan): NonNullable<Plan['beliefs']>;
  seatsOf(S: Plan): NonNullable<Plan['seats']>;
  autoStaffOf(S: Plan): NonNullable<Plan['autoStaff']>;
  spinOf(S: Plan): Plan['spin'];
  exitOf(S: Plan): Plan['exit'];
  raiseOf(S: Plan): Plan['raise'];
  windUpOf(S: Plan): Plan['windUp'];
  multipleOf(S: Plan, profile: ProfileKey): number;

  // odds and companies
  SOURCES: Source[];
  sourceOf(S: Plan): Source | null;
  applySource(S: Plan, key: string): Source | null;
  outcomeMix(intake: Plan['intake']): Record<ProfileKey, number>;
  generateCompanies(S: Plan, opt?: { shared?: number }): Company[];
  PROFILE_KEYS: ProfileKey[];
  CURVE_KEYS: (keyof Curve)[];
  curveDefaults(o?: Partial<Curve>): Curve;
  profileValues(p: Partial<Curve>): Curve;
  scaleCurve(c: Partial<Curve>, f: number): void;
  customersOf(c: Partial<Curve>, months: number): number[];
  earnings(c: Partial<Curve>, users: number): { payers: number; revenue: number; direct: number; gp: number };
  fateOf(c: Company, S: Plan): { potential: number; exitAfter: number; failAfter: number };
  exportCompanies(S: Plan, title?: string): unknown;
  importCompanies(S: Plan, data: unknown): { companies: Company[]; added: number; replaced: number; skipped: number; unplaced: number; title: string; intake: Plan['intake'] | null };
  fromRecords(S: Plan, recs: unknown[], o?: unknown): Company[];
  ycCompanies(S: Plan): Company[];
  ycTier(status: string, team: number, age?: number): ProfileKey;
  YC_W19: [string, string, number, string][];
  YC_SOURCE: string;
  YC_CALIBRATION: unknown;

  // one future
  companyPath(c: Company, S: Plan): CompanyPath;
  /** `through`: carry any shortfall at no cost instead of selling stakes or winding up. */
  run(S: Plan, opt?: { through?: boolean }): RunResult;
  valuation(R: RunResult, S: Plan): {
    months: { m: number; total: number; stake: number; n: number; prof: Record<string, number>; paidIn: number }[];
    at(m: number): { i: number; name: string; profile: ProfileKey; arr: number; value: number; own: number; ownSet: boolean; spun: boolean; sold: boolean; failed: boolean; proceeds: number; potential: number; stake: number; paid: number; stopped: boolean; started: boolean; share: number }[];
    own: number; spunOwn: number; multiple: number; multiples: Partial<Record<ProfileKey, number>>;
  };
  investorReturns(R: RunResult, S: Plan, V?: ReturnType<Engine['valuation']>): InvestorReturns;
  founders(R: RunResult, S: Plan): FounderRow[];
  founderSummary(rows: FounderRow[]): FounderSummary;
  FOUNDER_OUTCOMES: FounderOutcome[];
  needs(S: Plan): { team: number; fixed: number; base: number; perCo: number; coBreakEvenMrr: number; profitNeeded: number; revenueNeeded: number; margin: number; share: number; forMrr(mrr: number): { each: number; count: number } };
  stress(S: Plan): { label: string; summary: Summary; tvpi: number; dpi: number; own: number }[];
  checks(R: RunResult): Check[];

  // many futures
  /** Future number k: the plan with its companies and beliefs drawn. run() it to see that future. */
  drawFuture(S: Plan, k: number): Plan;
  futureRow(S: Plan, k: number, opt?: { light?: boolean }): FutureRow;
  /** Futures from..to, one row each. Any slice, on any thread: future k is the same wherever it is run. */
  futureRows(S: Plan, from: number, to: number, opt?: { light?: boolean }): FutureRow[];
  summarise(S: Plan, rows: FutureRow[]): FuturesSummary;
  /** futureRows(S, 1, n) and summarise in one call. */
  futures(S: Plan, n: number, opt?: { light?: boolean }): FuturesSummary;

  // what the result depends on
  BELIEFS: Record<BeliefKey, { kind: 'add' | 'mul'; lo: number; hi: number }>;
  /** The value of a belief at position q from `base`: 0 = base, −1 the low end of its range, +1 the high end. */
  beliefAt(key: BeliefKey, base: number, q: number): number;
  drivers(S: Plan): Driver[];
  sensitivityOf(S: Plan, d: Driver | null, n: number, side?: 'lo' | 'hi'): SensitivityRow | SensitivityPoint;
  sensitivityByKey(S: Plan, key: string | null, n: number, side?: 'lo' | 'hi'): SensitivityRow | SensitivityPoint | null;
  sensitivity(S: Plan, n: number): { n: number; base: SensitivityPoint; rows: SensitivityRow[] };
  SWEEPS: Record<SweepKey, { label: string; step: number; belief?: boolean; set(s: Plan, value: number, S: Plan): void }>;
  sweepOne(S: Plan, key: SweepKey, value: number, n: number): SweepPoint;
  sweep(S: Plan, key: SweepKey, values: number[], n: number): SweepPoint[];
  /** The first value of a lever or belief, between lo and hi, at which `measure` is on the far side of `target`; `value` is null if it never crosses. */
  breakPoint(S: Plan, key: SweepKey, lo: number, hi: number, measure: 'pWoundUp' | 'pShort' | 'pSold' | 'pPaused' | 'pAction' | 'minCash' | 'pOne' | 'pDpiOne', target: number, n: number): { value: number | null; lo?: number; hi?: number; points: SweepPoint[] };

  // real numbers against the plan
  actualsOf(c: Partial<Company>): { points: { m: number; n: number }[]; last: { m: number; n: number }; planned: number; ratio: number | null } | null;
  fitToActuals(c: Partial<Company>): number | null;
}

declare const FactoryModel: Engine;
export default FactoryModel;
export as namespace FactoryModel;
