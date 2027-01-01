import { check, defineFormula, f, sum } from 'formulast';
import { ADVICE, MAX, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Portfolio rebalancing',
  summary: 'Works out how much of each holding to buy or sell to get back to target weights.',
  about:
    'As markets move, a portfolio drifts away from its intended mix. List each holding’s current value and target weight; targets must add up to 100%. You can add new cash or withdraw some. The buy-only mode avoids selling, and the taxes it can trigger, by directing new cash to the most underweight holdings first. It gets as close to the targets as the cash allows.',
  tags: [
    'rebalance',
    'asset allocation',
    'portfolio',
    'target weights',
    'drift',
    '60/40',
    'investing',
    'how to rebalance my portfolio',
  ],
  equation: 'total = Σ current values + new cash\ntradeᵢ = target weightᵢ × total − current valueᵢ',
  caution: ADVICE,
  inputs: {
    holdings: f.table({
      label: 'Holdings',
      min: 2,
      max: 30,
      columns: {
        name: f.text({ label: 'Holding', maxLength: 60, default: '' }),
        value: f.money({ label: 'Value', min: 0, max: MAX }),
        target: f.percent({ label: 'Target', min: 0, max: 100 }),
      },
    }),
    cash: f.money({
      label: 'Cash to add or withdraw',
      min: -MAX,
      max: MAX,
      default: 0,
      help: 'Use a negative number to withdraw.',
      follows: {
        mode: {
          buyOnly: {
            label: 'Cash to add',
            help: 'Buy-only rebalancing invests this cash without selling.',
          },
        },
      },
    }),
    mode: f.choice({
      label: 'Method',
      default: 'full',
      options: { full: 'Buy and sell', buyOnly: 'Buy only with new cash' },
    }),
  },
  outputs: {
    total: money('Portfolio after rebalancing'),
    bought: money('Total to buy'),
    sold: money('Total to sell'),
    driftBefore: pct('Largest drift before', 2),
    driftAfter: pct('Largest drift after', 2),
    trades: f.table({
      label: 'Trades',
      columns: {
        name: f.text({ label: 'Holding' }),
        before: pct('Now', 1),
        goal: pct('Target', 1),
        trade: money('Buy (+) or sell (−)'),
        after: pct('After', 1),
      },
    }),
  },
  compute: ({ holdings, cash, mode }) => {
    const weight = sum(holdings.map((h) => h.target));
    check(
      Math.abs(weight - 100) < 0.01,
      `Target weights add up to ${Number(weight.toFixed(2))}%. Make them total 100%.`,
      'holdings',
    );
    const now = sum(holdings.map((h) => h.value));
    const total = now + cash;
    check(
      total > 0,
      now > 0
        ? 'The withdrawal must be smaller than the portfolio.'
        : 'Enter holding values or cash to add.',
      now > 0 ? 'cash' : 'holdings',
    );
    const w = holdings.map((h) => h.target / weight);
    let trades: number[];
    if (mode === 'full') trades = holdings.map((h, i) => w[i] * total - h.value);
    else {
      check(cash > 0, 'Buy-only rebalancing needs cash to add.', 'cash');
      // Fill the holdings furthest below target up to one common level of value ÷ weight.
      const order = holdings
        .map((h, i) => ({ v: h.value, w: w[i] }))
        .filter((h) => h.w > 0)
        .sort((a, b) => a.v / a.w - b.v / b.w);
      let v = 0;
      let ws = 0;
      let level = 0;
      for (const h of order) {
        if (ws > 0 && h.v / h.w >= level) break;
        v += h.v;
        ws += h.w;
        level = (v + cash) / ws;
      }
      trades = holdings.map((h, i) => Math.max(0, level * w[i] - h.value));
    }
    const rows = holdings.map((h, i) => ({
      name: h.name.trim() || `Holding ${i + 1}`,
      before: now > 0 ? (h.value / now) * 100 : 0,
      goal: w[i] * 100,
      trade: trades[i],
      after: ((h.value + trades[i]) / total) * 100,
    }));
    return {
      total,
      bought: sum(trades.filter((t) => t > 0)),
      sold: -sum(trades.filter((t) => t < 0)),
      driftBefore: Math.max(...rows.map((r) => Math.abs(r.before - r.goal))),
      driftAfter: Math.max(...rows.map((r) => Math.abs(r.after - r.goal))),
      trades: rows,
    };
  },
  examples: [
    {
      title: 'Three-fund portfolio',
      inputs: {
        holdings: [
          { name: 'US stocks', value: 42000, target: 50 },
          { name: 'Intl stocks', value: 14000, target: 20 },
          { name: 'Bonds', value: 14000, target: 30 },
        ],
        cash: 5000,
      },
      outputs: {
        total: 75000,
        bought: 9500,
        sold: 4500,
        driftBefore: 10,
        driftAfter: 0,
        trades: [{ trade: -4500 }, { trade: 1000 }, { trade: 8500 }],
      },
    },
    {
      title: 'Buy only',
      inputs: {
        holdings: [
          { name: 'Stocks', value: 7000, target: 60 },
          { name: 'Bonds', value: 3000, target: 40 },
        ],
        cash: 1000,
        mode: 'buyOnly',
      },
      outputs: {
        bought: 1000,
        sold: 0,
        driftAfter: 3.636363636,
        trades: [{ trade: 0 }, { trade: 1000 }],
      },
    },
    {
      title: 'Buy only, spread across two',
      inputs: {
        holdings: [
          { name: 'A', value: 6000, target: 40 },
          { name: 'B', value: 1000, target: 30 },
          { name: 'C', value: 2000, target: 30 },
        ],
        cash: 3000,
        mode: 'buyOnly',
      },
      outputs: { trades: [{ trade: 0 }, { trade: 2000 }, { trade: 1000 }] },
    },
    {
      title: 'Withdrawal',
      inputs: {
        holdings: [
          { name: 'Stocks', value: 60000, target: 60 },
          { name: 'Bonds', value: 40000, target: 40 },
        ],
        cash: -10000,
      },
      outputs: { total: 90000, sold: 10000, trades: [{ trade: -6000 }, { trade: -4000 }] },
    },
  ],
  refusals: [
    {
      inputs: {
        holdings: [
          { name: 'A', value: 1, target: 50 },
          { name: 'B', value: 1, target: 40 },
        ],
      },
      message: '90%',
    },
  ],
});
