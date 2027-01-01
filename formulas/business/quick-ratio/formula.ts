import { check, defineFormula, f } from 'formulast';
import { amount, owed } from '../_shared/money';

export default defineFormula({
  title: 'Quick ratio',
  summary: 'Tests whether a business can pay its short-term debts without selling inventory.',
  about:
    'The quick ratio, also called the acid-test ratio, is a stricter version of the current ratio. It leaves out inventory and prepaid expenses, which can take months to turn into cash. A result near or above 1 suggests the business can meet near-term bills from cash and receivables.',
  tags: ['acid test', 'liquidity', 'accounting', 'working capital', 'balance sheet'],
  equation: 'quick ratio = (current assets − inventory − prepaid expenses) ÷ current liabilities',
  inputs: {
    currentAssets: amount('Current assets'),
    inventory: amount('Inventory'),
    currentLiabilities: owed('Current liabilities'),
    prepaid: f.money({ label: 'Prepaid expenses', min: 0, max: 1e13, default: 0, advanced: true }),
  },
  outputs: {
    ratio: f.number({ label: 'Quick ratio', decimals: 2 }),
    quickAssets: f.money({ label: 'Quick assets' }),
    surplus: f.money({ label: 'Surplus over liabilities' }),
  },
  compute: ({ currentAssets, inventory, currentLiabilities, prepaid }) => {
    const quickAssets = currentAssets - inventory - prepaid;
    check(
      quickAssets >= 0,
      'Inventory and prepaid expenses are part of current assets, so they cannot exceed them.',
      'inventory',
    );
    return {
      ratio: quickAssets / currentLiabilities,
      quickAssets,
      surplus: quickAssets - currentLiabilities,
    };
  },
  examples: [
    {
      title: 'Wholesaler',
      inputs: { currentAssets: 300000, inventory: 120000, currentLiabilities: 150000 },
      outputs: { ratio: 1.2, quickAssets: 180000, surplus: 30000 },
    },
    {
      title: 'With prepaid expenses',
      inputs: { currentAssets: 1000, inventory: 100, prepaid: 100, currentLiabilities: 1000 },
      outputs: { ratio: 0.8, surplus: -200 },
    },
  ],
  refusals: [
    {
      inputs: { currentAssets: 100, inventory: 200, currentLiabilities: 50 },
      message: 'cannot exceed',
    },
  ],
});
