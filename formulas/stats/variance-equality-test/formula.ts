import { check, defineFormula, f, mean, median } from 'formulast';
import { alpha, moments, out, pValue, verdict, verdictField } from '../_shared/common';
import { chi2Isf, chi2Sf, fIsf, fSf } from '../_shared/dist';
import { groupsField, maybe, nist, readGroups, scipy, unit } from '../_shared/inference';

export default defineFormula({
  title: 'Variance equality test',
  summary:
    'Tests whether two or more groups have the same spread, using Levene’s, Bartlett’s, or the F test.',
  about:
    'Use this to check the equal-variance assumption behind ANOVA and pooled t tests, or to compare consistency between processes. Levene’s test compares each value’s distance from its group center. Centering on the median (the Brown–Forsythe version) is the safer default because it tolerates skewed data; centering on the mean suits symmetric data with moderate tails. Bartlett’s test and the two-group F test are more powerful for normal data but easily misled by heavy tails. The F test divides the first group’s variance by the second’s and is two-sided. A small p-value is evidence that the spreads differ. Put one group on each line.',
  tags: [
    'levene test',
    'brown forsythe',
    'f test',
    'bartlett test',
    'homogeneity of variance',
    'equal variances',
    'homoscedasticity',
    'variance ratio',
    'hypothesis test',
    'do these groups vary equally',
  ],
  equation:
    'Levene: Zᵢⱼ = |Yᵢⱼ − centerᵢ|\nW = [(N − k) ÷ (k − 1)] × Σ nᵢ(Z̄ᵢ − Z̄)² ÷ ΣΣ (Zᵢⱼ − Z̄ᵢ)²\nBartlett: T = [(N − k) ln sₚ² − Σ(nᵢ − 1) ln sᵢ²] ÷ [1 + (Σ 1/(nᵢ − 1) − 1/(N − k)) ÷ (3(k − 1))]\nF = s₁² ÷ s₂² with df (n₁ − 1, n₂ − 1)',
  sources: [
    nist('1.3.5.10 Levene Test for Equality of Variances', 'eda/section3/eda35a'),
    nist('1.3.5.7 Bartlett’s Test', 'eda/section3/eda357'),
    nist('1.3.5.9 F-Test for Equality of Two Variances', 'eda/section3/eda359'),
    scipy('levene'),
  ],
  inputs: {
    groups: groupsField(2, 15),
    test: f.choice({
      label: 'Test',
      default: 'median',
      options: {
        median: 'Levene, centered on median',
        mean: 'Levene, centered on mean',
        bartlett: 'Bartlett',
        f: 'F test (two groups)',
      },
    }),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    statistic: f.number({
      label: 'Levene W statistic',
      follows: {
        test: {
          bartlett: { label: 'Bartlett statistic' },
          f: { label: 'F statistic (variance ratio)' },
        },
      },
    }),
    df1: f.integer({ label: 'Degrees of freedom' }),
    df2: f.optional(f.integer({ label: 'Denominator degrees of freedom' })),
    critical: maybe('Critical value'),
    low: maybe('Ratio interval lower bound', 'Two-sided interval for the variance ratio at 1 − α.'),
    high: maybe(
      'Ratio interval upper bound',
      'Two-sided interval for the variance ratio at 1 − α.',
    ),
    summary: f.table({
      label: 'Group summaries',
      columns: {
        group: f.text({ label: 'Group' }),
        n: f.integer({ label: 'n' }),
        mean: out('Mean'),
        sd: out('Std. deviation'),
        variance: out('Variance'),
      },
    }),
  },
  compute: ({ groups, test, alpha }) => {
    const data = readGroups(groups, 2);
    const k = data.length;
    const g = data.map((d) => ({ ...d, ...moments(d.xs) }));
    const N = g.reduce((s, d) => s + d.n, 0);
    check(
      g.some((d) => d.s > 0),
      'No group has any spread, so there is nothing to compare.',
      'groups',
    );
    const summary = g.map((d) => ({
      group: d.name,
      n: d.n,
      mean: d.m,
      sd: d.s,
      variance: d.s * d.s,
    }));
    const base = {
      df2: null as number | null,
      critical: null as number | null,
      low: null as number | null,
      high: null as number | null,
      summary,
    };
    const done = (statistic: number, p: number, df1: number, more: Partial<typeof base>) => ({
      ...base,
      pValue: p,
      conclusion: verdict(p, alpha),
      statistic,
      df1,
      ...more,
    });
    if (test === 'f') {
      check(k === 2, 'The F test compares exactly two groups. Use Levene’s test for more.', 'test');
      check(
        g.every((d) => d.s > 0),
        'The F test needs spread in both groups. Try Levene’s test.',
        'groups',
      );
      const d1 = g[0].n - 1;
      const d2 = g[1].n - 1;
      const F = (g[0].s / g[1].s) ** 2;
      const up = fSf(F, d1, d2);
      const p = unit(2 * Math.min(up, fSf(1 / F, d2, d1)));
      return done(F, p, d1, {
        df2: d2,
        low: F / fIsf(alpha / 2, d1, d2),
        high: F * fIsf(alpha / 2, d2, d1),
      });
    }
    if (test === 'bartlett') {
      check(
        g.every((d) => d.s > 0),
        'Bartlett’s test needs spread in every group. Try Levene’s test.',
        'groups',
      );
      let pooled = 0;
      let logs = 0;
      let inv = 0;
      for (const d of g) {
        pooled += (d.n - 1) * d.s * d.s;
        logs += (d.n - 1) * 2 * Math.log(d.s);
        inv += 1 / (d.n - 1);
      }
      pooled /= N - k;
      const T = Math.max(
        0,
        ((N - k) * Math.log(pooled) - logs) / (1 + (inv - 1 / (N - k)) / (3 * (k - 1))),
      );
      return done(T, chi2Sf(T, k - 1), k - 1, { critical: chi2Isf(alpha, k - 1) });
    }
    let within = 0;
    let total = 0;
    let scale = 0;
    const z = g.map((d) => {
      const c = test === 'median' ? median(d.xs) : d.m;
      const dev = d.xs.map((x) => Math.abs(x - c));
      const zm = mean(dev);
      for (const v of dev) within += (v - zm) ** 2;
      total += zm * d.n;
      scale = Math.max(scale, Math.abs(d.m), zm);
      return zm;
    });
    check(
      within > (scale * 1e-12) ** 2 * N,
      'Every distance from its group center is the same within each group, so Levene’s statistic is undefined. Try the F or Bartlett test.',
      'groups',
    );
    const grand = total / N;
    let between = 0;
    g.forEach((d, i) => {
      between += d.n * (z[i] - grand) ** 2;
    });
    const W = ((N - k) / (k - 1)) * (between / within);
    return done(W, fSf(W, k - 1, N - k), k - 1, {
      df2: N - k,
      critical: fIsf(alpha, k - 1, N - k),
    });
  },
  examples: [
    {
      title: 'Three machines',
      inputs: {
        groups: [
          'A: 8.2 9.1 7.6 8.8 9.5 8.0 8.4',
          'B: 6.1 11.2 7.0 12.5 9.9 5.8 10.4 8.7',
          'C: 8.9 9.3 7.9 9.0 8.5',
        ],
      },
      outputs: {
        pValue: 0.002048062144,
        statistic: 9.108870462,
        df1: 2,
        df2: 17,
        critical: 3.591530568,
      },
    },
    {
      title: 'Centered on the mean',
      inputs: {
        groups: [
          '8.2 9.1 7.6 8.8 9.5 8.0 8.4',
          '6.1 11.2 7.0 12.5 9.9 5.8 10.4 8.7',
          '8.9 9.3 7.9 9.0 8.5',
        ],
        test: 'mean',
      },
      outputs: {
        pValue: 0.001254654145,
        statistic: 10.15387406,
        df1: 2,
        df2: 17,
        critical: 3.591530568,
      },
    },
    {
      title: 'Bartlett’s test',
      inputs: {
        groups: [
          '8.2 9.1 7.6 8.8 9.5 8.0 8.4',
          '6.1 11.2 7.0 12.5 9.9 5.8 10.4 8.7',
          '8.9 9.3 7.9 9.0 8.5',
        ],
        test: 'bartlett',
        alpha: 0.01,
      },
      outputs: { statistic: 13.2327005, pValue: 0.00133830653, critical: 9.210340372 },
    },
    {
      title: 'F test of two suppliers',
      inputs: {
        groups: ['Old: 20 22 19 25 21 23 24 20 22 26', 'New: 18 27 15 30 22 25 17 29 21 24'],
        test: 'f',
      },
      outputs: {
        statistic: 0.2020373514,
        pValue: 0.02592148959,
        low: 0.05018322022,
        high: 0.8134011967,
      },
    },
  ],
  refusals: [
    { inputs: { groups: ['1 2 3', '2 4 7', '3 3 5'], test: 'f' }, message: 'exactly two' },
  ],
});
