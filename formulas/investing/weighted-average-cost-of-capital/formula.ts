import { check, defineFormula, f } from 'formulast';
import { ADVICE, amount, extra, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Weighted average cost of capital',
  summary: 'Blends the costs of equity and debt into one required return for a company.',
  about:
    'The weighted average cost of capital (WACC) is the return a company must earn to satisfy everyone who funds it, and the usual discount rate for a discounted cash flow valuation. Weight each source by its market value. Interest is often tax deductible, so the cost of debt is reduced by the marginal tax rate. Preferred dividends get no such reduction. Set the tax rate to zero if interest brings no tax saving.',
  tags: [
    'wacc',
    'cost of capital',
    'discount rate',
    'cost of equity',
    'cost of debt',
    'valuation',
    'dcf',
    'hurdle rate',
    'what discount rate to use',
  ],
  equation: 'WACC = E/V × Re + D/V × Rd × (1 − t) + P/V × Rp\nV = E + D + P',
  sources: [
    {
      title: 'Aswath Damodaran, cost of capital data and notes',
      url: 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/wacc.html',
    },
  ],
  caution: ADVICE,
  inputs: {
    equity: amount('Market value of equity'),
    costEquity: f.percent({ label: 'Cost of equity', min: 0, max: 100, step: 0.25 }),
    debt: amount('Market value of debt'),
    costDebt: f.percent({ label: 'Pre-tax cost of debt', min: 0, max: 100, step: 0.25 }),
    tax: f.percent({ label: 'Tax rate', min: 0, max: 100, default: 21 }),
    preferred: extra('Value of preferred stock', undefined, true),
    costPreferred: f.percent({
      label: 'Cost of preferred stock',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    wacc: pct('WACC'),
    capital: money('Total capital'),
    afterTax: pct('After-tax cost of debt'),
    parts: f.table({
      label: 'Contribution by source',
      columns: {
        source: f.text({ label: 'Source' }),
        weight: pct('Weight', 1),
        cost: pct('Cost'),
        adds: pct('Adds to WACC'),
      },
    }),
  },
  compute: (i) => {
    const capital = i.equity + i.debt + i.preferred;
    check(capital > 0, 'Enter a value for equity, debt, or preferred stock.', 'equity');
    const afterTax = i.costDebt * (1 - i.tax / 100);
    const row = (source: string, v: number, cost: number) => ({
      source,
      weight: (v / capital) * 100,
      cost,
      adds: (v / capital) * cost,
    });
    const parts = [row('Equity', i.equity, i.costEquity), row('Debt', i.debt, afterTax)];
    if (i.preferred > 0) parts.push(row('Preferred', i.preferred, i.costPreferred));
    return { wacc: parts.reduce((s, p) => s + p.adds, 0), capital, afterTax, parts };
  },
  examples: [
    {
      title: 'Typical company',
      inputs: { equity: 600000, costEquity: 10, debt: 400000, costDebt: 6, tax: 25 },
      outputs: {
        wacc: 7.8,
        capital: 1000000,
        afterTax: 4.5,
        parts: [
          { weight: 60, adds: 6 },
          { weight: 40, adds: 1.8 },
        ],
      },
    },
    {
      title: 'With preferred stock',
      inputs: {
        equity: 500,
        costEquity: 12,
        debt: 300,
        costDebt: 5,
        tax: 20,
        preferred: 200,
        costPreferred: 8,
      },
      outputs: { wacc: 8.8 },
    },
    {
      title: 'All equity',
      inputs: { equity: 1000, costEquity: 11, debt: 0, costDebt: 0, tax: 21 },
      outputs: { wacc: 11 },
    },
  ],
  refusals: [
    { inputs: { equity: 0, costEquity: 10, debt: 0, costDebt: 5 }, message: 'Enter a value' },
  ],
});
