import { check, defineFormula, f, median } from 'formulast';
import { alpha, out, pValue, verdict, verdictField } from '../_shared/common';
import { chi2Isf, chi2Sf } from '../_shared/dist';
import { groupsField, rank, readGroups, scipy, zP } from '../_shared/inference';

export default defineFormula({
  title: 'Kruskal-Wallis test',
  summary: 'Tests whether three or more independent groups differ, using ranks instead of means.',
  about:
    'This is the rank-based counterpart of one-way ANOVA, for skewed or ordinal data. All values are ranked together and the average ranks of the groups are compared. A significant result says at least one group tends to have higher values; the pairwise table applies Dunn’s test with a Bonferroni adjustment to show which. The chi-square p-value is corrected for ties and is most reliable with about five or more values per group. Epsilon squared measures the effect from 0 to 1. Put one group on each line, optionally starting with a name and a colon.',
  tags: [
    'kruskal wallis',
    'h test',
    'nonparametric anova',
    'dunn test',
    'rank test',
    'compare groups',
    'hypothesis test',
    'p value',
    'do these groups differ',
  ],
  equation:
    'H = [12 ÷ (N(N + 1)) × Σ Rᵢ²/nᵢ − 3(N + 1)] ÷ C\nC = 1 − Σ(t³ − t) ÷ (N³ − N)\ndf = k − 1; ε² = H ÷ (N − 1)\nDunn: z = (R̄ᵢ − R̄ⱼ) ÷ √[(N(N + 1)/12 − Σ(t³ − t)/(12(N − 1)))(1/nᵢ + 1/nⱼ)]',
  sources: [
    {
      title:
        'W. H. Kruskal and W. A. Wallis, Use of ranks in one-criterion variance analysis, JASA 47 (1952)',
      url: 'https://doi.org/10.1080/01621459.1952.10483441',
    },
    { title: 'O. J. Dunn, Multiple comparisons using rank sums, Technometrics 6 (1964)' },
    scipy('kruskal'),
  ],
  inputs: { groups: groupsField(3, 15), alpha },
  outputs: {
    pValue,
    conclusion: verdictField,
    h: out('H statistic'),
    df: f.integer({ label: 'Degrees of freedom' }),
    critical: out('Critical value'),
    effect: out('Epsilon squared (ε²)'),
    summary: f.table({
      label: 'Group summaries',
      columns: {
        group: f.text({ label: 'Group' }),
        n: f.integer({ label: 'n' }),
        median: out('Median'),
        meanRank: out('Mean rank'),
      },
    }),
    pairs: f.table({
      label: 'Dunn’s pairwise comparisons',
      columns: {
        pair: f.text({ label: 'Pair' }),
        z: out('z'),
        p: out('p-value'),
        adjusted: out('Adjusted p'),
      },
    }),
  },
  compute: ({ groups, alpha }) => {
    const data = readGroups(groups, 1);
    const all = data.flatMap((g) => g.xs);
    const N = all.length;
    const k = data.length;
    check(N > k, 'Enter more values in total.', 'groups');
    const { ranks, ties } = rank(all);
    const C = 1 - ties / (N * N * N - N);
    check(C > 0, 'All values are equal, so there is nothing to compare.', 'groups');
    let at = 0;
    let s = 0;
    const summary = data.map((g) => {
      const n = g.xs.length;
      let r = 0;
      for (let i = 0; i < n; i++) r += ranks[at++];
      s += (r * r) / n;
      return { group: g.name, n, median: median(g.xs), meanRank: r / n };
    });
    const h = Math.max(0, ((12 / (N * (N + 1))) * s - 3 * (N + 1)) / C);
    const df = k - 1;
    const p = chi2Sf(h, df);
    const v = (N * (N + 1)) / 12 - ties / (12 * (N - 1));
    const m = (k * (k - 1)) / 2;
    const pairs = [];
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        const A = summary[i];
        const B = summary[j];
        const z = (A.meanRank - B.meanRank) / Math.sqrt(v * (1 / A.n + 1 / B.n));
        const q = zP(z, 'two');
        pairs.push({ pair: `${A.group} vs ${B.group}`, z, p: q, adjusted: Math.min(1, q * m) });
      }
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      h,
      df,
      critical: chi2Isf(alpha, df),
      effect: Math.min(1, h / (N - 1)),
      summary,
      pairs,
    };
  },
  examples: [
    {
      title: 'Satisfaction with three designs',
      inputs: { groups: ['A: 6, 8, 7, 9, 8, 10', 'B: 4, 5, 6, 3, 5, 7', 'C: 5, 7, 6, 8, 6, 9'] },
      outputs: {
        h: 8.053735025,
        pValue: 0.01783009512,
        critical: 5.991464547,
        effect: 0.4737491191,
        summary: [{ meanRank: 13.5 }, { meanRank: 4.916666667 }, { meanRank: 10.08333333 }],
        pairs: [
          { z: 2.818451049, adjusted: 0.01447679055 },
          { z: 1.121907699, adjusted: 0.7857050605 },
          { z: -1.69654335, adjusted: 0.2693490836 },
        ],
      },
    },
    {
      title: 'Unequal groups',
      inputs: { groups: ['2.9 3.0 2.5 2.6 3.2', '3.8 2.7 4.0 2.4', '2.8 3.4 3.7 2.2 2.0'] },
      outputs: {
        h: 0.7714285714,
        pValue: 0.6799647736,
        critical: 5.991464547,
        effect: 0.05934065934,
        summary: [{ meanRank: 7.2 }, { meanRank: 9 }, { meanRank: 6.6 }],
        pairs: [
          { z: -0.6414269806, adjusted: 1 },
          { z: 0.2267786838, adjusted: 1 },
          { z: 0.8552359741, adjusted: 1 },
        ],
      },
    },
    {
      title: 'Four similar groups',
      inputs: { groups: ['10 14 12', '11 15 13', '9 16 12', '13 11 14'], alpha: 0.01 },
      outputs: {
        h: 0.3770685579,
        pValue: 0.944937773,
        critical: 11.34486673,
        effect: 0.03427895981,
        summary: [
          { meanRank: 5.666666667 },
          { meanRank: 7.333333333 },
          { meanRank: 6.166666667 },
          { meanRank: 6.833333333 },
        ],
        pairs: [
          { z: -0.5701395458, adjusted: 1 },
          { z: -0.1710418637, adjusted: 1 },
          { z: -0.399097682, adjusted: 1 },
          { z: 0.399097682, adjusted: 1 },
          { z: 0.1710418637, adjusted: 1 },
          { z: -0.2280558183, adjusted: 1 },
        ],
      },
    },
  ],
  refusals: [{ inputs: { groups: ['1 1', '1 1', '1'] }, message: 'equal' }],
});
