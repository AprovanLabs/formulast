import { defineFormula, f } from 'formulast';
import { amount, extra, MAX, money, pct, signed } from '../_shared/fields';

export default defineFormula({
  title: 'EBITDA',
  summary: 'Builds EBITDA up from net income and reports the EBITDA margin.',
  about:
    'EBITDA is earnings before interest, taxes, depreciation, and amortization. Starting from net income, those four items are added back. It approximates operating cash earnings and is widely used in valuation and lending, but it is not defined by accounting standards and ignores capital spending and working capital. Use the adjustments field for one-off items to reach adjusted EBITDA, and enter a tax benefit as a negative tax.',
  tags: [
    'ebitda',
    'ebit',
    'adjusted ebitda',
    'ebitda margin',
    'operating profit',
    'earnings',
    'accounting',
    'valuation',
    'how to calculate ebitda',
  ],
  equation:
    'EBIT = net income + taxes + interest\nEBITDA = EBIT + depreciation + amortization\nEBITDA margin = EBITDA ÷ revenue × 100',
  inputs: {
    netIncome: signed('Net income'),
    interest: f.money({ label: 'Interest expense', min: -MAX, max: MAX, default: 0 }),
    taxes: f.money({ label: 'Income taxes', min: -MAX, max: MAX, default: 0 }),
    depreciation: amount('Depreciation'),
    amortization: extra('Amortization'),
    revenue: f.optional(f.money({ label: 'Revenue', min: 0.01, max: MAX })),
    adjustments: f.money({
      label: 'One-off adjustments',
      min: -MAX,
      max: MAX,
      default: 0,
      advanced: true,
      help: 'Positive to add back one-off costs.',
    }),
  },
  outputs: {
    ebitda: money('EBITDA'),
    margin: f.optional(pct('EBITDA margin')),
    ebit: money('EBIT'),
    ebitMargin: f.optional(pct('EBIT margin')),
    pretax: money('Pre-tax income'),
    adjusted: money('Adjusted EBITDA'),
  },
  compute: (i) => {
    const pretax = i.netIncome + i.taxes;
    const ebit = pretax + i.interest;
    const ebitda = ebit + i.depreciation + i.amortization;
    const m = (x: number) => (i.revenue === null ? null : (x / i.revenue) * 100);
    return {
      ebitda,
      margin: m(ebitda),
      ebit,
      ebitMargin: m(ebit),
      pretax,
      adjusted: ebitda + i.adjustments,
    };
  },
  examples: [
    {
      title: 'Mid-sized company',
      inputs: {
        netIncome: 1200000,
        interest: 300000,
        taxes: 400000,
        depreciation: 500000,
        amortization: 100000,
        revenue: 12500000,
        adjustments: 150000,
      },
      outputs: {
        ebitda: 2500000,
        margin: 20,
        ebit: 1900000,
        ebitMargin: 15.2,
        pretax: 1600000,
        adjusted: 2650000,
      },
    },
    {
      title: 'Loss with tax benefit',
      inputs: {
        netIncome: -500000,
        interest: 100000,
        taxes: -100000,
        depreciation: 200000,
        amortization: 0,
        revenue: null,
        adjustments: 0,
      },
      outputs: { ebitda: -300000, ebit: -500000, margin: null },
    },
  ],
});
