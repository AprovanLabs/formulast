import { check, defineFormula, f } from 'formulast';
import { alpha, out, pValue, tails, verdict, verdictField } from '../_shared/common';
import { normIsf } from '../_shared/dist';
import { binomTest, clopperPearson, count, scipy, wilson, zP } from '../_shared/inference';

export default defineFormula({
  title: 'One-proportion test',
  summary: 'Tests whether an observed proportion differs from a target, with exact and z tests.',
  about:
    'Give the number of successes, the number of trials, and the proportion expected under the null hypothesis. The exact binomial test is valid for any sample size; its two-sided p-value adds every outcome no more likely than the one observed. The z test is the textbook normal approximation and is dependable when both expected counts are at least about 10. The automatic setting uses the exact test below that and the z test otherwise. The interval is two-sided at 1 − α: Clopper–Pearson with the exact test and Wilson with the z test. Trials are assumed independent with a constant success chance.',
  tags: [
    'one proportion z test',
    'binomial test',
    'exact binomial test',
    'proportion test',
    'sign test',
    'hypothesis test',
    'p value',
    'is this coin fair',
  ],
  equation:
    'p̂ = x ÷ n\nz = (p̂ − p₀) ÷ √(p₀(1 − p₀) ÷ n)\nexact: P(X = k) = C(n, k) p₀ᵏ (1 − p₀)ⁿ⁻ᵏ',
  sources: [
    scipy('binomtest'),
    {
      title:
        'C. J. Clopper and E. S. Pearson, The use of confidence or fiducial limits illustrated in the case of the binomial, Biometrika 26 (1934)',
    },
  ],
  inputs: {
    successes: count('Successes', 1e6),
    trials: count('Trials', 1e6, undefined, 1),
    target: f.percent({ label: 'Hypothesized proportion', min: 0.01, max: 99.99 }),
    tail: tails('Greater than target (one-sided)', 'Less than target (one-sided)'),
    method: f.choice({
      label: 'Test',
      default: 'auto',
      options: { auto: 'Automatic', exact: 'Exact binomial', z: 'z test' },
    }),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    used: f.text({ label: 'Test used' }),
    observed: f.percent({ label: 'Observed proportion' }),
    low: f.percent({ label: 'Interval lower bound', help: 'Two-sided interval at 1 − α.' }),
    high: f.percent({ label: 'Interval upper bound', help: 'Two-sided interval at 1 − α.' }),
    interval: f.text({ label: 'Interval method' }),
    exactP: out('Exact p-value'),
    z: out('z statistic'),
    zP: out('z test p-value'),
  },
  compute: ({ successes: x, trials: n, target, tail, method, alpha }) => {
    check(x <= n, 'Successes can’t exceed trials.', 'successes');
    const p0 = target / 100;
    const z = (x / n - p0) / Math.sqrt((p0 * (1 - p0)) / n);
    const zp = zP(z, tail);
    const exactP = binomTest(x, n, p0, tail);
    const exact =
      method === 'exact' || (method === 'auto' && Math.min(n * p0, n * (1 - p0)) < 10 - 1e-9);
    const p = exact ? exactP : zp;
    const [lo, hi] = exact ? clopperPearson(x, n, alpha) : wilson(x, n, normIsf(alpha / 2));
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      used: exact ? 'Exact binomial test' : 'One-proportion z test',
      observed: (100 * x) / n,
      low: 100 * lo,
      high: 100 * hi,
      interval: exact ? 'Clopper–Pearson' : 'Wilson score',
      exactP,
      z,
      zP: zp,
    };
  },
  examples: [
    {
      title: 'Survey of 200 customers',
      inputs: { successes: 118, trials: 200, target: 50 },
      outputs: {
        pValue: 0.01090949836,
        exactP: 0.01313035594,
        z: 2.545584412,
        zP: 0.01090949836,
        low: 52.07645903,
        high: 65.58432509,
      },
    },
    {
      title: 'Small sample, exact',
      inputs: { successes: 7, trials: 20, target: 15 },
      outputs: {
        pValue: 0.02193510086,
        exactP: 0.02193510086,
        z: 2.504897164,
        zP: 0.01224870004,
        low: 15.39092048,
        high: 59.21885345,
      },
    },
    {
      title: 'Fewer defects than 10%',
      inputs: { successes: 3, trials: 80, target: 10, tail: 'less' },
      outputs: {
        pValue: 0.03530625848,
        exactP: 0.03530625848,
        z: -1.863389981,
        zP: 0.03120370928,
        low: 0.7801187266,
        high: 10.5701985,
      },
    },
    {
      title: 'Below target, two-sided exact',
      inputs: { successes: 682, trials: 925, target: 75, method: 'exact' },
      outputs: {
        pValue: 0.3824915596,
        exactP: 0.3824915596,
        z: -0.892208516,
        zP: 0.3722811785,
        low: 70.76682641,
        high: 76.54065582,
      },
    },
    {
      title: 'No successes',
      inputs: { successes: 0, trials: 30, target: 10, tail: 'less' },
      outputs: {
        pValue: 0.04239115828,
        exactP: 0.04239115828,
        z: -1.825741858,
        zP: 0.03394457743,
        low: 0,
        high: 11.57033082,
      },
    },
  ],
  refusals: [{ inputs: { successes: 11, trials: 10, target: 50 }, message: 'exceed' }],
});
