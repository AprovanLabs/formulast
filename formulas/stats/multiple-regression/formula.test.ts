import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

type C = number | string | null;
const grid = (columns: string[], ...cols: C[][]) => ({
  columns,
  rows: cols[0].map((_, i) => cols.map((c) => c[i])),
});
const near = (a: number, b: number, tol = 1e-9) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(Math.abs(b), 1e-12));

const x = [1, 2, 3, 4, 5, 6, 7, 8];
const z = [2, 1, 4, 3, 6, 8, 5, 9];
const y = [3, 5, 6, 9, 10, 14, 13, 18];
const data = grid(['y', 'x', 'z'], y, x, z);

it('matches statsmodels, including prediction and influence', () => {
  const o = run(formula, { data, predictFor: '4.5, 5' });
  const est = [0.5410052910052907, 1.6164021164021165, 0.40740740740740633];
  const se = [0.800362930679381, 0.32014517227175265, 0.278499943093278];
  const cooks = [
    0.00038371340893988287, 0.22309824102454617, 0.11993013839141861, 0.08230030573790643,
    0.09146941737509647, 0.09175346338644784, 1.3350282824584747, 0.3687485859911799,
  ];
  est.forEach((b, i) => {
    near(o.coefficients[i].estimate, b);
    near(o.coefficients[i].stdError, se[i]);
  });
  cooks.forEach((c, i) => {
    near(o.fitted[i].cooks, c, 1e-8);
  });
  near(o.predicted, 9.851851851851846);
  near(o.predictedLow, 7.056146054754425, 1e-8);
  near(o.predictedHigh, 12.647557648949267, 1e-8);
});

it('stays accurate with nearly collinear predictors', () => {
  const e = [1, -1, -1, 1, 1, -1, -1, 1];
  const o = run(formula, {
    data: grid(
      ['y', 'x', 'w'],
      y,
      x,
      x.map((v, i) => v + e[i] / 1e4),
    ),
  });
  near(o.coefficients[1].estimate, -2497.9761904761904, 1e-8);
  near(o.coefficients[2].estimate, 2500, 1e-8);
  expect(o.notes).toContain('VIF');
});

it('is unaffected by rescaling', () => {
  const base = run(formula, { data });
  for (const k of [1e-20, 1e10]) {
    const o = run(formula, {
      data: grid(
        ['y', 'x', 'z'],
        y.map((v) => v * k),
        x.map((v) => v * k),
        z,
      ),
    });
    near(o.rSquared, base.rSquared);
    near(o.coefficients[1].estimate, base.coefficients[1].estimate);
    near(o.coefficients[2].estimate, base.coefficients[2].estimate * k);
  }
});

it('reports an exact fit without tests', () => {
  for (const errors of ['classic', 'hc3']) {
    const o = run(formula, {
      data: grid(
        ['y', 'x', 'z'],
        x.map((v, i) => 5 + 2 * v - 0.5 * z[i]),
        x,
        z,
      ),
      errors,
    });
    expect(o.rSquared).toBe(1);
    expect(o.fStatistic).toBeNull();
    expect(o.coefficients[1].p).toBeNull();
    near(o.coefficients[2].estimate, -0.5);
  }
});

it('chooses columns by name and drops incomplete rows', () => {
  const wide = grid(
    ['x', 'name', 'z', 'y'],
    [...x, 9],
    [...x, 9].map((v) => `n${v}`),
    [...z, null],
    [...y, 1],
  );
  const o = run(formula, { data: wide, outcome: 'Y' });
  expect(o.observations).toBe(8);
  expect(o.notes).toContain('name');
  expect(o.notes).toContain('Dropped 1 row');
  const one = run(formula, { data, predictors: ['z'] });
  expect(one.coefficients.map((c: any) => c.term)).toEqual(['Intercept', 'z']);
  near(one.coefficients[1].vif, 1);
});

it('handles odd category names', () => {
  const g = ['__proto__', 'constructor', '__proto__', 'constructor', 'b', 'b', '__proto__', 'b'];
  const o = run(formula, { data: grid(['y', 'g', 'x'], y, g, x), predictFor: 'Constructor, 3' });
  expect(o.coefficients.map((c: any) => c.term)).toEqual([
    'Intercept',
    'g: b',
    'g: constructor',
    'x',
  ]);
  expect(Number.isFinite(o.predicted)).toBe(true);
});

it('refuses collinear and constant columns', () => {
  const bad = (...c: C[][]) => refusal(formula, { data: grid(['y', 'a', 'b', 'c'], y, ...c) });
  expect(
    bad(
      x,
      x.map((v) => 3 - 2 * v),
      z,
    ),
  ).toContain('collinear with “a”');
  expect(
    bad(
      x,
      z,
      x.map((v, i) => v + z[i]),
    ),
  ).toContain('collinear');
  expect(
    bad(
      x,
      z,
      x.map(() => 4),
    ),
  ).toContain('same value');
  expect(
    refusal(formula, {
      data: grid(
        ['y', 'x'],
        x.map(() => 2),
        x,
      ),
    }),
  ).toContain('same value');
  const same = ['a', 'b', 'a', 'b', 'a', 'b', 'a', 'b'];
  expect(
    bad(
      same,
      same.map((s) => s.toUpperCase()),
      x,
    ),
  ).toContain('collinear');
});

it('refuses bad requests', () => {
  expect(
    refusal(formula, { data: grid(['y', 'a', 'b'], y.slice(0, 3), x.slice(0, 3), z.slice(0, 3)) }),
  ).toContain('at least 4');
  expect(refusal(formula, { data, outcome: 'q' })).toContain('No column');
  expect(refusal(formula, { data, predictors: ['y'] })).toContain('outcome');
  expect(refusal(formula, { data, predictors: ['x', 'X'] })).toContain('twice');
  expect(refusal(formula, { data, predictFor: '3' })).toContain('x, z');
  expect(refusal(formula, { data, predictFor: '3, abc' })).toContain('number');
  const lone = grid(['y', 'x', 'd'], y, x, [1, 0, 0, 0, 0, 0, 0, 0]);
  expect(run(formula, { data: lone }).fitted[0].cooks).toBeNull();
  expect(refusal(formula, { data: lone, errors: 'hc3' })).toContain('robust');
});

it('predicts from true and false for boolean predictors', () => {
  const flags = {
    columns: ['y', 'x', 'flag'],
    rows: [1, 3, 4, 4, 7, 6].map((v, i) => [v, i + 1, i % 2 === 0]),
  };
  const at = (predictFor: string) => run(formula, { data: flags, predictFor }).predicted;
  near(at('3, true'), 4);
  near(at('3, FALSE'), 77 / 24);
});
