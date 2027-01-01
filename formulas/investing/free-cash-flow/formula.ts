import { defineFormula, f } from 'formulast';
import {
  cash,
  dollars,
  ESTIMATE,
  LIMIT,
  maybe,
  need,
  percent,
  zero,
} from '../_shared/valuation-risk';

const accrual = { basis: ['ebit', 'netIncome'] };

export default defineFormula({
  title: 'Free cash flow',
  summary:
    'Works out free cash flow to the firm and to equity from a company’s results, with the yield on each.',
  about:
    'Free cash flow to the firm (FCFF) is the cash operations produce for lenders and shareholders together after reinvestment. Free cash flow to equity (FCFE) is what remains for shareholders after interest and net borrowing. Start from operating income, net income, or cash from operations, using one year of figures. Starting from cash from operations assumes interest was paid inside that figure, as under US GAAP. The same tax rate applies to losses and interest, which assumes they save tax in full; set it to 0 if they do not. Yields divide FCFE by market capitalization and FCFF by enterprise value. One year of heavy spending or borrowing can distort both.',
  tags: [
    'fcf',
    'fcff',
    'fcfe',
    'free cash flow yield',
    'unlevered free cash flow',
    'levered free cash flow',
    'valuation',
    'cash flow',
    'how much cash does it generate',
  ],
  equation:
    'FCFF = EBIT × (1 − t) + D&A − capex − ΔNWC\nFCFF = net income + D&A + interest × (1 − t) − capex − ΔNWC\nFCFF = cash from operations + interest × (1 − t) − capex\nFCFE = FCFF − interest × (1 − t) + net borrowing\nFCFE yield = FCFE ÷ market cap\nFCFF yield = FCFF ÷ enterprise value',
  sources: [
    {
      title: 'CFA Institute, Free Cash Flow Valuation',
      url: 'https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/free-cash-flow-valuation',
    },
    {
      title: 'Aswath Damodaran, Investment Valuation, ch. 15: Firm Valuation',
      url: 'https://pages.stern.nyu.edu/~adamodar/pdfiles/valn2ed/ch15.pdf',
    },
  ],
  caution: ESTIMATE,
  inputs: {
    basis: f.choice({
      label: 'Start from',
      default: 'ebit',
      options: {
        ebit: 'Operating income (EBIT)',
        netIncome: 'Net income',
        operations: 'Cash from operations',
      },
    }),
    earnings: f.money({
      label: 'Operating income (EBIT)',
      min: -LIMIT,
      max: LIMIT,
      follows: {
        basis: {
          netIncome: { label: 'Net income' },
          operations: { label: 'Cash from operations' },
        },
      },
    }),
    tax: f.percent({ label: 'Tax rate', min: 0, max: 80, step: 1 }),
    depreciation: maybe('Depreciation and amortization', -LIMIT, {
      when: accrual,
      help: 'Include other noncash charges. Enter 0 if there are none.',
    }),
    capex: cash('Capital expenditure', -LIMIT, {
      help: 'Spending on fixed assets, net of any proceeds from selling them.',
    }),
    workingCapital: zero('Increase in working capital', -LIMIT, {
      when: accrual,
      help: 'Change in noncash working capital. Enter a decrease as a negative number.',
    }),
    interest: zero('Interest expense'),
    borrowing: zero('Net borrowing', -LIMIT, {
      help: 'New debt issued minus debt repaid. Net repayment is negative.',
    }),
    marketCap: maybe('Market capitalization', 1, { help: 'Optional, for the FCFE yield.' }),
    enterprise: maybe('Enterprise value', 1, { help: 'Optional, for the FCFF yield.' }),
  },
  outputs: {
    fcff: dollars('Free cash flow to the firm (FCFF)'),
    fcfe: dollars('Free cash flow to equity (FCFE)'),
    equityYield: f.optional(percent('FCFE yield on market cap')),
    firmYield: f.optional(percent('FCFF yield on enterprise value')),
    nopat: f.optional(dollars('After-tax operating income')),
    reinvestment: f.optional(
      dollars(
        'Net reinvestment',
        'Capital expenditure minus depreciation, plus the rise in working capital.',
      ),
    ),
    simple: f.optional(dollars('Cash from operations minus capex')),
    afterTaxInterest: dollars('After-tax interest'),
  },
  compute: (i) => {
    const keep = 1 - i.tax / 100;
    const afterTaxInterest = i.interest * keep;
    let fcff: number;
    let reinvestment: number | null = null;
    if (i.basis === 'operations') fcff = i.earnings + afterTaxInterest - i.capex;
    else {
      const dep = need(i.depreciation, 'depreciation', 'depreciation and amortization, or 0');
      reinvestment = i.capex - dep + i.workingCapital;
      const before = i.basis === 'ebit' ? i.earnings * keep : i.earnings + afterTaxInterest;
      fcff = before - reinvestment;
    }
    const fcfe = fcff - afterTaxInterest + i.borrowing;
    return {
      fcff,
      fcfe,
      equityYield: i.marketCap === null ? null : (fcfe / i.marketCap) * 100,
      firmYield: i.enterprise === null ? null : (fcff / i.enterprise) * 100,
      nopat: i.basis === 'ebit' ? i.earnings * keep : null,
      reinvestment,
      simple: i.basis === 'operations' ? i.earnings - i.capex : null,
      afterTaxInterest,
    };
  },
  examples: [
    {
      title: 'From operating income',
      inputs: {
        earnings: 800000,
        tax: 25,
        depreciation: 200000,
        capex: 300000,
        workingCapital: 50000,
        interest: 100000,
        borrowing: 40000,
        marketCap: 6000000,
        enterprise: 7500000,
      },
      outputs: {
        fcff: 450000,
        fcfe: 415000,
        equityYield: 6.916666667,
        firmYield: 6,
        nopat: 600000,
        reinvestment: 150000,
        afterTaxInterest: 75000,
      },
    },
    {
      title: 'From net income, paying down debt',
      inputs: {
        basis: 'netIncome',
        earnings: 240000,
        tax: 30,
        depreciation: 90000,
        capex: 150000,
        workingCapital: -20000,
        interest: 60000,
        borrowing: -50000,
        marketCap: 4000000,
      },
      outputs: {
        fcff: 242000,
        fcfe: 150000,
        equityYield: 3.75,
        firmYield: null,
        nopat: null,
        reinvestment: 40000,
        afterTaxInterest: 42000,
      },
    },
    {
      title: 'From the cash flow statement',
      inputs: {
        basis: 'operations',
        earnings: 520000,
        tax: 21,
        capex: 180000,
        interest: 80000,
        borrowing: 100000,
        marketCap: 5000000,
        enterprise: 7000000,
      },
      outputs: {
        fcff: 403200,
        fcfe: 440000,
        equityYield: 8.8,
        firmYield: 5.76,
        simple: 340000,
        reinvestment: null,
        afterTaxInterest: 63200,
      },
    },
    {
      title: 'Operating loss funded with debt',
      inputs: {
        earnings: -200000,
        tax: 0,
        depreciation: 50000,
        capex: 100000,
        interest: 20000,
        borrowing: 300000,
      },
      outputs: { fcff: -250000, fcfe: 30000, nopat: -200000, reinvestment: 50000 },
    },
  ],
  refusals: [{ inputs: { earnings: 100000, tax: 25, capex: 20000 }, message: 'depreciation' }],
});
