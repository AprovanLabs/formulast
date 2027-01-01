import { defineFormula, f } from 'formulast';
import { ADVICE, axis, money, num } from '../_shared/fields';
import { bsm, cdf, HULL, optionInputs, pdf } from '../_shared/options';

export default defineFormula({
  title: 'Option Greeks',
  summary:
    'Shows how an option’s price responds to moves in the underlying, time, volatility, and rates.',
  about:
    'The Greeks are the sensitivities of a Black–Scholes–Merton option price. Delta is the change per $1 rise in the underlying, and gamma is how much delta itself changes. Theta is the change from one calendar day passing. Vega and rho are changes for a one-point rise in volatility and in the interest rate. Values are per share for a long position; multiply by 100 for a standard contract. They describe small moves only and shift as markets move.',
  tags: [
    'greeks',
    'delta',
    'gamma',
    'theta',
    'vega',
    'rho',
    'options',
    'black scholes',
    'hedging',
    'how will my option move',
  ],
  equation:
    'Δ call = e^(−qT)·N(d₁), Δ put = e^(−qT)·(N(d₁) − 1)\nΓ = e^(−qT)·n(d₁) ÷ (Sσ√T)\nvega = S·e^(−qT)·n(d₁)·√T ÷ 100\nΘ call = [−S·e^(−qT)·n(d₁)σ ÷ (2√T) − rK·e^(−rT)·N(d₂) + qS·e^(−qT)·N(d₁)] ÷ 365\nΘ put = [−S·e^(−qT)·n(d₁)σ ÷ (2√T) + rK·e^(−rT)·N(−d₂) − qS·e^(−qT)·N(−d₁)] ÷ 365\nρ call = K·T·e^(−rT)·N(d₂) ÷ 100, ρ put = −K·T·e^(−rT)·N(−d₂) ÷ 100',
  sources: [HULL],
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
    delta: num('Delta', 4, undefined, 'Change in option price per $1 rise in the underlying.'),
    gamma: num('Gamma', 4, undefined, 'Change in delta per $1 rise in the underlying.'),
    theta: f.money({ label: 'Theta per day', decimals: 4 }),
    vega: f.money({ label: 'Vega per volatility point', decimals: 4 }),
    rho: f.money({ label: 'Rho per rate point', decimals: 4 }),
    price: f.money({
      label: 'Call price per share',
      follows: { type: { put: { label: 'Put price per share' } } },
    }),
    curve: f.table({
      label: 'Delta by underlying price',
      columns: { underlying: money('Underlying'), slope: num('Delta', 3) },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'underlying',
    y: ['slope'],
    title: 'Delta as the underlying moves',
  },
  compute: (i) => {
    const call = i.type === 'call';
    const o = bsm(i);
    const { S, K, T, v, r, q, root, d1, d2, dq, dr } = o;
    const n = pdf(d1);
    const deltaOf = (p: typeof o) => p.dq * (call ? cdf(p.d1) : cdf(p.d1) - 1);
    const decay = (-S * dq * n * v) / (2 * Math.sqrt(T));
    const theta = call
      ? decay - r * K * dr * cdf(d2) + q * S * dq * cdf(d1)
      : decay + r * K * dr * cdf(-d2) - q * S * dq * cdf(-d1);
    const width = Math.min(0.9, Math.max(0.2, 3 * root));
    return {
      delta: deltaOf(o),
      gamma: (dq * n) / (S * root),
      theta: theta / 365,
      vega: (S * dq * n * Math.sqrt(T)) / 100,
      rho: (call ? K * T * dr * cdf(d2) : -K * T * dr * cdf(-d2)) / 100,
      price: call ? o.call : o.put,
      curve: axis(K * (1 - width), K * (1 + width), K * 0.05).map((s) => ({
        underlying: s,
        slope: deltaOf(bsm({ ...i, spot: s })),
      })),
    };
  },
  examples: [
    {
      title: 'At-the-money call',
      inputs: { type: 'call', spot: 100, strike: 100, days: 60, volatility: 30, rate: 4 },
      outputs: {
        delta: 0.5457280294,
        gamma: 0.03258305704,
        theta: -0.04558529114,
        vega: 0.1606843974,
        rho: 0.08121287669,
        price: 5.168304008,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Hull’s example',
      inputs: { type: 'call', spot: 49, strike: 50, days: 140, volatility: 20, rate: 5 },
      outputs: { delta: 0.522, gamma: 0.066, vega: 0.121, rho: 0.0891 },
      tolerance: 0.001,
    },
    {
      title: 'Put with dividends',
      inputs: {
        type: 'put',
        spot: 60,
        strike: 65,
        days: 200,
        volatility: 40,
        rate: 5,
        dividend: 2.5,
      },
      outputs: {
        delta: -0.5230828468,
        gamma: 0.02208644468,
        theta: -0.01398801924,
        vega: 0.174271272,
        rho: -0.2235505392,
        price: 9.413002694,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Call with dividends',
      inputs: {
        type: 'call',
        spot: 930,
        strike: 900,
        days: 60,
        volatility: 20,
        rate: 8,
        dividend: 3,
      },
      outputs: {
        delta: 0.7040809836,
        gamma: 0.004534429742,
        theta: -0.2932869991,
        vega: 1.289377281,
        rho: 0.9915718702,
        price: 51.58914438,
      },
      tolerance: 0.002,
    },
  ],
});
