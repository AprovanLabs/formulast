import { check, defineFormula, f } from 'formulast';
import { cash, dollars, ESTIMATE, LIMIT, maybe, percent, remark } from '../_shared/valuation-risk';

export default defineFormula({
  title: 'Return on invested capital',
  summary:
    'Measures the after-tax return a business earns on its capital and how far that beats its cost of capital.',
  about:
    'Return on invested capital (ROIC) divides net operating profit after tax (NOPAT) by the book value of the debt and equity tied up in operations. Cash is taken out because its interest sits outside operating income. Damodaran uses capital at the start of the year; add a second balance to use an average. A positive spread over the cost of capital means the business earned more than its investors require, and economic profit states that gap in money. Write-offs, buybacks, and expensed research can shrink book capital and inflate the ratio. A loss is reduced by the tax rate, which assumes it saves tax; set the rate to 0 if it does not.',
  tags: [
    'roic',
    'roc',
    'return on capital',
    'nopat',
    'invested capital',
    'economic profit',
    'economic value added',
    'wacc',
    'profitability',
    'does it earn its cost of capital',
  ],
  equation:
    'NOPAT = EBIT × (1 − t)\ninvested capital = book equity + debt − cash\nROIC = NOPAT ÷ invested capital\nspread = ROIC − WACC\neconomic profit = NOPAT − WACC × invested capital',
  sources: [
    {
      title:
        'Aswath Damodaran, Return on Capital (ROC), Return on Invested Capital (ROIC) and Return on Equity (ROE) (2007)',
      url: 'https://pages.stern.nyu.edu/~adamodar/pdfiles/papers/returnmeasures.pdf',
    },
  ],
  caution: ESTIMATE,
  inputs: {
    ebit: cash('Operating income (EBIT)', -LIMIT, { help: 'For a full year.' }),
    tax: f.percent({ label: 'Tax rate', min: 0, max: 80, step: 1 }),
    equity: cash('Book value of equity', -LIMIT, {
      help: 'From the balance sheet. Include preferred stock and minority interest.',
    }),
    debt: cash('Interest-bearing debt', 0, {
      help: 'Short-term and long-term borrowings.',
    }),
    cash: cash('Cash and equivalents'),
    wacc: f.optional(
      f.percent({
        label: 'Cost of capital (WACC)',
        min: 0,
        max: 100,
        step: 0.25,
        help: 'Optional, for the spread and economic profit.',
      }),
    ),
    otherCapital: maybe('Invested capital at the other year end', -LIMIT, {
      advanced: true,
      help: 'Optional. When given, ROIC uses the average of the two balances.',
    }),
  },
  outputs: {
    roic: percent('Return on invested capital'),
    nopat: dollars('NOPAT'),
    capital: dollars('Invested capital'),
    spread: f.optional(
      f.number({ label: 'Spread over cost of capital', unit: 'points', decimals: 2 }),
    ),
    profit: f.optional(dollars('Economic profit')),
    charge: f.optional(dollars('Capital charge', 'Cost of capital times invested capital.')),
    note: remark('Reading'),
  },
  compute: (i) => {
    const nopat = i.ebit * (1 - i.tax / 100);
    const balance = i.equity + i.debt - i.cash;
    const capital = i.otherCapital === null ? balance : (balance + i.otherCapital) / 2;
    check(
      capital > 0,
      'Invested capital must be above zero for ROIC to mean anything. Check equity, debt, and cash.',
      'equity',
    );
    const roic = (nopat / capital) * 100;
    const charge = i.wacc === null ? null : (i.wacc / 100) * capital;
    const profit = charge === null ? null : nopat - charge;
    return {
      roic,
      nopat,
      capital,
      spread: i.wacc === null ? null : roic - i.wacc,
      profit,
      charge,
      note:
        profit === null
          ? null
          : profit > 1e-9 * capital
            ? 'Earns more than its cost of capital.'
            : profit < -1e-9 * capital
              ? 'Earns less than its cost of capital.'
              : 'Earns exactly its cost of capital.',
    };
  },
  examples: [
    {
      title: 'Profitable manufacturer',
      inputs: {
        ebit: 1200000,
        tax: 25,
        equity: 4000000,
        debt: 2500000,
        cash: 500000,
        wacc: 9,
      },
      outputs: {
        roic: 15,
        nopat: 900000,
        capital: 6000000,
        spread: 6,
        profit: 360000,
        charge: 540000,
      },
    },
    {
      title: 'Without a cost of capital',
      inputs: { ebit: 100000000, tax: 40, equity: 300000000, debt: 250000000, cash: 50000000 },
      outputs: { roic: 12, nopat: 60000000, capital: 500000000, spread: null, profit: null },
    },
    {
      title: 'Average capital over the year',
      inputs: {
        ebit: 500000,
        tax: 20,
        equity: 3000000,
        debt: 1000000,
        cash: 400000,
        wacc: 8,
        otherCapital: 3200000,
      },
      outputs: {
        roic: 11.76470588,
        nopat: 400000,
        capital: 3400000,
        spread: 3.764705882,
        profit: 128000,
        charge: 272000,
      },
    },
    {
      title: 'Operating loss',
      inputs: { ebit: -150000, tax: 0, equity: 2000000, debt: 1000000, cash: 0, wacc: 10 },
      outputs: { roic: -5, spread: -15, profit: -450000 },
    },
  ],
  refusals: [
    {
      inputs: { ebit: 100000, tax: 25, equity: -500000, debt: 300000, cash: 100000 },
      message: 'above zero',
    },
  ],
});
