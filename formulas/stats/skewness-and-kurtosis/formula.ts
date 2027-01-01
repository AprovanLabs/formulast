import { defineFormula, f } from 'formulast';
import { alpha, describe, out, sample } from '../_shared/common';
import { chi2Sf } from '../_shared/dist';
import { maybe, nist, scipy } from '../_shared/inference';

export default defineFormula({
  title: 'Skewness and kurtosis',
  summary:
    'Measures how lopsided and heavy-tailed a data set is, and checks whether it looks normal.',
  about:
    'Skewness above 0 means a longer tail on the right, and below 0 a longer tail on the left. Excess kurtosis is 0 for a normal distribution and positive when extreme values are more common. The default estimates adjust for sample size, as spreadsheets do with SKEW and KURT. The normality check is D’Agostino and Pearson’s K² test, which always uses the unadjusted moments. It needs at least 8 values and is most dependable from 20. A large p-value only means the data give no clear evidence against normality. The verbal reading of skewness follows a common rule of thumb with cutoffs at 0.5 and 1.',
  tags: [
    'skewness',
    'kurtosis',
    'normality test',
    'dagostino pearson',
    'skewed data',
    'heavy tails',
    'excess kurtosis',
    'is my data normally distributed',
    'distribution shape',
  ],
  equation:
    'mₖ = Σ(x − mean)ᵏ ÷ n\ng₁ = m₃ ÷ m₂^1.5; g₂ = m₄ ÷ m₂² − 3\nG₁ = g₁ √(n(n − 1)) ÷ (n − 2)\nG₂ = (n − 1) ÷ ((n − 2)(n − 3)) × ((n + 1)g₂ + 6)\nK² = Z(g₁)² + Z(kurtosis)², compared with χ² on 2 df',
  sources: [
    nist('1.3.5.11 Measures of Skewness and Kurtosis', 'eda/section3/eda35b'),
    {
      title:
        'D. N. Joanes and C. A. Gill, Comparing measures of sample skewness and kurtosis, The Statistician 47 (1998)',
    },
    {
      title:
        'R. B. D’Agostino, A. Belanger and R. B. D’Agostino Jr., A suggestion for using powerful and informative tests of normality, The American Statistician 44 (1990)',
    },
    scipy('normaltest'),
  ],
  inputs: {
    values: sample('Numbers', 4, 'At least 4 values; the normality check needs 8.'),
    adjusted: f.boolean({
      label: 'Adjust for sample size',
      help: 'Turn off for the unadjusted moment estimates.',
      default: true,
      advanced: true,
    }),
    alpha,
  },
  outputs: {
    skewness: out('Skewness'),
    kurtosis: out('Excess kurtosis'),
    shape: f.text({ label: 'Shape' }),
    normality: f.text({ label: 'Normality check' }),
    pValue: maybe('p-value'),
    k2: maybe('K² statistic'),
    skewZ: maybe('Skewness z'),
    kurtZ: maybe('Kurtosis z'),
    skewSe: maybe('Std. error of skewness'),
    kurtSe: maybe('Std. error of kurtosis'),
    count: f.integer({ label: 'Count' }),
  },
  compute: ({ values, adjusted, alpha }) => {
    const { n, m, s } = describe(values, 'values');
    let m2 = 0;
    let m3 = 0;
    let m4 = 0;
    for (const x of values) {
      const d = (x - m) / s;
      const q = d * d;
      m2 += q;
      m3 += q * d;
      m4 += q * q;
    }
    m2 /= n;
    m3 /= n;
    m4 /= n;
    const g1 = m3 / m2 ** 1.5;
    const b2 = m4 / (m2 * m2);
    const g2 = b2 - 3;
    const skewness = adjusted ? (g1 * Math.sqrt(n * (n - 1))) / (n - 2) : g1;
    const kurtosis = adjusted ? ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * g2 + 6) : g2;
    const size = Math.abs(skewness);
    const side = skewness > 0 ? 'right' : 'left';
    const shape =
      size < 0.5
        ? 'Roughly symmetric'
        : `${size <= 1 ? 'Moderately' : 'Strongly'} skewed to the ${side}`;
    const skewSe = adjusted ? Math.sqrt((6 * n * (n - 1)) / ((n - 2) * (n + 1) * (n + 3))) : null;
    const kurtSe =
      skewSe === null ? null : 2 * skewSe * Math.sqrt((n * n - 1) / ((n - 3) * (n + 5)));
    const res = { skewness, kurtosis, shape, skewSe, kurtSe, count: n };
    if (n < 8)
      return {
        ...res,
        normality: 'Needs at least 8 values',
        pValue: null,
        k2: null,
        skewZ: null,
        kurtZ: null,
      };

    const y = g1 * Math.sqrt(((n + 1) * (n + 3)) / (6 * (n - 2)));
    const beta2 =
      (3 * (n * n + 27 * n - 70) * (n + 1) * (n + 3)) / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
    const W2 = -1 + Math.sqrt(2 * (beta2 - 1));
    const delta = 1 / Math.sqrt(0.5 * Math.log(W2));
    const skewZ = delta * Math.asinh(y / Math.sqrt(2 / (W2 - 1)));

    const E = (3 * (n - 1)) / (n + 1);
    const varb2 = (24 * n * (n - 2) * (n - 3)) / ((n + 1) ** 2 * (n + 3) * (n + 5));
    const x = (b2 - E) / Math.sqrt(varb2);
    const sb1 =
      ((6 * (n * n - 5 * n + 2)) / ((n + 7) * (n + 9))) *
      Math.sqrt((6 * (n + 3) * (n + 5)) / (n * (n - 2) * (n - 3)));
    const A = 6 + (8 / sb1) * (2 / sb1 + Math.sqrt(1 + 4 / (sb1 * sb1)));
    const denom = 1 + x * Math.sqrt(2 / (A - 4));
    const kurtZ = (1 - 2 / (9 * A) - Math.cbrt((1 - 2 / A) / denom)) / Math.sqrt(2 / (9 * A));
    const k2 = skewZ * skewZ + kurtZ * kurtZ;
    const p = chi2Sf(k2, 2);
    return {
      ...res,
      normality:
        p < alpha
          ? `Departs from normal at α = ${alpha}`
          : `No clear departure from normal at α = ${alpha}`,
      pValue: p,
      k2,
      skewZ,
      kurtZ,
    };
  },
  examples: [
    {
      title: 'Waiting times in minutes',
      inputs: {
        values: [
          12, 15, 11, 18, 14, 22, 13, 16, 35, 17, 12, 19, 25, 14, 48, 15, 20, 13, 28, 16, 21, 11,
          17, 30,
        ],
      },
      outputs: {
        skewness: 1.914296409,
        kurtosis: 4.186178033,
        k2: 19.08206616,
        pValue: 7.184259029e-5,
        skewZ: 3.436800312,
        kurtZ: 2.696380866,
        skewSe: 0.4722608422,
        kurtSe: 0.9177770826,
      },
    },
    {
      title: 'Unadjusted estimates',
      inputs: { values: [4.1, 5.0, 4.7, 3.9, 5.6, 4.4, 4.9, 5.2, 4.6, 4.3], adjusted: false },
      outputs: {
        skewness: 0.2395995839,
        kurtosis: -0.7799951028,
        k2: 0.2067937163,
        pValue: 0.9017690281,
        skewZ: 0.4279036121,
        kurtZ: -0.1539227569,
      },
    },
    {
      title: 'Heavy tails',
      inputs: { values: [10, 9, 10, 11, 3, 10, 9, 10, 18, 10] },
      outputs: {
        skewness: 0.5042588925,
        kurtosis: 4.200452268,
        k2: 5.766471565,
        pValue: 0.05595341651,
        skewZ: 0.7559093243,
        kurtZ: 2.279270203,
        skewSe: 0.6870429186,
        kurtSe: 1.33424877,
      },
    },
    {
      title: 'Too few for the test',
      inputs: { values: [2, 3, 3, 4, 9] },
      outputs: { skewness: 1.881438234, kurtosis: 3.772980266, pValue: null },
    },
  ],
  refusals: [{ inputs: { values: [5, 5, 5, 5] }, message: 'no spread' }],
});
