import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const losses = Array.from({ length: 200 }, (_, k) => (k - 100) / 10);

it('matches textbook normal quantiles', () => {
  const at = (confidence: number) => run(formula, { value: 1000, volatility: 20, confidence }).z;
  expect(at(90)).toBeCloseTo(1.2815515655, 8);
  expect(at(95)).toBeCloseTo(1.644853627, 8);
  expect(at(99)).toBeCloseTo(2.326347874, 8);
});

it('scales with the square root of time', () => {
  const one = run(formula, { value: 1000, volatility: 20 }).valueAtRisk;
  expect(run(formula, { value: 1000, volatility: 20, horizon: 16 }).valueAtRisk).toBeCloseTo(
    4 * one,
    9,
  );
});

it('picks the k-th worst loss', () => {
  // Worst loss is 10%, then 9.9%, and so on. Ten of 200 returns lie in the 5% tail.
  const o = run(formula, { method: 'historical', value: 1000, returns: losses });
  expect(o.varPct).toBeCloseTo(9.1, 10);
  expect(o.shortfallPct).toBeCloseTo(9.55, 10);
});

it('keeps shortfall at least as large as VaR', () => {
  for (const confidence of [80, 90.3, 95, 97.5, 99, 99.5]) {
    const o = run(formula, { method: 'historical', value: 1000, confidence, returns: losses });
    expect(o.shortfall).toBeGreaterThanOrEqual(o.valueAtRisk - 1e-9);
  }
});
