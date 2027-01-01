import { check, defineFormula, f, formatValue, sum } from 'formulast';
import { ADVICE, axis, money } from '../_shared/fields';

const MONEY = f.money({ label: 'Amount' }).spec;

const STRATEGIES = {
  longCall: 'Long call',
  shortCall: 'Short call',
  longPut: 'Long put',
  shortPut: 'Short put',
  bullCall: 'Bull call spread',
  bearCall: 'Bear call spread',
  bullPut: 'Bull put spread',
  bearPut: 'Bear put spread',
  longStraddle: 'Long straddle',
  shortStraddle: 'Short straddle',
  longStrangle: 'Long strangle',
  shortStrangle: 'Short strangle',
  butterfly: 'Long call butterfly',
  ironCondor: 'Short iron condor',
  coveredCall: 'Covered call',
  protectivePut: 'Protective put',
};
type Strategy = keyof typeof STRATEGIES;
const CREDIT: Strategy[] = [
  'shortCall',
  'shortPut',
  'bearCall',
  'bullPut',
  'shortStraddle',
  'shortStrangle',
  'ironCondor',
  'coveredCall',
];
const TWO: Strategy[] = [
  'bullCall',
  'bearCall',
  'bullPut',
  'bearPut',
  'longStrangle',
  'shortStrangle',
  'ironCondor',
];

const WINGED: Strategy[] = ['butterfly', 'ironCondor'];
const HELD: Strategy[] = ['coveredCall', 'protectivePut'];

const each = (keys: Strategy[], change: { label: string; help?: string }) =>
  Object.fromEntries(keys.map((k) => [k, change]));

interface Leg {
  kind: 'call' | 'put' | 'stock';
  n: number;
  strike: number;
}
const leg = (kind: Leg['kind'], n: number, strike = 0): Leg => ({ kind, n, strike });

function build(s: Strategy, a: number, b: number, w: number): Leg[] {
  switch (s) {
    case 'longCall':
      return [leg('call', 1, a)];
    case 'shortCall':
      return [leg('call', -1, a)];
    case 'longPut':
      return [leg('put', 1, a)];
    case 'shortPut':
      return [leg('put', -1, a)];
    case 'bullCall':
      return [leg('call', 1, a), leg('call', -1, b)];
    case 'bearCall':
      return [leg('call', -1, a), leg('call', 1, b)];
    case 'bullPut':
      return [leg('put', 1, a), leg('put', -1, b)];
    case 'bearPut':
      return [leg('put', -1, a), leg('put', 1, b)];
    case 'longStraddle':
      return [leg('call', 1, a), leg('put', 1, a)];
    case 'shortStraddle':
      return [leg('call', -1, a), leg('put', -1, a)];
    case 'longStrangle':
      return [leg('put', 1, a), leg('call', 1, b)];
    case 'shortStrangle':
      return [leg('put', -1, a), leg('call', -1, b)];
    case 'butterfly':
      return [leg('call', 1, a - w), leg('call', -2, a), leg('call', 1, a + w)];
    case 'ironCondor':
      return [leg('put', 1, a - w), leg('put', -1, a), leg('call', -1, b), leg('call', 1, b + w)];
    case 'coveredCall':
      return [leg('stock', 1), leg('call', -1, a)];
    case 'protectivePut':
      return [leg('stock', 1), leg('put', 1, a)];
  }
}

const value = (legs: Leg[], s: number) =>
  sum(
    legs.map(
      (l) =>
        l.n *
        (l.kind === 'stock' ? s : Math.max(0, l.kind === 'call' ? s - l.strike : l.strike - s)),
    ),
  );

export default defineFormula({
  title: 'Option payoff',
  summary:
    'Charts the profit or loss at expiry of calls, puts, spreads, and other common strategies.',
  about:
    'Pick a strategy and enter the net premium per share for the whole position as a positive number. Whether it is paid or received follows from the strategy. Spreads and strangles take a lower and an upper strike. A butterfly centers on its middle strike with wings on either side. An iron condor sells a put at the lower strike and a call at the upper strike, and buys protection one wing width beyond each. Covered calls and protective puts also need the stock purchase price. Results are at expiry, before commissions.',
  tags: [
    'options',
    'payoff diagram',
    'call spread',
    'put spread',
    'straddle',
    'iron condor',
    'covered call',
    'breakeven',
    'butterfly',
    'how much can i make or lose',
  ],
  equation:
    'call value = max(S − K, 0)\nput value = max(K − S, 0)\nprofit = (Σ leg values − net cost) × contracts × shares per contract',
  caution: ADVICE,
  inputs: {
    strategy: f.choice({ label: 'Strategy', default: 'longCall', options: STRATEGIES }),
    strike: f.money({
      label: 'Strike',
      min: 0.01,
      max: 1e7,
      follows: {
        strategy: {
          ...each(['bullCall', 'bearPut'], { label: 'Lower strike (bought)' }),
          ...each(['bearCall', 'bullPut'], { label: 'Lower strike (sold)' }),
          ...each(['longStrangle', 'shortStrangle'], { label: 'Put strike' }),
          butterfly: { label: 'Center strike' },
          ironCondor: { label: 'Short put strike' },
        },
      },
    }),
    upper: f.optional(
      f.money({
        label: 'Upper strike',
        min: 0.01,
        max: 1e7,
        when: { strategy: TWO },
        follows: {
          strategy: {
            ...each(['bullCall', 'bearPut'], { label: 'Upper strike (sold)' }),
            ...each(['bearCall', 'bullPut'], { label: 'Upper strike (bought)' }),
            ...each(['longStrangle', 'shortStrangle'], { label: 'Call strike' }),
            ironCondor: { label: 'Short call strike' },
          },
        },
      }),
    ),
    wing: f.optional(
      f.money({
        label: 'Wing width',
        min: 0.01,
        max: 1e7,
        help: 'Distance from each inner strike out to the strike bought beyond it.',
        when: { strategy: WINGED },
      }),
    ),
    premium: f.money({
      label: 'Net premium paid per share',
      min: 0,
      max: 1e7,
      help: 'Total for all option legs, as a positive number.',
      follows: { strategy: each(CREDIT, { label: 'Net premium received per share' }) },
    }),
    stock: f.optional(
      f.money({
        label: 'Stock purchase price',
        min: 0.01,
        max: 1e7,
        when: { strategy: HELD },
      }),
    ),
    target: f.money({ label: 'Underlying price at expiry', min: 0, max: 1e8 }),
    contracts: f.number({ label: 'Contracts', min: 0.01, max: 1e6, default: 1 }),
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
    netCost: f.money({
      label: 'Net cost to open',
      follows: {
        strategy: {
          ...each(
            CREDIT.filter((k) => k !== 'coveredCall'),
            { label: 'Net cost to open', help: 'Negative when you receive a credit.' },
          ),
          ...each(HELD, { label: 'Net cost to open, including stock' }),
        },
      },
    }),
    structure: f.text({ label: 'Legs' }),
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
  compute: ({ strategy, strike, upper, wing, premium, stock, target, contracts, multiplier }) => {
    const name = STRATEGIES[strategy];
    if (TWO.includes(strategy)) {
      check(upper !== null, `${name} needs an upper strike.`, 'upper');
      check(upper > strike, 'This strike must be above the one before it.', 'upper');
    }
    if (WINGED.includes(strategy)) {
      check(wing !== null, `${name} needs a wing width.`, 'wing');
      check(wing < strike, 'The wing width must be smaller than the strike entered above.', 'wing');
    }
    const held = HELD.includes(strategy);
    if (held) check(stock !== null, `${name} needs the stock purchase price.`, 'stock');
    const legs = build(strategy, strike, upper ?? 0, wing ?? 0);
    const size = contracts * multiplier;
    const cost = (CREDIT.includes(strategy) ? -premium : premium) + (held ? stock! : 0);
    const at = (s: number) => (value(legs, s) - cost) * size;
    const knots = [
      ...new Set([0, ...legs.filter((l) => l.kind !== 'stock').map((l) => l.strike)]),
    ].sort((a, b) => a - b);
    const vals = knots.map(at);
    const slope = sum(legs.map((l) => (l.kind === 'put' ? 0 : l.n * size)));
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
    const marks = [...knots.slice(1), ...cross, ...(held ? [stock!] : [])];
    if (target > 0) marks.push(target);
    const lo = marks.length ? Math.min(...marks) : 0;
    const hi = marks.length ? Math.max(...marks) : 100;
    const pad = Math.max((hi - lo) * 0.3, hi * 0.15);
    const tick = 10 ** Math.floor(Math.log10(hi - lo + 2 * pad)) / 2;
    const from = Math.max(0, Math.floor((lo - pad) / tick) * tick);
    const to = Math.ceil((hi + pad) / tick) * tick;
    const xs = [
      ...new Set([...axis(from, to, 0), ...marks.filter((x) => x >= from && x <= to)]),
    ].sort((a, b) => a - b);
    return {
      profit: at(target),
      maxProfit: !flat && slope > 0 ? 'Unlimited' : best > eps ? fmt(best) : 'None',
      maxLoss: !flat && slope < 0 ? 'Unlimited' : worst < -eps ? fmt(worst) : 'None',
      breakevens: cross.length ? cross.map(fmt).join(', ') : 'None',
      netCost: cost * size,
      structure: legs
        .map(
          (l) =>
            `${l.n > 0 ? 'Buy' : 'Sell'} ${Math.abs(l.n)} ${l.kind === 'stock' ? 'lot of stock' : `${fmt(l.strike)} ${l.kind}${Math.abs(l.n) > 1 ? 's' : ''}`}`,
        )
        .join(', '),
      curve: xs.map((x) => ({ underlying: x, result: at(x) })),
    };
  },
  examples: [
    {
      title: 'Bull call spread',
      inputs: { strategy: 'bullCall', strike: 100, upper: 110, premium: 4, target: 108 },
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
        strategy: 'longCall',
        strike: 50,
        premium: 3,
        contracts: 2,
        target: 60,
      },
      outputs: { profit: 1400, maxProfit: 'Unlimited', maxLoss: '-$600.00', breakevens: '$53.00' },
    },
    {
      title: 'Long put',
      inputs: { strategy: 'longPut', strike: 40, premium: 2.5, target: 30 },
      outputs: { profit: 750, maxProfit: '$3,750.00', maxLoss: '-$250.00', breakevens: '$37.50' },
    },
    {
      title: 'Long straddle',
      inputs: { strategy: 'longStraddle', strike: 100, premium: 9, target: 100 },
      outputs: { profit: -900, breakevens: '$91.00, $109.00' },
    },
    {
      title: 'Bull put spread',
      inputs: { strategy: 'bullPut', strike: 45, upper: 50, premium: 1.5, target: 47 },
      outputs: { profit: -150, maxProfit: '$150.00', maxLoss: '-$350.00', breakevens: '$48.50' },
    },
    {
      title: 'Call butterfly',
      inputs: {
        strategy: 'butterfly',
        strike: 100,
        wing: 10,
        premium: 3,
        target: 100,
      },
      outputs: {
        profit: 700,
        maxProfit: '$700.00',
        maxLoss: '-$300.00',
        breakevens: '$93.00, $107.00',
      },
    },
    {
      title: 'Iron condor',
      inputs: { strategy: 'ironCondor', strike: 90, upper: 110, wing: 5, premium: 3, target: 100 },
      outputs: {
        profit: 300,
        maxProfit: '$300.00',
        maxLoss: '-$200.00',
        breakevens: '$87.00, $113.00',
        netCost: -300,
      },
    },
    {
      title: 'Covered call',
      inputs: {
        strategy: 'coveredCall',
        strike: 105,
        premium: 3,
        stock: 100,
        target: 110,
      },
      outputs: {
        profit: 800,
        maxProfit: '$800.00',
        maxLoss: '-$9,700.00',
        breakevens: '$97.00',
        netCost: 9700,
      },
    },
    {
      title: 'Long strangle',
      inputs: { strategy: 'longStrangle', strike: 95, upper: 105, premium: 6, target: 120 },
      outputs: {
        profit: 900,
        maxProfit: 'Unlimited',
        maxLoss: '-$600.00',
        breakevens: '$89.00, $111.00',
      },
    },
    {
      title: 'Naked short call',
      inputs: {
        strategy: 'shortCall',
        strike: 20,
        premium: 1,
        target: 25,
        multiplier: 10,
      },
      outputs: { profit: -40, maxProfit: '$10.00', maxLoss: 'Unlimited' },
    },
  ],
  refusals: [
    {
      inputs: { strategy: 'bullCall', strike: 100, premium: 1, target: 10 },
      message: 'upper strike',
    },
  ],
});
