import { check, defineFormula, f, steps } from 'formulast';
import { chance, out } from '../_shared/common';
import { normBetween, normCdf, normInv, normPdf, normSf } from '../_shared/dist';
import { nist, percentileField } from '../_shared/inference';

export default defineFormula({
  title: 'Lognormal distribution',
  summary:
    'Finds probabilities and percentiles for positive, right-skewed quantities such as incomes or durations.',
  about:
    'A quantity is lognormal when its natural logarithm follows a normal distribution. It fits values built up from many multiplicative effects, such as incomes, file sizes, particle sizes, and repair times. Describe it either by μ and σ, the mean and standard deviation of the logarithm, or by the mean and standard deviation of the quantity itself. The median equals e^μ and lies below the mean. Probabilities run from 0 to 1.',
  tags: [
    'lognormal',
    'log normal',
    'skewed distribution',
    'galton distribution',
    'geometric mean',
    'percentile',
    'cdf',
    'distribution',
    'what is the probability below x',
  ],
  equation:
    'P(X ≤ x) = Φ((ln x − μ) ÷ σ)\nmean = e^(μ + σ²/2); median = e^μ; mode = e^(μ − σ²)\nvariance = (e^(σ²) − 1) e^(2μ + σ²)\nfrom mean m and sd s: σ² = ln(1 + s²/m²), μ = ln m − σ²/2',
  sources: [nist('1.3.6.6.9 Lognormal Distribution', 'eda/section3/eda3669')],
  inputs: {
    given: f.choice({
      label: 'Parameters given as',
      default: 'log',
      options: { log: 'μ and σ of the logarithm', moments: 'Mean and standard deviation' },
    }),
    center: f.number({
      label: 'μ (mean of ln X)',
      min: -100,
      max: 100,
      follows: { given: { moments: { label: 'Mean of X', min: 1e-9, max: 1e12 } } },
    }),
    spread: f.number({
      label: 'σ (std. deviation of ln X)',
      min: 0.0001,
      max: 10,
      follows: { given: { moments: { label: 'Standard deviation of X', min: 1e-12, max: 1e13 } } },
    }),
    x: f.number({ label: 'Value (x)', min: 0, max: 1e15 }),
    upper: f.optional(
      f.number({
        label: 'Upper value',
        help: 'Add this for the probability between x and here.',
        min: 0,
        max: 1e15,
      }),
    ),
    percentile: percentileField(90),
  },
  outputs: {
    probability: chance('Probability'),
    region: f.text({ label: 'Region' }),
    below: chance('P(X ≤ x)'),
    above: chance('P(X > x)'),
    density: out('Density at x'),
    mean: out('Mean'),
    median: out('Median'),
    mode: out('Mode'),
    sd: out('Standard deviation'),
    quantile: out('Value at the percentile'),
    mu: out('μ'),
    sigma: out('σ'),
    curve: f.table({ label: 'Curve', columns: { x: out('x'), density: out('Density') } }),
  },
  chart: { type: 'line', table: 'curve', x: 'x', y: ['density'], title: 'Density' },
  compute: ({ given, center, spread, x, upper, percentile }) => {
    let mu = center;
    let s = spread;
    if (given === 'moments') {
      const v = Math.log1p((spread / center) ** 2);
      s = Math.sqrt(v);
      mu = Math.log(center) - v / 2;
      check(
        s >= 1e-4 && s <= 10,
        'That spread is too extreme relative to the mean for a lognormal model.',
        'spread',
      );
    }
    const z = (v: number) => (v <= 0 ? -Infinity : (Math.log(v) - mu) / s);
    const pdf = (v: number) => (v <= 0 ? 0 : normPdf(z(v)) / (v * s));
    const below = normCdf(z(x));
    let probability = below;
    let region = `At or below ${x}`;
    if (upper !== null) {
      check(upper > x, 'The upper value must be greater than x.', 'upper');
      probability = normBetween(z(x), z(upper));
      region = `Between ${x} and ${upper}`;
    }
    const mean = Math.exp(mu + (s * s) / 2);
    const lo = s < 0.5 ? Math.exp(mu - 3.5 * s) : 0;
    const hi = Math.exp(mu + (s < 1 ? 3.5 : Math.max(1.3, 3.5 / s)) * s);
    return {
      probability,
      region,
      below,
      above: normSf(z(x)),
      density: pdf(x),
      mean,
      median: Math.exp(mu),
      mode: Math.exp(mu - s * s),
      sd: mean * Math.sqrt(Math.expm1(s * s)),
      quantile: Math.exp(mu + s * normInv(percentile / 100)),
      mu,
      sigma: s,
      curve: steps(lo, hi, 61).map((v) => ({ x: v, density: pdf(v) })),
    };
  },
  examples: [
    {
      title: 'Repair times in hours',
      inputs: { center: 1.5, spread: 0.6, x: 8 },
      outputs: {
        below: 0.8329118254,
        above: 0.1670881746,
        density: 0.05213715857,
        mean: 5.365555971,
        median: 4.48168907,
        mode: 3.126768365,
        sd: 3.532025372,
        quantile: 9.669058477,
        probability: 0.8329118254,
      },
    },
    {
      title: 'Between two values',
      inputs: { center: 0, spread: 1, x: 0.5, upper: 2, percentile: 95 },
      outputs: {
        below: 0.2441085958,
        above: 0.7558914042,
        density: 0.6274960771,
        mean: 1.648721271,
        median: 1,
        mode: 0.3678794412,
        sd: 2.161197416,
        quantile: 5.180251602,
        probability: 0.5117828084,
      },
    },
    {
      title: 'From mean and standard deviation',
      inputs: { given: 'moments', center: 50000, spread: 20000, x: 40000 },
      outputs: {
        below: 0.3495312979,
        above: 0.6504687021,
        density: 2.40243388e-5,
        mean: 50000,
        median: 46423.83454,
        mode: 40020.54702,
        sd: 20000,
        quantile: 76060.93583,
        probability: 0.3495312979,
      },
    },
  ],
  refusals: [{ inputs: { center: 0, spread: 1, x: 2, upper: 1 }, message: 'greater than x' }],
});
