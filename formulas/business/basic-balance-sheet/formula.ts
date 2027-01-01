import { check, defineFormula, f } from 'formulast';
import { amount, MAX } from '../_shared/money';

const zero = (label: string, help?: string) =>
  f.money({ label, help, min: 0, max: MAX, default: 0 });

export default defineFormula({
  title: 'Basic balance sheet',
  summary: 'Totals assets and liabilities and works out the owners’ equity left over.',
  about:
    'A balance sheet lists what a business owns and owes on one date. Equity is whatever remains of the assets after every liability is paid, so the two sides always balance. Equipment is carried at cost less the depreciation recorded so far.',
  tags: [
    'balance sheet',
    'accounting',
    'assets',
    'liabilities',
    'equity',
    'net worth',
    'book value',
  ],
  equation: 'assets = liabilities + equity\nequity = total assets − total liabilities',
  inputs: {
    cash: amount('Cash'),
    receivables: zero('Accounts receivable'),
    inventory: zero('Inventory'),
    equipment: zero('Equipment at cost'),
    depreciation: zero('Accumulated depreciation'),
    payables: zero('Accounts payable'),
    shortDebt: zero('Short-term debt'),
    longDebt: zero('Long-term debt'),
  },
  outputs: {
    equity: f.money({ label: 'Owners’ equity' }),
    assets: f.money({ label: 'Total assets' }),
    liabilities: f.money({ label: 'Total liabilities' }),
    debtToEquity: f.optional(f.number({ label: 'Liabilities to equity', decimals: 2 })),
    statement: f.table({
      label: 'Statement',
      columns: {
        line: f.text({ label: 'Line' }),
        group: f.text({ label: 'Group' }),
        value: f.money({ label: 'Amount' }),
      },
    }),
  },
  compute: (i) => {
    check(
      i.depreciation <= i.equipment,
      'Depreciation cannot exceed the cost of the equipment.',
      'depreciation',
    );
    const assets = i.cash + i.receivables + i.inventory + i.equipment - i.depreciation;
    const liabilities = i.payables + i.shortDebt + i.longDebt;
    const equity = assets - liabilities;
    const row = (line: string, group: string, value: number) => ({ line, group, value });
    return {
      equity,
      assets,
      liabilities,
      debtToEquity: equity > 0 ? liabilities / equity : null,
      statement: [
        row('Cash', 'Assets', i.cash),
        row('Accounts receivable', 'Assets', i.receivables),
        row('Inventory', 'Assets', i.inventory),
        row('Equipment', 'Assets', i.equipment),
        row('Less depreciation', 'Assets', -i.depreciation),
        row('Accounts payable', 'Liabilities', i.payables),
        row('Short-term debt', 'Liabilities', i.shortDebt),
        row('Long-term debt', 'Liabilities', i.longDebt),
        row('Owners’ equity', 'Equity', equity),
      ],
    };
  },
  examples: [
    {
      title: 'Small manufacturer',
      inputs: {
        cash: 100000,
        receivables: 50000,
        inventory: 100000,
        equipment: 750000,
        depreciation: 30000,
        payables: 70000,
        shortDebt: 50000,
        longDebt: 350000,
      },
      outputs: { assets: 970000, liabilities: 470000, equity: 500000, debtToEquity: 0.94 },
    },
    {
      title: 'Underwater',
      inputs: { cash: 5000, longDebt: 20000 },
      outputs: { equity: -15000, debtToEquity: null },
    },
  ],
  refusals: [{ inputs: { cash: 0, equipment: 10, depreciation: 20 }, message: 'Depreciation' }],
});
