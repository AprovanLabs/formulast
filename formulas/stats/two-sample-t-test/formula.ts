import { check, defineFormula, f } from 'formulast';
import {
  alpha,
  intervalHigh,
  intervalLow,
  moments,
  out,
  sample,
  tails,
  tOutputs,
  tTest,
} from '../_shared/common';

export default defineFormula({
  title: 'Two-sample t-test',
  summary: 'Tests whether two independent groups have different means.',
  about:
    'Use this to compare averages from two separate groups, such as customers who saw different designs. The default Welch test doesn’t assume the groups vary equally and is the safer choice. The pooled Student test assumes equal variances. Differences are group 1 minus group 2. If the same subjects appear in both lists, use a paired t-test. Cohen’s d uses the pooled standard deviation, and the interval is two-sided at 1 − α.',
  tags: [
    't test',
    'welch',
    'student t',
    'independent samples',
    'hypothesis test',
    'p value',
    'compare means',
    'cohens d',
    'is the difference significant',
  ],
  equation:
    't = (x̄₁ − x̄₂) ÷ SE\nWelch SE = √(s₁²/n₁ + s₂²/n₂)\nWelch df = SE⁴ ÷ [(s₁²/n₁)²/(n₁ − 1) + (s₂²/n₂)²/(n₂ − 1)]\npooled s² = [(n₁ − 1)s₁² + (n₂ − 1)s₂²] ÷ (n₁ + n₂ − 2)',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 7.3.1 Do two processes have the same mean?',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section3/prc31.htm',
    },
  ],
  inputs: {
    first: sample('Group 1'),
    second: sample('Group 2'),
    tail: tails('Group 1 is greater', 'Group 1 is less'),
    equalVariance: f.boolean({ label: 'Assume equal variances (pooled test)', default: false }),
    alpha,
  },
  outputs: {
    ...tOutputs,
    difference: out('Difference in means'),
    lower: intervalLow,
    upper: intervalHigh,
    mean1: out('Mean of group 1'),
    mean2: out('Mean of group 2'),
    effect: out('Cohen’s d'),
  },
  compute: ({ first, second, tail, equalVariance, alpha }) => {
    const a = moments(first);
    const b = moments(second);
    check(
      a.s > 0 || b.s > 0,
      'Neither group has any spread. Enter values that vary in at least one group.',
      'first',
    );
    const pooled = ((a.n - 1) * a.s ** 2 + (b.n - 1) * b.s ** 2) / (a.n + b.n - 2);
    const va = a.s ** 2 / a.n;
    const vb = b.s ** 2 / b.n;
    const se = equalVariance ? Math.sqrt(pooled * (1 / a.n + 1 / b.n)) : Math.sqrt(va + vb);
    const df = equalVariance
      ? a.n + b.n - 2
      : (va + vb) ** 2 / (va ** 2 / (a.n - 1) + vb ** 2 / (b.n - 1));
    const difference = a.m - b.m;
    const r = tTest(difference, se, df, tail, alpha);
    return {
      pValue: r.p,
      conclusion: r.conclusion,
      t: r.t,
      df,
      critical: r.critical,
      standardError: se,
      difference,
      lower: difference - r.half,
      upper: difference + r.half,
      mean1: a.m,
      mean2: b.m,
      effect: difference / Math.sqrt(pooled),
    };
  },
  examples: [
    {
      title: 'Two production lines, Welch',
      inputs: {
        first: [23.1, 25.4, 22.8, 26.0, 24.7, 25.9, 23.6, 24.2],
        second: [21.5, 22.9, 24.1, 20.8, 22.3, 23.0, 21.9],
      },
      outputs: {
        t: 3.497818278,
        pValue: 0.003931299127,
        df: 12.99799216,
        lower: 0.8049982784,
        upper: 3.405716007,
      },
    },
    {
      title: 'Pooled test, one-sided',
      inputs: {
        first: [23.1, 25.4, 22.8, 26.0, 24.7, 25.9, 23.6, 24.2],
        second: [21.5, 22.9, 24.1, 20.8, 22.3, 23.0, 21.9],
        equalVariance: true,
        tail: 'greater',
      },
      outputs: {
        t: 3.465186469,
        pValue: 0.002092180337,
        df: 13,
        critical: 1.770933396,
      },
    },
    {
      title: 'Unequal spreads',
      inputs: { first: [10, 30, 50, 20], second: [24, 25, 26, 25, 24, 26] },
      outputs: {
        df: 3.010975419,
        pValue: 0.7889011443,
      },
    },
    {
      title: 'One group with no spread',
      inputs: { first: [5, 5, 5, 5], second: [6, 7, 8, 6] },
      outputs: { t: -3.655630775, df: 3, pValue: 0.035352847 },
    },
  ],
  refusals: [{ inputs: { first: [0.1, 0.1, 0.1], second: [2, 2, 2] }, message: 'Neither group' }],
});
