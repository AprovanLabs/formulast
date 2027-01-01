import { check, defineFormula, f } from 'formulast';
import { money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Average cost basis',
  summary:
    'Tracks the average cost per share across purchases and sales, and the gain realized so far.',
  about:
    'The average cost method pools every purchase of one security. Buying fees are added to cost. Set one fee for all trades, or give any trade its own. A sale removes shares at the running average cost, leaves that average unchanged, and books the difference from the net proceeds as a realized gain. Enter trades in date order. Tax rules decide which method you may use; in the United States average cost is generally limited to mutual funds and dividend reinvestment plans. Wash sales and splits are not handled.',
  tags: [
    'cost basis',
    'average cost',
    'average share price',
    'averaging down',
    'realized gain',
    'stocks',
    'mutual fund',
    'what is my average share price',
  ],
  equation:
    'average cost = total cost ÷ shares held\nrealized gain = shares sold × price − fee − shares sold × average cost',
  sources: [
    {
      title: 'IRS Publication 550, Investment Income and Expenses',
      url: 'https://www.irs.gov/publications/p550',
    },
  ],
  caution:
    'A bookkeeping estimate. Confirm cost basis with your broker or a tax professional before filing.',
  inputs: {
    trades: f.table({
      label: 'Trades in date order',
      help: 'Leave a fee blank to use the default fee.',
      min: 1,
      max: 100,
      columns: {
        side: f.choice({ label: 'Side', default: 'buy', options: { buy: 'Buy', sell: 'Sell' } }),
        shares: f.number({ label: 'Shares', min: 0.0001, max: 1e10 }),
        price: f.money({ label: 'Price', min: 0, max: 1e8 }),
        fee: f.optional(f.money({ label: 'Fee', min: 0, max: 1e7 })),
      },
    }),
    current: f.optional(f.money({ label: 'Current price', min: 0, max: 1e8 })),
    fee: f.money({ label: 'Default fee per trade', min: 0, max: 1e7, default: 0 }),
  },
  outputs: {
    average: money('Average cost per share'),
    held: f.number({ label: 'Shares held' }),
    basis: money('Total cost basis'),
    realized: money('Realized gain'),
    unrealized: f.optional(money('Unrealized gain')),
    unrealizedPercent: f.optional(pct('Unrealized return')),
    ledger: f.table({
      label: 'Running ledger',
      columns: {
        trade: f.integer({ label: 'Trade' }),
        holding: f.number({ label: 'Shares held' }),
        cost: money('Avg cost'),
        gain: money('Realized'),
      },
    }),
  },
  // With nothing left, the realized gain is the result that matters.
  headline: { held: { 0: 'realized' } },
  compute: ({ trades, current, fee: usual }) => {
    let held = 0;
    let basis = 0;
    let realized = 0;
    const ledger = trades.map((t, i) => {
      const fee = t.fee ?? usual;
      let gain = 0;
      if (t.side === 'buy') {
        held += t.shares;
        basis += t.shares * t.price + fee;
      } else {
        check(
          t.shares <= held * (1 + 1e-12) + 1e-9,
          `Trade ${i + 1} sells more shares than are held at that point.`,
          'trades',
        );
        const out = t.shares >= held ? basis : (basis * t.shares) / held;
        gain = t.shares * t.price - fee - out;
        realized += gain;
        held -= t.shares;
        basis -= out;
        if (held < 1e-9) {
          held = 0;
          basis = 0;
        }
      }
      return { trade: i + 1, holding: held, cost: held > 0 ? basis / held : 0, gain };
    });
    const unrealized = current === null ? null : held * current - basis;
    return {
      average: held > 0 ? basis / held : 0,
      held,
      basis,
      realized,
      unrealized,
      unrealizedPercent: unrealized === null || basis <= 0 ? null : (unrealized / basis) * 100,
      ledger,
    };
  },
  examples: [
    {
      title: 'Buying in stages, then trimming',
      inputs: {
        trades: [
          { side: 'buy', shares: 100, price: 20 },
          { side: 'buy', shares: 50, price: 26 },
          { side: 'sell', shares: 60, price: 30 },
        ],
        current: 32,
        fee: 5,
      },
      outputs: {
        average: 22.06666667,
        held: 90,
        basis: 1986,
        realized: 471,
        unrealized: 894,
        unrealizedPercent: 45.01510574,
      },
    },
    {
      title: 'Averaging down',
      inputs: {
        trades: [
          { side: 'buy', shares: 10, price: 100 },
          { side: 'buy', shares: 30, price: 60 },
        ],
        current: null,
        fee: 0,
      },
      outputs: { average: 70, held: 40, basis: 2800, unrealized: null },
    },
    {
      title: 'A different fee on each trade',
      inputs: {
        trades: [
          { shares: 20, price: 50, fee: 10 },
          { shares: 30, price: 40 },
          { side: 'sell', shares: 25, price: 60, fee: 0 },
        ],
        fee: 5,
      },
      outputs: { average: 44.3, held: 25, basis: 1107.5, realized: 392.5 },
    },
    {
      title: 'Fully sold',
      inputs: {
        trades: [
          { side: 'buy', shares: 10, price: 50 },
          { side: 'sell', shares: 10, price: 45 },
        ],
        current: null,
        fee: 0,
      },
      outputs: { average: 0, held: 0, basis: 0, realized: -50 },
    },
  ],
  refusals: [
    {
      inputs: { trades: [{ side: 'sell', shares: 5, price: 10 }] },
      message: 'more shares',
    },
  ],
});
