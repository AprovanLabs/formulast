import { defineFormula, f } from 'formulast';
import { MAX, money, owed, pct, signed, times } from '../_shared/fields';

export default defineFormula({
  title: 'Return on assets',
  summary: 'Shows how much profit a company generates from everything it owns.',
  about:
    'Return on assets (ROA) divides net income by total assets. Give assets at the start of the period to use the average. Adding revenue splits the result into its two drivers, profit margin and asset turnover, which shows whether returns come from pricing or from using assets intensively. Asset-heavy industries such as utilities and banks naturally post lower figures than software firms.',
  tags: [
    'roa',
    'profitability',
    'asset turnover',
    'dupont',
    'accounting',
    'balance sheet',
    'financial ratios',
    'how well are assets used',
  ],
  equation: 'ROA = net income ÷ average total assets × 100\nROA = net margin × asset turnover',
  inputs: {
    netIncome: signed('Net income'),
    assets: owed('Total assets', 'At the end of the period.'),
    startAssets: f.optional(
      f.money({
        label: 'Assets at start of period',
        min: 0.01,
        max: MAX,
        help: 'Leave blank to use the ending figure alone.',
      }),
    ),
    revenue: f.optional(f.money({ label: 'Revenue', min: 0.01, max: MAX })),
  },
  outputs: {
    roa: pct('Return on assets', 2),
    used: money('Assets used'),
    margin: f.optional(pct('Net profit margin', 2)),
    turnover: f.optional(times('Asset turnover')),
  },
  compute: ({ netIncome, assets, startAssets, revenue }) => {
    const used = startAssets === null ? assets : (assets + startAssets) / 2;
    return {
      roa: (netIncome / used) * 100,
      used,
      margin: revenue === null ? null : (netIncome / revenue) * 100,
      turnover: revenue === null ? null : revenue / used,
    };
  },
  examples: [
    {
      title: 'Manufacturer',
      inputs: { netIncome: 450000, assets: 6500000, startAssets: 5500000, revenue: 9000000 },
      outputs: { roa: 7.5, used: 6000000, margin: 5, turnover: 1.5 },
    },
    {
      title: 'Ending assets only',
      inputs: { netIncome: -30000, assets: 1500000, startAssets: null, revenue: null },
      outputs: { roa: -2, turnover: null },
    },
  ],
});
