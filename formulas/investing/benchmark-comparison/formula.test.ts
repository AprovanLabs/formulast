import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const benchmark = [5, -3, 8, 2, -6, 10];

it('finds a planted alpha and beta', () => {
  const returns = benchmark.map((b) => 2 + 1 + 1.5 * (b - 2));
  const o = run(formula, { returns, benchmark, frequency: 'annually', riskFree: 2 });
  expect(o.beta).toBeCloseTo(1.5, 10);
  expect(o.alpha).toBeCloseTo(1, 10);
});

it('handles a perfect tracker', () => {
  const o = run(formula, { returns: benchmark, benchmark });
  expect(o.information).toBeNull();
  expect(o.tracking).toBe(0);
  expect(o.alpha).toBeCloseTo(0, 10);
  expect(o.treynor).toBeCloseTo(o.benchTreynor, 10);
});
