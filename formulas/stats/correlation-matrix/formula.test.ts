import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { noiseGrid } from '../_shared/w3-stats-data';
import { adjust } from './correlate';
import formula from './formula';

type C = number | string | boolean | null;
const grid = (columns: string[], ...cols: C[][]) => ({
  columns,
  rows: cols[0].map((_, i) => cols.map((c) => c[i])),
});
const near = (a: number, b: number, tol = 1e-9) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(Math.abs(b), 1e-12));
const methods = ['pearson', 'spearman', 'kendall'];

it('matches SciPy on tied data, with and without a gap', () => {
  const x = [1, 1, 2, 2, 2, 3, 4, 4, 5, 6];
  const y = [1, 2, 2, 2, 3, 3, 5, 4, 4, 4];
  const want = [
    [0.8386278693775349, 0.0024300499684255863],
    [0.8825797097380403, 0.0007201206128537342],
    [0.7694837640638656, 0.0045481316062831855],
  ];
  methods.forEach((method, i) => {
    for (const data of [grid(['x', 'y'], x, y), grid(['x', 'y'], [...x, 9], [...y, 'NA'])]) {
      const [q] = run(formula, { data, method }).pairs;
      near(q.r, want[i][0]);
      near(q.p, want[i][1], 1e-7);
    }
  });
});

it('matches SciPy for exact and asymptotic Kendall tests', () => {
  const y = [3, 1, 4, 2, 8, 5, 9, 6, 7, 12, 10, 15, 11, 14, 13, 19, 16, 18, 17, 0];
  let [q] = run(formula, { data: grid(['x', 'y'], [...y.keys()], y), method: 'kendall' }).pairs;
  near(q.r, 0.6105263157894737);
  near(q.p, 7.321900416351607e-5, 1e-7);
  const x = Array.from({ length: 40 }, (_, i) => i);
  [q] = run(formula, {
    data: grid(
      ['x', 'y'],
      x,
      x.map((v) => ((v * 7) % 40) + v * 0.5),
    ),
    method: 'kendall',
  }).pairs;
  near(q.r, 0.40939483997168236);
  near(q.p, 0.00023708791195567957, 1e-7);
});

it('adjusts p-values as statsmodels does', () => {
  const ps = [0.01, 0.04, 0.03, 0.005, 0.5];
  const cases = [
    ['holm', [0.04, 0.09, 0.09, 0.025, 0.5]],
    ['bonferroni', [0.05, 0.2, 0.15, 0.025, 1]],
    ['bh', [0.025, 0.05, 0.05, 0.025, 0.5]],
  ] as const;
  for (const [how, want] of cases)
    adjust(ps, how).forEach((p, i) => {
      near(p, want[i]);
    });
});

it('ignores scale and offset and handles perfect lines', () => {
  const x = [1, 4, 2, 8, 5, 7];
  const y = [2, 3, 1, 9, 7, 4];
  const base = run(formula, { data: grid(['x', 'y'], x, y) }).strongest;
  for (const [k, c] of [
    [1e-30, 0],
    [1e11, 0],
    [1, 1e9],
  ])
    near(
      run(formula, {
        data: grid(
          ['x', 'y'],
          x.map((v) => v * k + c),
          y.map((v) => v * k),
        ),
      }).strongest,
      base,
      1e-7,
    );
  for (const method of methods) {
    const [q] = run(formula, {
      data: grid(
        ['x', 'y'],
        x,
        x.map((v) => 10 - 3 * v),
      ),
      method,
    }).pairs;
    near(q.r, -1);
    expect(q.p).toBeLessThan(0.01);
  }
});

it('leaves undefined pairs empty', () => {
  const data = grid(['a', 'b', 'c'], [1, 2, 3, 5, 4], [2, 1, 4, 6, 3], [null, null, null, 1, 2]);
  const more = grid(
    ['a', 'b', 'c'],
    [1, 2, 3, 5, null, null],
    [2, 1, 4, 6, null, null],
    [null, null, 1, 2, 3, 4],
  );
  expect(run(formula, { data }).skipped).toContain('c (too few values)');
  for (const method of methods) {
    const o = run(formula, { data: more, method, order: 'similar' });
    expect(o.tested).toBe(1);
    expect(o.matrix.rows[0][2]).toBeNull();
    expect(o.pairs[2]).toMatchObject({ r: null, p: null, adjusted: null, n: 2 });
  }
});

it('reads formatted numbers and booleans and keeps odd names apart', () => {
  const o = run(formula, {
    data: grid(
      ['__proto__', '__proto__', 'constructor'],
      ['$1,000', '$2,500', '1800', '4000'],
      [true, false, true, false],
      ['1%', '3%', '2%', '5%'],
    ),
  });
  expect(o.matrix.columns).toEqual(['__proto__', '__proto__ (2)', 'constructor']);
});

it('refuses unusable tables', () => {
  const x = [1, 2, 3, 4];
  expect(refusal(formula, { data: grid(['a', 'b'], x, [1, 1, 1, 1]) })).toContain('vary');
  expect(refusal(formula, { data: grid(['a', 'b'], x, [1, 2, 'oops', 4]) })).toContain('row 3');
  expect(refusal(formula, { data: grid(['a', 'b'], x, ['p', 'q', 'r', 's']) })).toContain(
    'two columns',
  );
  expect(refusal(formula, { data: grid(['a', 'b'], x, [1, 2, 3, 1e13]) })).toContain('outside');
  expect(
    refusal(formula, {
      data: grid(['a', 'b'], [1, 2, 3, null, null, null], [null, null, null, 1, 2, 3]),
    }),
  ).toContain('share');
  expect(refusal(formula, { data: noiseGrid(500, 12) })).toContain('up to 454');
});
