import { check, defineFormula, f, mean } from 'formulast';
import { out } from '../_shared/common';
import { groupsField, invertRising, nist, readGroups, scipy } from '../_shared/inference';
import { studentizedRange } from './range';

export default defineFormula({
  title: 'Tukey HSD test',
  summary:
    'Finds which pairs of group means differ after an ANOVA, controlling for multiple comparisons.',
  about:
    'Tukey’s honestly significant difference test compares every pair of group means while holding the chance of any false positive across all pairs at α. It uses the pooled within-group variance and the studentized range distribution. Unequal group sizes are handled by the Tukey–Kramer adjustment, which is slightly conservative. The same assumptions as one-way ANOVA apply: independent observations, roughly normal values, and similar variances. Each difference is the first group’s mean minus the second’s. Probabilities come from numerical integration and are accurate to about four decimal places.',
  tags: [
    'tukey',
    'hsd',
    'tukey kramer',
    'post hoc test',
    'multiple comparisons',
    'studentized range',
    'anova',
    'pairwise comparison',
    'which groups differ',
  ],
  equation:
    'q = |x̄ᵢ − x̄ⱼ| ÷ √[(MSE ÷ 2)(1/nᵢ + 1/nⱼ)]\ninterval = (x̄ᵢ − x̄ⱼ) ± q_crit √[(MSE ÷ 2)(1/nᵢ + 1/nⱼ)]\ndf = N − k',
  sources: [
    nist('7.4.7.1 Tukey’s method', 'prc/section4/prc471'),
    {
      title:
        'C. Y. Kramer, Extension of multiple range tests to group means with unequal numbers of replications, Biometrics 12 (1956)',
    },
    scipy('tukey_hsd'),
  ],
  inputs: {
    groups: groupsField(3, 12),
    alpha: f.number({
      label: 'Family-wise significance level (α)',
      min: 0.001,
      max: 0.2,
      default: 0.05,
      advanced: true,
    }),
  },
  outputs: {
    significant: f.integer({ label: 'Pairs that differ significantly' }),
    critical: out('Critical q'),
    mse: out('Mean square error'),
    df: f.integer({ label: 'Degrees of freedom' }),
    pairs: f.table({
      label: 'Pairwise comparisons',
      columns: {
        pair: f.text({ label: 'Pair' }),
        difference: out('Difference'),
        low: out('Lower'),
        high: out('Upper'),
        q: out('q'),
        p: out('Adjusted p'),
        significant: f.boolean({ label: 'Significant' }),
      },
    }),
  },
  compute: ({ groups, alpha }) => {
    const data = readGroups(groups, 2).map((g) => ({ ...g, n: g.xs.length, m: mean(g.xs) }));
    const k = data.length;
    let N = 0;
    let sse = 0;
    let grand = 0;
    for (const g of data) {
      N += g.n;
      grand += g.m * g.n;
      for (const x of g.xs) sse += (x - g.m) ** 2;
    }
    grand /= N;
    check(
      sse > N * (Math.abs(grand) * 1e-13) ** 2,
      'Values within each group must vary.',
      'groups',
    );
    const df = N - k;
    const mse = sse / df;
    const sf = studentizedRange(k, df);
    let hi = 8;
    while (sf(hi) > alpha && hi < 1e4) hi *= 2;
    const target = -Math.log(alpha);
    const critical = invertRising((q) => -Math.log(Math.max(sf(q), 1e-300)), target, 0, hi, 1e-9);
    const pairs = [];
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        const A = data[i];
        const B = data[j];
        const se = Math.sqrt((mse / 2) * (1 / A.n + 1 / B.n));
        const difference = A.m - B.m;
        const q = Math.abs(difference) / se;
        const p = sf(q);
        pairs.push({
          pair: `${A.name} − ${B.name}`,
          difference,
          low: difference - critical * se,
          high: difference + critical * se,
          q,
          p,
          significant: p < alpha,
        });
      }
    return { significant: pairs.filter((r) => r.significant).length, critical, mse, df, pairs };
  },
  examples: [
    {
      title: 'Three fertilizers',
      inputs: {
        groups: ['A: 6, 8, 4, 5, 3, 4', 'B: 8, 12, 9, 11, 6, 8', 'C: 13, 9, 11, 8, 7, 12'],
      },
      outputs: {
        significant: 2,
        critical: 3.673377659,
        pairs: [
          { difference: -4, low: -7.192998996, high: -0.8070010041, p: 0.01391328727 },
          { difference: -5, low: -8.192998996, high: -1.807001004, p: 0.002732121967 },
          { difference: -1, low: -4.192998996, high: 2.192998996, p: 0.7006599385 },
        ],
      },
      tolerance: 0.0005,
    },
    {
      title: 'Unequal groups',
      inputs: { groups: ['24 26 31 27', '29 31 30 36 33 32', '30 28 34', '35 39 37 41 36'] },
      outputs: {
        significant: 3,
        critical: 4.110506358,
        pairs: [
          { difference: -4.833333333, low: -9.814938052, high: 0.1482713851, p: 0.0585477164 },
          { difference: -3.666666667, low: -9.560980859, high: 2.227647526, p: 0.3102475719 },
          { difference: -10.6, low: -15.77703549, high: -5.422964515, p: 0.0001845101472 },
          { difference: 1.166666667, low: -4.290407887, high: 6.62374122, p: 0.9235129122 },
          { difference: -5.766666667, low: -10.43982612, high: -1.093507211, p: 0.01397540139 },
          { difference: -6.933333333, low: -12.5693757, high: -1.297290969, p: 0.0142730679 },
        ],
      },
      tolerance: 0.0005,
    },
    {
      title: 'Stricter level, α = 0.01',
      inputs: {
        groups: ['6, 8, 4, 5, 3, 4', '8, 12, 9, 11, 6, 8', '13, 9, 11, 8, 7, 12'],
        alpha: 0.01,
      },
      outputs: {
        significant: 1,
        critical: 4.83593399,
        pairs: [
          { difference: -4, low: -8.203524333, high: 0.2035243334, p: 0.01391328727 },
          { difference: -5, low: -9.203524333, high: -0.7964756666, p: 0.002732121967 },
          { difference: -1, low: -5.203524333, high: 3.203524333, p: 0.7006599385 },
        ],
      },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { groups: ['1 1', '2 2', '3 3'] }, message: 'must vary' }],
});
