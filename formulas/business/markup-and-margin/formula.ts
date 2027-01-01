import { defineFormula, f } from 'formulast';
import { money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Markup and margin',
  summary:
    'Sets a selling price from cost and a target markup or margin, and converts between the two.',
  about:
    'Markup and margin describe the same profit from different sides. Markup divides profit by cost, and margin divides it by the selling price, so a 50% markup is only a 33.3% margin. Choose which one you are targeting and this gives the price to charge. The reference table converts common markups into margins.',
  tags: [
    'markup',
    'margin',
    'pricing',
    'markup to margin',
    'selling price',
    'retail',
    'gross margin',
    'profit',
    'what price should i charge',
  ],
  equation:
    'price from markup = cost × (1 + markup)\nprice from margin = cost ÷ (1 − margin)\nmargin = markup ÷ (1 + markup)\nmarkup = margin ÷ (1 − margin)',
  inputs: {
    cost: f.money({ label: 'Cost', min: 0.01, max: 1e10 }),
    basis: f.choice({
      label: 'Target is a',
      default: 'margin',
      options: { margin: 'Margin (% of price)', markup: 'Markup (% of cost)' },
    }),
    target: f.percent({
      label: 'Target margin',
      min: 0,
      max: 99.99,
      follows: { basis: { markup: { label: 'Target markup', max: 10000 } } },
    }),
  },
  outputs: {
    price: money('Selling price'),
    profit: money('Profit'),
    margin: pct('Margin', 2),
    markup: pct('Markup', 2),
    table: f.table({
      label: 'Markup to margin conversion',
      columns: { up: pct('Markup', 0), down: pct('Margin', 1), at: money('Price at this cost') },
    }),
  },
  compute: ({ cost, basis, target }) => {
    const t = target / 100;
    const price = basis === 'markup' ? cost * (1 + t) : cost / (1 - t);
    const profit = price - cost;
    return {
      price,
      profit,
      margin: (profit / price) * 100,
      markup: (profit / cost) * 100,
      table: [10, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300].map((m) => ({
        up: m,
        down: (m / (100 + m)) * 100,
        at: cost * (1 + m / 100),
      })),
    };
  },
  examples: [
    {
      title: '40% target margin',
      inputs: { cost: 60, basis: 'margin', target: 40 },
      outputs: { price: 100, profit: 40, markup: 66.66666667 },
    },
    {
      title: '50% markup',
      inputs: { cost: 80, basis: 'markup', target: 50 },
      outputs: { price: 120, margin: 33.33333333, profit: 40 },
    },
    {
      title: 'Keystone pricing',
      inputs: { cost: 25, basis: 'markup', target: 100 },
      outputs: { price: 50, margin: 50 },
    },
  ],
  refusals: [{ inputs: { cost: 10, target: 100 }, message: 'Target margin must be at most 99.99' }],
});
