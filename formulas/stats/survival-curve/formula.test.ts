import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

type C = number | string | boolean | null;
const grid = (rows: C[][], columns = ['t', 'e', 'g', 'n']) => ({
  columns: columns.slice(0, rows[0].length),
  rows,
});
const near = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

const t = [3, 5, 5, 8, 9, 12, 14, 4, 7, 10, 10, 15, 18, 20, 6, 11, 13, 16, 19, 22, 25];
const e = [1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1];
const three = t.map((v, i) => [v, e[i], 'abc'[Math.floor(i / 7)]]);

it('matches lifelines for three groups', () => {
  const o = run(formula, { data: grid(three), at: 10, interval: 'plain' });
  near(o.logRankChi2, 7.238261734);
  near(o.logRankP, 0.02680596431, 1e-7);
  near(o.restrictedMean, 11.31428571);
  // Survival is exactly one half at 14, where rounding makes lifelines report 16.
  expect([o.medianSurvival, o.medianLow, o.medianHigh]).toEqual([14, 10, 19]);
  expect(o.groups.map((g: any) => [g.median, g.medianLow, g.medianHigh])).toEqual([
    [9, 5, 14],
    [18, 10, 20],
    [19, 16, 25],
  ]);
  near(o.groups[1].lowAt, 11.47092733);
  near(o.groups[1].highAt, 91.38621553);
  expect(o.curve[5]).toMatchObject({ survival: 0, stdError: null, low: null, high: null });
});

it('ignores row order and treats counts as repeats', () => {
  const a = run(formula, { data: grid(three) });
  const b = run(formula, { data: grid(three.slice().reverse()) });
  near(a.logRankChi2, b.logRankChi2);
  const rows = [
    [2, 1],
    [2, 1],
    [4, 0],
    [6, 1],
  ];
  const c = run(formula, {
    data: grid(
      [
        [2, 1, 2],
        [4, 0, 1],
        [6, 1, 1],
      ],
      ['t', 'e', 'count'],
    ),
  });
  expect(c.curve).toEqual(run(formula, { data: grid(rows) }).curve);
  expect(c.medianSurvival).toBe(2);
});

it('leaves the median empty when it is not reached', () => {
  const o = run(formula, {
    data: grid([
      [5, 0],
      [8, 'censored'],
    ]),
  });
  expect(o.medianSurvival).toBeNull();
  expect(o.medianStatus).toBe('Not reached');
  expect(o.restrictedMean).toBe(8);
  expect(o.logRankP).toBeNull();
});

it('copes with degenerate data', () => {
  const one = run(formula, { data: grid([[0, 1]]) });
  expect(one.medianSurvival).toBe(0);
  expect(one.restrictedMean).toBe(0);
  const none = run(formula, {
    data: grid([
      [1, 0, 'a'],
      [2, 0, 'b'],
    ]),
  });
  expect(none.logRankChi2).toBeNull();
  const apart = run(formula, {
    data: grid([
      [1, 0, 'a'],
      [2, 1, 'b'],
      [3, 1, 'b'],
    ]),
  });
  expect(apart.logRankChi2).toBeNull();
  const late = run(formula, { data: grid(three), at: 100 });
  expect(late.survivalAt).toBe(0);
  const open = run(formula, {
    data: grid([
      [1, 1],
      [2, 0],
    ]),
    at: 5,
  });
  expect(open.survivalAt).toBeNull();
});

it('accepts odd group names', () => {
  const o = run(formula, {
    data: grid([
      [1, true, '__proto__'],
      [2, false, 'constructor'],
      [3, 1, null],
      [null, null, null],
    ]),
  });
  expect(o.groups.map((g: any) => g.group)).toEqual(['__proto__', 'constructor', '(blank)']);
});

it('refuses bad cells', () => {
  const bad = (...r: C[]) => refusal(formula, { data: grid([r]) });
  expect(bad('soon', 1)).toContain('time');
  expect(bad(1, null)).toContain('event');
  expect(bad(1, 1, 'a', 1.5)).toContain('whole count');
  expect(
    refusal(formula, { data: grid(Array.from({ length: 9 }, (_, i) => [i, 1, `g${i}`])) }),
  ).toContain('at most 8');
});

it('reads a third column as groups unless counts are clear or chosen', () => {
  const rows = [
    [2, 1, 70],
    [3, 1, 80],
    [5, 0, 70],
    [6, 1, 80],
  ];
  for (const name of ['weight', 'number']) {
    const o = run(formula, { data: grid(rows, ['months', 'died', name]) });
    expect(o.subjects).toBe(4);
    expect(o.groups.map((g: any) => g.group)).toEqual(['70', '80']);
  }
  const data = grid(rows, ['months', 'died', 'weight']);
  expect(run(formula, { data, third: 'count' }).subjects).toBe(300);
  const counted = grid(rows, ['months', 'died', 'n']);
  const o = run(formula, { data: counted });
  expect(o.subjects).toBe(300);
  expect(o.notes).toContain('counts');
  expect(run(formula, { data: counted, third: 'group' }).subjects).toBe(4);
});

it('refuses a horizon past the end of a curve above zero', () => {
  const data = grid([
    [2, 1],
    [4, 1],
    [6, 0],
    [8, 0],
  ]);
  expect(refusal(formula, { data, horizon: 100 })).toContain('at most 8');
  near(run(formula, { data, horizon: 8 }).restrictedMean, 5.5);
  const split = grid([
    [2, 1, 'a'],
    [4, 0, 'a'],
    [3, 1, 'b'],
    [9, 1, 'b'],
  ]);
  expect(refusal(formula, { data: split, horizon: 6 })).toContain('“a”');
  // A curve that reached zero stays there.
  const done = grid([
    [2, 1],
    [4, 1],
  ]);
  near(run(formula, { data: done, horizon: 100 }).restrictedMean, 3);
});
