import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('equals spot when carry nets to zero', () => {
  for (const compounding of ['continuous', 'annual', 'simple'])
    expect(
      run(formula, { spot: 75, days: 400, rate: 4, income: 4, compounding }).forward,
    ).toBeCloseTo(75, 10);
});

it('makes a hedged foreign deposit match a home deposit', () => {
  const o = run(formula, { kind: 'currency', spotRate: 1.25, days: 270, rate: 5, baseRate: 2 });
  const home = 1000 * (1 + 0.05 * 0.75);
  const abroad = (1000 / 1.25) * (1 + 0.02 * 0.75) * o.forward;
  expect(abroad).toBeCloseTo(home, 9);
});

it('honors a chosen day count', () => {
  const o = run(formula, {
    spot: 100,
    days: 360,
    rate: 5,
    compounding: 'simple',
    dayCount: 'd360',
  });
  expect(o.forward).toBeCloseTo(105, 10);
});
