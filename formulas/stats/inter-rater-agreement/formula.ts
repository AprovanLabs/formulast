import { check, defineFormula, f, sum } from 'formulast';
import { out, pValue } from '../_shared/common';
import { normIsf } from '../_shared/dist';
import { maybe, readGrid, zP } from '../_shared/inference';

const strength = (k: number) =>
  k < 0
    ? 'Poor'
    : k <= 0.2
      ? 'Slight'
      : k <= 0.4
        ? 'Fair'
        : k <= 0.6
          ? 'Moderate'
          : k <= 0.8
            ? 'Substantial'
            : 'Almost perfect';

export default defineFormula({
  title: 'Inter-rater agreement',
  summary: 'Measures how well raters agree beyond chance, with Cohen’s or Fleiss’ kappa.',
  about:
    'For two raters, enter a square table of counts: rows are the first rater’s categories and columns the second’s, in the same order. Weighted kappa gives partial credit for near misses on ordered categories. For three or more raters, Fleiss’ kappa takes one row per subject with the number of raters choosing each category; every subject needs the same number of raters. The interval for Cohen’s kappa uses the large-sample standard error of Fleiss, Cohen, and Everitt. The p-value tests whether agreement exceeds chance. Labels follow Landis and Koch’s rough guide. Kappa can be low despite high raw agreement when one category dominates.',
  tags: [
    'cohens kappa',
    'fleiss kappa',
    'weighted kappa',
    'inter rater reliability',
    'intercoder reliability',
    'agreement',
    'kappa statistic',
    'how much do raters agree',
  ],
  equation:
    'κ = (pₒ − pₑ) ÷ (1 − pₑ)\nweighted κ = 1 − Σwᵢⱼoᵢⱼ ÷ Σwᵢⱼeᵢⱼ, w = |i − j|/(k − 1) or its square\nFleiss: Pᵢ = (Σⱼ nᵢⱼ² − n) ÷ (n(n − 1)); P̄ₑ = Σⱼ pⱼ²',
  sources: [
    {
      title:
        'J. Cohen, A coefficient of agreement for nominal scales, Educ. Psychol. Meas. 20 (1960)',
    },
    {
      title:
        'J. L. Fleiss, J. Cohen, B. S. Everitt, Large sample standard errors of kappa and weighted kappa, Psychological Bulletin 72 (1969)',
    },
    {
      title:
        'J. L. Fleiss, Measuring nominal scale agreement among many raters, Psychological Bulletin 76 (1971)',
    },
    {
      title:
        'J. R. Landis and G. G. Koch, The measurement of observer agreement for categorical data, Biometrics 33 (1977)',
    },
  ],
  inputs: {
    method: f.choice({
      label: 'Method',
      default: 'cohen',
      options: { cohen: 'Cohen’s kappa (two raters)', fleiss: 'Fleiss’ kappa (several raters)' },
    }),
    table: f.text({
      label: 'Agreement table',
      help: 'Square table of counts. Rows: rater 1. Columns: rater 2. Same category order in both.',
      multiline: true,
      maxLength: 10000,
      follows: {
        method: {
          fleiss: {
            label: 'Ratings per subject',
            help: 'One row per subject and one column per category, holding how many raters chose it.',
          },
        },
      },
    }),
    weights: f.choice({
      label: 'Weighting',
      default: 'none',
      when: { method: 'cohen' },
      options: { none: 'Unweighted', linear: 'Linear', quadratic: 'Quadratic' },
    }),
  },
  outputs: {
    kappa: out('Kappa (κ)'),
    strength: f.text({ label: 'Agreement' }),
    observed: f.percent({ label: 'Observed agreement' }),
    expected: f.percent({ label: 'Chance agreement' }),
    se: out('Standard error', 'For Fleiss’ kappa, the standard error under no agreement.'),
    low: maybe('95% interval lower bound'),
    high: maybe('95% interval upper bound'),
    z: out('z statistic'),
    pValue,
    subjects: f.integer({ label: 'Subjects' }),
    raters: f.integer({ label: 'Raters per subject' }),
    categories: f.table({
      label: 'Agreement by category',
      columns: {
        category: f.integer({ label: 'Category' }),
        share: f.percent({ label: 'Share' }),
        kappa: maybe('Kappa'),
      },
    }),
  },
  compute: ({ method, table, weights }) => {
    const g =
      method === 'cohen'
        ? readGrid(table, 'table', { rows: [2, 20], cols: [2, 20] })
        : readGrid(
            table,
            'table',
            { rows: [2, 1000], cols: [2, 20], cells: 4000 },
            'rows (subjects)',
            'columns (categories)',
          );
    check(
      g.every((r) => r.every((v) => Number.isInteger(v) && v >= 0 && v <= 1e9)),
      'Enter whole-number counts of zero or more.',
      'table',
    );
    const k = g[0].length;
    if (method === 'fleiss') {
      const N = g.length;
      const n = sum(g[0]);
      check(n >= 2, 'Each subject needs at least two raters.', 'table');
      check(
        g.every((r) => sum(r) === n),
        'Every row must add up to the same number of raters.',
        'table',
      );
      const pj = g[0].map((_, j) => sum(g.map((r) => r[j])) / (N * n));
      const pbar = sum(g.map((r) => (sum(r.map((v) => v * v)) - n) / (n * (n - 1)))) / N;
      const pe = sum(pj.map((p) => p * p));
      check(pe < 1, 'All ratings fall in one category, so kappa is undefined.', 'table');
      const kappa = (pbar - pe) / (1 - pe);
      const q = sum(pj.map((p) => p * (1 - p)));
      const se = Math.sqrt(
        (2 * (q * q - sum(pj.map((p) => p * (1 - p) * (1 - 2 * p))))) / (q * q * N * n * (n - 1)),
      );
      const z = kappa / se;
      return {
        kappa,
        strength: strength(kappa),
        observed: 100 * pbar,
        expected: 100 * pe,
        se,
        low: null,
        high: null,
        z,
        pValue: zP(z, 'two'),
        subjects: N,
        raters: n,
        categories: pj.map((p, j) => ({
          category: j + 1,
          share: 100 * p,
          kappa:
            p > 0
              ? 1 - sum(g.map((r) => r[j] * (n - r[j]))) / (N * n * (n - 1) * p * (1 - p))
              : null,
        })),
      };
    }
    check(
      g.length === k,
      'Cohen’s kappa needs a square table, with as many rows as columns.',
      'table',
    );
    const N = sum(g.map(sum));
    check(N > 0, 'Enter at least one count above zero.', 'table');
    const p = g.map((r) => r.map((v) => v / N));
    const R = p.map(sum);
    const C = p[0].map((_, j) => sum(p.map((r) => r[j])));
    // Agreement weights.
    const w = (i: number, j: number) => {
      const d = Math.abs(i - j) / (k - 1);
      return weights === 'none' ? (i === j ? 1 : 0) : weights === 'linear' ? 1 - d : 1 - d * d;
    };
    let po = 0;
    let pe = 0;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) {
        po += w(i, j) * p[i][j];
        pe += w(i, j) * R[i] * C[j];
      }
    check(
      1 - pe > 1e-12,
      'Chance agreement is complete, so kappa is undefined. This happens when all ratings fall in one category.',
      'table',
    );
    const kappa = (po - pe) / (1 - pe);
    const wr = R.map((_, i) => sum(C.map((c, j) => c * w(i, j))));
    const wc = C.map((_, j) => sum(R.map((r, i) => r * w(i, j))));
    let v = 0;
    let v0 = 0;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) {
        const avg = wr[i] + wc[j];
        v += p[i][j] * (w(i, j) - avg * (1 - kappa)) ** 2;
        v0 += R[i] * C[j] * (w(i, j) - avg) ** 2;
      }
    const den = N * (1 - pe) ** 2;
    const se = Math.sqrt(Math.max(0, v - (kappa - pe * (1 - kappa)) ** 2) / den);
    const se0 = Math.sqrt(Math.max(0, v0 - pe * pe) / den);
    check(se0 > 0, 'Kappa can’t be tested when each rater used only one category.', 'table');
    const z = kappa / se0;
    const half = normIsf(0.025) * se;
    return {
      kappa,
      strength: strength(kappa),
      observed: 100 * po,
      expected: 100 * pe,
      se,
      low: Math.max(-1, kappa - half),
      high: Math.min(1, kappa + half),
      z,
      pValue: zP(z, 'two'),
      subjects: N,
      raters: 2,
      categories: [],
    };
  },
  examples: [
    {
      title: 'Two reviewers, yes or no',
      inputs: { table: '20 5\n10 15' },
      outputs: {
        kappa: 0.4,
        se: 0.1269960629,
        z: 2.886751346,
        pValue: 0.003892417123,
        low: 0.1510922905,
        high: 0.6489077095,
      },
    },
    {
      title: 'Linear weights on a 3-level scale',
      inputs: { table: '106 10 4\n22 28 10\n2 12 6', weights: 'linear' },
      outputs: {
        kappa: 0.4923076923,
        se: 0.05071860761,
        z: 8.521978261,
        pValue: 1.568508359e-17,
        low: 0.3929010481,
        high: 0.5917143366,
      },
    },
    {
      title: 'Quadratic weights',
      inputs: { table: '106 10 4\n22 28 10\n2 12 6', weights: 'quadratic' },
      outputs: {
        kappa: 0.5666666667,
        se: 0.05566634016,
        z: 8.036230807,
        pValue: 9.264416015e-16,
        low: 0.4575626448,
        high: 0.6757706885,
      },
    },
    {
      title: 'Fourteen raters, ten subjects',
      inputs: {
        method: 'fleiss',
        table:
          '0 0 0 0 14\n0 2 6 4 2\n0 0 3 5 6\n0 3 9 2 0\n2 2 8 1 1\n7 7 0 0 0\n3 2 6 3 0\n2 5 3 2 2\n6 5 2 1 0\n0 2 2 3 7',
      },
      outputs: {
        kappa: 0.2099307044,
        se: 0.01696506922,
        z: 12.37429106,
        categories: [
          { kappa: 0.2012820513 },
          { kappa: 0.07967032967 },
          { kappa: 0.1715976331 },
          { kappa: 0.03038138332 },
          { kappa: 0.5076566952 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { table: '1 2 3\n4 5 6' }, message: 'square' },
    { inputs: { table: '10 0\n0 0' }, message: 'undefined' },
  ],
});
