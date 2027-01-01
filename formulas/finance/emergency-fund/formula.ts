import { defineFormula, f } from 'formulast';
import { amount, duration, extra, money, pct } from '../_shared/money';

export default defineFormula({
  title: 'Emergency fund',
  summary:
    'Sizes an emergency fund from essential monthly costs and times how long it takes to fill.',
  about:
    'An emergency fund covers essentials such as housing, food, utilities, insurance, transport, and minimum debt payments if income stops. Three to six months is a common guideline. People with variable income, one earner in the household, or dependents often aim higher. Interest is left out, which keeps the timeline slightly conservative.',
  tags: [
    'emergency fund',
    'rainy day fund',
    'savings',
    'safety net',
    'cash reserve',
    'budget',
    'job loss',
    'how big should my fund be',
  ],
  equation:
    'target = essential monthly costs × months of cover\nmonths to fill = (target − saved) ÷ monthly saving, rounded up',
  sources: [
    {
      title:
        'Consumer Financial Protection Bureau, An essential guide to building an emergency fund',
      url: 'https://www.consumerfinance.gov/an-essential-guide-to-building-an-emergency-fund/',
    },
  ],
  inputs: {
    expenses: amount('Essential costs per month', { max: 1e8 }),
    cover: f.integer({ label: 'Months of cover', unit: 'months', min: 1, max: 36, default: 6 }),
    saved: extra('Already set aside'),
    monthly: extra('Adding each month'),
  },
  outputs: {
    target: money('Emergency fund target'),
    gap: money('Still to save'),
    funded: pct('Funded', 1),
    covered: f.number({ label: 'Cover you have now', unit: 'months', decimals: 1 }),
    time: f.text({ label: 'Time to fill it' }),
    inOneYear: money('Monthly saving to fill it in a year'),
    levels: f.table({
      label: 'Other levels of cover',
      columns: {
        level: f.text({ label: 'Cover' }),
        needed: money('Target'),
        short: money('Still to save'),
      },
    }),
  },
  compute: ({ expenses, cover, saved, monthly }) => {
    const target = expenses * cover;
    const gap = Math.max(0, target - saved);
    return {
      target,
      gap,
      funded: Math.min(100, (saved / target) * 100),
      covered: saved / expenses,
      time:
        gap === 0
          ? 'Fully funded'
          : monthly === 0
            ? 'Add a monthly amount to see this'
            : duration(Math.ceil(gap / monthly - 1e-9)),
      inOneYear: gap / 12,
      levels: [1, 3, 6, 9, 12].map((n) => ({
        level: n === 1 ? '1 month' : `${n} months`,
        needed: expenses * n,
        short: Math.max(0, expenses * n - saved),
      })),
    };
  },
  examples: [
    {
      title: 'Six months of essentials',
      inputs: { expenses: 3200, saved: 7000, monthly: 500 },
      outputs: {
        target: 19200,
        gap: 12200,
        funded: 36.4583,
        covered: 2.1875,
        time: '2 years, 1 month',
        inOneYear: 1016.6667,
      },
      tolerance: 0.001,
    },
    {
      title: 'Already covered',
      inputs: { expenses: 2000, cover: 3, saved: 8000 },
      outputs: { target: 6000, gap: 0, funded: 100, covered: 4, time: 'Fully funded' },
    },
  ],
});
