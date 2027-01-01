import { check, defineFormula, f } from 'formulast';
import { amount, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Pay raise',
  summary: 'Converts a raise between percent and amount, then adjusts it for inflation and tax.',
  about:
    'Give the raise as a percentage or as the new salary. The real raise is what remains after inflation, so a 3% raise with 4% inflation is a small pay cut. The after-tax figure applies your marginal rate, the combined tax on each extra unit of income. If the raise starts partway through the year, the first-year gain covers only the months left.',
  tags: [
    'pay raise',
    'raise',
    'salary increase',
    'pay increase',
    'cost of living adjustment',
    'cola',
    'real wage',
    'merit increase',
    'what is my raise really worth',
  ],
  equation:
    'raise % = (new pay − old pay) ÷ old pay\nreal raise = (1 + raise) ÷ (1 + inflation) − 1\nafter tax = increase × (1 − marginal rate)',
  inputs: {
    current: amount('Current annual pay'),
    raise: f.optional(rate('Raise as a percentage', { min: -100, max: 1000, step: 0.5 })),
    offered: f.optional(
      f.money({
        label: 'New annual pay',
        min: 0,
        max: 1e10,
      }),
    ),
    inflation: rate('Inflation over the year', { min: -20, default: 0 }),
    taxRate: rate('Marginal tax rate', { default: 0, step: 1 }),
    months: f.integer({
      label: 'Months the raise applies this year',
      unit: 'months',
      min: 1,
      max: 12,
      default: 12,
      advanced: true,
    }),
  },
  outputs: {
    newPay: money('New annual pay'),
    percent: pct('Raise'),
    increase: money('Change per year'),
    perMonth: money('Change per month'),
    afterTax: money('Change per month after tax'),
    real: pct('Real raise after inflation'),
    keepUp: money('Pay needed to match inflation'),
    thisYear: money('Gain this year'),
    solved: f.choice({
      label: 'Worked out',
      options: { newPay: 'New annual pay', percent: 'Raise' },
    }),
  },
  solve: { inputs: ['raise', 'offered'], count: 1 },
  headline: 'solved',
  compute: ({ current, raise, offered, inflation, taxRate, months }) => {
    check(raise !== null || offered !== null, 'Enter a percentage or the new annual pay.', 'raise');
    check(
      raise === null || offered === null,
      'Enter a percentage or the new annual pay, not both.',
      'offered',
    );
    const newPay = offered ?? current * (1 + (raise ?? 0) / 100);
    const increase = newPay - current;
    const g = increase / current;
    const inf = inflation / 100;
    return {
      newPay,
      percent: g * 100,
      increase,
      perMonth: increase / 12,
      afterTax: (increase / 12) * (1 - taxRate / 100),
      real: ((g - inf) / (1 + inf)) * 100,
      keepUp: current * (1 + inf),
      thisYear: (increase * months) / 12,
      solved: offered === null ? ('newPay' as const) : ('percent' as const),
    };
  },
  examples: [
    {
      title: 'A 5% raise',
      inputs: { current: 72000, raise: 5, inflation: 3, taxRate: 30 },
      outputs: {
        solved: 'newPay',
        newPay: 75600,
        increase: 3600,
        perMonth: 300,
        afterTax: 210,
        real: 1.9417,
        keepUp: 74160,
      },
      tolerance: 0.001,
    },
    {
      title: 'New salary from midyear',
      inputs: { current: 60000, offered: 66000, months: 6 },
      outputs: { solved: 'percent', percent: 10, increase: 6000, thisYear: 3000 },
    },
    {
      title: 'Falling behind inflation',
      inputs: { current: 50000, offered: 51000, inflation: 4 },
      outputs: { percent: 2, real: -1.9231 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { current: 50000 }, message: 'Enter a percentage' },
    { inputs: { current: 50000, raise: 5, offered: 60000 }, message: 'not both' },
  ],
});
