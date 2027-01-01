import { defineFormula, f } from 'formulast';
import {
  alpha,
  BIG,
  describe,
  intervalHigh,
  intervalLow,
  out,
  sample,
  tails,
  tOutputs,
  tTest,
} from '../_shared/common';

export default defineFormula({
  title: 'One-sample t-test',
  summary: 'Tests whether the mean of a sample differs from a reference value.',
  about:
    'Use a one-sample t-test to ask whether your measurements are consistent with a target, such as a labeled weight or a historical average. It assumes independent observations. With small samples the data should be roughly symmetric and free of strong outliers. The interval is always two-sided at a confidence of 1 − α. Cohen’s d expresses the gap in standard deviations; around 0.2 is often called small, 0.5 medium, and 0.8 large.',
  tags: [
    't test',
    'student t',
    'hypothesis test',
    'p value',
    'significance',
    'cohens d',
    'mean comparison',
    'is my mean different',
  ],
  equation: 't = (x̄ − μ₀) ÷ (s ÷ √n)\ndf = n − 1\nCohen’s d = (x̄ − μ₀) ÷ s',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 7.2.2 Are the data consistent with the assumed process mean?',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section2/prc22.htm',
    },
  ],
  inputs: {
    values: sample('Sample values'),
    reference: f.number({ label: 'Reference mean (μ₀)', min: -BIG, max: BIG, default: 0 }),
    tail: tails('Greater than μ₀', 'Less than μ₀'),
    alpha,
  },
  outputs: {
    ...tOutputs,
    mean: out('Sample mean'),
    sd: out('Sample standard deviation'),
    lower: intervalLow,
    upper: intervalHigh,
    effect: out('Cohen’s d'),
  },
  compute: ({ values, reference, tail, alpha }) => {
    const { n, m, s } = describe(values, 'values');
    const se = s / Math.sqrt(n);
    const r = tTest(m - reference, se, n - 1, tail, alpha);
    return {
      pValue: r.p,
      conclusion: r.conclusion,
      t: r.t,
      df: n - 1,
      critical: r.critical,
      standardError: se,
      mean: m,
      sd: s,
      lower: m - r.half,
      upper: m + r.half,
      effect: (m - reference) / s,
    };
  },
  examples: [
    {
      title: 'Fill weights against a target of 5.2',
      inputs: { values: [5.1, 4.9, 5.6, 5.8, 6.0, 5.4, 5.7, 5.3, 6.2, 5.5], reference: 5.2 },
      outputs: {
        t: 2.78151795,
        pValue: 0.02134773491,
        df: 9,
        critical: 2.262157163,
        lower: 5.265351466,
        upper: 5.834648534,
        effect: 0.8795932074,
      },
    },
    {
      title: 'One-sided test for a shortfall',
      inputs: {
        values: [5.1, 4.9, 5.6, 5.8, 6.0, 5.4, 5.7, 5.3, 6.2, 5.5],
        reference: 5.7,
        tail: 'less',
        alpha: 0.01,
      },
      outputs: {
        pValue: 0.1318566401,
        critical: -2.821437925,
        conclusion: 'Not significant at α = 0.01',
      },
    },
  ],
  refusals: [{ inputs: { values: [3, 3, 3] }, message: 'no spread' }],
});
