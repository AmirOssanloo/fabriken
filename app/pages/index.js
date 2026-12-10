// Every page, in sidebar order.
import start from './start.js';
import overview from './overview.js';
import cash from './cash.js';
import companies from './companies.js';
import team from './team.js';
import holdings from './holdings.js';
import investors from './investors.js';
import founders from './founders.js';
import risk from './risk.js';
import compare from './compare.js';
import tracking from './tracking.js';
import assumptions from './assumptions.js';

export const PAGES = { start, overview, cash, companies, team, holdings, investors, founders, risk, compare, tracking, assumptions };
export const NAV = [
  { label: 'For humans', items: ['start'] },
  { label: 'Plan', items: ['overview', 'cash', 'companies', 'team'] },
  { label: 'Returns', items: ['holdings', 'investors', 'founders'] },
  { label: 'Test', items: ['risk', 'compare'] },
  { label: 'Track', items: ['tracking'] },
  { label: 'Learn', items: ['assumptions'] },
];
