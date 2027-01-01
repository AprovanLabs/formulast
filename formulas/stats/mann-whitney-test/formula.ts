import { check, defineFormula, f, median, sum } from 'formulast';
import { alpha, out, pValue, sample, tails, verdict, verdictField } from '../_shared/common';
import {
  continuityField,
  discreteP,
  maybe,
  methodField,
  rank,
  rankZ,
  scipy,
  zP,
} from '../_shared/inference';

/** Number of ways to choose m of the whole-number weights w with each sum up to `top`. */
function ways(w: number[], m: number, top: number): Float64Array {
  const dp = Array.from({ length: m + 1 }, () => new Float64Array(top + 1));
  dp[0][0] = 1;
  for (let i = 0; i < w.length; i++) {
    const v = w[i];
    for (let j = Math.min(m, i + 1); j >= 1; j--) {
      const from = dp[j - 1];
      const to = dp[j];
      for (let t = top - v; t >= 0; t--) to[t + v] += from[t];
    }
  }
  return dp[m];
}

/** Counts of each U up to `top` for untied groups of m and n, from the Gaussian binomial. */
function untiedWays(m: number, n: number, top: number): Float64Array {
  const c = new Float64Array(top + 1);
  c[0] = 1;
  for (let i = 1; i <= m; i++) {
    for (let t = i; t <= top; t++) c[t] += c[t - i];
    for (let t = top; t >= n + i; t--) c[t] -= c[t - n - i];
  }
  return c;
}

export default defineFormula({
  title: 'Mann-Whitney U test',
  summary: 'Tests whether values in one group tend to be larger than in another, using ranks.',
  about:
    'This nonparametric alternative to the two-sample t test, also called the Wilcoxon rank-sum test, suits skewed or ordinal data from two independent groups. It asks whether a random value from the first group tends to exceed one from the second. Read it as a comparison of medians only when both groups have a similar shape. Tied values share their average rank. The exact p-value enumerates every way of splitting the ranks, ties included, and counts splits at least as far from the expected U in either direction when two-sided. It is chosen automatically when either group has 8 or fewer values. Larger samples use a normal approximation corrected for ties. The rank-biserial correlation runs from −1 to 1.',
  tags: [
    'mann whitney',
    'wilcoxon rank sum',
    'u test',
    'rank sum test',
    'nonparametric',
    'rank biserial',
    'hypothesis test',
    'p value',
    'do these two groups differ',
  ],
  equation:
    'U₁ = R₁ − n₁(n₁ + 1) ÷ 2; U₂ = n₁n₂ − U₁\nμ = n₁n₂ ÷ 2\nσ² = n₁n₂ ÷ 12 × [(N + 1) − Σ(t³ − t) ÷ (N(N − 1))]\nP(superiority) = U₁ ÷ (n₁n₂); r = 2U₁ ÷ (n₁n₂) − 1',
  sources: [
    {
      title: 'H. B. Mann and D. R. Whitney, Annals of Mathematical Statistics 18 (1947)',
      url: 'https://doi.org/10.1214/aoms/1177730491',
    },
    scipy('mannwhitneyu'),
  ],
  inputs: {
    first: sample('First group', 1),
    second: sample('Second group', 1),
    tail: tails('First tends larger (one-sided)', 'First tends smaller (one-sided)'),
    method: methodField,
    continuity: continuityField,
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    u1: out('U for the first group'),
    u2: out('U for the second group'),
    u: out('Smaller U'),
    z: maybe('z statistic'),
    used: f.text({ label: 'Method' }),
    superiority: out('Probability first exceeds second'),
    effect: out('Rank-biserial correlation'),
    median1: out('Median of first group'),
    median2: out('Median of second group'),
  },
  compute: ({ first, second, tail, method, continuity, alpha }) => {
    const n1 = first.length;
    const n2 = second.length;
    const N = n1 + n2;
    const { ranks, ties } = rank([...first, ...second]);
    check(ties < N * N * N - N, 'All values are equal, so there is nothing to compare.', 'first');
    const r1 = sum(ranks.slice(0, n1));
    const u1 = r1 - (n1 * (n1 + 1)) / 2;
    const pairs = n1 * n2;
    const u2 = pairs - u1;
    const small = Math.min(n1, n2);
    const big = N - small;
    // Work on the smaller group, counting only the nearer tail.
    const us = n1 <= n2 ? u1 : u2;
    const flip = us > pairs / 2;
    const near = flip ? pairs - us : us;
    const scale = ties > 0 ? 2 : 1;
    const cost = ties > 0 ? 2 * N * small * (small * small + 2 * near) : small * near;
    const affordable = N <= 200 && cost <= 200000;
    check(
      method !== 'exact' || affordable,
      'These groups are too large for the exact method. Choose the normal approximation.',
      'method',
    );
    const exact = method === 'exact' || (method === 'auto' && small <= 8 && affordable);
    let p: number;
    let z: number | null = null;
    if (exact) {
      let all = 1;
      for (let i = 1; i <= small; i++) all = (all * (big + i)) / i;
      const top = near * scale;
      const cum = (c: Float64Array) => {
        let t = 0;
        for (let i = 0; i <= top; i++) t += c[i];
        return t / all;
      };
      let lo: number;
      let hi: number;
      let both: number;
      if (ties === 0) {
        const c = untiedWays(small, big, top);
        lo = cum(c);
        hi = 1 - lo + c[top] / all;
        both = Math.min(1, 2 * lo);
      } else {
        const limit = ((small * (small + 1)) / 2) * scale + top;
        const side = (rev: boolean) =>
          ways(
            ranks.map((r) => (rev ? N + 1 - r : r) * scale),
            small,
            limit,
          );
        const c = side(flip);
        let acc = 0;
        for (let t = 0; t <= limit; t++) acc += c[t];
        lo = acc / all;
        hi = 1 - (acc - c[limit]) / all;
        // With ties the two tails differ, so count each side at least this far from the mean.
        both =
          2 * near === pairs
            ? 1
            : tail === 'two'
              ? lo + side(!flip).reduce((x, y) => x + y, 0) / all
              : 0;
      }
      if (flip !== n1 > n2) [lo, hi] = [hi, lo];
      p = tail === 'two' ? Math.min(1, both) : discreteP(lo, hi, tail);
    } else {
      const sd = Math.sqrt((pairs / 12) * (N + 1 - ties / (N * (N - 1))));
      z = rankZ(u1, pairs / 2, sd, tail, continuity);
      p = zP(z, tail);
    }
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      u1,
      u2,
      u: Math.min(u1, u2),
      z,
      used: exact
        ? 'Exact'
        : continuity
          ? 'Normal approximation with continuity correction'
          : 'Normal approximation',
      superiority: u1 / pairs,
      effect: (2 * u1) / pairs - 1,
      median1: median(first),
      median2: median(second),
    };
  },
  examples: [
    {
      title: 'Two teaching methods',
      inputs: { first: [19, 22, 16, 29, 24, 31, 27], second: [20, 11, 17, 12, 15, 9, 14, 10] },
      outputs: { u1: 53, pValue: 0.002175602176, used: 'Exact' },
    },
    {
      title: 'Larger groups with ties',
      inputs: {
        first: [12, 15, 11, 18, 14, 15, 20, 13, 16, 17, 15, 19],
        second: [10, 13, 9, 14, 11, 12, 8, 15, 12, 10, 13],
      },
      outputs: { u1: 114.5, pValue: 0.002981472697 },
    },
    {
      title: 'One-sided, no correction',
      inputs: {
        first: [10, 13, 9, 14, 11, 12, 8, 15, 12, 10, 13],
        second: [12, 15, 11, 18, 14, 15, 20, 13, 16, 17, 15, 19],
        tail: 'less',
        continuity: false,
      },
      outputs: { pValue: 0.001347349834 },
    },
    {
      title: 'Exact test with ties',
      inputs: { first: [3, 4, 4, 5, 5, 3], second: [1, 2, 3, 2, 4] },
      outputs: { u1: 26, pValue: 0.05194805195 },
    },
  ],
  refusals: [{ inputs: { first: [1, 1], second: [1, 1] }, message: 'equal' }],
});
