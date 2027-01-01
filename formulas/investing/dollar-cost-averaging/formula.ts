import { check, defineFormula, f, mean } from 'formulast';
import { ADVICE, money, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Dollar-cost averaging',
  summary:
    'Shows what investing a fixed amount each period would have earned over a series of prices.',
  about:
    'Dollar-cost averaging buys the same dollar amount on a schedule, so more shares are bought when prices are low. Enter the price on each purchase date. The holding is valued at the last price in the list, or at a separate price you give. For comparison, the lump-sum result invests the same total on the first date. Fractional shares are allowed and dividends and taxes are ignored.',
  tags: [
    'dca',
    'dollar cost averaging',
    'lump sum',
    'average cost',
    'recurring investment',
    'sip',
    'stocks',
    'crypto',
    'dca or lump sum',
  ],
  equation:
    'shares bought = (amount − fee) ÷ price\naverage cost = total invested ÷ total shares\nvalue = total shares × final price',
  caution: ADVICE,
  inputs: {
    amount: f.money({ label: 'Amount each period', min: 0.01, max: 1e10 }),
    prices: f.list({
      label: 'Price on each purchase date',
      help: 'Oldest first, without thousands separators.',
      of: f.money({ label: 'Price', min: 0.0001, max: 1e8 }),
      min: 2,
      max: 500,
    }),
    final: f.optional(
      f.money({
        label: 'Price to value at',
        min: 0.0001,
        max: 1e8,
        help: 'Leave blank to use the last price.',
      }),
    ),
    fee: f.money({ label: 'Fee per purchase', min: 0, max: 1e6, default: 0, advanced: true }),
  },
  outputs: {
    value: money('Final value'),
    invested: money('Total invested'),
    gain: money('Gain or loss'),
    gainPercent: pct('Return'),
    shares: num('Shares held', 4),
    averageCost: money('Average cost per share'),
    averagePrice: money('Average of the prices'),
    lumpSum: money('Value if invested all at once'),
    difference: money('Averaging minus lump sum'),
    history: f.table({
      label: 'Purchase history',
      max: 500,
      columns: {
        period: f.integer({ label: 'Purchase' }),
        bought: num('Shares bought', 4),
        paidIn: money('Invested'),
        worth: money('Value'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'history',
    x: 'period',
    y: ['worth', 'paidIn'],
    title: 'Value against money invested',
  },
  compute: ({ amount, prices, final, fee }) => {
    check(fee < amount, 'The fee must be smaller than the amount invested.', 'fee');
    let shares = 0;
    const history = prices.map((p, i) => {
      const bought = (amount - fee) / p;
      shares += bought;
      return { period: i + 1, bought, paidIn: amount * (i + 1), worth: shares * p };
    });
    const end = final ?? prices[prices.length - 1];
    const invested = amount * prices.length;
    const value = shares * end;
    const lumpSum = ((invested - fee) / prices[0]) * end;
    return {
      value,
      invested,
      gain: value - invested,
      gainPercent: (value / invested - 1) * 100,
      shares,
      averageCost: invested / shares,
      averagePrice: mean(prices),
      lumpSum,
      difference: value - lumpSum,
      history,
    };
  },
  examples: [
    {
      title: 'Monthly investing through a dip',
      inputs: { amount: 500, prices: [100, 92, 85, 88, 95, 104, 110, 107, 115, 120, 118, 125] },
      outputs: {
        value: 7254.992071,
        invested: 6000,
        gain: 1254.992071,
        gainPercent: 20.91653451,
        shares: 58.03993657,
        averageCost: 103.3770944,
        averagePrice: 104.9166667,
        lumpSum: 7500,
        difference: -245.0079294,
      },
    },
    {
      title: 'Round trip',
      inputs: { amount: 100, prices: [10, 5, 10] },
      outputs: { shares: 40, value: 400, averageCost: 7.5, lumpSum: 300 },
    },
    {
      title: 'With fees and a later price',
      inputs: { amount: 200, prices: [50, 55, 60, 52], final: 58, fee: 2 },
      outputs: {
        value: 850.7261538,
        invested: 800,
        gain: 50.72615385,
        gainPercent: 6.340769231,
        shares: 14.66769231,
        averageCost: 54.54164044,
        averagePrice: 54.25,
        lumpSum: 925.68,
        difference: -74.95384615,
      },
    },
  ],
  refusals: [{ inputs: { amount: 10, prices: [5, 6], fee: 10 }, message: 'fee' }],
});
