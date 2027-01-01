import { defineFormula, f } from 'formulast';
import {
  alpha,
  describe,
  intervalHigh,
  intervalLow,
  out,
  tails,
  tOutputs,
  tTest,
  value,
} from '../_shared/common';

export default defineFormula({
  title: 'Paired t-test',
  summary: 'Tests whether paired measurements, such as before and after, changed on average.',
  about:
    'Use a paired t-test when each value in one column belongs with the value beside it: the same person measured twice, or matched twins. Pairing removes differences between subjects, which usually makes the test more sensitive. Each change is after minus before. The changes should be independent of one another and roughly symmetric. The interval is two-sided at 1 − α.',
  tags: [
    't test',
    'dependent samples',
    'before and after',
    'repeated measures',
    'matched pairs',
    'hypothesis test',
    'p value',
    'did it change after treatment',
  ],
  equation: 'd = after − before\nt = d̄ ÷ (s_d ÷ √n)\ndf = n − 1',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 7.3.1.1 Analysis of paired observations',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section3/prc311.htm',
    },
  ],
  inputs: {
    pairs: f.table({
      label: 'Paired measurements',
      columns: { before: value('Before'), after: value('After') },
      min: 2,
      max: 500,
    }),
    tail: tails('After is greater', 'After is less'),
    alpha,
  },
  outputs: {
    ...tOutputs,
    change: out('Mean change'),
    lower: intervalLow,
    upper: intervalHigh,
    effect: out('Cohen’s d (paired)'),
  },
  compute: ({ pairs, tail, alpha }) => {
    const { n, m, s } = describe(
      pairs.map((r) => r.after - r.before),
      'pairs',
    );
    const se = s / Math.sqrt(n);
    const r = tTest(m, se, n - 1, tail, alpha);
    return {
      pValue: r.p,
      conclusion: r.conclusion,
      t: r.t,
      df: n - 1,
      critical: r.critical,
      standardError: se,
      change: m,
      lower: m - r.half,
      upper: m + r.half,
      effect: m / s,
    };
  },
  examples: [
    {
      title: 'Scores before and after training',
      inputs: {
        pairs: [
          { before: 72, after: 75 },
          { before: 68, after: 70 },
          { before: 75, after: 74 },
          { before: 80, after: 86 },
          { before: 66, after: 70 },
          { before: 71, after: 73 },
          { before: 77, after: 81 },
          { before: 69, after: 70 },
        ],
      },
      outputs: {
        t: 3.479350852,
        pValue: 0.01027526513,
        df: 7,
        change: 2.625,
        lower: 0.8410066851,
        upper: 4.408993315,
      },
    },
    {
      title: 'Testing for a decrease',
      inputs: {
        pairs: [
          { before: 12, after: 10 },
          { before: 15, after: 15 },
          { before: 11, after: 8 },
          { before: 14, after: 13 },
        ],
        tail: 'less',
      },
      outputs: {
        change: -1.5,
        pValue: 0.05136403943,
      },
    },
  ],
});
