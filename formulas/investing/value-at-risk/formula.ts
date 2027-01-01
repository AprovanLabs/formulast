import { check, defineFormula, f, solve } from 'formulast';
import { cdf, pdf } from '../_shared/options';
import { dollars, figure, need, percent, remark } from '../_shared/valuation-risk';

const parametric = { method: 'parametric' };
const historical = { method: 'historical' };

const HISTORY = [
  0.8, -1.2, 0.5, 1.4, -0.3, -2.6, 0.9, 0.2, -0.7, 1.1, 0.4, -1.8, 1.6, -0.1, 0.6, -0.9, 2.1, -3.4,
  0.7, 0.3, -0.5, 1.0, -1.5, 0.4, 1.2, -0.2, -2.1, 0.9, 0.1, -0.6, 1.3, -0.4, 0.5, -1.0, 0.8, 1.7,
  -0.8, 0.2, -0.3, 0.6,
];

/** The standard normal point with probability `p` below it, for p < 0.5. */
const lowerPoint = (p: number) => solve((x) => cdf(x) - p, -10, 0)!;

/** VaR and expected shortfall from past losses, using the worst `tail` share of them. */
function fromHistory(returns: number[], tail: number) {
  const losses = returns.map((r) => -r / 100).sort((a, b) => b - a);
  const m = losses.length * tail;
  const whole = Math.floor(m + 1e-9);
  const part = m - whole > 1e-9 ? m - whole : 0;
  let total = 0;
  for (let k = 0; k < whole; k++) total += losses[k];
  if (part > 0) total += part * losses[whole];
  return {
    valueAtRisk: losses[(part > 0 ? whole + 1 : whole) - 1],
    es: total / m,
    worst: losses[0],
    m,
  };
}

export default defineFormula({
  title: 'Value at risk',
  summary:
    'Estimates the loss a portfolio should rarely exceed over a horizon, and the average loss when it does.',
  about:
    'A 95% value at risk (VaR) of $5,000 means losses should stay within $5,000 in 95 of 100 such periods. Expected shortfall, also called conditional VaR, averages the losses beyond that point. The parametric method assumes normally distributed returns and 252 trading days a year. The historical method ranks your own returns, which may be daily, weekly, or monthly. With m returns in the tail, VaR is the m-th worst loss, rounding m up, and expected shortfall averages the m worst, weighting a partly included one in proportion. Both methods scale to longer horizons by the square root of time. Losses are shown as positive amounts. Real markets have fatter tails than the normal curve, and a calm history understates risk.',
  tags: [
    'var',
    'cvar',
    'expected shortfall',
    'conditional value at risk',
    'historical var',
    'parametric var',
    'tail risk',
    'risk',
    'portfolio',
    'how much could i lose',
  ],
  equation:
    'z = N⁻¹(confidence), α = 1 − confidence, h = horizon in periods\nparametric VaR = V × (zσ√h − μh)\nparametric ES = V × (σ√h × n(z) ÷ α − μh)\nhistorical: m = N × α, losses L₁ ≥ L₂ ≥ …\nVaR = V × L⌈m⌉ × √h\nES = V × [L₁ + … + L⌊m⌋ + (m − ⌊m⌋) × L⌈m⌉] ÷ m × √h',
  sources: [
    {
      title: 'Aswath Damodaran, Value at Risk (VaR)',
      url: 'https://pages.stern.nyu.edu/~adamodar/pdfiles/papers/VAR.pdf',
    },
    {
      title: 'Carlo Acerbi and Dirk Tasche, “On the coherence of expected shortfall” (2002)',
    },
    { title: 'John C. Hull, Options, Futures, and Other Derivatives (value at risk)' },
  ],
  caution:
    'Value at risk is an estimate and not a limit. Losses beyond it happen and can be much larger. This is not investment advice.',
  inputs: {
    method: f.choice({
      label: 'Method',
      default: 'parametric',
      options: { parametric: 'Parametric (normal)', historical: 'Historical returns' },
    }),
    value: f.money({ label: 'Portfolio value', min: 1, max: 1e13 }),
    confidence: f.percent({
      label: 'Confidence level',
      min: 80,
      max: 99.9,
      step: 0.5,
      default: 95,
    }),
    horizon: f.integer({
      label: 'Horizon',
      unit: 'trading days',
      min: 1,
      max: 252,
      default: 1,
      follows: {
        method: {
          historical: {
            unit: 'periods',
            help: 'Counted in the same periods as your returns.',
          },
        },
      },
    }),
    volatility: f.optional(
      f.percent({
        label: 'Volatility per year',
        min: 0.01,
        max: 500,
        step: 0.5,
        when: parametric,
        help: 'Annual standard deviation of the portfolio’s returns.',
      }),
    ),
    drift: f.percent({
      label: 'Expected return per year',
      min: -100,
      max: 200,
      default: 0,
      advanced: true,
      when: parametric,
      help: 'Usually left at 0 for short horizons.',
    }),
    returns: f.list({
      label: 'Past returns (%)',
      help: 'Percent per period, such as 0.8, -1.2, 0.5. At 95% confidence you need at least 20.',
      of: f.percent({ label: 'Return', min: -100, max: 1000 }),
      max: 1000,
      default: [],
      when: historical,
    }),
  },
  outputs: {
    valueAtRisk: dollars('Value at risk'),
    shortfall: dollars('Expected shortfall', 'Average loss in the outcomes beyond value at risk.'),
    varPct: percent('Value at risk, share of portfolio'),
    shortfallPct: percent('Expected shortfall, share of portfolio'),
    note: remark(),
    z: f.optional(figure('Standard deviations (z)', 3)),
    tail: f.optional(figure('Returns in the tail', 2)),
    worst: f.optional(percent('Worst one-period loss in the history')),
  },
  compute: (i) => {
    const tail = (100 - i.confidence) / 100;
    const root = Math.sqrt(i.horizon);
    let loss: number;
    let es: number;
    let z: number | null = null;
    let count: number | null = null;
    let worst: number | null = null;
    if (i.method === 'parametric') {
      const vol = need(i.volatility, 'volatility', 'the volatility per year') / 100;
      z = -lowerPoint(tail);
      const s = vol * Math.sqrt(i.horizon / 252);
      const mu = ((i.drift / 100) * i.horizon) / 252;
      loss = z * s - mu;
      es = (s * pdf(z)) / tail - mu;
    } else {
      const least = Math.max(10, Math.ceil(1 / tail - 1e-9));
      check(
        i.returns.length >= least,
        `Enter at least ${least} past returns for ${i.confidence}% confidence, or lower the confidence level.`,
        'returns',
      );
      const h = fromHistory(i.returns, tail);
      loss = h.valueAtRisk * root;
      es = h.es * root;
      count = h.m;
      worst = h.worst * 100;
    }
    return {
      valueAtRisk: loss * i.value,
      shortfall: es * i.value,
      varPct: loss * 100,
      shortfallPct: es * 100,
      note:
        loss < 0
          ? 'A negative figure means the portfolio still gains at this point in the distribution.'
          : Math.max(loss, es) > 1
            ? 'The scaled estimate exceeds the whole portfolio. An unleveraged holding cannot lose that much.'
            : null,
      z,
      tail: count,
      worst,
    };
  },
  examples: [
    {
      title: 'Ten-day 95% VaR',
      inputs: { value: 100000, confidence: 95, horizon: 10, volatility: 18 },
      outputs: {
        valueAtRisk: 5897.928339,
        shortfall: 7396.240081,
        varPct: 5.897928339,
        shortfallPct: 7.396240081,
        z: 1.644853627,
        note: null,
      },
    },
    {
      title: 'One-day 99% VaR',
      inputs: { value: 1000000, confidence: 99, horizon: 1, volatility: 25 },
      outputs: { valueAtRisk: 36636.53534, shortfall: 41973.17868, z: 2.326347874 },
    },
    {
      title: 'One year with expected growth',
      inputs: { value: 500000, confidence: 97.5, horizon: 252, volatility: 15, drift: 8 },
      outputs: { valueAtRisk: 106997.2988, shortfall: 135335.2094, varPct: 21.39945977 },
    },
    {
      title: 'From 40 days of history',
      inputs: { method: 'historical', value: 250000, confidence: 95, returns: HISTORY },
      outputs: {
        valueAtRisk: 6500,
        shortfall: 7500,
        varPct: 2.6,
        shortfallPct: 3,
        tail: 2,
        worst: 3.4,
        z: null,
      },
    },
    {
      title: 'Five days, partial tail weight',
      inputs: {
        method: 'historical',
        value: 250000,
        confidence: 92,
        horizon: 5,
        returns: HISTORY,
      },
      outputs: {
        valueAtRisk: 10062.3059,
        shortfall: 14779.01179,
        varPct: 4.024922359,
        shortfallPct: 5.911604716,
        tail: 3.2,
      },
    },
  ],
  refusals: [
    { inputs: { value: 100000 }, message: 'volatility' },
    {
      inputs: { method: 'historical', value: 100000, confidence: 99, returns: HISTORY },
      message: 'at least 100',
    },
  ],
});
