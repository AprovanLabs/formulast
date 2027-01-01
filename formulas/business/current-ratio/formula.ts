import { defineFormula, f } from 'formulast';
import { amount, owed, reading } from '../_shared/money';

export default defineFormula({
  title: 'Current ratio',
  summary: 'Compares what a business owns short term with what it owes within a year.',
  about:
    'The current ratio measures liquidity: whether assets that should turn into cash within twelve months cover the debts due in that time. Lenders and suppliers use it as a first check on solvency. What counts as healthy varies by industry, and the ratio treats slow-moving inventory as if it were cash.',
  tags: ['liquidity', 'accounting', 'working capital', 'balance sheet', 'solvency'],
  equation:
    'current ratio = current assets ÷ current liabilities\nworking capital = current assets − current liabilities',
  inputs: {
    currentAssets: amount(
      'Current assets',
      'Cash, receivables, inventory, and other assets due within a year.',
    ),
    currentLiabilities: owed('Current liabilities', 'Debts and bills due within a year.'),
  },
  outputs: {
    ratio: f.number({ label: 'Current ratio', decimals: 2 }),
    workingCapital: f.money({ label: 'Working capital' }),
    asPercent: f.percent({ label: 'Assets as a share of liabilities', decimals: 1 }),
    interpretation: f.text({ label: 'Reading' }),
  },
  compute: ({ currentAssets, currentLiabilities }) => {
    const ratio = currentAssets / currentLiabilities;
    return {
      ratio,
      workingCapital: currentAssets - currentLiabilities,
      asPercent: ratio * 100,
      interpretation: reading(ratio),
    };
  },
  examples: [
    {
      title: 'Healthy retailer',
      inputs: { currentAssets: 250000, currentLiabilities: 125000 },
      outputs: { ratio: 2, workingCapital: 125000, asPercent: 200 },
    },
    {
      title: 'Short on cash',
      inputs: { currentAssets: 60000, currentLiabilities: 80000 },
      outputs: { ratio: 0.75, workingCapital: -20000 },
    },
  ],
  refusals: [{ inputs: { currentAssets: 100, currentLiabilities: 0 } }],
});
