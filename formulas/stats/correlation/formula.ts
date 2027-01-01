import { defineFormula, f } from 'formulast';
import { confidenceField, corrP, fit, out, pairs } from '../_shared/common';
import { normIsf } from '../_shared/dist';

/** Ranks from 1, with ties sharing their average rank. */
function ranks(xs: number[]): number[] {
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < xs.length; ) {
    let j = i;
    while (j + 1 < xs.length && xs[order[j + 1]] === xs[order[i]]) j++;
    for (let k = i; k <= j; k++) r[order[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

const strength = (r: number) => {
  const a = Math.abs(r);
  const word = a < 0.1 ? 'Negligible' : a < 0.3 ? 'Weak' : a < 0.5 ? 'Moderate' : 'Strong';
  return a < 0.1 ? word : `${word} ${r > 0 ? 'positive' : 'negative'}`;
};

export default defineFormula({
  title: 'Correlation coefficient',
  summary: 'Measures how closely two variables move together, using Pearson’s r and Spearman’s ρ.',
  about:
    'Pearson’s r measures straight-line association and is sensitive to outliers. Spearman’s ρ works on ranks, so it also catches curved but steadily rising or falling relationships and resists extreme values. Both run from −1 to 1. P-values use the t approximation, which is rough for Spearman with fewer than about ten points. The interval for r uses Fisher’s z transformation. Strength labels follow Cohen’s rough cutoffs of 0.1, 0.3, and 0.5, and correlation alone doesn’t establish cause.',
  tags: [
    'pearson',
    'spearman',
    'rank correlation',
    'correlation coefficient',
    'r value',
    'association',
    'covariance',
    'are these variables correlated',
  ],
  equation:
    'r = Σ(x − x̄)(y − ȳ) ÷ √(Σ(x − x̄)² Σ(y − ȳ)²)\nt = r √((n − 2) ÷ (1 − r²))\nρ = Pearson’s r of the ranks\ninterval = tanh(atanh(r) ± z ÷ √(n − 3))',
  inputs: {
    points: pairs('x', 'y', 4),
    level: confidenceField(true),
  },
  outputs: {
    pearson: f.number({ label: 'Pearson’s r', decimals: 4 }),
    strength: f.text({ label: 'Strength' }),
    pearsonP: out('p-value for r'),
    lower: out('Interval for r, lower'),
    upper: out('Interval for r, upper'),
    spearman: f.number({ label: 'Spearman’s ρ', decimals: 4 }),
    spearmanP: out('p-value for ρ'),
    covariance: out('Sample covariance'),
    n: f.integer({ label: 'Pairs' }),
  },
  compute: ({ points, level }) => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const { n, r, slope, sxx } = fit(xs, ys, 'points');
    const rho = fit(ranks(xs), ranks(ys), 'points').r;
    const clipped = Math.max(-1 + 1e-15, Math.min(1 - 1e-15, r));
    const z = Math.atanh(clipped);
    const h = normIsf((1 - level / 100) / 2) / Math.sqrt(n - 3);
    return {
      pearson: r,
      strength: strength(r),
      pearsonP: corrP(r, n),
      lower: Math.abs(r) > 1 - 1e-15 ? r : Math.tanh(z - h),
      upper: Math.abs(r) > 1 - 1e-15 ? r : Math.tanh(z + h),
      spearman: rho,
      spearmanP: corrP(rho, n),
      covariance: (slope * sxx) / (n - 1),
      n,
    };
  },
  examples: [
    {
      title: 'Anscombe’s first data set',
      inputs: {
        points: [
          { x: 10, y: 8.04 },
          { x: 8, y: 6.95 },
          { x: 13, y: 7.58 },
          { x: 9, y: 8.81 },
          { x: 11, y: 8.33 },
          { x: 14, y: 9.96 },
          { x: 6, y: 7.24 },
          { x: 4, y: 4.26 },
          { x: 12, y: 10.84 },
          { x: 7, y: 4.82 },
          { x: 5, y: 5.68 },
        ],
      },
      outputs: {
        pearson: 0.8164205163,
        pearsonP: 0.002169628873,
        lower: 0.4243912134,
        upper: 0.9506932538,
        spearman: 0.8181818182,
        spearmanP: 0.00208314484,
        covariance: 5.501,
      },
    },
    {
      title: 'Curved but always rising',
      inputs: {
        points: [
          { x: 1, y: 1 },
          { x: 2, y: 4 },
          { x: 3, y: 9 },
          { x: 4, y: 16 },
          { x: 5, y: 25 },
        ],
      },
      outputs: { spearman: 1, pearson: 0.9811049103 },
    },
    {
      title: 'Tied ranks, falling trend',
      inputs: {
        points: [
          { x: 1, y: 9 },
          { x: 2, y: 7 },
          { x: 2, y: 8 },
          { x: 3, y: 5 },
          { x: 4, y: 5 },
          { x: 5, y: 2 },
        ],
      },
      outputs: {
        spearman: -0.9705882353,
        spearmanP: 0.001284856503,
      },
    },
  ],
});
