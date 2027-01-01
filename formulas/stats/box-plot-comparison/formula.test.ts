import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

type C = number | string | null;
const wide = (...cols: C[][]) => ({
  columns: cols.map((_, i) => `g${i + 1}`),
  rows: Array.from({ length: Math.max(...cols.map((c) => c.length)) }, (_, i) =>
    cols.map((c) => c[i] ?? null),
  ),
});
const long = (rows: C[][]) => ({ columns: ['group', 'value'], rows });
const near = (a: number, b: number, tol = 1e-9) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(Math.abs(b), 1e-300));

it('matches NumPy quartiles for each method', () => {
  const data = wide([46, 1, 2, 4, 7, 11, 16, 22, 29, 37]);
  const want = { linear: [4.75, 27.25], exclusive: [3.5, 31], hinges: [4, 29] };
  for (const [method, [q1, q3]] of Object.entries(want)) {
    const [g] = run(formula, { data, method }).groups;
    near(g.q1, q1);
    near(g.median, 13.5);
    near(g.q3, q3);
  }
});

it('matches SciPy’s Kruskal–Wallis test with ties', () => {
  const o = run(formula, {
    data: wide([2, 3, 3, 5, 8, 8, 8, 13], [3, 5, 5, 9, 11, 12, 13], [1, 2, 8, 8, 20]),
  });
  near(o.kruskalH, 1.2605769230769273);
  near(o.kruskalP, 0.5324381909129728);
});

it('flags outliers and keeps whiskers inside the fences', () => {
  const o = run(formula, { data: wide([-50, 10, 11, 12, 13, 14, 15, 90]) });
  expect(o.groups[0]).toMatchObject({ low: 10, high: 15, min: -50, max: 90, outliers: '-50, 90' });
  expect(o.outlierCount).toBe(2);
  const many = run(formula, {
    data: wide([...Array(600).fill(0), ...Array.from({ length: 80 }, (_, i) => i + 1)]),
  });
  const listed = many.groups[0].outliers.split(', ').map(Number);
  expect(listed).toHaveLength(50);
  expect(listed[49]).toBe(80);
  expect(many.outlierCount).toBe(80);
});

it('handles single values, constants, and extreme scales', () => {
  const one = run(formula, { data: wide([7]) });
  expect(one.medianGap).toBeNull();
  expect(one.overallMedian).toBe(7);
  expect(one.spread[0].sd).toBeNull();
  const flat = run(formula, { data: wide([3, 3, 3], [3, 3]) });
  expect(flat.kruskalH).toBeNull();
  expect(flat.medianGap).toBe(0);
  for (const k of [1e-50, 1e11]) {
    const o = run(formula, {
      data: wide(
        [1, 2, 3].map((v) => v * k),
        [4, 5, 6].map((v) => v * k),
      ),
    });
    near(o.medianGap, 3 * k);
    near(o.spread[0].sd, k);
  }
  for (const method of ['linear', 'exclusive', 'hinges'])
    run(formula, { data: wide([1, 100], [5], [1, 2, 1000]), method, fence: 0.5 });
});

it('reads long data, including odd and numeric group names', () => {
  const o = run(formula, {
    data: long([
      ['__proto__', 1],
      ['constructor', 5],
      ['__proto__', 3],
      ['constructor', null],
      [null, 4],
    ]),
  });
  expect(o.groups.map((g: any) => [g.group, g.median])).toEqual([
    ['__proto__', 2],
    ['constructor', 5],
  ]);
  expect(o.notes).toContain('Skipped 2');
  const codes = run(formula, {
    data: wide([1, 1, 2, 2], [10, 20, 30, 40]),
    layout: 'long',
    sort: 'rising',
  });
  expect(codes.groups.map((g: any) => g.group)).toEqual(['1', '2']);
});

it('keeps duplicate column names apart', () => {
  const o = run(formula, {
    data: {
      columns: ['a', 'a'],
      rows: [
        [1, 2],
        [3, 4],
      ],
    },
  });
  expect(o.groups.map((g: any) => g.group)).toEqual(['a', 'a (2)']);
});

it('refuses unusable data', () => {
  expect(refusal(formula, { data: wide(['x', 'y']) })).toContain('at least one group');
  expect(refusal(formula, { data: long([['a', 'x']]), layout: 'long' })).toContain(
    'isn’t a number',
  );
  expect(refusal(formula, { data: wide([1], [2], [3]), layout: 'long' })).toContain('exactly two');
  expect(
    refusal(formula, { data: long(Array.from({ length: 21 }, (_, i) => [`g${i}`, i])) }),
  ).toContain('at most 20');
  expect(refusal(formula, { data: wide([1, 2]), scale: 'log', reference: 0 })).toContain(
    'above zero',
  );
});

it('detects numeric group codes and either column order', () => {
  const years = [...Array(5).fill(2023), ...Array(5).fill(2024)];
  const sales = [10, 12, 11, 13, 9, 20, 22, 21, 25, 19];
  const names = (o: any) => o.groups.map((g: any) => g.group);
  const o = run(formula, { data: { ...wide(years, sales), columns: ['year', 'sales'] } });
  expect(names(o)).toEqual(['2023', '2024']);
  expect(o.medianGap).toBe(10);
  near(o.kruskalP, 0.009023438818080334);
  expect(o.notes).toContain('Grouped by');
  expect(names(run(formula, { data: wide(years, sales) }))).toEqual(['2023', '2024']);
  const swapped = { ...wide(sales, years), columns: ['sales', 'year'] };
  expect(names(run(formula, { data: swapped }))).toEqual(['2023', '2024']);
  expect(names(run(formula, { data: swapped, layout: 'long' }))).toEqual(['2023', '2024']);
  expect(names(run(formula, { data: swapped, layout: 'wide' }))).toEqual(['sales', 'year']);

  const text = wide([1, 3, 5], ['a', 'a', 'b']);
  for (const layout of ['auto', 'long'])
    expect(names(run(formula, { data: text, layout }))).toEqual(['a', 'b']);

  const unclear = run(formula, { data: wide([1, 2, 1, 2, 1, 2], [1, 2, 3, 4, 5, 6]) });
  expect(names(unclear)).toEqual(['g1', 'g2']);
  expect(unclear.notes).toContain('layout');
  const ratings = run(formula, { data: wide([1, 2, 3, 1, 2, 3], [2, 3, 1, 3, 1, 2]) });
  expect(names(ratings)).toEqual(['g1', 'g2']);
});
