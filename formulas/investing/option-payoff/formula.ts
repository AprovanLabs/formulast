import { check, defineFormula, f, formatValue, steps, sum } from 'formulast';
import { ADVICE, money } from '../_shared/fields';

interface Leg {
  kind: 'call' | 'put' | 'stock';
  side: 'long' | 'short';
  strike: number;
  premium: number;
  quantity: number;
}

const MONEY = f.money({ label: 'Amount' }).spec;

const payoff = (legs: Leg[], s: number, mult: number) =>
  sum(
    legs.map((l) => {
      const sign = l.side === 'long' ? 1 : -1;
      const inner =
        l.kind === 'stock' ? s : Math.max(0, l.kind === 'call' ? s - l.strike : l.strike - s);
      return sign * (inner - l.premium) * l.quantity * mult;
    }),
  );

export default defineFormula({
  title: 'Option payoff at expiry',
  summary:
    'Charts the profit or loss at expiry of calls, puts, spreads, and other option strategies.',
  about:
    'Build any strategy from one or more legs. For each option, enter its strike and the premium paid or received per share. For a stock leg, put the purchase price in the premium column and count quantity in lots of the contract size; the strike is ignored. The result is profit at expiry, before commissions, and assumes every option expires on the same date. Uncovered short calls and short stock have no upper limit on losses.',
  tags: [
    'options',
    'payoff diagram',
    'profit loss',
    'call spread',
    'put spread',
    'straddle',
    'iron condor',
    'covered call',
    'breakeven',
    'butterfly',
  ],
  equation:
    'call payoff = max(S − K, 0) − premium\nput payoff = max(K − S, 0) − premium\nstock payoff = S − purchase price\nshort legs reverse the sign; totals scale by quantity × contract size',
  caution: ADVICE,
  inputs: {
    legs: f.table({
      label: 'Legs',
      min: 1,
      max: 8,
      columns: {
        kind: f.choice({ label: 'Type', options: { call: 'Call', put: 'Put', stock: 'Stock' } }),
        side: f.choice({ label: 'Side', options: { long: 'Buy', short: 'Sell' } }),
        strike: f.money({ label: 'Strike', min: 0, max: 1e7 }),
        premium: f.money({ label: 'Premium', min: 0, max: 1e7 }),
        quantity: f.number({ label: 'Qty', min: 0.01, max: 1e5 }),
      },
    }),
    target: f.money({ label: 'Underlying price at expiry', min: 0, max: 1e8 }),
    multiplier: f.integer({
      label: 'Shares per contract',
      min: 1,
      max: 10000,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    profit: money('Profit at the chosen price'),
    maxProfit: f.text({ label: 'Maximum profit' }),
    maxLoss: f.text({ label: 'Maximum loss' }),
    breakevens: f.text({ label: 'Breakeven prices' }),
    netCost: money('Net cost to open', 'Negative when you receive a credit.'),
    curve: f.table({
      label: 'Payoff table',
      columns: { underlying: money('Price at expiry'), result: money('Profit') },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'underlying',
    y: ['result'],
    title: 'Profit or loss at expiry',
  },
  compute: ({ legs, target, multiplier }) => {
    for (const l of legs)
      check(l.kind === 'stock' || l.strike > 0, 'Give every option a strike above zero.', 'legs');
    const at = (s: number) => payoff(legs, s, multiplier);
    const knots = [
      ...new Set([0, ...legs.filter((l) => l.kind !== 'stock').map((l) => l.strike)]),
    ].sort((a, b) => a - b);
    const vals = knots.map(at);
    const slope = sum(
      legs.map((l) =>
        l.kind === 'put' ? 0 : (l.side === 'long' ? 1 : -1) * l.quantity * multiplier,
      ),
    );
    const scale = Math.max(1, ...vals.map(Math.abs));
    const eps = scale * 1e-10;
    const flat = Math.abs(slope) < 1e-9;
    const top = knots[knots.length - 1];
    const last = vals[vals.length - 1];
    const cross: number[] = [];
    for (let i = 1; i < knots.length; i++) {
      const [a, b] = [vals[i - 1], vals[i]];
      if ((a < -eps && b > eps) || (a > eps && b < -eps))
        cross.push(knots[i - 1] + ((knots[i] - knots[i - 1]) * a) / (a - b));
      else if (Math.abs(b) <= eps && Math.abs(a) > eps) cross.push(knots[i]);
      else if (Math.abs(a) <= eps && Math.abs(b) > eps && i > 1 && !cross.includes(knots[i - 1]))
        cross.push(knots[i - 1]);
    }
    if (!flat) {
      if ((last < -eps && slope > 0) || (last > eps && slope < 0)) cross.push(top - last / slope);
      else if (Math.abs(last) <= eps && top > 0 && !cross.includes(top)) cross.push(top);
    }
    const fmt = (v: number) => formatValue(MONEY, v);
    const best = Math.max(...vals);
    const worst = Math.min(...vals);
    const marks = [
      ...knots.slice(1),
      ...cross,
      ...legs.filter((l) => l.kind === 'stock' && l.premium > 0).map((l) => l.premium),
    ];
    if (target > 0) marks.push(target);
    const lo = marks.length ? Math.min(...marks) : 0;
    const hi = marks.length ? Math.max(...marks) : 100;
    const pad = Math.max((hi - lo) * 0.3, hi * 0.15);
    const from = Math.max(0, lo - pad);
    const to = hi + pad;
    const xs = [
      ...new Set([...steps(from, to, 41), ...marks.filter((x) => x >= from && x <= to)]),
    ].sort((a, b) => a - b);
    return {
      profit: at(target),
      maxProfit: !flat && slope > 0 ? 'Unlimited' : best > eps ? fmt(best) : 'None',
      maxLoss: !flat && slope < 0 ? 'Unlimited' : worst < -eps ? fmt(worst) : 'None',
      breakevens: cross.length ? cross.map(fmt).join(', ') : 'None',
      netCost: sum(
        legs.map((l) => (l.side === 'long' ? 1 : -1) * l.premium * l.quantity * multiplier),
      ),
      curve: xs.map((x) => ({ underlying: x, result: at(x) })),
    };
  },
  examples: [
    {
      title: 'Bull call spread',
      inputs: {
        legs: [
          { kind: 'call', side: 'long', strike: 100, premium: 6, quantity: 1 },
          { kind: 'call', side: 'short', strike: 110, premium: 2, quantity: 1 },
        ],
        target: 108,
      },
      outputs: {
        profit: 400,
        maxProfit: '$600.00',
        maxLoss: '-$400.00',
        breakevens: '$104.00',
        netCost: 400,
      },
    },
    {
      title: 'Long call',
      inputs: {
        legs: [{ kind: 'call', side: 'long', strike: 50, premium: 3, quantity: 2 }],
        target: 60,
      },
      outputs: { profit: 1400, maxProfit: 'Unlimited', maxLoss: '-$600.00', breakevens: '$53.00' },
    },
    {
      title: 'Long put',
      inputs: {
        legs: [{ kind: 'put', side: 'long', strike: 40, premium: 2.5, quantity: 1 }],
        target: 30,
      },
      outputs: { profit: 750, maxProfit: '$3,750.00', maxLoss: '-$250.00', breakevens: '$37.50' },
    },
    {
      title: 'Long straddle',
      inputs: {
        legs: [
          { kind: 'call', side: 'long', strike: 100, premium: 5, quantity: 1 },
          { kind: 'put', side: 'long', strike: 100, premium: 4, quantity: 1 },
        ],
        target: 100,
      },
      outputs: { profit: -900, breakevens: '$91.00, $109.00' },
    },
    {
      title: 'Covered call',
      inputs: {
        legs: [
          { kind: 'stock', side: 'long', strike: 0, premium: 50, quantity: 1 },
          { kind: 'call', side: 'short', strike: 55, premium: 2, quantity: 1 },
        ],
        target: 60,
      },
      outputs: {
        profit: 700,
        maxProfit: '$700.00',
        maxLoss: '-$4,800.00',
        breakevens: '$48.00',
        netCost: 4800,
      },
    },
    {
      title: 'Iron condor',
      inputs: {
        legs: [
          { kind: 'put', side: 'long', strike: 85, premium: 1, quantity: 1 },
          { kind: 'put', side: 'short', strike: 90, premium: 2.5, quantity: 1 },
          { kind: 'call', side: 'short', strike: 110, premium: 2.5, quantity: 1 },
          { kind: 'call', side: 'long', strike: 115, premium: 1, quantity: 1 },
        ],
        target: 100,
      },
      outputs: {
        profit: 300,
        maxProfit: '$300.00',
        maxLoss: '-$200.00',
        breakevens: '$87.00, $113.00',
        netCost: -300,
      },
    },
    {
      title: 'Naked short call',
      inputs: {
        legs: [{ kind: 'call', side: 'short', strike: 20, premium: 1, quantity: 1 }],
        target: 25,
        multiplier: 10,
      },
      outputs: { profit: -40, maxProfit: '$10.00', maxLoss: 'Unlimited' },
    },
  ],
  refusals: [
    {
      inputs: {
        legs: [{ kind: 'call', side: 'long', strike: 0, premium: 1, quantity: 1 }],
        target: 10,
      },
      message: 'strike',
    },
  ],
});
