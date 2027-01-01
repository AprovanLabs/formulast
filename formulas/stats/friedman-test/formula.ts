import { check, defineFormula, f, median } from 'formulast';
import { alpha, out, pValue, verdict, verdictField } from '../_shared/common';
import { chi2Isf, chi2Sf } from '../_shared/dist';
import { columnsOf, namesField, namesFor, rank, readGrid, scipy } from '../_shared/inference';

export default defineFormula({
  title: 'Friedman test',
  summary:
    'Tests whether three or more conditions differ when the same subjects were measured under each.',
  about:
    'The Friedman test is the rank-based counterpart of repeated-measures ANOVA. Enter one row per subject (or block) and one column per condition. Values are ranked within each row, so differences in overall level between subjects drop out. Ties share their average rank and the statistic is corrected for them. Every subject needs a value in every condition. The chi-square p-value is approximate and tends to be conservative with few subjects or conditions. Kendall’s W measures agreement among subjects, from 0 (none) to 1 (complete).',
  tags: [
    'friedman',
    'repeated measures',
    'nonparametric anova',
    'kendalls w',
    'randomized blocks',
    'rank test',
    'hypothesis test',
    'p value',
    'do conditions differ',
  ],
  equation:
    'Q = [12 ÷ (n k (k + 1)) × Σ Rⱼ² − 3n(k + 1)] ÷ C\nC = 1 − Σ(t³ − t) ÷ (n(k³ − k))\ndf = k − 1; Kendall’s W = Q ÷ (n(k − 1))',
  sources: [
    {
      title:
        'M. Friedman, The use of ranks to avoid the assumption of normality implicit in the analysis of variance, JASA 32 (1937)',
    },
    scipy('friedmanchisquare'),
  ],
  inputs: {
    data: f.text({
      label: 'Measurements',
      help: 'One row per subject and one column per condition. Separate values with commas or spaces.',
      multiline: true,
      maxLength: 10000,
    }),
    names: namesField,
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    q: out('Friedman statistic (χ²)'),
    df: f.integer({ label: 'Degrees of freedom' }),
    critical: out('Critical value'),
    w: out('Kendall’s W'),
    subjects: f.integer({ label: 'Subjects' }),
    summary: f.table({
      label: 'Conditions',
      columns: {
        condition: f.text({ label: 'Condition' }),
        median: out('Median'),
        meanRank: out('Mean rank'),
      },
    }),
  },
  compute: ({ data, names, alpha }) => {
    const g = readGrid(
      data,
      'data',
      { rows: [2, 500], cols: [3, 20], cells: 3000 },
      'rows (subjects)',
      'columns (conditions)',
    );
    const n = g.length;
    const k = g[0].length;
    const labels = namesFor(names, k, 'Condition');
    const sums = new Array<number>(k).fill(0);
    let ties = 0;
    for (const row of g) {
      const r = rank(row);
      ties += r.ties;
      for (let j = 0; j < k; j++) sums[j] += r.ranks[j];
    }
    const C = 1 - ties / (n * (k * k * k - k));
    check(
      C > 1e-12,
      'Every subject has the same value in all conditions, so there is nothing to compare.',
      'data',
    );
    let s = 0;
    for (const r of sums) s += r * r;
    const q = Math.max(0, ((12 / (n * k * (k + 1))) * s - 3 * n * (k + 1)) / C);
    const df = k - 1;
    const p = chi2Sf(q, df);
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      q,
      df,
      critical: chi2Isf(alpha, df),
      w: Math.min(1, q / (n * (k - 1))),
      subjects: n,
      summary: columnsOf(g).map((c, j) => ({
        condition: labels[j],
        median: median(c),
        meanRank: sums[j] / n,
      })),
    };
  },
  examples: [
    {
      title: 'Ratings of three prototypes',
      inputs: {
        data: '7, 9, 8\n6, 5, 7\n9, 7, 6\n8, 5, 5\n7, 6, 4\n8, 6, 5\n9, 8, 6\n6, 6, 4',
        names: 'Alpha, Beta, Gamma',
      },
      outputs: {
        q: 5.4,
        pValue: 0.06720551274,
        w: 0.3375,
        summary: [{ meanRank: 2.5625 }, { meanRank: 2 }, { meanRank: 1.4375 }],
      },
    },
    {
      title: 'Four time points',
      inputs: { data: '10 12 13 15; 8 9 9 12; 14 13 16 18; 11 12 12 14; 9 11 10 13' },
      outputs: {
        q: 12.625,
        pValue: 0.005521908761,
        w: 0.8416666667,
        summary: [{ meanRank: 1.2 }, { meanRank: 2.2 }, { meanRank: 2.6 }, { meanRank: 4 }],
      },
    },
  ],
  refusals: [{ inputs: { data: '1 2\n3 4' }, message: 'at least 3 columns' }],
});
