import { f } from 'formulast';
import { chance } from './common';

export const discreteOutputs = {
  exactly: chance('P(X = k)', 'Probability of exactly k.'),
  atMost: chance('P(X ≤ k)', 'Probability of k or fewer.'),
  atLeast: chance('P(X ≥ k)', 'Probability of k or more.'),
  fewer: chance('P(X < k)', 'Probability of fewer than k.'),
  more: chance('P(X > k)', 'Probability of more than k.'),
};

export const distribution = (label: string) =>
  f.table({
    label: 'Distribution',
    columns: { count: f.integer({ label }), probability: chance('Probability') },
  });

export const distributionChart = {
  type: 'bar' as const,
  table: 'distribution',
  x: 'count',
  y: ['probability'],
  title: 'Distribution',
};

/** The five cumulative views of one count. `tails(k)` gives [P(X ≤ k), P(X > k)]. */
export function around(k: number, pmf: (k: number) => number, tails: (k: number) => number[]) {
  const [atMost, more] = tails(k);
  const [fewer, atLeast] = tails(k - 1);
  return { exactly: pmf(k), atMost, atLeast, fewer, more };
}

/** Up to 41 bars covering the bulk of a distribution. */
export function bars(pmf: (k: number) => number, mean: number, sd: number, lo: number, hi: number) {
  let from = Math.max(lo, Math.floor(mean - 4 * sd));
  let to = Math.min(hi, Math.ceil(mean + 4 * sd));
  if (to - from > 40) {
    from = Math.max(lo, Math.min(hi - 40, Math.round(mean) - 20));
    to = from + 40;
  }
  const rows = [];
  for (let k = from; k <= to; k++) rows.push({ count: k, probability: pmf(k) });
  return rows;
}
