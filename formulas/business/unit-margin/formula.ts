import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Unit margin',
  summary: 'Finds the profit on one item sold, as an amount, a margin, and a markup.',
  about:
    'Unit margin is the selling price less the cost of making or buying one unit. Margin expresses that profit as a share of the price, and markup expresses it as a share of the cost. Count only costs that rise with each unit, and leave out overhead such as rent.',
  tags: ['gross margin', 'markup', 'pricing', 'profit', 'contribution margin', 'unit economics'],
  equation:
    'unit margin = price − cost\nmargin % = unit margin ÷ price × 100\nmarkup % = unit margin ÷ cost × 100',
  inputs: {
    price: f.money({ label: 'Selling price per unit', min: 0.01, max: 1e9 }),
    cost: f.money({ label: 'Cost per unit', min: 0, max: 1e9 }),
    units: f.integer({ label: 'Units sold', min: 0, max: 1e9, default: 100 }),
  },
  outputs: {
    margin: f.money({ label: 'Unit margin' }),
    marginPercent: f.percent({ label: 'Margin', decimals: 1 }),
    markup: f.optional(f.percent({ label: 'Markup', decimals: 1 })),
    totalMargin: f.money({ label: 'Total margin' }),
    revenue: f.money({ label: 'Revenue' }),
  },
  compute: ({ price, cost, units }) => {
    const margin = price - cost;
    return {
      margin,
      marginPercent: (margin / price) * 100,
      markup: cost > 0 ? (margin / cost) * 100 : null,
      totalMargin: margin * units,
      revenue: price * units,
    };
  },
  examples: [
    {
      title: 'Coffee mug',
      inputs: { price: 20, cost: 12, units: 500 },
      outputs: { margin: 8, marginPercent: 40, markup: 66.6667, totalMargin: 4000 },
      tolerance: 0.001,
    },
    {
      title: 'Sold at a loss',
      inputs: { price: 8, cost: 10 },
      outputs: { margin: -2, marginPercent: -25, markup: -20 },
    },
    {
      title: 'No unit cost',
      inputs: { price: 15, cost: 0 },
      outputs: { marginPercent: 100, markup: null },
    },
  ],
});
