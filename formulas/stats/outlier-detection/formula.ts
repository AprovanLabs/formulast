import { check, defineFormula, f, formatNumber, mean, median, quantile } from 'formulast';
import { alpha, describe, linked, out, sample } from '../_shared/common';
import { tIsf } from '../_shared/dist';

const DEFAULTS = { iqr: 1.5, modified: 3.5, z: 3 };

export default defineFormula({
  title: 'Outlier detection',
  summary: 'Flags unusual values in a list using Tukey fences, z-scores, or Grubbs’ test.',
  about:
    'Tukey’s fences mark values more than 1.5 interquartile ranges beyond the quartiles and work well for a first look. The modified z-score relies on the median, so several outliers can’t hide one another; its usual cutoff is 3.5. The plain z-score (cutoff 3) is easily distorted by the outliers themselves and can’t exceed (n − 1)/√n, so it needs at least 11 values at the usual cutoff. Grubbs’ test checks only the single most extreme value and assumes otherwise normal data. A flagged value deserves investigation and isn’t automatically an error.',
  tags: [
    'outliers',
    'tukey',
    'iqr',
    'grubbs test',
    'modified z score',
    'anomaly',
    'box plot',
    'mad',
    'which values are outliers',
  ],
  equation:
    'Tukey: [Q1 − k·IQR, Q3 + k·IQR]\nmodified z = 0.6745 (x − median) ÷ MAD\nz = (x − mean) ÷ s\nGrubbs G = max|x − mean| ÷ s\nG crit = (n − 1)/√n × √(t² ÷ (n − 2 + t²)), t at α/(2n) with n − 2 df',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.5.17 Detection of Outliers',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda35h.htm',
    },
    { title: 'B. Iglewicz and D. Hoaglin, How to Detect and Handle Outliers (1993)' },
  ],
  inputs: {
    values: sample('Values', 3),
    method: f.choice({
      label: 'Method',
      default: 'iqr',
      options: {
        iqr: 'Tukey fences (IQR)',
        modified: 'Modified z-score (median)',
        z: 'Z-score',
        grubbs: 'Grubbs’ test',
      },
    }),
    threshold: f.optional(
      f.number({
        label: 'Cutoff',
        min: 0.1,
        max: 100,
        default: DEFAULTS.iqr,
        advanced: true,
        when: { method: ['iqr', 'modified', 'z'] },
        follows: {
          method: {
            iqr: { label: 'Cutoff (IQRs beyond the quartiles)', default: DEFAULTS.iqr },
            modified: { label: 'Cutoff (modified z-score)', default: DEFAULTS.modified },
            z: { label: 'Cutoff (z-score)', default: DEFAULTS.z },
          },
        },
      }),
    ),
    alpha: linked(alpha, { when: { method: 'grubbs' } }),
  },
  outputs: {
    count: f.integer({ label: 'Outliers found' }),
    lower: out('Lower fence'),
    upper: out('Upper fence'),
    cutoff: f.number({
      label: 'Cutoff used',
      follows: { method: { grubbs: { label: 'Critical G' } } },
    }),
    cleanedMean: out('Mean without outliers'),
    outliers: f.table({
      label: 'Outliers',
      max: 1000,
      columns: {
        position: f.integer({ label: 'Position' }),
        value: out('Value'),
        score: f.number({
          label: 'Score',
          follows: {
            method: {
              iqr: { label: 'IQRs beyond quartile' },
              modified: { label: 'Modified z' },
              z: { label: 'z-score' },
              grubbs: { label: 'G' },
            },
          },
        }),
      },
    }),
  },
  compute: ({ values, method, threshold, alpha }) => {
    const { n, m, s } = describe(values, 'values');
    let lower: number;
    let upper: number;
    let cutoff: number;
    let score: (x: number) => number;
    if (method === 'iqr') {
      cutoff = threshold ?? DEFAULTS.iqr;
      const q1 = quantile(values, 0.25);
      const q3 = quantile(values, 0.75);
      const iqr = q3 - q1;
      check(
        iqr > 0,
        'The middle half of these values is identical, so the IQR is zero. Try Grubbs’ test.',
        'method',
      );
      lower = q1 - cutoff * iqr;
      upper = q3 + cutoff * iqr;
      score = (x) => (x > q3 ? (x - q3) / iqr : x < q1 ? (x - q1) / iqr : 0);
    } else if (method === 'modified') {
      cutoff = threshold ?? DEFAULTS.modified;
      const med = median(values);
      const mad = median(values.map((x) => Math.abs(x - med)));
      check(
        mad > 0,
        'Over half of these values are identical, so the MAD is zero. Try Grubbs’ test.',
        'method',
      );
      const unit = mad / 0.6745;
      lower = med - cutoff * unit;
      upper = med + cutoff * unit;
      score = (x) => (x - med) / unit;
    } else {
      if (method === 'grubbs') {
        const t = tIsf(alpha / (2 * n), n - 2);
        cutoff = ((n - 1) / Math.sqrt(n)) * Math.sqrt((t * t) / (n - 2 + t * t));
      } else {
        cutoff = threshold ?? DEFAULTS.z;
        const most = (n - 1) / Math.sqrt(n);
        check(
          cutoff < most * (1 - 1e-12),
          `With ${n} values the largest possible z-score is ${formatNumber(most, { decimals: 2 })}, so a cutoff of ${cutoff} finds nothing. Try the modified z-score or Grubbs’ test.`,
          'method',
        );
      }
      lower = m - cutoff * s;
      upper = m + cutoff * s;
      score = (x) => (x - m) / s;
    }
    let outliers = values
      .map((value, i) => ({ position: i + 1, value, score: score(value) }))
      .filter((o) => Math.abs(o.score) > cutoff);
    if (method === 'grubbs' && outliers.length > 1)
      outliers = [outliers.reduce((a, b) => (Math.abs(b.score) > Math.abs(a.score) ? b : a))];
    const gone = new Set(outliers.map((o) => o.position - 1));
    const kept = values.filter((_, i) => !gone.has(i));
    return {
      count: outliers.length,
      lower,
      upper,
      cutoff,
      cleanedMean: kept.length ? mean(kept) : m,
      outliers,
    };
  },
  examples: [
    {
      title: 'One stray measurement',
      inputs: { values: [12.1, 11.8, 12.4, 12.0, 11.9, 12.3, 12.2, 18.5, 12.0, 11.7] },
      outputs: {
        count: 1,
        lower: 11.4,
        upper: 12.8,
        outliers: [{ position: 8, value: 18.5 }],
        cleanedMean: 12.04444444,
      },
    },
    {
      title: 'Grubbs’ test on the NIST example',
      inputs: {
        values: [199.31, 199.53, 200.19, 200.82, 201.92, 201.95, 202.18, 245.57],
        method: 'grubbs',
      },
      outputs: { count: 1, cutoff: 2.126645, outliers: [{ value: 245.57, score: 2.468765 }] },
      tolerance: 0.00001,
    },
    {
      title: 'Modified z-score',
      inputs: {
        values: [12.1, 11.8, 12.4, 12.0, 11.9, 12.3, 12.2, 18.5, 12.0, 11.7],
        method: 'modified',
      },
      outputs: { count: 1, cutoff: 3.5, outliers: [{ score: 21.752625 }] },
    },
    {
      title: 'Z-score with a cutoff of 2',
      inputs: {
        values: [12.1, 11.8, 12.4, 12.0, 11.9, 12.3, 12.2, 18.5, 12.0, 11.7],
        method: 'z',
        threshold: 2,
      },
      outputs: { count: 1, outliers: [{ score: 2.830164576 }] },
    },
  ],
  refusals: [
    {
      inputs: { values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 1000], method: 'z' },
      message: 'largest possible z-score is 2.85',
    },
  ],
});
