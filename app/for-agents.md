# Factory economics: everything on these pages, as text

Worked out on 2026-12-10 by the simulator's own engine. This text is for AI agents and for anyone who wants the content of the simulator without opening it. It covers the plan the simulator opens with. The live pages are at `index.html` in this folder and need a browser that runs scripts.

## 1. If you are an AI agent, read this first

- **What this is.** "Factory economics" is a simulator for a company called the Factory. The Factory raises money from investors, starts many small software companies, pays their costs while they look for customers, and keeps a share of each. The simulator asks one question: does this plan survive, and does it pay the investors back?
- **Who is asking you.** Most likely a partner in the Factory, or someone they have shown it to. Assume no background in finance. Answer in everyday words, give the number, and say what it means for them.
- **Nothing here has happened.** Every figure is the result of playing the plan forward with made-up luck. There are no real sales or real customers in it. Two companies carry real names (Andrum and ArcadeForge), and their numbers are plans too.
- **You are reading a snapshot.** These figures are for the plan the simulator opens with, on 2026-12-10. If the person has changed a number in their own browser, you cannot see it. Ask them to read you the five numbers at the top of the page, or to press "Save file" and give you the file.
- **Use the words in section 4.** The pages use a small set of words in a fixed way ("future", "typical future", "example future", "pass mark", "stake", "paper"). Keep to them, and explain each the first time you use it.
- **Say how sure a figure is.** Shares such as "18% of futures" come from 500 plays and can move a point or two by chance. Figures marked "200 futures" can move a few points. Do not read meaning into a one-point difference.
- **If the answer is not in this text, say so.** Do not fill gaps with general knowledge about start-up funds and present it as what the simulator says.

## 2. The short answer

**The plan the simulator opens with fails two of its three pass marks.** It raises 100 MSEK, starts 20 new companies a year for 12 years, and is judged like this:

| Pass mark | Result | Limit | Verdict |
| --- | --- | --- | --- |
| The money runs out | in 18% of futures | at most 10% | Fails |
| Lowest cash, before stake sales | 3.7 MSEK short in the typical future | at least 11 MSEK spare | Fails |
| Investors get their money back, counting paper | in 81% of futures | at least 80% | Passes |
| Investors get their money back in cash alone | in 33% of futures | no limit set | Not judged |

- **The money runs out in about one future in 6.** When that happens the Factory is closed and what it owns is sold at 50% of its value.
- **Investors mostly end with paper, not cash.** They put in 100 MSEK. In the typical future they get 46 MSEK back in cash over 12 years (0.46×) and hold a share worth 489 MSEK on paper. Paper is the price the simulator puts on companies nobody has bought.
- **The one pass is narrow.** Money back in 81% of futures against a limit of 80%, and only when paper is counted. In cash alone it is 33%.
- **The result already counts on the Factory holding back.** New companies are paused at some point in 95% of futures, and 36 of the 240 planned never start in the typical future. In 65% of futures the money raised stops covering the costs, and the Factory then sells stakes cheaply or is closed.
- **The Factory's income from its companies never covers its costs within the 12 years in 50% of futures, so the typical future does not get there.**

Sections 6 and 7 show what would change this. Section 9 shows a second built-in plan that meets one more pass mark.

## 3. The Factory and its plan, in plain words

The Factory is a company that builds companies. Its partners pick ideas, put one founder on each, and pay that founder a salary and the running costs until the company either earns its keep or is stopped.

```
Investors put in money
        |
        v
The Factory starts a new company (one founder, a salary, running costs)
        |
        +--> no customer after 7 months ........ stopped
        +--> under 10 000 SEK a month at month 12 ... stopped
        +--> earns, stays inside ................ the Factory gets 60% of its profit
        +--> reaches 830 000 SEK a month ....... leaves as its own company ("spin-off"),
                                                 the Factory keeps 50% of it
                    |
                    +--> sold later ............ the Factory's share becomes cash
                    +--> shut down ............. worth nothing
```

- **Money in.** 100 MSEK in Mar 2027. Nothing more is raised later in this plan. Investors own 33.3% of the Factory, which is valued at 200 MSEK before their money comes in.
- **The team.** 4 partners at 120 000 SEK a month each, plus 40% on top for employer costs. Fixed costs are 250 000 SEK a month. The Factory's own costs are about 922 000 SEK a month once all partners have started, which is 11 MSEK a year.
- **A new company costs** 78 000 SEK a month: one founder at 45 000 SEK, the same 40% on top, and 15 000 SEK in other costs. A company adds a hire for every 300 000 SEK of monthly revenue.
- **The odds.** Of every 100 companies started, 40 succeed. Of those that succeed, 30% break out and grow fast. Of those that fail, 45% never get a customer. That gives, of 100 companies: 12 breakouts, 28 steady, 33 weak and 27 with no customer. These odds are the partners' own judgement, not a count.
- **When cash runs short.** First the Factory stops starting new companies, when cash covers fewer than 9 months of recent losses. If the bank still cannot pay, it sells part of its stakes in spun-off companies at 50% of their value, enough for the gap and 6 more months. If nothing is left to sell, the Factory is closed.
- **Paying the owners.** Once a year the Factory pays out 30 of every 100 kronor of company profit it has received, and 100% of the money from selling a company, but only from cash above 12 months of its own costs. Investors get their share of each payout.

## 4. Words explained

| Word | What it means on these pages |
| --- | --- |
| The Factory | The company that starts the companies. Also called "the studio" in older notes. |
| Plan | The set of numbers being tested: money raised, companies started a year, the team, and the rules for stopping a company. |
| Investor presentation plan | The plan the simulator opens with: 100 MSEK raised, 20 companies a year. The numbers come from the Factory's presentation to investors. Older text calls it the "Deck plan". |
| Custom plan | The second built-in plan: 60 MSEK at the start and 50 MSEK two years later, 10 companies a year. |
| Odds | How the companies turn out: how many succeed, how many of those break out, and how many failures never get a customer. |
| Future | One play of the 12 years with its own luck: which companies win customers, which are stopped, which are sold. The simulator plays 500 of them. |
| Typical future | The one in the middle. Half of the futures are better and half are worse. Used for every "typical" figure. |
| Example future | One single future followed month by month, so that individual companies and months can be shown. It is picked to be close to typical on the cash paid back to investors. Cards that show it carry the tag "Example future". |
| All futures | A tag on cards whose figures count all 500 futures together. |
| 8 in 10 | The range that eight futures in ten fall inside. One in ten is below it and one in ten above. |
| Pass mark | A limit a plan should stay inside to be worth backing. There are three, and a fourth for cash can be switched on. |
| You decide | A number the partners choose, such as how many companies to start. |
| You assume | A belief about the world that nobody controls, such as how many companies succeed. |
| MSEK | Million Swedish kronor. SEK is Swedish kronor. |
| ×, multiple | Times the money put in. 2× means two kronor back for every krona put in. Below 1× means a loss. |
| Stake | The share the Factory owns in a company. |
| Paper, paper value | What a stake would be worth at an assumed price. It is not money until the company is sold. |
| Cash back | Money that has really been paid to investors. |
| Runs out of money | The Factory cannot pay its bills and has nothing left to sell. It is closed and its stakes are sold at half value. |
| Lowest cash, before stake sales | How low cash would go if the Factory sold no stakes and raised no new money. New companies are still paused when cash runs short. "Short" means below zero. It is not a bank balance, and it is not the extra money the plan needs. |
| Stakes sold to cover a shortfall | A forced sale. When the bank cannot pay the month's bills, the Factory sells part of what it owns in spun-off companies, at half its value, to keep going. |
| Runway | How many months the cash in the bank lasts at the current monthly loss. |
| Spin-off | A company that has grown large enough to leave the Factory and run on its own. The Factory keeps a stake in it. |
| Inside | A company still run within the Factory, before a spin-off. |
| Stopped | A company the Factory has closed because it failed one of the two stop rules. |
| Review | The check in a company's month 12. Below 10 000 SEK a month in revenue, it is stopped. |
| Profile | One of four kinds of company the simulator draws: Breakout, Steady, Weak and No customer. Each has its own growth, price and ceiling. Older text says Strong and Average for Breakout and Steady. |
| Seat | A place in the office for one person working in a company. Each person over the seats costs extra. |
| Operator | A member of the Factory's own team who looks after companies. Each partner or operator can look after a set number at a time. |
| Owners | Everyone who owns part of the Factory: the investors and the partners. |
| Points | Percentage points. From 18% to 8% is 10 points. |
| Real | A tag on the two companies that exist outside the simulator, Andrum and ArcadeForge. Their figures are still plans. |
| Outside company | A company the Factory funds for a share but did not start itself. Andrum and ArcadeForge are these. |
| On the Factory's books | Revenue of the companies still inside. Revenue of spun-off companies is not the Factory's. |
| Income from companies | What the customers of the inside companies pay, less the direct cost of serving them. |
| Factory covers its costs | The month from which the Factory's income from its companies covers its costs and keeps doing so. "Never" means half the futures or more do not get there. |

## 5. The five headline numbers

These five sit at the top of every page. The values are for the opening plan.

| Number | Value | What it tells you |
| --- | --- | --- |
| Runs out of money | 18% of futures. Pass mark at most 10% | In 90 of 500 futures the Factory is closed. When it happens it is typically in Feb 2031. |
| Lowest cash, before stake sales | 3.7 MSEK short in the typical future. Pass mark at least 11 MSEK spare | One future in ten is 48.6 MSEK short. The pass mark is 12 months of the Factory's own costs. |
| Investors' multiple, with paper | 0.13× to 18.55× in 8 futures of 10, typical 5.41× | Cash paid out plus the paper value of what is not sold, per krona put in. Money back in 81% of futures, pass mark 80%. |
| Cash back to investors | 0.46× after 12 years, typical | Cash only. All of it back in 33% of futures. No pass mark is set for cash. |
| Factory covers its costs | Never, typical | Never in 50% of futures. |

**Who set the pass marks.** They are the simulator's starting values and are not marked as agreed by anyone. They can be changed at the bottom of the Overview page, under "Pass marks". A fourth pass mark, for money back in cash alone, is there too and starts switched off.

## 6. What the result leans on

The same plan with one thing changed each time, across 500 futures.

| If | Money runs out | Lowest cash, before stake sales | Money back, counting paper | Cash back, typical | All money back in cash |
| --- | --- | --- | --- | --- | --- |
| The plan as it opens | 18% | 3.7 MSEK short | 81% | 0.46× | 33% |
| New companies are never paused, so all 20 start every year | 36% | 47.6 MSEK short | 64% | 0.37× | 36% |
| Stakes cannot be sold when cash is short | 65% | 3.7 MSEK short | 40% | 0.51× | 28% |
| Only 30% of companies succeed, not 40% | 25% | 9.0 MSEK short | 71% | 0.22× | 23% |
| 125 MSEK is raised, not 100 | 8% | 1.0 MSEK spare | 90% | 0.65× | 40% |
| 150 MSEK is raised | 4% | 5.7 MSEK spare | 95% | 0.73× | 43% |
| 12 new companies a year, not 20 | 13% | 2.3 MSEK short | 82% | 0.30× | 26% |

- **The plan carried out in full is far shorter of money than the headline says.** The headline figure of 3.7 MSEK short is worked out with new companies paused whenever cash is short. With no pausing it is 47.6 MSEK short.
- **The 18% leans on always finding a buyer.** If stakes cannot be sold at short notice, the money runs out in 65% of futures.
- **More money helps a lot, fewer companies helps too.** See the next section for how much money is enough.

## 7. What decides the result

Each assumption is set to the low end and the high end of a tested range while everything else stays as set. Each test uses 200 futures, so close rows can swap places. With everything as set these 200 futures give 17% running out and a typical multiple of 5.92×, a little different from the 500-future figures above. Longest swing in "runs out" first.

| Assumption | Kind | Low end | Runs out | Typical multiple | High end | Runs out | Typical multiple |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Monthly growth, Breakout and Steady | You assume | −3 points | 43% | 2.15× | +3 points | 1% | 8.33× |
| Money raised | You decide | 75 MSEK | 43% | 2.43× | 125 MSEK | 8% | 6.65× |
| Cost of running a company | You decide | +25% | 37% | 3.01× | −25% | 6% | 9.13× |
| Breakouts among them | You assume | 20% | 31% | 3.30× | 40% | 7% | 8.00× |
| Prices | You assume | −30% | 33% | 3.10× | +30% | 11% | 9.01× |
| Stopping a company that is not working | You decide | 6 months late | 38% | 3.02× | on time | 17% | 5.92× |
| Partner and staff salaries | You decide | +25% | 28% | 4.38× | −25% | 12% | 6.52× |
| New companies a year | You decide | −40% | 13% | 4.02× | +40% | 26% | 6.71× |
| Spin-off threshold | You decide | 415k SEK/mo | 14% | 4.43× | 1660k SEK/mo | 27% | 6.96× |
| Companies that succeed | You assume | 30% | 25% | 3.83× | 50% | 15% | 8.61× |
| Revenue per extra hire | You assume | 150k SEK/mo | 23% | 4.11× | 600k SEK/mo | 16% | 7.04× |
| Value per krona of yearly revenue | You assume | 4.8×, 2.4×, 1.2× | 20% | 3.38× | 12.8×, 6.4×, 3.2× | 16% | 9.78× |
| Companies one partner or operator looks after | You decide | 6 | 20% | 4.82× | 24 | 17% | 5.92× |
| Seats in the office | You decide | 18 seats | 18% | 5.49× | 70 seats | 17% | 5.96× |
| Growth after leaving the Factory | You assume | 4%/mo | 18% | 4.91× | 8%/mo | 17% | 6.13× |
| Spin-offs that grow to 10 times their size in the Factory | You assume | 3% | 17% | 4.53× | 17% | 17% | 6.92× |
| Spin-offs sold a year | You assume | 2.5% | 17% | 5.10× | 10% | 17% | 5.90× |

### New companies a year, tried at each number

| New companies a year | Runs out | Lowest cash, before stake sales | Typical multiple | Money back, counting paper |
| --- | --- | --- | --- | --- |
| 2 | 48% | 28.1 MSEK short | 0.23× | 23% |
| 4 | 28% | 13.4 MSEK short | 1.05× | 51% |
| 6 | 17% | 6.0 MSEK short | 1.89× | 65% |
| 8 | 14% | 3.6 MSEK short | 2.68× | 74% |
| 10 | 13% | 2.8 MSEK short | 3.60× | 79% |
| 12 | 13% | 2.4 MSEK short | 4.02× | 81% |
| 14 | 13% | 2.7 MSEK short | 4.49× | 84% |
| 16 | 14% | 2.7 MSEK short | 4.86× | 83% |
| 18 | 14% | 3.1 MSEK short | 5.26× | 83% |
| 20 (as set) | 17% | 3.7 MSEK short | 5.92× | 82% |
| 22 | 19% | 4.2 MSEK short | 5.78× | 81% |
| 24 | 22% | 4.0 MSEK short | 6.12× | 78% |

The risk of running out is lowest at 10, 12, 14 companies a year. The plan starts 20.

### Money raised against the odds

How often the money runs out for each pairing of money raised and share of companies that succeed. 200 futures a cell, so a cell can be a few points off.

| Companies that succeed | 75 MSEK | 100 MSEK (as set) | 125 MSEK | 150 MSEK | 200 MSEK |
| --- | --- | --- | --- | --- | --- |
| 30% | 51% | 25% | 12% | 6% | 4% |
| 40% (as set) | 43% | 17% | 8% | 5% | 3% |
| 50% | 37% | 17% | 8% | 5% | 3% |

**How much money is enough.** At the odds as set, the smallest raise that brings running out to 10% or less is about 116 MSEK, which is 16 MSEK more than planned. This is a rough figure from 200 futures. It answers the pass mark on running out only. The pass mark on lowest cash needs more still.

## 8. The example future, year by year

This is the one future the graphs follow. In it investors end at 5.95×, with 0.53× in cash, and the lowest cash before stake sales is 3.1 MSEK short. The typical future ends at 5.41×, with 0.46× in cash and 3.7 MSEK short. Amounts are in MSEK.

| Year | Costs | Income from companies | Companies sold | Forced stake sales | Paid to owners | Cash at the end | Companies inside | Spun off so far |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Year 1, to Feb 2028 | 19.4 | 0.3 | 0.0 | 0.0 | 0.0 | 80.9 | 18 | 0 |
| Year 2, to Feb 2029 | 30.8 | 2.1 | 0.0 | 0.0 | 0.0 | 52.2 | 25 | 0 |
| Year 3, to Feb 2030 | 38.0 | 8.5 | 0.0 | 0.0 | 0.0 | 22.7 | 34 | 0 |
| Year 4, to Feb 2031 | 42.0 | 21.8 | 0.0 | 0.0 | 0.0 | 2.5 | 26 | 0 |
| Year 5, to Feb 2032 | 41.3 | 36.0 | 0.0 | 5.1 | 0.0 | 2.3 | 22 | 2 |
| Year 6, to Feb 2033 | 47.9 | 46.5 | 0.0 | 0.0 | 0.0 | 1.0 | 23 | 3 |
| Year 7, to Feb 2034 | 67.5 | 67.4 | 0.0 | 0.0 | 0.0 | 0.9 | 33 | 3 |
| Year 8, to Feb 2035 | 81.9 | 82.7 | 0.0 | 0.0 | 0.0 | 1.7 | 41 | 3 |
| Year 9, to Feb 2036 | 95.6 | 95.3 | 0.0 | 0.0 | 0.0 | 1.4 | 48 | 3 |
| Year 10, to Feb 2037 | 108.0 | 109.5 | 0.0 | 0.0 | 0.0 | 2.9 | 59 | 5 |
| Year 11, to Feb 2038 | 124.6 | 124.4 | 51.6 | 0.0 | 0.0 | 54.2 | 67 | 5 |
| Year 12, to Feb 2039 | 136.3 | 138.8 | 217.3 | 0.0 | 158.1 | 115.9 | 72 | 6 |

### What happens, in order

- Mar 2027: Raise 1, 100 MSEK
- Jun 2031: Stakes sold to cover a shortfall, 5.1 MSEK
- Aug 2034: Lowest cash in the bank, 474 668 SEK
- May 2037: Company sold, 51.6 MSEK
- Dec 2037: Income covers the costs from here on
- Nov 2038: Company sold, 123.9 MSEK
- Jan 2039: Company sold, 93.5 MSEK
- Feb 2039: Paid to owners, 158.14 MSEK

- **Companies.** 240 planned, 166 started, 74 never started because new companies were paused. Of those started, 85 were stopped, 9 spun off, 3 were sold and 0 shut down after leaving.
- **Money over the 12 years.** In: 100 MSEK raised, 733 MSEK income from companies, 269 MSEK from companies sold, 5 MSEK from forced stake sales. Out: 833 MSEK in costs and 158 MSEK paid to owners. Left in the bank at the end: 116 MSEK.
- **Investors.** Put in 100 MSEK, got 53 MSEK back in cash, and hold 542 MSEK on paper at the end.

## 9. The second built-in plan, and how the two compare

The Custom plan raises 60 MSEK in Mar 2027 and 50 MSEK in Feb 2029 and starts 10 companies a year. Everything else is the same.

| Number | Investor presentation plan | Custom plan |
| --- | --- | --- |
| Runs out of money | 18% of futures | 8% of futures |
| Lowest cash, before stake sales, typical | 3.7 MSEK short | 1.0 MSEK spare |
| Investors' multiple, 8 in 10 | 0.13× to 18.55× | 0.63× to 10.51× |
| Money back, counting paper | 81% | 88% |
| Cash back to investors, typical | 0.46× | 0.37× |
| All money back in cash | 33% | 25% |
| Factory covers its costs, typical | Never | Nov 2038 |
| Pass marks met | 1 of 3 | 2 of 3 |

## 10. Every input of the opening plan

| Input | Value | Kind | Set on page |
| --- | --- | --- | --- |
| Money raised | 100 MSEK in month 1 | You decide | Overview |
| New companies a year | 20 in year one, then 20, for 12 years | You decide | Overview, Companies |
| Stop a company with no customer after | 7 months | You decide | Overview |
| Review a company in its month | 12 | You decide | Overview |
| Revenue needed at the review | 10 000 SEK a month | You decide | Overview |
| Months a stopped company still costs money | 1 | You decide | Companies |
| Companies that succeed | 40% | You assume | Companies |
| Breakouts among those that succeed | 30% | You assume | Companies |
| Failures that never get a customer | 45% | You assume | Companies |
| How much luck changes a company's size | 35% | You assume | Companies |
| How unsure the success rate is | 25% | You assume | Companies |
| Price a customer pays a month | 10 000 SEK at a breakout, 8 000 SEK at a steady company, 6 000 SEK at a weak one | You assume | Companies |
| Monthly growth in customers after the first milestones | 10% at a breakout, 7% at a steady company | You assume | Companies |
| Customers who leave each month | 1% at a breakout, 1.5% steady, 3% weak | You assume | Companies |
| Most customers a company reaches inside the Factory | 200 at a breakout, 60 at a steady company | You assume | Companies |
| Share of revenue left after the direct cost of serving customers | 75% | You assume | Companies |
| Founders in a new company | 1 | You decide | Companies |
| Founder salary | 45 000 SEK a month | You decide | Companies |
| Other costs per company | 15 000 SEK a month | You decide | Companies |
| Revenue per extra hire | 300 000 SEK a month | You assume | Companies |
| Partners | CTO from month 1, CFO from month 1, CEO from month 6, CMO from month 12, 120 000 SEK a month each | You decide | Team & seats |
| Salary overhead | 40% | You assume | Team & seats |
| Salaries rise | 0% a year above prices | You assume | Team & seats |
| Seats for founders and hires | 35 | You decide | Team & seats |
| Cost of each person over the seats | 2 500 SEK a month | You decide | Team & seats |
| Companies one partner or operator looks after | 12 | You decide | Team & seats |
| Operators hired when the team is full | Yes, at 60 000 SEK a month | You decide | Team & seats |
| Fixed costs | Office 80 000, Legal and accounting 40 000, Tools, licences and AI 40 000, Scouting and intake 40 000, Other 50 000. 250 000 SEK a month in all | You decide | Cash & runway |
| The Factory's share of a company's profit | 60%. The founders keep the rest | You decide | Cash & runway |
| When cash runs short | Pause new companies under 9 months of losses, then sell stakes for the gap and 6 more months | You decide | Cash & runway |
| Price of stakes in a forced sale or when the Factory is closed | 50% of their value | You assume | Investors |
| Value of a company | 8× yearly revenue for a breakout, 4× steady, 2× weak, nothing with no customer | You assume | Overview |
| Value of a company with no revenue yet | 0 SEK | You assume | Holdings |
| Investors' share of the Factory | 33.3%, at 200 MSEK before the money | You decide | Investors |
| Paying out | 30 of every 100 kronor of company profit and 100% of sale money, above 12 months of costs | You decide | Investors |
| A company leaves the Factory at | 830 000 SEK a month in revenue | You decide | Investors |
| The Factory's stake at a spin-off | 50%, then smaller by 20% the first time the company raises money and 15% each later time | You assume | Investors |
| Growth after leaving the Factory | 6% a month | You assume | Investors |
| Spin-offs that grow to 10 times their size in the Factory | 10% | You assume | Investors |
| Spin-offs sold, and shut down, each year | 5% and 1.5% | You assume | Investors |
| More money later | None | You decide | Investors |
| The job founders are compared with | 65 000 SEK a month | You assume | Founders |
| Forecast | 12 years from Mar 2027 | You decide | Cash & runway |
| Pass marks | Runs out in at most 10%, 12 months of costs spare, money back in at least 80%, no pass mark for cash | You decide | Overview |

### The four kinds of company

| Kind | Of 100 started | Customers at set months | Then | Price a month | Worth |
| --- | --- | --- | --- | --- | --- |
| Breakout | 12 | 1 by month 4, 3 by month 6, 8 by month 10, 15 by month 14 | grows 10% a month, up to 200 customers | 10 000 SEK | 8× yearly revenue |
| Steady | 28 | 1 by month 5, 2 by month 8, 5 by month 14 | grows 7% a month, up to 60 customers | 8 000 SEK | 4× yearly revenue |
| Weak | 33 | 1 by month 6, 1 by month 12 | 0.2 new customers a month | 6 000 SEK | 2× yearly revenue |
| No customer | 27 | none | stopped | – | nothing |

### Where the odds can come from

The top bar has a menu of odds. The numbers are: % that succeed, % of those that break out, % of failures with no customer. YC is Y Combinator, a US programme for new companies whose results are public.

| Source | Succeed | Break out | No customer |
| --- | --- | --- | --- |
| Y Combinator Winter 2019: the 50 B2B companies | 52% | 35% | 58% |
| Y Combinator 2018–2019: all 645 companies | 52% | 41% | 50% |
| Y Combinator 2014–2017: all 831 companies | 52% | 47% | 59% |
| Y Combinator 2014–2021: the 240 based in Europe | 58% | 37% | 40% |
| The Factory's own estimate (in use) | 40% | 30% | 45% |

## 11. How the simulator works

- **Companies.** Each new company draws one of the four kinds from the odds. Luck then makes it bigger or smaller, and earlier or later. Its customers, price and costs follow from its kind, month by month.
- **The Factory's books.** Every month adds up the team, the fixed costs and the companies' costs, against what the companies bring in. Companies below the bar at the review are stopped. Companies above the spin-off level leave, and the Factory keeps a stake.
- **Many futures.** The same plan is played 500 times with new luck. The odds themselves are drawn around the estimate, because nobody knows them exactly. Headline numbers are the typical future and the range eight in ten fall inside.
- **Values.** A company is worth a set number of times its yearly revenue. A stake is paper until the company is sold. The investors' multiple is cash paid out plus their share of the Factory's cash and stakes, divided by the money they put in.
- **Same luck every time.** Future number 7 has the same luck on every run and on every computer. Two people with the same plan see the same figures.
- **How many futures.** The top bar offers 500 (quick) or 2,500 (steadier). The tests in section 7 use 200 each.

### Left out on purpose

- Selling shares in the Factory to new owners
- Investors putting more money into the spin-offs when those raise
- Costs of selling a company
- A discount for stakes that are hard to sell
- Inflation
- Currency changes
- Tax

Each of these would move the numbers. Most would make the paper value smaller.

## 12. The pages, card by card

The simulator opens on a guide for people, "How to use this simulator". The eleven pages after it hold the results. Parts that stay on every one of those: the left menu, the top bar (which plan, which odds, how many futures, "Words explained", Undo, Save file), the five headline numbers, and a timeline at the bottom that picks one month of the example future. A click on a headline number, or on an "All futures" or "Example future" tag, opens an explanation.

### How to use this simulator

*The page a visitor lands on. It explains the simulator to a person who has never seen it, and shows no results of its own.*

- **What this is.** Two sentences on the Factory and the simulator, and a button that opens the answer for the plan.
- **How to use it, in three steps.** Read the answer on the Overview, see what decides it, then change a number and watch the five numbers.
- **What is on the screen.** A small drawing of the screen with its five parts: the menu, the top bar, the five numbers, the page itself and the timeline.
- **The five numbers at the top.** What each headline number tells you and what counts as good.
- **Small signs you will see.** The tags "All futures", "Example future", "You decide" and "You assume", the information mark, the dot for a changed number, and the "Running" text.
- **Six words to know.** Future, typical, pass mark, stake, paper and odds.
- **Changing things.** Changes stay in the visitor's own browser, Undo takes back the last one, "Save file" lets them send their version, and the Odds menu switches the odds.
- **Where to find what.** A list of questions, each with a link to the page that answers it.
- **Three things to keep in mind.** It is not a forecast, small differences mean nothing, and paper is not cash.
- **Would you rather ask than read?** A button that copies the link to this text for an AI assistant.

### Overview

*Does this plan survive and pay back, and what decides that?*

- **The answer for this plan.** The verdict in words, the pass marks with pass or fail, cash beside paper for investors, and a short "How to read this".
- **How the futures end for investors.** Bars. Across the bottom: how many times their money investors end with. Up the side: the share of futures. Red bars are futures that lose money. A switch shows cash plus paper, or cash only. Cash only looks much worse.
- **Factory cash.** A line and a grey band. The black line is the bank balance in the example future. The grey band is where eight futures in ten sit that month. The band has a tooth each year because owners are paid once a year, in the last month of the plan year. The dashed line is the pass mark.
- **Money in and money out.** By calendar year in the example future. Black line: costs. Blue line: income from companies. Green bars: cash from selling companies. The gap between the lines is paid from the money raised.
- **What investors hold.** An area graph in the example future. Pale area: paper value. Dark area: cash received. Dashed line: the money put in.
- **What decides the result.** Bars showing how far the result moves when one assumption is set low or high. Section 7 has the full table.
- **Change the plan.** The input boxes that move the result most: money raised, new companies, the stop rules, what a company is worth, and the pass marks.
- **Needs attention.** Dated warnings from the example future, such as the month the seats run out, each with a link to the page where it is set.

### Cash & runway

*When is cash lowest, and what is the money spent on?*

- **In (month), month n.** Six figures for the month picked on the timeline: cash, that month's result, runway, income, costs, and the lowest cash before stake sales for the whole forecast.
- **Factory cash.** The same line as on the Overview, with every raise, forced stake sale, company sale and payout numbered and listed below it.
- **Monthly costs and income.** Costs stacked by type each month against income, in the example future.
- **Where the money went.** Everything in and out over the whole plan, down to the cash left at the end.
- **What it takes to cover costs.** A calculator. How many companies must run at once to pay for the Factory if each earns the amount typed in. The box is not part of the plan.
- **Inputs on this page.** Money raised, fixed costs, how profit is shared, what happens when cash runs short, the start date and length of the forecast.
- **Month by month.** A table of every cost and income line for all months.

### Companies

*How many start, how far they get, and what one costs.*

- **This month.** How many companies are inside, without a customer, losing money, making money and stopped, in the month on the timeline.
- **How far companies get.** A funnel in the example future: started, got a customer, passed the review, spun off, sold.
- **What a company costs until it pays for itself.** Four small graphs, one per kind of company, of its monthly result over three years. Below the line the Factory pays.
- **Year by year.** For each starting year: how many started, were stopped, are still inside, left and were sold.
- **All companies.** One row per company in the example future, with a bar for its life. A click opens the company, where its own plan can be typed in. Typing fixes that company in every future.
- **Inputs on this page.** How many companies, what one costs, the odds, prices and growth, and the stop rules.

### Team & seats

*Can the team and the office carry the companies?*

- **In (month), month n.** People, seats free and team load for the month on the timeline.
- **Founders and hires against the seats.** People working in the companies each month against the seats. Above the line the Factory pays extra for each person.
- **People cost.** Salaries and overhead for the month on the timeline.
- **Can the team look after the companies?.** Whether partners and operators can cover the companies inside. "No" means the simulator hires operators, if that is switched on.
- **Inputs on this page.** Partners, staff, overhead, seats and how many companies one person looks after.

### Holdings

*What the Factory owns, and what it is worth on paper.*

- **What the stakes are worth over time.** Stake value by kind of company in the example future, against the money raised and the cash in the bank.
- **Where the value sits.** Each company's share of the total stake value at the end, largest first. It shows how much rests on a few companies.
- **If companies sell for less, or more.** Stake value at the end with the assumed prices halved, as set, and one and a half times as set.
- **All holdings.** Every company the Factory has a stake in, with the stake and its paper value.

### Investors

*What investors put in, get back in cash, and hold on paper.*

- **After n years.** Money in, cash back and what is still on paper, typical and range, across all futures.
- **How the futures end for investors.** The same bars as on the Overview.
- **Chances after n years.** The share of futures that reach each mark, such as money back or twice the money.
- **What investors have, year by year.** Cash back and paper each year in the example future, against the money put in.
- **The multiple, year by year.** Typical future as a dot and the range eight in ten fall in, for each year.
- **What must be true.** How much the companies must be worth at the end for investors to get their money back on paper, in the example future.
- **Paid and owed to investors.** Their share of what has been paid out, and of what the Factory owes its owners but has not paid.
- **Not counted.** What the simulator leaves out, and which way each would move the investors' result.
- **Inputs on this page.** The investors' share, payouts, the spin-off level and stake, growth and sale after a spin-off, more money later, and the forced-sale price.

### Founders

*What a founder ends with, against taking a job.*

- **Founders after n years.** Typical founder outcome across all futures.
- **How it ends for founders.** Every founder in the example future, grouped by how their company ends.
- **Ahead of a job, or behind.** What each founder ends with less what a job would have paid, by outcome.
- **What founders get, on average.** A table per outcome: salary, profit share and stake.
- **The deal.** What a founder gets, and where each part is set.

### Risk & sensitivity

*How bad can it get, and what moves it?*

- **Across all futures.** How often the money runs out and when, the lowest cash in a bad future, how often new companies are paused and stakes sold.
- **Which assumptions matter most.** The full version of "What decides the result", with every tested assumption.
- **If one thing changes.** Named cases run on the example future, such as "30% fewer customers".
- **Money raised against the odds.** The table in section 7, with the smallest raise that meets the pass mark.
- **Break points.** Not built yet.
- **Why futures fail.** Futures that run out against futures that last, and what differs between them.

### Compare

*Two plans side by side.*

- **Plans.** Pick the plan to measure against and the plan to measure. A saved plan file can be opened as a third.
- **The five numbers that decide it.** The headline numbers for each plan, and the change in words.
- **What differs.** Only the inputs that are not the same.
- **How the futures end for investors.** The bar graph for each plan on the same scale.
- **Factory cash.** The bank balance in each plan's example future.

### Tracking, sample data

*What the companies have done against the plan. Nothing has started yet, so every figure on this page is made up to show how it will look.*

- **Checkpoints, by the year companies started.** Each checkpoint with the plan, what happened, and whether that year's companies are on track.
- **Companies against plan.** Customers planned and actual for each company, with a button to update its plan from what happened.
- **The forecast, as planned and as updated.** The five numbers on the original plan and on the plan fitted to what the companies have done.
- **The Factory's own odds.** Odds counted from its own companies, beside the estimate in use.
- **Decisions.** Each stop, spin-off and plan update with its date and reason.

### Assumptions & method

*Every input, where it comes from, and how the sums are done.*

- **Every input.** Each input with its value, whether the partners decide or assume it, where it is set, its source, and the range tested.
- **Profile curves.** The customers a company of each kind wins in its first three years.
- **How it is worked out.** The method in four steps, as in section 11.
- **Checks.** Tests that the books balance in the example future, each with its two figures.
- **Not in the model.** The list in section 11.

## 13. Questions people ask

**Is this a forecast?**

No. It is a way to see how wide the outcomes are if the partners' own assumptions hold. Nothing in it has been measured. If the assumptions are wrong, so are the results.

**Should we back the plan as it opens?**

By its own pass marks, no. It fails two of three. Section 6 shows what would change that: more money, fewer companies a year, or both. The decision is the partners'.

**How much money does the plan need?**

About 116 MSEK instead of 100 MSEK to bring running out down to 10%, as a rough figure from 200 futures. Clearing the pass mark on lowest cash as well needs more. See section 7.

**Why does "Lowest cash" say short when the bank graph never goes below zero?**

They are two different things. The bank graph shows what really sits in the account after stakes have been sold to cover a gap, so it stops at zero. "Lowest cash, before stake sales" shows how far below zero cash would have gone without those sales.

**What does "Stakes sold to cover a shortfall" mean?**

A forced sale. The bank cannot pay that month's bills, so the Factory sells part of what it owns in companies that have left, at 50% of its value. It keeps the Factory alive and gives away part of the future return.

**What is the grey area on the "Factory cash" graph?**

The range of cash across eight futures in ten for each month. Its bottom edge is a bad future and its top edge a good one. It has one tooth a year because owners are paid once a year.

**Why does one card say 17% and the top of the page 18%?**

The top of the page uses 500 futures. The card "What decides the result" uses 200, to keep it quick. A point or two between them is chance.

**Why "Never" for "Factory covers its costs"?**

In 50% of futures the Factory's income from its companies never covers its costs within the 12 years. When that is half or more, the honest typical answer is never.

**What is the difference between cash and paper?**

Cash has been paid to investors. Paper is a price the simulator puts on companies nobody has bought, worked out as a number of times their yearly revenue. Paper turns into cash only when a company is sold.

**How often is a company sold?**

The plan assumes 5% of spun-off companies are sold each year and 1.5% shut down. In the example future 3 of 166 started companies were sold within the 12 years.

**Why do some companies never start?**

When cash covers fewer than 9 months of losses, the Factory stops starting new ones until it does again. In the typical future 36 of 240 never start.

**Who set the pass marks?**

Nobody has marked them as agreed. They are the simulator's starting values, and the partners can change them on the Overview.

**Why does the example future differ from the typical figures?**

The example is one real play, picked to be close to typical on cash back. No single future is typical on everything. Cards tagged "Example future" show it. Cards tagged "All futures" count all of them.

**Can I trust the sums?**

Three reviewers redid the sums by hand from the screen and they came out right. The same inputs give the same figures every time. What cannot be checked from the screen is whether the assumptions are right.

**What would make the result much worse?**

Fewer companies succeeding (see section 6), slower growth of the best companies (the top row in section 7), and having no buyer when stakes must be sold.

**I changed a number and want my agent to see it. How?**

Press "Save file" in the top bar and give the agent the file, or read it the five numbers at the top of the page. This text only knows the plan the simulator opens with.

## 14. About this text

- Written on 2026-12-10 by `data/build_agents.js`, which runs the simulator's engine with the same luck the pages use.
- Figures marked typical or "% of futures" use 500 futures unless they say 200.
- The same text is at `for-agents.md` (plain text), `for-agents.html` (a web page) and inside `index.html` for readers that do not run scripts.
- If the pages and this text disagree, the pages are right and this text is out of date.
