import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { noiseGrid } from '../_shared/w3-stats-data';
import formula from './formula';
import { components } from './kmeans';

const col = (...xs: number[]) => ({ columns: ['v'], rows: xs.map((x) => [x]) });
const near = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));
const sse = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return xs.reduce((t, x) => t + (x - m) ** 2, 0);
};

it('finds the brute-force optimum in one dimension', () => {
  const xs = [1, 2.5, 3, 7, 8, 8.5, 12, 15, 15.5, 20, 21];
  let best = Infinity;
  for (let i = 1; i < xs.length; i++)
    for (let j = i + 1; j < xs.length; j++)
      best = Math.min(best, sse(xs.slice(0, i)) + sse(xs.slice(i, j)) + sse(xs.slice(j)));
  const o = run(formula, { data: col(...xs), k: 3, standardize: false });
  near(o.inertia, best);
  expect(o.optimal).toBe(false);
  expect(o.converged).toBe(true);
});

it('computes silhouettes by hand', () => {
  // For 0: a = 1, b = 10.5. A lone point scores 0.
  const o = run(formula, { data: col(0, 1, 10, 11), k: 2, standardize: false });
  near(o.assignments[0].silhouette, 9.5 / 10.5);
  near(o.explained, (100 * 100) / 101);
  const lone = run(formula, { data: col(0, 1, 50), k: 2, standardize: false });
  expect(lone.assignments[2].silhouette).toBe(0);
});

it('handles repeated rows', () => {
  const o = run(formula, { data: col(5, 5, 5, 9, 9, 9), mode: 'auto' });
  expect(o.clusters).toBe(2);
  near(o.silhouette, 1);
  near(o.inertia, 0);
  expect(refusal(formula, { data: col(5, 5, 5, 9, 9), k: 3 })).toContain('Only 2 rows');
});

it('is repeatable and independent of units when standardized', () => {
  const data = noiseGrid(60, 3);
  const a = run(formula, { data, seed: 7 });
  expect(run(formula, { data, seed: 7 })).toEqual(a);
  const scaled = {
    columns: data.columns,
    rows: data.rows.map((r) => [(r[0] as number) * 1e9, (r[1] as number) * 1e-20, r[2]]),
  };
  near(run(formula, { data: scaled, seed: 7 }).inertia, a.inertia, 1e-6);
  for (const k of [1e-30, 1e9]) {
    const o = run(formula, {
      data: col(...[1, 2, 10, 12].map((v) => v * k)),
      k: 2,
      standardize: false,
    });
    near(o.inertia / (k * k), 2.5);
  }
});

it('recovers principal components', () => {
  // Points along (1, 1, 0) with a smaller spread along z.
  const pts = [
    [3, 3, 0],
    [-3, -3, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const pc = components({ x: Float64Array.from(pts.flat()), n: 4, d: 3 });
  near(pc[0].value, 36);
  near(pc[1].value, 2);
  near(Math.abs(pc[0].vector[0]), Math.SQRT1_2);
  near(pc[1].vector[2], 1);
});

it('names rows, skips constant columns, and drops gaps', () => {
  const o = run(formula, {
    data: {
      columns: ['who', 'a', 'same', 'b'],
      rows: [
        ['__proto__', 1, 0, 2],
        ['constructor', 2, 0, 1],
        [null, 9, 0, 8],
        ['d', 8, 0, null],
        ['e', 8, 0, 9],
      ],
    },
    k: 2,
  });
  expect(o.assignments.map((a: any) => a.name)).toEqual(['__proto__', 'constructor', 'Row 3', 'e']);
  expect(o.axes).toEqual(['a', 'b']);
  expect(o.notes).toContain('same');
});

it('scores silhouettes exactly when large tables interleave clusters', () => {
  // Reference values from scikit-learn.
  const mixed = (k: number) =>
    col(...Array.from({ length: 200 }, (_, i) => 10 * (i % k) + (Math.floor(i / k) % 5)));
  const two = run(formula, { data: mixed(2), k: 2 });
  near(two.silhouette, 0.834445464748495);
  expect(run(formula, { data: mixed(2), mode: 'auto' }).clusters).toBe(2);
  near(run(formula, { data: mixed(4), k: 4 }).silhouette, 0.8213667285095856);
});

it('refuses unusable data', () => {
  expect(refusal(formula, { data: col(3, 3, 3) })).toContain('same');
  expect(refusal(formula, { data: { columns: ['t'], rows: [['a'], ['b'], ['c']] } })).toContain(
    'numbers',
  );
  expect(refusal(formula, { data: noiseGrid(20, 9) })).toContain('at most 8');
});
