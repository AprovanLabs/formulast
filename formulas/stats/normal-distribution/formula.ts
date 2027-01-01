import { check, defineFormula, f } from 'formulast';
import { chance, out, spread, value } from '../_shared/common';
import { normBetween, normCdf, normInv, normPdf, normSf } from '../_shared/dist';

export default defineFormula({
  title: 'Normal distribution',
  summary: 'Finds probabilities under a bell curve, or the value at a given percentile.',
  about:
    'Use this for measurements that cluster symmetrically around an average, such as heights or manufacturing tolerances. Give one value to get the chance of falling below or above it, and add a second value for the chance of falling between them. The inverse result turns a percentile back into a value. Probabilities run from 0 to 1.',
  tags: [
    'bell curve',
    'gaussian',
    'cumulative probability',
    'cdf',
    'inverse normal',
    'percentile',
    'z table',
    'distribution',
    'what is the probability below x',
  ],
  equation: 'z = (x − μ) ÷ σ\nP(X < x) = Φ(z)\nP(a < X < b) = Φ(z_b) − Φ(z_a)\nx = μ + σ Φ⁻¹(p)',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.6.6.1 Normal Distribution',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda3661.htm',
    },
  ],
  inputs: {
    mean: value('Mean (μ)'),
    sd: spread('Standard deviation (σ)'),
    x: value('Value (x)'),
    upper: f.optional(value('Upper value', 'Add this for the probability between x and here.')),
    percentile: f.percent({
      label: 'Percentile to look up',
      min: 0.0001,
      max: 99.9999,
      default: 95,
      advanced: true,
    }),
  },
  outputs: {
    probability: chance('Probability'),
    region: f.text({ label: 'Region' }),
    below: chance('P(X < x)'),
    above: chance('P(X > x)'),
    outside: f.optional(chance('P(outside the range)')),
    density: out('Density at x'),
    inverse: out('Value at the percentile'),
  },
  compute: ({ mean, sd, x, upper, percentile }) => {
    const z = (x - mean) / sd;
    const below = normCdf(z);
    const above = normSf(z);
    const density = normPdf(z) / sd;
    const inverse = mean + sd * normInv(percentile / 100);
    if (upper === null)
      return {
        probability: below,
        region: `Below ${x}`,
        below,
        above,
        outside: null,
        density,
        inverse,
      };
    check(upper > x, 'The upper value must be greater than x.', 'upper');
    const z2 = (upper - mean) / sd;
    const between = normBetween(z, z2);
    return {
      probability: between,
      region: `Between ${x} and ${upper}`,
      below,
      above,
      outside: Math.min(1, below + normSf(z2)),
      density,
      inverse,
    };
  },
  examples: [
    {
      title: 'Adult heights in a range',
      inputs: { mean: 170, sd: 8, x: 165, upper: 185 },
      outputs: {
        probability: 0.7036181092,
        below: 0.265985529,
        outside: 0.2963818908,
        density: 0.04102012107,
        inverse: 183.158829,
      },
    },
    {
      title: 'Standard normal below 1.96',
      inputs: { mean: 0, sd: 1, x: 1.96, percentile: 99, upper: null },
      outputs: { probability: 0.9750021049, above: 0.02499789515, inverse: 2.326347874 },
    },
    {
      title: 'Far upper tail',
      inputs: { mean: 0, sd: 1, x: 8, upper: 9 },
      outputs: { probability: 6.219831986e-16 },
      tolerance: 1e-22,
    },
  ],
  refusals: [{ inputs: { mean: 0, sd: 1, x: 2, upper: 1 }, message: 'greater than x' }],
});
