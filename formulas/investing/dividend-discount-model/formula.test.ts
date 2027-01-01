import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches the steady model when both stages grow alike', () => {
  const base = { dividend: 3, required: 9, growth: 4 };
  const two = run(formula, { ...base, model: 'twoStage', early: 4, years: 7 });
  expect(two.value).toBeCloseTo(run(formula, base).value, 10);
});

it('recovers the required return from its own value', () => {
  const base = { model: 'twoStage', dividend: 2, required: 11, early: 18, years: 6, growth: 3 };
  const { value } = run(formula, base);
  expect(run(formula, { ...base, required: 8, price: value }).implied).toBeCloseTo(11, 8);
});

it('matches the closed form for two stages', () => {
  const [d, r, g1, g, n] = [2, 0.1, 0.16, 0.03, 10];
  const pv = ((d * (1 + g1)) / (r - g1)) * (1 - ((1 + g1) / (1 + r)) ** n);
  const tv = (d * (1 + g1) ** n * (1 + g)) / (r - g) / (1 + r) ** n;
  const o = run(formula, {
    model: 'twoStage',
    dividend: d,
    required: 10,
    early: 16,
    years: n,
    growth: 3,
  });
  expect(o.value).toBeCloseTo(pv + tv, 9);
});
