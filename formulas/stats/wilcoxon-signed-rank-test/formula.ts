import { check, defineFormula, f, median } from 'formulast';
import { alpha, out, pValue, tails, value, verdict, verdictField } from '../_shared/common';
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

const pairsOf = (before: number[], after: number[]) =>
  before.map((b, i) => ({ before: b, after: after[i] }));
const sleep1 = [0.7, -1.6, -0.2, -1.2, -0.1, 3.4, 3.7, 0.8, 0.0, 2.0];
const sleep2 = [1.9, 0.8, 1.1, 0.1, -0.1, 4.4, 5.5, 1.6, 4.6, 3.4];

export default defineFormula({
  title: 'Wilcoxon signed-rank test',
  summary: 'Tests whether paired measurements shifted, using the ranks of their differences.',
  about:
    'This nonparametric alternative to the paired t test suits before-and-after or matched data whose differences are skewed or contain outliers. Each difference is after minus before. Pairs with no change are dropped, as Wilcoxon proposed, and tied differences share their average rank. The test assumes the differences are independent and roughly symmetric about their center. The exact p-value enumerates every combination of signs and is chosen automatically for up to 50 changed pairs; beyond that a normal approximation corrected for ties is used. The matched-pairs rank-biserial correlation runs from −1 to 1.',
  tags: [
    'wilcoxon',
    'signed rank test',
    'paired samples',
    'before and after',
    'matched pairs',
    'nonparametric',
    'hypothesis test',
    'p value',
    'did scores change',
  ],
  equation:
    'd = after − before\nW⁺ = Σ ranks of |d| where d > 0; W⁻ = the same for d < 0\nμ = n(n + 1) ÷ 4\nσ² = [n(n + 1)(2n + 1) − Σ(t³ − t) ÷ 2] ÷ 24\nr = (W⁺ − W⁻) ÷ (W⁺ + W⁻)',
  sources: [
    {
      title: 'F. Wilcoxon, Individual comparisons by ranking methods, Biometrics Bulletin 1 (1945)',
      url: 'https://doi.org/10.2307/3001968',
    },
    scipy('wilcoxon'),
  ],
  inputs: {
    pairs: f.table({
      label: 'Paired measurements',
      columns: { before: value('Before'), after: value('After') },
      min: 2,
      max: 500,
    }),
    tail: tails('After tends greater (one-sided)', 'After tends less (one-sided)'),
    method: methodField,
    continuity: continuityField,
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    w: out('W (smaller rank sum)'),
    wPlus: out('W⁺ (sum of positive ranks)'),
    wMinus: out('W⁻ (sum of negative ranks)'),
    z: maybe('z statistic'),
    used: f.text({ label: 'Method' }),
    n: f.integer({ label: 'Pairs with a change' }),
    zeros: f.integer({ label: 'Pairs dropped (no change)' }),
    change: out('Median change'),
    effect: out('Rank-biserial correlation'),
  },
  compute: ({ pairs, tail, method, continuity, alpha }) => {
    let scale = 0;
    for (const r of pairs) scale = Math.max(scale, Math.abs(r.before), Math.abs(r.after));
    // Differences that agree to within rounding error count as ties.
    const grid = scale * 1e-12;
    const raw = pairs.map((r) => r.after - r.before);
    const order = raw.map((d) => Math.abs(d)).sort((x, y) => x - y);
    const snap = new Map<number, number>();
    let anchor = 0;
    for (const v of order) {
      if (v - anchor > grid) anchor = v;
      snap.set(v, anchor);
    }
    const diffs = raw.map((d) => Math.sign(d) * snap.get(Math.abs(d))! || 0);
    const kept = diffs.filter((d) => d !== 0);
    const n = kept.length;
    check(n > 0, 'No pair changed, so there is nothing to test.', 'pairs');
    const { ranks, ties } = rank(kept.map(Math.abs));
    let wPlus = 0;
    for (let i = 0; i < n; i++) if (kept[i] > 0) wPlus += ranks[i];
    const total = (n * (n + 1)) / 2;
    const wMinus = total - wPlus;
    check(
      method !== 'exact' || n <= 80,
      'The exact method handles up to 80 changed pairs. Choose the normal approximation.',
      'method',
    );
    const exact = method === 'exact' || (method === 'auto' && n <= 50);
    let p: number;
    let z: number | null = null;
    if (exact) {
      const k = ties > 0 ? 2 : 1;
      const top = Math.min(wPlus, wMinus) * k;
      const c = new Float64Array(top + 1);
      c[0] = 1;
      for (const r of ranks) {
        const v = r * k;
        for (let t = top; t >= v; t--) c[t] += c[t - v];
      }
      let below = 0;
      for (let t = 0; t < top; t++) below += c[t];
      const all = 2 ** n;
      const near = (below + c[top]) / all;
      const far = 1 - below / all;
      p = wPlus <= wMinus ? discreteP(near, far, tail) : discreteP(far, near, tail);
    } else {
      const sd = Math.sqrt((n * (n + 1) * (2 * n + 1) - ties / 2) / 24);
      z = rankZ(wPlus, total / 2, sd, tail, continuity);
      p = zP(z, tail);
    }
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      w: Math.min(wPlus, wMinus),
      wPlus,
      wMinus,
      z,
      used: exact
        ? 'Exact'
        : continuity
          ? 'Normal approximation with continuity correction'
          : 'Normal approximation',
      n,
      zeros: pairs.length - n,
      change: median(raw),
      effect: (wPlus - wMinus) / total,
    };
  },
  examples: [
    {
      title: 'Change in weekly study hours',
      inputs: { pairs: pairsOf(sleep1, sleep2) },
      outputs: { w: 0, pValue: 0.00390625, zeros: 1, n: 9 },
    },
    {
      title: 'One-sided exact test',
      inputs: {
        pairs: pairsOf([10, 12, 9, 14, 11, 13, 8], [13, 13, 14, 12, 17, 20, 12]),
        tail: 'greater',
      },
      outputs: { wPlus: 26, pValue: 0.0234375 },
    },
    {
      title: 'Normal approximation',
      inputs: { pairs: pairsOf(sleep1, sleep2), method: 'normal' },
      outputs: { pValue: 0.009090698016 },
    },
    {
      title: 'Approximation without correction',
      inputs: { pairs: pairsOf(sleep2, sleep1), method: 'normal', continuity: false, tail: 'less' },
      outputs: { pValue: 0.003816220824 },
    },
  ],
  refusals: [{ inputs: { pairs: pairsOf([1, 2], [1, 2]) }, message: 'No pair changed' }],
});
