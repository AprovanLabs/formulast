import { defineFormula, f } from 'formulast';
import { amount, extra, INVEST, MAX, money, pct } from '../_shared/money';

export default defineFormula({
  title: 'Cash-on-cash return',
  summary: 'Measures the yearly pre-tax cash a property returns on the cash you put into it.',
  about:
    'Cash-on-cash return looks only at your own money in a deal. Divide a year of cash flow after mortgage payments by everything you paid up front: down payment, closing costs, and initial repairs. Unlike the cap rate it reflects financing. It ignores appreciation, loan paydown, and taxes, and it describes a single year.',
  tags: [
    'cash on cash',
    'cash on cash return',
    'coc',
    'rental property',
    'real estate investing',
    'cash flow',
    'roi',
    'what is my cash on cash return',
  ],
  equation:
    'cash flow = net operating income − debt service\ncash invested = down payment + closing costs + repairs\ncash-on-cash return = cash flow ÷ cash invested',
  caution: INVEST,
  inputs: {
    noi: f.money({ label: 'Net operating income per year', min: -MAX, max: MAX }),
    debtService: extra('Mortgage payments per year'),
    down: amount('Down payment'),
    closing: extra('Closing costs'),
    repairs: extra('Upfront repairs'),
  },
  outputs: {
    coc: pct('Cash-on-cash return'),
    cashFlow: money('Annual cash flow'),
    monthly: money('Monthly cash flow'),
    invested: money('Total cash invested'),
    payback: f.optional(
      f.number({ label: 'Time to earn back your cash', unit: 'years', decimals: 1 }),
    ),
  },
  compute: ({ noi, debtService, down, closing, repairs }) => {
    const cashFlow = noi - debtService;
    const invested = down + closing + repairs;
    return {
      coc: (cashFlow / invested) * 100,
      cashFlow,
      monthly: cashFlow / 12,
      invested,
      payback: cashFlow >= 0.01 ? invested / cashFlow : null,
    };
  },
  examples: [
    {
      title: 'Financed duplex',
      inputs: { noi: 30000, debtService: 22000, down: 80000, closing: 8000, repairs: 12000 },
      outputs: { coc: 8, cashFlow: 8000, invested: 100000, payback: 12.5 },
    },
    {
      title: 'Negative cash flow',
      inputs: { noi: 15000, debtService: 18000, down: 60000 },
      outputs: { coc: -5, monthly: -250, payback: null },
    },
  ],
});
