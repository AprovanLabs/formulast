import { check, defineFormula, f } from 'formulast';
import { dollars, LEVERAGE, percent } from '../_shared/valuation-risk';

const short = (label: string, help?: string) => ({
  side: { short: help ? { label, help } : { label } },
});

export default defineFormula({
  title: 'Margin call price',
  summary:
    'Finds the share price that triggers a margin call and the cash needed to bring the account back in line.',
  about:
    'A margin call comes when your equity falls below the maintenance share of the position’s market value. For a purchase, equity is market value minus the loan. For a short sale, it is the cash in the account, sale proceeds plus your deposit, minus the cost of buying the shares back. In the US, Regulation T generally asks for 50% up front, and FINRA sets maintenance floors of 25% on long stock and generally 30% on short stock, with higher per-share minimums on cheap shorts. Brokers often require more. This treats the account as holding one position and leaves out interest, dividends, and fees. Brokers may sell without warning.',
  tags: [
    'margin call',
    'maintenance margin',
    'margin loan',
    'buying on margin',
    'short selling',
    'leverage',
    'regulation t',
    'when will i get a margin call',
  ],
  equation:
    'long: loan = shares × entry × (1 − initial)\ncall price = loan ÷ [shares × (1 − m)]\nequity = market value − loan\nshort: cash = shares × entry × (1 + initial)\ncall price = cash ÷ [shares × (1 + m)]\nequity = cash − market value\ndeposit = target × market value − equity\namount to close = deposit ÷ target\nsecurities to deposit (long) = deposit ÷ (1 − target)',
  sources: [
    {
      title: 'FINRA, Know What Triggers a Margin Call',
      url: 'https://www.finra.org/investors/insights/margin-calls',
    },
    {
      title: 'FINRA Rule 4210, Margin Requirements',
      url: 'https://www.finra.org/rules-guidance/rulebooks/finra-rules/4210',
    },
  ],
  caution: LEVERAGE,
  inputs: {
    side: f.choice({
      label: 'Position',
      default: 'long',
      options: { long: 'Bought on margin', short: 'Sold short' },
    }),
    shares: f.number({ label: 'Shares', unit: 'shares', min: 0.0001, max: 1e10 }),
    entry: f.money({
      label: 'Purchase price',
      min: 0.01,
      max: 1e8,
      follows: short('Short sale price'),
    }),
    initial: f.percent({
      label: 'Initial margin',
      min: 1,
      max: 99,
      default: 50,
      help: 'Share of the purchase you paid yourself.',
      follows: {
        side: {
          short: {
            max: 500,
            help: 'Cash you deposited, as a share of the sale proceeds.',
          },
        },
      },
    }),
    maintenance: f.percent({
      label: 'Maintenance margin',
      min: 1,
      max: 95,
      default: 25,
      help: 'Least equity allowed as a share of market value. Ask your broker.',
      follows: { side: { short: { default: 30, max: 300 } } },
    }),
    current: f.optional(
      f.money({
        label: 'Current share price',
        min: 0.01,
        max: 1e8,
        help: 'Leave empty to use the entry price.',
      }),
    ),
    target: f.optional(
      f.percent({
        label: 'Restore equity to',
        min: 1,
        max: 95,
        advanced: true,
        help: 'Leave empty to restore just to the maintenance level.',
        follows: { side: { short: { max: 500 } } },
      }),
    ),
  },
  outputs: {
    callPrice: dollars('Margin call price'),
    status: f.text({ label: 'Status' }),
    deposit: dollars('Cash needed to restore the account'),
    cushion: f.optional(
      percent('Fall to the call price', 2, 'How far the price can drop from here.'),
    ),
    rise: f.optional(
      percent('Rise to the call price', 2, 'How far the price can climb from here.'),
    ),
    equity: dollars('Account equity'),
    ratio: percent('Equity as a share of market value'),
    value: dollars('Market value of the position'),
    balance: f.money({ label: 'Margin loan', follows: short('Cash credit in the account') }),
    close: f.optional(
      f.money({
        label: 'Value of shares to sell instead',
        help: 'Selling this much and repaying the loan also meets the call.',
        follows: short(
          'Value of shares to buy back instead',
          'Covering this much of the short also meets the call.',
        ),
      }),
    ),
    securities: f.optional(
      dollars(
        'Value of securities to deposit instead',
        'Assumes the deposited securities carry the same requirement.',
      ),
    ),
  },
  compute: (i) => {
    const isShort = i.side === 'short';
    const m = i.maintenance / 100;
    const t = i.target === null ? m : i.target / 100;
    check(t >= m, 'The target must be at least the maintenance margin.', 'target');
    const cost = i.shares * i.entry;
    const own = (cost * i.initial) / 100;
    const balance = isShort ? cost + own : cost - own;
    const callPrice = balance / (i.shares * (isShort ? 1 + m : 1 - m));
    const now = i.current ?? i.entry;
    const value = i.shares * now;
    const equity = isShort ? balance - value : value - balance;
    const called = m * value - equity > 1e-10 * value;
    const deposit = called ? t * value - equity : 0;
    const room = ((isShort ? callPrice - now : now - callPrice) / now) * 100;
    return {
      callPrice,
      status:
        equity < 0
          ? 'Margin call, and the account owes more than it holds.'
          : called
            ? 'Below maintenance: a margin call is due.'
            : 'At or above the maintenance requirement.',
      deposit,
      cushion: called || isShort ? null : room,
      rise: called || !isShort ? null : room,
      equity,
      ratio: (equity / value) * 100,
      value,
      balance,
      close: equity > 0 ? deposit / t : null,
      securities: isShort ? null : deposit / (1 - t),
    };
  },
  examples: [
    {
      title: 'Stock bought on margin',
      inputs: { shares: 400, entry: 50, initial: 50, maintenance: 30, current: 42 },
      outputs: {
        callPrice: 35.71428571,
        deposit: 0,
        cushion: 14.96598639,
        equity: 6800,
        ratio: 40.47619048,
        value: 16800,
        balance: 10000,
      },
    },
    {
      title: 'Below the 25% FINRA minimum',
      inputs: { shares: 1000, entry: 100, current: 60 },
      outputs: {
        callPrice: 66.66666667,
        deposit: 5000,
        cushion: null,
        equity: 10000,
        ratio: 16.66666667,
        close: 20000,
        securities: 6666.666667,
      },
    },
    {
      title: 'Short sale gone wrong',
      inputs: { side: 'short', shares: 500, entry: 40, current: 50 },
      outputs: {
        callPrice: 46.15384615,
        deposit: 2500,
        equity: 5000,
        ratio: 20,
        balance: 30000,
        close: 8333.333333,
        securities: null,
      },
    },
    {
      title: 'Freshly opened short',
      inputs: { side: 'short', shares: 100, entry: 130 },
      outputs: { callPrice: 150, rise: 15.38461538, cushion: null, deposit: 0 },
    },
    {
      title: 'FINRA’s $6,000 call at 40%',
      inputs: { shares: 1000, entry: 120, maintenance: 40, current: 90 },
      outputs: { callPrice: 100, deposit: 6000, close: 15000, securities: 10000 },
    },
    {
      title: 'Restoring to 50%',
      inputs: { shares: 200, entry: 80, initial: 60, maintenance: 30, current: 44, target: 50 },
      outputs: { callPrice: 45.71428571, deposit: 2000, close: 4000, securities: 4000 },
    },
  ],
  refusals: [
    {
      inputs: { shares: 100, entry: 50, maintenance: 30, target: 20 },
      message: 'at least the maintenance',
    },
  ],
});
