import { check, defineFormula, f, steps } from 'formulast';
import { chance, confidence, out } from '../_shared/common';
import { betaTails } from '../_shared/dist';
import { betaInv, between, lbeta, maybe, nist } from '../_shared/inference';

export default defineFormula({
  title: 'Beta distribution',
  summary:
    'Describes uncertainty about a rate or proportion, with probabilities and a credible interval.',
  about:
    'The beta distribution covers values between 0 and 1, which makes it the standard model for an uncertain rate. Give the shape parameters α and β directly, or give observed successes and failures to update a prior belief. Starting from a flat prior of α = β = 1, the posterior is Beta(1 + successes, 1 + failures). The credible interval leaves equal probability in each tail. All values here are fractions between 0 and 1.',
  tags: [
    'beta distribution',
    'credible interval',
    'bayesian',
    'posterior',
    'conversion rate',
    'beta binomial',
    'proportion',
    'distribution',
    'how sure am i about this rate',
  ],
  equation:
    'f(x) = x^(α − 1)(1 − x)^(β − 1) ÷ B(α, β)\nmean = α ÷ (α + β)\nvariance = αβ ÷ ((α + β)²(α + β + 1))\nposterior: α = α₀ + successes, β = β₀ + failures',
  sources: [
    nist('1.3.6.6.17 Beta Distribution', 'eda/section3/eda366h'),
    { title: 'A. Gelman et al., Bayesian Data Analysis, 3rd ed. (2013), chapter 2' },
  ],
  inputs: {
    given: f.choice({
      label: 'Start from',
      default: 'counts',
      options: { counts: 'Observed successes and failures', shape: 'Shape parameters α and β' },
    }),
    successes: f.optional(
      f.integer({ label: 'Successes', min: 0, max: 100000, when: { given: 'counts' } }),
    ),
    failures: f.optional(
      f.integer({ label: 'Failures', min: 0, max: 100000, when: { given: 'counts' } }),
    ),
    priorA: f.number({
      label: 'Prior α',
      min: 0.1,
      max: 10000,
      default: 1,
      advanced: true,
      when: { given: 'counts' },
    }),
    priorB: f.number({
      label: 'Prior β',
      min: 0.1,
      max: 10000,
      default: 1,
      advanced: true,
      when: { given: 'counts' },
    }),
    a: f.optional(f.number({ label: 'α', min: 0.1, max: 100000, when: { given: 'shape' } })),
    b: f.optional(f.number({ label: 'β', min: 0.1, max: 100000, when: { given: 'shape' } })),
    x: f.number({ label: 'Rate (x)', help: 'A fraction between 0 and 1.', min: 0, max: 1 }),
    upper: f.optional(
      f.number({
        label: 'Upper rate',
        help: 'Add this for the probability between x and here.',
        min: 0,
        max: 1,
      }),
    ),
    level: confidence,
  },
  outputs: {
    probability: chance('Probability'),
    region: f.text({ label: 'Region' }),
    mean: out('Mean'),
    low: out('Credible interval lower bound'),
    high: out('Credible interval upper bound'),
    below: chance('P(X ≤ x)'),
    above: chance('P(X > x)'),
    median: out('Median'),
    mode: maybe('Mode', 'Defined when both shapes exceed 1, or at an endpoint.'),
    sd: out('Standard deviation'),
    density: maybe('Density at x'),
    alpha: out('α used'),
    beta: out('β used'),
    curve: f.table({ label: 'Curve', columns: { x: out('x'), density: out('Density') } }),
  },
  chart: { type: 'line', table: 'curve', x: 'x', y: ['density'], title: 'Density' },
  compute: (i) => {
    let a: number;
    let b: number;
    if (i.given === 'counts') {
      check(i.successes !== null, 'Enter the number of successes.', 'successes');
      check(i.failures !== null, 'Enter the number of failures.', 'failures');
      a = i.priorA + i.successes;
      b = i.priorB + i.failures;
    } else {
      check(i.a !== null, 'Enter α.', 'a');
      check(i.b !== null, 'Enter β.', 'b');
      a = i.a;
      b = i.b;
    }
    const lb = lbeta(a, b);
    const pdf = (x: number): number | null => {
      if (x === 0) return a < 1 ? null : a === 1 ? b : 0;
      if (x === 1) return b < 1 ? null : b === 1 ? a : 0;
      return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - lb);
    };
    const t = betaTails(a, b, i.x);
    let probability = t[0];
    let region = `At or below ${i.x}`;
    if (i.upper !== null) {
      check(i.upper > i.x, 'The upper rate must be greater than x.', 'upper');
      probability = between(t, betaTails(a, b, i.upper));
      region = `Between ${i.x} and ${i.upper}`;
    }
    const tail = (1 - i.level / 100) / 2;
    const mean = a / (a + b);
    const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
    let mode: number | null = null;
    if (a > 1 && b > 1) mode = (a - 1) / (a + b - 2);
    else if (a <= 1 && b > 1) mode = 0;
    else if (b <= 1 && a > 1) mode = 1;
    const wide = sd > 0.08;
    let lo = wide ? 0 : Math.max(0, mean - 4.5 * sd);
    let hi = wide ? 1 : Math.min(1, mean + 4.5 * sd);
    if (lo === 0 && a < 1) lo = (hi - lo) / 200;
    if (hi === 1 && b < 1) hi -= (hi - lo) / 200;
    return {
      probability,
      region,
      mean,
      low: betaInv(tail, a, b),
      high: betaInv(1 - tail, a, b),
      below: t[0],
      above: t[1],
      median: betaInv(0.5, a, b),
      mode,
      sd,
      density: pdf(i.x),
      alpha: a,
      beta: b,
      curve: steps(lo, hi, 61).map((x) => ({ x, density: pdf(x)! })),
    };
  },
  examples: [
    {
      title: '12 conversions in 100 visits',
      inputs: { successes: 12, failures: 88, x: 0.1 },
      outputs: {
        probability: 0.2080576886,
        below: 0.2080576886,
        above: 0.7919423114,
        mean: 0.1274509804,
        median: 0.1250139386,
        sd: 0.03285851222,
        low: 0.07035018147,
        high: 0.1983450633,
      },
    },
    {
      title: 'Beta(2, 5) between 0.2 and 0.4',
      inputs: { given: 'shape', a: 2, b: 5, x: 0.2, upper: 0.4, level: 90 },
      outputs: {
        probability: 0.42208,
        below: 0.34464,
        above: 0.65536,
        mean: 0.2857142857,
        median: 0.2644499833,
        sd: 0.1597191412,
        low: 0.06284989171,
        high: 0.5818034093,
      },
    },
    {
      title: 'U-shaped Beta(0.5, 0.5)',
      inputs: { given: 'shape', a: 0.5, b: 0.5, x: 0.1 },
      outputs: {
        probability: 0.2048327647,
        below: 0.2048327647,
        above: 0.7951672353,
        mean: 0.5,
        median: 0.5,
        sd: 0.3535533906,
        low: 0.001541333133,
        high: 0.9984586669,
      },
    },
    {
      title: 'No failures yet, Jeffreys prior',
      inputs: { successes: 20, failures: 0, priorA: 0.5, priorB: 0.5, x: 0.9 },
      outputs: {
        probability: 0.03883916981,
        below: 0.03883916981,
        above: 0.9611608302,
        mean: 0.9761904762,
        median: 0.9888308309,
        sd: 0.03250358748,
        low: 0.8833610171,
        high: 0.9999757535,
      },
    },
  ],
  refusals: [{ inputs: { given: 'shape', a: 2, x: 0.5 }, message: 'Enter β' }],
});
