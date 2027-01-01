import { defineFormula, f } from 'formulast';
import { ADVICE, axis, money, num, pct } from '../_shared/fields';
import { BLACK_SCHOLES, bsm, cdf, HULL, optionInputs } from '../_shared/options';

export default defineFormula({
  title: 'Black–Scholes option price',
  summary:
    'Prices European call and put options from the underlying price, strike, time, volatility, and rates.',
  about:
    'The Black–Scholes–Merton model gives the theoretical value of an option that can be exercised only at expiry. It assumes constant volatility and interest rates, lognormal prices, and frictionless trading. Time is counted in calendar days over 365. A continuous dividend yield can be set under more options. The probabilities shown are risk-neutral, so they are pricing weights rather than forecasts. American puts and options on stocks with lumpy dividends may be worth more.',
  tags: [
    'black scholes',
    'black-scholes-merton',
    'option pricing',
    'call option',
    'put option',
    'derivatives',
    'options',
    'european option',
    'what is an option worth',
  ],
  equation:
    'd₁ = [ln(S/K) + (r − q + σ²/2)T] ÷ (σ√T)\nd₂ = d₁ − σ√T\ncall = S·e^(−qT)·N(d₁) − K·e^(−rT)·N(d₂)\nput = K·e^(−rT)·N(−d₂) − S·e^(−qT)·N(−d₁)',
  sources: [BLACK_SCHOLES, HULL],
  caution: ADVICE,
  inputs: {
    type: f.choice({
      label: 'Option type',
      default: 'call',
      options: { call: 'Call', put: 'Put' },
    }),
    ...optionInputs(),
  },
  outputs: {
    price: f.money({
      label: 'Call price per share',
      follows: { type: { put: { label: 'Put price per share' } } },
    }),
    contract: money('Value of a 100-share contract'),
    intrinsic: money('Intrinsic value'),
    timeValue: money('Time value'),
    itm: pct('Risk-neutral chance of finishing in the money', 1),
    other: f.money({
      label: 'Price of the matching put',
      follows: { type: { put: { label: 'Price of the matching call' } } },
    }),
    d1: num('d₁', 4),
    d2: num('d₂', 4),
    curve: f.table({
      label: 'Value by underlying price',
      columns: {
        underlying: money('Underlying'),
        value: money('Value now'),
        expiry: money('Value at expiry'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'underlying',
    y: ['value', 'expiry'],
    title: 'Option value as the underlying moves',
  },
  compute: (i) => {
    const call = i.type === 'call';
    const o = bsm(i);
    const price = call ? o.call : o.put;
    const inner = (s: number) => Math.max(0, call ? s - i.strike : i.strike - s);
    const width = Math.min(0.8, Math.max(0.2, 2 * o.root));
    const lo = Math.min(i.spot, i.strike) * (1 - width / 2);
    const hi = Math.max(i.spot, i.strike) * (1 + width / 2);
    return {
      price,
      contract: price * 100,
      intrinsic: inner(i.spot),
      timeValue: price - inner(i.spot),
      itm: cdf(call ? o.d2 : -o.d2) * 100,
      other: call ? o.put : o.call,
      d1: o.d1,
      d2: o.d2,
      curve: axis(lo, hi, (hi - lo) / 100).map((s) => {
        const p = bsm({ ...i, spot: s });
        return { underlying: s, value: call ? p.call : p.put, expiry: inner(s) };
      }),
    };
  },
  examples: [
    {
      title: 'Three-month call',
      inputs: { type: 'call', spot: 100, strike: 105, days: 90, volatility: 25, rate: 4 },
      outputs: {
        price: 3.30860946,
        contract: 330.860946,
        intrinsic: 0,
        timeValue: 3.30860946,
        itm: 35.35912309,
        other: 7.278083421,
        d1: -0.2515019242,
        d2: -0.3756428075,
      },
      tolerance: 1e-6,
    },
    {
      title: 'Hull’s textbook call',
      inputs: { type: 'call', spot: 42, strike: 40, days: 182.5, volatility: 20, rate: 10 },
      outputs: { price: 4.76, other: 0.81, d1: 0.7693, d2: 0.6278 },
      tolerance: 0.005,
    },
    {
      title: 'Put on a dividend payer',
      inputs: {
        type: 'put',
        spot: 80,
        strike: 90,
        days: 365,
        volatility: 35,
        rate: 5,
        dividend: 3,
      },
      outputs: {
        price: 15.76138867,
        contract: 1576.138867,
        intrinsic: 10,
        timeValue: 5.761388671,
        itm: 67.52223642,
        other: 7.78638315,
        d1: -0.1043801019,
        d2: -0.4543801019,
      },
      tolerance: 1e-6,
    },
    {
      title: 'Far out of the money',
      inputs: { type: 'call', spot: 50, strike: 120, days: 30, volatility: 20, rate: 3 },
      outputs: {
        price: 3.458361588e-53,
        contract: 3.458361588e-51,
        intrinsic: 0,
        timeValue: 3.458361588e-53,
        itm: 7.72253526e-51,
        other: 69.70447409,
        d1: -15.19682997,
        d2: -15.25416819,
      },
      tolerance: 1e-8,
    },
  ],
});
