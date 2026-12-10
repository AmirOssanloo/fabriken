// Start here: what the simulator is and how to use it, for a person who has never seen it.
// It is the page a visitor lands on. It shows no results of its own, so the five numbers and the timeline are hidden here.
import { state, passMarks } from '../store.js';
import { card, cardHead, icon, tag, scopeTag, injectCss, toast } from '../ui.js';

injectCss('start', `
.st { display: flex; flex-direction: column; gap: 20px; max-width: 1144px; }
.st p, .st li, .st td { font-size: 14px; line-height: 22px; }
.st a.btn { text-decoration: none; }
.st-lead { display: flex; flex-direction: column; gap: 12px; }
.st-lead .big { font-size: 18px; line-height: 28px; letter-spacing: -0.1px; max-width: 860px; }
.st-lead .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 4px; }
.st-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.st-step { background: var(--muted); border-radius: var(--radius-lg); padding: 16px; display: flex; flex-direction: column; gap: 6px; }
.st-step .h { display: flex; gap: 8px; align-items: center; font-size: 15px; line-height: 22px; font-weight: 600; }
.st-step p { color: var(--muted-foreground); }
.st-step .st-n { background: var(--info); }
.st-n { flex: none; width: 22px; height: 22px; border-radius: 50%; background: var(--brand-foreground); color: #fff; font-size: 12px; line-height: 22px; font-weight: 600; text-align: center; }
.st-two { display: grid; grid-template-columns: 460px 1fr; gap: 28px; align-items: start; }
.st-screen { display: grid; grid-template-columns: 92px 1fr; height: 286px; border: 1px solid var(--border); border-radius: var(--radius-lg); overflow: hidden; background: var(--background); }
.st-screen > .side { border-right: 1px solid var(--border); padding: 10px 8px; display: flex; flex-direction: column; gap: 6px; }
.st-screen .bar { height: 6px; border-radius: 3px; background: #e4e4e7; }
.st-screen > .rest { display: grid; grid-template-rows: 34px 50px 1fr 38px; min-width: 0; }
.st-screen .zone { display: flex; align-items: center; gap: 8px; padding: 0 10px; border-bottom: 1px solid var(--border); background: var(--card); font-size: 12px; line-height: 16px; color: var(--muted-foreground); }
.st-screen .zone.body { background: transparent; align-items: flex-start; padding-top: 10px; }
.st-screen .zone.foot { border-bottom: 0; border-top: 1px solid var(--border); }
.st-screen .tiles { display: flex; gap: 6px; flex: 1; }
.st-screen .tiles span { flex: 1; height: 30px; border-radius: 6px; background: var(--muted); }
.st-screen .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; flex: 1; }
.st-screen .cards span { height: 52px; border-radius: 8px; background: var(--card); border: 1px solid var(--border); }
.st-list { list-style: none; display: flex; flex-direction: column; gap: 12px; padding: 0; margin: 0; }
.st-list li { display: flex; gap: 10px; align-items: flex-start; }
.st-list li b { font-weight: 600; }
.st-list.four { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 32px; }
.st-list li .sign { flex: none; width: 150px; display: flex; align-items: center; min-height: 22px; }
.st-t { width: 100%; border-collapse: collapse; }
.st-t th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--subtle-foreground); padding: 0 16px 6px 0; border-bottom: 1px solid var(--border); }
.st-t td { padding: 10px 16px 10px 0; border-bottom: 1px solid var(--border); vertical-align: top; }
.st-t tr:last-child td { border-bottom: 0; }
.st-t td:first-child { font-weight: 500; white-space: nowrap; }
.st-t td a { color: var(--brand-foreground); text-decoration: none; font-weight: 500; }
.st-t td a:hover { text-decoration: underline; }
.st-half { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: stretch; }
.st-mind { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.st-mind div { display: flex; flex-direction: column; gap: 4px; }
.st-mind b { font-size: 14px; line-height: 22px; font-weight: 600; }
.st-mind p { color: var(--muted-foreground); }
.st-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--brand); }
`);

const n = () => (state.n === 2500 ? '2 500' : '500');
const num = i => `<span class="st-n">${i}</span>`;
const plain = (title, desc) => cardHead(title, desc, { menu: false });

function lead(S) {
  return card(`<div class="st-lead">
    <p class="big">This simulator tests the Factory’s plan before any money is spent. The Factory raises money from investors, starts many small companies, and keeps a share of each one.</p>
    <p class="big">The simulator plays the plan forward ${n()} times over ${S.years} years, each time with different luck. It then shows how often the money lasts, and how often investors get their money back.</p>
    <div class="row"><a class="btn primary" href="#/overview">See the answer for this plan${icon('chevron-right', 's14')}</a><button class="btn outline" data-action="glossary">${icon('info', 's14')}Words explained</button></div>
  </div>`);
}

function steps() {
  const s = [
    ['Read the answer', 'Open <a href="#/overview">Overview</a>. The first card says in plain words whether the plan passes, and what it fails on.'],
    ['See what decides it', 'Further down the same page, the card “What decides the result” shows which numbers matter most. A long bar means that number moves the result a lot.'],
    ['Change a number and watch', 'Type a new value in any box, for example the money raised. After a few seconds the five numbers at the top show the new result, and what it was before.'],
  ];
  return card(plain('How to use it, in three steps', 'This is all you need for a first visit. It takes about ten minutes.') +
    `<div class="st-steps">${s.map(([h, p], i) => `<div class="st-step"><span class="h">${num(i + 1)}${h}</span><p>${p}</p></div>`).join('')}</div>`);
}

function screen() {
  const bars = w => w.map(x => `<span class="bar" style="width:${x}%"></span>`).join('');
  const pic = `<div class="st-screen" aria-hidden="true">
    <div class="side">${num(1)}${bars([80, 60, 70, 50, 75, 55, 65, 45])}</div>
    <div class="rest">
      <div class="zone">${num(2)}<span>Plan, odds, Undo, Save file</span></div>
      <div class="zone">${num(3)}<div class="tiles"><span></span><span></span><span></span><span></span><span></span></div></div>
      <div class="zone body">${num(4)}<div class="cards"><span></span><span></span><span></span><span></span></div></div>
      <div class="zone foot">${num(5)}<span>Timeline</span></div>
    </div></div>`;
  const parts = [
    ['The menu', 'on the left. Each page answers one question, such as “what do investors get?”. The list further down this page says which is which.'],
    ['The top bar', 'shows which plan and which odds are in use. Here you also find “Words explained”, Undo and “Save file”.'],
    ['The five numbers', 'are the result for the plan as it stands right now. They stay in place on every page. Click one to read what it means.'],
    ['The page itself', 'has cards with graphs and tables first, and the boxes where you change the plan below them.'],
    ['The timeline', 'at the bottom picks one month. Figures marked “this month” follow it. Drag it to move through the years.'],
  ];
  return card(plain('What is on the screen', 'Every page other than this one is built the same way.') +
    `<div class="st-two">${pic}<ol class="st-list">${parts.map(([h, p], i) => `<li>${num(i + 1)}<span><b>${h}</b> ${p}</span></li>`).join('')}</ol></div>`);
}

function five(S) {
  const rows = [
    ['Runs out of money', 'In how many futures the Factory cannot pay its bills and has to close.', `Lower is better. The pass mark is ${passMarks(S).raw.out}% or less.`],
    ['Lowest cash, before stake sales', 'How close to empty the bank account gets at its worst moment.', '“Spare” is good. “Short” means the money would not have lasted without selling something.'],
    ['Investors’ multiple, with paper', 'What investors end with for every krona they put in, counting companies that have not been sold yet.', 'Above 1× they have their money back. 2× is double.'],
    ['Cash back to investors', 'The same measure, counting only money really paid out to them.', 'Higher is better. It is usually far lower than the number with paper.'],
    ['Factory covers its costs', 'The month from which the companies bring in enough to pay for the Factory.', `Earlier is better. “Never” means not within the ${S.years} years.`],
  ];
  return card(plain('The five numbers at the top', 'If you read nothing else, read these. Under each one you see what it was in the starting plan.') +
    `<table class="st-t"><thead><tr><th style="width:250px">Number</th><th>What it tells you</th><th style="width:400px">What is good</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table>`);
}

function signs() {
  const rows = [
    [scopeTag(true), 'This card counts all the futures together. Use it for “how often”.'],
    [scopeTag(false), 'This card follows one single future, month by month. It is an example, not a promise.'],
    [tag('lever'), 'A number the partners choose, such as how many companies to start.'],
    [tag('belief'), 'A belief about the world that nobody controls, such as how many companies succeed.'],
    [`<span class="icon-btn sm" style="margin-left:-6px">${icon('info')}</span>`, 'Hold the pointer over it to read an explanation of the card.'],
    ['<span class="st-dot"></span>', 'This number has been changed from the starting plan.'],
    [`<span class="running"><span class="spinner" aria-hidden="true"></span>Running ${n()} futures</span>`, 'The simulator is still working. Wait until this text is gone before you read the figures.'],
  ];
  return card(plain('Small signs you will see', 'They look like this on the pages.') +
    `<ul class="st-list">${rows.map(([s, p]) => `<li><span class="sign">${s}</span><span>${p}</span></li>`).join('')}</ul>`);
}

function words(S) {
  const rows = [
    ['Future', `One play of the plan from start to end, with its own luck. The simulator plays ${n()} of them.`],
    ['Typical', 'The future in the middle. Half are better and half are worse.'],
    ['Pass mark', 'A limit the plan should stay inside to be worth backing.'],
    ['Stake', 'The share the Factory owns in a company.'],
    ['Paper', 'What a stake would be worth at an assumed price. It is not money until the company is sold.'],
    ['Odds', `How the companies are assumed to turn out, for example that ${S.intake.success} of every 100 succeed.`],
  ];
  return card(plain('Six words to know', 'The rest are under “Words explained” in the top bar.') +
    `<table class="st-t"><tbody>${rows.map(r => `<tr><td style="width:96px">${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table>`);
}

function safe() {
  const rows = [
    ['Your changes stay with you.', 'They are kept in your own browser on this computer. Nobody else sees them, and nothing is sent anywhere.'],
    ['You cannot break anything.', 'Undo in the top bar takes back the last change. To return to the starting plan, open the Plan menu in the top bar and pick it under “Start again from”.'],
    ['To show someone your version,', 'press “Save file” and send them the file. They can open it on the Compare page and see it beside the starting plan.'],
    ['To try other odds,', 'open the Odds menu in the top bar. Four of the choices are counted from real companies in an American programme for new companies. The plan starts on the partners’ own estimate, which is more careful.'],
  ];
  return card(plain('Changing things', 'Try freely. That is what it is for.') +
    `<ul class="st-list four">${rows.map(([h, p]) => `<li><span><b>${h}</b> ${p}</span></li>`).join('')}</ul>`);
}

function where() {
  const rows = [
    ['Does the plan hold, and what decides that?', 'overview', 'Overview'],
    ['When is the money lowest, and what is it spent on?', 'cash', 'Cash & runway'],
    ['How many companies start, and how far do they get?', 'companies', 'Companies'],
    ['Can the team and the office carry that many companies?', 'team', 'Team & seats'],
    ['What does the Factory own, and what is it worth?', 'holdings', 'Holdings'],
    ['What do investors put in and get back?', 'investors', 'Investors'],
    ['What does a founder end with, against taking a job?', 'founders', 'Founders'],
    ['How bad can it get, and how much money would be enough?', 'risk', 'Risk & sensitivity'],
    ['How does one plan do against another?', 'compare', 'Compare'],
    ['Where does every number come from, and how are the sums done?', 'assumptions', 'Assumptions & method'],
  ];
  return card(plain('Where to find what', 'Start from your question.') +
    `<table class="st-t"><tbody>${rows.map(r => `<tr><td style="font-weight:400;white-space:normal;width:520px">${r[0]}</td><td><a href="#/${r[1]}">${r[2]}</a></td></tr>`).join('')}
      <tr><td style="font-weight:400;white-space:normal">How will we follow up once companies have started?</td><td><a href="#/tracking">Tracking</a>, which shows made-up sample figures until then</td></tr></tbody></table>`);
}

function mind() {
  const rows = [
    ['It is not a forecast.', 'It shows how wide the outcomes are if the assumptions hold. If the assumptions are wrong, so are the results.'],
    ['Small differences mean nothing.', 'A share such as 18% can move a point or two by chance. Read 18% and 17% as the same.'],
    ['Paper is not cash.', 'Most of what investors end with is the assumed value of companies nobody has bought. Always look at the cash figure too.'],
  ];
  return card(plain('Three things to keep in mind') + `<div class="st-mind">${rows.map(([h, p]) => `<div><b>${h}</b><p>${p}</p></div>`).join('')}</div>`);
}

function ask() {
  return card(plain('Would you rather ask than read?', 'Everything on these pages is also written out as plain text that an AI assistant can read.') +
    `<div class="st-lead"><p>Copy the link below, paste it into your assistant, and ask your questions in your own words, in any language. The assistant knows the plan the simulator opens with. It cannot see changes you make here.</p>
      <div class="row"><button class="btn outline" data-action="copy-agents">${icon('copy', 's14')}Copy the link for my assistant</button><a class="btn ghost" href="for-agents.html">Read the text myself</a></div></div>`);
}

export default {
  key: 'start', title: 'How to use this simulator', nav: 'How to use this', icon: 'start', month: false, bare: true,
  desc: 'Read this first. It takes three minutes.',
  render({ S }) {
    return `<div class="st">${[lead(S), steps(), screen(), five(S), `<div class="st-half">${signs()}${words(S)}</div>`, safe(), where(), mind(), ask()].join('')}</div>`;
  },
  actions: {
    'copy-agents': () => {
      const url = new URL('for-agents.md', location.href.split('#')[0]).href;
      const done = () => toast('Link copied. Paste it into your assistant.'), fail = () => toast(url);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fail); else fail();
    },
  },
};
