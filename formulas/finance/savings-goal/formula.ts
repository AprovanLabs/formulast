import { defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  duration,
  extra,
  growth,
  money,
  PLAN,
  rate,
  sinking,
} from '../_shared/money';

export default defineFormula({
  title: 'Savings goal',
  summary: 'Finds the monthly deposit needed to reach a savings goal by a set time.',
  about:
    'Enter the amount you want and how long you have. What you have already saved keeps growing, and equal deposits at the end of each month cover the rest. Interest compounds monthly at a steady rate. If you also enter what you can afford to save, the result shows how long the goal takes at that pace.',
  tags: [
    'savings goal',
    'savings',
    'sinking fund',
    'monthly savings',
    'down payment',
    'target',
    'future value',
    'how much should i save',
    'each month to reach my goal',
  ],
  equation:
    'deposit = (goal − saved × (1 + r)^n) × r ÷ ((1 + r)^n − 1)\nr = annual rate ÷ 12, n = number of months',
  sources: [
    {
      title: 'Microsoft, PMT function (saving toward a goal)',
      url: 'https://support.microsoft.com/en-us/excel/functions/pmt-function',
    },
  ],
  caution: PLAN,
  inputs: {
    goal: amount('Savings goal'),
    saved: extra('Already saved'),
    months: f.integer({ label: 'Time to reach it', unit: 'months', min: 1, max: 1200 }),
    rate: rate('Annual interest rate', { default: 0 }),
    affordable: f.optional(
      f.money({
        label: 'What you can save each month',
        help: 'Shows how long the goal takes at this pace.',
        min: 0,
        max: 1e10,
      }),
    ),
  },
  outputs: {
    deposit: money('Monthly deposit needed'),
    weekly: money('Same pace per week'),
    deposited: money('Total you deposit'),
    earned: money('Interest earned'),
    pace: f.text({ label: 'At your own pace' }),
    path: f.table({
      label: 'Savings path',
      columns: {
        month: f.integer({ label: 'Month' }),
        balance: money('Balance'),
        paidIn: money('Paid in'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'month',
    y: ['balance', 'paidIn'],
    title: 'Progress toward the goal',
  },
  compute: ({ goal, saved, months, rate, affordable }) => {
    const r = rate / 1200;
    const grown = saved * (1 + growth(r, months));
    const deposit = Math.max(0, clean(goal - grown, goal)) / sinking(r, months);
    const every = Math.ceil(months / 60);
    const path = [];
    for (let m = 0; ; m = Math.min(months, m + every)) {
      path.push({
        month: m,
        balance: saved * (1 + growth(r, m)) + deposit * sinking(r, m),
        paidIn: saved + deposit * m,
      });
      if (m === months) break;
    }
    let pace = 'Enter what you can save to compare.';
    if (saved >= goal) pace = 'Already reached';
    else if (affordable !== null) {
      if (affordable + saved * r <= 0) pace = 'Never reached without deposits';
      else {
        const n =
          r < 1e-12
            ? (goal - saved) / affordable
            : Math.log1p(((goal - saved) * r) / (affordable + saved * r)) / Math.log1p(r);
        pace = n > 1200 ? 'More than 100 years' : duration(Math.ceil(n - 1e-9));
      }
    }
    const end = grown + deposit * sinking(r, months);
    return {
      deposit,
      weekly: (deposit * 12) / 52,
      deposited: deposit * months,
      earned: Math.max(0, clean(end - saved - deposit * months, goal)),
      pace,
      path,
    };
  },
  examples: [
    {
      title: 'Down payment in four years',
      inputs: { goal: 40000, saved: 8000, months: 48, rate: 4, affordable: 500 },
      outputs: {
        deposit: 589.1964,
        deposited: 28281.4279,
        earned: 3718.5721,
        pace: '4 years, 8 months',
      },
      tolerance: 0.001,
    },
    {
      title: 'Published example: $50,000 in 18 years',
      inputs: { goal: 50000, months: 216, rate: 6 },
      outputs: { deposit: 129.08 },
      tolerance: 0.01,
    },
    {
      title: 'No interest',
      inputs: { goal: 6000, saved: 1200, months: 12, affordable: 300 },
      outputs: { deposit: 400, earned: 0, pace: '1 year, 4 months' },
    },
    {
      title: 'Published example: time to $10,000',
      inputs: { goal: 10000, saved: 1000, months: 60, rate: 12, affordable: 100 },
      outputs: { pace: '5 years, 1 month' },
    },
    {
      title: 'Goal already met',
      inputs: { goal: 5000, saved: 6000, months: 12 },
      outputs: { deposit: 0, pace: 'Already reached' },
    },
  ],
});
