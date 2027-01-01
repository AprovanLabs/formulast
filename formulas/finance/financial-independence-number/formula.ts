import { defineFormula, f } from 'formulast';
import { amount, duration, extra, growth, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Financial independence number',
  summary:
    'Estimates the portfolio needed for financial independence and how long it takes to build.',
  about:
    'Your financial independence number is the yearly spending your portfolio must cover divided by a withdrawal rate. At 4% that is 25 times spending, a figure drawn from historical studies of 30-year retirements in US markets. Longer retirements often call for a lower rate. Everything here is in today’s money, so enter a return after inflation. Savings go in monthly. Pensions and Social Security can be entered as other income.',
  tags: [
    'fire',
    'financial independence',
    'early retirement',
    '4% rule',
    'retirement',
    'safe withdrawal rate',
    '25x rule',
    'coast fire',
    'what is my fire number',
    'when will i reach fire',
  ],
  equation:
    'target = (annual spending − other income) ÷ withdrawal rate\nmonthly growth = (1 + real return)^(1/12) − 1\ncoast number = target ÷ (1 + real return)^years',
  sources: [
    {
      title:
        'Cooley, Hubbard, and Walz, “Retirement Savings: Choosing a Withdrawal Rate That Is Sustainable,” AAII Journal, 1998',
    },
    {
      title:
        'Bengen, “Determining Withdrawal Rates Using Historical Data,” Journal of Financial Planning, 1994',
    },
  ],
  caution:
    'A projection with a steady return, not financial advice. Markets vary and past results may not repeat.',
  inputs: {
    spending: amount('Annual spending in retirement', {
      help: 'In today’s money, including taxes.',
    }),
    saved: extra('Invested so far'),
    monthly: extra('Saved each month'),
    realReturn: rate('Annual return after inflation', { min: -10, max: 20, default: 5 }),
    withdrawal: rate('Withdrawal rate', { min: 1, max: 15, default: 4 }),
    otherIncome: extra('Other annual income', {
      advanced: true,
      help: 'Reliable income in retirement, such as a pension.',
    }),
    coastYears: f.integer({
      label: 'Years until traditional retirement',
      unit: 'years',
      min: 0,
      max: 70,
      default: 25,
      advanced: true,
      help: 'Used for the coast number: the amount that grows to the target with no more saving.',
    }),
  },
  outputs: {
    target: money('Financial independence number'),
    time: f.text({ label: 'Time to reach it' }),
    yearsAway: f.optional(f.number({ label: 'Years to go', unit: 'years', decimals: 1 })),
    progress: pct('Progress so far', 1),
    multiple: f.number({ label: 'Multiple of annual spending', unit: '×', decimals: 1 }),
    coast: money('Coast number'),
    path: f.table({
      label: 'Projected portfolio',
      columns: {
        year: f.integer({ label: 'Year' }),
        portfolio: money('Portfolio'),
        goal: money('Target'),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['portfolio', 'goal'] },
  compute: ({ spending, saved, monthly, realReturn, withdrawal, otherIncome, coastYears }) => {
    const target = (Math.max(0, spending - otherIncome) * 100) / withdrawal;
    const g = realReturn / 100;
    const k = 1 + growth(g, 1 / 12);
    let value = saved;
    let months = 0;
    const path = [{ year: 0, portfolio: saved, goal: target }];
    while (value < target && months < 1200) {
      value = value * k + monthly;
      months++;
      if (months % 12 === 0 || value >= target)
        path.push({ year: Math.ceil(months / 12), portfolio: value, goal: target });
    }
    const reached = value >= target;
    return {
      target,
      time: !reached ? 'More than 100 years' : months === 0 ? 'Already there' : duration(months),
      yearsAway: reached ? months / 12 : null,
      progress: target === 0 ? 100 : (saved / target) * 100,
      multiple: 100 / withdrawal,
      coast: target / (1 + growth(g, coastYears)),
      path,
    };
  },
  examples: [
    {
      title: 'Mid-career saver',
      inputs: { spending: 60000, saved: 150000, monthly: 2000, realReturn: 5 },
      outputs: {
        target: 1500000,
        progress: 10,
        multiple: 25,
        time: '23 years, 3 months',
        yearsAway: 23.25,
        coast: 442954.1575,
      },
      tolerance: 0.001,
    },
    {
      title: 'No growth, with a pension',
      inputs: {
        spending: 50000,
        otherIncome: 20000,
        saved: 150000,
        monthly: 5000,
        realReturn: 0,
        withdrawal: 5,
      },
      outputs: { target: 600000, time: '7 years, 6 months', yearsAway: 7.5, coast: 600000 },
    },
    {
      title: 'Already independent',
      inputs: { spending: 40000, saved: 1200000 },
      outputs: { time: 'Already there', yearsAway: 0, progress: 120 },
    },
    {
      title: 'Out of reach',
      inputs: { spending: 80000, monthly: 100, realReturn: 0 },
      outputs: { time: 'More than 100 years', yearsAway: null },
    },
  ],
});
