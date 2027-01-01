import { check, defineFormula, f } from 'formulast';
import { amount, growth, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Inflation adjustment',
  summary: 'Adjusts an amount for a steady rate of inflation over a number of years.',
  about:
    'Inflation raises the price of the same goods and shrinks what a fixed sum can buy. Use this to project future costs, to see what a fixed pension or cash balance will be worth later, or to bring a future amount back into today’s money. The rate is assumed constant. Real inflation varies from year to year and between kinds of spending.',
  tags: [
    'inflation',
    'purchasing power',
    'cost of living',
    'cpi',
    'real value',
    'prices',
    'future cost',
    'how will inflation change',
    'what my money is worth',
  ],
  equation:
    'future cost = amount × (1 + i)^t\npurchasing power = amount ÷ (1 + i)^t\ncumulative inflation = (1 + i)^t − 1',
  inputs: {
    amount: amount('Amount'),
    rate: rate('Average annual inflation', { min: -20, max: 100 }),
    years: f.integer({ label: 'Time span', unit: 'years', min: 1, max: 100 }),
  },
  outputs: {
    future: money('Future cost', 'What the same goods will cost at the end.'),
    power: money('Future purchasing power', 'What the same cash will buy then, in today’s money.'),
    cumulative: pct('Cumulative inflation', 1),
    lost: pct('Purchasing power lost', 1),
    path: f.table({
      label: 'Yearly values',
      columns: {
        year: f.integer({ label: 'Year' }),
        cost: money('Cost of the same goods'),
        worth: money('Worth of the same cash'),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['cost', 'worth'], scale: 'fit' },
  compute: ({ amount, rate, years }) => {
    const i = rate / 100;
    const total = growth(i, years);
    check(
      total < 1e6,
      'That rate over that long multiplies prices more than a millionfold. Lower one of them.',
      'rate',
    );
    const path = [];
    for (let year = 0; year <= years; year++) {
      const k = 1 + growth(i, year);
      path.push({ year, cost: amount * k, worth: amount / k });
    }
    return {
      future: amount * (1 + total),
      power: amount / (1 + total),
      cumulative: total * 100,
      lost: (total / (1 + total)) * 100,
      path,
    };
  },
  examples: [
    {
      title: 'A year of expenses in 20 years',
      inputs: { amount: 50000, rate: 3, years: 20 },
      outputs: { future: 90305.5617, power: 27683.7877, cumulative: 80.6111, lost: 44.6324 },
      tolerance: 0.001,
    },
    {
      title: 'Two years at 10%',
      inputs: { amount: 1000, rate: 10, years: 2 },
      outputs: {
        future: 1210,
        cumulative: 21,
        path: [{ cost: 1000 }, { cost: 1100 }, { cost: 1210 }],
      },
    },
    {
      title: 'Mild deflation',
      inputs: { amount: 1000, rate: -10, years: 1 },
      outputs: { future: 900, cumulative: -10 },
    },
  ],
  refusals: [{ inputs: { amount: 100, rate: 100, years: 50 }, message: 'millionfold' }],
});
