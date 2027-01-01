import { check, defineFormula, f } from 'formulast';
import { ADVICE, money, pct, times } from '../_shared/fields';

export default defineFormula({
  title: 'Position size',
  summary:
    'Works out how many shares to trade so that hitting the stop loses a set share of the account.',
  about:
    'Fixed-fractional sizing risks the same percentage of an account on every trade. The distance from entry to stop sets the loss per share, and that sets the number of shares. A stop below the entry is read as a long trade and a stop above it as a short. Shares are rounded down and capped by the largest position you allow. Gaps and slippage can make the real loss larger than planned.',
  tags: [
    'position sizing',
    'risk management',
    'stop loss',
    'trading',
    'risk reward',
    'shares to buy',
    'r multiple',
    'how many shares should i buy',
  ],
  equation:
    'risk budget = account × risk %\nshares = floor(risk budget ÷ |entry − stop|)\nreward to risk = |target − entry| ÷ |entry − stop|',
  caution: ADVICE,
  inputs: {
    account: f.money({ label: 'Account size', min: 1, max: 1e11 }),
    risk: f.percent({ label: 'Risk per trade', min: 0.01, max: 100, step: 0.25, default: 1 }),
    entry: f.money({ label: 'Entry price', min: 0.0001, max: 1e8 }),
    stop: f.money({ label: 'Stop-loss price', min: 0, max: 1e8 }),
    target: f.optional(f.money({ label: 'Profit target', min: 0, max: 1e8 })),
    cap: f.percent({
      label: 'Largest position, share of account',
      min: 1,
      max: 1000,
      default: 100,
      advanced: true,
      help: 'Above 100% allows leverage.',
    }),
    fractional: f.boolean({ label: 'Allow fractional shares', default: false, advanced: true }),
  },
  outputs: {
    shares: f.number({ label: 'Shares or units' }),
    direction: f.text({ label: 'Direction' }),
    size: money('Position value'),
    weight: pct('Share of account', 1),
    atRisk: money('Loss at the stop'),
    perShare: money('Risk per share'),
    reward: f.optional(money('Profit at the target')),
    ratio: f.optional(times('Reward to risk')),
    note: f.text({ label: 'Limited by' }),
  },
  compute: ({ account, risk, entry, stop, target, cap, fractional }) => {
    check(stop !== entry, 'The stop must differ from the entry price.', 'stop');
    const dir = stop < entry ? 1 : -1;
    if (target !== null)
      check(
        (target - entry) * dir > 0,
        dir > 0
          ? 'For a long trade the target must be above the entry.'
          : 'For a short trade the target must be below the entry.',
        'target',
      );
    const perShare = Math.abs(entry - stop);
    const byRisk = (account * risk) / 100 / perShare;
    const byCap = (account * cap) / 100 / entry;
    const raw = Math.min(byRisk, byCap);
    const shares = fractional ? raw : Math.floor(raw + 1e-9);
    const move = target === null ? null : Math.abs(target - entry);
    return {
      shares,
      direction: dir > 0 ? 'Long' : 'Short',
      size: shares * entry,
      weight: ((shares * entry) / account) * 100,
      atRisk: shares * perShare,
      perShare,
      reward: move === null ? null : shares * move,
      ratio: move === null ? null : move / perShare,
      note: byCap < byRisk ? 'The position cap' : 'The risk budget',
    };
  },
  examples: [
    {
      title: 'One percent risk on a stock',
      inputs: { account: 25000, risk: 1, entry: 50, stop: 47.5, target: 57.5 },
      outputs: {
        shares: 100,
        size: 5000,
        weight: 20,
        atRisk: 250,
        reward: 750,
        ratio: 3,
        direction: 'Long',
      },
    },
    {
      title: 'Short trade',
      inputs: { account: 10000, risk: 2, entry: 80, stop: 83, target: 74 },
      outputs: { shares: 66, atRisk: 198, reward: 396, ratio: 2, direction: 'Short' },
    },
    {
      title: 'Capped by account size',
      inputs: { account: 10000, risk: 2, entry: 100, stop: 99.5, target: null },
      outputs: { shares: 100, atRisk: 50, note: 'The position cap', ratio: null },
    },
    {
      title: 'Fractional units',
      inputs: { account: 5000, risk: 1, entry: 60000, stop: 56000, fractional: true, target: null },
      outputs: { shares: 0.0125 },
    },
    {
      title: 'A very small fraction',
      inputs: {
        account: 2000,
        risk: 1,
        entry: 100000,
        stop: 95000,
        fractional: true,
        target: null,
      },
      outputs: { shares: 0.004, size: 400, atRisk: 20 },
    },
  ],
  refusals: [
    { inputs: { account: 1000, entry: 10, stop: 10 }, message: 'differ' },
    { inputs: { account: 1000, entry: 10, stop: 9, target: 8 }, message: 'above the entry' },
  ],
});
