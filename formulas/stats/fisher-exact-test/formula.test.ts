import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const near = (got: number, want: number) => expect(Math.abs(got - want) / want).toBeLessThan(1e-8);

// Reference values from scipy.stats.fisher_exact.
it.each([
  [[500, 500, 250, 750], 'two', 4.996219259617184e-31],
  [[500, 500, 250, 750], 'greater', 2.498109629808592e-31],
  [[500, 500, 250, 750], 'less', 1],
  [[250, 750, 500, 500], 'two', 4.996219259617184e-31],
  [[250, 750, 500, 500], 'less', 2.498109629808592e-31],
  [[250, 750, 500, 500], 'greater', 1],
  [[3000, 1000, 2000, 2500], 'two', 1.0358544349161383e-183],
  [[3000, 1000, 2000, 2500], 'greater', 7.612436072880707e-184],
  [[1000, 1000, 700, 1300], 'two', 9.40042914897134e-22],
  [[600, 400, 450, 550], 'two', 2.322757103696987e-11],
] as const)('keeps very small p-values for %j (%s)', ([a, b, c, d], tail, want) => {
  const r = run(formula, { a, b, c, d, tail });
  near(r.pValue, want);
  expect(r.pValue).toBeGreaterThanOrEqual(r.tableP);
});

it('handles tables too unlikely to represent', () => {
  const r = run(formula, { a: 100000, b: 0, c: 0, d: 100000 });
  expect(r.pValue).toBe(0);
});
