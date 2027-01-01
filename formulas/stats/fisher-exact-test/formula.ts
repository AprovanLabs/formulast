import { check, defineFormula, f } from 'formulast';
import { alpha, out, pValue, tails, verdict, verdictField } from '../_shared/common';
import { lchoose } from '../_shared/dist';
import { count, maybe, scipy, unit } from '../_shared/inference';

export default defineFormula({
  title: 'Fisher’s exact test',
  summary:
    'Tests whether two groups differ in a 2×2 table of counts, even when the counts are small.',
  about:
    'Use this for a 2×2 contingency table when some expected counts are below about 5 and the chi-square approximation is unreliable. Holding the row and column totals fixed, it works out the exact chance of a table at least as extreme. The two-sided p-value adds up every table no more likely than the one observed, as R and SciPy do. Probabilities below about 10⁻³⁰⁸ are too small to represent and show as 0. The odds ratio is the plain sample ratio (a × d) ÷ (b × c); R reports a conditional estimate that can differ. Each subject must appear in only one cell.',
  tags: [
    'fisher exact',
    'fishers exact test',
    '2x2 table',
    'contingency table',
    'hypergeometric',
    'small sample',
    'hypothesis test',
    'p value',
    'are these counts associated',
  ],
  equation:
    'P(a) = C(a + b, a) C(c + d, c) ÷ C(n, a + c)\ntwo-sided p = Σ P(k) over tables with P(k) ≤ P(a)\nodds ratio = ad ÷ bc',
  sources: [
    { title: 'R. A. Fisher, On the interpretation of χ² from contingency tables, JRSS 85 (1922)' },
    scipy('fisher_exact'),
  ],
  inputs: {
    a: count('Group 1, outcome yes', 100000),
    b: count('Group 1, outcome no', 100000),
    c: count('Group 2, outcome yes', 100000),
    d: count('Group 2, outcome no', 100000),
    tail: tails('Group 1 has more yes (one-sided)', 'Group 1 has fewer yes (one-sided)'),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    oddsRatio: maybe('Odds ratio', 'Blank when a cell in the denominator is zero.'),
    tableP: out('Probability of this exact table'),
    expected: out('Smallest expected count'),
    total: f.integer({ label: 'Total count' }),
  },
  compute: ({ a, b, c, d, tail, alpha }) => {
    const r1 = a + b;
    const r2 = c + d;
    const c1 = a + c;
    const c2 = b + d;
    const n = r1 + r2;
    check(r1 > 0 && r2 > 0, 'Each group needs at least one observation.', r1 ? 'c' : 'a');
    check(c1 > 0 && c2 > 0, 'Each outcome needs at least one observation.', c1 ? 'b' : 'a');
    const lo = Math.max(0, c1 - r2);
    const hi = Math.min(r1, c1);
    const lpmf = (k: number) => lchoose(r1, k) + lchoose(r2, c1 - k);
    const mode = Math.min(hi, Math.max(lo, Math.floor(((r1 + 1) * (c1 + 1)) / (n + 2))));

    // P(k + 1) ÷ P(k) and P(k − 1) ÷ P(k).
    const next = (k: number) => ((r1 - k) * (c1 - k)) / ((k + 1) * (r2 - c1 + k + 1));
    const prev = (k: number) => (k * (r2 - c1 + k)) / ((r1 - k + 1) * (c1 - k + 1));

    // Walk outward from the mode with the ratio recurrence, stopping in the far tails.
    const up: number[] = [1];
    for (let k = mode; k < hi && up[up.length - 1] > 1e-25; k++)
      up.push(up[up.length - 1] * next(k));
    const down: number[] = [1];
    for (let k = mode; k > lo && down[down.length - 1] > 1e-25; k--)
      down.push(down[down.length - 1] * prev(k));
    let mass = 0;
    for (const v of up) mass += v;
    for (let i = 1; i < down.length; i++) mass += down[i];
    const obs = a >= mode ? up[a - mode] : down[mode - a];
    const seen = obs ?? Math.exp(lpmf(a) - lpmf(mode));
    let p = 0;
    const away = a > mode ? 1 : -1;
    const outwardOnly = tail === 'two' || (tail === 'greater') === away > 0;
    if (seen < 1e-10 && outwardOnly) {
      // Far from the mode, sum each tail from its own first table.
      const beyond = (k: number, dir: number) => {
        let v = 1;
        let s = 1;
        while (v > 1e-18 && (dir > 0 ? k < hi : k > lo)) {
          v *= dir > 0 ? next(k) : prev(k);
          s += v;
          k += dir;
        }
        return s;
      };
      p = seen * beyond(a, away);
      if (tail === 'two' && seen > 0) {
        const cut = lpmf(a) + Math.log1p(1e-7);
        const reach = away > 0 ? mode - lo : hi - mode;
        // The nearest table on the other side that is no more likely.
        let [l, h] = [1, reach + 1];
        while (l < h) {
          const m = (l + h) >> 1;
          if (lpmf(mode - away * m) <= cut) h = m;
          else l = m + 1;
        }
        if (l <= reach) {
          const k = mode - away * l;
          p += seen * Math.exp(lpmf(k) - lpmf(a)) * beyond(k, -away);
        }
      }
    } else {
      const add = (k: number, v: number) => {
        if (tail === 'less' ? k <= a : tail === 'greater' ? k >= a : v <= seen * (1 + 1e-7)) p += v;
      };
      for (let i = 0; i < up.length; i++) add(mode + i, up[i]);
      for (let i = 1; i < down.length; i++) add(mode - i, down[i]);
    }
    p = unit(p / mass);
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      oddsRatio: b * c === 0 ? null : (a * d) / (b * c),
      tableP: unit(seen / mass),
      expected: (Math.min(r1, r2) * Math.min(c1, c2)) / n,
      total: n,
    };
  },
  examples: [
    {
      title: 'Small pilot study',
      inputs: { a: 8, b: 2, c: 1, d: 5 },
      outputs: { pValue: 0.03496503497, oddsRatio: 20 },
    },
    {
      title: 'Lady tasting tea',
      inputs: { a: 3, b: 1, c: 1, d: 3, tail: 'greater' },
      outputs: { pValue: 17 / 70, oddsRatio: 9, tableP: 16 / 70 },
    },
    {
      title: 'Fewer events in group 1',
      inputs: { a: 2, b: 18, c: 9, d: 11, tail: 'less' },
      outputs: { pValue: 0.01547515257 },
    },
    {
      title: 'A zero cell',
      inputs: { a: 6, b: 0, c: 2, d: 7 },
      outputs: { pValue: 0.006993006993, oddsRatio: null },
    },
  ],
  refusals: [{ inputs: { a: 0, b: 0, c: 1, d: 2 }, message: 'Each group' }],
});
