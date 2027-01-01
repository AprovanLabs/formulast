import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const one = (
  shape: string,
  low: number,
  high: number | null,
  likely: number | null = null,
  more = {},
) => run(formula, { estimates: [{ name: 'x', shape, low, high, likely }], formula: 'x', ...more });
const near = (got: number, want: number, tol: number) =>
  expect(Math.abs(got - want)).toBeLessThan(tol);

describe('each distribution matches an independent simulation', () => {
  // [shape, low, high, likely, level, mean, sd, p5, p50, p95] from numpy.
  const cases: [string, number, number, number | null, string, ...number[]][] = [
    ['normal', 10, 20, null, 'p90', 15, 3.04, 10, 15, 20],
    ['normal', 10, 20, null, 'p95', 15, 2.551, 10.804, 15, 19.196],
    ['lognormal', 10, 100, null, 'p90', 40.4, 32.1, 10, 31.62, 100],
    ['uniform', 10, 20, null, 'p90', 15, 2.887, 10.5, 15, 19.5],
    ['triangular', 10, 40, 15, 'p90', 21.667, 6.565, 12.74, 20.63, 33.88],
    ['pert', 10, 40, 15, 'p90', 18.333, 5.07, 11.45, 17.56, 27.87],
    ['pert', 10, 40, 10, 'p90', 15, 4.226, 10.31, 13.88, 23.52],
    ['integer', 1, 10, null, 'p90', 5.5, 2.872, 1, 5.5, 10],
  ];
  it.each(cases)('%s %d to %d', (shape, low, high, likely, level, mean, sd, p5, p50, p95) => {
    const o = one(shape, low, high, likely, { level });
    near(o.mean, mean, 0.05 * sd);
    near(o.deviation, sd, 0.06 * sd);
    near(o.p5, p5, 0.05 * sd);
    near(o.median, p50, shape === 'integer' ? 0.6 : 0.05 * sd);
    near(o.p95, p95, 0.05 * sd);
  });
});

it('draws a chance input at its rate', () => {
  const o = one('chance', 30, null, null, { threshold: 0.5 });
  near(o.above, 30, 0.2);
  near(o.below, 70, 0.2);
});
it('counts outcomes equal to the threshold on neither side', () => {
  const o = one('fixed', 5, null, null, { threshold: 5 });
  expect([o.above, o.below]).toEqual([0, 0]);
  expect(o.distribution).toEqual([]);
});
it('reuses one draw for a repeated name', () => {
  const o = run(formula, {
    estimates: [{ name: 'x', low: 1, high: 9 }],
    formula: 'y = x * 2\ny - 2 * x',
  });
  expect(o.deviation).toBe(0);
});
it('ranks the strongest driver first', () => {
  const o = run(formula, {
    estimates: [
      { name: 'small', shape: 'uniform', low: 0, high: 1 },
      { name: 'big', shape: 'uniform', low: 0, high: 10 },
      { name: 'idle', shape: 'uniform', low: 0, high: 10 },
    ],
    formula: 'small - big # comment',
  });
  expect(o.sensitivity.map((s: any) => s.name)).toEqual(['big', 'small']);
  expect(o.sensitivity[0].correlation).toBeLessThan(-0.95);
  near(o.sensitivity[0].atLow, 0, 1e-9);
  near(o.sensitivity[0].atHigh, -9, 1e-9);
  expect(o.readings[2].reading).toContain('Not used');
});
it('repeats with the same seed and varies with another', () => {
  expect(one('normal', 0, 1, null, { seed: 4 }).mean).toBe(
    one('normal', 0, 1, null, { seed: 4 }).mean,
  );
  expect(one('normal', 0, 1, null, { seed: 4 }).mean).not.toBe(
    one('normal', 0, 1, null, { seed: 5 }).mean,
  );
});
it('skips runs without a result', () => {
  const o = one('uniform', -1, 9, null, { formula: 'sqrt(x)' });
  near(o.skipped, 250, 3);
});
it('refuses bad input', () => {
  const x = { name: 'x', low: 1, high: 2 };
  const no = (estimates: any[], f = 'x') => refusal(formula, { estimates, formula: f });
  expect(no([x, x])).toContain('twice');
  expect(no([{ ...x, name: 'constructor' }])).toContain("can't be used");
  expect(no([{ name: 'x', low: 1 }])).toContain('high value');
  expect(no([{ ...x, shape: 'pert', likely: 3 }])).toContain('most likely');
  expect(no([{ ...x, shape: 'chance', low: 120 }])).toContain('percent');
  expect(no([{ ...x, shape: 'integer', high: 2.5 }])).toContain('whole');
  expect(no([x], 'x\nx')).toContain('needs a name');
  expect(no([x], 'x = 3')).toContain('already');
  expect(no([x], 'x / 0')).toContain('no finite result');
  expect(no([x], Array(60).fill('x').join('+'))).toContain('too long');
});
