import { check, defineFormula, f, sum } from 'formulast';
import { dollars, duration, extra, money } from '../_shared/money';

const LIMIT = 600;

interface Debt {
  name: string;
  balance: number;
  rate: number;
  minimum: number;
}

function simulate(debts: Debt[], budget: number, order: number[]) {
  const left = debts.map((d) => d.balance);
  const done = debts.map(() => 0);
  const paidInterest = debts.map(() => 0);
  const totals = [sum(left)];
  let interest = 0;
  let months = 0;
  let open = debts.length;
  while (open > 0 && months < LIMIT) {
    months++;
    let spare = budget;
    for (let i = 0; i < debts.length; i++) {
      if (left[i] <= 0) continue;
      const due = (left[i] * debts[i].rate) / 1200;
      left[i] += due;
      paidInterest[i] += due;
      interest += due;
      const pay = Math.min(left[i], debts[i].minimum);
      left[i] -= pay;
      spare -= pay;
    }
    for (const i of order) {
      if (spare <= 0) break;
      const pay = Math.min(left[i], spare);
      left[i] -= pay;
      spare -= pay;
    }
    let total = 0;
    for (let i = 0; i < debts.length; i++) {
      if (done[i]) continue;
      if (left[i] <= 1e-7 * Math.max(1, debts[i].balance / 1000)) {
        left[i] = 0;
        done[i] = months;
        open--;
      }
      total += left[i];
    }
    totals.push(total);
  }
  return { months, interest, done, paidInterest, totals, finished: open === 0 };
}

export default defineFormula({
  title: 'Debt avalanche or snowball: which pays off faster?',
  summary: 'Compares the avalanche and snowball methods for paying off several debts at once.',
  about:
    'Both methods pay every minimum and send all spare money to one target debt. The avalanche targets the highest interest rate first, which usually costs the least. The snowball targets the smallest balance first, which clears individual debts sooner. Your total monthly outlay stays fixed, so each cleared debt’s minimum rolls on to the next. Interest is charged monthly, minimums are treated as fixed amounts, and no new borrowing is assumed.',
  tags: [
    'debt payoff',
    'debt snowball',
    'debt avalanche',
    'debt',
    'pay off debt',
    'repayment',
    'credit card',
    'debt free',
  ],
  equation:
    'monthly budget = sum of minimums + extra\neach month: balance = balance × (1 + rate ÷ 12) − payment\navalanche order: highest rate first; snowball order: smallest balance first',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, How to reduce your debt',
      url: 'https://www.consumerfinance.gov/archive/blog/how-reduce-your-debt/',
    },
  ],
  caution:
    'An estimate for planning. Card minimums usually fall as balances drop, and rates can change.',
  inputs: {
    debts: f.table({
      label: 'Debts',
      min: 1,
      max: 15,
      columns: {
        name: f.text({ label: 'Debt', maxLength: 40 }),
        balance: f.money({ label: 'Balance', min: 1, max: 1e9 }),
        rate: f.percent({ label: 'Rate', min: 0, max: 100 }),
        minimum: f.money({ label: 'Minimum', min: 0, max: 1e9 }),
      },
    }),
    extra: extra('Extra each month', { help: 'On top of all minimum payments.' }),
  },
  outputs: {
    saved: money('Interest saved with avalanche'),
    verdict: f.text({ label: 'Comparison' }),
    budget: money('Total paid each month'),
    avalancheTime: f.text({ label: 'Debt-free with avalanche' }),
    avalancheInterest: money('Interest with avalanche'),
    snowballTime: f.text({ label: 'Debt-free with snowball' }),
    snowballInterest: money('Interest with snowball'),
    order: f.table({
      label: 'When each debt is cleared',
      columns: {
        name: f.text({ label: 'Debt' }),
        avalanche: f.integer({ label: 'Avalanche (month)' }),
        snowball: f.integer({ label: 'Snowball (month)' }),
        avalancheCost: money('Avalanche interest'),
        snowballCost: money('Snowball interest'),
      },
    }),
    path: f.table({
      label: 'Total balance over time',
      columns: {
        month: f.integer({ label: 'Month' }),
        avalanche: money('Avalanche'),
        snowball: money('Snowball'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'month',
    y: ['avalanche', 'snowball'],
    title: 'Total debt remaining',
  },
  compute: ({ debts, extra }) => {
    const budget = sum(debts.map((d) => d.minimum)) + extra;
    const firstInterest = sum(debts.map((d) => (d.balance * d.rate) / 1200));
    check(
      budget > firstInterest,
      `Payments must exceed the ${dollars(firstInterest)} of interest charged each month. Add more extra.`,
      'extra',
    );
    const idx = debts.map((_, i) => i);
    const bySize = (a: number, b: number) => debts[a].balance - debts[b].balance;
    const byRate = (a: number, b: number) => debts[b].rate - debts[a].rate;
    const a = simulate(
      debts,
      budget,
      idx.slice().sort((x, y) => byRate(x, y) || bySize(x, y) || x - y),
    );
    const s = simulate(
      debts,
      budget,
      idx.slice().sort((x, y) => bySize(x, y) || byRate(x, y) || x - y),
    );
    check(
      a.finished && s.finished,
      'Paying off these debts takes more than 50 years. Add more extra each month.',
      'extra',
    );
    const diff = s.interest - a.interest;
    const saved = Math.abs(diff) < 0.005 ? 0 : diff;
    const end = Math.max(a.months, s.months);
    const every = Math.ceil(end / 60);
    const path = [];
    for (let m = 0; ; m = Math.min(end, m + every)) {
      path.push({ month: m, avalanche: a.totals[m] ?? 0, snowball: s.totals[m] ?? 0 });
      if (m === end) break;
    }
    return {
      saved,
      verdict:
        saved === 0
          ? 'Both methods cost the same here.'
          : saved > 0
            ? `Avalanche saves ${dollars(saved)} in interest.`
            : `Snowball saves ${dollars(-saved)} in interest.`,
      budget,
      avalancheTime: duration(a.months),
      avalancheInterest: a.interest,
      snowballTime: duration(s.months),
      snowballInterest: s.interest,
      order: idx
        .slice()
        .sort((x, y) => a.done[x] - a.done[y] || x - y)
        .map((i) => ({
          name: debts[i].name.trim() || `Debt ${i + 1}`,
          avalanche: a.done[i],
          snowball: s.done[i],
          avalancheCost: a.paidInterest[i],
          snowballCost: s.paidInterest[i],
        })),
      path,
    };
  },
  examples: [
    {
      title: 'Three typical debts',
      inputs: {
        debts: [
          { name: 'Credit card', balance: 6500, rate: 22.9, minimum: 180 },
          { name: 'Car loan', balance: 12000, rate: 6.5, minimum: 320 },
          { name: 'Store card', balance: 1800, rate: 14, minimum: 60 },
        ],
        extra: 300,
      },
      outputs: {
        budget: 860,
        avalancheInterest: 2527.7625,
        snowballInterest: 2708.5768,
        saved: 180.8144,
        avalancheTime: '2 years, 3 months',
        snowballTime: '2 years, 3 months',
      },
      tolerance: 0.001,
    },
    {
      title: 'Two interest-free debts',
      inputs: {
        debts: [
          { name: 'Family', balance: 1000, rate: 0, minimum: 100 },
          { name: 'Medical', balance: 300, rate: 0, minimum: 50 },
        ],
        extra: 50,
      },
      outputs: {
        saved: 0,
        avalancheTime: '7 months',
        order: [
          { name: 'Medical', avalanche: 3, snowball: 3 },
          { name: 'Family', avalanche: 7, snowball: 7 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { debts: [{ name: 'Card', balance: 10000, rate: 24, minimum: 100 }] },
      message: 'interest charged each month',
    },
  ],
});
