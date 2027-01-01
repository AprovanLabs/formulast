import { check, defineFormula, f, formatNumber } from 'formulast';
import { clean, currencyInput, inCurrency, moneyText } from 'formulast/lib/money';
import {
  chanceIn,
  greeks,
  type Kind,
  marked,
  nice,
  payoff,
  profile,
  setup,
  value,
} from './pricing';

const MOST = 10;
const PRICE = 1e7;

const money = (label: string, help?: string) => f.money({ label, help, follows: inCurrency() });
const num = (label: string, help?: string, unit?: string) =>
  f.number({ label, help, unit, decimals: 2 });
const leg = (kind: Kind, n: number, strike: number | null = null, price: number | null = null) => ({
  kind,
  side: n > 0 ? ('buy' as const) : ('sell' as const),
  contracts: Math.abs(n),
  strike,
  price,
});

export default defineFormula({
  title: 'Option strategy builder',
  summary:
    'Charts profit now and at expiry for any mix of calls, puts, and stock, with greeks and risk limits.',
  about:
    'Combine calls, puts, and stock on one underlying, all expiring together. A blank price uses the Black–Scholes–Merton value today, and a blank strike uses the current price. Time is calendar days ÷ 365 with continuously compounded rates. Maximum profit, maximum loss, and breakevens are exact at expiry over every price from zero up; they are unlimited when the position stays net long or short above the highest strike. The chance of profit is risk-neutral, from the same lognormal model, so it is a pricing weight and not a forecast. Greeks describe the whole position today at the current price. Theta is the instantaneous rate per day. Early exercise, dividends received on stock, margin, and interest on cash are left out.',
  tags: [
    'option strategy',
    'options profit calculator',
    'multi-leg options',
    'payoff diagram',
    'iron condor',
    'options greeks',
    'probability of profit',
    'black scholes',
    'ratio spread',
    'what is my max loss on options',
  ],
  equation:
    'd₁ = [ln(S/K) + (r − q + σ²/2)T] ÷ (σ√T), d₂ = d₁ − σ√T\ncall = S·e^(−qT)·N(d₁) − K·e^(−rT)·N(d₂)\nput = K·e^(−rT)·N(−d₂) − S·e^(−qT)·N(−d₁)\nprofit = Σ nᵢ·(valueᵢ − priceᵢ) − fees\nP(profit) = Σ over winning ranges of N(z(b)) − N(z(a)), z(x) = [ln(x/S) − (r − q − σ²/2)T] ÷ (σ√T)',
  sources: [
    {
      title: 'Black and Scholes (1973), The Pricing of Options and Corporate Liabilities',
      url: 'https://doi.org/10.1086/260062',
    },
    { title: 'Merton (1973), Theory of Rational Option Pricing, Bell Journal of Economics 4' },
    { title: 'Hull, Options, Futures, and Other Derivatives, ch. 12, 15, and 19' },
  ],
  caution:
    'Model estimates for education, not investment advice. Uncovered short options and short stock can lose far more than you put in, and real prices, early assignment, and margin calls differ.',
  layout: 'canvas',
  inputs: {
    spot: f.money({
      label: 'Current underlying price',
      min: 0.01,
      max: PRICE,
      follows: inCurrency(),
    }),
    legs: f.table({
      label: 'Legs',
      min: 1,
      max: MOST,
      columns: {
        kind: f.choice({
          label: 'Type',
          default: 'call',
          options: { call: 'Call', put: 'Put', stock: 'Stock' },
        }),
        side: f.choice({
          label: 'Side',
          default: 'buy',
          options: { buy: 'Buy', sell: 'Sell' },
        }),
        contracts: f.number({
          label: 'Contracts',
          min: 0.01,
          max: 100000,
          default: 1,
          help: 'For stock, one contract is the same number of shares as one option.',
        }),
        strike: f.optional(
          f.money({
            label: 'Strike',
            min: 0.01,
            max: PRICE,
            follows: inCurrency(),
            help: 'Blank means the current price. Ignored for stock.',
          }),
        ),
        price: f.optional(
          f.money({
            label: 'Entry price',
            min: 0,
            max: PRICE,
            follows: inCurrency(),
            help: 'Per share. Blank uses the model value today.',
          }),
        ),
      },
    }),
    days: f.number({ label: 'Days to expiry', unit: 'days', min: 0.1, max: 3650, default: 30 }),
    volatility: f.percent({ label: 'Implied volatility', min: 1, max: 500, default: 30 }),
    scenario: f.optional(
      f.money({
        label: 'Price to evaluate',
        min: 0,
        max: 10 * PRICE,
        follows: inCurrency(),
        help: 'The current price when blank.',
      }),
    ),
    elapsed: f.number({
      label: 'Evaluate after',
      unit: 'days',
      min: 0,
      max: 3650,
      default: 0,
      help: 'When to value the position before expiry. Capped at expiry.',
    }),
    shift: f.percent({
      label: 'Change in volatility',
      min: -400,
      max: 400,
      default: 0,
      help: 'Points added to volatility at the evaluation date. The result stays at 1% or more.',
    }),
    rate: f.percent({
      label: 'Risk-free rate',
      min: -5,
      max: 50,
      default: 4,
      advanced: true,
    }),
    dividend: f.percent({
      label: 'Dividend yield',
      min: 0,
      max: 50,
      default: 0,
      advanced: true,
    }),
    multiplier: f.integer({
      label: 'Shares per contract',
      min: 1,
      max: 10000,
      default: 100,
      advanced: true,
    }),
    fee: f.money({
      label: 'Fee per option contract',
      min: 0,
      max: 1000,
      default: 0,
      advanced: true,
      follows: inCurrency(),
    }),
    currency: currencyInput(),
  },
  outputs: {
    expiryProfit: money('Profit at expiry'),
    earlyProfit: money('Profit at evaluation date'),
    maxProfit: f.text({ label: 'Maximum profit' }),
    maxLoss: f.text({ label: 'Maximum loss' }),
    breakevens: f.list({ label: 'Breakeven prices', of: money('Price') }),
    netCost: money('Net cost to open', 'Negative when you receive a credit. Excludes fees.'),
    winChance: f.percent({
      label: 'Chance of profit at expiry',
      decimals: 1,
      help: 'Risk-neutral chance under the pricing model.',
    }),
    delta: num('Delta', 'Shares of stock with the same exposure.', 'shares'),
    gamma: num('Gamma', 'Change in delta per 1.00 move in the underlying.'),
    theta: money('Theta per day'),
    vega: money('Vega per volatility point'),
    positions: f.table({
      label: 'Position by leg',
      columns: {
        leg: f.text({ label: 'Leg' }),
        price: money('Entry price'),
        model: money('Model value'),
        cost: money('Net cost'),
        delta: num('Delta'),
        early: money('At evaluation'),
        expiry: money('At expiry'),
      },
    }),
    curve: f.table({
      label: 'Payoff curve',
      columns: {
        underlying: money('Underlying price'),
        expiry: money('At expiry'),
        early: money('At evaluation date'),
      },
    }),
    scenarios: f.grid({
      label: 'Profit by price and date',
      labels: true,
      of: f.money({ label: 'Profit', decimals: 0, follows: inCurrency() }),
    }),
    limits: f.hidden(
      f.json({
        label: 'Risk limits',
        shape: 'object',
        help: 'maxProfit and maxLoss are positive amounts, null when unlimited. Also flags, breakevens, winning price ranges, fees, and the evaluated price and day.',
      }),
    ),
  },
  chart: [
    {
      type: 'line',
      table: 'curve',
      title: 'Profit or loss',
      x: 'underlying',
      y: ['expiry', 'early'],
    },
    { type: 'heatmap', table: 'scenarios', title: 'Profit by price and date', center: 0 },
  ],
  compute: (i) => {
    const { spot, days } = i;
    i.legs.forEach((l, j) => {
      check(
        l.kind !== 'stock' || l.price === null || l.price > 0,
        `Leg ${j + 1}: stock needs a price above zero, or leave it blank.`,
        'legs',
      );
    });
    const { now, later, after, fees, legs, at } = setup(i);
    const say = (v: number) => moneyText(v, i.currency);

    const p = profile(legs, fees);
    const tidy = (v: number) => (Math.abs(v) <= p.eps ? 0 : v);
    const end = (s: number) => tidy(payoff(legs, s, fees));
    const mid = (s: number, m = later) => tidy(marked(legs, s, m, fees));
    const g = legs.map((l) => greeks(l.kind, spot, l.k, now));
    const total = (key: 'delta' | 'gamma' | 'theta' | 'vega') =>
      clean(legs.reduce((t, l, j) => t + l.n * g[j][key], 0));
    const netCost = tidy(legs.reduce((t, l) => t + l.n * l.cost, 0));

    // A range wide enough for the strikes, the likely move, and nearby breakevens.
    const reach = Math.min(0.6, Math.max(0.1, 2 * now.vol * Math.sqrt(now.t)));
    const marks = [spot, ...legs.map((l) => (l.kind === 'stock' ? l.cost : l.k))];
    for (const b of p.breakevens) if (b > spot * 0.4 && b < spot * 2.5) marks.push(b);
    if (at > 0) marks.push(at);
    let lo = Math.min(spot * (1 - reach), ...marks);
    let hi = Math.max(spot * (1 + reach), ...marks);
    const pad = (hi - lo) * 0.08;
    const step = nice(hi - lo + 2 * pad, 8);
    lo = Math.max(0, Math.floor((lo - pad) / step) * step);
    hi = Math.ceil((hi + pad) / step) * step;

    const options = legs.filter((l) => l.kind !== 'stock').length;
    const count = Math.max(30, Math.min(80, Math.floor(360 / Math.max(1, options))));
    const xs = new Set<number>();
    for (let j = 0; j <= count; j++) xs.add(j === count ? hi : lo + ((hi - lo) * j) / count);
    for (const x of [...legs.map((l) => l.k), ...p.breakevens]) if (x > lo && x < hi) xs.add(x);
    const curve = [...xs]
      .sort((a, b) => a - b)
      .map((x) => ({
        underlying: x,
        expiry: end(x),
        early: mid(x),
      }));

    const gap = nice(hi - lo, 10);
    const rows: number[] = [];
    for (let x = Math.ceil(lo / gap - 1e-9) * gap; x <= hi + gap * 1e-9; x += gap)
      if (x > 0) rows.push(Number(x.toPrecision(10)));
    rows.reverse();
    const dates = (days < 2 ? [0, 1] : [0, 0.25, 0.5, 0.75, 1]).map((u) => u * days);
    const dayName = (d: number) =>
      d === 0
        ? 'Today'
        : d === days
          ? 'Expiry'
          : `Day ${formatNumber(d, { decimals: d < 10 ? 1 : 0 })}`;

    const limit = (v: number | null) => (v === null ? 'Unlimited' : v === 0 ? 'None' : say(v));
    return {
      expiryProfit: end(at),
      earlyProfit: mid(at),
      maxProfit: limit(p.maxProfit),
      maxLoss: limit(p.maxLoss),
      breakevens: p.breakevens,
      netCost,
      winChance: chanceIn(p.winning, spot, now) * 100,
      delta: total('delta'),
      gamma: total('gamma'),
      theta: total('theta'),
      vega: total('vega'),
      positions: legs.map((l, j) => {
        const c = i.legs[j].contracts;
        const verb = l.n > 0 ? 'Buy' : 'Sell';
        const what =
          l.kind === 'stock'
            ? `${formatNumber(Math.abs(l.n))} shares`
            : `${formatNumber(c)} × ${say(l.k)} ${l.kind}`;
        return {
          leg: `${verb} ${what}`,
          price: l.cost,
          model: value(l.kind, spot, l.k, now),
          cost: l.n * l.cost,
          delta: l.n * g[j].delta,
          early: tidy(marked([l], at, later, 0)),
          expiry: tidy(payoff([l], at, 0)),
        };
      }),
      curve,
      scenarios: {
        columns: dates.map(dayName),
        labels: rows.map((x) => say(x)),
        rows: rows.map((x) =>
          dates.map((d) => (d === days ? end(x) : mid(x, { ...later, t: (days - d) / 365 }))),
        ),
      },
      limits: {
        maxProfit: p.maxProfit,
        maxLoss: p.maxLoss,
        unlimitedProfit: p.maxProfit === null,
        unlimitedLoss: p.maxLoss === null,
        breakevens: p.breakevens,
        winning: p.winning.map(([a, b]) => ({ from: a, to: b === Infinity ? null : b })),
        fees,
        price: at,
        day: after,
        range: [lo, hi],
      },
    };
  },
  checks: {
    'Expiry profit stays within the limits': (o) => {
      const l = o.limits as { maxProfit: number | null; maxLoss: number | null };
      return [o.expiryProfit, ...o.curve.map((c) => c.expiry)].every((v) => {
        const tol = 1e-8 * Math.max(1, Math.abs(v));
        return (
          (l.maxProfit === null || v <= l.maxProfit + tol) &&
          (l.maxLoss === null || -v <= l.maxLoss + tol)
        );
      });
    },
    'Legs add up to the total': (o) => {
      const fees = (o.limits as { fees: number }).fees;
      const sum = o.positions.reduce((t, r) => t + r.expiry, -fees);
      const size = o.positions.reduce((t, r) => t + Math.abs(r.cost) + Math.abs(r.expiry), 1);
      return Math.abs(sum - o.expiryProfit) <= 1e-7 * size;
    },
  },
  probes: [
    {
      legs: Array.from({ length: MOST }, (_, j) =>
        leg(j % 2 ? 'call' : 'put', j % 3 ? 1 : -2, 80 + 4.5 * j),
      ),
      volatility: 60,
      days: 365,
    },
  ],
  examples: [
    {
      title: 'Iron condor',
      inputs: {
        spot: 100,
        legs: [leg('put', 1, 85), leg('put', -1, 92), leg('call', -1, 108), leg('call', 1, 115)],
        days: 45,
        volatility: 28,
        scenario: 104,
        elapsed: 15,
      },
      outputs: {
        expiryProfit: 174.93438,
        earlyProfit: 17.34699,
        maxProfit: '$174.93',
        maxLoss: '$525.07',
        breakevens: [90.25066, 109.74934],
        netCost: -174.93438,
        winChance: 67.95759,
        delta: -2.22542,
        gamma: -3.23616,
        theta: 3.48077,
        vega: -11.1714,
      },
      tolerance: 0.001,
    },
    {
      title: 'Hull’s textbook call',
      inputs: {
        spot: 42,
        legs: [leg('call', 1, 40)],
        days: 182.5,
        volatility: 20,
        rate: 10,
        scenario: 50,
      },
      outputs: {
        expiryProfit: 524.05776,
        earlyProfit: 725.40969,
        maxProfit: 'Unlimited',
        maxLoss: '$475.94',
        breakevens: [44.75942],
        winChance: 43.36433,
        delta: 77.91313,
        gamma: 4.99627,
        theta: -1.24907,
        vega: 8.81342,
        positions: [{ model: 4.75942 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Naked short calls',
      inputs: {
        spot: 50,
        legs: [leg('call', -2, 55, 1.2)],
        volatility: 35,
        scenario: 58,
        shift: 5,
        fee: 0.65,
      },
      outputs: {
        expiryProfit: -361.3,
        earlyProfit: -656.27979,
        maxProfit: '$238.70',
        maxLoss: 'Unlimited',
        breakevens: [56.1935],
        netCost: -240,
        winChance: 88.124,
        theta: 4.78219,
      },
      tolerance: 0.001,
    },
    {
      title: 'Covered call on a dividend stock',
      inputs: {
        spot: 80,
        legs: [leg('stock', 1, null, 75), leg('call', -1, 85, 2.1)],
        days: 60,
        dividend: 2,
        scenario: 90,
        elapsed: 30,
      },
      outputs: {
        expiryProfit: 1210,
        earlyProfit: 1086.72998,
        maxProfit: '$1,210.00',
        maxLoss: '$7,290.00',
        breakevens: [72.9],
        netCost: 7290,
        winChance: 76.73966,
        delta: 66.04271,
        theta: 3.08997,
      },
      tolerance: 0.001,
    },
    {
      title: 'Long straddle in euros',
      inputs: {
        spot: 200,
        legs: [leg('call', 1, 200), leg('put', 1, 200)],
        volatility: 40,
        scenario: 230,
        multiplier: 10,
        currency: 'EUR',
      },
      outputs: {
        expiryProfit: 117.32831,
        earlyProfit: 148.84222,
        maxProfit: 'Unlimited',
        maxLoss: '€182.67',
        breakevens: [181.73283, 218.26717],
        winChance: 42.44836,
        vega: 4.55804,
      },
      tolerance: 0.001,
    },
    {
      title: 'Put ratio spread',
      inputs: {
        spot: 100,
        legs: [leg('put', 1, 100, 4), leg('put', -2, 90, 1.5)],
        days: 45,
        scenario: 90,
      },
      outputs: {
        expiryProfit: 900,
        earlyProfit: 230.65288,
        maxProfit: '$900.00',
        maxLoss: '$8,100.00',
        breakevens: [81, 99],
        winChance: 44.12752,
        gamma: -0.36902,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { spot: 100, legs: [leg('stock', 1, null, 0)] }, message: 'above zero' }],
});
