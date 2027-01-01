import { defineFormula, f } from 'formulast';
import { MAX, owed } from '../_shared/money';

export default defineFormula({
  title: 'Return on equity',
  summary: 'Shows how much profit a company earns for each dollar shareholders have in it.',
  about:
    'Return on equity divides a period’s net income by shareholders’ equity. Give the equity at the start of the period to use the average, which is fairer when equity changed a lot. Heavy borrowing can inflate the figure, so compare companies with similar debt.',
  tags: ['roe', 'profitability', 'accounting', 'shareholders', 'stocks'],
  equation: 'ROE = net income ÷ average shareholders’ equity × 100',
  inputs: {
    netIncome: f.money({ label: 'Net income', min: -MAX, max: MAX }),
    equity: owed('Shareholders’ equity', 'At the end of the period.'),
    startingEquity: f.optional(
      f.money({
        label: 'Equity at start of period',
        min: 0.01,
        max: MAX,
        help: 'Leave blank to use the ending figure alone.',
      }),
    ),
  },
  outputs: {
    roe: f.percent({ label: 'Return on equity', decimals: 2 }),
    equityUsed: f.money({ label: 'Equity used' }),
    perHundred: f.money({ label: 'Profit per $100 of equity' }),
  },
  compute: ({ netIncome, equity, startingEquity }) => {
    const equityUsed = startingEquity === null ? equity : (equity + startingEquity) / 2;
    const roe = (netIncome / equityUsed) * 100;
    return { roe, equityUsed, perHundred: roe };
  },
  examples: [
    {
      title: 'Profitable year',
      inputs: { netIncome: 180000, equity: 1200000 },
      outputs: { roe: 15 },
    },
    {
      title: 'Averaged equity',
      inputs: { netIncome: 50000, equity: 600000, startingEquity: 400000 },
      outputs: { roe: 10, equityUsed: 500000 },
    },
    { title: 'A loss', inputs: { netIncome: -20000, equity: 400000 }, outputs: { roe: -5 } },
  ],
});
