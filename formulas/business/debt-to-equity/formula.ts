import { check, defineFormula } from 'formulast';
import { amount, extra, money, pct, signed, times } from '../_shared/fields';

export default defineFormula({
  title: 'Debt-to-equity ratio',
  summary: 'Compares a company’s borrowing with the equity its owners hold.',
  about:
    'The debt-to-equity ratio measures financial leverage. A value of 1.5 means $1.50 of debt for every dollar of equity. Some analysts count only interest-bearing debt and others count all liabilities, so be consistent when comparing. Subtract cash for the net ratio. Typical levels vary by industry. When equity is zero or negative the ratio has no useful meaning.',
  tags: [
    'd/e',
    'debt to equity',
    'leverage',
    'gearing',
    'solvency',
    'net debt',
    'balance sheet',
    'financial ratios',
    'how leveraged is a company',
  ],
  equation:
    'D/E = (short-term debt + long-term debt) ÷ equity\nnet D/E = (debt − cash) ÷ equity\ndebt to capital = debt ÷ (debt + equity)',
  inputs: {
    longDebt: amount('Long-term debt'),
    shortDebt: extra('Short-term debt'),
    equity: signed('Shareholders’ equity'),
    cash: extra('Cash and equivalents'),
  },
  outputs: {
    ratio: times('Debt-to-equity ratio'),
    netRatio: times('Net debt-to-equity ratio'),
    debt: money('Total debt'),
    netDebt: money('Net debt'),
    toCapital: pct('Debt as a share of capital'),
  },
  compute: ({ longDebt, shortDebt, equity, cash }) => {
    check(equity >= 0.01, 'Equity must be positive for this ratio to mean anything.', 'equity');
    const debt = longDebt + shortDebt;
    return {
      ratio: debt / equity,
      netRatio: (debt - cash) / equity,
      debt,
      netDebt: debt - cash,
      toCapital: (debt / (debt + equity)) * 100,
    };
  },
  examples: [
    {
      title: 'Moderately leveraged',
      inputs: { longDebt: 600000, shortDebt: 150000, equity: 500000, cash: 250000 },
      outputs: { ratio: 1.5, netRatio: 1, debt: 750000, toCapital: 60 },
    },
    {
      title: 'Net cash',
      inputs: { longDebt: 100000, equity: 1000000, cash: 300000, shortDebt: 0 },
      outputs: { ratio: 0.1, netRatio: -0.2 },
    },
  ],
  refusals: [{ inputs: { longDebt: 100, equity: -50 }, message: 'positive' }],
});
