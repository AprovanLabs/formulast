import { defineFormula, f } from 'formulast';
import { amount, cash, pct, positive } from '../_shared/fields';

export default defineFormula({
  title: 'Gross margin return on inventory',
  summary: 'Shows how much gross margin each dollar tied up in inventory earns over a year.',
  about:
    'GMROI combines margin and turnover in one number, which makes it useful for comparing categories that earn their keep in different ways. A value of 3 means each dollar of average inventory produced three dollars of gross margin. Below 1, the goods return less margin than the money held in them. Inventory is valued at cost. If your sales cover less than a year, give the number of months and the result is scaled to a full year so that it can be compared with benchmarks.',
  tags: [
    'gmroi',
    'gmroii',
    'margin return on investment',
    'inventory productivity',
    'retail math',
    'inventory turnover',
  ],
  equation:
    'GMROI = (net sales − cost of goods sold) ÷ average inventory at cost\nGMROI = gross margin % × turnover at cost ÷ (1 − gross margin %)',
  sources: [
    {
      title: 'Cotton Incorporated: Retail Math for Profit',
      url: 'https://cottonworks.com/wp-content/uploads/2024/10/CottonInc_RetailMath_FullBooklet.pdf',
    },
  ],
  inputs: {
    sales: positive('Net sales'),
    cogs: amount('Cost of goods sold'),
    inventory: positive('Average inventory at cost'),
    months: f.number({
      label: 'Months covered by these sales',
      unit: 'months',
      min: 1,
      max: 60,
      default: 12,
      advanced: true,
    }),
    goal: f.optional(
      f.number({
        label: 'Target GMROI',
        min: 0.01,
        max: 1000,
        advanced: true,
        help: 'Optional. Shows the most inventory that meets the target.',
      }),
    ),
  },
  outputs: {
    gmroi: f.number({ label: 'GMROI', decimals: 2 }),
    margin: cash('Gross margin for the period'),
    marginPct: pct('Gross margin percentage'),
    turnover: f.number({
      label: 'Inventory turnover per year',
      unit: 'turns',
      decimals: 2,
      help: 'Cost of goods sold ÷ average inventory.',
    }),
    ratio: f.number({ label: 'Sales to stock per year', decimals: 2 }),
    ceiling: f.optional(cash('Most inventory for the target')),
  },
  compute: ({ sales, cogs, inventory, months, goal }) => {
    const k = 12 / months;
    const margin = sales - cogs;
    return {
      gmroi: (margin * k) / inventory,
      margin,
      marginPct: (100 * margin) / sales,
      turnover: (cogs * k) / inventory,
      ratio: (sales * k) / inventory,
      ceiling: goal === null || margin <= 0 ? null : (margin * k) / goal,
    };
  },
  examples: [
    {
      title: 'Apparel department',
      inputs: { sales: 500000, cogs: 300000, inventory: 80000 },
      outputs: { gmroi: 2.5, margin: 200000, marginPct: 40, turnover: 3.75 },
    },
    {
      title: 'One quarter, annualized',
      inputs: { sales: 90000, cogs: 63000, inventory: 45000, months: 3, goal: 3 },
      outputs: { gmroi: 2.4, turnover: 5.6, ceiling: 36000 },
    },
  ],
});
